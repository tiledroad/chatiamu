-- Run against an isolated two-member test thread through the privileged test runner.
-- All assertions roll back on failure; production member records are never selected.
DO $$
DECLARE
  actor uuid := 'a7bb413c-0c32-4452-bafd-9f1fda056c59';
  peer uuid := 'b41d5149-341c-44f8-8b15-d2f9cb78f186';
  thread uuid := 'aa713ba7-3d6e-4ddd-85b5-12710d52ed1a';
  allowed boolean;
  rejected boolean := false;
BEGIN
  DELETE FROM public.chat_custom_names WHERE thread_id=thread;
  DELETE FROM public.chat_name_senders WHERE thread_id=thread;
  SELECT can_customize INTO allowed FROM public.chat_load_names_for_actor(actor) WHERE thread_id=thread;
  ASSERT allowed=false, 'A match without messages must not unlock naming';
  INSERT INTO public.chat_name_senders(thread_id,user_id) VALUES(thread,actor);
  SELECT can_customize INTO allowed FROM public.chat_load_names_for_actor(actor) WHERE thread_id=thread;
  ASSERT allowed=false, 'A message without a reply must not unlock naming';
  BEGIN
    PERFORM public.chat_save_name_for_actor(actor,thread,'Forbidden name');
  EXCEPTION WHEN OTHERS THEN
    rejected := true;
  END;
  ASSERT rejected, 'The database must reject naming without a reply';
  INSERT INTO public.chat_name_senders(thread_id,user_id) VALUES(thread,peer);
  SELECT can_customize INTO allowed FROM public.chat_load_names_for_actor(actor) WHERE thread_id=thread;
  ASSERT allowed=true, 'Messages from both people must unlock naming';
  PERFORM public.chat_save_name_for_actor(actor,thread,'First name');
  PERFORM public.chat_save_name_for_actor(actor,thread,'Updated name');
  ASSERT EXISTS(SELECT 1 FROM public.chat_load_names_for_actor(actor) WHERE thread_id=thread AND custom_name='Updated name'), 'An eligible person may customise repeatedly';
  ASSERT EXISTS(SELECT 1 FROM public.chat_load_names_for_actor(peer) WHERE thread_id=thread AND custom_name IS NULL), 'Names must stay private to their owner';
  PERFORM public.chat_save_name_for_actor(actor,thread,'');
  ASSERT EXISTS(SELECT 1 FROM public.chat_load_names_for_actor(actor) WHERE thread_id=thread AND custom_name IS NULL), 'Clearing a name restores the profile name';
  ASSERT NOT has_table_privilege('authenticated','public.chat_custom_names','SELECT'), 'Direct browser reads must be denied';
  ASSERT NOT has_function_privilege('authenticated','public.chat_save_name_for_actor(uuid,uuid,text)','EXECUTE'), 'Direct browser mutations must be denied';
END $$;