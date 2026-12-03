DROP POLICY IF EXISTS "CHATIAMU members read own private profile photos" ON storage.objects;
DROP POLICY IF EXISTS "CHATIAMU members upload own private profile photos" ON storage.objects;
DROP POLICY IF EXISTS "CHATIAMU members replace own private profile photos" ON storage.objects;
DROP POLICY IF EXISTS "CHATIAMU members remove own private profile photos" ON storage.objects;

CREATE POLICY "CHATIAMU members read own private profile photos" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'chatiamu-profile-photos' AND owner_id = (SELECT auth.uid())::text);
CREATE POLICY "CHATIAMU members upload own private profile photos" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'chatiamu-profile-photos' AND owner_id = (SELECT auth.uid())::text);
CREATE POLICY "CHATIAMU members replace own private profile photos" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'chatiamu-profile-photos' AND owner_id = (SELECT auth.uid())::text)
  WITH CHECK (bucket_id = 'chatiamu-profile-photos' AND owner_id = (SELECT auth.uid())::text);
CREATE POLICY "CHATIAMU members remove own private profile photos" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'chatiamu-profile-photos' AND owner_id = (SELECT auth.uid())::text);