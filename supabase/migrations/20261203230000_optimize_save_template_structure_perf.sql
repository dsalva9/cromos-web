-- Migration: Optimize save_template_structure performance & statement_timeout headroom
-- Purpose:
--   1. Set function-level statement_timeout = '30s' on public.save_template_structure
--      (alongside search_path = 'public') so large official albums with 1,000+ copies
--      (e.g., World Cup 2026 with 1,032 copies x 992 slots) have comfortable headroom
--      beyond PostgREST's default 8s authenticated statement_timeout.
--   2. Replace Step 11's row-by-row PL/pgSQL FOR loop over surviving slots with a single
--      set-based UPDATE ... FROM (...) incoming join, keeping all validation, locking,
--      permissions, two-phase renumbering, normalization/fallback rules, batch insert,
--      and grants identical.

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
SET statement_timeout TO '30s'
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

    -- 11. Two-phase renumbering (Phase 2b): update all surviving slots in a single
    --     set-based UPDATE (runs before deleting removed pages so slots moved off a
    --     removed page survive intact; all surviving slots currently sit at
    --     slot_number > v_slot_temp_offset with global_number IS NULL).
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
    IS 'Atomically saves template metadata, pages, and slots non-destructively (preserving existing IDs and user_template_progress) with two-phase renumbering, set-based slot updates, 30s timeout headroom, and admin support.';

REVOKE ALL ON FUNCTION public.save_template_structure(BIGINT, TEXT, TEXT, TEXT, BOOLEAN, JSONB, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_template_structure(BIGINT, TEXT, TEXT, TEXT, BOOLEAN, JSONB, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_template_structure(BIGINT, TEXT, TEXT, TEXT, BOOLEAN, JSONB, JSONB) TO service_role;
