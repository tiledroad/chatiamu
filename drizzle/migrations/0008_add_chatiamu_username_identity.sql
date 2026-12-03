ALTER TABLE public.profiles
  ADD COLUMN chatiamu_id text,
  ADD COLUMN username_search_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN avatar_path text,
  ADD COLUMN username_changed_at timestamptz;

CREATE OR REPLACE FUNCTION public.identity_is_reserved_username(_username text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path TO ''
AS $$
  SELECT lower(btrim(COALESCE(_username, ''))) = ANY (ARRAY[
    'admin', 'administrator', 'api', 'auth', 'chatiamu', 'deleted', 'help',
    'login', 'moderator', 'null', 'official', 'privacy', 'root', 'search',
    'security', 'signup', 'support', 'system', 'team', 'terms', 'unknown'
  ]::text[]);
$$;

CREATE OR REPLACE FUNCTION public.identity_generate_chatiamu_id()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_alphabet constant text := '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  v_candidate text;
  v_bytes bytea;
  v_byte integer;
  v_index integer;
BEGIN
  LOOP
    v_candidate := 'CH';
    WHILE char_length(v_candidate) < 12 LOOP
      v_bytes := pg_catalog.uuid_send(pg_catalog.gen_random_uuid());
      FOR v_index IN 0..15 LOOP
        v_byte := pg_catalog.get_byte(v_bytes, v_index);
        IF v_byte < 252 AND char_length(v_candidate) < 12 THEN
          v_candidate := v_candidate || pg_catalog.substr(v_alphabet, (v_byte % 36) + 1, 1);
        END IF;
      END LOOP;
    END LOOP;

    IF v_candidate ~ '[0-9]' THEN
      PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_candidate, 0));
      IF NOT EXISTS (
        SELECT 1 FROM public.profiles p WHERE p.chatiamu_id = v_candidate
      ) THEN
        RETURN v_candidate;
      END IF;
    END IF;
  END LOOP;
END;
$$;

UPDATE public.profiles p
SET chatiamu_id = public.identity_generate_chatiamu_id()
WHERE p.chatiamu_id IS NULL;

ALTER TABLE public.profiles
  ALTER COLUMN chatiamu_id SET NOT NULL,
  ADD CONSTRAINT profiles_chatiamu_id_format_check
    CHECK (chatiamu_id ~ '^CH[A-Z0-9]{10}$' AND chatiamu_id ~ '[0-9]');

CREATE UNIQUE INDEX profiles_username_case_insensitive_idx ON public.profiles (lower(username));
CREATE UNIQUE INDEX profiles_chatiamu_id_unique_idx ON public.profiles (chatiamu_id);

CREATE OR REPLACE FUNCTION public.identity_guard_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
BEGIN
  NEW.username := lower(btrim(NEW.username));
  IF NEW.username !~ '^[a-z0-9_]{3,24}$' OR public.identity_is_reserved_username(NEW.username)
     OR NEW.username ~ '^ch[a-z0-9]{10}$' THEN
    RAISE EXCEPTION 'Choose an available username using 3–24 letters, numbers, or underscores';
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.chatiamu_id := public.identity_generate_chatiamu_id();
    NEW.username_changed_at := NULL;
    RETURN NEW;
  END IF;

  IF NEW.chatiamu_id IS DISTINCT FROM OLD.chatiamu_id THEN
    RAISE EXCEPTION 'Your permanent CHATIAMU ID cannot be changed';
  END IF;

  IF NEW.username IS DISTINCT FROM OLD.username THEN
    IF OLD.username_changed_at IS NOT NULL
       AND OLD.username_changed_at > now() - interval '30 days' THEN
      RAISE EXCEPTION 'Usernames can only be changed once every 30 days';
    END IF;
    NEW.username_changed_at := now();
  ELSE
    NEW.username_changed_at := OLD.username_changed_at;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_identity_guard
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.identity_guard_profile();

CREATE OR REPLACE FUNCTION public.identity_create_profile_for_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_username text := lower(btrim(COALESCE(NEW.raw_user_meta_data ->> 'username', '')));
  v_display_name text;
BEGIN
  IF v_username !~ '^[a-z0-9_]{3,24}$' OR public.identity_is_reserved_username(v_username)
     OR v_username ~ '^ch[a-z0-9]{10}$' THEN
    v_username := 'member_' || pg_catalog.substr(pg_catalog.replace(NEW.id::text, '-', ''), 1, 16);
  END IF;

  v_display_name := btrim(COALESCE(NEW.raw_user_meta_data ->> 'display_name', v_username));
  IF char_length(v_display_name) = 0 THEN
    v_display_name := 'CHATIAMU member';
  END IF;
  v_display_name := pg_catalog.substr(v_display_name, 1, 64);

  INSERT INTO public.profiles (id, display_name, username)
  VALUES (NEW.id, v_display_name, v_username)
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER identity_create_profile_after_auth_user
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.identity_create_profile_for_auth_user();

DROP POLICY IF EXISTS "Members can read discoverable profiles and their matches" ON public.profiles;
CREATE POLICY "Members can read their own and connected profiles" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.chat_matches cm
      WHERE (cm.user_one = (SELECT auth.uid()) AND cm.user_two = profiles.id)
         OR (cm.user_two = (SELECT auth.uid()) AND cm.user_one = profiles.id)
    )
    OR EXISTS (
      SELECT 1 FROM public.chat_likes l
      WHERE (l.from_user_id = profiles.id AND l.to_user_id = (SELECT auth.uid()))
         OR (l.to_user_id = profiles.id AND l.from_user_id = (SELECT auth.uid()))
    )
  );

CREATE TABLE public.identity_request_limits (
  request_key text PRIMARY KEY CHECK (char_length(request_key) BETWEEN 1 AND 160),
  window_started_at timestamptz NOT NULL DEFAULT now(),
  request_count integer NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.identity_request_limits TO service_role;
ALTER TABLE public.identity_request_limits ENABLE ROW LEVEL SECURITY;
CREATE INDEX identity_request_limits_updated_idx ON public.identity_request_limits (updated_at);

CREATE TABLE public.identity_recovery_codes (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  code_hash text NOT NULL CHECK (code_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  used_at timestamptz,
  claim_id uuid,
  claimed_at timestamptz,
  CHECK ((claim_id IS NULL) = (claimed_at IS NULL))
);
GRANT ALL ON public.identity_recovery_codes TO service_role;
ALTER TABLE public.identity_recovery_codes ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.identity_consume_rate_limit(
  _request_key text,
  _maximum integer,
  _window_seconds integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_count integer;
BEGIN
  IF _request_key IS NULL OR char_length(_request_key) NOT BETWEEN 1 AND 160
     OR _maximum NOT BETWEEN 1 AND 500 OR _window_seconds NOT BETWEEN 1 AND 86400 THEN
    RETURN false;
  END IF;

  INSERT INTO public.identity_request_limits AS limits (request_key, window_started_at, request_count, updated_at)
  VALUES (_request_key, now(), 1, now())
  ON CONFLICT (request_key) DO UPDATE SET
    window_started_at = CASE
      WHEN limits.window_started_at <= now() - pg_catalog.make_interval(secs => _window_seconds)
      THEN now() ELSE limits.window_started_at END,
    request_count = CASE
      WHEN limits.window_started_at <= now() - pg_catalog.make_interval(secs => _window_seconds)
      THEN 1 ELSE limits.request_count + 1 END,
    updated_at = now()
  RETURNING request_count INTO v_count;

  RETURN COALESCE(v_count <= _maximum, false);
END;
$$;

CREATE OR REPLACE FUNCTION public.identity_search_member(_viewer_id uuid, _query text)
RETURNS TABLE (
  chatiamu_id text,
  username text,
  display_name text,
  bio text,
  avatar_path text,
  username_search_enabled boolean,
  can_like boolean,
  is_self boolean,
  is_matched boolean,
  is_liked boolean,
  match_thread_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_query text := btrim(COALESCE(_query, ''));
  v_normalized text;
BEGIN
  IF _viewer_id IS NULL THEN
    RAISE EXCEPTION 'Sign in to search for members';
  END IF;
  IF char_length(v_query) NOT BETWEEN 3 AND 32 THEN
    RETURN;
  END IF;
  v_normalized := lower(v_query);
  IF v_normalized !~ '^[a-z0-9_]{3,24}$' AND upper(v_query) !~ '^CH[A-Z0-9]{10}$' THEN
    RETURN;
  END IF;
  IF NOT public.identity_consume_rate_limit('search:' || _viewer_id::text, 30, 60) THEN
    RAISE EXCEPTION 'Search limit reached. Please try again in a minute.';
  END IF;

  RETURN QUERY
  SELECT
    p.chatiamu_id,
    CASE WHEN p.id = _viewer_id OR p.username_search_enabled THEN p.username ELSE NULL END,
    p.display_name,
    p.bio,
    p.avatar_path,
    p.username_search_enabled,
    p.is_discoverable,
    p.id = _viewer_id,
    cm.thread_id IS NOT NULL,
    EXISTS (
      SELECT 1 FROM public.chat_likes l
      WHERE l.from_user_id = _viewer_id AND l.to_user_id = p.id
    ),
    cm.thread_id
  FROM public.profiles p
  LEFT JOIN public.chat_matches cm
    ON (cm.user_one = _viewer_id AND cm.user_two = p.id)
    OR (cm.user_two = _viewer_id AND cm.user_one = p.id)
  WHERE p.chatiamu_id = upper(v_query)
     OR (p.username = v_normalized AND p.username_search_enabled)
  LIMIT 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.identity_get_member_profile(_viewer_id uuid, _chatiamu_id text)
RETURNS TABLE (
  chatiamu_id text,
  username text,
  display_name text,
  bio text,
  avatar_path text,
  username_search_enabled boolean,
  can_like boolean,
  is_self boolean,
  is_matched boolean,
  is_liked boolean,
  match_thread_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_query text := upper(btrim(COALESCE(_chatiamu_id, '')));
BEGIN
  IF _viewer_id IS NULL THEN
    RAISE EXCEPTION 'Sign in to view member profiles';
  END IF;
  IF v_query !~ '^CH[A-Z0-9]{10}$' THEN
    RETURN;
  END IF;
  IF NOT public.identity_consume_rate_limit('profile:' || _viewer_id::text, 60, 60) THEN
    RAISE EXCEPTION 'Profile lookup limit reached. Please try again shortly.';
  END IF;

  RETURN QUERY
  SELECT
    p.chatiamu_id,
    CASE WHEN p.id = _viewer_id OR p.username_search_enabled THEN p.username ELSE NULL END,
    p.display_name,
    p.bio,
    p.avatar_path,
    p.username_search_enabled,
    p.is_discoverable,
    p.id = _viewer_id,
    cm.thread_id IS NOT NULL,
    EXISTS (
      SELECT 1 FROM public.chat_likes l
      WHERE l.from_user_id = _viewer_id AND l.to_user_id = p.id
    ),
    cm.thread_id
  FROM public.profiles p
  LEFT JOIN public.chat_matches cm
    ON (cm.user_one = _viewer_id AND cm.user_two = p.id)
    OR (cm.user_two = _viewer_id AND cm.user_one = p.id)
  WHERE p.chatiamu_id = v_query
  LIMIT 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.identity_like_member(_target_chatiamu_id text)
RETURNS TABLE (matched boolean, thread_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_target_user_id uuid;
  v_actor uuid := auth.uid();
BEGIN
  IF v_actor IS NULL OR upper(btrim(COALESCE(_target_chatiamu_id, ''))) !~ '^CH[A-Z0-9]{10}$' THEN
    RAISE EXCEPTION 'Choose a valid member profile';
  END IF;
  SELECT p.id INTO v_target_user_id
  FROM public.profiles p
  WHERE p.chatiamu_id = upper(btrim(_target_chatiamu_id));
  IF v_target_user_id IS NULL THEN
    RAISE EXCEPTION 'This member is not available';
  END IF;
  RETURN QUERY SELECT result.matched, result.thread_id
  FROM public.chat_like_member(v_target_user_id) AS result;
END;
$$;

CREATE OR REPLACE FUNCTION public.identity_store_recovery_code(_code_hash text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  IF v_actor IS NULL OR COALESCE(_code_hash, '') !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'A signed-in account and valid recovery code are required';
  END IF;
  INSERT INTO public.identity_recovery_codes (user_id, code_hash)
  VALUES (v_actor, _code_hash)
  ON CONFLICT (user_id) DO UPDATE SET
    code_hash = EXCLUDED.code_hash,
    created_at = now(),
    used_at = NULL,
    claim_id = NULL,
    claimed_at = NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.identity_claim_recovery_code(
  _username text,
  _code_hash text,
  _claim_id uuid
)
RETURNS TABLE (user_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
BEGIN
  IF _claim_id IS NULL OR COALESCE(_code_hash, '') !~ '^[0-9a-f]{64}$' THEN
    RETURN;
  END IF;
  RETURN QUERY
  UPDATE public.identity_recovery_codes r
  SET claim_id = _claim_id, claimed_at = now()
  FROM public.profiles p
  WHERE p.id = r.user_id
    AND p.username = lower(btrim(COALESCE(_username, '')))
    AND r.code_hash = _code_hash
    AND r.used_at IS NULL
    AND (r.claim_id IS NULL OR r.claimed_at < now() - interval '10 minutes')
  RETURNING r.user_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.identity_finish_recovery_code(_claim_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_rows integer;
BEGIN
  UPDATE public.identity_recovery_codes
  SET used_at = now(), claim_id = NULL, claimed_at = NULL
  WHERE claim_id = _claim_id AND used_at IS NULL;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows = 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.identity_release_recovery_code(_claim_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO ''
AS $$
  UPDATE public.identity_recovery_codes
  SET claim_id = NULL, claimed_at = NULL
  WHERE claim_id = _claim_id AND used_at IS NULL;
$$;

REVOKE ALL ON FUNCTION public.identity_is_reserved_username(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.identity_generate_chatiamu_id() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.identity_guard_profile() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.identity_create_profile_for_auth_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.identity_consume_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.identity_search_member(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.identity_get_member_profile(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.identity_like_member(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.identity_store_recovery_code(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.identity_claim_recovery_code(text, text, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.identity_finish_recovery_code(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.identity_release_recovery_code(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.identity_consume_rate_limit(text, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.identity_search_member(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.identity_get_member_profile(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.identity_like_member(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.identity_store_recovery_code(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.identity_claim_recovery_code(text, text, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.identity_finish_recovery_code(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.identity_release_recovery_code(uuid) TO service_role;

CREATE POLICY "CHATIAMU members read own private profile photos" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'chatiamu-profile-photos' AND name = ((SELECT auth.uid())::text || '/avatar'));
CREATE POLICY "CHATIAMU members upload own private profile photos" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'chatiamu-profile-photos' AND name = ((SELECT auth.uid())::text || '/avatar'));
CREATE POLICY "CHATIAMU members replace own private profile photos" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'chatiamu-profile-photos' AND name = ((SELECT auth.uid())::text || '/avatar'))
  WITH CHECK (bucket_id = 'chatiamu-profile-photos' AND name = ((SELECT auth.uid())::text || '/avatar'));
CREATE POLICY "CHATIAMU members remove own private profile photos" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'chatiamu-profile-photos' AND name = ((SELECT auth.uid())::text || '/avatar'));
