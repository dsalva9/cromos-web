-- Migration: 20261217163000_optimize_trade_matching_rpcs.sql
-- Description: Fix statement timeouts (57014) and status/count mismatch bugs in
--   find_users_with_duplicate_slot and find_mutual_traders.
--
-- Root causes fixed:
--   1. user_template_progress had no covering index on (copy_id, status, slot_id)
--      or partial index on (copy_id, slot_id) WHERE status = 'duplicate', causing
--      both RPCs to fan out across 150k-1M heap rows (110+ MB random I/O on 256 MB
--      shared_buffers) and exceed the 8s authenticated statement_timeout.
--   2. Both RPCs checked (status = 'missing' OR count = 0), which matched all
--      status = 'owned' rows (update_template_progress forces count = 0 for both
--      'missing' and 'owned'), inflating overlap counts and preventing status
--      index filtering. find_mutual_traders also used count > 1, missing
--      status = 'duplicate' rows with count = 1.
--   3. find_users_with_duplicate_slot did not exclude deleted or suspended users.
--   4. user_template_progress used default autovacuum_vacuum_scale_factor (0.20 =
--      ~360k dead tuples), leaving visibility map stale and forcing heap fetches
--      during index-only scans.

-- 1. Covering and partial indexes for index-only overlap scans (idempotent;
--    built concurrently in production before applying this migration).
CREATE INDEX IF NOT EXISTS idx_utp_copy_status_slot
  ON public.user_template_progress (copy_id, status, slot_id);

CREATE INDEX IF NOT EXISTS idx_utp_dupes_copy_slot
  ON public.user_template_progress (copy_id, slot_id)
  WHERE status = 'duplicate';

-- Drop indexes strictly subsumed by idx_utp_copy_status_slot and idx_utp_slot_copy_status.
DROP INDEX IF EXISTS public.idx_user_progress_copy;
DROP INDEX IF EXISTS public.idx_user_template_progress_slot_id;

-- Keep visibility map fresh for index-only scans on this 1.8M-row table.
ALTER TABLE public.user_template_progress
  SET (
    autovacuum_vacuum_scale_factor = 0.02,
    autovacuum_analyze_scale_factor = 0.02
  );

-- 2. Rewrite find_users_with_duplicate_slot
-- Note: joining unnest(v_my_*) on (slot_id + 0) intentionally keeps slot_id out
-- of the B-tree SAOP Index Cond so Postgres performs one contiguous index-only
-- scan per candidate copy and joins in O(1) via Hash Join (~3.8k-4.3k buffers
-- instead of 20k+ repeated B-tree descents).
CREATE OR REPLACE FUNCTION public.find_users_with_duplicate_slot(
  p_slot_id bigint,
  p_copy_id bigint
)
RETURNS TABLE (
  match_user_id uuid,
  nickname text,
  avatar_url text,
  postcode text,
  overlap_from_them_to_me integer,
  overlap_from_me_to_them integer,
  total_mutual_overlap integer,
  distance_km double precision
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
SET work_mem = '16MB'
AS $function$
DECLARE
  v_user_id uuid := auth.uid();
  v_template_id bigint;
  v_my_lat double precision;
  v_my_lon double precision;
  v_my_country text;
  v_my_missing bigint[];
  v_my_dupes bigint[];
BEGIN
  IF v_user_id IS NULL THEN
    RETURN;
  END IF;

  -- Verify copy ownership and resolve template_id
  SELECT template_id INTO v_template_id
  FROM user_template_copies
  WHERE id = p_copy_id AND user_id = v_user_id;

  IF v_template_id IS NULL THEN
    RETURN;
  END IF;

  -- Get caller postal code coordinates if available
  SELECT p.country_code, pc.lat, pc.lon
  INTO v_my_country, v_my_lat, v_my_lon
  FROM profiles p
  LEFT JOIN postal_codes pc ON pc.postcode = p.postcode AND pc.country = p.country_code
  WHERE p.id = v_user_id;

  -- Load caller's missing and duplicate slot IDs once
  SELECT
    COALESCE(array_agg(utp.slot_id ORDER BY utp.slot_id) FILTER (WHERE utp.status = 'missing'), '{}'::bigint[]),
    COALESCE(array_agg(utp.slot_id ORDER BY utp.slot_id) FILTER (WHERE utp.status = 'duplicate'), '{}'::bigint[])
  INTO v_my_missing, v_my_dupes
  FROM user_template_progress utp
  WHERE utp.copy_id = p_copy_id
    AND utp.status IN ('missing', 'duplicate');

  RETURN QUERY
  WITH other_users AS MATERIALIZED (
    SELECT DISTINCT
      utc.id AS their_copy_id,
      utc.user_id AS their_user_id,
      p.nickname,
      p.avatar_url,
      p.postcode,
      p.country_code
    FROM user_template_progress utp
    JOIN user_template_copies utc ON utc.id = utp.copy_id
    JOIN profiles p ON p.id = utc.user_id
    WHERE utp.slot_id = p_slot_id
      AND (utp.status = 'duplicate' OR utp.count > 1)
      AND utc.template_id = v_template_id
      AND utc.user_id <> v_user_id
      AND p.deleted_at IS NULL
      AND COALESCE(p.is_suspended, false) = false
  ),
  ov_them_to_me AS (
    SELECT
      ou.their_user_id,
      COUNT(*)::integer AS cnt
    FROM other_users ou
    JOIN LATERAL (
      SELECT tp.slot_id
      FROM user_template_progress tp
      WHERE tp.copy_id = ou.their_copy_id
        AND tp.status = 'duplicate'
    ) dupes ON true
    JOIN unnest(v_my_missing) AS mm(slot_id) ON mm.slot_id = dupes.slot_id + 0
    WHERE cardinality(v_my_missing) > 0
    GROUP BY ou.their_user_id
  ),
  ov_me_to_them AS (
    SELECT
      ou.their_user_id,
      COUNT(*)::integer AS cnt
    FROM other_users ou
    JOIN LATERAL (
      SELECT tp.slot_id
      FROM user_template_progress tp
      WHERE tp.copy_id = ou.their_copy_id
        AND tp.status = 'missing'
    ) miss ON true
    JOIN unnest(v_my_dupes) AS md(slot_id) ON md.slot_id = miss.slot_id + 0
    WHERE cardinality(v_my_dupes) > 0
    GROUP BY ou.their_user_id
  )
  SELECT
    ou.their_user_id AS match_user_id,
    COALESCE(ou.nickname, 'Usuario')::text AS nickname,
    ou.avatar_url,
    ou.postcode,
    COALESCE(t2m.cnt, 0) AS overlap_from_them_to_me,
    COALESCE(m2t.cnt, 0) AS overlap_from_me_to_them,
    (COALESCE(t2m.cnt, 0) + COALESCE(m2t.cnt, 0)) AS total_mutual_overlap,
    CASE
      WHEN v_my_lat IS NOT NULL AND v_my_lon IS NOT NULL AND pc.lat IS NOT NULL AND pc.lon IS NOT NULL
      THEN haversine_distance(v_my_lat, v_my_lon, pc.lat, pc.lon)
      ELSE NULL
    END AS distance_km
  FROM other_users ou
  LEFT JOIN ov_them_to_me t2m ON t2m.their_user_id = ou.their_user_id
  LEFT JOIN ov_me_to_them m2t ON m2t.their_user_id = ou.their_user_id
  LEFT JOIN postal_codes pc ON pc.country = ou.country_code AND pc.postcode = ou.postcode
  ORDER BY
    (COALESCE(t2m.cnt, 0) + COALESCE(m2t.cnt, 0)) DESC,
    COALESCE(m2t.cnt, 0) DESC,
    ou.nickname ASC;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.find_users_with_duplicate_slot(bigint, bigint) TO authenticated;
GRANT EXECUTE ON FUNCTION public.find_users_with_duplicate_slot(bigint, bigint) TO anon;

-- 3. Rewrite find_mutual_traders
CREATE OR REPLACE FUNCTION public.find_mutual_traders(
  p_user_id uuid,
  p_collection_id integer,
  p_rarity text DEFAULT NULL::text,
  p_team text DEFAULT NULL::text,
  p_query text DEFAULT NULL::text,
  p_min_overlap integer DEFAULT 1,
  p_lat double precision DEFAULT NULL::double precision,
  p_lon double precision DEFAULT NULL::double precision,
  p_radius_km double precision DEFAULT NULL::double precision,
  p_sort text DEFAULT NULL::text,
  p_limit integer DEFAULT 20,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  match_user_id uuid,
  nickname text,
  postcode text,
  overlap_from_them_to_me integer,
  overlap_from_me_to_them integer,
  total_mutual_overlap integer,
  distance_km double precision,
  score double precision,
  avatar_url text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
SET work_mem TO '16MB'
AS $function$
DECLARE
  v_min_overlap integer := GREATEST(COALESCE(p_min_overlap, 1), 1);
  v_sort text := COALESCE(p_sort, 'mixed');
  v_my_copy_id bigint;
  v_my_missing bigint[];
  v_my_dupes bigint[];
BEGIN
  SELECT id INTO v_my_copy_id
  FROM user_template_copies
  WHERE user_id = p_user_id
    AND template_id = p_collection_id
  LIMIT 1;

  IF v_my_copy_id IS NULL THEN
    RETURN;
  END IF;

  -- Load caller's filtered missing and duplicate slot IDs once
  SELECT
    COALESCE(array_agg(utp.slot_id ORDER BY utp.slot_id) FILTER (WHERE utp.status = 'missing'), '{}'::bigint[]),
    COALESCE(array_agg(utp.slot_id ORDER BY utp.slot_id) FILTER (WHERE utp.status = 'duplicate'), '{}'::bigint[])
  INTO v_my_missing, v_my_dupes
  FROM user_template_progress utp
  JOIN template_slots ts ON ts.id = utp.slot_id AND ts.template_id = p_collection_id
  LEFT JOIN template_pages tp ON tp.id = ts.page_id
  WHERE utp.copy_id = v_my_copy_id
    AND utp.status IN ('missing', 'duplicate')
    AND (p_rarity IS NULL OR ts.slot_variant = p_rarity)
    AND (p_team IS NULL OR tp.title ILIKE '%' || p_team || '%')
    AND (p_query IS NULL OR ts.label ILIKE '%' || p_query || '%');

  -- Early exit when a mutual overlap is impossible
  IF cardinality(v_my_missing) < v_min_overlap OR cardinality(v_my_dupes) < v_min_overlap THEN
    RETURN;
  END IF;

  RETURN QUERY
  WITH them_to_me AS MATERIALIZED (
    SELECT
      utc.id AS their_copy_id,
      utc.user_id AS their_user_id,
      COUNT(*)::integer AS ov_them_to_me
    FROM user_template_copies utc
    JOIN LATERAL (
      SELECT tp.slot_id
      FROM user_template_progress tp
      WHERE tp.copy_id = utc.id
        AND tp.status = 'duplicate'
    ) dupes ON true
    JOIN unnest(v_my_missing) AS mm(slot_id) ON mm.slot_id = dupes.slot_id + 0
    WHERE utc.template_id = p_collection_id
      AND utc.user_id <> p_user_id
    GROUP BY utc.id, utc.user_id
    HAVING COUNT(*) >= v_min_overlap
  ),
  mutual_matches AS MATERIALIZED (
    SELECT
      t2m.their_user_id AS m_user_id,
      t2m.ov_them_to_me,
      COUNT(*)::integer AS ov_me_to_them
    FROM them_to_me t2m
    JOIN LATERAL (
      SELECT tp.slot_id
      FROM user_template_progress tp
      WHERE tp.copy_id = t2m.their_copy_id
        AND tp.status = 'missing'
    ) miss ON true
    JOIN unnest(v_my_dupes) AS md(slot_id) ON md.slot_id = miss.slot_id + 0
    GROUP BY t2m.their_user_id, t2m.ov_them_to_me
    HAVING COUNT(*) >= v_min_overlap
  ),
  base AS (
    SELECT
      mm.m_user_id,
      mm.ov_them_to_me,
      mm.ov_me_to_them,
      (mm.ov_them_to_me + mm.ov_me_to_them) AS total_ov,
      p.nickname AS nick,
      p.postcode AS pcode,
      p.avatar_url AS user_avatar_url,
      CASE
        WHEN p_lat IS NOT NULL AND p_lon IS NOT NULL
             AND pc.lat IS NOT NULL AND pc.lon IS NOT NULL
        THEN haversine_distance(p_lat, p_lon, pc.lat, pc.lon)
        ELSE NULL
      END AS dist_km
    FROM mutual_matches mm
    JOIN profiles p ON p.id = mm.m_user_id
    LEFT JOIN postal_codes pc
      ON pc.country = p.country_code
      AND pc.postcode = p.postcode
    WHERE p.deleted_at IS NULL
      AND COALESCE(p.is_suspended, false) = false
  ),
  filtered AS (
    SELECT *,
      MAX(total_ov) OVER () AS max_ov
    FROM base
    WHERE
      p_lat IS NULL OR p_lon IS NULL
      OR p_radius_km IS NULL
      OR (dist_km IS NOT NULL AND dist_km <= p_radius_km)
      OR dist_km IS NULL
  ),
  scored AS (
    SELECT
      f.m_user_id,
      f.nick,
      f.pcode,
      f.ov_them_to_me,
      f.ov_me_to_them,
      f.total_ov,
      f.dist_km,
      f.user_avatar_url,
      CASE
        WHEN f.max_ov IS NULL OR f.max_ov = 0 THEN 0
        ELSE f.total_ov::double precision / f.max_ov::double precision
      END AS norm_ov,
      CASE
        WHEN f.dist_km IS NULL THEN 0
        WHEN p_radius_km IS NOT NULL AND p_radius_km > 0
          THEN GREATEST(0, 1 - (f.dist_km / p_radius_km))
        ELSE 1 / (1 + f.dist_km)
      END AS dist_decay
    FROM filtered f
  )
  SELECT
    s.m_user_id,
    COALESCE(s.nick, 'Usuario')::text,
    s.pcode,
    s.ov_them_to_me,
    s.ov_me_to_them,
    s.total_ov,
    s.dist_km,
    LEAST(
      1.0,
      GREATEST(
        0.0,
        ROUND((0.6 * s.norm_ov + 0.4 * s.dist_decay)::numeric, 4)
      )
    )::double precision,
    s.user_avatar_url
  FROM scored s
  ORDER BY
    CASE WHEN v_sort = 'distance' THEN s.dist_km END ASC NULLS LAST,
    CASE WHEN v_sort = 'distance' THEN (0.6 * s.norm_ov + 0.4 * s.dist_decay) END DESC,
    CASE WHEN v_sort = 'overlap' THEN s.total_ov END DESC,
    CASE WHEN v_sort = 'overlap' THEN s.dist_km END ASC NULLS LAST,
    CASE WHEN v_sort = 'mixed' THEN (0.6 * s.norm_ov + 0.4 * s.dist_decay) END DESC,
    CASE WHEN v_sort = 'mixed' THEN s.dist_km END ASC NULLS LAST,
    s.m_user_id
  LIMIT GREATEST(p_limit, 1)
  OFFSET GREATEST(p_offset, 0);
END;
$function$;
