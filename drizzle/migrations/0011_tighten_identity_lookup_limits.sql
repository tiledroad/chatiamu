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
  IF NOT public.identity_consume_rate_limit('search:minute:' || _viewer_id::text, 20, 60)
     OR NOT public.identity_consume_rate_limit('search:day:' || _viewer_id::text, 150, 86400) THEN
    RAISE EXCEPTION 'Search limit reached. Please try again later.';
  END IF;

  RETURN QUERY
  SELECT
    p.chatiamu_id,
    CASE WHEN p.id = _viewer_id OR p.username_search_enabled THEN p.username ELSE '' END,
    p.display_name,
    p.bio,
    COALESCE(p.avatar_path, ''),
    p.username_search_enabled,
    p.is_discoverable,
    p.id = _viewer_id,
    cm.thread_id IS NOT NULL,
    EXISTS (
      SELECT 1 FROM public.chat_likes l
      WHERE l.from_user_id = _viewer_id AND l.to_user_id = p.id
    ),
    COALESCE(cm.thread_id, '00000000-0000-0000-0000-000000000000'::uuid)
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
  IF NOT public.identity_consume_rate_limit('profile:minute:' || _viewer_id::text, 60, 60)
     OR NOT public.identity_consume_rate_limit('profile:day:' || _viewer_id::text, 300, 86400) THEN
    RAISE EXCEPTION 'Profile lookup limit reached. Please try again later.';
  END IF;

  RETURN QUERY
  SELECT
    p.chatiamu_id,
    CASE WHEN p.id = _viewer_id OR p.username_search_enabled THEN p.username ELSE '' END,
    p.display_name,
    p.bio,
    COALESCE(p.avatar_path, ''),
    p.username_search_enabled,
    p.is_discoverable,
    p.id = _viewer_id,
    cm.thread_id IS NOT NULL,
    EXISTS (
      SELECT 1 FROM public.chat_likes l
      WHERE l.from_user_id = _viewer_id AND l.to_user_id = p.id
    ),
    COALESCE(cm.thread_id, '00000000-0000-0000-0000-000000000000'::uuid)
  FROM public.profiles p
  LEFT JOIN public.chat_matches cm
    ON (cm.user_one = _viewer_id AND cm.user_two = p.id)
    OR (cm.user_two = _viewer_id AND cm.user_one = p.id)
  WHERE p.chatiamu_id = v_query
  LIMIT 1;
END;
$$;