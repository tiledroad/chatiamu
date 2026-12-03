CREATE OR REPLACE FUNCTION public.chat_delete_message(_message_id uuid, _scope text)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_thread_id uuid;
  v_undo_until timestamptz := now() + interval '5 seconds';
  v_rows integer;
BEGIN
  IF _scope NOT IN ('me', 'everyone') THEN
    RAISE EXCEPTION 'Choose who to delete this message for';
  END IF;

  SELECT m.thread_id INTO v_thread_id
  FROM public.chat_messages m
  JOIN public.chat_thread_members tm ON tm.thread_id = m.thread_id AND tm.user_id = v_actor
  WHERE m.id = _message_id
    AND m.thread_id IS NOT NULL
    AND m.deleted_for_everyone_at IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM public.chat_message_user_state us
      WHERE us.message_id = m.id AND us.user_id = v_actor
    );
  IF v_thread_id IS NULL THEN
    RAISE EXCEPTION 'This message is not available';
  END IF;

  IF _scope = 'me' THEN
    INSERT INTO public.chat_message_user_state (message_id, user_id, undo_until)
    VALUES (_message_id, v_actor, v_undo_until)
    ON CONFLICT DO NOTHING;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows = 0 THEN
      RAISE EXCEPTION 'This message was already hidden';
    END IF;
    PERFORM public.chat_emit_user_change(v_actor);
  ELSE
    UPDATE public.chat_messages
    SET deleted_for_everyone_at = now(), delete_undo_until = v_undo_until, deleted_by = v_actor
    WHERE id = _message_id
      AND thread_id = v_thread_id
      AND user_id = v_actor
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
REVOKE ALL ON FUNCTION public.chat_delete_message(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_delete_message(uuid, text) TO authenticated, service_role;