DROP FUNCTION IF EXISTS public.profile_list_visitors_for_actor(uuid, integer);
DROP FUNCTION IF EXISTS public.profile_list_visitors_for_actor(uuid, integer, boolean);

CREATE FUNCTION public.profile_list_visitors_for_actor(_actor_id uuid, _offset integer DEFAULT 0, _newest_first boolean DEFAULT true)
RETURNS TABLE(visit_id uuid, visited_at timestamptz, is_anonymous boolean, chatiamu_id text, display_name text, avatar_path text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF _actor_id IS NULL THEN RAISE EXCEPTION 'Sign in to see visitors'; END IF;
  IF _newest_first THEN
    RETURN QUERY SELECT v.id, v.visited_at, v.is_anonymous,
      CASE WHEN v.is_anonymous THEN NULL ELSE p.chatiamu_id END,
      CASE WHEN v.is_anonymous THEN NULL ELSE p.display_name END,
      CASE WHEN v.is_anonymous THEN NULL ELSE p.avatar_path END
    FROM public.profile_visits v JOIN public.profiles p ON p.id = v.visitor_id
    WHERE v.owner_id = _actor_id
    ORDER BY v.visited_at DESC, v.id DESC
    LIMIT 31 OFFSET greatest(0, least(_offset, 10000));
  ELSE
    RETURN QUERY SELECT v.id, v.visited_at, v.is_anonymous,
      CASE WHEN v.is_anonymous THEN NULL ELSE p.chatiamu_id END,
      CASE WHEN v.is_anonymous THEN NULL ELSE p.display_name END,
      CASE WHEN v.is_anonymous THEN NULL ELSE p.avatar_path END
    FROM public.profile_visits v JOIN public.profiles p ON p.id = v.visitor_id
    WHERE v.owner_id = _actor_id
    ORDER BY v.visited_at ASC, v.id ASC
    LIMIT 31 OFFSET greatest(0, least(_offset, 10000));
  END IF;
END; $$;

REVOKE ALL ON FUNCTION public.profile_list_visitors_for_actor(uuid, integer, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.profile_list_visitors_for_actor(uuid, integer, boolean) TO service_role;