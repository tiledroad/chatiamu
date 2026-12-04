CREATE TABLE public.chat_name_senders (
 thread_id uuid NOT NULL REFERENCES public.chat_threads(id),
 user_id uuid NOT NULL,
 PRIMARY KEY (thread_id, user_id)
);
GRANT ALL ON public.chat_name_senders TO service_role;
ALTER TABLE public.chat_name_senders ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.chat_custom_names (
 thread_id uuid NOT NULL REFERENCES public.chat_threads(id),
 user_id uuid NOT NULL,
 custom_name text NOT NULL,
 PRIMARY KEY (thread_id, user_id),
 CONSTRAINT chat_custom_name_length CHECK (char_length(btrim(custom_name)) BETWEEN 1 AND 80)
);
GRANT ALL ON public.chat_custom_names TO service_role;
ALTER TABLE public.chat_custom_names ENABLE ROW LEVEL SECURITY;
INSERT INTO public.chat_name_senders(thread_id,user_id)
SELECT DISTINCT m.thread_id,m.user_id FROM public.chat_messages m
JOIN public.chat_thread_members tm ON tm.thread_id=m.thread_id AND tm.user_id=m.user_id
WHERE m.thread_id IS NOT NULL ON CONFLICT DO NOTHING;
CREATE FUNCTION public.chat_remember_name_sender() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF NEW.thread_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.chat_thread_members WHERE thread_id=NEW.thread_id AND user_id=NEW.user_id) THEN
 INSERT INTO public.chat_name_senders(thread_id,user_id) VALUES(NEW.thread_id,NEW.user_id) ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.chat_remember_name_sender() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER chat_remember_name_sender AFTER INSERT ON public.chat_messages FOR EACH ROW EXECUTE FUNCTION public.chat_remember_name_sender();
CREATE FUNCTION public.chat_load_names_for_actor(_actor_id uuid)
RETURNS TABLE(thread_id uuid, custom_name text, can_customize boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT tm.thread_id,n.custom_name,
 (SELECT count(*)=2 FROM public.chat_name_senders s JOIN public.chat_thread_members members ON members.thread_id=s.thread_id AND members.user_id=s.user_id WHERE s.thread_id=tm.thread_id)
 FROM public.chat_thread_members tm LEFT JOIN public.chat_custom_names n ON n.thread_id=tm.thread_id AND n.user_id=_actor_id
 WHERE tm.user_id=_actor_id;
$$;
REVOKE ALL ON FUNCTION public.chat_load_names_for_actor(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.chat_load_names_for_actor(uuid) TO service_role;
CREATE FUNCTION public.chat_save_name_for_actor(_actor_id uuid,_thread_id uuid,_name text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.chat_thread_members WHERE thread_id=_thread_id AND user_id=_actor_id)
 OR (SELECT count(*) FROM public.chat_name_senders s JOIN public.chat_thread_members tm ON tm.thread_id=s.thread_id AND tm.user_id=s.user_id WHERE s.thread_id=_thread_id) <> 2 THEN
 RAISE EXCEPTION 'Both participants must have sent messages';
 END IF;
 IF _name IS NULL OR btrim(_name)='' THEN
 DELETE FROM public.chat_custom_names WHERE thread_id=_thread_id AND user_id=_actor_id;
 ELSE
 INSERT INTO public.chat_custom_names(thread_id,user_id,custom_name) VALUES(_thread_id,_actor_id,btrim(_name))
 ON CONFLICT(thread_id,user_id) DO UPDATE SET custom_name=excluded.custom_name;
 END IF;
 PERFORM public.chat_emit_user_change(_actor_id);
END $$;
REVOKE ALL ON FUNCTION public.chat_save_name_for_actor(uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.chat_save_name_for_actor(uuid,uuid,text) TO service_role;