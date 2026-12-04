-- Migration: Add lightweight category filtering to collection_templates
-- Description:
-- 1. Adds category column with CHECK constraint and partial index on public non-deleted templates
-- 2. Backfills existing live templates idempotently (Pokémon TCG, sports, kiosco, default football)
-- 3. Updates list_public_templates to accept optional p_category and return category
-- 4. Updates get_public_template_counts to accept optional p_category for accurate tab badges
-- 5. Updates get_template_details to expose category in the returned template JSON

-- 1. Add category column and CHECK constraint (idempotent)
ALTER TABLE public.collection_templates
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'football';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'collection_templates_category_check'
      AND conrelid = 'public.collection_templates'::regclass
  ) THEN
    ALTER TABLE public.collection_templates
      ADD CONSTRAINT collection_templates_category_check
      CHECK (category IN ('football', 'sports', 'pokemon', 'tcg', 'kiosco'));
  END IF;
END $$;

-- 2. Partial index for public template category filtering
CREATE INDEX IF NOT EXISTS idx_collection_templates_category
  ON public.collection_templates (category)
  WHERE deleted_at IS NULL AND is_public = TRUE;

-- 3. Idempotent backfill of existing live rows (all other rows stay 'football')
UPDATE public.collection_templates
SET category = 'pokemon'
WHERE title LIKE 'Pokémon TCG:%'
  AND category <> 'pokemon';

UPDATE public.collection_templates
SET category = 'sports'
WHERE id = 123
  AND category <> 'sports';

UPDATE public.collection_templates
SET category = 'kiosco'
WHERE id IN (75, 119, 121, 155)
  AND category <> 'kiosco';

-- 4. Replace 6-param list_public_templates with backwards-compatible 7-param version
-- Dropping the prior signature first avoids PostgREST overload ambiguity (PGRST203).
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
    category text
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
        COALESCE(slot_counts.total_count, 0) AS total_slots,
        ct.category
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
    AND (
        p_category IS NULL
        OR p_category = ''
        OR ct.category = p_category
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

GRANT ALL ON FUNCTION public.list_public_templates(text, text, integer, integer, text, boolean, text) TO anon;
GRANT ALL ON FUNCTION public.list_public_templates(text, text, integer, integer, text, boolean, text) TO authenticated;
GRANT ALL ON FUNCTION public.list_public_templates(text, text, integer, integer, text, boolean, text) TO service_role;

COMMENT ON FUNCTION public.list_public_templates(text, text, integer, integer, text, boolean, text)
  IS 'Lists public templates with optional search, sort, country sort priority, official/community (is_featured), and category filtering (hides deleted from non-admins)';

-- 5. Replace 2-param get_public_template_counts with backwards-compatible 3-param version
-- Dropping the prior signature first avoids PostgREST overload ambiguity (PGRST203).
DROP FUNCTION IF EXISTS public.get_public_template_counts(text, text);
DROP FUNCTION IF EXISTS public.get_public_template_counts(text, text, text);

CREATE OR REPLACE FUNCTION public.get_public_template_counts(
    p_search text DEFAULT NULL,
    p_country_code text DEFAULT NULL,
    p_category text DEFAULT NULL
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
    )
    AND (
        p_category IS NULL
        OR p_category = ''
        OR ct.category = p_category
    );
END;
$$;

GRANT ALL ON FUNCTION public.get_public_template_counts(text, text, text) TO anon;
GRANT ALL ON FUNCTION public.get_public_template_counts(text, text, text) TO authenticated;
GRANT ALL ON FUNCTION public.get_public_template_counts(text, text, text) TO service_role;

COMMENT ON FUNCTION public.get_public_template_counts(text, text, text)
  IS 'Returns official, community, and total counts of public templates matching list_public_templates visibility, search, and category criteria';

-- 6. Update get_template_details(p_template_id) to include category
CREATE OR REPLACE FUNCTION public.get_template_details(p_template_id BIGINT)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
SET work_mem TO '16MB'
AS $$
DECLARE
    v_template JSON;
    v_pages JSON;
    v_is_admin BOOLEAN;
    v_deleted_at TIMESTAMPTZ;
BEGIN
    -- Check if user is admin
    v_is_admin := EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = auth.uid()
          AND profiles.is_admin = TRUE
    );

    -- Get template info including deleted_at, item_schema, is_featured, featured_priority, slug, and category
    SELECT
        json_build_object(
            'id', ct.id,
            'author_id', ct.author_id,
            'author_nickname', p.nickname,
            'title', ct.title,
            'description', ct.description,
            'image_url', ct.image_url,
            'is_public', ct.is_public,
            'is_featured', COALESCE(ct.is_featured, FALSE),
            'featured_priority', ct.featured_priority,
            'slug', ct.slug,
            'category', ct.category,
            'rating_avg', ct.rating_avg,
            'rating_count', ct.rating_count,
            'copies_count', ct.copies_count,
            'created_at', ct.created_at,
            'updated_at', ct.updated_at,
            'deleted_at', ct.deleted_at,
            'item_schema', ct.item_schema
        ),
        ct.deleted_at
    INTO v_template, v_deleted_at
    FROM public.collection_templates ct
    JOIN public.profiles p ON ct.author_id = p.id
    WHERE ct.id = p_template_id;

    IF v_template IS NULL THEN
        RAISE EXCEPTION 'Template not found';
    END IF;

    IF NOT v_is_admin AND v_deleted_at IS NOT NULL THEN
        RAISE EXCEPTION 'Template not found';
    END IF;

    -- Get pages with slots including metadata
    SELECT json_agg(
        json_build_object(
            'id', tp.id,
            'page_number', tp.page_number,
            'title', tp.title,
            'type', tp.type,
            'slots_count', tp.slots_count,
            'slots', COALESCE(
                (
                    SELECT json_agg(
                        json_build_object(
                            'id', ts.id,
                            'slot_number', ts.slot_number,
                            'slot_variant', ts.slot_variant,
                            'global_number', ts.global_number,
                            'label', ts.label,
                            'is_special', ts.is_special,
                            'data', ts.data
                        )
                        ORDER BY ts.slot_number, ts.slot_variant NULLS FIRST
                    )
                    FROM public.template_slots ts
                    WHERE ts.page_id = tp.id
                ),
                '[]'::json
            )
        )
        ORDER BY tp.page_number
    )
    INTO v_pages
    FROM public.template_pages tp
    WHERE tp.template_id = p_template_id;

    RETURN json_build_object(
        'template', v_template,
        'pages', COALESCE(v_pages, '[]'::json)
    );
END;
$$;

GRANT ALL ON FUNCTION public.get_template_details(BIGINT) TO anon;
GRANT ALL ON FUNCTION public.get_template_details(BIGINT) TO authenticated;
GRANT ALL ON FUNCTION public.get_template_details(BIGINT) TO service_role;

COMMENT ON FUNCTION public.get_template_details(BIGINT)
  IS 'Gets template details including is_featured, featured_priority, slug, and category (hides deleted from non-admins)';
