-- Migration: Add optional p_is_featured filter to list_public_templates
-- and add get_public_template_counts RPC for 3-way Official / Community / All tabs.

-- 1. Replace 5-param list_public_templates with backwards-compatible 6-param version
-- Dropping the 5-param signature first avoids PostgREST overload ambiguity (PGRST203).
DROP FUNCTION IF EXISTS public.list_public_templates(text, text, integer, integer, text);

CREATE OR REPLACE FUNCTION public.list_public_templates(
    p_search text DEFAULT NULL,
    p_sort_by text DEFAULT 'recent',
    p_limit integer DEFAULT 20,
    p_offset integer DEFAULT 0,
    p_country_code text DEFAULT NULL,
    p_is_featured boolean DEFAULT NULL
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
    total_slots bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    v_is_admin BOOLEAN;
BEGIN
    v_is_admin := EXISTS (
        SELECT 1 FROM profiles
        WHERE profiles.id = auth.uid() AND profiles.is_admin = TRUE
    );

    RETURN QUERY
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
        COALESCE(slot_counts.total_count, 0) AS total_slots
    FROM collection_templates ct
    JOIN profiles p ON ct.author_id = p.id
    LEFT JOIN (
        SELECT template_id, COUNT(*) AS page_count
        FROM template_pages
        GROUP BY template_id
    ) page_counts ON ct.id = page_counts.template_id
    LEFT JOIN (
        SELECT template_id, COUNT(*) AS total_count
        FROM template_slots
        GROUP BY template_id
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
    ORDER BY
        ct.is_featured DESC,
        ct.featured_priority ASC NULLS LAST,
        CASE WHEN p_country_code IS NOT NULL AND ct.country_code = p_country_code THEN 0 ELSE 1 END ASC,
        CASE WHEN p_sort_by = 'recent' THEN ct.created_at END DESC NULLS LAST,
        CASE WHEN p_sort_by = 'rating' THEN ct.rating_avg END DESC NULLS LAST,
        CASE WHEN p_sort_by = 'rating' THEN ct.rating_count END DESC NULLS LAST,
        CASE WHEN p_sort_by = 'popular' THEN ct.copies_count END DESC NULLS LAST,
        ct.created_at DESC
    LIMIT p_limit
    OFFSET p_offset;
END;
$$;

GRANT ALL ON FUNCTION public.list_public_templates(text, text, integer, integer, text, boolean) TO anon;
GRANT ALL ON FUNCTION public.list_public_templates(text, text, integer, integer, text, boolean) TO authenticated;
GRANT ALL ON FUNCTION public.list_public_templates(text, text, integer, integer, text, boolean) TO service_role;

COMMENT ON FUNCTION public.list_public_templates(text, text, integer, integer, text, boolean)
  IS 'Lists public templates with optional search, sort, country sort priority, and official/community (is_featured) filtering (hides deleted from non-admins)';

-- 2. Create get_public_template_counts RPC with identical visibility/search semantics
CREATE OR REPLACE FUNCTION public.get_public_template_counts(
    p_search text DEFAULT NULL,
    p_country_code text DEFAULT NULL
)
RETURNS TABLE(
    official_count bigint,
    community_count bigint,
    total_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    v_is_admin BOOLEAN;
BEGIN
    -- Note: p_country_code is accepted for API parity with list_public_templates,
    -- where it only affects sort priority (not visibility filtering).
    v_is_admin := EXISTS (
        SELECT 1 FROM profiles
        WHERE profiles.id = auth.uid() AND profiles.is_admin = TRUE
    );

    RETURN QUERY
    SELECT
        COUNT(*) FILTER (WHERE COALESCE(ct.is_featured, FALSE) = TRUE) AS official_count,
        COUNT(*) FILTER (WHERE COALESCE(ct.is_featured, FALSE) = FALSE) AS community_count,
        COUNT(*) AS total_count
    FROM collection_templates ct
    JOIN profiles p ON ct.author_id = p.id
    WHERE ct.is_public = TRUE
    AND (v_is_admin OR ct.deleted_at IS NULL)
    AND (
        p_search IS NULL
        OR p_search = ''
        OR (
            ct.title ILIKE '%' || p_search || '%' OR
            COALESCE(ct.description, '') ILIKE '%' || p_search || '%'
        )
    );
END;
$$;

GRANT ALL ON FUNCTION public.get_public_template_counts(text, text) TO anon;
GRANT ALL ON FUNCTION public.get_public_template_counts(text, text) TO authenticated;
GRANT ALL ON FUNCTION public.get_public_template_counts(text, text) TO service_role;

COMMENT ON FUNCTION public.get_public_template_counts(text, text)
  IS 'Returns official, community, and total counts of public templates matching list_public_templates visibility and search criteria';
