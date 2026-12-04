REVOKE ALL ON TABLE public.chat_custom_names, public.chat_name_senders FROM anon, authenticated;
GRANT ALL ON TABLE public.chat_custom_names, public.chat_name_senders TO service_role;