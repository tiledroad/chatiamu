CREATE TABLE public.profile_visit_preferences (
 user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
 anonymous_browsing boolean NOT NULL DEFAULT false
);
GRANT ALL ON public.profile_visit_preferences TO service_role;
ALTER TABLE public.profile_visit_preferences ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.profile_visits (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 visitor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
 is_anonymous boolean NOT NULL,
 visited_at timestamptz NOT NULL DEFAULT now(),
 CHECK (owner_id <> visitor_id)
);
GRANT ALL ON public.profile_visits TO service_role;
ALTER TABLE public.profile_visits ENABLE ROW LEVEL SECURITY;
CREATE INDEX profile_visits_owner_time ON public.profile_visits(owner_id, visited_at DESC, id DESC);
CREATE FUNCTION public.profile_record_visit_for_actor(_actor_id uuid, _target_chatiamu_id text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_owner uuid; v_anonymous boolean;
BEGIN
 IF _actor_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.profiles WHERE id = _actor_id) THEN RAISE EXCEPTION 'Sign in to view profiles'; END IF;
 SELECT id INTO v_owner FROM public.profiles WHERE chatiamu_id = upper(btrim(_target_chatiamu_id));
 IF v_owner IS NULL OR v_owner = _actor_id THEN RETURN; END IF;
 SELECT COALESCE((SELECT anonymous_browsing FROM public.profile_visit_preferences WHERE user_id = _actor_id), false) INTO v_anonymous;
 INSERT INTO public.profile_visits(owner_id, visitor_id, is_anonymous) VALUES(v_owner, _actor_id, v_anonymous);
END; $$;
REVOKE ALL ON FUNCTION public.profile_record_visit_for_actor(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.profile_record_visit_for_actor(uuid,text) TO service_role;
CREATE FUNCTION public.profile_list_visitors_for_actor(_actor_id uuid, _offset integer DEFAULT 0)
RETURNS TABLE(visit_id uuid, visited_at timestamptz, is_anonymous boolean, chatiamu_id text, display_name text, avatar_path text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF _actor_id IS NULL THEN RAISE EXCEPTION 'Sign in to see visitors'; END IF;
 RETURN QUERY SELECT v.id, v.visited_at, v.is_anonymous,
 CASE WHEN v.is_anonymous THEN NULL ELSE p.chatiamu_id END,
 CASE WHEN v.is_anonymous THEN NULL ELSE p.display_name END,
 CASE WHEN v.is_anonymous THEN NULL ELSE p.avatar_path END
 FROM public.profile_visits v JOIN public.profiles p ON p.id = v.visitor_id
 WHERE v.owner_id = _actor_id ORDER BY v.visited_at DESC, v.id DESC LIMIT 31 OFFSET greatest(0, least(_offset, 10000));
END; $$;
REVOKE ALL ON FUNCTION public.profile_list_visitors_for_actor(uuid,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.profile_list_visitors_for_actor(uuid,integer) TO service_role;