DROP POLICY IF EXISTS "Members can read discoverable profiles and their matches" ON public.profiles;
DROP POLICY IF EXISTS "Members can read profiles connected by likes" ON public.profiles;
CREATE POLICY "Members can read discoverable profiles and their matches" ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR is_discoverable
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