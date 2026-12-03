CREATE POLICY "Members can read profiles connected by likes" ON public.profiles
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.chat_likes l
    WHERE (l.from_user_id = profiles.id AND l.to_user_id = (SELECT auth.uid()))
       OR (l.to_user_id = profiles.id AND l.from_user_id = (SELECT auth.uid()))
  ));