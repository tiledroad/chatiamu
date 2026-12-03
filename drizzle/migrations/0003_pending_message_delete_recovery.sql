CREATE OR REPLACE FUNCTION public.chat_get_pending_deletions()
RETURNS TABLE(message_id uuid, thread_id uuid, delete_scope text, undo_until timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT s.message_id, m.thread_id, 'me'::text, s.undo_until
  FROM public.chat_message_user_state s
  JOIN public.chat_messages m ON m.id = s.message_id
  JOIN public.chat_thread_members tm ON tm.thread_id = m.thread_id AND tm.user_id = (SELECT auth.uid())
  WHERE s.user_id = (SELECT auth.uid()) AND s.undo_until > now()
  UNION ALL
  SELECT m.id, m.thread_id, 'everyone'::text, m.delete_undo_until
  FROM public.chat_messages m
  JOIN public.chat_thread_members tm ON tm.thread_id = m.thread_id AND tm.user_id = (SELECT auth.uid())
  WHERE m.deleted_by = (SELECT auth.uid())
    AND m.deleted_for_everyone_at IS NOT NULL
    AND m.delete_undo_until > now();
$function$;
REVOKE ALL ON FUNCTION public.chat_get_pending_deletions() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.chat_get_pending_deletions() TO authenticated, service_role;