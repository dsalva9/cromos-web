-- Migration: Non-Destructive Template Updates, Auto-Sync Trigger, Admin Access & Official Template Metadata
-- Purpose:
--   1. Add save_template_structure(...) RPC for atomic, non-destructive edits that preserve
--      template_pages.id / template_slots.id (and therefore user_template_progress & trade_listings.slot_id),
--      handle two-phase renumbering across all unique constraints, and support admin editing.
--   2. Add statement-level AFTER INSERT trigger on template_slots (trg_sync_new_template_slots) to
--      auto-populate 'missing' user_template_progress rows across all copies of the template,
--      plus one-time idempotent backfill and template_pages.slots_count reconciliation.
--   3. Add admin RLS policies on template_pages and template_slots, and allow admins in existing
--      template management RPCs (add_template_page_v2, update_template_metadata, update_template_page,
--      update_template_slot, delete_template_page, delete_template_slot, publish_template).
--   4. Update get_template_details(p_template_id) to expose is_featured, featured_priority, and slug
--      while preserving work_mem = '16MB'.

-- =============================================================================
-- 1. Non-Destructive Structure Save RPC: public.save_template_structure
-- =============================================================================

CREATE OR REPLACE FUNCTION public.save_template_structure(
    p_template_id BIGINT,
    p_title TEXT,
    p_description TEXT DEFAULT NULL,
    p_image_url TEXT DEFAULT NULL,
    p_is_public BOOLEAN DEFAULT NULL,
    p_item_schema JSONB DEFAULT '[]'::jsonb,
    p_pages JSONB DEFAULT '[]'::jsonb
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
    v_user_id UUID;
    v_is_admin BOOLEAN;
    v_template public.collection_templates%ROWTYPE;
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
    v_global_number INTEGER;
    v_data JSONB;
    v_label TEXT;
    v_is_special BOOLEAN;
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
        item_schema = v_item_schema,
        updated_at = NOW()
    WHERE id = p_template_id;

    -- 8. Delete removed slots first (handles empty v_keep_slot_ids safely)
    DELETE FROM public.template_slots
    WHERE template_id = p_template_id
      AND NOT (id = ANY(v_keep_slot_ids));

    -- 9. Two-phase renumbering (Phase 1): move all remaining pages and surviving slots
    --    to collision-free positive temporary ranges and clear global_number so swaps,
    --    reorders, and cross-page moves cannot violate unique_template_page,
    --    unique_page_slot_variant, or idx_template_slots_unique_global_number.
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

    -- 11. Two-phase renumbering (Phase 2b): update surviving slots in place
    --     (runs before deleting removed pages so slots moved off a removed page survive intact)
    v_page_num := 0;
    FOR v_page IN
        SELECT value FROM jsonb_array_elements(p_pages)
    LOOP
        v_page_num := v_page_num + 1;
        v_page_id := v_page_id_map[v_page_num];
        v_page_slots := COALESCE(v_page->'slots', '[]'::jsonb);

        v_slot_idx := 0;
        FOR v_slot IN
            SELECT value FROM jsonb_array_elements(v_page_slots)
        LOOP
            v_slot_idx := v_slot_idx + 1;

            v_raw_slot_id := CASE
                WHEN NULLIF(TRIM(COALESCE(v_slot->>'id', '')), '') ~ '^[0-9]{1,18}$'
                THEN (TRIM(v_slot->>'id'))::bigint
                ELSE NULL
            END;

            IF v_raw_slot_id IS NOT NULL AND v_raw_slot_id = ANY(v_existing_slot_ids) THEN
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

                v_slot_variant := NULLIF(UPPER(TRIM(COALESCE(v_slot->>'slot_variant', ''))), '');

                v_raw_global := NULLIF(TRIM(COALESCE(v_slot->>'global_number', '')), '');
                v_global_number := CASE
                    WHEN v_raw_global IS NOT NULL THEN v_raw_global::integer
                    ELSE NULL
                END;

                v_data := CASE
                    WHEN jsonb_typeof(v_slot->'data') = 'object' THEN v_slot->'data'
                    ELSE '{}'::jsonb
                END;

                v_label := NULLIF(TRIM(COALESCE(
                    NULLIF(TRIM(COALESCE(v_slot->>'label', '')), ''),
                    v_data->>'Nombre',
                    v_data->>'nombre',
                    v_data->>'Name',
                    v_data->>'name',
                    v_data->>'Título',
                    v_data->>'Título del Cromo',
                    ''
                )), '');

                v_is_special := COALESCE(
                    CASE
                        WHEN lower(TRIM(COALESCE(v_slot->>'is_special', ''))) IN ('true', 'false')
                        THEN (lower(TRIM(v_slot->>'is_special')))::boolean
                        ELSE NULL
                    END,
                    FALSE
                );

                UPDATE public.template_slots
                SET
                    page_id = v_page_id,
                    slot_number = v_slot_number,
                    slot_variant = v_slot_variant,
                    global_number = v_global_number,
                    label = v_label,
                    is_special = v_is_special,
                    data = v_data
                WHERE id = v_raw_slot_id
                  AND template_id = p_template_id;
            END IF;
        END LOOP;
    END LOOP;

    -- 12. Batch-insert all new slots in a single statement so trg_sync_new_template_slots
    --     fires at most once per save_template_structure call.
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

    -- 13. Delete removed pages now that all surviving slots have been reassigned to final pages
    DELETE FROM public.template_pages
    WHERE template_id = p_template_id
      AND NOT (id = ANY(v_final_page_ids));

    -- 14. Reconcile template_pages.slots_count with actual slot counts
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

ALTER FUNCTION public.save_template_structure(BIGINT, TEXT, TEXT, TEXT, BOOLEAN, JSONB, JSONB) OWNER TO postgres;
COMMENT ON FUNCTION public.save_template_structure(BIGINT, TEXT, TEXT, TEXT, BOOLEAN, JSONB, JSONB)
    IS 'Atomically saves template metadata, pages, and slots non-destructively (preserving existing IDs and user_template_progress) with two-phase renumbering and admin support.';

REVOKE ALL ON FUNCTION public.save_template_structure(BIGINT, TEXT, TEXT, TEXT, BOOLEAN, JSONB, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_template_structure(BIGINT, TEXT, TEXT, TEXT, BOOLEAN, JSONB, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_template_structure(BIGINT, TEXT, TEXT, TEXT, BOOLEAN, JSONB, JSONB) TO service_role;


-- =============================================================================
-- 2. Statement-Level Auto-Sync Trigger, Backfill & slots_count Reconciliation
-- =============================================================================

CREATE OR REPLACE FUNCTION public.sync_new_template_slots_to_copies()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
    INSERT INTO public.user_template_progress (
        user_id,
        copy_id,
        slot_id,
        status,
        count
    )
    SELECT
        utc.user_id,
        utc.id,
        ns.id,
        'missing',
        0
    FROM new_slots ns
    JOIN public.user_template_copies utc
      ON utc.template_id = ns.template_id
    WHERE ns.template_id IS NOT NULL
    ON CONFLICT (user_id, copy_id, slot_id) DO NOTHING;

    RETURN NULL;
END;
$$;

ALTER FUNCTION public.sync_new_template_slots_to_copies() OWNER TO postgres;
COMMENT ON FUNCTION public.sync_new_template_slots_to_copies()
    IS 'Statement-level trigger function that auto-populates missing user_template_progress rows for all existing copies when new template_slots are inserted.';

DROP TRIGGER IF EXISTS trg_sync_new_template_slots ON public.template_slots;
CREATE TRIGGER trg_sync_new_template_slots
    AFTER INSERT ON public.template_slots
    REFERENCING NEW TABLE AS new_slots
    FOR EACH STATEMENT
    EXECUTE FUNCTION public.sync_new_template_slots_to_copies();

-- One-time idempotent backfill for any pre-existing missing progress rows
INSERT INTO public.user_template_progress (
    user_id,
    copy_id,
    slot_id,
    status,
    count
)
SELECT
    utc.user_id,
    utc.id,
    ts.id,
    'missing',
    0
FROM public.user_template_copies utc
JOIN public.template_slots ts
  ON ts.template_id = utc.template_id
WHERE utc.template_id IS NOT NULL
  AND NOT EXISTS (
      SELECT 1
      FROM public.user_template_progress utp
      WHERE utp.user_id = utc.user_id
        AND utp.copy_id = utc.id
        AND utp.slot_id = ts.id
  )
ON CONFLICT (user_id, copy_id, slot_id) DO NOTHING;

-- One-time reconciliation of drifted template_pages.slots_count values
UPDATE public.template_pages tp
SET slots_count = COALESCE(counts.actual_count, 0)
FROM (
    SELECT
        p.id AS page_id,
        COUNT(ts.id)::integer AS actual_count
    FROM public.template_pages p
    LEFT JOIN public.template_slots ts
      ON ts.page_id = p.id
    GROUP BY p.id
) counts
WHERE tp.id = counts.page_id
  AND tp.slots_count IS DISTINCT FROM counts.actual_count;


-- =============================================================================
-- 3. Admin RLS Policies on template_pages & template_slots + Admin RPC Bypass
-- =============================================================================

DROP POLICY IF EXISTS "Admins have full access to template pages" ON public.template_pages;
CREATE POLICY "Admins have full access to template pages"
    ON public.template_pages
    FOR ALL
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.profiles
            WHERE profiles.id = (SELECT auth.uid())
              AND profiles.is_admin = TRUE
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.profiles
            WHERE profiles.id = (SELECT auth.uid())
              AND profiles.is_admin = TRUE
        )
    );

DROP POLICY IF EXISTS "Admins have full access to template slots" ON public.template_slots;
CREATE POLICY "Admins have full access to template slots"
    ON public.template_slots
    FOR ALL
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.profiles
            WHERE profiles.id = (SELECT auth.uid())
              AND profiles.is_admin = TRUE
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.profiles
            WHERE profiles.id = (SELECT auth.uid())
              AND profiles.is_admin = TRUE
        )
    );

-- 3a. add_template_page_v2 (allow author OR admin; preserve existing caller contract)
CREATE OR REPLACE FUNCTION public.add_template_page_v2(
    p_template_id BIGINT,
    p_title TEXT,
    p_type TEXT,
    p_slots JSONB
) RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
    v_page_id BIGINT;
    v_page_number INTEGER;
    v_slots_count INTEGER;
    v_slot_record RECORD;
    v_slot_index INTEGER := 1;
    v_slots_json JSONB;
BEGIN
    -- Validate user is authenticated
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'User must be authenticated';
    END IF;

    -- Validate type is allowed
    IF p_type NOT IN ('team', 'special') THEN
        RAISE EXCEPTION 'Type must be either team or special';
    END IF;

    -- Validate template belongs to user or user is admin
    IF NOT EXISTS (
        SELECT 1
        FROM public.collection_templates
        WHERE id = p_template_id
          AND (
              author_id = auth.uid()
              OR EXISTS (
                  SELECT 1 FROM public.profiles
                  WHERE id = auth.uid() AND is_admin = TRUE
              )
          )
    ) THEN
        RAISE EXCEPTION 'Template not found or you do not have permission';
    END IF;

    -- Handle different input types for p_slots
    IF p_slots IS NULL THEN
        RAISE EXCEPTION 'Slots cannot be null';
    END IF;

    IF jsonb_typeof(p_slots) = 'array' THEN
        v_slots_json := p_slots;
    ELSIF jsonb_typeof(p_slots) = 'string' THEN
        BEGIN
            v_slots_json := p_slots::text::jsonb;
        EXCEPTION WHEN OTHERS THEN
            RAISE EXCEPTION 'Invalid JSON in slots parameter';
        END;
    ELSIF jsonb_typeof(p_slots) IN ('object', 'null') THEN
        v_slots_json := jsonb_build_array(p_slots);
    ELSE
        RAISE EXCEPTION 'Invalid slots parameter type: %', jsonb_typeof(p_slots);
    END IF;

    -- Validate slots is not empty
    IF v_slots_json IS NULL OR jsonb_array_length(v_slots_json) = 0 THEN
        RAISE EXCEPTION 'Must provide at least one slot';
    END IF;

    -- Calculate next page number
    SELECT COALESCE(MAX(page_number), 0) + 1 INTO v_page_number
    FROM public.template_pages
    WHERE template_id = p_template_id;

    -- Calculate slots count
    v_slots_count := jsonb_array_length(v_slots_json);

    -- Insert the page
    INSERT INTO public.template_pages (
        template_id,
        page_number,
        title,
        type,
        slots_count
    ) VALUES (
        p_template_id,
        v_page_number,
        p_title,
        p_type,
        v_slots_count
    ) RETURNING id INTO v_page_id;

    -- Add slots to the page with dynamic data
    FOR v_slot_record IN
        SELECT * FROM jsonb_to_recordset(v_slots_json) AS x(
            data JSONB
        )
    LOOP
        INSERT INTO public.template_slots (
            page_id,
            slot_number,
            label,
            data
        ) VALUES (
            v_page_id,
            v_slot_index,
            COALESCE(
                v_slot_record.data->>'Nombre',
                v_slot_record.data->>'nombre',
                v_slot_record.data->>'Name',
                v_slot_record.data->>'name',
                v_slot_record.data->>'Título',
                v_slot_record.data->>'Título del Cromo'
            ),
            COALESCE(v_slot_record.data, '{}'::jsonb)
        );

        v_slot_index := v_slot_index + 1;
    END LOOP;

    RETURN v_page_id;
END;
$$;

-- 3b. update_template_metadata (allow author OR admin)
CREATE OR REPLACE FUNCTION public.update_template_metadata(
    p_template_id BIGINT,
    p_title TEXT DEFAULT NULL::TEXT,
    p_description TEXT DEFAULT NULL::TEXT,
    p_image_url TEXT DEFAULT NULL::TEXT,
    p_is_public BOOLEAN DEFAULT NULL::BOOLEAN
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'User must be authenticated';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.collection_templates
        WHERE id = p_template_id
          AND (
              author_id = auth.uid()
              OR EXISTS (
                  SELECT 1 FROM public.profiles
                  WHERE id = auth.uid() AND is_admin = TRUE
              )
          )
    ) THEN
        RAISE EXCEPTION 'You do not have permission to edit this template';
    END IF;

    UPDATE public.collection_templates
    SET
        title = COALESCE(p_title, title),
        description = COALESCE(p_description, description),
        image_url = COALESCE(p_image_url, image_url),
        is_public = COALESCE(p_is_public, is_public),
        updated_at = NOW()
    WHERE id = p_template_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Template not found';
    END IF;
END;
$$;

-- 3c. update_template_page (allow author OR admin)
CREATE OR REPLACE FUNCTION public.update_template_page(
    p_page_id BIGINT,
    p_title TEXT DEFAULT NULL::TEXT,
    p_type TEXT DEFAULT NULL::TEXT,
    p_page_number INTEGER DEFAULT NULL::INTEGER
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
    v_template_id BIGINT;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'User must be authenticated';
    END IF;

    SELECT template_id INTO v_template_id
    FROM public.template_pages
    WHERE id = p_page_id;

    IF NOT EXISTS (
        SELECT 1
        FROM public.collection_templates
        WHERE id = v_template_id
          AND (
              author_id = auth.uid()
              OR EXISTS (
                  SELECT 1 FROM public.profiles
                  WHERE id = auth.uid() AND is_admin = TRUE
              )
          )
    ) THEN
        RAISE EXCEPTION 'You do not have permission to edit this template';
    END IF;

    UPDATE public.template_pages
    SET
        title = COALESCE(p_title, title),
        type = COALESCE(p_type, type),
        page_number = COALESCE(p_page_number, page_number)
    WHERE id = p_page_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Page not found';
    END IF;

    UPDATE public.collection_templates
    SET updated_at = NOW()
    WHERE id = v_template_id;
END;
$$;

-- 3d. update_template_slot (allow author OR admin)
CREATE OR REPLACE FUNCTION public.update_template_slot(
    p_slot_id BIGINT,
    p_label TEXT DEFAULT NULL::TEXT,
    p_is_special BOOLEAN DEFAULT NULL::BOOLEAN
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
    v_template_id BIGINT;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'User must be authenticated';
    END IF;

    SELECT tp.template_id INTO v_template_id
    FROM public.template_slots ts
    JOIN public.template_pages tp ON ts.page_id = tp.id
    WHERE ts.id = p_slot_id;

    IF NOT EXISTS (
        SELECT 1
        FROM public.collection_templates
        WHERE id = v_template_id
          AND (
              author_id = auth.uid()
              OR EXISTS (
                  SELECT 1 FROM public.profiles
                  WHERE id = auth.uid() AND is_admin = TRUE
              )
          )
    ) THEN
        RAISE EXCEPTION 'You do not have permission to edit this template';
    END IF;

    UPDATE public.template_slots
    SET
        label = COALESCE(p_label, label),
        is_special = COALESCE(p_is_special, is_special)
    WHERE id = p_slot_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Slot not found';
    END IF;

    UPDATE public.collection_templates
    SET updated_at = NOW()
    WHERE id = v_template_id;
END;
$$;

-- 3e. delete_template_page (allow author OR admin)
CREATE OR REPLACE FUNCTION public.delete_template_page(
    p_page_id BIGINT
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
    v_template_id BIGINT;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'User must be authenticated';
    END IF;

    SELECT template_id INTO v_template_id
    FROM public.template_pages
    WHERE id = p_page_id;

    IF NOT EXISTS (
        SELECT 1
        FROM public.collection_templates
        WHERE id = v_template_id
          AND (
              author_id = auth.uid()
              OR EXISTS (
                  SELECT 1 FROM public.profiles
                  WHERE id = auth.uid() AND is_admin = TRUE
              )
          )
    ) THEN
        RAISE EXCEPTION 'You do not have permission to edit this template';
    END IF;

    DELETE FROM public.template_pages WHERE id = p_page_id;

    UPDATE public.collection_templates
    SET updated_at = NOW()
    WHERE id = v_template_id;
END;
$$;

-- 3f. delete_template_slot (allow author OR admin + keep slots_count in sync)
CREATE OR REPLACE FUNCTION public.delete_template_slot(
    p_slot_id BIGINT
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
    v_template_id BIGINT;
    v_page_id BIGINT;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'User must be authenticated';
    END IF;

    SELECT tp.template_id, ts.page_id
    INTO v_template_id, v_page_id
    FROM public.template_slots ts
    JOIN public.template_pages tp ON ts.page_id = tp.id
    WHERE ts.id = p_slot_id;

    IF NOT EXISTS (
        SELECT 1
        FROM public.collection_templates
        WHERE id = v_template_id
          AND (
              author_id = auth.uid()
              OR EXISTS (
                  SELECT 1 FROM public.profiles
                  WHERE id = auth.uid() AND is_admin = TRUE
              )
          )
    ) THEN
        RAISE EXCEPTION 'You do not have permission to edit this template';
    END IF;

    DELETE FROM public.template_slots WHERE id = p_slot_id;

    UPDATE public.template_pages
    SET slots_count = (
        SELECT COUNT(*)::integer
        FROM public.template_slots
        WHERE page_id = v_page_id
    )
    WHERE id = v_page_id;

    UPDATE public.collection_templates
    SET updated_at = NOW()
    WHERE id = v_template_id;
END;
$$;

-- 3g. publish_template (allow author OR admin)
CREATE OR REPLACE FUNCTION public.publish_template(
    p_template_id BIGINT,
    p_is_public BOOLEAN
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'User must be authenticated';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.collection_templates
        WHERE id = p_template_id
          AND (
              author_id = auth.uid()
              OR EXISTS (
                  SELECT 1 FROM public.profiles
                  WHERE id = auth.uid() AND is_admin = TRUE
              )
          )
    ) THEN
        RAISE EXCEPTION 'Template not found or you do not have permission';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.template_pages
        WHERE template_id = p_template_id
    ) THEN
        RAISE EXCEPTION 'Template must have at least one page before publishing';
    END IF;

    UPDATE public.collection_templates
    SET is_public = p_is_public, updated_at = NOW()
    WHERE id = p_template_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Failed to update template';
    END IF;
END;
$$;


-- =============================================================================
-- 4. Update get_template_details(p_template_id) to expose Official/SEO fields
-- =============================================================================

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

    -- Get template info including deleted_at, item_schema, is_featured, featured_priority, and slug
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

ALTER FUNCTION public.get_template_details(BIGINT) OWNER TO postgres;
COMMENT ON FUNCTION public.get_template_details(BIGINT)
    IS 'Gets template details including is_featured, featured_priority, and slug (hides deleted from non-admins)';
