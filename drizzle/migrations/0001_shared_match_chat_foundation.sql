CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 64),
  username text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9_]{3,24}$'),
  bio text NOT NULL DEFAULT '' CHECK (char_length(bio) <= 180),
  is_discoverable boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.chat_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.chat_threads TO authenticated;
GRANT ALL ON public.chat_threads TO service_role;
ALTER TABLE public.chat_threads ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.chat_thread_members (
  thread_id uuid NOT NULL REFERENCES public.chat_threads(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_read_at timestamptz,
  PRIMARY KEY (thread_id, user_id)
);
GRANT SELECT ON public.chat_thread_members TO authenticated;
GRANT ALL ON public.chat_thread_members TO service_role;
ALTER TABLE public.chat_thread_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can read their own thread memberships" ON public.chat_thread_members
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE TABLE public.chat_likes (
  from_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  to_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (from_user_id, to_user_id),
  CONSTRAINT chat_likes_no_self_like CHECK (from_user_id <> to_user_id)
);
GRANT SELECT ON public.chat_likes TO authenticated;
GRANT ALL ON public.chat_likes TO service_role;
ALTER TABLE public.chat_likes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can see likes involving themselves" ON public.chat_likes
  FOR SELECT TO authenticated USING (from_user_id = (SELECT auth.uid()) OR to_user_id = (SELECT auth.uid()));

CREATE TABLE public.chat_matches (
  user_one uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  user_two uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  thread_id uuid NOT NULL UNIQUE REFERENCES public.chat_threads(id) ON DELETE CASCADE,
  matched_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_one, user_two),
  CONSTRAINT chat_matches_sorted_pair CHECK (user_one < user_two)
);
GRANT SELECT ON public.chat_matches TO authenticated;
GRANT ALL ON public.chat_matches TO service_role;
ALTER TABLE public.chat_matches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Only match participants can read matches" ON public.chat_matches
  FOR SELECT TO authenticated USING (user_one = (SELECT auth.uid()) OR user_two = (SELECT auth.uid()));

CREATE TABLE public.chat_drafts (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  thread_id uuid NOT NULL REFERENCES public.chat_threads(id) ON DELETE CASCADE,
  body text NOT NULL DEFAULT '' CHECK (char_length(body) <= 4000),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, thread_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_drafts TO authenticated;
GRANT ALL ON public.chat_drafts TO service_role;
ALTER TABLE public.chat_drafts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members manage only their own thread drafts" ON public.chat_drafts
  FOR ALL TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND EXISTS (SELECT 1 FROM public.chat_thread_members tm WHERE tm.thread_id = chat_drafts.thread_id AND tm.user_id = (SELECT auth.uid()))
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (SELECT 1 FROM public.chat_thread_members tm WHERE tm.thread_id = chat_drafts.thread_id AND tm.user_id = (SELECT auth.uid()))
  );

ALTER TABLE public.chat_messages
  ADD COLUMN IF NOT EXISTS thread_id uuid REFERENCES public.chat_threads(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS message_type text NOT NULL DEFAULT 'text',
  ADD COLUMN IF NOT EXISTS edited_at timestamptz,
  ADD COLUMN IF NOT EXISTS reply_to_message_id uuid REFERENCES public.chat_messages(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS forwarded_from_name text,
  ADD COLUMN IF NOT EXISTS forwarded_from_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS delivery_status text NOT NULL DEFAULT 'sent',
  ADD COLUMN IF NOT EXISTS delivered_at timestamptz,
  ADD COLUMN IF NOT EXISTS read_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_for_everyone_at timestamptz,
  ADD COLUMN IF NOT EXISTS delete_undo_until timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_by uuid;
ALTER TABLE public.chat_messages
  ADD CONSTRAINT chat_messages_message_type_check CHECK (message_type IN ('text', 'image', 'video', 'audio')),
  ADD CONSTRAINT chat_messages_delivery_status_check CHECK (delivery_status IN ('sent', 'delivered', 'read')),
  ADD CONSTRAINT chat_messages_shared_delete_state_check CHECK (
    (deleted_for_everyone_at IS NULL AND delete_undo_until IS NULL AND deleted_by IS NULL)
    OR (deleted_for_everyone_at IS NOT NULL AND delete_undo_until IS NOT NULL AND deleted_by IS NOT NULL)
  );
CREATE INDEX chat_messages_thread_created_idx ON public.chat_messages (thread_id, created_at DESC, id DESC) WHERE thread_id IS NOT NULL;
CREATE INDEX chat_messages_thread_reply_idx ON public.chat_messages (thread_id, reply_to_message_id) WHERE reply_to_message_id IS NOT NULL;
CREATE INDEX chat_profiles_discoverable_idx ON public.profiles (username) WHERE is_discoverable = true;
CREATE INDEX chat_thread_members_user_idx ON public.chat_thread_members (user_id, thread_id);

CREATE TABLE public.chat_message_user_state (
  message_id uuid NOT NULL REFERENCES public.chat_messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  undo_until timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);
GRANT SELECT ON public.chat_message_user_state TO authenticated;
GRANT ALL ON public.chat_message_user_state TO service_role;
ALTER TABLE public.chat_message_user_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members can read their own message hides" ON public.chat_message_user_state
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE TABLE public.chat_message_reactions (
  message_id uuid NOT NULL REFERENCES public.chat_messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  emoji text NOT NULL CHECK (char_length(emoji) BETWEEN 1 AND 8),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id, emoji)
);
GRANT SELECT ON public.chat_message_reactions TO authenticated;
GRANT ALL ON public.chat_message_reactions TO service_role;
ALTER TABLE public.chat_message_reactions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.chat_message_user_pins (
  message_id uuid NOT NULL REFERENCES public.chat_messages(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, user_id)
);
GRANT SELECT ON public.chat_message_user_pins TO authenticated;
GRANT ALL ON public.chat_message_user_pins TO service_role;
ALTER TABLE public.chat_message_user_pins ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.chat_message_shared_pins (
  message_id uuid PRIMARY KEY REFERENCES public.chat_messages(id) ON DELETE CASCADE,
  pinned_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.chat_message_shared_pins TO authenticated;
GRANT ALL ON public.chat_message_shared_pins TO service_role;
ALTER TABLE public.chat_message_shared_pins ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.chat_message_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES public.chat_messages(id) ON DELETE CASCADE,
  storage_path text NOT NULL UNIQUE,
  media_type text NOT NULL CHECK (media_type IN ('image', 'video', 'audio')),
  file_name text NOT NULL CHECK (char_length(file_name) BETWEEN 1 AND 180),
  file_size bigint NOT NULL CHECK (file_size BETWEEN 1 AND 52428800),
  uploaded boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.chat_message_attachments TO authenticated;
GRANT ALL ON public.chat_message_attachments TO service_role;
ALTER TABLE public.chat_message_attachments ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.chat_can_select_message(_message_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.chat_messages m
    JOIN public.chat_thread_members tm ON tm.thread_id = m.thread_id
    WHERE m.id = _message_id AND tm.user_id = (SELECT auth.uid())
      AND m.thread_id IS NOT NULL AND m.deleted_for_everyone_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM public.chat_message_user_state us WHERE us.message_id = m.id AND us.user_id = (SELECT auth.uid()))
      AND (m.message_type = 'text' OR EXISTS (
        SELECT 1 FROM public.chat_message_attachments a WHERE a.message_id = m.id AND a.uploaded = true
      ))
  );
$function$;
REVOKE ALL ON FUNCTION public.chat_can_select_message(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_can_select_message(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.chat_is_sender_message(_message_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.chat_messages m
    JOIN public.chat_thread_members tm ON tm.thread_id = m.thread_id AND tm.user_id = (SELECT auth.uid())
    WHERE m.id = _message_id AND m.user_id = (SELECT auth.uid()) AND m.thread_id IS NOT NULL
  );
$function$;
REVOKE ALL ON FUNCTION public.chat_is_sender_message(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_is_sender_message(uuid) TO authenticated, service_role;

CREATE POLICY "Members can read discoverable profiles and their matches" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = (SELECT auth.uid()) OR is_discoverable
    OR EXISTS (SELECT 1 FROM public.chat_matches cm
      WHERE (cm.user_one = (SELECT auth.uid()) AND cm.user_two = profiles.id)
         OR (cm.user_two = (SELECT auth.uid()) AND cm.user_one = profiles.id))
  );
CREATE POLICY "Members create their own profile" ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (id = (SELECT auth.uid()));
CREATE POLICY "Members update their own profile" ON public.profiles
  FOR UPDATE TO authenticated USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));
CREATE POLICY "Only thread members can read threads" ON public.chat_threads
  FOR SELECT TO authenticated USING (EXISTS (
    SELECT 1 FROM public.chat_thread_members tm WHERE tm.thread_id = chat_threads.id AND tm.user_id = (SELECT auth.uid())
  ));
CREATE POLICY "Thread members read legacy or visible messages" ON public.chat_messages
  FOR SELECT TO authenticated USING (
    (thread_id IS NULL AND user_id = (SELECT auth.uid()))
    OR (thread_id IS NOT NULL AND public.chat_can_select_message(id))
  );
DROP POLICY IF EXISTS "Users read their own messages" ON public.chat_messages;
DROP POLICY IF EXISTS "Users add messages to their own conversations" ON public.chat_messages;
CREATE POLICY "Only private legacy messages can be inserted directly" ON public.chat_messages
  FOR INSERT TO authenticated WITH CHECK (thread_id IS NULL AND user_id = (SELECT auth.uid()));
CREATE POLICY "Members read reactions on visible messages" ON public.chat_message_reactions
  FOR SELECT TO authenticated USING (public.chat_can_select_message(message_id));
CREATE POLICY "Members read their own visible message pins" ON public.chat_message_user_pins
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) AND public.chat_can_select_message(message_id));
CREATE POLICY "Members read visible shared pins" ON public.chat_message_shared_pins
  FOR SELECT TO authenticated USING (public.chat_can_select_message(message_id));
CREATE POLICY "Members read uploaded attachments and senders manage pending files" ON public.chat_message_attachments
  FOR SELECT TO authenticated USING (
    (uploaded = true AND public.chat_can_select_message(message_id)) OR public.chat_is_sender_message(message_id)
  );

CREATE OR REPLACE FUNCTION public.chat_prevent_created_at_change()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $function$
BEGIN
  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Message creation time cannot be changed';
  END IF;
  RETURN NEW;
END;
$function$;
CREATE TRIGGER chat_messages_created_at_immutable
  BEFORE UPDATE ON public.chat_messages FOR EACH ROW EXECUTE FUNCTION public.chat_prevent_created_at_change();

CREATE OR REPLACE FUNCTION public.chat_update_member_last_message()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $function$
BEGIN
  IF NEW.thread_id IS NOT NULL THEN
    UPDATE public.chat_conversations SET last_message_at = NEW.created_at
    WHERE id = NEW.conversation_id AND user_id IN (
      SELECT tm.user_id FROM public.chat_thread_members tm WHERE tm.thread_id = NEW.thread_id
    );
  END IF;
  RETURN NEW;
END;
$function$;
CREATE TRIGGER chat_messages_update_member_last_message
  AFTER INSERT ON public.chat_messages FOR EACH ROW EXECUTE FUNCTION public.chat_update_member_last_message();

CREATE OR REPLACE FUNCTION public.chat_emit_thread_change(_thread_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  PERFORM realtime.send(jsonb_build_object('kind', 'refresh'), 'changed', 'chat:' || _thread_id::text, true);
END;
$function$;
REVOKE ALL ON FUNCTION public.chat_emit_thread_change(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_emit_thread_change(uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.chat_emit_user_change(_user_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  PERFORM realtime.send(jsonb_build_object('kind', 'refresh'), 'changed', 'user:' || _user_id::text, true);
END;
$function$;
REVOKE ALL ON FUNCTION public.chat_emit_user_change(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_emit_user_change(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.chat_like_member(_target_user_id uuid)
RETURNS TABLE(matched boolean, thread_id uuid) LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_actor uuid := auth.uid(); v_user_one uuid; v_user_two uuid; v_thread_id uuid; v_discoverable boolean;
BEGIN
  IF v_actor IS NULL OR v_actor = _target_user_id THEN RAISE EXCEPTION 'Choose another signed-in member'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = v_actor) THEN RAISE EXCEPTION 'Complete your profile first'; END IF;
  SELECT p.is_discoverable INTO v_discoverable FROM public.profiles p WHERE p.id = _target_user_id;
  IF v_discoverable IS DISTINCT FROM true THEN RAISE EXCEPTION 'This member is not available for discovery'; END IF;
  INSERT INTO public.chat_likes (from_user_id, to_user_id) VALUES (v_actor, _target_user_id)
    ON CONFLICT (from_user_id, to_user_id) DO NOTHING;
  IF EXISTS (SELECT 1 FROM public.chat_likes l WHERE l.from_user_id = _target_user_id AND l.to_user_id = v_actor) THEN
    v_user_one := LEAST(v_actor, _target_user_id); v_user_two := GREATEST(v_actor, _target_user_id);
    PERFORM pg_advisory_xact_lock(hashtextextended(v_user_one::text || ':' || v_user_two::text, 0));
    SELECT cm.thread_id INTO v_thread_id FROM public.chat_matches cm WHERE cm.user_one = v_user_one AND cm.user_two = v_user_two;
    IF v_thread_id IS NULL THEN
      INSERT INTO public.chat_threads (created_by) VALUES (v_actor) RETURNING id INTO v_thread_id;
      INSERT INTO public.chat_thread_members (thread_id, user_id) VALUES (v_thread_id, v_user_one), (v_thread_id, v_user_two);
      INSERT INTO public.chat_matches (user_one, user_two, thread_id) VALUES (v_user_one, v_user_two, v_thread_id);
      INSERT INTO public.chat_conversations (user_id, id, is_pinned)
        VALUES (v_user_one, v_thread_id::text, false), (v_user_two, v_thread_id::text, false)
        ON CONFLICT (user_id, id) DO NOTHING;
    END IF;
    PERFORM public.chat_emit_thread_change(v_thread_id);
    PERFORM public.chat_emit_user_change(v_actor);
    PERFORM public.chat_emit_user_change(_target_user_id);
    RETURN QUERY SELECT true, v_thread_id;
  ELSE
    PERFORM public.chat_emit_user_change(_target_user_id);
    RETURN QUERY SELECT false, NULL::uuid;
  END IF;
END;
$function$;
REVOKE ALL ON FUNCTION public.chat_like_member(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_like_member(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.chat_create_message(
  _message_id uuid, _thread_id uuid, _body text, _message_type text DEFAULT 'text',
  _reply_to_message_id uuid DEFAULT NULL, _forwarded_from_name text DEFAULT NULL,
  _forwarded_from_sent_at timestamptz DEFAULT NULL
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_actor uuid := auth.uid(); v_existing public.chat_messages%ROWTYPE;
BEGIN
  IF v_actor IS NULL OR NOT EXISTS (SELECT 1 FROM public.chat_thread_members tm WHERE tm.thread_id = _thread_id AND tm.user_id = v_actor) THEN
    RAISE EXCEPTION 'Only conversation members can send messages';
  END IF;
  IF _message_type NOT IN ('text', 'image', 'video', 'audio') THEN RAISE EXCEPTION 'Unsupported message type'; END IF;
  IF _message_type = 'text' AND char_length(btrim(COALESCE(_body, ''))) = 0 THEN RAISE EXCEPTION 'Text messages cannot be empty'; END IF;
  IF char_length(COALESCE(_body, '')) > 4000 THEN RAISE EXCEPTION 'Message is too long'; END IF;
  IF _reply_to_message_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.chat_messages m WHERE m.id = _reply_to_message_id AND m.thread_id = _thread_id
      AND m.deleted_for_everyone_at IS NULL AND NOT EXISTS (
        SELECT 1 FROM public.chat_message_user_state us WHERE us.message_id = m.id AND us.user_id = v_actor
      )
  ) THEN RAISE EXCEPTION 'The replied-to message is not available'; END IF;
  IF _forwarded_from_name IS NOT NULL AND char_length(_forwarded_from_name) > 80 THEN RAISE EXCEPTION 'Forward attribution is too long'; END IF;
  INSERT INTO public.chat_conversations (user_id, id, is_pinned) VALUES (v_actor, _thread_id::text, false)
    ON CONFLICT (user_id, id) DO NOTHING;
  INSERT INTO public.chat_messages (id, user_id, conversation_id, thread_id, body, message_type, reply_to_message_id, forwarded_from_name, forwarded_from_sent_at)
    VALUES (_message_id, v_actor, _thread_id::text, _thread_id, COALESCE(_body, ''), _message_type, _reply_to_message_id, NULLIF(btrim(_forwarded_from_name), ''), _forwarded_from_sent_at)
    ON CONFLICT (id) DO NOTHING;
  SELECT m.* INTO v_existing FROM public.chat_messages m WHERE m.id = _message_id;
  IF v_existing.id IS NULL OR v_existing.user_id <> v_actor OR v_existing.thread_id <> _thread_id THEN RAISE EXCEPTION 'Message could not be created'; END IF;
  PERFORM public.chat_emit_thread_change(_thread_id);
  RETURN _message_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.chat_create_message(uuid, uuid, text, text, uuid, text, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_create_message(uuid, uuid, text, text, uuid, text, timestamptz) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.chat_edit_message(_message_id uuid, _body text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE v_actor uuid := auth.uid(); v_thread_id uuid;
BEGIN
  IF char_length(btrim(COALESCE(_body, ''))) = 0 OR char_length(_body) > 4000 THEN RAISE EXCEPTION 'Enter a message under 4000 characters'; END IF;
  UPDATE public.chat_messages m SET body = _body, edited_at = now()
  WHERE m.id = _message_id AND m.user_id = v_actor AND m.thread_id IS NOT NULL AND m.message_type = 'text'
    AND m.created_at + interval '48 hours' > now() AND m.deleted_for_everyone_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM public.chat_message_user_state us WHERE us.message_id = m.id AND us.user_id = v_actor)
    AND EXISTS (SELECT 1 FROM public.chat_thread_members tm WHERE tm.thread_id = m.thread_id AND tm.user_id = v_actor)
  RETURNING m.thread_id INTO v_thread_id;
  IF v_thread_id IS NULL THEN RAISE EXCEPTION 'This message cannot be edited'; END IF;
  PERFORM public.chat_emit_thread_change(v_thread_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.chat_edit_message(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_edit_message(uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.chat_toggle_reaction(_message_id uuid, _emoji text, _active boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE v_thread_id uuid; v_actor uuid := auth.uid();
BEGIN
  IF char_length(COALESCE(_emoji, '')) NOT BETWEEN 1 AND 8 THEN RAISE EXCEPTION 'Choose one emoji reaction'; END IF;
  SELECT m.thread_id INTO v_thread_id FROM public.chat_messages m
    JOIN public.chat_thread_members tm ON tm.thread_id = m.thread_id AND tm.user_id = v_actor
    WHERE m.id = _message_id AND m.deleted_for_everyone_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM public.chat_message_user_state us WHERE us.message_id = m.id AND us.user_id = v_actor);
  IF v_thread_id IS NULL THEN RAISE EXCEPTION 'This message is not available'; END IF;
  IF _active THEN
    INSERT INTO public.chat_message_reactions (message_id, user_id, emoji) VALUES (_message_id, v_actor, _emoji)
      ON CONFLICT (message_id, user_id, emoji) DO NOTHING;
  ELSE
    DELETE FROM public.chat_message_reactions WHERE message_id = _message_id AND user_id = v_actor AND emoji = _emoji;
  END IF;
  PERFORM public.chat_emit_thread_change(v_thread_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.chat_toggle_reaction(uuid, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_toggle_reaction(uuid, text, boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.chat_set_message_pin(_message_id uuid, _scope text, _pinned boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE v_thread_id uuid; v_actor uuid := auth.uid();
BEGIN
  IF _scope NOT IN ('me', 'everyone') THEN RAISE EXCEPTION 'Choose a personal or shared pin'; END IF;
  SELECT m.thread_id INTO v_thread_id FROM public.chat_messages m
    JOIN public.chat_thread_members tm ON tm.thread_id = m.thread_id AND tm.user_id = v_actor
    WHERE m.id = _message_id AND m.deleted_for_everyone_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM public.chat_message_user_state us WHERE us.message_id = m.id AND us.user_id = v_actor);
  IF v_thread_id IS NULL THEN RAISE EXCEPTION 'This message is not available'; END IF;
  IF _scope = 'me' AND _pinned THEN
    INSERT INTO public.chat_message_user_pins (message_id, user_id) VALUES (_message_id, v_actor) ON CONFLICT DO NOTHING;
  ELSIF _scope = 'me' THEN
    DELETE FROM public.chat_message_user_pins WHERE message_id = _message_id AND user_id = v_actor;
  ELSIF _pinned THEN
    INSERT INTO public.chat_message_shared_pins (message_id, pinned_by) VALUES (_message_id, v_actor) ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM public.chat_message_shared_pins WHERE message_id = _message_id;
  END IF;
  PERFORM public.chat_emit_thread_change(v_thread_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.chat_set_message_pin(uuid, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_set_message_pin(uuid, text, boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.chat_delete_message(_message_id uuid, _scope text)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE v_actor uuid := auth.uid(); v_thread_id uuid; v_undo_until timestamptz := now() + interval '5 seconds'; v_rows integer;
BEGIN
  IF _scope NOT IN ('me', 'everyone') THEN RAISE EXCEPTION 'Choose who to delete this message for'; END IF;
  SELECT m.thread_id INTO v_thread_id FROM public.chat_messages m
    JOIN public.chat_thread_members tm ON tm.thread_id = m.thread_id AND tm.user_id = v_actor
    WHERE m.id = _message_id AND m.thread_id IS NOT NULL AND m.deleted_for_everyone_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM public.chat_message_user_state us WHERE us.message_id = m.id AND us.user_id = v_actor);
  IF v_thread_id IS NULL THEN RAISE EXCEPTION 'This message is not available'; END IF;
  IF _scope = 'me' THEN
    INSERT INTO public.chat_message_user_state (message_id, user_id, undo_until) VALUES (_message_id, v_actor, v_undo_until) ON CONFLICT DO NOTHING;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows = 0 THEN RAISE EXCEPTION 'This message was already hidden'; END IF;
    PERFORM public.chat_emit_user_change(v_actor);
  ELSE
    UPDATE public.chat_messages SET deleted_for_everyone_at = now(), delete_undo_until = v_undo_until, deleted_by = v_actor
      WHERE id = _message_id AND thread_id = v_thread_id AND deleted_for_everyone_at IS NULL;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows = 0 THEN RAISE EXCEPTION 'This message was already deleted'; END IF;
    PERFORM public.chat_emit_thread_change(v_thread_id);
  END IF;
  RETURN v_undo_until;
END;
$function$;
REVOKE ALL ON FUNCTION public.chat_delete_message(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_delete_message(uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.chat_undo_message_deletion(_message_id uuid, _scope text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE v_actor uuid := auth.uid(); v_thread_id uuid; v_rows integer;
BEGIN
  IF _scope = 'me' THEN
    SELECT m.thread_id INTO v_thread_id FROM public.chat_messages m
      JOIN public.chat_thread_members tm ON tm.thread_id = m.thread_id AND tm.user_id = v_actor WHERE m.id = _message_id;
    IF v_thread_id IS NULL THEN RETURN false; END IF;
    DELETE FROM public.chat_message_user_state WHERE message_id = _message_id AND user_id = v_actor AND undo_until > now();
    GET DIAGNOSTICS v_rows = ROW_COUNT;
  ELSIF _scope = 'everyone' THEN
    UPDATE public.chat_messages m SET deleted_for_everyone_at = NULL, delete_undo_until = NULL, deleted_by = NULL
      WHERE m.id = _message_id AND m.deleted_by = v_actor AND m.deleted_for_everyone_at IS NOT NULL AND m.delete_undo_until > now()
        AND EXISTS (SELECT 1 FROM public.chat_thread_members tm WHERE tm.thread_id = m.thread_id AND tm.user_id = v_actor)
      RETURNING m.thread_id INTO v_thread_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
  ELSE
    RAISE EXCEPTION 'Choose a valid delete scope';
  END IF;
  IF v_rows = 0 THEN RETURN false; END IF;
  IF _scope = 'me' THEN PERFORM public.chat_emit_user_change(v_actor); ELSE PERFORM public.chat_emit_thread_change(v_thread_id); END IF;
  RETURN true;
END;
$function$;
REVOKE ALL ON FUNCTION public.chat_undo_message_deletion(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_undo_message_deletion(uuid, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.chat_add_attachment(_message_id uuid, _storage_path text, _media_type text, _file_name text, _file_size bigint)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE v_actor uuid := auth.uid(); v_attachment_id uuid; v_thread_id uuid; v_message_type text;
BEGIN
  SELECT m.thread_id, m.message_type INTO v_thread_id, v_message_type FROM public.chat_messages m
    JOIN public.chat_thread_members tm ON tm.thread_id = m.thread_id AND tm.user_id = v_actor
    WHERE m.id = _message_id AND m.user_id = v_actor AND m.deleted_for_everyone_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM public.chat_message_user_state us WHERE us.message_id = m.id AND us.user_id = v_actor);
  IF v_thread_id IS NULL OR _media_type NOT IN ('image', 'video', 'audio') OR _media_type <> v_message_type
     OR _file_size NOT BETWEEN 1 AND 52428800 OR char_length(COALESCE(_file_name, '')) NOT BETWEEN 1 AND 180
     OR _storage_path NOT LIKE v_thread_id::text || '/' || _message_id::text || '/%' OR _storage_path LIKE '%..%' THEN
    RAISE EXCEPTION 'This attachment is not valid for the message';
  END IF;
  INSERT INTO public.chat_message_attachments (message_id, storage_path, media_type, file_name, file_size)
    VALUES (_message_id, _storage_path, _media_type, _file_name, _file_size) RETURNING id INTO v_attachment_id;
  RETURN v_attachment_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.chat_add_attachment(uuid, text, text, text, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_add_attachment(uuid, text, text, text, bigint) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.chat_finalize_attachment(_attachment_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE v_actor uuid := auth.uid(); v_thread_id uuid; v_path text;
BEGIN
  SELECT m.thread_id, a.storage_path INTO v_thread_id, v_path
  FROM public.chat_message_attachments a JOIN public.chat_messages m ON m.id = a.message_id
  JOIN public.chat_thread_members tm ON tm.thread_id = m.thread_id AND tm.user_id = v_actor
  WHERE a.id = _attachment_id AND m.user_id = v_actor AND a.uploaded = false AND m.deleted_for_everyone_at IS NULL;
  IF v_thread_id IS NULL OR NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'chatiamu-chat-media' AND o.name = v_path) THEN
    RAISE EXCEPTION 'Attachment upload was not found';
  END IF;
  UPDATE public.chat_message_attachments SET uploaded = true WHERE id = _attachment_id;
  PERFORM public.chat_emit_thread_change(v_thread_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.chat_finalize_attachment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_finalize_attachment(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.chat_remove_attachment(_attachment_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE v_actor uuid := auth.uid(); v_thread_id uuid;
BEGIN
  DELETE FROM public.chat_message_attachments a USING public.chat_messages m
  WHERE a.id = _attachment_id AND m.id = a.message_id AND m.user_id = v_actor AND m.thread_id IS NOT NULL
    AND EXISTS (SELECT 1 FROM public.chat_thread_members tm WHERE tm.thread_id = m.thread_id AND tm.user_id = v_actor)
  RETURNING m.thread_id INTO v_thread_id;
  IF v_thread_id IS NOT NULL THEN PERFORM public.chat_emit_thread_change(v_thread_id); END IF;
END;
$function$;
REVOKE ALL ON FUNCTION public.chat_remove_attachment(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_remove_attachment(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.chat_mark_thread_delivered(_thread_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE v_actor uuid := auth.uid(); v_rows integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.chat_thread_members tm WHERE tm.thread_id = _thread_id AND tm.user_id = v_actor) THEN RAISE EXCEPTION 'Only thread members can update delivery status'; END IF;
  UPDATE public.chat_messages m SET delivery_status = 'delivered', delivered_at = now()
  WHERE m.thread_id = _thread_id AND m.user_id <> v_actor AND m.delivery_status = 'sent' AND m.deleted_for_everyone_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM public.chat_message_user_state us WHERE us.message_id = m.id AND us.user_id = v_actor);
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows > 0 THEN PERFORM public.chat_emit_thread_change(_thread_id); END IF;
END;
$function$;
REVOKE ALL ON FUNCTION public.chat_mark_thread_delivered(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_mark_thread_delivered(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.chat_mark_thread_read(_thread_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE v_actor uuid := auth.uid(); v_rows integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.chat_thread_members tm WHERE tm.thread_id = _thread_id AND tm.user_id = v_actor) THEN RAISE EXCEPTION 'Only thread members can mark a conversation read'; END IF;
  UPDATE public.chat_thread_members SET last_read_at = now() WHERE thread_id = _thread_id AND user_id = v_actor;
  UPDATE public.chat_messages m SET delivery_status = 'read', delivered_at = COALESCE(m.delivered_at, now()), read_at = now()
  WHERE m.thread_id = _thread_id AND m.user_id <> v_actor AND m.delivery_status <> 'read' AND m.deleted_for_everyone_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM public.chat_message_user_state us WHERE us.message_id = m.id AND us.user_id = v_actor);
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows > 0 THEN PERFORM public.chat_emit_thread_change(_thread_id); END IF;
END;
$function$;
REVOKE ALL ON FUNCTION public.chat_mark_thread_read(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_mark_thread_read(uuid) TO authenticated, service_role;

CREATE POLICY "Matched members receive private conversation notifications" ON realtime.messages
  FOR SELECT TO authenticated USING (
    realtime.topic() = 'user:' || (SELECT auth.uid())::text
    OR EXISTS (SELECT 1 FROM public.chat_thread_members tm WHERE tm.user_id = (SELECT auth.uid())
      AND realtime.topic() = 'chat:' || tm.thread_id::text)
  );

CREATE POLICY "Matched members read private chat attachments" ON storage.objects
  FOR SELECT TO authenticated USING (
    bucket_id = 'chatiamu-chat-media'
    AND EXISTS (SELECT 1 FROM public.chat_message_attachments a WHERE a.storage_path = storage.objects.name AND a.uploaded = true
      AND public.chat_can_select_message(a.message_id))
  );
CREATE POLICY "Matched members upload registered chat attachments" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (
    bucket_id = 'chatiamu-chat-media'
    AND EXISTS (SELECT 1 FROM public.chat_message_attachments a
      WHERE a.storage_path = storage.objects.name AND a.uploaded = false AND public.chat_is_sender_message(a.message_id))
  );
CREATE POLICY "Members remove their own chat attachments" ON storage.objects
  FOR DELETE TO authenticated USING (
    bucket_id = 'chatiamu-chat-media'
    AND EXISTS (SELECT 1 FROM public.chat_message_attachments a JOIN public.chat_messages m ON m.id = a.message_id
      WHERE a.storage_path = storage.objects.name AND m.user_id = (SELECT auth.uid()))
  );
