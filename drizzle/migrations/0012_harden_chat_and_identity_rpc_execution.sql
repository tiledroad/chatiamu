CREATE SCHEMA IF NOT EXISTS chat_internal;
REVOKE ALL ON SCHEMA chat_internal FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA chat_internal TO authenticated, service_role;

CREATE OR REPLACE FUNCTION chat_internal.can_select_message(_message_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.chat_messages m
    JOIN public.chat_thread_members tm ON tm.thread_id = m.thread_id
    WHERE m.id = _message_id AND tm.user_id = (SELECT auth.uid())
      AND m.thread_id IS NOT NULL AND m.deleted_for_everyone_at IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.chat_message_user_state us
        WHERE us.message_id = m.id AND us.user_id = (SELECT auth.uid())
      )
      AND (m.message_type = 'text' OR EXISTS (
        SELECT 1 FROM public.chat_message_attachments a
        WHERE a.message_id = m.id AND a.uploaded = true
      ))
  );
$function$;
REVOKE ALL ON FUNCTION chat_internal.can_select_message(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION chat_internal.can_select_message(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION chat_internal.is_sender_message(_message_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.chat_messages m
    JOIN public.chat_thread_members tm ON tm.thread_id = m.thread_id AND tm.user_id = (SELECT auth.uid())
    WHERE m.id = _message_id AND m.user_id = (SELECT auth.uid()) AND m.thread_id IS NOT NULL
  );
$function$;
REVOKE ALL ON FUNCTION chat_internal.is_sender_message(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION chat_internal.is_sender_message(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Thread members read legacy or visible messages" ON public.chat_messages;
CREATE POLICY "Thread members read legacy or visible messages" ON public.chat_messages
  FOR SELECT TO authenticated USING (
    (thread_id IS NULL AND user_id = (SELECT auth.uid()))
    OR (thread_id IS NOT NULL AND chat_internal.can_select_message(id))
  );

DROP POLICY IF EXISTS "Members read reactions on visible messages" ON public.chat_message_reactions;
CREATE POLICY "Members read reactions on visible messages" ON public.chat_message_reactions
  FOR SELECT TO authenticated USING (chat_internal.can_select_message(message_id));

DROP POLICY IF EXISTS "Members read their own visible message pins" ON public.chat_message_user_pins;
CREATE POLICY "Members read their own visible message pins" ON public.chat_message_user_pins
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) AND chat_internal.can_select_message(message_id));

DROP POLICY IF EXISTS "Members read visible shared pins" ON public.chat_message_shared_pins;
CREATE POLICY "Members read visible shared pins" ON public.chat_message_shared_pins
  FOR SELECT TO authenticated USING (chat_internal.can_select_message(message_id));

DROP POLICY IF EXISTS "Members read uploaded attachments and senders manage pending files" ON public.chat_message_attachments;
CREATE POLICY "Members read uploaded attachments and senders manage pending files" ON public.chat_message_attachments
  FOR SELECT TO authenticated USING (
    (uploaded = true AND chat_internal.can_select_message(message_id))
    OR chat_internal.is_sender_message(message_id)
  );

DROP POLICY IF EXISTS "Matched members read private chat attachments" ON storage.objects;
CREATE POLICY "Matched members read private chat attachments" ON storage.objects
  FOR SELECT TO authenticated USING (
    bucket_id = 'chatiamu-chat-media'
    AND EXISTS (
      SELECT 1 FROM public.chat_message_attachments a
      WHERE a.storage_path = storage.objects.name
        AND a.uploaded = true
        AND chat_internal.can_select_message(a.message_id)
    )
  );

DROP POLICY IF EXISTS "Matched members upload registered chat attachments" ON storage.objects;
CREATE POLICY "Matched members upload registered chat attachments" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (
    bucket_id = 'chatiamu-chat-media'
    AND EXISTS (
      SELECT 1 FROM public.chat_message_attachments a
      WHERE a.storage_path = storage.objects.name
        AND a.uploaded = false
        AND chat_internal.is_sender_message(a.message_id)
    )
  );

CREATE OR REPLACE FUNCTION public.chat_like_member_for_actor(_actor_id uuid, _target_user_id uuid)
RETURNS TABLE(matched boolean, thread_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_user_one uuid;
  v_user_two uuid;
  v_thread_id uuid;
  v_discoverable boolean;
BEGIN
  IF _actor_id IS NULL OR _target_user_id IS NULL OR _actor_id = _target_user_id THEN
    RAISE EXCEPTION 'Choose another signed-in member';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = _actor_id) THEN
    RAISE EXCEPTION 'Complete your profile first';
  END IF;
  SELECT p.is_discoverable INTO v_discoverable FROM public.profiles p WHERE p.id = _target_user_id;
  IF v_discoverable IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'This member is not available for discovery';
  END IF;
  INSERT INTO public.chat_likes (from_user_id, to_user_id) VALUES (_actor_id, _target_user_id)
    ON CONFLICT (from_user_id, to_user_id) DO NOTHING;
  IF EXISTS (SELECT 1 FROM public.chat_likes l WHERE l.from_user_id = _target_user_id AND l.to_user_id = _actor_id) THEN
    v_user_one := LEAST(_actor_id, _target_user_id);
    v_user_two := GREATEST(_actor_id, _target_user_id);
    PERFORM pg_advisory_xact_lock(hashtextextended(v_user_one::text || ':' || v_user_two::text, 0));
    SELECT cm.thread_id INTO v_thread_id
    FROM public.chat_matches cm
    WHERE cm.user_one = v_user_one AND cm.user_two = v_user_two;
    IF v_thread_id IS NULL THEN
      INSERT INTO public.chat_threads (created_by) VALUES (_actor_id) RETURNING id INTO v_thread_id;
      INSERT INTO public.chat_thread_members (thread_id, user_id) VALUES (v_thread_id, v_user_one), (v_thread_id, v_user_two);
      INSERT INTO public.chat_matches (user_one, user_two, thread_id) VALUES (v_user_one, v_user_two, v_thread_id);
      INSERT INTO public.chat_conversations (user_id, id, is_pinned)
        VALUES (v_user_one, v_thread_id::text, false), (v_user_two, v_thread_id::text, false)
        ON CONFLICT (user_id, id) DO NOTHING;
    END IF;
    PERFORM public.chat_emit_thread_change(v_thread_id);
    PERFORM public.chat_emit_user_change(_actor_id);
    PERFORM public.chat_emit_user_change(_target_user_id);
    RETURN QUERY SELECT true, v_thread_id;
  ELSE
    PERFORM public.chat_emit_user_change(_target_user_id);
    RETURN QUERY SELECT false, NULL::uuid;
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.identity_like_member_for_actor(_actor_id uuid, _target_chatiamu_id text)
RETURNS TABLE(matched boolean, thread_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_target_user_id uuid;
BEGIN
  IF _actor_id IS NULL OR upper(btrim(COALESCE(_target_chatiamu_id, ''))) !~ '^CH[A-Z0-9]{10}$' THEN
    RAISE EXCEPTION 'Choose a valid member profile';
  END IF;
  SELECT p.id INTO v_target_user_id
  FROM public.profiles p
  WHERE p.chatiamu_id = upper(btrim(_target_chatiamu_id));
  IF v_target_user_id IS NULL THEN
    RAISE EXCEPTION 'This member is not available';
  END IF;
  RETURN QUERY SELECT result.matched, result.thread_id
  FROM public.chat_like_member_for_actor(_actor_id, v_target_user_id) AS result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.identity_store_recovery_code_for_user(_user_id uuid, _code_hash text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF _user_id IS NULL OR COALESCE(_code_hash, '') !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'A signed-in account and valid recovery code are required';
  END IF;
  INSERT INTO public.identity_recovery_codes (user_id, code_hash)
  VALUES (_user_id, _code_hash)
  ON CONFLICT (user_id) DO UPDATE SET
    code_hash = EXCLUDED.code_hash,
    created_at = now(),
    used_at = NULL,
    claim_id = NULL,
    claimed_at = NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.chat_create_message_for_actor(
  _actor_id uuid,
  _message_id uuid,
  _thread_id uuid,
  _body text,
  _message_type text DEFAULT 'text',
  _reply_to_message_id uuid DEFAULT NULL,
  _forwarded_from_name text DEFAULT NULL,
  _forwarded_from_sent_at timestamptz DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_existing public.chat_messages%ROWTYPE;
BEGIN
  IF _actor_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.chat_thread_members tm WHERE tm.thread_id = _thread_id AND tm.user_id = _actor_id
  ) THEN
    RAISE EXCEPTION 'Only conversation members can send messages';
  END IF;
  IF _message_type NOT IN ('text', 'image', 'video', 'audio') THEN
    RAISE EXCEPTION 'Unsupported message type';
  END IF;
  IF _message_type = 'text' AND char_length(btrim(COALESCE(_body, ''))) = 0 THEN
    RAISE EXCEPTION 'Text messages cannot be empty';
  END IF;
  IF char_length(COALESCE(_body, '')) > 4000 THEN
    RAISE EXCEPTION 'Message is too long';
  END IF;
  IF _reply_to_message_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.chat_messages m
    WHERE m.id = _reply_to_message_id AND m.thread_id = _thread_id AND m.deleted_for_everyone_at IS NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.chat_message_user_state us
        WHERE us.message_id = m.id AND us.user_id = _actor_id
      )
  ) THEN
    RAISE EXCEPTION 'The replied-to message is not available';
  END IF;
  IF _forwarded_from_name IS NOT NULL AND char_length(_forwarded_from_name) > 80 THEN
    RAISE EXCEPTION 'Forward attribution is too long';
  END IF;
  INSERT INTO public.chat_conversations (user_id, id, is_pinned) VALUES (_actor_id, _thread_id::text, false)
    ON CONFLICT (user_id, id) DO NOTHING;
  INSERT INTO public.chat_messages (
    id, user_id, conversation_id, thread_id, body, message_type,
    reply_to_message_id, forwarded_from_name, forwarded_from_sent_at
  )
    VALUES (
      _message_id, _actor_id, _thread_id::text, _thread_id, COALESCE(_body, ''), _message_type,
      _reply_to_message_id, NULLIF(btrim(_forwarded_from_name), ''), _forwarded_from_sent_at
    )
    ON CONFLICT (id) DO NOTHING;
  SELECT m.* INTO v_existing FROM public.chat_messages m WHERE m.id = _message_id;
  IF v_existing.id IS NULL OR v_existing.user_id <> _actor_id OR v_existing.thread_id <> _thread_id THEN
    RAISE EXCEPTION 'Message could not be created';
  END IF;
  PERFORM public.chat_emit_thread_change(_thread_id);
  RETURN _message_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.chat_edit_message_for_actor(_actor_id uuid, _message_id uuid, _body text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_thread_id uuid;
BEGIN
  IF _actor_id IS NULL THEN
    RAISE EXCEPTION 'Sign in to edit messages';
  END IF;
  IF char_length(btrim(COALESCE(_body, ''))) = 0 OR char_length(_body) > 4000 THEN
    RAISE EXCEPTION 'Enter a message under 4000 characters';
  END IF;
  UPDATE public.chat_messages m SET body = _body, edited_at = now()
  WHERE m.id = _message_id AND m.user_id = _actor_id AND m.thread_id IS NOT NULL AND m.message_type = 'text'
    AND m.created_at + interval '48 hours' > now() AND m.deleted_for_everyone_at IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.chat_message_user_state us
      WHERE us.message_id = m.id AND us.user_id = _actor_id
    )
    AND EXISTS (
      SELECT 1 FROM public.chat_thread_members tm
      WHERE tm.thread_id = m.thread_id AND tm.user_id = _actor_id
    )
  RETURNING m.thread_id INTO v_thread_id;
  IF v_thread_id IS NULL THEN
    RAISE EXCEPTION 'This message cannot be edited';
  END IF;
  PERFORM public.chat_emit_thread_change(v_thread_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.chat_toggle_reaction_for_actor(
  _actor_id uuid,
  _message_id uuid,
  _emoji text,
  _active boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_thread_id uuid;
BEGIN
  IF _actor_id IS NULL THEN
    RAISE EXCEPTION 'Sign in to react to messages';
  END IF;
  IF char_length(COALESCE(_emoji, '')) NOT BETWEEN 1 AND 8 THEN
    RAISE EXCEPTION 'Choose one emoji reaction';
  END IF;
  SELECT m.thread_id INTO v_thread_id
  FROM public.chat_messages m
  JOIN public.chat_thread_members tm ON tm.thread_id = m.thread_id AND tm.user_id = _actor_id
  WHERE m.id = _message_id AND m.deleted_for_everyone_at IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.chat_message_user_state us
      WHERE us.message_id = m.id AND us.user_id = _actor_id
    );
  IF v_thread_id IS NULL THEN
    RAISE EXCEPTION 'This message is not available';
  END IF;
  IF _active THEN
    INSERT INTO public.chat_message_reactions (message_id, user_id, emoji)
    VALUES (_message_id, _actor_id, _emoji)
    ON CONFLICT (message_id, user_id, emoji) DO NOTHING;
  ELSE
    DELETE FROM public.chat_message_reactions
    WHERE message_id = _message_id AND user_id = _actor_id AND emoji = _emoji;
  END IF;
  PERFORM public.chat_emit_thread_change(v_thread_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.chat_set_message_pin_for_actor(
  _actor_id uuid,
  _message_id uuid,
  _scope text,
  _pinned boolean
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_thread_id uuid;
BEGIN
  IF _actor_id IS NULL THEN
    RAISE EXCEPTION 'Sign in to pin messages';
  END IF;
  IF _scope NOT IN ('me', 'everyone') THEN
    RAISE EXCEPTION 'Choose a personal or shared pin';
  END IF;
  SELECT m.thread_id INTO v_thread_id
  FROM public.chat_messages m
  JOIN public.chat_thread_members tm ON tm.thread_id = m.thread_id AND tm.user_id = _actor_id
  WHERE m.id = _message_id AND m.deleted_for_everyone_at IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.chat_message_user_state us
      WHERE us.message_id = m.id AND us.user_id = _actor_id
    );
  IF v_thread_id IS NULL THEN
    RAISE EXCEPTION 'This message is not available';
  END IF;
  IF _scope = 'me' AND _pinned THEN
    INSERT INTO public.chat_message_user_pins (message_id, user_id) VALUES (_message_id, _actor_id)
      ON CONFLICT DO NOTHING;
  ELSIF _scope = 'me' THEN
    DELETE FROM public.chat_message_user_pins WHERE message_id = _message_id AND user_id = _actor_id;
  ELSIF _pinned THEN
    INSERT INTO public.chat_message_shared_pins (message_id, pinned_by) VALUES (_message_id, _actor_id)
      ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM public.chat_message_shared_pins WHERE message_id = _message_id;
  END IF;
  PERFORM public.chat_emit_thread_change(v_thread_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.chat_delete_message_for_actor(_actor_id uuid, _message_id uuid, _scope text)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_thread_id uuid;
  v_undo_until timestamptz := now() + interval '5 seconds';
  v_rows integer;
BEGIN
  IF _actor_id IS NULL THEN
    RAISE EXCEPTION 'Sign in to delete messages';
  END IF;
  IF _scope NOT IN ('me', 'everyone') THEN
    RAISE EXCEPTION 'Choose who to delete this message for';
  END IF;
  SELECT m.thread_id INTO v_thread_id
  FROM public.chat_messages m
  JOIN public.chat_thread_members tm ON tm.thread_id = m.thread_id AND tm.user_id = _actor_id
  WHERE m.id = _message_id
    AND m.thread_id IS NOT NULL
    AND m.deleted_for_everyone_at IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.chat_message_user_state us
      WHERE us.message_id = m.id AND us.user_id = _actor_id
    );
  IF v_thread_id IS NULL THEN
    RAISE EXCEPTION 'This message is not available';
  END IF;
  IF _scope = 'me' THEN
    INSERT INTO public.chat_message_user_state (message_id, user_id, undo_until)
    VALUES (_message_id, _actor_id, v_undo_until)
    ON CONFLICT DO NOTHING;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows = 0 THEN
      RAISE EXCEPTION 'This message was already hidden';
    END IF;
    PERFORM public.chat_emit_user_change(_actor_id);
  ELSE
    UPDATE public.chat_messages
    SET deleted_for_everyone_at = now(), delete_undo_until = v_undo_until, deleted_by = _actor_id
    WHERE id = _message_id
      AND thread_id = v_thread_id
      AND user_id = _actor_id
      AND deleted_for_everyone_at IS NULL;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows = 0 THEN
      RAISE EXCEPTION 'You can only delete your own message for everyone';
    END IF;
    PERFORM public.chat_emit_thread_change(v_thread_id);
  END IF;
  RETURN v_undo_until;
END;
$function$;

CREATE OR REPLACE FUNCTION public.chat_undo_message_deletion_for_actor(_actor_id uuid, _message_id uuid, _scope text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_thread_id uuid;
  v_rows integer;
BEGIN
  IF _actor_id IS NULL THEN
    RETURN false;
  END IF;
  IF _scope = 'me' THEN
    SELECT m.thread_id INTO v_thread_id
    FROM public.chat_messages m
    JOIN public.chat_thread_members tm ON tm.thread_id = m.thread_id AND tm.user_id = _actor_id
    WHERE m.id = _message_id;
    IF v_thread_id IS NULL THEN
      RETURN false;
    END IF;
    DELETE FROM public.chat_message_user_state
    WHERE message_id = _message_id AND user_id = _actor_id AND undo_until > now();
    GET DIAGNOSTICS v_rows = ROW_COUNT;
  ELSIF _scope = 'everyone' THEN
    UPDATE public.chat_messages m
    SET deleted_for_everyone_at = NULL, delete_undo_until = NULL, deleted_by = NULL
    WHERE m.id = _message_id
      AND m.deleted_by = _actor_id
      AND m.deleted_for_everyone_at IS NOT NULL
      AND m.delete_undo_until > now()
      AND EXISTS (
        SELECT 1 FROM public.chat_thread_members tm
        WHERE tm.thread_id = m.thread_id AND tm.user_id = _actor_id
      )
    RETURNING m.thread_id INTO v_thread_id;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
  ELSE
    RAISE EXCEPTION 'Choose a valid delete scope';
  END IF;
  IF v_rows = 0 THEN
    RETURN false;
  END IF;
  IF _scope = 'me' THEN
    PERFORM public.chat_emit_user_change(_actor_id);
  ELSE
    PERFORM public.chat_emit_thread_change(v_thread_id);
  END IF;
  RETURN true;
END;
$function$;

CREATE OR REPLACE FUNCTION public.chat_get_pending_deletions_for_actor(_actor_id uuid)
RETURNS TABLE(message_id uuid, thread_id uuid, delete_scope text, undo_until timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT s.message_id, m.thread_id, 'me'::text, s.undo_until
  FROM public.chat_message_user_state s
  JOIN public.chat_messages m ON m.id = s.message_id
  JOIN public.chat_thread_members tm ON tm.thread_id = m.thread_id AND tm.user_id = _actor_id
  WHERE _actor_id IS NOT NULL AND s.user_id = _actor_id AND s.undo_until > now()
  UNION ALL
  SELECT m.id, m.thread_id, 'everyone'::text, m.delete_undo_until
  FROM public.chat_messages m
  JOIN public.chat_thread_members tm ON tm.thread_id = m.thread_id AND tm.user_id = _actor_id
  WHERE _actor_id IS NOT NULL
    AND m.deleted_by = _actor_id
    AND m.deleted_for_everyone_at IS NOT NULL
    AND m.delete_undo_until > now();
$function$;

CREATE OR REPLACE FUNCTION public.chat_add_attachment_for_actor(
  _actor_id uuid,
  _message_id uuid,
  _storage_path text,
  _media_type text,
  _file_name text,
  _file_size bigint
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_attachment_id uuid;
  v_thread_id uuid;
  v_message_type text;
BEGIN
  IF _actor_id IS NULL THEN
    RAISE EXCEPTION 'Sign in to add attachments';
  END IF;
  SELECT m.thread_id, m.message_type INTO v_thread_id, v_message_type
  FROM public.chat_messages m
  JOIN public.chat_thread_members tm ON tm.thread_id = m.thread_id AND tm.user_id = _actor_id
  WHERE m.id = _message_id AND m.user_id = _actor_id AND m.deleted_for_everyone_at IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.chat_message_user_state us
      WHERE us.message_id = m.id AND us.user_id = _actor_id
    );
  IF v_thread_id IS NULL OR _media_type NOT IN ('image', 'video', 'audio') OR _media_type <> v_message_type
     OR _file_size NOT BETWEEN 1 AND 52428800 OR char_length(COALESCE(_file_name, '')) NOT BETWEEN 1 AND 180
     OR _storage_path NOT LIKE v_thread_id::text || '/' || _message_id::text || '/%' OR _storage_path LIKE '%..%' THEN
    RAISE EXCEPTION 'This attachment is not valid for the message';
  END IF;
  INSERT INTO public.chat_message_attachments (message_id, storage_path, media_type, file_name, file_size)
  VALUES (_message_id, _storage_path, _media_type, _file_name, _file_size)
  RETURNING id INTO v_attachment_id;
  RETURN v_attachment_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.chat_finalize_attachment_for_actor(_actor_id uuid, _attachment_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_thread_id uuid;
  v_path text;
BEGIN
  IF _actor_id IS NULL THEN
    RAISE EXCEPTION 'Sign in to finalize attachments';
  END IF;
  SELECT m.thread_id, a.storage_path INTO v_thread_id, v_path
  FROM public.chat_message_attachments a
  JOIN public.chat_messages m ON m.id = a.message_id
  JOIN public.chat_thread_members tm ON tm.thread_id = m.thread_id AND tm.user_id = _actor_id
  WHERE a.id = _attachment_id AND m.user_id = _actor_id AND a.uploaded = false AND m.deleted_for_everyone_at IS NULL;
  IF v_thread_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'chatiamu-chat-media' AND o.name = v_path
  ) THEN
    RAISE EXCEPTION 'Attachment upload was not found';
  END IF;
  UPDATE public.chat_message_attachments SET uploaded = true WHERE id = _attachment_id;
  PERFORM public.chat_emit_thread_change(v_thread_id);
END;
$function$;

CREATE OR REPLACE FUNCTION public.chat_remove_attachment_for_actor(_actor_id uuid, _attachment_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_thread_id uuid;
BEGIN
  IF _actor_id IS NULL THEN
    RETURN;
  END IF;
  DELETE FROM public.chat_message_attachments a USING public.chat_messages m
  WHERE a.id = _attachment_id AND m.id = a.message_id AND m.user_id = _actor_id AND m.thread_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.chat_thread_members tm
      WHERE tm.thread_id = m.thread_id AND tm.user_id = _actor_id
    )
  RETURNING m.thread_id INTO v_thread_id;
  IF v_thread_id IS NOT NULL THEN
    PERFORM public.chat_emit_thread_change(v_thread_id);
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.chat_mark_thread_delivered_for_actor(_actor_id uuid, _thread_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_rows integer;
BEGIN
  IF _actor_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.chat_thread_members tm WHERE tm.thread_id = _thread_id AND tm.user_id = _actor_id
  ) THEN
    RAISE EXCEPTION 'Only thread members can update delivery status';
  END IF;
  UPDATE public.chat_messages m SET delivery_status = 'delivered', delivered_at = now()
  WHERE m.thread_id = _thread_id AND m.user_id <> _actor_id AND m.delivery_status = 'sent' AND m.deleted_for_everyone_at IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.chat_message_user_state us
      WHERE us.message_id = m.id AND us.user_id = _actor_id
    );
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows > 0 THEN
    PERFORM public.chat_emit_thread_change(_thread_id);
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.chat_mark_thread_read_for_actor(_actor_id uuid, _thread_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_rows integer;
BEGIN
  IF _actor_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.chat_thread_members tm WHERE tm.thread_id = _thread_id AND tm.user_id = _actor_id
  ) THEN
    RAISE EXCEPTION 'Only thread members can mark a conversation read';
  END IF;
  UPDATE public.chat_thread_members SET last_read_at = now()
  WHERE thread_id = _thread_id AND user_id = _actor_id;
  UPDATE public.chat_messages m SET delivery_status = 'read', delivered_at = COALESCE(m.delivered_at, now()), read_at = now()
  WHERE m.thread_id = _thread_id AND m.user_id <> _actor_id AND m.delivery_status <> 'read' AND m.deleted_for_everyone_at IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.chat_message_user_state us
      WHERE us.message_id = m.id AND us.user_id = _actor_id
    );
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows > 0 THEN
    PERFORM public.chat_emit_thread_change(_thread_id);
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.chat_like_member_for_actor(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_like_member_for_actor(uuid, uuid) TO service_role;

REVOKE ALL ON FUNCTION public.identity_like_member_for_actor(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.identity_like_member_for_actor(uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.identity_store_recovery_code_for_user(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.identity_store_recovery_code_for_user(uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.chat_create_message_for_actor(uuid, uuid, uuid, text, text, uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_create_message_for_actor(uuid, uuid, uuid, text, text, uuid, text, timestamptz) TO service_role;

REVOKE ALL ON FUNCTION public.chat_edit_message_for_actor(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_edit_message_for_actor(uuid, uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.chat_toggle_reaction_for_actor(uuid, uuid, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_toggle_reaction_for_actor(uuid, uuid, text, boolean) TO service_role;

REVOKE ALL ON FUNCTION public.chat_set_message_pin_for_actor(uuid, uuid, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_set_message_pin_for_actor(uuid, uuid, text, boolean) TO service_role;

REVOKE ALL ON FUNCTION public.chat_delete_message_for_actor(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_delete_message_for_actor(uuid, uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.chat_undo_message_deletion_for_actor(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_undo_message_deletion_for_actor(uuid, uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.chat_get_pending_deletions_for_actor(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_get_pending_deletions_for_actor(uuid) TO service_role;

REVOKE ALL ON FUNCTION public.chat_add_attachment_for_actor(uuid, uuid, text, text, text, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_add_attachment_for_actor(uuid, uuid, text, text, text, bigint) TO service_role;

REVOKE ALL ON FUNCTION public.chat_finalize_attachment_for_actor(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_finalize_attachment_for_actor(uuid, uuid) TO service_role;

REVOKE ALL ON FUNCTION public.chat_remove_attachment_for_actor(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_remove_attachment_for_actor(uuid, uuid) TO service_role;

REVOKE ALL ON FUNCTION public.chat_mark_thread_delivered_for_actor(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_mark_thread_delivered_for_actor(uuid, uuid) TO service_role;

REVOKE ALL ON FUNCTION public.chat_mark_thread_read_for_actor(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_mark_thread_read_for_actor(uuid, uuid) TO service_role;

REVOKE ALL ON FUNCTION public.chat_can_select_message(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chat_is_sender_message(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chat_like_member(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chat_create_message(uuid, uuid, text, text, uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chat_edit_message(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chat_toggle_reaction(uuid, text, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chat_set_message_pin(uuid, text, boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chat_delete_message(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chat_undo_message_deletion(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chat_get_pending_deletions() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chat_add_attachment(uuid, text, text, text, bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chat_finalize_attachment(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chat_remove_attachment(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chat_mark_thread_delivered(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.chat_mark_thread_read(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.identity_like_member(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.identity_store_recovery_code(text) FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.chat_can_select_message(uuid) IS 'DEPRECATED: replaced by chat_internal.can_select_message';
COMMENT ON FUNCTION public.chat_is_sender_message(uuid) IS 'DEPRECATED: replaced by chat_internal.is_sender_message';
COMMENT ON FUNCTION public.chat_like_member(uuid) IS 'DEPRECATED: replaced by public.chat_like_member_for_actor';
COMMENT ON FUNCTION public.chat_create_message(uuid, uuid, text, text, uuid, text, timestamptz) IS 'DEPRECATED: replaced by public.chat_create_message_for_actor';
COMMENT ON FUNCTION public.chat_edit_message(uuid, text) IS 'DEPRECATED: replaced by public.chat_edit_message_for_actor';
COMMENT ON FUNCTION public.chat_toggle_reaction(uuid, text, boolean) IS 'DEPRECATED: replaced by public.chat_toggle_reaction_for_actor';
COMMENT ON FUNCTION public.chat_set_message_pin(uuid, text, boolean) IS 'DEPRECATED: replaced by public.chat_set_message_pin_for_actor';
COMMENT ON FUNCTION public.chat_delete_message(uuid, text) IS 'DEPRECATED: replaced by public.chat_delete_message_for_actor';
COMMENT ON FUNCTION public.chat_undo_message_deletion(uuid, text) IS 'DEPRECATED: replaced by public.chat_undo_message_deletion_for_actor';
COMMENT ON FUNCTION public.chat_get_pending_deletions() IS 'DEPRECATED: replaced by public.chat_get_pending_deletions_for_actor';
COMMENT ON FUNCTION public.chat_add_attachment(uuid, text, text, text, bigint) IS 'DEPRECATED: replaced by public.chat_add_attachment_for_actor';
COMMENT ON FUNCTION public.chat_finalize_attachment(uuid) IS 'DEPRECATED: replaced by public.chat_finalize_attachment_for_actor';
COMMENT ON FUNCTION public.chat_remove_attachment(uuid) IS 'DEPRECATED: replaced by public.chat_remove_attachment_for_actor';
COMMENT ON FUNCTION public.chat_mark_thread_delivered(uuid) IS 'DEPRECATED: replaced by public.chat_mark_thread_delivered_for_actor';
COMMENT ON FUNCTION public.chat_mark_thread_read(uuid) IS 'DEPRECATED: replaced by public.chat_mark_thread_read_for_actor';
COMMENT ON FUNCTION public.identity_like_member(text) IS 'DEPRECATED: replaced by public.identity_like_member_for_actor';
COMMENT ON FUNCTION public.identity_store_recovery_code(text) IS 'DEPRECATED: replaced by public.identity_store_recovery_code_for_user';