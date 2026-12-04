-- Migration: Create Self-Promotion Interstitial Carousel system & mutually exclusive mode settings
-- Supports full-screen interstitial mode switching ('off' | 'affiliate' | 'self_promo'),
-- multi-slide self-promotion campaigns, event tracking, promo-images storage bucket,
-- admin management RPCs, and idempotent seeding of the initial live campaign.

-- =============================================================================
-- 1. Storage bucket: promo-images (5MB, JPEG/PNG/WebP, public read, admin write)
-- =============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'promo-images',
  'promo-images',
  true,
  5242880, -- 5MB
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read access for promo images" ON storage.objects;
CREATE POLICY "Public read access for promo images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'promo-images');

DROP POLICY IF EXISTS "Admins can upload promo images" ON storage.objects;
CREATE POLICY "Admins can upload promo images"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'promo-images'
    AND EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
  );

DROP POLICY IF EXISTS "Admins can update promo images" ON storage.objects;
CREATE POLICY "Admins can update promo images"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'promo-images'
    AND EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
  )
  WITH CHECK (
    bucket_id = 'promo-images'
    AND EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
  );

DROP POLICY IF EXISTS "Admins can delete promo images" ON storage.objects;
CREATE POLICY "Admins can delete promo images"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'promo-images'
    AND EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
  );

-- =============================================================================
-- 2. Table: public.interstitial_settings (singleton)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.interstitial_settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  active_mode TEXT NOT NULL DEFAULT 'off' CHECK (active_mode IN ('off', 'affiliate', 'self_promo')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

COMMENT ON TABLE public.interstitial_settings IS 'Singleton configuration enforcing mutually exclusive interstitial mode (off, affiliate, or self_promo)';

INSERT INTO public.interstitial_settings (id, active_mode)
VALUES (1, 'off')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.interstitial_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read interstitial settings" ON public.interstitial_settings;
CREATE POLICY "Anyone can read interstitial settings"
  ON public.interstitial_settings FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins can update interstitial settings" ON public.interstitial_settings;
CREATE POLICY "Admins can update interstitial settings"
  ON public.interstitial_settings FOR UPDATE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
  );

-- =============================================================================
-- 3. Table: public.self_promo_campaigns
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.self_promo_campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT false,
  countdown_seconds INT NOT NULL DEFAULT 0 CHECK (countdown_seconds >= 0 AND countdown_seconds <= 15),
  show_to_pro BOOLEAN NOT NULL DEFAULT true,
  campaign_version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.self_promo_campaigns IS 'Self-promotion interstitial carousel campaigns shown to users on login';

CREATE UNIQUE INDEX IF NOT EXISTS uq_self_promo_single_active
  ON public.self_promo_campaigns (is_active)
  WHERE is_active = true;

ALTER TABLE public.self_promo_campaigns ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read active self promo campaigns" ON public.self_promo_campaigns;
CREATE POLICY "Authenticated users can read active self promo campaigns"
  ON public.self_promo_campaigns FOR SELECT
  TO authenticated
  USING (
    is_active = true
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
  );

DROP POLICY IF EXISTS "Admins can manage self promo campaigns" ON public.self_promo_campaigns;
CREATE POLICY "Admins can manage self promo campaigns"
  ON public.self_promo_campaigns FOR ALL
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
  );

-- =============================================================================
-- 4. Table: public.self_promo_slides
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.self_promo_slides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES public.self_promo_campaigns(id) ON DELETE CASCADE,
  sort_order INT NOT NULL DEFAULT 0,
  slide_type TEXT NOT NULL DEFAULT 'template_spotlight'
    CHECK (slide_type IN ('hero', 'features', 'template_spotlight', 'custom')),
  badge_text TEXT,
  meta_pill TEXT,
  title TEXT NOT NULL,
  subtitle TEXT,
  image_url TEXT,
  secondary_images JSONB NOT NULL DEFAULT '[]'::jsonb,
  highlights JSONB NOT NULL DEFAULT '[]'::jsonb,
  cta_text TEXT,
  cta_action TEXT NOT NULL DEFAULT 'next_slide'
    CHECK (cta_action IN ('next_slide', 'link', 'copy_template', 'dismiss')),
  cta_url TEXT,
  template_id BIGINT REFERENCES public.collection_templates(id) ON DELETE SET NULL,
  secondary_cta_text TEXT,
  secondary_cta_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.self_promo_slides IS 'Ordered slides belonging to a self-promotion interstitial campaign';

CREATE INDEX IF NOT EXISTS idx_self_promo_slides_campaign_order
  ON public.self_promo_slides (campaign_id, sort_order);

ALTER TABLE public.self_promo_slides ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read active self promo slides" ON public.self_promo_slides;
CREATE POLICY "Authenticated users can read active self promo slides"
  ON public.self_promo_slides FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.self_promo_campaigns c
      WHERE c.id = campaign_id AND c.is_active = true
    )
    OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
  );

DROP POLICY IF EXISTS "Admins can manage self promo slides" ON public.self_promo_slides;
CREATE POLICY "Admins can manage self promo slides"
  ON public.self_promo_slides FOR ALL
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
  );

-- =============================================================================
-- 5. Table: public.self_promo_events
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.self_promo_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  campaign_id UUID NOT NULL REFERENCES public.self_promo_campaigns(id) ON DELETE CASCADE,
  slide_id UUID REFERENCES public.self_promo_slides(id) ON DELETE SET NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('impression', 'slide_view', 'cta_click', 'copy_template', 'dismiss')),
  platform TEXT NOT NULL CHECK (platform IN ('web_desktop', 'web_mobile', 'android')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.self_promo_events IS 'Analytics events for self-promotion interstitial campaigns and slides';

CREATE INDEX IF NOT EXISTS idx_self_promo_events_campaign_type
  ON public.self_promo_events (campaign_id, event_type);

CREATE INDEX IF NOT EXISTS idx_self_promo_events_created_at
  ON public.self_promo_events (created_at);

ALTER TABLE public.self_promo_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can insert own self promo events" ON public.self_promo_events;
CREATE POLICY "Users can insert own self promo events"
  ON public.self_promo_events FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins can read all self promo events" ON public.self_promo_events;
CREATE POLICY "Admins can read all self promo events"
  ON public.self_promo_events FOR SELECT
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true)
  );

-- =============================================================================
-- 6. Mutually Exclusive Affiliate RPC Updates
-- =============================================================================
CREATE OR REPLACE FUNCTION public.get_active_interstitial_affiliate()
RETURNS SETOF public.affiliate_links
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT a.*
  FROM public.affiliate_links a
  WHERE a.placement = 'interstitial'
    AND a.is_active = true
    AND (SELECT s.active_mode FROM public.interstitial_settings s WHERE s.id = 1) = 'affiliate'
  ORDER BY a.updated_at DESC
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.admin_upsert_affiliate_link(
  p_id UUID DEFAULT NULL,
  p_placement TEXT DEFAULT NULL,
  p_image_url TEXT DEFAULT NULL,
  p_title TEXT DEFAULT NULL,
  p_subtitle TEXT DEFAULT NULL,
  p_rating NUMERIC DEFAULT NULL,
  p_destination_url TEXT DEFAULT NULL,
  p_is_active BOOLEAN DEFAULT true,
  p_image_config JSONB DEFAULT '{"mobile":{"scale":1,"x":0,"y":0},"desktop":{"scale":1,"x":0,"y":0}}',
  p_cta_text TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result_id UUID;
  v_existing_placement TEXT;
  v_existing_is_active BOOLEAN;
  v_effective_placement TEXT;
  v_effective_is_active BOOLEAN;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF p_id IS NOT NULL THEN
    SELECT placement, is_active
    INTO v_existing_placement, v_existing_is_active
    FROM public.affiliate_links
    WHERE id = p_id;

    IF v_existing_placement IS NULL THEN
      RAISE EXCEPTION 'Affiliate link not found';
    END IF;

    v_effective_placement := v_existing_placement;
    v_effective_is_active := COALESCE(p_is_active, v_existing_is_active);
  ELSE
    v_effective_placement := p_placement;
    v_effective_is_active := COALESCE(p_is_active, true);
  END IF;

  -- Prevent violating uq_affiliate_active_placement when activating a fixed-placement row
  IF v_effective_placement IS NOT NULL
     AND v_effective_placement <> 'email'
     AND v_effective_is_active = true THEN
    UPDATE public.affiliate_links
    SET is_active = false, updated_at = now()
    WHERE placement = v_effective_placement
      AND is_active = true
      AND (p_id IS NULL OR id <> p_id);
  END IF;

  IF p_id IS NOT NULL THEN
    UPDATE public.affiliate_links
    SET
      image_url = COALESCE(p_image_url, image_url),
      title = COALESCE(p_title, title),
      subtitle = COALESCE(p_subtitle, subtitle),
      rating = COALESCE(p_rating, rating),
      destination_url = COALESCE(p_destination_url, destination_url),
      is_active = COALESCE(p_is_active, is_active),
      image_config = COALESCE(p_image_config, image_config),
      cta_text = NULLIF(TRIM(p_cta_text), ''),
      updated_at = now()
    WHERE id = p_id
    RETURNING id INTO v_result_id;
  ELSE
    INSERT INTO public.affiliate_links (
      placement,
      image_url,
      title,
      subtitle,
      rating,
      destination_url,
      is_active,
      image_config,
      cta_text
    )
    VALUES (
      p_placement,
      p_image_url,
      p_title,
      p_subtitle,
      p_rating,
      p_destination_url,
      v_effective_is_active,
      COALESCE(p_image_config, '{"mobile":{"scale":1,"x":0,"y":0},"desktop":{"scale":1,"x":0,"y":0}}'::jsonb),
      NULLIF(TRIM(p_cta_text), '')
    )
    RETURNING id INTO v_result_id;
  END IF;

  -- Enforce mutual exclusivity with self-promo interstitials
  IF v_effective_placement = 'interstitial' THEN
    IF v_effective_is_active = true THEN
      UPDATE public.self_promo_campaigns
      SET is_active = false, updated_at = now()
      WHERE is_active = true;

      UPDATE public.interstitial_settings
      SET active_mode = 'affiliate', updated_at = now(), updated_by = auth.uid()
      WHERE id = 1;
    ELSIF p_is_active = false THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.affiliate_links
        WHERE placement = 'interstitial' AND is_active = true
      ) THEN
        UPDATE public.interstitial_settings
        SET active_mode = 'off', updated_at = now(), updated_by = auth.uid()
        WHERE id = 1 AND active_mode = 'affiliate';
      END IF;
    END IF;
  END IF;

  RETURN v_result_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_affiliate_link(p_id UUID)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_placement TEXT;
  v_was_active BOOLEAN;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  DELETE FROM public.affiliate_links
  WHERE id = p_id
  RETURNING placement, is_active INTO v_placement, v_was_active;

  IF v_placement = 'interstitial' AND v_was_active = true THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.affiliate_links
      WHERE placement = 'interstitial' AND is_active = true
    ) THEN
      UPDATE public.interstitial_settings
      SET active_mode = 'off', updated_at = now(), updated_by = auth.uid()
      WHERE id = 1 AND active_mode = 'affiliate';
    END IF;
  END IF;
END;
$$;

-- =============================================================================
-- 7. Client Runtime RPCs
-- =============================================================================
CREATE OR REPLACE FUNCTION public.get_interstitial_runtime_config()
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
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

CREATE OR REPLACE FUNCTION public.record_self_promo_event(
  p_campaign_id UUID,
  p_slide_id UUID DEFAULT NULL,
  p_event_type TEXT DEFAULT 'impression',
  p_platform TEXT DEFAULT 'web_desktop'
)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_platform TEXT;
  v_slide_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN;
  END IF;

  IF p_campaign_id IS NULL THEN
    RETURN;
  END IF;

  IF p_event_type NOT IN ('impression', 'slide_view', 'cta_click', 'copy_template', 'dismiss') THEN
    RETURN;
  END IF;

  v_platform := CASE
    WHEN p_platform IN ('web_desktop', 'web_mobile', 'android') THEN p_platform
    ELSE 'web_desktop'
  END;

  IF NOT EXISTS (SELECT 1 FROM public.self_promo_campaigns WHERE id = p_campaign_id) THEN
    RETURN;
  END IF;

  v_slide_id := p_slide_id;
  IF v_slide_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.self_promo_slides
    WHERE id = v_slide_id AND campaign_id = p_campaign_id
  ) THEN
    v_slide_id := NULL;
  END IF;

  INSERT INTO public.self_promo_events (campaign_id, slide_id, user_id, event_type, platform)
  VALUES (p_campaign_id, v_slide_id, auth.uid(), p_event_type, v_platform);
END;
$$;

-- =============================================================================
-- 8. Admin RPCs for Self-Promotion Campaigns & Interstitial Mode
-- =============================================================================
CREATE OR REPLACE FUNCTION public.admin_get_interstitial_overview()
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER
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

CREATE OR REPLACE FUNCTION public.admin_set_interstitial_mode(
  p_mode TEXT,
  p_campaign_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_affiliate_id UUID;
  v_target_campaign_id UUID;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF p_mode NOT IN ('off', 'affiliate', 'self_promo') THEN
    RAISE EXCEPTION 'Modo de intersticial inválido: %', COALESCE(p_mode, 'NULL');
  END IF;

  IF p_mode = 'off' THEN
    UPDATE public.affiliate_links
    SET is_active = false, updated_at = now()
    WHERE placement = 'interstitial' AND is_active = true;

    UPDATE public.self_promo_campaigns
    SET is_active = false, updated_at = now()
    WHERE is_active = true;

    UPDATE public.interstitial_settings
    SET active_mode = 'off', updated_at = now(), updated_by = auth.uid()
    WHERE id = 1;

  ELSIF p_mode = 'affiliate' THEN
    SELECT a.id
    INTO v_affiliate_id
    FROM public.affiliate_links a
    WHERE a.placement = 'interstitial'
    ORDER BY a.is_active DESC, a.updated_at DESC, a.created_at DESC
    LIMIT 1;

    IF v_affiliate_id IS NULL THEN
      RAISE EXCEPTION 'Configura primero un enlace de afiliado intersticial en la pestaña Affiliates';
    END IF;

    UPDATE public.self_promo_campaigns
    SET is_active = false, updated_at = now()
    WHERE is_active = true;

    UPDATE public.affiliate_links
    SET is_active = false, updated_at = now()
    WHERE placement = 'interstitial' AND is_active = true AND id <> v_affiliate_id;

    UPDATE public.affiliate_links
    SET is_active = true, updated_at = now()
    WHERE id = v_affiliate_id;

    UPDATE public.interstitial_settings
    SET active_mode = 'affiliate', updated_at = now(), updated_by = auth.uid()
    WHERE id = 1;

  ELSIF p_mode = 'self_promo' THEN
    IF p_campaign_id IS NOT NULL THEN
      SELECT c.id
      INTO v_target_campaign_id
      FROM public.self_promo_campaigns c
      WHERE c.id = p_campaign_id;

      IF v_target_campaign_id IS NULL THEN
        RAISE EXCEPTION 'Campaña de autopromoción no encontrada';
      END IF;
    ELSE
      SELECT c.id
      INTO v_target_campaign_id
      FROM public.self_promo_campaigns c
      ORDER BY c.is_active DESC, c.updated_at DESC, c.created_at DESC
      LIMIT 1;

      IF v_target_campaign_id IS NULL THEN
        RAISE EXCEPTION 'Crea primero una campaña de autopromoción';
      END IF;
    END IF;

    UPDATE public.affiliate_links
    SET is_active = false, updated_at = now()
    WHERE placement = 'interstitial' AND is_active = true;

    UPDATE public.self_promo_campaigns
    SET is_active = false, updated_at = now()
    WHERE is_active = true AND id <> v_target_campaign_id;

    UPDATE public.self_promo_campaigns
    SET is_active = true, updated_at = now()
    WHERE id = v_target_campaign_id;

    UPDATE public.interstitial_settings
    SET active_mode = 'self_promo', updated_at = now(), updated_by = auth.uid()
    WHERE id = 1;
  END IF;

  RETURN public.admin_get_interstitial_overview();
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_upsert_self_promo_campaign(
  p_id UUID DEFAULT NULL,
  p_slug TEXT DEFAULT NULL,
  p_name TEXT DEFAULT NULL,
  p_countdown_seconds INT DEFAULT 0,
  p_show_to_pro BOOLEAN DEFAULT true,
  p_is_active BOOLEAN DEFAULT false
)
RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER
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
      is_active
    )
    VALUES (
      v_slug,
      v_name,
      v_countdown,
      v_show_to_pro,
      v_is_active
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

CREATE OR REPLACE FUNCTION public.admin_reset_self_promo_seen(p_campaign_id UUID)
RETURNS INT
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_version INT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  UPDATE public.self_promo_campaigns
  SET
    campaign_version = campaign_version + 1,
    updated_at = now()
  WHERE id = p_campaign_id
  RETURNING campaign_version INTO v_new_version;

  IF v_new_version IS NULL THEN
    RAISE EXCEPTION 'Campaña de autopromoción no encontrada';
  END IF;

  RETURN v_new_version;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_self_promo_campaign(p_campaign_id UUID)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  DELETE FROM public.self_promo_campaigns
  WHERE id = p_campaign_id;

  IF NOT EXISTS (SELECT 1 FROM public.self_promo_campaigns WHERE is_active = true) THEN
    UPDATE public.interstitial_settings
    SET active_mode = 'off', updated_at = now(), updated_by = auth.uid()
    WHERE id = 1 AND active_mode = 'self_promo';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_save_self_promo_slides(
  p_campaign_id UUID,
  p_slides JSONB
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_slides JSONB;
  v_len INT;
  v_idx INT;
  v_slide JSONB;
  v_raw_id TEXT;
  v_candidate_id UUID;
  v_slide_id UUID;
  v_kept_ids UUID[] := '{}'::uuid[];
  v_slide_type TEXT;
  v_cta_action TEXT;
  v_title TEXT;
  v_raw_template_id TEXT;
  v_template_id BIGINT;
  v_secondary_images JSONB;
  v_highlights JSONB;
  v_result JSONB;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.self_promo_campaigns WHERE id = p_campaign_id) THEN
    RAISE EXCEPTION 'Campaña de autopromoción no encontrada';
  END IF;

  v_slides := COALESCE(p_slides, '[]'::jsonb);
  IF jsonb_typeof(v_slides) <> 'array' THEN
    RAISE EXCEPTION 'p_slides debe ser un array JSON';
  END IF;

  v_len := jsonb_array_length(v_slides);

  FOR v_idx IN 0 .. (v_len - 1) LOOP
    v_slide := v_slides -> v_idx;

    v_title := NULLIF(TRIM(v_slide ->> 'title'), '');
    IF v_title IS NULL THEN
      RAISE EXCEPTION 'El título es obligatorio en el slide %', (v_idx + 1);
    END IF;

    v_slide_type := COALESCE(NULLIF(TRIM(v_slide ->> 'slide_type'), ''), 'template_spotlight');
    IF v_slide_type NOT IN ('hero', 'features', 'template_spotlight', 'custom') THEN
      RAISE EXCEPTION 'Tipo de slide inválido en el slide %: %', (v_idx + 1), v_slide_type;
    END IF;

    v_cta_action := COALESCE(NULLIF(TRIM(v_slide ->> 'cta_action'), ''), 'next_slide');
    IF v_cta_action NOT IN ('next_slide', 'link', 'copy_template', 'dismiss') THEN
      RAISE EXCEPTION 'Acción CTA inválida en el slide %: %', (v_idx + 1), v_cta_action;
    END IF;

    v_secondary_images := CASE
      WHEN jsonb_typeof(v_slide -> 'secondary_images') = 'array' THEN v_slide -> 'secondary_images'
      ELSE '[]'::jsonb
    END;

    v_highlights := CASE
      WHEN jsonb_typeof(v_slide -> 'highlights') = 'array' THEN v_slide -> 'highlights'
      ELSE '[]'::jsonb
    END;

    v_template_id := NULL;
    v_raw_template_id := NULLIF(TRIM(v_slide ->> 'template_id'), '');
    IF v_raw_template_id IS NOT NULL AND v_raw_template_id ~ '^[0-9]+$' THEN
      SELECT ct.id
      INTO v_template_id
      FROM public.collection_templates ct
      WHERE ct.id = v_raw_template_id::BIGINT;
    END IF;

    v_candidate_id := NULL;
    v_raw_id := NULLIF(TRIM(v_slide ->> 'id'), '');
    IF v_raw_id IS NOT NULL
       AND v_raw_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      v_candidate_id := v_raw_id::UUID;
    END IF;

    IF v_candidate_id IS NOT NULL
       AND NOT (v_candidate_id = ANY(v_kept_ids))
       AND EXISTS (
         SELECT 1 FROM public.self_promo_slides s
         WHERE s.id = v_candidate_id AND s.campaign_id = p_campaign_id
       ) THEN
      UPDATE public.self_promo_slides
      SET
        sort_order = v_idx,
        slide_type = v_slide_type,
        badge_text = NULLIF(TRIM(v_slide ->> 'badge_text'), ''),
        meta_pill = NULLIF(TRIM(v_slide ->> 'meta_pill'), ''),
        title = v_title,
        subtitle = NULLIF(TRIM(v_slide ->> 'subtitle'), ''),
        image_url = NULLIF(TRIM(v_slide ->> 'image_url'), ''),
        secondary_images = v_secondary_images,
        highlights = v_highlights,
        cta_text = NULLIF(TRIM(v_slide ->> 'cta_text'), ''),
        cta_action = v_cta_action,
        cta_url = NULLIF(TRIM(v_slide ->> 'cta_url'), ''),
        template_id = v_template_id,
        secondary_cta_text = NULLIF(TRIM(v_slide ->> 'secondary_cta_text'), ''),
        secondary_cta_url = NULLIF(TRIM(v_slide ->> 'secondary_cta_url'), ''),
        updated_at = now()
      WHERE id = v_candidate_id AND campaign_id = p_campaign_id
      RETURNING id INTO v_slide_id;
    ELSE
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
        p_campaign_id,
        v_idx,
        v_slide_type,
        NULLIF(TRIM(v_slide ->> 'badge_text'), ''),
        NULLIF(TRIM(v_slide ->> 'meta_pill'), ''),
        v_title,
        NULLIF(TRIM(v_slide ->> 'subtitle'), ''),
        NULLIF(TRIM(v_slide ->> 'image_url'), ''),
        v_secondary_images,
        v_highlights,
        NULLIF(TRIM(v_slide ->> 'cta_text'), ''),
        v_cta_action,
        NULLIF(TRIM(v_slide ->> 'cta_url'), ''),
        v_template_id,
        NULLIF(TRIM(v_slide ->> 'secondary_cta_text'), ''),
        NULLIF(TRIM(v_slide ->> 'secondary_cta_url'), '')
      )
      RETURNING id INTO v_slide_id;
    END IF;

    v_kept_ids := array_append(v_kept_ids, v_slide_id);
  END LOOP;

  DELETE FROM public.self_promo_slides
  WHERE campaign_id = p_campaign_id
    AND NOT (id = ANY(v_kept_ids));

  UPDATE public.self_promo_campaigns
  SET updated_at = now()
  WHERE id = p_campaign_id;

  SELECT COALESCE(
    jsonb_agg(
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
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM public.self_promo_slides sl
  WHERE sl.campaign_id = p_campaign_id;

  RETURN v_result;
END;
$$;

-- =============================================================================
-- 9. Function Execute Grants
-- =============================================================================
GRANT EXECUTE ON FUNCTION public.get_interstitial_runtime_config() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_active_interstitial_affiliate() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_self_promo_event(UUID, UUID, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_interstitial_overview() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_interstitial_mode(TEXT, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_upsert_self_promo_campaign(UUID, TEXT, TEXT, INT, BOOLEAN, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reset_self_promo_seen(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_self_promo_campaign(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_save_self_promo_slides(UUID, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_upsert_affiliate_link(UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, BOOLEAN, JSONB, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_affiliate_link(UUID) TO authenticated;

-- =============================================================================
-- 10. Seed First Campaign Live (Idempotent)
-- =============================================================================
DO $$
DECLARE
  v_campaign_id UUID;
  v_base_url CONSTANT TEXT := 'https://cuzuzitadwmrlocqhhtu.supabase.co/storage/v1/object/public/template-images/';
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.self_promo_campaigns
    WHERE slug = 'pokemon-tcg-plantillas-oficiales-v1'
  ) THEN
    -- Deactivate any currently active interstitial affiliate or self-promo campaign
    UPDATE public.affiliate_links
    SET is_active = false, updated_at = now()
    WHERE placement = 'interstitial' AND is_active = true;

    UPDATE public.self_promo_campaigns
    SET is_active = false, updated_at = now()
    WHERE is_active = true;

    -- Create the launch campaign as active
    INSERT INTO public.self_promo_campaigns (
      slug,
      name,
      is_active,
      countdown_seconds,
      show_to_pro,
      campaign_version
    )
    VALUES (
      'pokemon-tcg-plantillas-oficiales-v1',
      'Lanzamiento Pokémon TCG + Plantillas Oficiales',
      true,
      0,
      true,
      1
    )
    RETURNING id INTO v_campaign_id;

    -- Switch global interstitial mode to self_promo
    UPDATE public.interstitial_settings
    SET active_mode = 'self_promo', updated_at = now()
    WHERE id = 1;

    -- Insert all 10 slides in order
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
    VALUES
      -- Slide 0: Hero
      (
        v_campaign_id,
        0,
        'hero',
        'NOVEDADES · CAMBIOCROMOS',
        '8 SETS · 1.467 CARTAS',
        '¡Llega Pokémon TCG y nuevas Plantillas Oficiales!',
        'Hemos añadido 8 colecciones oficiales de JCC Pokémon en español (con Rareza verificada) y grandes mejoras en nuestras plantillas tras vuestro feedback.',
        v_base_url || 'pokemon_celebracion_30_aniversario.webp',
        jsonb_build_array(
          v_base_url || 'pokemon_escarlata_purpura_151.webp',
          v_base_url || 'pokemon_evoluciones_prismaticas.webp'
        ),
        '[{"icon":"sparkles","title":"8 sets Pokémon TCG"},{"icon":"shield","title":"Sello Oficial para Matches"},{"icon":"refresh","title":"Progreso 100% seguro"}]'::jsonb,
        'DESCUBRIR LAS NOVEDADES',
        'next_slide',
        NULL,
        NULL,
        NULL,
        NULL
      ),
      -- Slide 1: Feedback Action Plan Features
      (
        v_campaign_id,
        1,
        'features',
        'OFICIAL · PLAN DE FEEDBACK',
        'PLANTILLAS 2.0',
        'Plantillas Oficiales para mejores Matches',
        'Escuchamos vuestro feedback para que coleccionar y cambiar cromos sea más fiable que nunca:',
        NULL,
        '[]'::jsonb,
        '[{"icon":"shield","title":"Sello Oficial verificado","description":"Mundial 2026 (992 cromos incl. Coca-Cola e Historia), Megacracks 26-27 (+265) y Liga Este 26-27 (+149) actualizadas al día."},{"icon":"lock","title":"Álbumes personales privados","description":"Tus listas propias ahora son privadas por defecto para tus checklists personales, sin romper los Matches."},{"icon":"refresh","title":"Actualizaciones sin perder cromos","description":"Las nuevas tandas y fichajes se añaden automáticamente a tu álbum conservando el 100% de tus cromos y repes."}]'::jsonb,
        'VER COLECCIONES POKÉMON',
        'next_slide',
        NULL,
        NULL,
        'Explorar todas las Plantillas Oficiales',
        '/templates'
      ),
      -- Slide 2: #156 Pokémon TCG: Celebración 30.º Aniversario
      (
        v_campaign_id,
        2,
        'template_spotlight',
        'OFICIAL · 30.º ANIVERSARIO',
        '161 cartas · 75 especiales',
        'Pokémon TCG: Celebración 30.º Aniversario',
        'Checklist oficial en español con las 161 cartas del set conmemorativo, incluyendo las 3 cartas secretas Rara RGB de Mew y campo Rareza.',
        v_base_url || 'pokemon_celebracion_30_aniversario.webp',
        '[]'::jsonb,
        '[{"icon":"sparkles","title":"161 cartas verificadas"},{"icon":"star","title":"Cartas Secretas RGB"},{"icon":"shield","title":"Matches automáticos"}]'::jsonb,
        'COPIAR COLECCIÓN',
        'copy_template',
        NULL,
        (SELECT id FROM public.collection_templates WHERE id = 156),
        'Ver lista de cartas',
        '/templates/156'
      ),
      -- Slide 3: #157 Celebración 30.º Aniversario — Colección Clásica
      (
        v_campaign_id,
        3,
        'template_spotlight',
        'OFICIAL · EDICIÓN CLÁSICA',
        '30 cartas conmemorativas',
        'Celebración 30.º Aniversario — Colección Clásica',
        'Las 30 reimpresiones históricas del 30.º Aniversario en español: Charizard Base, Pikachu, Lugia, Pikachu y Zekrom-GX y más.',
        v_base_url || 'pokemon_coleccion_clasica_30_aniversario.webp',
        '[]'::jsonb,
        '[{"icon":"sparkles","title":"30 cartas icónicas"},{"icon":"award","title":"Colección completa"},{"icon":"shield","title":"Matches automáticos"}]'::jsonb,
        'COPIAR COLECCIÓN',
        'copy_template',
        NULL,
        (SELECT id FROM public.collection_templates WHERE id = 157),
        'Ver lista de cartas',
        '/templates/157'
      ),
      -- Slide 4: #158 Escarlata y Púrpura — 151
      (
        v_campaign_id,
        4,
        'template_spotlight',
        'OFICIAL · ESCARLATA Y PÚRPURA',
        '207 cartas · 54 especiales',
        'Escarlata y Púrpura — 151',
        'Los 151 Pokémon originales de Kanto con todas las Ilustraciones Especiales, Ultra Raras y campo oficial de Rareza verificado.',
        v_base_url || 'pokemon_escarlata_purpura_151.webp',
        '[]'::jsonb,
        '[{"icon":"sparkles","title":"207 cartas totales"},{"icon":"star","title":"54 cartas especiales"},{"icon":"shield","title":"Rareza oficial ES"}]'::jsonb,
        'COPIAR COLECCIÓN',
        'copy_template',
        NULL,
        (SELECT id FROM public.collection_templates WHERE id = 158),
        'Ver lista de cartas',
        '/templates/158'
      ),
      -- Slide 5: #159 Escarlata y Púrpura — Evoluciones Prismáticas
      (
        v_campaign_id,
        5,
        'template_spotlight',
        'OFICIAL · ESCARLATA Y PÚRPURA',
        '180 cartas · 80 especiales',
        'Escarlata y Púrpura — Evoluciones Prismáticas',
        'Eevee y sus 8 evoluciones Teracristal Astral en el checklist oficial completo en español, listo para buscar intercambios.',
        v_base_url || 'pokemon_evoluciones_prismaticas.webp',
        '[]'::jsonb,
        '[{"icon":"sparkles","title":"180 cartas totales"},{"icon":"star","title":"80 cartas especiales"},{"icon":"shield","title":"Rareza oficial ES"}]'::jsonb,
        'COPIAR COLECCIÓN',
        'copy_template',
        NULL,
        (SELECT id FROM public.collection_templates WHERE id = 159),
        'Ver lista de cartas',
        '/templates/159'
      ),
      -- Slide 6: #160 Escarlata y Púrpura — Rivales Predestinados
      (
        v_campaign_id,
        6,
        'template_spotlight',
        'OFICIAL · ESCARLATA Y PÚRPURA',
        '244 cartas · 79 especiales',
        'Escarlata y Púrpura — Rivales Predestinados',
        'El regreso del Team Rocket con Giovanni y Mewtwo, Cynthia y Garchomp, y Ethan y Ho-Oh. 244 cartas verificadas con Rareza.',
        v_base_url || 'pokemon_rivales_predestinados.webp',
        '[]'::jsonb,
        '[{"icon":"sparkles","title":"244 cartas totales"},{"icon":"star","title":"79 cartas especiales"},{"icon":"shield","title":"Rareza oficial ES"}]'::jsonb,
        'COPIAR COLECCIÓN',
        'copy_template',
        NULL,
        (SELECT id FROM public.collection_templates WHERE id = 160),
        'Ver lista de cartas',
        '/templates/160'
      ),
      -- Slide 7: #161 Megaevolución — Héroes Ascendentes
      (
        v_campaign_id,
        7,
        'template_spotlight',
        'OFICIAL · MEGAEVOLUCIÓN',
        '295 cartas · 117 especiales',
        'Megaevolución — Héroes Ascendentes',
        'El set más grande: 295 cartas con Mega-Dragonite, Mega-Charizard Y, Mega-Lucario y rarezas Rara Ataque Mega y Mega Híper Rara.',
        v_base_url || 'pokemon_heroes_ascendentes.webp',
        '[]'::jsonb,
        '[{"icon":"sparkles","title":"295 cartas totales"},{"icon":"star","title":"117 cartas especiales"},{"icon":"shield","title":"Rareza oficial ES"}]'::jsonb,
        'COPIAR COLECCIÓN',
        'copy_template',
        NULL,
        (SELECT id FROM public.collection_templates WHERE id = 161),
        'Ver lista de cartas',
        '/templates/161'
      ),
      -- Slide 8: #162 Megaevolución — Oscuridad Absoluta
      (
        v_campaign_id,
        8,
        'template_spotlight',
        'OFICIAL · MEGAEVOLUCIÓN',
        '120 cartas · 46 especiales',
        'Megaevolución — Oscuridad Absoluta',
        'Mega-Darkrai, Mega-Zeraora, Mega-Chandelure y Mega-Excadrill en 120 cartas verificadas en español con sus 46 especiales.',
        v_base_url || 'pokemon_oscuridad_absoluta.webp',
        '[]'::jsonb,
        '[{"icon":"sparkles","title":"120 cartas totales"},{"icon":"star","title":"46 cartas especiales"},{"icon":"shield","title":"Rareza oficial ES"}]'::jsonb,
        'COPIAR COLECCIÓN',
        'copy_template',
        NULL,
        (SELECT id FROM public.collection_templates WHERE id = 162),
        'Ver lista de cartas',
        '/templates/162'
      ),
      -- Slide 9: #163 Espada y Escudo — Cenit Supremo
      (
        v_campaign_id,
        9,
        'template_spotlight',
        'OFICIAL · ESPADA Y ESCUDO',
        '230 cartas · Galería de Galar',
        'Espada y Escudo — Cenit Supremo',
        'Zacian y Zamazenta junto con las 70 cartas de la Galería de Galar (GG01–GG70). 230 cartas con rarezas V, VMAX, V-ASTRO y Radiante.',
        v_base_url || 'pokemon_cenit_supremo.webp',
        '[]'::jsonb,
        '[{"icon":"sparkles","title":"230 cartas totales"},{"icon":"star","title":"Galería de Galar GG01–GG70"},{"icon":"shield","title":"Rareza oficial ES"}]'::jsonb,
        'COPIAR COLECCIÓN',
        'copy_template',
        NULL,
        (SELECT id FROM public.collection_templates WHERE id = 163),
        'Ver lista de cartas',
        '/templates/163'
      );
  END IF;
END $$;
