-- =============================================================================
-- Migration: Prioritize collectors then Match duplicates in public templates
-- Timestamp: 20261219190000
--
-- Summary:
--   Updates public.list_public_templates so that:
--     1. Default p_sort_by is 'popular' (instead of 'recent').
--     2. 'popular' orders every section with collections showing coleccionistas
--        (>= 10 cold-start visibility threshold) first by most coleccionistas,
--        then by most Match duplicates (match_duplicates_count), then remaining
--        collectors (< 10) and marketplace ads.
--     3. active_collectors_count in SELECT uses the same COALESCE fallback as
--        ORDER BY for newly created templates between pg_cron refreshes.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.list_public_templates(
    p_search text DEFAULT NULL,
    p_sort_by text DEFAULT 'popular',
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
    v_sort_by TEXT := COALESCE(NULLIF(lower(trim(p_sort_by)), ''), 'popular');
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
        COALESCE(tcs.active_collectors_count, ct.copies_count, 0)::integer AS active_collectors_count,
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
        -- 'popular' (default): visible collectors (>= 10 cold-start threshold) first,
        -- then most Match duplicates, then remaining collectors (< 10) and marketplace ads.
        CASE WHEN v_sort_by = 'popular' THEN
            CASE
                WHEN COALESCE(tcs.active_collectors_count, ct.copies_count, 0) >= 10
                THEN COALESCE(tcs.active_collectors_count, ct.copies_count, 0)
                ELSE 0
            END
        END DESC NULLS LAST,
        CASE WHEN v_sort_by = 'popular' THEN COALESCE(tcs.match_duplicates_count, 0) END DESC NULLS LAST,
        CASE WHEN v_sort_by = 'popular' THEN COALESCE(tcs.active_collectors_count, ct.copies_count, 0) END DESC NULLS LAST,
        CASE WHEN v_sort_by = 'popular' THEN COALESCE(tcs.marketplace_ads_count, 0) END DESC NULLS LAST,
        -- 'recent': newest first, then combined liquidity
        CASE WHEN v_sort_by = 'recent' THEN ct.created_at END DESC NULLS LAST,
        CASE WHEN v_sort_by = 'recent' THEN (COALESCE(tcs.marketplace_ads_count, 0) + COALESCE(tcs.match_duplicates_count, 0)) END DESC NULLS LAST,
        -- 'active': weighted marketplace + match activity, then collectors
        CASE WHEN v_sort_by = 'active' THEN (COALESCE(tcs.marketplace_ads_count, 0) * 3 + COALESCE(tcs.match_duplicates_count, 0)) END DESC NULLS LAST,
        CASE WHEN v_sort_by = 'active' THEN COALESCE(tcs.active_collectors_count, 0) END DESC NULLS LAST,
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
  IS 'Lists public templates with liquidity stats (collectors, marketplace ads, match duplicates), viewer copy/completion progress, category & origin filters, defaulting to popular (most visible collectors first, then most Match duplicates).';
