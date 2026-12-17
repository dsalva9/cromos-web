-- =============================================================================
-- Migration: Collections & Worlds Redesign — Schema, Stats, Backfill & RPCs
-- Timestamp: 20261217180000
--
-- Summary:
--   1. profiles.preferred_world column + set_preferred_world(p_world) RPC
--   2. trade_listings.template_id FK + active partial index + 4-stage backfill
--   3. Updated create_trade_listing (unified overload with p_thumbnail_url + p_template_id),
--      publish_duplicate_to_marketplace (writes template_id), and
--      list_trade_listings_with_collection_filter (+ p_template_ids, preserving live
--      author_is_patron, author_is_pro, thumbnail_url, is_highlighted columns)
--   4. template_catalog_stats denormalized table + refresh_template_catalog_stats()
--      + 10-minute pg_cron schedule (safely guarded if cron schema absent)
--   5. get_world_catalog_summary() RPC across all 5 worlds with fast https:// covers
--   6. Updated list_public_templates (liquidity stats, viewer adoption/progress,
--      and fixed ORDER BY so featured_priority never overrides explicit sorts)
--   7. Updated create_template & save_template_structure with optional p_category
--   8. Initial refresh_template_catalog_stats() run
--
-- Note on find_mutual_traders:
--   20261217163000_optimize_trade_matching_rpcs.sql already fixed the legacy
--   `utp.count > 1` bug (switching to `status = 'duplicate'` backed by partial
--   index idx_utp_dupes_copy_slot) and resolved 57014 statement timeouts.
--   It is intentionally preserved untouched here so index-only scans remain intact.
-- =============================================================================

-- =============================================================================
-- 1. profiles.preferred_world + set_preferred_world(p_world TEXT)
-- =============================================================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS preferred_world TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'profiles_preferred_world_check'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_preferred_world_check
      CHECK (
        preferred_world IS NULL
        OR preferred_world IN ('all', 'football', 'pokemon', 'kiosco', 'sports', 'tcg')
      );
  END IF;
END $$;

COMMENT ON COLUMN public.profiles.preferred_world
  IS 'User preferred collection world (all, football, pokemon, kiosco, sports, tcg); NULL if not selected yet.';

CREATE OR REPLACE FUNCTION public.set_preferred_world(p_world TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_world TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'User must be authenticated';
  END IF;

  v_world := lower(trim(COALESCE(p_world, '')));
  IF v_world NOT IN ('all', 'football', 'pokemon', 'kiosco', 'sports', 'tcg') THEN
    RAISE EXCEPTION 'Invalid preferred_world: %', COALESCE(p_world, 'NULL');
  END IF;

  UPDATE public.profiles
  SET
    preferred_world = v_world,
    updated_at = now()
  WHERE id = v_user_id;
END;
$$;

COMMENT ON FUNCTION public.set_preferred_world(TEXT)
  IS 'Persists the authenticated user''s preferred collection world.';

REVOKE ALL ON FUNCTION public.set_preferred_world(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_preferred_world(TEXT) TO authenticated, service_role;

-- =============================================================================
-- 2. trade_listings.template_id + index + 4-stage idempotent backfill
-- =============================================================================
-- Ensure live-DB columns also exist in fresh local environments (no-op in prod)
ALTER TABLE public.trade_listings
  ADD COLUMN IF NOT EXISTS thumbnail_url TEXT;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_patron BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.trade_listings
  ADD COLUMN IF NOT EXISTS template_id BIGINT REFERENCES public.collection_templates(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.trade_listings.template_id
  IS 'Optional direct reference to collection_templates(id) for catalog liquidity counts and Marketplace ?template_id= filtering.';

CREATE INDEX IF NOT EXISTS idx_trade_listings_active_template_id
  ON public.trade_listings (template_id)
  WHERE status = 'active' AND deleted_at IS NULL AND template_id IS NOT NULL;

-- Backfill (a): from copy_id -> user_template_copies.template_id
UPDATE public.trade_listings tl
SET template_id = utc.template_id
FROM public.user_template_copies utc
INNER JOIN public.collection_templates ct ON ct.id = utc.template_id
WHERE tl.template_id IS NULL
  AND tl.copy_id IS NOT NULL
  AND utc.id = tl.copy_id
  AND utc.template_id IS NOT NULL;

-- Backfill (b): from listing_pack_items where all pack items share a single non-null template_id
WITH single_template_packs AS (
  SELECT
    lpi.listing_id,
    MIN(lpi.template_id) AS template_id
  FROM public.listing_pack_items lpi
  GROUP BY lpi.listing_id
  HAVING COUNT(DISTINCT lpi.template_id) = 1
     AND COUNT(*) FILTER (WHERE lpi.template_id IS NULL) = 0
)
UPDATE public.trade_listings tl
SET template_id = stp.template_id
FROM single_template_packs stp
INNER JOIN public.collection_templates ct ON ct.id = stp.template_id
WHERE tl.id = stp.listing_id
  AND tl.template_id IS NULL;

-- Backfill (c): case-insensitive trimmed exact match on collection_name = collection_templates.title
-- (prefers is_featured DESC, copies_count DESC)
WITH canonical_titles AS (
  SELECT DISTINCT ON (lower(trim(ct.title)))
    ct.id AS template_id,
    lower(trim(ct.title)) AS normalized_title
  FROM public.collection_templates ct
  WHERE ct.is_public = TRUE
    AND ct.deleted_at IS NULL
    AND NULLIF(trim(ct.title), '') IS NOT NULL
  ORDER BY
    lower(trim(ct.title)),
    COALESCE(ct.is_featured, FALSE) DESC,
    COALESCE(ct.copies_count, 0) DESC,
    ct.id ASC
)
UPDATE public.trade_listings tl
SET template_id = ctit.template_id
FROM canonical_titles ctit
WHERE tl.template_id IS NULL
  AND tl.collection_name IS NOT NULL
  AND lower(trim(tl.collection_name)) = ctit.normalized_title;

-- Backfill (d): safe high-volume alias backfill dynamically looking up template IDs by title
DO $$
DECLARE
  v_tid BIGINT;
BEGIN
  -- 1. Panini Copa Mundial de la FIFA 2026 (excluding Adrenalyn)
  SELECT ct.id INTO v_tid
  FROM public.collection_templates ct
  WHERE lower(trim(ct.title)) = lower('Panini Copa Mundial de la FIFA 2026')
    AND ct.deleted_at IS NULL
  ORDER BY COALESCE(ct.is_featured, FALSE) DESC, COALESCE(ct.copies_count, 0) DESC, ct.id ASC
  LIMIT 1;

  IF v_tid IS NOT NULL THEN
    UPDATE public.trade_listings tl
    SET template_id = v_tid
    WHERE tl.template_id IS NULL
      AND tl.collection_name IS NOT NULL
      AND lower(trim(tl.collection_name)) IN (
        'mundial 2026',
        'panini mundial 2026',
        'panini world cup 2026',
        'fifa 2026',
        'mundial 26',
        'mundial 2026 panini',
        'mundial panini 2026',
        'mundial'
      )
      AND lower(trim(tl.collection_name)) NOT LIKE '%adrenalyn%';
  END IF;

  -- 2. Adrenalyn XL FIFA World Cup 2026
  SELECT ct.id INTO v_tid
  FROM public.collection_templates ct
  WHERE lower(trim(ct.title)) = lower('Adrenalyn XL FIFA World Cup 2026')
    AND ct.deleted_at IS NULL
  ORDER BY COALESCE(ct.is_featured, FALSE) DESC, COALESCE(ct.copies_count, 0) DESC, ct.id ASC
  LIMIT 1;

  IF v_tid IS NOT NULL THEN
    UPDATE public.trade_listings tl
    SET template_id = v_tid
    WHERE tl.template_id IS NULL
      AND tl.collection_name IS NOT NULL
      AND lower(trim(tl.collection_name)) LIKE '%adrenalyn%'
      AND lower(trim(tl.collection_name)) LIKE '%mundial%';
  END IF;

  -- 3. Megacracks 2026-27
  SELECT ct.id INTO v_tid
  FROM public.collection_templates ct
  WHERE lower(trim(ct.title)) = lower('Megacracks 2026-27')
    AND ct.deleted_at IS NULL
  ORDER BY COALESCE(ct.is_featured, FALSE) DESC, COALESCE(ct.copies_count, 0) DESC, ct.id ASC
  LIMIT 1;

  IF v_tid IS NOT NULL THEN
    UPDATE public.trade_listings tl
    SET template_id = v_tid
    WHERE tl.template_id IS NULL
      AND tl.collection_name IS NOT NULL
      AND lower(trim(tl.collection_name)) IN (
        'megacracks 26/27',
        'megacracks 26-27',
        'panini la liga 26 27 mgk',
        'megacracks 2026/27'
      );
  END IF;

  -- 4. Liga 2026-27 Este
  SELECT ct.id INTO v_tid
  FROM public.collection_templates ct
  WHERE lower(trim(ct.title)) = lower('Liga 2026-27 Este')
    AND ct.deleted_at IS NULL
  ORDER BY COALESCE(ct.is_featured, FALSE) DESC, COALESCE(ct.copies_count, 0) DESC, ct.id ASC
  LIMIT 1;

  IF v_tid IS NOT NULL THEN
    UPDATE public.trade_listings tl
    SET template_id = v_tid
    WHERE tl.template_id IS NULL
      AND tl.collection_name IS NOT NULL
      AND lower(trim(tl.collection_name)) IN (
        'liga 2026-27',
        'liga este 2026-27',
        'la liga 26-27',
        'la liga 2026-27'
      );
  END IF;

  -- 5. ADRENALYN XL 25-26
  SELECT ct.id INTO v_tid
  FROM public.collection_templates ct
  WHERE lower(trim(ct.title)) = lower('ADRENALYN XL 25-26')
    AND ct.deleted_at IS NULL
  ORDER BY COALESCE(ct.is_featured, FALSE) DESC, COALESCE(ct.copies_count, 0) DESC, ct.id ASC
  LIMIT 1;

  IF v_tid IS NOT NULL THEN
    UPDATE public.trade_listings tl
    SET template_id = v_tid
    WHERE tl.template_id IS NULL
      AND tl.collection_name IS NOT NULL
      AND lower(trim(tl.collection_name)) IN (
        'panini laliga adrenalyn 25-26',
        'adrenalyn 25-26',
        'adrenalyn xl 2025-26'
      );
  END IF;

  -- 6. LALIGA 2025-26
  SELECT ct.id INTO v_tid
  FROM public.collection_templates ct
  WHERE lower(trim(ct.title)) = lower('LALIGA 2025-26')
    AND ct.deleted_at IS NULL
  ORDER BY COALESCE(ct.is_featured, FALSE) DESC, COALESCE(ct.copies_count, 0) DESC, ct.id ASC
  LIMIT 1;

  IF v_tid IS NOT NULL THEN
    UPDATE public.trade_listings tl
    SET template_id = v_tid
    WHERE tl.template_id IS NULL
      AND tl.collection_name IS NOT NULL
      AND lower(trim(tl.collection_name)) IN (
        'panini la liga 25 26',
        'la liga 25-26',
        'liga este 25-26'
      );
  END IF;
END $$;

-- =============================================================================
-- 3. Marketplace Listing RPCs (create, publish duplicate, list with filter)
-- =============================================================================

-- 3a. create_trade_listing: drop all prior overloads cleanly (eliminates live 15/16-param ambiguity)
--     and create single canonical 17-param signature with p_thumbnail_url + p_template_id.
DO $$
DECLARE
  v_sig TEXT;
BEGIN
  FOR v_sig IN
    SELECT oid::regprocedure::text
    FROM pg_proc
    WHERE proname = 'create_trade_listing'
      AND pronamespace = 'public'::regnamespace
  LOOP
    EXECUTE 'DROP FUNCTION IF EXISTS ' || v_sig;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.create_trade_listing(
  p_title text,
  p_description text,
  p_sticker_number text,
  p_collection_name text,
  p_image_url text,
  p_copy_id bigint,
  p_slot_id bigint,
  p_page_number integer DEFAULT NULL::integer,
  p_page_title text DEFAULT NULL::text,
  p_slot_variant text DEFAULT NULL::text,
  p_global_number integer DEFAULT NULL::integer,
  p_is_group boolean DEFAULT false,
  p_group_count integer DEFAULT 1,
  p_listing_type text DEFAULT 'intercambio'::text,
  p_price numeric DEFAULT NULL::numeric,
  p_thumbnail_url text DEFAULT NULL::text,
  p_template_id bigint DEFAULT NULL::bigint
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_listing_id BIGINT;
  v_user_id UUID;
  v_template_id BIGINT;
BEGIN
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'User must be authenticated';
  END IF;

  -- Enforce daily listing limit (2/day for free users + unlocks, unlimited for Pro)
  PERFORM public.check_daily_listing_quota();

  -- Validate listing_type
  IF p_listing_type NOT IN ('intercambio', 'venta', 'ambos') THEN
    RAISE EXCEPTION 'listing_type must be intercambio, venta, or ambos';
  END IF;

  -- Validate price when selling
  IF p_listing_type IN ('venta', 'ambos') AND (p_price IS NULL OR p_price <= 0) THEN
    RAISE EXCEPTION 'Price must be greater than 0 when listing is for sale';
  END IF;

  -- Resolve template_id: explicit p_template_id first, otherwise infer from p_copy_id
  v_template_id := p_template_id;
  IF v_template_id IS NULL AND p_copy_id IS NOT NULL THEN
    SELECT utc.template_id
    INTO v_template_id
    FROM public.user_template_copies utc
    WHERE utc.id = p_copy_id;
  END IF;

  -- Guard FK integrity if a stale/deleted template_id is provided
  IF v_template_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.collection_templates ct WHERE ct.id = v_template_id
  ) THEN
    v_template_id := NULL;
  END IF;

  INSERT INTO public.trade_listings (
    user_id,
    title,
    description,
    sticker_number,
    collection_name,
    image_url,
    thumbnail_url,
    copy_id,
    slot_id,
    template_id,
    page_number,
    page_title,
    slot_variant,
    global_number,
    is_group,
    group_count,
    listing_type,
    price,
    status
  ) VALUES (
    v_user_id,
    p_title,
    p_description,
    p_sticker_number,
    p_collection_name,
    p_image_url,
    p_thumbnail_url,
    p_copy_id,
    p_slot_id,
    v_template_id,
    p_page_number,
    p_page_title,
    p_slot_variant,
    p_global_number,
    p_is_group,
    p_group_count,
    p_listing_type,
    p_price,
    'active'
  ) RETURNING id INTO v_listing_id;

  RETURN v_listing_id;
END;
$$;

COMMENT ON FUNCTION public.create_trade_listing(
  text, text, text, text, text, bigint, bigint,
  integer, text, text, integer, boolean, integer, text, numeric, text, bigint
) IS 'Creates a new marketplace listing enforcing daily quota, preserving thumbnail_url, and linking optional template_id (resolved from copy_id when omitted).';

REVOKE ALL ON FUNCTION public.create_trade_listing(
  text, text, text, text, text, bigint, bigint,
  integer, text, text, integer, boolean, integer, text, numeric, text, bigint
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_trade_listing(
  text, text, text, text, text, bigint, bigint,
  integer, text, text, integer, boolean, integer, text, numeric, text, bigint
) TO authenticated, service_role;

-- 3b. publish_duplicate_to_marketplace: write v_template_id into trade_listings.template_id
CREATE OR REPLACE FUNCTION public.publish_duplicate_to_marketplace(
  p_copy_id bigint,
  p_slot_id bigint,
  p_title text,
  p_description text DEFAULT NULL::text,
  p_image_url text DEFAULT NULL::text,
  p_listing_type text DEFAULT 'intercambio'::text,
  p_price numeric DEFAULT NULL::numeric
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
    v_listing_id BIGINT;
    v_template_id BIGINT;
    v_current_count INTEGER;
    v_copy_user_id UUID;
    v_slot_status TEXT;
    v_page_number INTEGER;
    v_page_title TEXT;
    v_slot_number INTEGER;
    v_slot_variant TEXT;
    v_global_number INTEGER;
    v_collection_name TEXT;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'User must be authenticated';
    END IF;

    -- Enforce daily listing limit
    PERFORM public.check_daily_listing_quota();

    IF TRIM(p_title) = '' THEN
        RAISE EXCEPTION 'Title cannot be empty';
    END IF;

    IF p_listing_type NOT IN ('intercambio', 'venta', 'ambos') THEN
        RAISE EXCEPTION 'listing_type must be intercambio, venta, or ambos';
    END IF;

    IF p_listing_type IN ('venta', 'ambos') AND (p_price IS NULL OR p_price <= 0) THEN
        RAISE EXCEPTION 'Price must be greater than 0 when listing is for sale';
    END IF;

    SELECT user_id, template_id, title
    INTO v_copy_user_id, v_template_id, v_collection_name
    FROM public.user_template_copies
    WHERE id = p_copy_id;

    IF v_copy_user_id IS NULL THEN
        RAISE EXCEPTION 'Copy not found';
    END IF;

    IF v_copy_user_id != auth.uid() THEN
        RAISE EXCEPTION 'Copy does not belong to you';
    END IF;

    SELECT
        tp.page_number,
        tp.title,
        ts.slot_number,
        ts.slot_variant,
        ts.global_number
    INTO
        v_page_number,
        v_page_title,
        v_slot_number,
        v_slot_variant,
        v_global_number
    FROM public.template_slots ts
    JOIN public.template_pages tp ON ts.page_id = tp.id
    WHERE ts.id = p_slot_id AND tp.template_id = v_template_id;

    IF v_slot_number IS NULL THEN
        RAISE EXCEPTION 'Slot does not belong to this template';
    END IF;

    SELECT status, count INTO v_slot_status, v_current_count
    FROM public.user_template_progress
    WHERE user_id = auth.uid() AND copy_id = p_copy_id AND slot_id = p_slot_id;

    IF v_slot_status IS NULL THEN
        RAISE EXCEPTION 'Slot progress not found';
    END IF;

    IF v_slot_status != 'duplicate' OR v_current_count < 1 THEN
        RAISE EXCEPTION 'No duplicates available for this slot';
    END IF;

    INSERT INTO public.trade_listings (
        user_id,
        title,
        description,
        image_url,
        status,
        copy_id,
        slot_id,
        template_id,
        sticker_number,
        collection_name,
        page_number,
        page_title,
        slot_variant,
        global_number,
        listing_type,
        price
    ) VALUES (
        auth.uid(),
        p_title,
        p_description,
        p_image_url,
        'active',
        p_copy_id,
        p_slot_id,
        v_template_id,
        CONCAT(v_slot_number::TEXT, COALESCE(v_slot_variant, '')),
        v_collection_name,
        v_page_number,
        v_page_title,
        v_slot_variant,
        v_global_number,
        p_listing_type,
        p_price
    ) RETURNING id INTO v_listing_id;

    RETURN v_listing_id;
END;
$$;

COMMENT ON FUNCTION public.publish_duplicate_to_marketplace(bigint, bigint, text, text, text, text, numeric)
  IS 'Creates a marketplace listing from a template duplicate (including template_id). Enforces daily quota.';

REVOKE ALL ON FUNCTION public.publish_duplicate_to_marketplace(bigint, bigint, text, text, text, text, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_duplicate_to_marketplace(bigint, bigint, text, text, text, text, numeric) TO authenticated, service_role;

-- 3c. list_trade_listings_with_collection_filter: drop old overloads cleanly,
--     append p_template_ids BIGINT[] DEFAULT NULL, and preserve all live returned columns
--     (including author_is_patron, author_is_pro, thumbnail_url, is_highlighted + template_id).
DO $$
DECLARE
  v_sig TEXT;
BEGIN
  FOR v_sig IN
    SELECT oid::regprocedure::text
    FROM pg_proc
    WHERE proname = 'list_trade_listings_with_collection_filter'
      AND pronamespace = 'public'::regnamespace
  LOOP
    EXECUTE 'DROP FUNCTION IF EXISTS ' || v_sig;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.list_trade_listings_with_collection_filter(
  p_limit integer DEFAULT 20,
  p_offset integer DEFAULT 0,
  p_search text DEFAULT NULL::text,
  p_viewer_postcode text DEFAULT NULL::text,
  p_sort_by_distance boolean DEFAULT false,
  p_collection_ids bigint[] DEFAULT NULL::bigint[],
  p_country_code text DEFAULT NULL::text,
  p_is_group boolean DEFAULT NULL::boolean,
  p_slot_id bigint DEFAULT NULL::bigint,
  p_max_age_days integer DEFAULT NULL::integer,
  p_template_ids bigint[] DEFAULT NULL::bigint[]
)
RETURNS TABLE (
  id bigint,
  user_id uuid,
  author_nickname text,
  author_avatar_url text,
  author_postcode text,
  title text,
  description text,
  sticker_number text,
  collection_name text,
  image_url text,
  thumbnail_url text,
  status text,
  views_count integer,
  created_at timestamp with time zone,
  copy_id bigint,
  slot_id bigint,
  distance_km numeric,
  match_score integer,
  is_group boolean,
  group_count integer,
  author_completed_trades integer,
  is_highlighted boolean,
  author_is_patron boolean,
  author_is_pro boolean,
  template_id bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_viewer_id UUID;
    v_viewer_lat NUMERIC;
    v_viewer_lon NUMERIC;
    v_template_ids BIGINT[];
    v_search_query tsquery;
    v_viewer_country TEXT;
    v_slot_template_id BIGINT;
    v_slot_number INT;
    v_slot_variant TEXT;
    v_min_created_at TIMESTAMPTZ;
    v_clean_search TEXT;
BEGIN
    v_viewer_id := auth.uid();

    IF v_viewer_id IS NOT NULL THEN
      SELECT prof.country_code INTO v_viewer_country
      FROM public.profiles prof WHERE prof.id = v_viewer_id;
      v_viewer_country := COALESCE(v_viewer_country, 'ES');
    END IF;

    IF p_sort_by_distance AND p_viewer_postcode IS NOT NULL THEN
        SELECT pc_v.lat, pc_v.lon
        INTO v_viewer_lat, v_viewer_lon
        FROM public.postal_codes pc_v
        WHERE pc_v.postcode = p_viewer_postcode
          AND pc_v.country = COALESCE(v_viewer_country, 'ES')
        LIMIT 1;
    END IF;

    IF p_slot_id IS NOT NULL THEN
        SELECT ts.template_id, ts.slot_number, ts.slot_variant
        INTO v_slot_template_id, v_slot_number, v_slot_variant
        FROM public.template_slots ts WHERE ts.id = p_slot_id;
    END IF;

    IF p_collection_ids IS NOT NULL AND cardinality(p_collection_ids) > 0 THEN
        SELECT array_agg(DISTINCT utc.template_id)
        INTO v_template_ids
        FROM public.user_template_copies utc
        WHERE utc.id = ANY(p_collection_ids)
          AND utc.template_id IS NOT NULL;
    END IF;

    v_clean_search := NULLIF(trim(COALESCE(p_search, '')), '');
    IF v_clean_search IS NOT NULL THEN
        SELECT to_tsquery('spanish', string_agg(token || ':*', ' & '))
        INTO v_search_query
        FROM unnest(
          string_to_array(
            trim(regexp_replace(regexp_replace(v_clean_search, '[&|!():*]', '', 'g'), '\s+', ' ', 'g')),
            ' '
          )
        ) AS token
        WHERE length(token) > 0;
    END IF;

    IF p_max_age_days IS NOT NULL AND p_max_age_days > 0 THEN
        v_min_created_at := now() - (p_max_age_days || ' days')::interval;
    END IF;

    RETURN QUERY
    SELECT
        tl.id,
        tl.user_id,
        p.nickname AS author_nickname,
        p.avatar_url AS author_avatar_url,
        p.postcode AS author_postcode,
        tl.title,
        tl.description,
        tl.sticker_number,
        tl.collection_name,
        tl.image_url,
        tl.thumbnail_url,
        tl.status,
        tl.views_count,
        tl.created_at,
        tl.copy_id,
        tl.slot_id,
        CASE
            WHEN v_viewer_lat IS NOT NULL AND v_viewer_lon IS NOT NULL AND pc.lat IS NOT NULL THEN
                ROUND(public.haversine_distance(v_viewer_lat, v_viewer_lon, pc.lat, pc.lon)::NUMERIC, 1)
            ELSE NULL
        END AS distance_km,
        CASE
            WHEN v_template_ids IS NOT NULL AND (
                tl.template_id = ANY(v_template_ids)
                OR EXISTS (
                    SELECT 1 FROM public.user_template_copies utc2
                    WHERE utc2.id = tl.copy_id
                      AND utc2.template_id = ANY(v_template_ids)
                )
                OR EXISTS (
                    SELECT 1 FROM public.listing_pack_items lpi
                    WHERE lpi.listing_id = tl.id
                      AND lpi.template_id = ANY(v_template_ids)
                )
            ) THEN 2
            WHEN p_collection_ids IS NULL OR cardinality(p_collection_ids) = 0 THEN 0
            ELSE -1
        END AS match_score,
        tl.is_group,
        tl.group_count,
        COALESCE(p.completed_trades, 0) AS author_completed_trades,
        (EXISTS (
          SELECT 1 FROM public.listing_highlights lh2
          WHERE lh2.listing_id = tl.id AND lh2.expires_at > now()
        )) AS is_highlighted,
        COALESCE(p.is_patron, false) AS author_is_patron,
        COALESCE(p.is_pro, false) AS author_is_pro,
        tl.template_id
    FROM public.trade_listings tl
    INNER JOIN public.profiles p ON p.id = tl.user_id
    LEFT JOIN public.postal_codes pc
        ON pc.postcode = p.postcode
        AND pc.country = p.country_code
    WHERE
        tl.status = 'active'
        AND tl.deleted_at IS NULL
        AND p.deleted_at IS NULL
        AND COALESCE(p.is_suspended, false) = false
        AND (v_viewer_id IS NULL OR tl.user_id != v_viewer_id)
        AND (v_viewer_id IS NULL OR NOT EXISTS (
            SELECT 1 FROM public.ignored_users iu
            WHERE iu.user_id = v_viewer_id
              AND iu.ignored_user_id = tl.user_id
        ))
        AND (v_viewer_id IS NULL OR NOT EXISTS (
            SELECT 1 FROM public.ignored_listings il
            WHERE il.user_id = v_viewer_id
              AND il.listing_id = tl.id
        ))
        AND (p_country_code IS NULL OR tl.country_code = p_country_code)
        AND (p_is_group IS NULL OR tl.is_group = p_is_group)
        AND (v_min_created_at IS NULL OR tl.created_at >= v_min_created_at)
        AND (
            p_slot_id IS NULL
            OR (
                tl.is_group = false AND (
                    tl.slot_id = p_slot_id
                    OR (
                        v_slot_number IS NOT NULL
                        AND tl.sticker_number = v_slot_number::TEXT
                        AND COALESCE(tl.slot_variant, '') = COALESCE(v_slot_variant, '')
                        AND (
                            v_slot_template_id IS NULL
                            OR tl.template_id = v_slot_template_id
                            OR EXISTS (
                                SELECT 1 FROM public.user_template_copies utc3
                                WHERE utc3.id = tl.copy_id
                                  AND utc3.template_id = v_slot_template_id
                            )
                        )
                    )
                )
            )
            OR (
                tl.is_group = true AND v_slot_template_id IS NOT NULL AND EXISTS (
                    SELECT 1 FROM public.listing_pack_items lpi_slot
                    WHERE lpi_slot.listing_id = tl.id
                      AND lpi_slot.template_id = v_slot_template_id
                      AND lpi_slot.slot_number = v_slot_number
                      AND COALESCE(lpi_slot.slot_variant, '') = COALESCE(v_slot_variant, '')
                )
            )
        )
        AND (
            v_clean_search IS NULL
            OR tl.sticker_number = v_clean_search
            OR tl.sticker_number = LTRIM(v_clean_search, '#')
            OR (v_search_query IS NOT NULL AND to_tsvector('spanish', tl.title || ' ' || COALESCE(tl.collection_name, '') || ' ' || COALESCE(tl.description, '')) @@ v_search_query)
            OR (length(v_clean_search) < 4 AND (tl.title ILIKE '%' || v_clean_search || '%' OR tl.collection_name ILIKE '%' || v_clean_search || '%' OR tl.description ILIKE '%' || v_clean_search || '%' OR tl.sticker_number ILIKE '%' || v_clean_search || '%'))
            OR (tl.title ILIKE '%' || v_clean_search || '%' OR tl.collection_name ILIKE '%' || v_clean_search || '%' OR tl.description ILIKE '%' || v_clean_search || '%')
            OR (
                tl.is_group = true
                AND EXISTS (
                    SELECT 1 FROM public.listing_pack_items lpi_s
                    WHERE lpi_s.listing_id = tl.id
                      AND (
                          lpi_s.slot_number::TEXT = v_clean_search
                          OR lpi_s.slot_number::TEXT = LTRIM(v_clean_search, '#')
                          OR (length(v_clean_search) < 4 AND lpi_s.slot_number::TEXT ILIKE '%' || v_clean_search || '%')
                      )
                )
            )
        )
        AND (
            p_collection_ids IS NULL
            OR cardinality(p_collection_ids) = 0
            OR (
                v_template_ids IS NOT NULL AND (
                    tl.template_id = ANY(v_template_ids)
                    OR EXISTS (
                        SELECT 1 FROM public.user_template_copies utc2
                        WHERE utc2.id = tl.copy_id
                          AND utc2.template_id = ANY(v_template_ids)
                    )
                    OR EXISTS (
                        SELECT 1 FROM public.listing_pack_items lpi
                        WHERE lpi.listing_id = tl.id
                          AND lpi.template_id = ANY(v_template_ids)
                    )
                )
            )
        )
        AND (
            p_template_ids IS NULL
            OR cardinality(p_template_ids) = 0
            OR tl.template_id = ANY(p_template_ids)
            OR EXISTS (
                SELECT 1 FROM public.user_template_copies utc_tpl
                WHERE utc_tpl.id = tl.copy_id
                  AND utc_tpl.template_id = ANY(p_template_ids)
            )
            OR EXISTS (
                SELECT 1 FROM public.listing_pack_items lpi_tpl
                WHERE lpi_tpl.listing_id = tl.id
                  AND lpi_tpl.template_id = ANY(p_template_ids)
            )
        )
    ORDER BY
        (EXISTS (
          SELECT 1 FROM public.listing_highlights lh2
          WHERE lh2.listing_id = tl.id AND lh2.expires_at > now()
        )) DESC,
        match_score DESC,
        CASE WHEN p_sort_by_distance THEN 0 ELSE 1 END ASC,
        CASE
            WHEN p_sort_by_distance AND v_viewer_lat IS NOT NULL THEN
                COALESCE(public.haversine_distance(v_viewer_lat, v_viewer_lon, pc.lat, pc.lon), 999999)
            ELSE 999999
        END ASC NULLS LAST,
        tl.created_at DESC
    LIMIT p_limit
    OFFSET p_offset;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.list_trade_listings_with_collection_filter(
  integer, integer, text, text, boolean, bigint[], text, boolean, bigint, integer, bigint[]
) TO anon, authenticated, service_role;

COMMENT ON FUNCTION public.list_trade_listings_with_collection_filter(
  integer, integer, text, text, boolean, bigint[], text, boolean, bigint, integer, bigint[]
) IS 'Lists active marketplace listings with search, distance, copy-based collection filter, max age, slot filter, and direct template_id array filter (p_template_ids).';

-- =============================================================================
-- 4. template_catalog_stats + refresh_template_catalog_stats() + pg_cron
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.template_catalog_stats (
  template_id BIGINT PRIMARY KEY REFERENCES public.collection_templates(id) ON DELETE CASCADE,
  active_collectors_count INT NOT NULL DEFAULT 0,
  marketplace_ads_count INT NOT NULL DEFAULT 0,
  match_duplicates_count INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.template_catalog_stats
  IS 'Pre-aggregated catalog liquidity metrics per public collection_template, refreshed every 10 minutes by pg_cron.';

ALTER TABLE public.template_catalog_stats ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read template catalog stats" ON public.template_catalog_stats;
CREATE POLICY "Anyone can read template catalog stats"
  ON public.template_catalog_stats FOR SELECT
  TO anon, authenticated
  USING (true);

GRANT SELECT ON TABLE public.template_catalog_stats TO anon, authenticated;
GRANT ALL ON TABLE public.template_catalog_stats TO service_role;

CREATE OR REPLACE FUNCTION public.refresh_template_catalog_stats()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET work_mem = '16MB'
SET statement_timeout = '60s'
AS $$
BEGIN
  WITH collectors AS (
    SELECT
      utc.template_id,
      COUNT(DISTINCT utc.user_id)::INT AS cnt
    FROM public.user_template_copies utc
    INNER JOIN public.profiles p ON p.id = utc.user_id
    WHERE utc.template_id IS NOT NULL
      AND p.deleted_at IS NULL
      AND COALESCE(p.is_suspended, false) = false
    GROUP BY utc.template_id
  ),
  listing_links AS (
    -- Direct template_id link on active non-deleted listings
    SELECT tl.template_id, tl.id AS listing_id
    FROM public.trade_listings tl
    INNER JOIN public.profiles p ON p.id = tl.user_id
    WHERE tl.status = 'active'
      AND tl.deleted_at IS NULL
      AND tl.template_id IS NOT NULL
      AND p.deleted_at IS NULL
      AND COALESCE(p.is_suspended, false) = false
    UNION
    -- Fallback via copy_id -> user_template_copies.template_id
    SELECT utc.template_id, tl.id AS listing_id
    FROM public.trade_listings tl
    INNER JOIN public.user_template_copies utc ON utc.id = tl.copy_id
    INNER JOIN public.profiles p ON p.id = tl.user_id
    WHERE tl.status = 'active'
      AND tl.deleted_at IS NULL
      AND utc.template_id IS NOT NULL
      AND p.deleted_at IS NULL
      AND COALESCE(p.is_suspended, false) = false
    UNION
    -- Pack listings via listing_pack_items.template_id
    SELECT lpi.template_id, tl.id AS listing_id
    FROM public.trade_listings tl
    INNER JOIN public.listing_pack_items lpi ON lpi.listing_id = tl.id
    INNER JOIN public.profiles p ON p.id = tl.user_id
    WHERE tl.status = 'active'
      AND tl.deleted_at IS NULL
      AND lpi.template_id IS NOT NULL
      AND p.deleted_at IS NULL
      AND COALESCE(p.is_suspended, false) = false
  ),
  marketplace_ads AS (
    SELECT
      ll.template_id,
      COUNT(DISTINCT ll.listing_id)::INT AS cnt
    FROM listing_links ll
    GROUP BY ll.template_id
  ),
  match_dupes AS (
    -- Uses idx_utp_dupes_copy_slot (WHERE status = 'duplicate') to avoid full heap scan on 1.8M rows;
    -- matches find_mutual_traders semantics (update_template_progress forces count = 0 when status <> 'duplicate').
    SELECT
      utc.template_id,
      COUNT(*)::INT AS cnt
    FROM public.user_template_progress utp
    INNER JOIN public.user_template_copies utc ON utc.id = utp.copy_id
    INNER JOIN public.profiles p ON p.id = utc.user_id
    WHERE utp.status = 'duplicate'
      AND utc.template_id IS NOT NULL
      AND p.deleted_at IS NULL
      AND COALESCE(p.is_suspended, false) = false
      AND COALESCE(utp.updated_at, utc.copied_at) >= now() - interval '90 days'
    GROUP BY utc.template_id
  )
  INSERT INTO public.template_catalog_stats (
    template_id,
    active_collectors_count,
    marketplace_ads_count,
    match_duplicates_count,
    updated_at
  )
  SELECT
    ct.id,
    COALESCE(c.cnt, 0),
    COALESCE(m.cnt, 0),
    COALESCE(d.cnt, 0),
    now()
  FROM public.collection_templates ct
  LEFT JOIN collectors c ON c.template_id = ct.id
  LEFT JOIN marketplace_ads m ON m.template_id = ct.id
  LEFT JOIN match_dupes d ON d.template_id = ct.id
  WHERE ct.is_public = TRUE
    AND ct.deleted_at IS NULL
  ON CONFLICT (template_id) DO UPDATE
  SET
    active_collectors_count = EXCLUDED.active_collectors_count,
    marketplace_ads_count = EXCLUDED.marketplace_ads_count,
    match_duplicates_count = EXCLUDED.match_duplicates_count,
    updated_at = EXCLUDED.updated_at;

  -- Prune rows for templates that are no longer public or were deleted
  DELETE FROM public.template_catalog_stats tcs
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.collection_templates ct
    WHERE ct.id = tcs.template_id
      AND ct.is_public = TRUE
      AND ct.deleted_at IS NULL
  );
END;
$$;

COMMENT ON FUNCTION public.refresh_template_catalog_stats()
  IS 'Refreshes denormalized collectors, active marketplace ads, and 90-day Match duplicates counts for all public collection templates.';

REVOKE ALL ON FUNCTION public.refresh_template_catalog_stats() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_template_catalog_stats() TO service_role;

-- Schedule pg_cron job every 10 minutes (guarded for local environments without pg_cron)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron')
     AND to_regclass('cron.job') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'refresh-template-catalog-stats') THEN
      PERFORM cron.unschedule('refresh-template-catalog-stats');
    END IF;

    PERFORM cron.schedule(
      'refresh-template-catalog-stats',
      '*/10 * * * *',
      'SELECT public.refresh_template_catalog_stats()'
    );
  END IF;
END $$;

-- =============================================================================
-- 5. get_world_catalog_summary() RPC
-- =============================================================================
CREATE OR REPLACE FUNCTION public.get_world_catalog_summary()
RETURNS TABLE (
  category TEXT,
  collections_count INT,
  active_ads_count INT,
  match_duplicates_count INT,
  cover_urls TEXT[]
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH worlds(category, sort_ord) AS (
    VALUES
      ('football'::TEXT, 1),
      ('pokemon'::TEXT,  2),
      ('kiosco'::TEXT,   3),
      ('tcg'::TEXT,      4),
      ('sports'::TEXT,   5)
  ),
  world_totals AS (
    SELECT
      ct.category,
      COUNT(*)::INT AS collections_count,
      COALESCE(SUM(COALESCE(tcs.marketplace_ads_count, 0)), 0)::INT AS active_ads_count,
      COALESCE(SUM(COALESCE(tcs.match_duplicates_count, 0)), 0)::INT AS match_duplicates_count
    FROM public.collection_templates ct
    LEFT JOIN public.template_catalog_stats tcs ON tcs.template_id = ct.id
    WHERE ct.is_public = TRUE
      AND ct.deleted_at IS NULL
      AND ct.suspended_at IS NULL
    GROUP BY ct.category
  )
  SELECT
    w.category,
    COALESCE(wt.collections_count, 0)::INT AS collections_count,
    COALESCE(wt.active_ads_count, 0)::INT AS active_ads_count,
    COALESCE(wt.match_duplicates_count, 0)::INT AS match_duplicates_count,
    COALESCE(covers.urls, '{}'::TEXT[]) AS cover_urls
  FROM worlds w
  LEFT JOIN world_totals wt ON wt.category = w.category
  LEFT JOIN LATERAL (
    SELECT
      COALESCE(
        ARRAY_AGG(
          top_covers.image_url
          ORDER BY
            top_covers.is_http ASC,
            top_covers.is_featured DESC,
            top_covers.collectors DESC,
            top_covers.created_at DESC,
            top_covers.id DESC
        ),
        '{}'::TEXT[]
      ) AS urls
    FROM (
      SELECT
        deduped.image_url,
        deduped.is_http,
        deduped.is_featured,
        deduped.collectors,
        deduped.created_at,
        deduped.id
      FROM (
        SELECT DISTINCT ON (TRIM(ct_img.image_url))
          TRIM(ct_img.image_url) AS image_url,
          CASE WHEN TRIM(ct_img.image_url) LIKE 'https://%' THEN 0 ELSE 1 END AS is_http,
          COALESCE(ct_img.is_featured, FALSE) AS is_featured,
          COALESCE(tcs_img.active_collectors_count, ct_img.copies_count, 0) AS collectors,
          ct_img.created_at,
          ct_img.id
        FROM public.collection_templates ct_img
        LEFT JOIN public.template_catalog_stats tcs_img ON tcs_img.template_id = ct_img.id
        WHERE ct_img.is_public = TRUE
          AND ct_img.deleted_at IS NULL
          AND ct_img.suspended_at IS NULL
          AND ct_img.category = w.category
          AND NULLIF(TRIM(ct_img.image_url), '') IS NOT NULL
        ORDER BY
          TRIM(ct_img.image_url),
          COALESCE(ct_img.is_featured, FALSE) DESC,
          COALESCE(tcs_img.active_collectors_count, ct_img.copies_count, 0) DESC,
          ct_img.created_at DESC,
          ct_img.id DESC
      ) deduped
      ORDER BY
        deduped.is_http ASC,
        deduped.is_featured DESC,
        deduped.collectors DESC,
        deduped.created_at DESC,
        deduped.id DESC
      LIMIT 3
    ) top_covers
  ) covers ON TRUE
  ORDER BY w.sort_ord ASC;
$$;

COMMENT ON FUNCTION public.get_world_catalog_summary()
  IS 'Returns per-world collection count, active marketplace ads, Match duplicates, and up to 3 top cover URLs (preferring https:// Storage assets over data URIs) across all 5 worlds.';

GRANT EXECUTE ON FUNCTION public.get_world_catalog_summary() TO anon, authenticated, service_role;

-- =============================================================================
-- 6. Update list_public_templates (liquidity stats, user progress & fixed sorting)
-- =============================================================================
DROP FUNCTION IF EXISTS public.list_public_templates(text, text, integer, integer, text, boolean);
DROP FUNCTION IF EXISTS public.list_public_templates(text, text, integer, integer, text, boolean, text);

CREATE OR REPLACE FUNCTION public.list_public_templates(
    p_search text DEFAULT NULL,
    p_sort_by text DEFAULT 'recent',
    p_limit integer DEFAULT 20,
    p_offset integer DEFAULT 0,
    p_country_code text DEFAULT NULL,
    p_is_featured boolean DEFAULT NULL,
    p_category text DEFAULT NULL
)
RETURNS TABLE(
    id bigint,
    author_id uuid,
    author_nickname text,
    title text,
    description text,
    image_url text,
    rating_avg numeric,
    rating_count integer,
    copies_count integer,
    pages_count bigint,
    created_at timestamp with time zone,
    deleted_at timestamp with time zone,
    is_featured boolean,
    country_code text,
    slug text,
    total_slots bigint,
    category text,
    active_collectors_count integer,
    marketplace_ads_count integer,
    match_duplicates_count integer,
    user_copy_id bigint,
    user_completion_pct integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    v_viewer_id UUID := auth.uid();
    v_is_admin BOOLEAN;
    v_sort_by TEXT := COALESCE(NULLIF(lower(trim(p_sort_by)), ''), 'recent');
BEGIN
    v_is_admin := EXISTS (
        SELECT 1 FROM public.profiles
        WHERE profiles.id = v_viewer_id AND profiles.is_admin = TRUE
    );

    RETURN QUERY
    WITH viewer_copies AS (
        SELECT DISTINCT ON (utc.template_id)
            utc.template_id,
            utc.id AS copy_id
        FROM public.user_template_copies utc
        WHERE v_viewer_id IS NOT NULL
          AND utc.user_id = v_viewer_id
          AND utc.template_id IS NOT NULL
        ORDER BY
            utc.template_id,
            COALESCE(utc.is_active, FALSE) DESC,
            utc.copied_at DESC NULLS LAST,
            utc.id DESC
    ),
    viewer_progress AS (
        SELECT
            vc.template_id,
            COUNT(*)::bigint AS owned_slots
        FROM viewer_copies vc
        INNER JOIN public.user_template_progress utp
            ON utp.copy_id = vc.copy_id
           AND utp.status IN ('owned', 'duplicate')
        GROUP BY vc.template_id
    )
    SELECT
        ct.id,
        ct.author_id,
        p.nickname AS author_nickname,
        ct.title,
        ct.description,
        ct.image_url,
        ct.rating_avg,
        ct.rating_count,
        ct.copies_count,
        COALESCE(page_counts.page_count, 0) AS pages_count,
        ct.created_at,
        ct.deleted_at,
        ct.is_featured,
        ct.country_code,
        ct.slug,
        COALESCE(slot_counts.total_count, 0) AS total_slots,
        ct.category,
        COALESCE(tcs.active_collectors_count, 0)::integer AS active_collectors_count,
        COALESCE(tcs.marketplace_ads_count, 0)::integer AS marketplace_ads_count,
        COALESCE(tcs.match_duplicates_count, 0)::integer AS match_duplicates_count,
        vc.copy_id AS user_copy_id,
        CASE
            WHEN vc.copy_id IS NULL THEN NULL
            WHEN COALESCE(slot_counts.total_count, 0) <= 0 THEN 0
            ELSE LEAST(
                100,
                ROUND(
                    (COALESCE(vp.owned_slots, 0)::numeric * 100.0) / slot_counts.total_count::numeric
                )::integer
            )
        END AS user_completion_pct
    FROM public.collection_templates ct
    JOIN public.profiles p ON ct.author_id = p.id
    LEFT JOIN public.template_catalog_stats tcs ON tcs.template_id = ct.id
    LEFT JOIN viewer_copies vc ON vc.template_id = ct.id
    LEFT JOIN viewer_progress vp ON vp.template_id = ct.id
    LEFT JOIN (
        SELECT tp.template_id, COUNT(*) AS page_count
        FROM public.template_pages tp
        GROUP BY tp.template_id
    ) page_counts ON ct.id = page_counts.template_id
    LEFT JOIN (
        SELECT ts.template_id, COUNT(*) AS total_count
        FROM public.template_slots ts
        GROUP BY ts.template_id
    ) slot_counts ON ct.id = slot_counts.template_id
    WHERE ct.is_public = TRUE
      AND (v_is_admin OR ct.deleted_at IS NULL)
      AND (
          p_search IS NULL
          OR p_search = ''
          OR (
              ct.title ILIKE '%' || p_search || '%' OR
              COALESCE(ct.description, '') ILIKE '%' || p_search || '%'
          )
      )
      AND (
          p_is_featured IS NULL
          OR COALESCE(ct.is_featured, FALSE) = p_is_featured
      )
      AND (
          p_category IS NULL
          OR p_category = ''
          OR ct.category = p_category
      )
    ORDER BY
        CASE WHEN p_country_code IS NOT NULL AND ct.country_code = p_country_code THEN 0 ELSE 1 END ASC,
        -- 'recent': newest first, then combined liquidity
        CASE WHEN v_sort_by = 'recent' THEN ct.created_at END DESC NULLS LAST,
        CASE WHEN v_sort_by = 'recent' THEN (COALESCE(tcs.marketplace_ads_count, 0) + COALESCE(tcs.match_duplicates_count, 0)) END DESC NULLS LAST,
        -- 'active': weighted marketplace + match activity, then collectors
        CASE WHEN v_sort_by = 'active' THEN (COALESCE(tcs.marketplace_ads_count, 0) * 3 + COALESCE(tcs.match_duplicates_count, 0)) END DESC NULLS LAST,
        CASE WHEN v_sort_by = 'active' THEN COALESCE(tcs.active_collectors_count, 0) END DESC NULLS LAST,
        -- 'popular': active collectors (fallback copies_count), then liquidity
        CASE WHEN v_sort_by = 'popular' THEN COALESCE(tcs.active_collectors_count, ct.copies_count, 0) END DESC NULLS LAST,
        CASE WHEN v_sort_by = 'popular' THEN (COALESCE(tcs.marketplace_ads_count, 0) + COALESCE(tcs.match_duplicates_count, 0)) END DESC NULLS LAST,
        -- 'rating': requires >= 3 ratings to rank above unrated templates
        CASE WHEN v_sort_by = 'rating' THEN CASE WHEN COALESCE(ct.rating_count, 0) >= 3 THEN COALESCE(ct.rating_avg, 0) ELSE 0 END END DESC NULLS LAST,
        CASE WHEN v_sort_by = 'rating' THEN COALESCE(ct.rating_count, 0) END DESC NULLS LAST,
        -- Deterministic fallback tiebreakers (featured_priority intentionally never overrides explicit sorts)
        ct.created_at DESC NULLS LAST,
        ct.id DESC
    LIMIT p_limit
    OFFSET p_offset;
END;
$$;

GRANT EXECUTE ON FUNCTION public.list_public_templates(text, text, integer, integer, text, boolean, text) TO anon, authenticated, service_role;

COMMENT ON FUNCTION public.list_public_templates(text, text, integer, integer, text, boolean, text)
  IS 'Lists public templates with liquidity stats (collectors, marketplace ads, match duplicates), viewer copy/completion progress, category & origin filters, and accurate recent/active/popular/rating sorting.';

-- =============================================================================
-- 7. Support optional p_category on create_template and save_template_structure
-- =============================================================================
DROP FUNCTION IF EXISTS public.create_template(text, text, text, boolean);
DROP FUNCTION IF EXISTS public.create_template(text, text, text, boolean, text);

CREATE OR REPLACE FUNCTION public.create_template(
    p_title text,
    p_description text DEFAULT NULL::text,
    p_image_url text DEFAULT NULL::text,
    p_is_public boolean DEFAULT false,
    p_category text DEFAULT 'football'::text
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
    v_template_id BIGINT;
    v_category TEXT;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'User must be authenticated to create a template';
    END IF;

    IF p_title IS NULL OR TRIM(p_title) = '' THEN
        RAISE EXCEPTION 'Title cannot be empty';
    END IF;

    v_category := COALESCE(NULLIF(lower(TRIM(p_category)), ''), 'football');
    IF v_category NOT IN ('football', 'sports', 'pokemon', 'tcg', 'kiosco') THEN
        RAISE EXCEPTION 'Invalid template category: %', p_category;
    END IF;

    INSERT INTO public.collection_templates (
        author_id,
        title,
        description,
        image_url,
        is_public,
        category
    ) VALUES (
        auth.uid(),
        p_title,
        p_description,
        p_image_url,
        p_is_public,
        v_category
    ) RETURNING id INTO v_template_id;

    RETURN v_template_id;
END;
$$;

COMMENT ON FUNCTION public.create_template(text, text, text, boolean, text)
  IS 'Creates a new collection template with optional category/world (defaults to football).';

REVOKE ALL ON FUNCTION public.create_template(text, text, text, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_template(text, text, text, boolean, text) TO authenticated, service_role;

DROP FUNCTION IF EXISTS public.save_template_structure(BIGINT, TEXT, TEXT, TEXT, BOOLEAN, JSONB, JSONB);
DROP FUNCTION IF EXISTS public.save_template_structure(BIGINT, TEXT, TEXT, TEXT, BOOLEAN, JSONB, JSONB, TEXT);

CREATE OR REPLACE FUNCTION public.save_template_structure(
    p_template_id BIGINT,
    p_title TEXT,
    p_description TEXT DEFAULT NULL,
    p_image_url TEXT DEFAULT NULL,
    p_is_public BOOLEAN DEFAULT NULL,
    p_item_schema JSONB DEFAULT '[]'::jsonb,
    p_pages JSONB DEFAULT '[]'::jsonb,
    p_category TEXT DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
SET statement_timeout TO '30s'
AS $$
DECLARE
    v_user_id UUID;
    v_is_admin BOOLEAN;
    v_template public.collection_templates%ROWTYPE;
    v_category TEXT;
    v_item_schema JSONB;
    v_existing_page_ids BIGINT[];
    v_existing_slot_ids BIGINT[];
    v_keep_page_ids BIGINT[] := '{}'::bigint[];
    v_keep_slot_ids BIGINT[] := '{}'::bigint[];
    v_final_page_ids BIGINT[] := '{}'::bigint[];
    v_page_id_map BIGINT[] := '{}'::bigint[];
    v_has_new_slots BOOLEAN := FALSE;
    v_max_incoming_slot_num INTEGER := 0;
    v_page_temp_offset INTEGER;
    v_slot_temp_offset INTEGER;
    v_page JSONB;
    v_page_num INTEGER := 0;
    v_page_id BIGINT;
    v_raw_page_id BIGINT;
    v_page_title TEXT;
    v_page_type TEXT;
    v_page_slots JSONB;
    v_page_slots_len INTEGER;
    v_slot JSONB;
    v_slot_idx INTEGER;
    v_raw_slot_id BIGINT;
    v_raw_slot_num TEXT;
    v_slot_number INTEGER;
    v_slot_variant TEXT;
    v_raw_global TEXT;
    v_pages_count INTEGER;
    v_slots_count INTEGER;
BEGIN
    -- 1. Validate authentication
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'User must be authenticated';
    END IF;

    -- 2. Lock template row to prevent concurrent structural edits
    SELECT *
    INTO v_template
    FROM public.collection_templates
    WHERE id = p_template_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Template not found';
    END IF;

    -- 3. Permission check: template author OR admin
    v_is_admin := EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = v_user_id
          AND is_admin = TRUE
    );

    IF v_template.author_id <> v_user_id AND NOT v_is_admin THEN
        RAISE EXCEPTION 'You do not have permission to edit this template';
    END IF;

    -- 4. Validate top-level arguments
    IF p_title IS NULL OR TRIM(p_title) = '' THEN
        RAISE EXCEPTION 'Title cannot be empty';
    END IF;

    v_category := NULLIF(lower(TRIM(COALESCE(p_category, ''))), '');
    IF v_category IS NOT NULL AND v_category NOT IN ('football', 'sports', 'pokemon', 'tcg', 'kiosco') THEN
        RAISE EXCEPTION 'Invalid template category: %', p_category;
    END IF;

    v_item_schema := COALESCE(p_item_schema, '[]'::jsonb);
    IF jsonb_typeof(v_item_schema) <> 'array' THEN
        RAISE EXCEPTION 'p_item_schema must be a JSON array';
    END IF;

    IF p_pages IS NULL OR jsonb_typeof(p_pages) <> 'array' OR jsonb_array_length(p_pages) = 0 THEN
        RAISE EXCEPTION 'p_pages must be a non-empty JSON array';
    END IF;

    -- 5. Load existing page and slot IDs scoped strictly to this template
    SELECT COALESCE(ARRAY_AGG(id), '{}'::bigint[])
    INTO v_existing_page_ids
    FROM public.template_pages
    WHERE template_id = p_template_id;

    SELECT COALESCE(ARRAY_AGG(id), '{}'::bigint[])
    INTO v_existing_slot_ids
    FROM public.template_slots
    WHERE template_id = p_template_id;

    -- 6. Pre-validate payload and collect kept IDs + max incoming slot_number
    v_page_num := 0;
    FOR v_page IN
        SELECT value FROM jsonb_array_elements(p_pages)
    LOOP
        v_page_num := v_page_num + 1;

        IF jsonb_typeof(v_page) <> 'object' THEN
            RAISE EXCEPTION 'Page at position % must be a JSON object', v_page_num;
        END IF;

        v_page_title := TRIM(COALESCE(v_page->>'title', ''));
        IF v_page_title = '' THEN
            RAISE EXCEPTION 'Page title cannot be empty (page %)', v_page_num;
        END IF;

        v_raw_page_id := CASE
            WHEN NULLIF(TRIM(COALESCE(v_page->>'id', '')), '') ~ '^[0-9]{1,18}$'
            THEN (TRIM(v_page->>'id'))::bigint
            ELSE NULL
        END;

        IF v_raw_page_id IS NOT NULL AND v_raw_page_id = ANY(v_existing_page_ids) THEN
            IF v_raw_page_id = ANY(v_keep_page_ids) THEN
                RAISE EXCEPTION 'Duplicate page id % in p_pages', v_raw_page_id;
            END IF;
            v_keep_page_ids := array_append(v_keep_page_ids, v_raw_page_id);
        END IF;

        v_page_slots := COALESCE(v_page->'slots', '[]'::jsonb);
        IF jsonb_typeof(v_page_slots) <> 'array' THEN
            RAISE EXCEPTION 'Slots for page "%" must be a JSON array', v_page_title;
        END IF;

        v_slot_idx := 0;
        FOR v_slot IN
            SELECT value FROM jsonb_array_elements(v_page_slots)
        LOOP
            v_slot_idx := v_slot_idx + 1;

            IF jsonb_typeof(v_slot) <> 'object' THEN
                RAISE EXCEPTION 'Slot % on page "%" must be a JSON object', v_slot_idx, v_page_title;
            END IF;

            IF v_slot->'data' IS NOT NULL AND jsonb_typeof(v_slot->'data') NOT IN ('object', 'null') THEN
                RAISE EXCEPTION 'Slot % data on page "%" must be a JSON object', v_slot_idx, v_page_title;
            END IF;

            v_raw_slot_id := CASE
                WHEN NULLIF(TRIM(COALESCE(v_slot->>'id', '')), '') ~ '^[0-9]{1,18}$'
                THEN (TRIM(v_slot->>'id'))::bigint
                ELSE NULL
            END;

            IF v_raw_slot_id IS NOT NULL AND v_raw_slot_id = ANY(v_existing_slot_ids) THEN
                IF v_raw_slot_id = ANY(v_keep_slot_ids) THEN
                    RAISE EXCEPTION 'Duplicate slot id % in p_pages', v_raw_slot_id;
                END IF;
                v_keep_slot_ids := array_append(v_keep_slot_ids, v_raw_slot_id);
            ELSE
                v_has_new_slots := TRUE;
            END IF;

            v_raw_slot_num := NULLIF(TRIM(COALESCE(v_slot->>'slot_number', '')), '');
            IF v_raw_slot_num IS NOT NULL AND v_raw_slot_num ~ '^[0-9]{1,10}$' THEN
                IF v_raw_slot_num::bigint > 0 AND v_raw_slot_num::bigint <= 1000000000 THEN
                    v_slot_number := v_raw_slot_num::integer;
                ELSE
                    v_slot_number := v_slot_idx;
                END IF;
            ELSE
                v_slot_number := v_slot_idx;
            END IF;

            IF v_slot_number > v_max_incoming_slot_num THEN
                v_max_incoming_slot_num := v_slot_number;
            END IF;

            v_slot_variant := NULLIF(UPPER(TRIM(COALESCE(v_slot->>'slot_variant', ''))), '');
            IF v_slot_variant IS NOT NULL AND v_slot_variant !~ '^[A-Z]$' THEN
                RAISE EXCEPTION 'Invalid slot_variant "%" on page "%" slot %: must be empty or a single letter A-Z',
                    v_slot_variant, v_page_title, v_slot_idx;
            END IF;

            v_raw_global := NULLIF(TRIM(COALESCE(v_slot->>'global_number', '')), '');
            IF v_raw_global IS NOT NULL THEN
                IF v_raw_global !~ '^[0-9]{1,10}$' THEN
                    RAISE EXCEPTION 'Invalid global_number "%" on page "%" slot %: must be a non-negative integer',
                        v_raw_global, v_page_title, v_slot_idx;
                ELSIF v_raw_global::bigint > 2147483647 THEN
                    RAISE EXCEPTION 'Invalid global_number "%" on page "%" slot %: exceeds integer range',
                        v_raw_global, v_page_title, v_slot_idx;
                END IF;
            END IF;
        END LOOP;
    END LOOP;

    -- 7. Update template metadata
    UPDATE public.collection_templates
    SET
        title = TRIM(p_title),
        description = NULLIF(TRIM(COALESCE(p_description, '')), ''),
        image_url = NULLIF(TRIM(COALESCE(p_image_url, '')), ''),
        is_public = COALESCE(p_is_public, is_public),
        category = COALESCE(v_category, category),
        item_schema = v_item_schema,
        updated_at = NOW()
    WHERE id = p_template_id;

    -- 8. Delete removed slots first (handles empty v_keep_slot_ids safely)
    DELETE FROM public.template_slots
    WHERE template_id = p_template_id
      AND NOT (id = ANY(v_keep_slot_ids));

    -- 9. Two-phase renumbering (Phase 1)
    SELECT GREATEST(
        COALESCE(MAX(page_number), 0),
        jsonb_array_length(p_pages),
        1000000
    )
    INTO v_page_temp_offset
    FROM public.template_pages
    WHERE template_id = p_template_id;

    WITH numbered_pages AS (
        SELECT id, ROW_NUMBER() OVER (ORDER BY id) AS rn
        FROM public.template_pages
        WHERE template_id = p_template_id
    )
    UPDATE public.template_pages tp
    SET page_number = v_page_temp_offset + np.rn::integer
    FROM numbered_pages np
    WHERE tp.id = np.id;

    SELECT GREATEST(
        COALESCE(MAX(slot_number), 0),
        v_max_incoming_slot_num,
        1000000
    )
    INTO v_slot_temp_offset
    FROM public.template_slots
    WHERE template_id = p_template_id;

    WITH numbered_slots AS (
        SELECT id, ROW_NUMBER() OVER (ORDER BY id) AS rn
        FROM public.template_slots
        WHERE template_id = p_template_id
    )
    UPDATE public.template_slots ts
    SET
        slot_number = v_slot_temp_offset + ns.rn::integer,
        global_number = NULL
    FROM numbered_slots ns
    WHERE ts.id = ns.id;

    -- 10. Two-phase renumbering (Phase 2a): upsert pages in order (1..N)
    v_page_num := 0;
    FOR v_page IN
        SELECT value FROM jsonb_array_elements(p_pages)
    LOOP
        v_page_num := v_page_num + 1;
        v_page_title := TRIM(v_page->>'title');
        v_page_type := CASE
            WHEN v_page->>'type' IN ('team', 'special') THEN v_page->>'type'
            ELSE 'team'
        END;
        v_page_slots := COALESCE(v_page->'slots', '[]'::jsonb);
        v_page_slots_len := jsonb_array_length(v_page_slots);

        v_raw_page_id := CASE
            WHEN NULLIF(TRIM(COALESCE(v_page->>'id', '')), '') ~ '^[0-9]{1,18}$'
            THEN (TRIM(v_page->>'id'))::bigint
            ELSE NULL
        END;

        IF v_raw_page_id IS NOT NULL AND v_raw_page_id = ANY(v_existing_page_ids) THEN
            UPDATE public.template_pages
            SET
                page_number = v_page_num,
                title = v_page_title,
                type = v_page_type,
                slots_count = v_page_slots_len
            WHERE id = v_raw_page_id
              AND template_id = p_template_id;

            v_page_id := v_raw_page_id;
        ELSE
            INSERT INTO public.template_pages (
                template_id,
                page_number,
                title,
                type,
                slots_count
            ) VALUES (
                p_template_id,
                v_page_num,
                v_page_title,
                v_page_type,
                v_page_slots_len
            )
            RETURNING id INTO v_page_id;
        END IF;

        v_page_id_map[v_page_num] := v_page_id;
        v_final_page_ids := array_append(v_final_page_ids, v_page_id);
    END LOOP;

    -- 11. Two-phase renumbering (Phase 2b): set-based update of surviving slots
    IF cardinality(v_keep_slot_ids) > 0 THEN
        UPDATE public.template_slots ts
        SET
            page_id = incoming.page_id,
            slot_number = incoming.slot_number,
            slot_variant = incoming.slot_variant,
            global_number = incoming.global_number,
            label = incoming.label,
            is_special = incoming.is_special,
            data = incoming.data
        FROM (
            SELECT
                CASE
                    WHEN NULLIF(TRIM(COALESCE(s.slot_obj->>'id', '')), '') ~ '^[0-9]{1,18}$'
                    THEN (TRIM(s.slot_obj->>'id'))::bigint
                    ELSE NULL
                END AS slot_id,
                v_page_id_map[p.page_ord::integer] AS page_id,
                CASE
                    WHEN NULLIF(TRIM(COALESCE(s.slot_obj->>'slot_number', '')), '') ~ '^[0-9]{1,10}$'
                    THEN CASE
                        WHEN (TRIM(s.slot_obj->>'slot_number'))::bigint > 0
                             AND (TRIM(s.slot_obj->>'slot_number'))::bigint <= 1000000000
                        THEN (TRIM(s.slot_obj->>'slot_number'))::integer
                        ELSE s.slot_ord::integer
                    END
                    ELSE s.slot_ord::integer
                END AS slot_number,
                NULLIF(UPPER(TRIM(COALESCE(s.slot_obj->>'slot_variant', ''))), '') AS slot_variant,
                CASE
                    WHEN NULLIF(TRIM(COALESCE(s.slot_obj->>'global_number', '')), '') ~ '^[0-9]{1,10}$'
                    THEN (TRIM(s.slot_obj->>'global_number'))::integer
                    ELSE NULL
                END AS global_number,
                NULLIF(TRIM(COALESCE(
                    NULLIF(TRIM(COALESCE(s.slot_obj->>'label', '')), ''),
                    (CASE WHEN jsonb_typeof(s.slot_obj->'data') = 'object' THEN s.slot_obj->'data' ELSE '{}'::jsonb END)->>'Nombre',
                    (CASE WHEN jsonb_typeof(s.slot_obj->'data') = 'object' THEN s.slot_obj->'data' ELSE '{}'::jsonb END)->>'nombre',
                    (CASE WHEN jsonb_typeof(s.slot_obj->'data') = 'object' THEN s.slot_obj->'data' ELSE '{}'::jsonb END)->>'Name',
                    (CASE WHEN jsonb_typeof(s.slot_obj->'data') = 'object' THEN s.slot_obj->'data' ELSE '{}'::jsonb END)->>'name',
                    (CASE WHEN jsonb_typeof(s.slot_obj->'data') = 'object' THEN s.slot_obj->'data' ELSE '{}'::jsonb END)->>'Título',
                    (CASE WHEN jsonb_typeof(s.slot_obj->'data') = 'object' THEN s.slot_obj->'data' ELSE '{}'::jsonb END)->>'Título del Cromo',
                    ''
                )), '') AS label,
                COALESCE(
                    CASE
                        WHEN lower(TRIM(COALESCE(s.slot_obj->>'is_special', ''))) IN ('true', 'false')
                        THEN (lower(TRIM(s.slot_obj->>'is_special')))::boolean
                        ELSE NULL
                    END,
                    FALSE
                ) AS is_special,
                CASE
                    WHEN jsonb_typeof(s.slot_obj->'data') = 'object' THEN s.slot_obj->'data'
                    ELSE '{}'::jsonb
                END AS data
            FROM jsonb_array_elements(p_pages) WITH ORDINALITY AS p(page_obj, page_ord)
            CROSS JOIN LATERAL jsonb_array_elements(COALESCE(p.page_obj->'slots', '[]'::jsonb)) WITH ORDINALITY AS s(slot_obj, slot_ord)
            WHERE CASE
                WHEN NULLIF(TRIM(COALESCE(s.slot_obj->>'id', '')), '') ~ '^[0-9]{1,18}$'
                THEN (TRIM(s.slot_obj->>'id'))::bigint = ANY(v_existing_slot_ids)
                ELSE FALSE
            END
        ) incoming
        WHERE ts.id = incoming.slot_id
          AND ts.template_id = p_template_id;
    END IF;

    -- 12. Batch-insert all new slots
    IF v_has_new_slots THEN
        INSERT INTO public.template_slots (
            page_id,
            template_id,
            slot_number,
            slot_variant,
            global_number,
            label,
            is_special,
            data
        )
        SELECT
            v_page_id_map[p.page_ord::integer],
            p_template_id,
            CASE
                WHEN NULLIF(TRIM(COALESCE(s.slot_obj->>'slot_number', '')), '') ~ '^[0-9]{1,10}$'
                THEN CASE
                    WHEN (TRIM(s.slot_obj->>'slot_number'))::bigint > 0
                         AND (TRIM(s.slot_obj->>'slot_number'))::bigint <= 1000000000
                    THEN (TRIM(s.slot_obj->>'slot_number'))::integer
                    ELSE s.slot_ord::integer
                END
                ELSE s.slot_ord::integer
            END,
            NULLIF(UPPER(TRIM(COALESCE(s.slot_obj->>'slot_variant', ''))), ''),
            CASE
                WHEN NULLIF(TRIM(COALESCE(s.slot_obj->>'global_number', '')), '') ~ '^[0-9]{1,10}$'
                THEN (TRIM(s.slot_obj->>'global_number'))::integer
                ELSE NULL
            END,
            NULLIF(TRIM(COALESCE(
                NULLIF(TRIM(COALESCE(s.slot_obj->>'label', '')), ''),
                (CASE WHEN jsonb_typeof(s.slot_obj->'data') = 'object' THEN s.slot_obj->'data' ELSE '{}'::jsonb END)->>'Nombre',
                (CASE WHEN jsonb_typeof(s.slot_obj->'data') = 'object' THEN s.slot_obj->'data' ELSE '{}'::jsonb END)->>'nombre',
                (CASE WHEN jsonb_typeof(s.slot_obj->'data') = 'object' THEN s.slot_obj->'data' ELSE '{}'::jsonb END)->>'Name',
                (CASE WHEN jsonb_typeof(s.slot_obj->'data') = 'object' THEN s.slot_obj->'data' ELSE '{}'::jsonb END)->>'name',
                (CASE WHEN jsonb_typeof(s.slot_obj->'data') = 'object' THEN s.slot_obj->'data' ELSE '{}'::jsonb END)->>'Título',
                (CASE WHEN jsonb_typeof(s.slot_obj->'data') = 'object' THEN s.slot_obj->'data' ELSE '{}'::jsonb END)->>'Título del Cromo',
                ''
            )), ''),
            COALESCE(
                CASE
                    WHEN lower(TRIM(COALESCE(s.slot_obj->>'is_special', ''))) IN ('true', 'false')
                    THEN (lower(TRIM(s.slot_obj->>'is_special')))::boolean
                    ELSE NULL
                END,
                FALSE
            ),
            CASE
                WHEN jsonb_typeof(s.slot_obj->'data') = 'object' THEN s.slot_obj->'data'
                ELSE '{}'::jsonb
            END
        FROM jsonb_array_elements(p_pages) WITH ORDINALITY AS p(page_obj, page_ord)
        CROSS JOIN LATERAL jsonb_array_elements(COALESCE(p.page_obj->'slots', '[]'::jsonb)) WITH ORDINALITY AS s(slot_obj, slot_ord)
        WHERE CASE
            WHEN NULLIF(TRIM(COALESCE(s.slot_obj->>'id', '')), '') ~ '^[0-9]{1,18}$'
            THEN NOT ((TRIM(s.slot_obj->>'id'))::bigint = ANY(v_existing_slot_ids))
            ELSE TRUE
        END
        ORDER BY p.page_ord, s.slot_ord;
    END IF;

    -- 13. Delete removed pages now that surviving slots have been reassigned
    DELETE FROM public.template_pages
    WHERE template_id = p_template_id
      AND NOT (id = ANY(v_final_page_ids));

    -- 14. Reconcile template_pages.slots_count
    UPDATE public.template_pages tp
    SET slots_count = COALESCE(counts.actual_count, 0)
    FROM (
        SELECT
            p.id AS page_id,
            COUNT(ts.id)::integer AS actual_count
        FROM public.template_pages p
        LEFT JOIN public.template_slots ts
          ON ts.page_id = p.id
        WHERE p.template_id = p_template_id
        GROUP BY p.id
    ) counts
    WHERE tp.id = counts.page_id
      AND tp.slots_count IS DISTINCT FROM counts.actual_count;

    -- 15. Return summary counts
    SELECT COUNT(*)::integer
    INTO v_pages_count
    FROM public.template_pages
    WHERE template_id = p_template_id;

    SELECT COUNT(*)::integer
    INTO v_slots_count
    FROM public.template_slots
    WHERE template_id = p_template_id;

    RETURN jsonb_build_object(
        'template_id', p_template_id,
        'pages_count', v_pages_count,
        'slots_count', v_slots_count
    );
END;
$$;

ALTER FUNCTION public.save_template_structure(BIGINT, TEXT, TEXT, TEXT, BOOLEAN, JSONB, JSONB, TEXT) OWNER TO postgres;
COMMENT ON FUNCTION public.save_template_structure(BIGINT, TEXT, TEXT, TEXT, BOOLEAN, JSONB, JSONB, TEXT)
    IS 'Atomically saves template metadata (including optional p_category), pages, and slots non-destructively with two-phase renumbering, set-based slot updates, 30s timeout headroom, and admin support.';

REVOKE ALL ON FUNCTION public.save_template_structure(BIGINT, TEXT, TEXT, TEXT, BOOLEAN, JSONB, JSONB, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_template_structure(BIGINT, TEXT, TEXT, TEXT, BOOLEAN, JSONB, JSONB, TEXT) TO authenticated, service_role;

-- =============================================================================
-- 8. Initial population of template_catalog_stats
-- =============================================================================
SELECT public.refresh_template_catalog_stats();
