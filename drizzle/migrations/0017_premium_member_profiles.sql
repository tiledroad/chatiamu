CREATE TABLE public.profile_details (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  date_of_birth date,
  gender text NOT NULL DEFAULT '',
  pronouns text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  occupation text NOT NULL DEFAULT '',
  education text NOT NULL DEFAULT '',
  height_cm smallint,
  relationship_goal text NOT NULL DEFAULT '',
  children text NOT NULL DEFAULT '',
  family_plans text NOT NULL DEFAULT '',
  drinking text NOT NULL DEFAULT '',
  smoking text NOT NULL DEFAULT '',
  exercise text NOT NULL DEFAULT '',
  pets text NOT NULL DEFAULT '',
  religion text NOT NULL DEFAULT '',
  interests text[] NOT NULL DEFAULT ARRAY[]::text[],
  prompt_one text NOT NULL DEFAULT '',
  answer_one text NOT NULL DEFAULT '',
  prompt_two text NOT NULL DEFAULT '',
  answer_two text NOT NULL DEFAULT '',
  prompt_three text NOT NULL DEFAULT '',
  answer_three text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profile_details_height_range CHECK (height_cm IS NULL OR height_cm BETWEEN 90 AND 250),
  CONSTRAINT profile_details_prompt_lengths CHECK (
    char_length(prompt_one) <= 120 AND char_length(answer_one) <= 400 AND
    char_length(prompt_two) <= 120 AND char_length(answer_two) <= 400 AND
    char_length(prompt_three) <= 120 AND char_length(answer_three) <= 400
  )
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profile_details TO authenticated;
GRANT ALL ON public.profile_details TO service_role;
ALTER TABLE public.profile_details ENABLE ROW LEVEL SECURITY;
CREATE POLICY profile_details_select_own ON public.profile_details FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY profile_details_insert_own ON public.profile_details FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY profile_details_update_own ON public.profile_details FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY profile_details_delete_own ON public.profile_details FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE TABLE public.profile_gallery (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  storage_path text NOT NULL UNIQUE,
  media_type text NOT NULL CHECK (media_type IN ('image', 'video')),
  file_name text NOT NULL CHECK (char_length(file_name) BETWEEN 1 AND 180),
  file_size integer NOT NULL CHECK (file_size > 0 AND file_size <= 52428800),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profile_gallery TO authenticated;
GRANT ALL ON public.profile_gallery TO service_role;
ALTER TABLE public.profile_gallery ENABLE ROW LEVEL SECURITY;
CREATE POLICY profile_gallery_select_own ON public.profile_gallery FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY profile_gallery_insert_own ON public.profile_gallery FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY profile_gallery_update_own ON public.profile_gallery FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY profile_gallery_delete_own ON public.profile_gallery FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

CREATE FUNCTION public.enforce_profile_gallery_limit()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  existing_count integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(NEW.user_id::text), hashtext(NEW.media_type));
  SELECT count(*) INTO existing_count
  FROM public.profile_gallery
  WHERE user_id = NEW.user_id
    AND media_type = NEW.media_type
    AND id IS DISTINCT FROM NEW.id;
  IF existing_count >= 10 THEN
    RAISE EXCEPTION 'A profile may contain up to 10 % items.', NEW.media_type USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER profile_gallery_limit_before_write
BEFORE INSERT OR UPDATE OF user_id, media_type ON public.profile_gallery
FOR EACH ROW EXECUTE FUNCTION public.enforce_profile_gallery_limit();
REVOKE ALL ON FUNCTION public.enforce_profile_gallery_limit() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enforce_profile_gallery_limit() TO service_role;

CREATE POLICY profile_gallery_storage_select_own ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'chatiamu-profile-gallery' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY profile_gallery_storage_insert_own ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'chatiamu-profile-gallery' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY profile_gallery_storage_delete_own ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'chatiamu-profile-gallery' AND (storage.foldername(name))[1] = (select auth.uid())::text);