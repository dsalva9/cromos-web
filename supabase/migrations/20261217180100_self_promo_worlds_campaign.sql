-- =============================================================================
-- Migration: Self-Promo 2x/Device View Cap & Worlds Launch Campaign
-- Timestamp: 20261217180100
--
-- Summary:
--   1. Adds self_promo_campaigns.max_views_per_device (INT NOT NULL DEFAULT 1, CHECK 1..20)
--   2. Exposes max_views_per_device in get_interstitial_runtime_config() and
--      admin_get_interstitial_overview()
--   3. Updates admin_upsert_self_promo_campaign() (drops 6-param overload, adds
--      p_max_views_per_device INT DEFAULT NULL)
--   4. Deactivates prior active promo/affiliate interstitials, sets
--      interstitial_settings.active_mode = 'self_promo', and idempotently upserts
--      'colecciones-mundos-lanzamiento-v1' (max_views_per_device = 2) with 1 hero slide
-- =============================================================================

-- =============================================================================
-- 1. Add max_views_per_device column + CHECK constraint (idempotent)
-- =============================================================================
ALTER TABLE public.self_promo_campaigns
  ADD COLUMN IF NOT EXISTS max_views_per_device INT NOT NULL DEFAULT 1;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'self_promo_campaigns_max_views_per_device_check'
      AND conrelid = 'public.self_promo_campaigns'::regclass
  ) THEN
    ALTER TABLE public.self_promo_campaigns
      ADD CONSTRAINT self_promo_campaigns_max_views_per_device_check
      CHECK (max_views_per_device >= 1 AND max_views_per_device <= 20);
  END IF;
END $$;

COMMENT ON COLUMN public.self_promo_campaigns.max_views_per_device
  IS 'Maximum number of login sessions a user sees this campaign per device before auto-suppressing (1-20).';

-- =============================================================================
-- 2. Update get_interstitial_runtime_config() to include max_views_per_device
-- =============================================================================
CREATE OR REPLACE FUNCTION public.get_interstitial_runtime_config()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mode TEXT;
  v_affiliate JSONB := NULL;
  v_campaign JSONB := NULL;
BEGIN
  SELECT s.active_mode
  INTO v_mode
  FROM public.interstitial_settings s
  WHERE s.id = 1;

  v_mode := COALESCE(v_mode, 'off');

  IF v_mode = 'affiliate' THEN
    SELECT to_jsonb(a)
    INTO v_affiliate
    FROM public.affiliate_links a
    WHERE a.placement = 'interstitial' AND a.is_active = true
    ORDER BY a.updated_at DESC
    LIMIT 1;
  ELSIF v_mode = 'self_promo' THEN
    SELECT jsonb_build_object(
      'id', c.id,
      'slug', c.slug,
      'name', c.name,
      'is_active', c.is_active,
      'countdown_seconds', c.countdown_seconds,
      'show_to_pro', c.show_to_pro,
      'campaign_version', c.campaign_version,
      'max_views_per_device', c.max_views_per_device,
      'created_at', c.created_at,
      'updated_at', c.updated_at,
      'slides', COALESCE(
        (
          SELECT jsonb_agg(
            jsonb_build_object(
              'id', sl.id,
              'campaign_id', sl.campaign_id,
              'sort_order', sl.sort_order,
              'slide_type', sl.slide_type,
              'badge_text', sl.badge_text,
              'meta_pill', sl.meta_pill,
              'title', sl.title,
              'subtitle', sl.subtitle,
              'image_url', sl.image_url,
              'secondary_images', sl.secondary_images,
              'highlights', sl.highlights,
              'cta_text', sl.cta_text,
              'cta_action', sl.cta_action,
              'cta_url', sl.cta_url,
              'template_id', sl.template_id,
              'secondary_cta_text', sl.secondary_cta_text,
              'secondary_cta_url', sl.secondary_cta_url,
              'created_at', sl.created_at,
              'updated_at', sl.updated_at
            )
            ORDER BY sl.sort_order ASC, sl.created_at ASC
          )
          FROM public.self_promo_slides sl
          WHERE sl.campaign_id = c.id
        ),
        '[]'::jsonb
      )
    )
    INTO v_campaign
    FROM public.self_promo_campaigns c
    WHERE c.is_active = true
    ORDER BY c.updated_at DESC
    LIMIT 1;
  END IF;

  RETURN jsonb_build_object(
    'active_mode', v_mode,
    'affiliate', v_affiliate,
    'campaign', v_campaign
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_interstitial_runtime_config() TO anon, authenticated, service_role;

-- =============================================================================
-- 3. Update admin_get_interstitial_overview() to include max_views_per_device
-- =============================================================================
CREATE OR REPLACE FUNCTION public.admin_get_interstitial_overview()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mode TEXT;
  v_affiliate JSONB;
  v_campaigns JSONB;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  SELECT COALESCE(
    (SELECT s.active_mode FROM public.interstitial_settings s WHERE s.id = 1),
    'off'
  ) INTO v_mode;

  SELECT to_jsonb(a)
  INTO v_affiliate
  FROM public.affiliate_links a
  WHERE a.placement = 'interstitial'
  ORDER BY a.is_active DESC, a.updated_at DESC, a.created_at DESC
  LIMIT 1;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'slug', c.slug,
        'name', c.name,
        'is_active', c.is_active,
        'countdown_seconds', c.countdown_seconds,
        'show_to_pro', c.show_to_pro,
        'campaign_version', c.campaign_version,
        'max_views_per_device', c.max_views_per_device,
        'created_at', c.created_at,
        'updated_at', c.updated_at,
        'slides', COALESCE(
          (
            SELECT jsonb_agg(
              jsonb_build_object(
                'id', sl.id,
                'campaign_id', sl.campaign_id,
                'sort_order', sl.sort_order,
                'slide_type', sl.slide_type,
                'badge_text', sl.badge_text,
                'meta_pill', sl.meta_pill,
                'title', sl.title,
                'subtitle', sl.subtitle,
                'image_url', sl.image_url,
                'secondary_images', sl.secondary_images,
                'highlights', sl.highlights,
                'cta_text', sl.cta_text,
                'cta_action', sl.cta_action,
                'cta_url', sl.cta_url,
                'template_id', sl.template_id,
                'secondary_cta_text', sl.secondary_cta_text,
                'secondary_cta_url', sl.secondary_cta_url,
                'created_at', sl.created_at,
                'updated_at', sl.updated_at
              )
              ORDER BY sl.sort_order ASC, sl.created_at ASC
            )
            FROM public.self_promo_slides sl
            WHERE sl.campaign_id = c.id
          ),
          '[]'::jsonb
        ),
        'stats', COALESCE(
          (
            SELECT jsonb_build_object(
              'impressions', COUNT(*) FILTER (WHERE e.event_type = 'impression'),
              'slide_views', COUNT(*) FILTER (WHERE e.event_type = 'slide_view'),
              'cta_clicks', COUNT(*) FILTER (WHERE e.event_type = 'cta_click'),
              'copy_clicks', COUNT(*) FILTER (WHERE e.event_type = 'copy_template'),
              'dismissals', COUNT(*) FILTER (WHERE e.event_type = 'dismiss')
            )
            FROM public.self_promo_events e
            WHERE e.campaign_id = c.id
          ),
          jsonb_build_object(
            'impressions', 0,
            'slide_views', 0,
            'cta_clicks', 0,
            'copy_clicks', 0,
            'dismissals', 0
          )
        )
      )
      ORDER BY c.is_active DESC, c.updated_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_campaigns
  FROM public.self_promo_campaigns c;

  RETURN jsonb_build_object(
    'active_mode', v_mode,
    'affiliate_interstitial', v_affiliate,
    'campaigns', v_campaigns
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_get_interstitial_overview() TO authenticated, service_role;

-- =============================================================================
-- 4. Update admin_upsert_self_promo_campaign() with p_max_views_per_device
-- =============================================================================
DROP FUNCTION IF EXISTS public.admin_upsert_self_promo_campaign(UUID, TEXT, TEXT, INT, BOOLEAN, BOOLEAN);
DROP FUNCTION IF EXISTS public.admin_upsert_self_promo_campaign(UUID, TEXT, TEXT, INT, BOOLEAN, BOOLEAN, INT);

CREATE OR REPLACE FUNCTION public.admin_upsert_self_promo_campaign(
  p_id UUID DEFAULT NULL,
  p_slug TEXT DEFAULT NULL,
  p_name TEXT DEFAULT NULL,
  p_countdown_seconds INT DEFAULT 0,
  p_show_to_pro BOOLEAN DEFAULT true,
  p_is_active BOOLEAN DEFAULT false,
  p_max_views_per_device INT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result_id UUID;
  v_name TEXT;
  v_slug TEXT;
  v_base_slug TEXT;
  v_suffix INT := 1;
  v_countdown INT;
  v_show_to_pro BOOLEAN;
  v_is_active BOOLEAN;
  v_was_active BOOLEAN := false;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  v_name := NULLIF(TRIM(p_name), '');
  v_countdown := COALESCE(p_countdown_seconds, 0);
  IF v_countdown < 0 OR v_countdown > 15 THEN
    RAISE EXCEPTION 'countdown_seconds debe estar entre 0 y 15';
  END IF;

  IF p_max_views_per_device IS NOT NULL AND (p_max_views_per_device < 1 OR p_max_views_per_device > 20) THEN
    RAISE EXCEPTION 'max_views_per_device debe estar entre 1 y 20';
  END IF;

  v_show_to_pro := COALESCE(p_show_to_pro, true);
  v_is_active := COALESCE(p_is_active, false);

  v_slug := NULLIF(TRIM(p_slug), '');
  IF v_slug IS NOT NULL THEN
    v_slug := trim(both '-' from regexp_replace(
      lower(
        translate(
          v_slug,
          'áéíóúüñàèìòùâêîôûãõçÁÉÍÓÚÜÑÀÈÌÒÙÂÊÎÔÛÃÕÇ',
          'aeiouunaeiouaeiouaocaeiouunaeiouaeiouaoc'
        )
      ),
      '[^a-z0-9]+',
      '-',
      'g'
    ));
    v_slug := NULLIF(v_slug, '');
  END IF;

  IF p_id IS NOT NULL THEN
    SELECT c.is_active
    INTO v_was_active
    FROM public.self_promo_campaigns c
    WHERE c.id = p_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Campaña de autopromoción no encontrada';
    END IF;

    IF v_is_active = true THEN
      UPDATE public.self_promo_campaigns
      SET is_active = false, updated_at = now()
      WHERE is_active = true AND id <> p_id;

      UPDATE public.affiliate_links
      SET is_active = false, updated_at = now()
      WHERE placement = 'interstitial' AND is_active = true;
    END IF;

    UPDATE public.self_promo_campaigns
    SET
      slug = COALESCE(v_slug, slug),
      name = COALESCE(v_name, name),
      countdown_seconds = COALESCE(p_countdown_seconds, countdown_seconds),
      show_to_pro = COALESCE(p_show_to_pro, show_to_pro),
      is_active = COALESCE(p_is_active, is_active),
      max_views_per_device = COALESCE(p_max_views_per_device, max_views_per_device),
      updated_at = now()
    WHERE id = p_id
    RETURNING id INTO v_result_id;

    IF v_is_active = true THEN
      UPDATE public.interstitial_settings
      SET active_mode = 'self_promo', updated_at = now(), updated_by = auth.uid()
      WHERE id = 1;
    ELSIF v_was_active = true AND p_is_active = false THEN
      UPDATE public.interstitial_settings
      SET active_mode = 'off', updated_at = now(), updated_by = auth.uid()
      WHERE id = 1 AND active_mode = 'self_promo';
    END IF;
  ELSE
    IF v_name IS NULL THEN
      RAISE EXCEPTION 'El nombre de la campaña es obligatorio';
    END IF;

    IF v_slug IS NULL THEN
      v_base_slug := trim(both '-' from regexp_replace(
        lower(
          translate(
            v_name,
            'áéíóúüñàèìòùâêîôûãõçÁÉÍÓÚÜÑÀÈÌÒÙÂÊÎÔÛÃÕÇ',
            'aeiouunaeiouaeiouaocaeiouunaeiouaeiouaoc'
          )
        ),
        '[^a-z0-9]+',
        '-',
        'g'
      ));
      IF v_base_slug = '' THEN
        v_base_slug := 'promo';
      END IF;
      v_slug := v_base_slug;
      WHILE EXISTS (SELECT 1 FROM public.self_promo_campaigns WHERE slug = v_slug) LOOP
        v_suffix := v_suffix + 1;
        v_slug := v_base_slug || '-' || v_suffix::TEXT;
      END LOOP;
    ELSE
      v_base_slug := v_slug;
      WHILE EXISTS (SELECT 1 FROM public.self_promo_campaigns WHERE slug = v_slug) LOOP
        v_suffix := v_suffix + 1;
        v_slug := v_base_slug || '-' || v_suffix::TEXT;
      END LOOP;
    END IF;

    IF v_is_active = true THEN
      UPDATE public.self_promo_campaigns
      SET is_active = false, updated_at = now()
      WHERE is_active = true;

      UPDATE public.affiliate_links
      SET is_active = false, updated_at = now()
      WHERE placement = 'interstitial' AND is_active = true;
    END IF;

    INSERT INTO public.self_promo_campaigns (
      slug,
      name,
      countdown_seconds,
      show_to_pro,
      is_active,
      max_views_per_device
    )
    VALUES (
      v_slug,
      v_name,
      v_countdown,
      v_show_to_pro,
      v_is_active,
      COALESCE(p_max_views_per_device, 1)
    )
    RETURNING id INTO v_result_id;

    IF v_is_active = true THEN
      UPDATE public.interstitial_settings
      SET active_mode = 'self_promo', updated_at = now(), updated_by = auth.uid()
      WHERE id = 1;
    END IF;
  END IF;

  RETURN v_result_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_upsert_self_promo_campaign(UUID, TEXT, TEXT, INT, BOOLEAN, BOOLEAN, INT) TO authenticated, service_role;

-- =============================================================================
-- 5. Seed & Activate 'colecciones-mundos-lanzamiento-v1' Campaign (Idempotent)
-- =============================================================================
DO $$
DECLARE
  v_campaign_id UUID;
BEGIN
  -- Enforce mutual exclusivity: deactivate any active interstitial affiliate link
  UPDATE public.affiliate_links
  SET is_active = false, updated_at = now()
  WHERE placement = 'interstitial' AND is_active = true;

  -- Deactivate all other self-promo campaigns before activating the launch campaign
  UPDATE public.self_promo_campaigns
  SET is_active = false, updated_at = now()
  WHERE slug <> 'colecciones-mundos-lanzamiento-v1'
    AND is_active = true;

  -- Idempotently upsert the Worlds launch campaign without colliding with uq_self_promo_single_active
  SELECT c.id
  INTO v_campaign_id
  FROM public.self_promo_campaigns c
  WHERE c.slug = 'colecciones-mundos-lanzamiento-v1';

  IF v_campaign_id IS NOT NULL THEN
    UPDATE public.self_promo_campaigns
    SET
      name = 'Lanzamiento Nueva Sección de Colecciones y Mundos',
      is_active = true,
      countdown_seconds = 0,
      show_to_pro = true,
      max_views_per_device = 2,
      updated_at = now()
    WHERE id = v_campaign_id;
  ELSE
    INSERT INTO public.self_promo_campaigns (
      slug,
      name,
      is_active,
      countdown_seconds,
      show_to_pro,
      campaign_version,
      max_views_per_device
    )
    VALUES (
      'colecciones-mundos-lanzamiento-v1',
      'Lanzamiento Nueva Sección de Colecciones y Mundos',
      true,
      0,
      true,
      1,
      2
    )
    RETURNING id INTO v_campaign_id;
  END IF;

  -- Ensure global interstitial mode is set to 'self_promo'
  INSERT INTO public.interstitial_settings (id, active_mode, updated_at)
  VALUES (1, 'self_promo', now())
  ON CONFLICT (id) DO UPDATE
  SET
    active_mode = 'self_promo',
    updated_at = now();

  -- Seed the 1 high-impact hero slide if not yet present for this campaign
  IF NOT EXISTS (
    SELECT 1
    FROM public.self_promo_slides s
    WHERE s.campaign_id = v_campaign_id
  ) THEN
    INSERT INTO public.self_promo_slides (
      campaign_id,
      sort_order,
      slide_type,
      badge_text,
      meta_pill,
      title,
      subtitle,
      image_url,
      secondary_images,
      highlights,
      cta_text,
      cta_action,
      cta_url,
      template_id,
      secondary_cta_text,
      secondary_cta_url
    )
    VALUES (
      v_campaign_id,
      1,
      'hero',
      'NUEVA SECCIÓN DE COLECCIONES',
      '5 MUNDOS',
      'Todo el fútbol… ¡y mucho más!',
      'Échale un vistazo a la nueva sección de Colecciones: ahora por mundos, con Pokémon, One Piece, Minecraft, Kiosco y más. Descubre anuncios disponibles en Marketplace y repetidos listos para intercambio automático en Match. Elige tu mundo para entrar directo.',
      '/assets/promo-collections-worlds.webp',
      '[]'::jsonb,
      '[{"icon":"sparkles","title":"Pokémon, One Piece, Minecraft y más"},{"icon":"check","title":"Anuncios en Marketplace y repes en Match"},{"icon":"shield","title":"Elige tu mundo y entra directo"}]'::jsonb,
      'Elegir mi mundo',
      'link',
      '/elegir-mundo',
      NULL,
      NULL,
      NULL
    );
  END IF;
END $$;
