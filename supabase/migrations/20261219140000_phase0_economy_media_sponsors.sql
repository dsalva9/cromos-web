-- =============================================================================
-- Migration: Phase 0 — Economy, Anti-Spam, Multi-Photo Media & World Sponsors
-- Timestamp: 20261219140000
--
-- Summary of all 4 Phase 0 Pillars:
--   0. Defensive guards: validate_profile_postcode skips re-check on unrelated
--      column updates; is_user_pro sets explicit search_path & verifies expires_at.
--   1. PILLAR 1 — World-Aware Anti-Spam + Feed Hygiene + Slot Uniqueness:
--      - Seed pro_config.listing_anti_spam_limits
--      - Expand listing_unlock_transactions.unlock_source CHECK (+ 'credits')
--      - Drop permissive client INSERT policy on listing_unlock_transactions
--      - Revoke legacy insecure record_listing_ad_view & record_listing_purchase_unlock
--      - Deduplicate active duplicate (user_id, template_id, slot_id) singles
--        (keep newest active, archive older dupes) + partial unique index
--      - check_listing_anti_spam(p_user_id, p_template_id, p_slot_id, p_is_group)
--      - get_my_listing_limits(), backward-compat get_my_daily_listing_quota(),
--        spend_credits_for_extra_listing()
--      - list_trade_listings_with_collection_filter: soft-demote 4th+ listing
--        posted by same seller within 60m on default unfiltered feed; expose
--        listing_type, price, condition, card_attributes, images_count
--   2. PILLAR 2 — Unified Créditos, SSV Rewarded Ads, Match Boost 24h,
--      Onboarding Welcome (+25 cr), Mutual Trade Bonus (+10 cr), Referrals (+50 cr):
--      - Seed pro_config.credit_economy & pro_config.credit_packs_config
--      - Expand highlight_credit_transactions.credit_source CHECK (14 sources)
--      - Expand pro_subscriptions.payment_provider CHECK (+ 'stripe')
--      - Update purchase_highlight_credits & admin credit stats/ranking RPCs
--      - Harden earn_rewarded_ad_credits (service_role ONLY, reads pro_config)
--      - Update activate_highlight & activate_highlight_for_user (reads pro_config,
--        logs spend_highlight, row-level FOR UPDATE lock)
--      - Match Boost 24h: profiles.match_boost_expires_at, match_boosts table,
--        activate_match_boost() RPC, update find_mutual_traders &
--        find_users_with_duplicate_slot (+ is_match_boosted, prioritize boosted)
--      - Referrals & Welcome Bonus: profiles.welcome_bonus_claimed_at,
--        profiles.referral_code (backfilled + trigger), profiles.referred_by,
--        referrals table, register_referral(), check_and_grant_onboarding_rewards()
--        + triggers on user_template_copies & profiles.postcode
--      - Mutual Trade Bonus (+10 cr, max 3/wk, >=7d account) inside confirm_trade()
--      - get_my_credit_wallet() 1-round-trip wallet RPC
--      - Harden activate_pro_trial() against Web trial farming (verified email +
--        fingerprint cross-check + IP rate limit; native Android unaffected)
--   3. PILLAR 3 — Multi-Photo (listing_images), Optional EU Condition,
--      Card Attributes & QuickEntry Duplicate Count Backfill:
--      - Create listing_images table + index + RLS
--      - Add trade_listings.condition (EU scale) & trade_listings.card_attributes
--      - Update create_trade_listing, publish_duplicate_to_marketplace,
--        update_trade_listing with trailing p_condition, p_card_attributes, p_images
--      - Backfill user_template_progress SET count = 2 WHERE status = 'duplicate' AND count = 1
--   4. PILLAR 4 — World-Targeted affiliate_links + Optional Rating + Stats:
--      - Add affiliate_links.world (all|football|pokemon|kiosco|tcg|sports)
--      - Make affiliate_links.rating nullable (NULL OR 0..5)
--      - Replace uq_affiliate_active_placement with UNIQUE (placement, world)
--      - Update admin_list_affiliate_links, admin_upsert_affiliate_link,
--        admin_set_interstitial_mode, get_active_interstitial_affiliate(p_world),
--        get_random_email_affiliate(p_world), get_interstitial_runtime_config(p_world)
--      - Update record_affiliate_event (support anon on /explorar)
--      - Add admin_get_affiliate_stats() (30d + all-time impressions/clicks/dismissals)
-- =============================================================================

-- =============================================================================
-- 0. DEFENSIVE GUARDS (postcode trigger & live is_user_pro)
-- =============================================================================

-- Avoid re-validating postcode on unrelated profile column updates (referral_code,
-- welcome_bonus_claimed_at, match_boost_expires_at, etc.) while keeping full
-- validation on INSERT or whenever postcode/country_code changes.
CREATE OR REPLACE FUNCTION public.validate_profile_postcode()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.postcode IS NOT DISTINCT FROM OLD.postcode
     AND NEW.country_code IS NOT DISTINCT FROM OLD.country_code THEN
    RETURN NEW;
  END IF;

  IF NEW.postcode IS NOT NULL AND TRIM(NEW.postcode) <> '' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.postal_codes
      WHERE postcode = NEW.postcode
        AND country = COALESCE(NEW.country_code, 'ES')
    ) THEN
      RAISE EXCEPTION 'Invalid postcode: % not found in database for country %',
        NEW.postcode, COALESCE(NEW.country_code, 'ES');
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Ensure is_user_pro checks expires_at > now() with explicit search_path
CREATE OR REPLACE FUNCTION public.is_user_pro(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_is_pro BOOLEAN;
  v_expires_at TIMESTAMPTZ;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT true, expires_at INTO v_is_pro, v_expires_at
  FROM public.pro_subscriptions
  WHERE user_id = p_user_id
    AND status IN ('trial', 'active')
    AND expires_at > now()
  ORDER BY expires_at DESC
  LIMIT 1;

  v_is_pro := COALESCE(v_is_pro, false);

  -- Keep profiles cache synchronized
  UPDATE public.profiles
  SET
    is_pro = v_is_pro,
    pro_expires_at = CASE WHEN v_is_pro THEN v_expires_at ELSE NULL END
  WHERE id = p_user_id
    AND (
      is_pro IS DISTINCT FROM v_is_pro
      OR pro_expires_at IS DISTINCT FROM (CASE WHEN v_is_pro THEN v_expires_at ELSE NULL END)
    );

  RETURN v_is_pro;
END;
$$;

-- =============================================================================
-- 1. PILLAR 1 — WORLD-AWARE ANTI-SPAM, SLOT UNIQUENESS & FEED HYGIENE
-- =============================================================================

-- 1a. Seed pro_config keys for Phase 0 anti-spam, credit economy & credit packs
INSERT INTO public.pro_config (key, value, updated_at) VALUES
  (
    'listing_anti_spam_limits',
    '{
      "lone_football_daily": 5,
      "lone_football_active": 25,
      "group_pack_daily": 4,
      "group_pack_per_template": 2,
      "card_world_daily_free": 20,
      "card_world_active_free": 60,
      "card_world_daily_pro": 50,
      "burst_10m": 5
    }'::jsonb,
    now()
  ),
  (
    'credit_economy',
    '{
      "ad_reward_credits": 15,
      "ad_daily_cap_credits": 90,
      "ad_cooldown_seconds": 30,
      "highlight_48h_credits": 75,
      "highlight_7d_credits": 200,
      "match_boost_24h_credits": 30,
      "extra_listing_credits": 10,
      "welcome_bonus_credits": 25,
      "trade_reward_credits": 10,
      "trade_reward_weekly_max": 3,
      "referral_bonus_credits": 50,
      "max_free_ad_balance": 1000
    }'::jsonb,
    now()
  ),
  (
    'credit_packs_config',
    '{
      "play_packs_enabled": false,
      "packs": [
        {"id": "credits_350", "credits": 350, "price_eur": 2.99},
        {"id": "credits_900", "credits": 900, "price_eur": 5.99}
      ]
    }'::jsonb,
    now()
  )
ON CONFLICT (key) DO UPDATE
  SET value = EXCLUDED.value,
      updated_at = now();

-- Keep legacy daily_listing_limit_free aligned with new lone football base (5)
UPDATE public.pro_config
SET value = '{"limit": 5}'::jsonb, updated_at = now()
WHERE key = 'daily_listing_limit_free';

-- 1b. Expand listing_unlock_transactions.unlock_source CHECK (+ 'credits')
--     and close client INSERT / legacy RPC security holes
ALTER TABLE public.listing_unlock_transactions
  DROP CONSTRAINT IF EXISTS listing_unlock_transactions_unlock_source_check;

ALTER TABLE public.listing_unlock_transactions
  ADD CONSTRAINT listing_unlock_transactions_unlock_source_check
  CHECK (unlock_source IN ('rewarded_ads', 'purchase', 'admin_grant', 'credits'));

DROP POLICY IF EXISTS "Users can insert own unlocks" ON public.listing_unlock_transactions;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc
    WHERE proname = 'record_listing_ad_view'
      AND pronamespace = 'public'::regnamespace
  ) THEN
    REVOKE ALL ON FUNCTION public.record_listing_ad_view() FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.record_listing_ad_view() TO service_role;
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_proc
    WHERE proname = 'record_listing_purchase_unlock'
      AND pronamespace = 'public'::regnamespace
  ) THEN
    REVOKE ALL ON FUNCTION public.record_listing_purchase_unlock(TEXT) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.record_listing_purchase_unlock(TEXT) TO service_role;
  END IF;
END $$;

-- 1c. Deduplicate existing active duplicate (user_id, template_id, slot_id) singles
--     (keeps newest active listing per slot, archives older duplicates)
WITH ranked_dupes AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY user_id, template_id, slot_id
      ORDER BY created_at DESC NULLS LAST, id DESC
    ) AS rn
  FROM public.trade_listings
  WHERE status = 'active'
    AND deleted_at IS NULL
    AND slot_id IS NOT NULL
    AND template_id IS NOT NULL
    AND is_group = false
)
UPDATE public.trade_listings tl
SET
  status = 'archived',
  archived_at = COALESCE(tl.archived_at, now()),
  updated_at = now()
FROM ranked_dupes rd
WHERE tl.id = rd.id
  AND rd.rn > 1;

-- Partial unique index: at most 1 active single listing per (user, template, slot)
CREATE UNIQUE INDEX IF NOT EXISTS idx_trade_listings_unique_active_slot
  ON public.trade_listings (user_id, template_id, slot_id)
  WHERE status = 'active' AND deleted_at IS NULL AND slot_id IS NOT NULL AND is_group = false;

-- Supporting index for fast per-user burst/daily checks and 60-minute feed hygiene
CREATE INDEX IF NOT EXISTS idx_trade_listings_user_active_created
  ON public.trade_listings (user_id, created_at DESC)
  WHERE status = 'active' AND deleted_at IS NULL;

-- 1d. Expand highlight_credit_transactions CHECK BEFORE referencing new sources in RPCs
ALTER TABLE public.highlight_credit_transactions
  DROP CONSTRAINT IF EXISTS highlight_credit_transactions_credit_source_check;

ALTER TABLE public.highlight_credit_transactions
  ADD CONSTRAINT highlight_credit_transactions_credit_source_check
  CHECK (credit_source IN (
    'ls_purchase',
    'google_play',
    'stripe_purchase',
    'rewarded_ad',
    'welcome_bonus',
    'trade_reward',
    'referral_bonus',
    'pro_grant',
    'spend_highlight',
    'spend_match_boost',
    'spend_extra_listing',
    'spend_ai_scan',
    'admin_grant',
    'refund'
  ));

-- Expand pro_subscriptions.payment_provider CHECK to include 'stripe'
ALTER TABLE public.pro_subscriptions
  DROP CONSTRAINT IF EXISTS pro_subscriptions_payment_provider_check;

ALTER TABLE public.pro_subscriptions
  ADD CONSTRAINT pro_subscriptions_payment_provider_check
  CHECK (
    payment_provider IS NULL
    OR payment_provider IN ('google_play', 'lemonsqueezy', 'stripe', 'admin_grant')
  );

-- 1e. RPC: check_listing_anti_spam(p_user_id, p_template_id, p_slot_id, p_is_group)
CREATE OR REPLACE FUNCTION public.check_listing_anti_spam(
  p_user_id UUID,
  p_template_id BIGINT DEFAULT NULL,
  p_slot_id BIGINT DEFAULT NULL,
  p_is_group BOOLEAN DEFAULT false
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_cfg JSONB;
  v_lone_football_daily INT;
  v_lone_football_active INT;
  v_group_pack_daily INT;
  v_group_pack_per_template INT;
  v_card_world_daily_free INT;
  v_card_world_active_free INT;
  v_card_world_daily_pro INT;
  v_burst_10m INT;
  v_is_pro BOOLEAN;
  v_is_group BOOLEAN := COALESCE(p_is_group, false);
  v_day_start TIMESTAMPTZ;
  v_burst_count INT;
  v_category TEXT;
  v_pack_today INT;
  v_pack_tpl_active INT;
  v_extra_unlocks INT;
  v_bucket_today INT;
  v_bucket_active INT;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'User must be authenticated';
  END IF;

  -- Load config with safe defaults
  SELECT value INTO v_cfg
  FROM public.pro_config
  WHERE key = 'listing_anti_spam_limits';

  v_lone_football_daily     := COALESCE((v_cfg->>'lone_football_daily')::int, 5);
  v_lone_football_active    := COALESCE((v_cfg->>'lone_football_active')::int, 25);
  v_group_pack_daily        := COALESCE((v_cfg->>'group_pack_daily')::int, 4);
  v_group_pack_per_template := COALESCE((v_cfg->>'group_pack_per_template')::int, 2);
  v_card_world_daily_free   := COALESCE((v_cfg->>'card_world_daily_free')::int, 20);
  v_card_world_active_free  := COALESCE((v_cfg->>'card_world_active_free')::int, 60);
  v_card_world_daily_pro    := COALESCE((v_cfg->>'card_world_daily_pro')::int, 50);
  v_burst_10m               := COALESCE((v_cfg->>'burst_10m')::int, 5);

  -- Spain midnight boundary in UTC
  v_day_start := date_trunc('day', now() AT TIME ZONE 'Europe/Madrid') AT TIME ZONE 'Europe/Madrid';

  -- Live PRO check
  v_is_pro := public.is_user_pro(p_user_id);

  -- 1. Duplicate active single slot check (before quota checks for clear UX error)
  IF NOT v_is_group AND p_template_id IS NOT NULL AND p_slot_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1
      FROM public.trade_listings tl
      WHERE tl.user_id = p_user_id
        AND tl.template_id = p_template_id
        AND tl.slot_id = p_slot_id
        AND tl.status = 'active'
        AND tl.deleted_at IS NULL
        AND COALESCE(tl.is_group, false) = false
    ) THEN
      RAISE EXCEPTION 'ERR_DUPLICATE_ACTIVE_SLOT'
        USING HINT = 'Ya tienes un anuncio activo para este cromo.';
    END IF;
  END IF;

  -- 2. Burst rate-limit: max burst_10m listings created in last 10 minutes
  SELECT COUNT(*)::int INTO v_burst_count
  FROM public.trade_listings tl
  WHERE tl.user_id = p_user_id
    AND tl.created_at >= now() - INTERVAL '10 minutes';

  IF v_burst_count >= v_burst_10m THEN
    RAISE EXCEPTION 'ERR_LISTING_BURST_LIMIT'
      USING HINT = 'Has publicado varios anuncios muy rápido. Espera unos minutos antes de publicar otro.';
  END IF;

  -- 3. Group / Pack listings
  IF v_is_group THEN
    SELECT COUNT(*)::int INTO v_pack_today
    FROM public.trade_listings tl
    WHERE tl.user_id = p_user_id
      AND COALESCE(tl.is_group, false) = true
      AND tl.status = 'active'
      AND tl.deleted_at IS NULL
      AND tl.created_at >= v_day_start;

    IF v_pack_today >= v_group_pack_daily THEN
      RAISE EXCEPTION 'ERR_PACK_DAILY_LIMIT'
        USING HINT = 'Has alcanzado el límite diario de lotes de repetidos.';
    END IF;

    IF p_template_id IS NOT NULL THEN
      SELECT COUNT(*)::int INTO v_pack_tpl_active
      FROM public.trade_listings tl
      WHERE tl.user_id = p_user_id
        AND COALESCE(tl.is_group, false) = true
        AND tl.template_id = p_template_id
        AND tl.status = 'active'
        AND tl.deleted_at IS NULL;

      IF v_pack_tpl_active >= v_group_pack_per_template THEN
        RAISE EXCEPTION 'ERR_PACK_PER_TEMPLATE_LIMIT'
          USING HINT = 'Ya tienes el máximo de lotes activos para esta colección. Edita uno existente.';
      END IF;
    END IF;

    RETURN;
  END IF;

  -- 4. Single listings — resolve world category via collection_templates
  IF p_template_id IS NOT NULL THEN
    SELECT lower(ct.category) INTO v_category
    FROM public.collection_templates ct
    WHERE ct.id = p_template_id;
  END IF;

  -- Extra daily slots unlocked today (credits / purchase / admin_grant)
  SELECT COALESCE(SUM(lut.amount), 0)::int INTO v_extra_unlocks
  FROM public.listing_unlock_transactions lut
  WHERE lut.user_id = p_user_id
    AND lut.unlock_source IN ('credits', 'purchase', 'admin_grant')
    AND lut.created_at >= v_day_start;

  -- 4a. Card Worlds (pokemon / tcg / sports)
  IF v_category IN ('pokemon', 'tcg', 'sports') THEN
    SELECT COUNT(*)::int INTO v_bucket_today
    FROM public.trade_listings tl
    JOIN public.collection_templates ct ON ct.id = tl.template_id
    WHERE tl.user_id = p_user_id
      AND COALESCE(tl.is_group, false) = false
      AND lower(ct.category) IN ('pokemon', 'tcg', 'sports')
      AND tl.status = 'active'
      AND tl.deleted_at IS NULL
      AND tl.created_at >= v_day_start;

    IF v_is_pro THEN
      IF v_bucket_today >= v_card_world_daily_pro THEN
        RAISE EXCEPTION 'ERR_CARD_WORLD_DAILY_LIMIT'
          USING HINT = 'Has alcanzado el límite diario de anuncios individuales.';
      END IF;
    ELSE
      IF v_bucket_today >= (v_card_world_daily_free + v_extra_unlocks) THEN
        RAISE EXCEPTION 'ERR_CARD_WORLD_DAILY_LIMIT'
          USING HINT = 'Has alcanzado el límite diario de cartas individuales. Usa créditos o hazte PRO.';
      END IF;

      SELECT COUNT(*)::int INTO v_bucket_active
      FROM public.trade_listings tl
      JOIN public.collection_templates ct ON ct.id = tl.template_id
      WHERE tl.user_id = p_user_id
        AND COALESCE(tl.is_group, false) = false
        AND lower(ct.category) IN ('pokemon', 'tcg', 'sports')
        AND tl.status = 'active'
        AND tl.deleted_at IS NULL;

      IF v_bucket_active >= v_card_world_active_free THEN
        RAISE EXCEPTION 'ERR_CARD_WORLD_ACTIVE_LIMIT'
          USING HINT = 'Has alcanzado el máximo de anuncios activos gratuitos. Archiva antiguos o hazte PRO.';
      END IF;
    END IF;

    RETURN;
  END IF;

  -- 4b. Football / Kiosco / Free-text (template_id IS NULL) — NO €5 escape hatch
  SELECT COUNT(*)::int INTO v_bucket_today
  FROM public.trade_listings tl
  LEFT JOIN public.collection_templates ct ON ct.id = tl.template_id
  WHERE tl.user_id = p_user_id
    AND COALESCE(tl.is_group, false) = false
    AND (tl.template_id IS NULL OR ct.category IS NULL OR lower(ct.category) IN ('football', 'kiosco'))
    AND tl.status = 'active'
    AND tl.deleted_at IS NULL
    AND tl.created_at >= v_day_start;

  IF v_is_pro THEN
    -- Generous anti-bot daily cap for PRO, unlimited active
    IF v_bucket_today >= v_card_world_daily_pro THEN
      RAISE EXCEPTION 'ERR_LONE_FOOTBALL_DAILY_LIMIT'
        USING HINT = 'Has alcanzado el límite diario de anuncios individuales.';
    END IF;
  ELSE
    SELECT COUNT(*)::int INTO v_bucket_active
    FROM public.trade_listings tl
    LEFT JOIN public.collection_templates ct ON ct.id = tl.template_id
    WHERE tl.user_id = p_user_id
      AND COALESCE(tl.is_group, false) = false
      AND (tl.template_id IS NULL OR ct.category IS NULL OR lower(ct.category) IN ('football', 'kiosco'))
      AND tl.status = 'active'
      AND tl.deleted_at IS NULL;

    IF v_bucket_active >= v_lone_football_active THEN
      RAISE EXCEPTION 'ERR_LONE_FOOTBALL_ACTIVE_LIMIT'
        USING HINT = 'Tienes el máximo de cromos sueltos activos. Agrúpalos en un Lote de repetidos o hazte PRO.';
    END IF;

    IF v_bucket_today >= (v_lone_football_daily + v_extra_unlocks) THEN
      RAISE EXCEPTION 'ERR_LONE_FOOTBALL_DAILY_LIMIT'
        USING HINT = 'Has alcanzado el límite diario de cromos sueltos. Publica un Lote de repetidos o desbloquea +1 con créditos.';
    END IF;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.check_listing_anti_spam(UUID, BIGINT, BIGINT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_listing_anti_spam(UUID, BIGINT, BIGINT, BOOLEAN) TO service_role;

-- Keep legacy check_daily_listing_quota() as a thin wrapper for any legacy caller
CREATE OR REPLACE FUNCTION public.check_daily_listing_quota()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  PERFORM public.check_listing_anti_spam(auth.uid(), NULL, NULL, false);
END;
$$;

-- 1f. RPC: get_my_listing_limits() — full world-aware limits breakdown
CREATE OR REPLACE FUNCTION public.get_my_listing_limits()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_cfg JSONB;
  v_econ JSONB;
  v_lone_football_daily INT;
  v_lone_football_active INT;
  v_group_pack_daily INT;
  v_group_pack_per_template INT;
  v_card_world_daily_free INT;
  v_card_world_active_free INT;
  v_card_world_daily_pro INT;
  v_burst_10m INT;
  v_extra_listing_credits INT;
  v_is_pro BOOLEAN;
  v_day_start TIMESTAMPTZ;
  v_credit_balance INT;
  v_extra_unlocks INT;
  v_burst_used INT;
  v_lf_today INT;
  v_lf_active INT;
  v_pack_today INT;
  v_cw_today INT;
  v_cw_active INT;
  v_lf_daily_limit INT;
  v_lf_active_limit INT;
  v_cw_daily_limit INT;
  v_cw_active_limit INT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'User must be authenticated';
  END IF;

  SELECT value INTO v_cfg FROM public.pro_config WHERE key = 'listing_anti_spam_limits';
  SELECT value INTO v_econ FROM public.pro_config WHERE key = 'credit_economy';

  v_lone_football_daily     := COALESCE((v_cfg->>'lone_football_daily')::int, 5);
  v_lone_football_active    := COALESCE((v_cfg->>'lone_football_active')::int, 25);
  v_group_pack_daily        := COALESCE((v_cfg->>'group_pack_daily')::int, 4);
  v_group_pack_per_template := COALESCE((v_cfg->>'group_pack_per_template')::int, 2);
  v_card_world_daily_free   := COALESCE((v_cfg->>'card_world_daily_free')::int, 20);
  v_card_world_active_free  := COALESCE((v_cfg->>'card_world_active_free')::int, 60);
  v_card_world_daily_pro    := COALESCE((v_cfg->>'card_world_daily_pro')::int, 50);
  v_burst_10m               := COALESCE((v_cfg->>'burst_10m')::int, 5);
  v_extra_listing_credits   := COALESCE((v_econ->>'extra_listing_credits')::int, 10);

  v_is_pro := public.is_user_pro(v_user_id);
  v_day_start := date_trunc('day', now() AT TIME ZONE 'Europe/Madrid') AT TIME ZONE 'Europe/Madrid';

  SELECT COALESCE(balance, 0) INTO v_credit_balance
  FROM public.highlight_credit_balances
  WHERE user_id = v_user_id;
  v_credit_balance := COALESCE(v_credit_balance, 0);

  SELECT COALESCE(SUM(amount), 0)::int INTO v_extra_unlocks
  FROM public.listing_unlock_transactions
  WHERE user_id = v_user_id
    AND unlock_source IN ('credits', 'purchase', 'admin_grant')
    AND created_at >= v_day_start;

  SELECT COUNT(*)::int INTO v_burst_used
  FROM public.trade_listings
  WHERE user_id = v_user_id
    AND created_at >= now() - INTERVAL '10 minutes';

  -- Aggregate active & today counts per bucket in a single scan
  SELECT
    COUNT(*) FILTER (
      WHERE COALESCE(tl.is_group, false) = false
        AND (tl.template_id IS NULL OR ct.category IS NULL OR lower(ct.category) IN ('football', 'kiosco'))
        AND tl.created_at >= v_day_start
    )::int,
    COUNT(*) FILTER (
      WHERE COALESCE(tl.is_group, false) = false
        AND (tl.template_id IS NULL OR ct.category IS NULL OR lower(ct.category) IN ('football', 'kiosco'))
    )::int,
    COUNT(*) FILTER (
      WHERE COALESCE(tl.is_group, false) = true
        AND tl.created_at >= v_day_start
    )::int,
    COUNT(*) FILTER (
      WHERE COALESCE(tl.is_group, false) = false
        AND lower(ct.category) IN ('pokemon', 'tcg', 'sports')
        AND tl.created_at >= v_day_start
    )::int,
    COUNT(*) FILTER (
      WHERE COALESCE(tl.is_group, false) = false
        AND lower(ct.category) IN ('pokemon', 'tcg', 'sports')
    )::int
  INTO v_lf_today, v_lf_active, v_pack_today, v_cw_today, v_cw_active
  FROM public.trade_listings tl
  LEFT JOIN public.collection_templates ct ON ct.id = tl.template_id
  WHERE tl.user_id = v_user_id
    AND tl.status = 'active'
    AND tl.deleted_at IS NULL;

  IF v_is_pro THEN
    v_lf_daily_limit  := v_card_world_daily_pro;
    v_lf_active_limit := -1;
    v_cw_daily_limit  := v_card_world_daily_pro;
    v_cw_active_limit := -1;
  ELSE
    v_lf_daily_limit  := v_lone_football_daily + v_extra_unlocks;
    v_lf_active_limit := v_lone_football_active;
    v_cw_daily_limit  := v_card_world_daily_free + v_extra_unlocks;
    v_cw_active_limit := v_card_world_active_free;
  END IF;

  RETURN jsonb_build_object(
    'is_pro', v_is_pro,
    'credit_balance', v_credit_balance,
    'extra_listing_credits', v_extra_listing_credits,
    'extra_unlocks_today', v_extra_unlocks,
    'burst', jsonb_build_object(
      'used_10m', v_burst_used,
      'limit_10m', v_burst_10m,
      'can_create', v_burst_used < v_burst_10m
    ),
    'lone_football', jsonb_build_object(
      'daily_used', v_lf_today,
      'daily_base_limit', CASE WHEN v_is_pro THEN v_card_world_daily_pro ELSE v_lone_football_daily END,
      'daily_limit', v_lf_daily_limit,
      'active_used', v_lf_active,
      'active_limit', v_lf_active_limit,
      'can_create', (v_burst_used < v_burst_10m)
        AND (v_lf_today < v_lf_daily_limit)
        AND (v_lf_active_limit = -1 OR v_lf_active < v_lf_active_limit)
    ),
    'group_pack', jsonb_build_object(
      'daily_used', v_pack_today,
      'daily_limit', v_group_pack_daily,
      'per_template_limit', v_group_pack_per_template,
      'can_create', (v_burst_used < v_burst_10m) AND (v_pack_today < v_group_pack_daily)
    ),
    'card_world', jsonb_build_object(
      'daily_used', v_cw_today,
      'daily_base_limit', CASE WHEN v_is_pro THEN v_card_world_daily_pro ELSE v_card_world_daily_free END,
      'daily_limit', v_cw_daily_limit,
      'active_used', v_cw_active,
      'active_limit', v_cw_active_limit,
      'can_create', (v_burst_used < v_burst_10m)
        AND (v_cw_today < v_cw_daily_limit)
        AND (v_cw_active_limit = -1 OR v_cw_active < v_cw_active_limit)
    ),
    'limits_config', COALESCE(v_cfg, '{}'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_listing_limits() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_listing_limits() TO authenticated, service_role;

-- 1g. Backward-compatible get_my_daily_listing_quota() delegating to get_my_listing_limits()
CREATE OR REPLACE FUNCTION public.get_my_daily_listing_quota()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_limits JSONB;
  v_is_pro BOOLEAN;
  v_used INT;
  v_daily_limit INT;
  v_can_create BOOLEAN;
BEGIN
  v_limits := public.get_my_listing_limits();
  v_is_pro := (v_limits->>'is_pro')::boolean;
  v_used := COALESCE((v_limits->'lone_football'->>'daily_used')::int, 0);
  v_daily_limit := CASE
    WHEN v_is_pro THEN -1
    ELSE COALESCE((v_limits->'lone_football'->>'daily_limit')::int, 5)
  END;
  v_can_create := COALESCE((v_limits->'lone_football'->>'can_create')::boolean, true);

  RETURN jsonb_build_object(
    'used', v_used,
    'limit', v_daily_limit,
    'extra_unlocks', COALESCE((v_limits->>'extra_unlocks_today')::int, 0),
    'can_create', v_can_create,
    'is_pro', v_is_pro,
    'ads_watched', 0,
    'extra_listing_credits', COALESCE((v_limits->>'extra_listing_credits')::int, 10),
    'credit_balance', COALESCE((v_limits->>'credit_balance')::int, 0),
    'limits', v_limits
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_daily_listing_quota() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_daily_listing_quota() TO authenticated, service_role;

-- 1h. RPC: spend_credits_for_extra_listing()
CREATE OR REPLACE FUNCTION public.spend_credits_for_extra_listing()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_cost INT;
  v_current_balance INT;
  v_new_balance INT;
  v_limits JSONB;
  v_lf_used INT;
  v_lf_limit INT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT COALESCE((value->>'extra_listing_credits')::int, 10)
  INTO v_cost
  FROM public.pro_config
  WHERE key = 'credit_economy';
  v_cost := COALESCE(v_cost, 10);

  -- Lock wallet row atomically
  SELECT balance INTO v_current_balance
  FROM public.highlight_credit_balances
  WHERE user_id = v_user_id
  FOR UPDATE;

  IF COALESCE(v_current_balance, 0) < v_cost THEN
    RAISE EXCEPTION 'insufficient_credits';
  END IF;

  UPDATE public.highlight_credit_balances
  SET
    balance = balance - v_cost,
    updated_at = now()
  WHERE user_id = v_user_id
  RETURNING balance INTO v_new_balance;

  INSERT INTO public.highlight_credit_transactions (
    user_id, amount, balance_after, credit_source, description
  ) VALUES (
    v_user_id,
    -v_cost,
    v_new_balance,
    'spend_extra_listing',
    'Anuncio extra diario (-' || v_cost || ' créditos)'
  );

  INSERT INTO public.listing_unlock_transactions (
    user_id, unlock_source, amount
  ) VALUES (
    v_user_id, 'credits', 1
  );

  v_limits := public.get_my_listing_limits();
  v_lf_used := COALESCE((v_limits->'lone_football'->>'daily_used')::int, 0);
  v_lf_limit := COALESCE((v_limits->'lone_football'->>'daily_limit')::int, 5);

  RETURN jsonb_build_object(
    'ok', true,
    'credits_spent', v_cost,
    'new_balance', v_new_balance,
    'extra_unlocks_today', COALESCE((v_limits->>'extra_unlocks_today')::int, 1),
    'remaining_today', GREATEST(0, v_lf_limit - v_lf_used),
    'limits', v_limits
  );
END;
$$;

REVOKE ALL ON FUNCTION public.spend_credits_for_extra_listing() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.spend_credits_for_extra_listing() TO authenticated, service_role;

-- =============================================================================
-- 2. PILLAR 3 — MULTI-PHOTO (listing_images), EU CONDITION, CARD ATTRIBUTES
--    (Placed before Pillar 1 feed RPC so list_trade_listings_with_collection_filter
--     can reference listing_images, condition, and card_attributes cleanly!)
-- =============================================================================

-- 2a. listing_images table + index + RLS
CREATE TABLE IF NOT EXISTS public.listing_images (
  id            BIGSERIAL PRIMARY KEY,
  listing_id    BIGINT NOT NULL REFERENCES public.trade_listings(id) ON DELETE CASCADE,
  image_url     TEXT NOT NULL,
  thumbnail_url TEXT,
  role          TEXT NOT NULL DEFAULT 'front'
                CHECK (role IN ('front', 'back', 'detail', 'slab_label')),
  sort_order    SMALLINT NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.listing_images
  IS 'Multi-photo gallery for trade_listings (up to 4 photos: front, back, detail, slab_label). Photo 0 is mirrored onto trade_listings.image_url/thumbnail_url.';

CREATE INDEX IF NOT EXISTS idx_listing_images_listing_sort
  ON public.listing_images (listing_id, sort_order ASC, id ASC);

ALTER TABLE public.listing_images ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view listing images" ON public.listing_images;
CREATE POLICY "Anyone can view listing images"
  ON public.listing_images FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Listing owners can insert images" ON public.listing_images;
CREATE POLICY "Listing owners can insert images"
  ON public.listing_images FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.trade_listings tl
      WHERE tl.id = listing_id AND tl.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Listing owners can update images" ON public.listing_images;
CREATE POLICY "Listing owners can update images"
  ON public.listing_images FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.trade_listings tl
      WHERE tl.id = listing_id AND tl.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Listing owners can delete images" ON public.listing_images;
CREATE POLICY "Listing owners can delete images"
  ON public.listing_images FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.trade_listings tl
      WHERE tl.id = listing_id AND tl.user_id = auth.uid()
    )
  );

GRANT SELECT ON TABLE public.listing_images TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.listing_images TO authenticated;
GRANT ALL ON TABLE public.listing_images TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.listing_images_id_seq TO authenticated, service_role;

-- 2b. Optional EU condition & card_attributes on trade_listings
ALTER TABLE public.trade_listings
  ADD COLUMN IF NOT EXISTS condition TEXT,
  ADD COLUMN IF NOT EXISTS card_attributes JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.trade_listings
  DROP CONSTRAINT IF EXISTS trade_listings_condition_check;

ALTER TABLE public.trade_listings
  ADD CONSTRAINT trade_listings_condition_check
  CHECK (
    condition IS NULL
    OR condition IN ('MT', 'NM', 'EX', 'GD', 'LP', 'PL', 'PO', 'GRADED')
  );

COMMENT ON COLUMN public.trade_listings.condition
  IS 'Optional EU Cardmarket-standard card condition: MT, NM, EX, GD, LP, PL, PO, or GRADED.';
COMMENT ON COLUMN public.trade_listings.card_attributes
  IS 'Optional structured card metadata (e.g., language, finish, slab_company, slab_grade).';

-- 2c. Internal helper: sync listing_images from p_images JSONB array and mirror photo 0
CREATE OR REPLACE FUNCTION public._sync_listing_images(
  p_listing_id BIGINT,
  p_images JSONB
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_cover_url TEXT;
  v_cover_thumb TEXT;
BEGIN
  IF p_images IS NULL OR jsonb_typeof(p_images) <> 'array' THEN
    RETURN;
  END IF;

  DELETE FROM public.listing_images
  WHERE listing_id = p_listing_id;

  INSERT INTO public.listing_images (listing_id, image_url, thumbnail_url, role, sort_order)
  SELECT
    p_listing_id,
    trim(elem->>'image_url'),
    NULLIF(trim(COALESCE(elem->>'thumbnail_url', '')), ''),
    CASE
      WHEN lower(trim(COALESCE(elem->>'role', ''))) IN ('front', 'back', 'detail', 'slab_label')
        THEN lower(trim(elem->>'role'))
      WHEN ord = 1 THEN 'front'
      ELSE 'detail'
    END,
    COALESCE(
      CASE
        WHEN (elem->>'sort_order') ~ '^-?[0-9]+$' THEN (elem->>'sort_order')::smallint
        ELSE NULL
      END,
      (ord - 1)::smallint
    )
  FROM jsonb_array_elements(p_images) WITH ORDINALITY AS t(elem, ord)
  WHERE jsonb_typeof(elem) = 'object'
    AND NULLIF(trim(COALESCE(elem->>'image_url', '')), '') IS NOT NULL
  ORDER BY ord ASC
  LIMIT 4;

  -- Mirror photo 0 (lowest sort_order) onto trade_listings.image_url & thumbnail_url
  SELECT li.image_url, li.thumbnail_url
  INTO v_cover_url, v_cover_thumb
  FROM public.listing_images li
  WHERE li.listing_id = p_listing_id
  ORDER BY li.sort_order ASC, li.id ASC
  LIMIT 1;

  UPDATE public.trade_listings
  SET
    image_url = v_cover_url,
    thumbnail_url = v_cover_thumb,
    updated_at = now()
  WHERE id = p_listing_id;
END;
$$;

REVOKE ALL ON FUNCTION public._sync_listing_images(BIGINT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._sync_listing_images(BIGINT, JSONB) TO service_role;

-- 2d. Update create_trade_listing (drop prior overloads, add p_condition, p_card_attributes, p_images)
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
  p_template_id bigint DEFAULT NULL::bigint,
  p_condition text DEFAULT NULL::text,
  p_card_attributes jsonb DEFAULT NULL::jsonb,
  p_images jsonb DEFAULT NULL::jsonb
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
  v_condition TEXT;
  v_clean_img TEXT;
  v_clean_thumb TEXT;
BEGIN
  v_user_id := auth.uid();

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'User must be authenticated';
  END IF;

  -- Validate listing_type
  IF p_listing_type NOT IN ('intercambio', 'venta', 'ambos') THEN
    RAISE EXCEPTION 'listing_type must be intercambio, venta, or ambos';
  END IF;

  -- Validate price when selling
  IF p_listing_type IN ('venta', 'ambos') AND (p_price IS NULL OR p_price <= 0) THEN
    RAISE EXCEPTION 'Price must be greater than 0 when listing is for sale';
  END IF;

  -- Validate optional EU condition
  v_condition := NULLIF(upper(trim(COALESCE(p_condition, ''))), '');
  IF v_condition IS NOT NULL AND v_condition NOT IN ('MT', 'NM', 'EX', 'GD', 'LP', 'PL', 'PO', 'GRADED') THEN
    RAISE EXCEPTION 'Invalid condition: %', p_condition;
  END IF;

  -- Resolve template_id BEFORE anti-spam check so world limits apply accurately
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

  -- World-aware anti-spam, burst, and active slot uniqueness enforcement
  PERFORM public.check_listing_anti_spam(
    v_user_id,
    v_template_id,
    p_slot_id,
    COALESCE(p_is_group, false)
  );

  v_clean_img := NULLIF(trim(COALESCE(p_image_url, '')), '');
  v_clean_thumb := NULLIF(trim(COALESCE(p_thumbnail_url, '')), '');

  -- Pre-populate cover photo from p_images[0] before INSERT so any AFTER INSERT triggers see it
  IF p_images IS NOT NULL AND jsonb_typeof(p_images) = 'array' AND jsonb_array_length(p_images) > 0 THEN
    SELECT
      COALESCE(NULLIF(trim(COALESCE(elem->>'image_url', '')), ''), v_clean_img),
      COALESCE(NULLIF(trim(COALESCE(elem->>'thumbnail_url', '')), ''), v_clean_thumb)
    INTO v_clean_img, v_clean_thumb
    FROM jsonb_array_elements(p_images) WITH ORDINALITY AS t(elem, ord)
    WHERE jsonb_typeof(elem) = 'object'
      AND NULLIF(trim(COALESCE(elem->>'image_url', '')), '') IS NOT NULL
    ORDER BY
      CASE WHEN (elem->>'sort_order') ~ '^-?[0-9]+$' THEN (elem->>'sort_order')::int ELSE (ord - 1)::int END ASC,
      ord ASC
    LIMIT 1;
  END IF;

  BEGIN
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
      condition,
      card_attributes,
      status
    ) VALUES (
      v_user_id,
      p_title,
      p_description,
      p_sticker_number,
      p_collection_name,
      v_clean_img,
      v_clean_thumb,
      p_copy_id,
      p_slot_id,
      v_template_id,
      p_page_number,
      p_page_title,
      p_slot_variant,
      p_global_number,
      COALESCE(p_is_group, false),
      COALESCE(p_group_count, 1),
      p_listing_type,
      p_price,
      v_condition,
      COALESCE(p_card_attributes, '{}'::jsonb),
      'active'
    ) RETURNING id INTO v_listing_id;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'ERR_DUPLICATE_ACTIVE_SLOT'
      USING HINT = 'Ya tienes un anuncio activo para este cromo.';
  END;

  -- Populate listing_images & mirror photo 0 if p_images array was provided
  IF p_images IS NOT NULL AND jsonb_typeof(p_images) = 'array' THEN
    PERFORM public._sync_listing_images(v_listing_id, p_images);
  ELSIF v_clean_img IS NOT NULL THEN
    INSERT INTO public.listing_images (listing_id, image_url, thumbnail_url, role, sort_order)
    VALUES (v_listing_id, v_clean_img, v_clean_thumb, 'front', 0);
  END IF;

  RETURN v_listing_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_trade_listing(
  text, text, text, text, text, bigint, bigint,
  integer, text, text, integer, boolean, integer, text, numeric, text, bigint,
  text, jsonb, jsonb
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_trade_listing(
  text, text, text, text, text, bigint, bigint,
  integer, text, text, integer, boolean, integer, text, numeric, text, bigint,
  text, jsonb, jsonb
) TO authenticated, service_role;

-- 2e. Update publish_duplicate_to_marketplace (+ p_thumbnail_url, p_condition, p_card_attributes, p_images)
DO $$
DECLARE
  v_sig TEXT;
BEGIN
  FOR v_sig IN
    SELECT oid::regprocedure::text
    FROM pg_proc
    WHERE proname = 'publish_duplicate_to_marketplace'
      AND pronamespace = 'public'::regnamespace
  LOOP
    EXECUTE 'DROP FUNCTION IF EXISTS ' || v_sig;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.publish_duplicate_to_marketplace(
  p_copy_id bigint,
  p_slot_id bigint,
  p_title text,
  p_description text DEFAULT NULL::text,
  p_image_url text DEFAULT NULL::text,
  p_listing_type text DEFAULT 'intercambio'::text,
  p_price numeric DEFAULT NULL::numeric,
  p_thumbnail_url text DEFAULT NULL::text,
  p_condition text DEFAULT NULL::text,
  p_card_attributes jsonb DEFAULT NULL::jsonb,
  p_images jsonb DEFAULT NULL::jsonb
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
  v_condition TEXT;
  v_clean_img TEXT;
  v_clean_thumb TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'User must be authenticated';
  END IF;

  IF TRIM(COALESCE(p_title, '')) = '' THEN
    RAISE EXCEPTION 'Title cannot be empty';
  END IF;

  IF p_listing_type NOT IN ('intercambio', 'venta', 'ambos') THEN
    RAISE EXCEPTION 'listing_type must be intercambio, venta, or ambos';
  END IF;

  IF p_listing_type IN ('venta', 'ambos') AND (p_price IS NULL OR p_price <= 0) THEN
    RAISE EXCEPTION 'Price must be greater than 0 when listing is for sale';
  END IF;

  v_condition := NULLIF(upper(trim(COALESCE(p_condition, ''))), '');
  IF v_condition IS NOT NULL AND v_condition NOT IN ('MT', 'NM', 'EX', 'GD', 'LP', 'PL', 'PO', 'GRADED') THEN
    RAISE EXCEPTION 'Invalid condition: %', p_condition;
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

  -- Enforce world-aware anti-spam & active duplicate slot uniqueness
  PERFORM public.check_listing_anti_spam(auth.uid(), v_template_id, p_slot_id, false);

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

  v_clean_img := NULLIF(trim(COALESCE(p_image_url, '')), '');
  v_clean_thumb := NULLIF(trim(COALESCE(p_thumbnail_url, '')), '');

  IF p_images IS NOT NULL AND jsonb_typeof(p_images) = 'array' AND jsonb_array_length(p_images) > 0 THEN
    SELECT
      COALESCE(NULLIF(trim(COALESCE(elem->>'image_url', '')), ''), v_clean_img),
      COALESCE(NULLIF(trim(COALESCE(elem->>'thumbnail_url', '')), ''), v_clean_thumb)
    INTO v_clean_img, v_clean_thumb
    FROM jsonb_array_elements(p_images) WITH ORDINALITY AS t(elem, ord)
    WHERE jsonb_typeof(elem) = 'object'
      AND NULLIF(trim(COALESCE(elem->>'image_url', '')), '') IS NOT NULL
    ORDER BY
      CASE WHEN (elem->>'sort_order') ~ '^-?[0-9]+$' THEN (elem->>'sort_order')::int ELSE (ord - 1)::int END ASC,
      ord ASC
    LIMIT 1;
  END IF;

  BEGIN
    INSERT INTO public.trade_listings (
      user_id,
      title,
      description,
      image_url,
      thumbnail_url,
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
      is_group,
      group_count,
      listing_type,
      price,
      condition,
      card_attributes
    ) VALUES (
      auth.uid(),
      p_title,
      p_description,
      v_clean_img,
      v_clean_thumb,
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
      false,
      1,
      p_listing_type,
      p_price,
      v_condition,
      COALESCE(p_card_attributes, '{}'::jsonb)
    ) RETURNING id INTO v_listing_id;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'ERR_DUPLICATE_ACTIVE_SLOT'
      USING HINT = 'Ya tienes un anuncio activo para este cromo.';
  END;

  IF p_images IS NOT NULL AND jsonb_typeof(p_images) = 'array' THEN
    PERFORM public._sync_listing_images(v_listing_id, p_images);
  ELSIF v_clean_img IS NOT NULL THEN
    INSERT INTO public.listing_images (listing_id, image_url, thumbnail_url, role, sort_order)
    VALUES (v_listing_id, v_clean_img, v_clean_thumb, 'front', 0);
  END IF;

  RETURN v_listing_id;
END;
$$;

REVOKE ALL ON FUNCTION public.publish_duplicate_to_marketplace(
  bigint, bigint, text, text, text, text, numeric, text, text, jsonb, jsonb
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_duplicate_to_marketplace(
  bigint, bigint, text, text, text, text, numeric, text, text, jsonb, jsonb
) TO authenticated, service_role;

-- 2f. Update update_trade_listing (+ p_condition, p_card_attributes, p_images)
DO $$
DECLARE
  v_sig TEXT;
BEGIN
  FOR v_sig IN
    SELECT oid::regprocedure::text
    FROM pg_proc
    WHERE proname = 'update_trade_listing'
      AND pronamespace = 'public'::regnamespace
  LOOP
    EXECUTE 'DROP FUNCTION IF EXISTS ' || v_sig;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.update_trade_listing(
  p_listing_id bigint,
  p_title text,
  p_description text DEFAULT NULL::text,
  p_sticker_number text DEFAULT NULL::text,
  p_collection_name text DEFAULT NULL::text,
  p_image_url text DEFAULT NULL::text,
  p_listing_type text DEFAULT NULL::text,
  p_price numeric DEFAULT NULL::numeric,
  p_thumbnail_url text DEFAULT NULL::text,
  p_condition text DEFAULT NULL::text,
  p_card_attributes jsonb DEFAULT NULL::jsonb,
  p_images jsonb DEFAULT NULL::jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'extensions'
AS $$
DECLARE
  v_user_id UUID;
  v_final_listing_type TEXT;
  v_existing_condition TEXT;
  v_final_condition TEXT;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'User must be authenticated to update a listing';
  END IF;

  SELECT user_id, listing_type, condition
  INTO v_user_id, v_final_listing_type, v_existing_condition
  FROM public.trade_listings
  WHERE id = p_listing_id;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Listing not found';
  END IF;

  IF v_user_id != auth.uid() THEN
    RAISE EXCEPTION 'You can only update your own listings';
  END IF;

  IF p_listing_type IS NOT NULL THEN
    IF p_listing_type NOT IN ('intercambio', 'venta', 'ambos') THEN
      RAISE EXCEPTION 'listing_type must be intercambio, venta, or ambos';
    END IF;
    v_final_listing_type := p_listing_type;
  END IF;

  IF v_final_listing_type IN ('venta', 'ambos') AND (p_price IS NULL OR p_price <= 0) THEN
    RAISE EXCEPTION 'Price must be greater than 0 when listing is for sale';
  END IF;

  -- Condition semantics: NULL preserves existing, '' clears to NULL, valid code sets it
  IF p_condition IS NULL THEN
    v_final_condition := v_existing_condition;
  ELSIF trim(p_condition) = '' THEN
    v_final_condition := NULL;
  ELSE
    v_final_condition := upper(trim(p_condition));
    IF v_final_condition NOT IN ('MT', 'NM', 'EX', 'GD', 'LP', 'PL', 'PO', 'GRADED') THEN
      RAISE EXCEPTION 'Invalid condition: %', p_condition;
    END IF;
  END IF;

  UPDATE public.trade_listings
  SET
    title = p_title,
    description = p_description,
    sticker_number = p_sticker_number,
    collection_name = p_collection_name,
    image_url = CASE
      WHEN p_images IS NOT NULL AND jsonb_typeof(p_images) = 'array' THEN image_url
      ELSE p_image_url
    END,
    thumbnail_url = CASE
      WHEN p_images IS NOT NULL AND jsonb_typeof(p_images) = 'array' THEN thumbnail_url
      ELSE COALESCE(p_thumbnail_url, thumbnail_url)
    END,
    listing_type = v_final_listing_type,
    price = p_price,
    condition = v_final_condition,
    card_attributes = COALESCE(p_card_attributes, card_attributes),
    updated_at = now()
  WHERE id = p_listing_id;

  -- When p_images is provided as JSON array, replace listing_images & mirror photo 0
  IF p_images IS NOT NULL AND jsonb_typeof(p_images) = 'array' THEN
    PERFORM public._sync_listing_images(p_listing_id, p_images);
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.update_trade_listing(
  bigint, text, text, text, text, text, text, numeric, text, text, jsonb, jsonb
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_trade_listing(
  bigint, text, text, text, text, text, text, numeric, text, text, jsonb, jsonb
) TO authenticated, service_role;

-- 2g. One-time QuickEntry duplicate count backfill (heals status='duplicate' AND count=1)
UPDATE public.user_template_progress
SET count = 2
WHERE status = 'duplicate'
  AND count = 1;

-- 2h. Update list_trade_listings_with_collection_filter:
--     - Feed hygiene: soft-demote seller's 4th+ listing posted within last 60 minutes
--       on the default unfiltered feed (all listings stay 100% searchable/filterable)
--     - Live author_is_pro check (expires_at > now())
--     - Appends listing_type, price, condition, card_attributes, images_count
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
  template_id bigint,
  listing_type text,
  price numeric,
  condition text,
  card_attributes jsonb,
  images_count integer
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
  v_is_default_feed BOOLEAN;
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

  -- Soft-demotion only applies to the main unfiltered default feed
  v_is_default_feed := (
    v_clean_search IS NULL
    AND p_slot_id IS NULL
    AND (p_collection_ids IS NULL OR cardinality(p_collection_ids) = 0)
    AND (p_template_ids IS NULL OR cardinality(p_template_ids) = 0)
    AND NOT COALESCE(p_sort_by_distance, false)
  );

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
    (COALESCE(p.is_pro, false) AND (p.pro_expires_at IS NULL OR p.pro_expires_at > now())) AS author_is_pro,
    tl.template_id,
    tl.listing_type,
    tl.price,
    tl.condition,
    tl.card_attributes,
    GREATEST(
      (SELECT COUNT(*)::int FROM public.listing_images li WHERE li.listing_id = tl.id),
      CASE WHEN NULLIF(trim(COALESCE(tl.image_url, '')), '') IS NOT NULL THEN 1 ELSE 0 END
    ) AS images_count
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
    -- Feed hygiene: soft-demote seller's 4th+ listing posted within 60m on main unfiltered feed
    CASE
      WHEN v_is_default_feed
        AND tl.created_at >= now() - INTERVAL '60 minutes'
        AND NOT EXISTS (
          SELECT 1 FROM public.listing_highlights lh3
          WHERE lh3.listing_id = tl.id AND lh3.expires_at > now()
        )
      THEN tl.created_at - (
        GREATEST(0, (
          SELECT COUNT(*)::int
          FROM public.trade_listings tl_r
          WHERE tl_r.user_id = tl.user_id
            AND tl_r.status = 'active'
            AND tl_r.deleted_at IS NULL
            AND tl_r.created_at >= now() - INTERVAL '60 minutes'
            AND (
              tl_r.created_at > tl.created_at
              OR (tl_r.created_at = tl.created_at AND tl_r.id > tl.id)
            )
        ) - 2) * INTERVAL '12 hours'
      )
      ELSE tl.created_at
    END DESC
  LIMIT p_limit
  OFFSET p_offset;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.list_trade_listings_with_collection_filter(
  integer, integer, text, text, boolean, bigint[], text, boolean, bigint, integer, bigint[]
) TO anon, authenticated, service_role;

-- =============================================================================
-- 3. PILLAR 2 — UNIFIED CRÉDITOS, SSV ADS, MATCH BOOST 24H, REWARDS & REFERRALS
-- =============================================================================

-- 3a. Update purchase_highlight_credits (service_role only, clean labels for all sources)
CREATE OR REPLACE FUNCTION public.purchase_highlight_credits(
  p_user_id UUID,
  p_amount INT,
  p_source TEXT,
  p_ls_order_id TEXT DEFAULT NULL
)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_new_balance INT;
BEGIN
  INSERT INTO public.highlight_credit_balances (user_id, balance, updated_at)
  VALUES (p_user_id, p_amount, now())
  ON CONFLICT (user_id) DO UPDATE
    SET
      balance = GREATEST(0, highlight_credit_balances.balance + EXCLUDED.balance),
      updated_at = now()
  RETURNING balance INTO v_new_balance;

  INSERT INTO public.highlight_credit_transactions (
    user_id, amount, balance_after, credit_source, ls_order_id, description
  )
  VALUES (
    p_user_id,
    p_amount,
    v_new_balance,
    p_source,
    p_ls_order_id,
    CASE p_source
      WHEN 'ls_purchase'     THEN 'Compra LemonSqueezy (+' || p_amount || ' créditos)'
      WHEN 'google_play'     THEN 'Compra Google Play (+' || p_amount || ' créditos)'
      WHEN 'stripe_purchase' THEN 'Compra Stripe (+' || p_amount || ' créditos)'
      WHEN 'rewarded_ad'     THEN 'Anuncio recompensado (+' || p_amount || ' créditos)'
      WHEN 'welcome_bonus'   THEN 'Bono de bienvenida (+' || p_amount || ' créditos)'
      WHEN 'trade_reward'    THEN 'Intercambio confirmado (+' || p_amount || ' créditos)'
      WHEN 'referral_bonus'  THEN 'Recompensa por invitación (+' || p_amount || ' créditos)'
      WHEN 'pro_grant'       THEN 'Créditos PRO (+' || p_amount || ' créditos)'
      WHEN 'admin_grant'     THEN 'Ajuste admin (+' || p_amount || ' créditos)'
      WHEN 'refund'          THEN 'Reembolso (+' || p_amount || ' créditos)'
      ELSE p_amount || ' créditos'
    END
  );

  RETURN v_new_balance;
END;
$$;

REVOKE ALL ON FUNCTION public.purchase_highlight_credits(UUID, INT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purchase_highlight_credits(UUID, INT, TEXT, TEXT) TO service_role;

-- 3b. Update admin credit stats & ranking RPCs to include google_play, stripe_purchase & new sources
CREATE OR REPLACE FUNCTION public.admin_stats_credits_obtained(
  p_days INT DEFAULT 7,
  p_since TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE (
  purchase_users      BIGINT,
  purchase_credits    BIGINT,
  reward_users        BIGINT,
  reward_credits      BIGINT,
  admin_grant_users   BIGINT,
  admin_grant_credits BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_since TIMESTAMPTZ;
BEGIN
  IF NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_since IS NULL AND p_days >= 99999 THEN
    v_since := '-infinity'::TIMESTAMPTZ;
  ELSE
    v_since := COALESCE(p_since, NOW() - (p_days || ' days')::INTERVAL);
  END IF;

  RETURN QUERY
  SELECT
    COALESCE((
      SELECT COUNT(DISTINCT hct.user_id)::BIGINT
      FROM public.highlight_credit_transactions hct
      WHERE hct.credit_source IN ('ls_purchase', 'google_play', 'stripe_purchase')
        AND hct.amount > 0
        AND hct.created_at >= v_since
    ), 0)::BIGINT,
    COALESCE((
      SELECT SUM(hct.amount)::BIGINT
      FROM public.highlight_credit_transactions hct
      WHERE hct.credit_source IN ('ls_purchase', 'google_play', 'stripe_purchase')
        AND hct.amount > 0
        AND hct.created_at >= v_since
    ), 0)::BIGINT,
    COALESCE((
      SELECT COUNT(DISTINCT hct.user_id)::BIGINT
      FROM public.highlight_credit_transactions hct
      WHERE hct.credit_source = 'rewarded_ad'
        AND hct.amount > 0
        AND hct.created_at >= v_since
    ), 0)::BIGINT,
    COALESCE((
      SELECT SUM(hct.amount)::BIGINT
      FROM public.highlight_credit_transactions hct
      WHERE hct.credit_source = 'rewarded_ad'
        AND hct.amount > 0
        AND hct.created_at >= v_since
    ), 0)::BIGINT,
    COALESCE((
      SELECT COUNT(DISTINCT hct.user_id)::BIGINT
      FROM public.highlight_credit_transactions hct
      WHERE hct.credit_source IN ('admin_grant', 'pro_grant', 'welcome_bonus', 'trade_reward', 'referral_bonus')
        AND hct.amount > 0
        AND hct.created_at >= v_since
    ), 0)::BIGINT,
    COALESCE((
      SELECT SUM(hct.amount)::BIGINT
      FROM public.highlight_credit_transactions hct
      WHERE hct.credit_source IN ('admin_grant', 'pro_grant', 'welcome_bonus', 'trade_reward', 'referral_bonus')
        AND hct.amount > 0
        AND hct.created_at >= v_since
    ), 0)::BIGINT;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_stats_credits_obtained(INT, TIMESTAMPTZ) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_get_credit_ranking(
  p_limit INT DEFAULT 50
)
RETURNS TABLE (
  user_id UUID,
  nickname TEXT,
  email TEXT,
  purchase_credits BIGINT,
  reward_credits BIGINT,
  admin_credits BIGINT,
  total_credits BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT
    p.id AS user_id,
    COALESCE(p.nickname, 'Unknown')::TEXT AS nickname,
    COALESCE(u.email, 'Unknown')::TEXT AS email,
    COALESCE(SUM(hct.amount) FILTER (WHERE hct.credit_source IN ('ls_purchase', 'google_play', 'stripe_purchase') AND hct.amount > 0), 0)::BIGINT AS purchase_credits,
    COALESCE(SUM(hct.amount) FILTER (WHERE hct.credit_source = 'rewarded_ad' AND hct.amount > 0), 0)::BIGINT AS reward_credits,
    COALESCE(SUM(hct.amount) FILTER (WHERE hct.credit_source IN ('admin_grant', 'pro_grant', 'welcome_bonus', 'trade_reward', 'referral_bonus') AND hct.amount > 0), 0)::BIGINT AS admin_credits,
    COALESCE(SUM(hct.amount) FILTER (WHERE hct.amount > 0), 0)::BIGINT AS total_credits
  FROM public.highlight_credit_transactions hct
  JOIN public.profiles p ON hct.user_id = p.id
  JOIN auth.users u ON p.id = u.id
  WHERE hct.amount > 0
  GROUP BY p.id, p.nickname, u.email
  ORDER BY total_credits DESC
  LIMIT p_limit;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_get_credit_ranking(INT) TO authenticated;

-- 3c. Harden & update earn_rewarded_ad_credits (SSV service_role ONLY, config-driven)
CREATE OR REPLACE FUNCTION public.earn_rewarded_ad_credits(
  p_user_id UUID DEFAULT NULL,
  p_transaction_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id UUID;
  v_cfg JSONB;
  v_credits INT;
  v_daily_cap INT;
  v_cooldown_seconds INT;
  v_max_balance INT;
  v_day_start TIMESTAMPTZ;
  v_current_balance INT;
  v_new_balance INT;
  v_daily_total INT;
BEGIN
  -- Strictly server-side only (admob-ssv-callback via service_role)
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'user_id_required';
  END IF;
  v_user_id := p_user_id;

  -- Load config from pro_config.credit_economy
  SELECT value INTO v_cfg
  FROM public.pro_config
  WHERE key = 'credit_economy';

  v_credits          := COALESCE((v_cfg->>'ad_reward_credits')::int, 15);
  v_daily_cap        := COALESCE((v_cfg->>'ad_daily_cap_credits')::int, 90);
  v_cooldown_seconds := COALESCE((v_cfg->>'ad_cooldown_seconds')::int, 30);
  v_max_balance      := COALESCE((v_cfg->>'max_free_ad_balance')::int, 1000);

  -- SSV idempotency
  IF p_transaction_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.highlight_credit_transactions
      WHERE ssv_transaction_id = p_transaction_id
    ) THEN
      RETURN jsonb_build_object(
        'balance', COALESCE((SELECT balance FROM public.highlight_credit_balances WHERE user_id = v_user_id), 0),
        'granted', 0,
        'duplicate', true
      );
    END IF;
  END IF;

  -- Rate limit (config-driven cooldown, default 30s)
  IF EXISTS (
    SELECT 1 FROM public.highlight_credit_transactions
    WHERE user_id = v_user_id
      AND credit_source = 'rewarded_ad'
      AND created_at > now() - make_interval(secs => v_cooldown_seconds)
  ) THEN
    RAISE EXCEPTION 'rate_limited';
  END IF;

  -- Daily cap in Europe/Madrid timezone (default 90 credits/day)
  v_day_start := date_trunc('day', now() AT TIME ZONE 'Europe/Madrid') AT TIME ZONE 'Europe/Madrid';

  SELECT COALESCE(SUM(amount), 0)::int INTO v_daily_total
  FROM public.highlight_credit_transactions
  WHERE user_id = v_user_id
    AND credit_source = 'rewarded_ad'
    AND amount > 0
    AND created_at >= v_day_start;

  IF v_daily_total >= v_daily_cap THEN
    RAISE EXCEPTION 'daily_limit_reached';
  END IF;

  -- Max free ad wallet cap (default 1000 credits)
  SELECT COALESCE(balance, 0) INTO v_current_balance
  FROM public.highlight_credit_balances
  WHERE user_id = v_user_id;

  IF COALESCE(v_current_balance, 0) >= v_max_balance THEN
    RAISE EXCEPTION 'max_ad_balance_reached';
  END IF;

  -- Clamp grant so daily cap is not exceeded if config changed mid-day
  v_credits := LEAST(v_credits, GREATEST(0, v_daily_cap - v_daily_total));
  IF v_credits <= 0 THEN
    RAISE EXCEPTION 'daily_limit_reached';
  END IF;

  -- Upsert balance
  INSERT INTO public.highlight_credit_balances (user_id, balance, updated_at)
  VALUES (v_user_id, v_credits, now())
  ON CONFLICT (user_id) DO UPDATE
    SET balance    = highlight_credit_balances.balance + v_credits,
        updated_at = now()
  RETURNING balance INTO v_new_balance;

  -- Audit trail
  INSERT INTO public.highlight_credit_transactions (
    user_id, amount, balance_after, credit_source, ssv_transaction_id, description
  ) VALUES (
    v_user_id,
    v_credits,
    v_new_balance,
    'rewarded_ad',
    p_transaction_id,
    'Anuncio recompensado (+' || v_credits || ' créditos)'
  );

  RETURN jsonb_build_object(
    'balance', v_new_balance,
    'granted', v_credits,
    'daily_total', v_daily_total + v_credits,
    'daily_cap', v_daily_cap
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.earn_rewarded_ad_credits(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.earn_rewarded_ad_credits(UUID, TEXT) TO service_role;

-- 3d. Update activate_highlight & activate_highlight_for_user (config costs + spend_highlight)
CREATE OR REPLACE FUNCTION public.activate_highlight(
  p_listing_id BIGINT,
  p_duration TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_caller_id UUID := auth.uid();
  v_listing RECORD;
  v_cfg JSONB;
  v_credits_cost INT;
  v_duration_hrs INT;
  v_current_balance INT;
  v_new_balance INT;
  v_expires_at TIMESTAMPTZ;
  v_highlight_id BIGINT;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  IF p_duration NOT IN ('48_hours', '7_days') THEN
    RAISE EXCEPTION 'invalid_duration';
  END IF;

  SELECT value INTO v_cfg
  FROM public.pro_config
  WHERE key = 'credit_economy';

  v_credits_cost := CASE p_duration
    WHEN '48_hours' THEN COALESCE((v_cfg->>'highlight_48h_credits')::int, 75)
    ELSE COALESCE((v_cfg->>'highlight_7d_credits')::int, 200)
  END;
  v_duration_hrs := CASE p_duration WHEN '48_hours' THEN 48 ELSE 168 END;

  SELECT id, user_id, status, views_count
  INTO v_listing
  FROM public.trade_listings
  WHERE id = p_listing_id;

  IF NOT FOUND THEN RAISE EXCEPTION 'listing_not_found'; END IF;
  IF v_listing.user_id != v_caller_id THEN RAISE EXCEPTION 'not_owner'; END IF;
  IF v_listing.status != 'active' THEN RAISE EXCEPTION 'listing_not_active'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.listing_highlights
    WHERE listing_id = p_listing_id AND expires_at > now()
  ) THEN
    RAISE EXCEPTION 'already_highlighted';
  END IF;

  SELECT balance INTO v_current_balance
  FROM public.highlight_credit_balances
  WHERE user_id = v_caller_id
  FOR UPDATE;

  IF COALESCE(v_current_balance, 0) < v_credits_cost THEN
    RAISE EXCEPTION 'insufficient_credits';
  END IF;

  UPDATE public.highlight_credit_balances
  SET balance = balance - v_credits_cost, updated_at = now()
  WHERE user_id = v_caller_id
  RETURNING balance INTO v_new_balance;

  INSERT INTO public.highlight_credit_transactions (
    user_id, amount, balance_after, credit_source, listing_id, description
  ) VALUES (
    v_caller_id,
    -v_credits_cost,
    v_new_balance,
    'spend_highlight',
    p_listing_id,
    'Anuncio destacado – ' || p_duration
  );

  v_expires_at := now() + (v_duration_hrs || ' hours')::INTERVAL;

  INSERT INTO public.listing_highlights (
    listing_id, user_id, duration, credits_spent,
    starts_at, expires_at, views_at_start
  ) VALUES (
    p_listing_id, v_caller_id, p_duration, v_credits_cost,
    now(), v_expires_at, COALESCE(v_listing.views_count, 0)
  ) RETURNING id INTO v_highlight_id;

  RETURN jsonb_build_object(
    'highlight_id', v_highlight_id,
    'expires_at', v_expires_at,
    'duration', p_duration,
    'credits_spent', v_credits_cost,
    'credits_remaining', v_new_balance
  );
END;
$$;

REVOKE ALL ON FUNCTION public.activate_highlight(BIGINT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.activate_highlight(BIGINT, TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.activate_highlight_for_user(
  p_user_id UUID,
  p_listing_id BIGINT,
  p_duration TEXT,
  p_ls_order_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_listing RECORD;
  v_cfg JSONB;
  v_credits_cost INT;
  v_duration_hrs INT;
  v_current_balance INT;
  v_new_balance INT;
  v_expires_at TIMESTAMPTZ;
  v_highlight_id BIGINT;
BEGIN
  IF p_duration NOT IN ('48_hours', '7_days') THEN
    RAISE EXCEPTION 'invalid_duration';
  END IF;

  SELECT value INTO v_cfg
  FROM public.pro_config
  WHERE key = 'credit_economy';

  v_credits_cost := CASE p_duration
    WHEN '48_hours' THEN COALESCE((v_cfg->>'highlight_48h_credits')::int, 75)
    ELSE COALESCE((v_cfg->>'highlight_7d_credits')::int, 200)
  END;
  v_duration_hrs := CASE p_duration WHEN '48_hours' THEN 48 ELSE 168 END;

  SELECT id, user_id, status, views_count
  INTO v_listing
  FROM public.trade_listings
  WHERE id = p_listing_id;

  IF NOT FOUND THEN RAISE EXCEPTION 'listing_not_found'; END IF;
  IF v_listing.user_id != p_user_id THEN RAISE EXCEPTION 'not_owner'; END IF;
  IF v_listing.status != 'active' THEN RAISE EXCEPTION 'listing_not_active'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.listing_highlights
    WHERE listing_id = p_listing_id AND expires_at > now()
  ) THEN
    RAISE EXCEPTION 'already_highlighted';
  END IF;

  SELECT balance INTO v_current_balance
  FROM public.highlight_credit_balances
  WHERE user_id = p_user_id
  FOR UPDATE;

  IF COALESCE(v_current_balance, 0) < v_credits_cost THEN
    RAISE EXCEPTION 'insufficient_credits';
  END IF;

  UPDATE public.highlight_credit_balances
  SET balance = balance - v_credits_cost, updated_at = now()
  WHERE user_id = p_user_id
  RETURNING balance INTO v_new_balance;

  INSERT INTO public.highlight_credit_transactions (
    user_id, amount, balance_after, credit_source, ls_order_id, listing_id, description
  ) VALUES (
    p_user_id,
    -v_credits_cost,
    v_new_balance,
    'spend_highlight',
    p_ls_order_id,
    p_listing_id,
    'Anuncio destacado vía compra – ' || p_duration
  );

  v_expires_at := now() + (v_duration_hrs || ' hours')::INTERVAL;

  INSERT INTO public.listing_highlights (
    listing_id, user_id, duration, credits_spent,
    starts_at, expires_at, views_at_start, ls_order_id
  ) VALUES (
    p_listing_id, p_user_id, p_duration, v_credits_cost,
    now(), v_expires_at, COALESCE(v_listing.views_count, 0), p_ls_order_id
  ) RETURNING id INTO v_highlight_id;

  RETURN jsonb_build_object(
    'highlight_id', v_highlight_id,
    'expires_at', v_expires_at,
    'duration', p_duration,
    'credits_spent', v_credits_cost,
    'credits_remaining', v_new_balance
  );
END;
$$;

REVOKE ALL ON FUNCTION public.activate_highlight_for_user(UUID, BIGINT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_highlight_for_user(UUID, BIGINT, TEXT, TEXT) TO service_role;

-- 3e. Match Boost 24h (30 cr): profiles.match_boost_expires_at, match_boosts table, activate_match_boost()
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS match_boost_expires_at TIMESTAMPTZ;

COMMENT ON COLUMN public.profiles.match_boost_expires_at
  IS 'Timestamp until which the user''s profile is boosted in Match results (24h Match Boost).';

CREATE TABLE IF NOT EXISTS public.match_boosts (
  id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  credits_spent INT NOT NULL,
  starts_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at    TIMESTAMPTZ NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_match_boosts_user_expires
  ON public.match_boosts (user_id, expires_at DESC);

ALTER TABLE public.match_boosts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can read own match boosts" ON public.match_boosts;
CREATE POLICY "Users can read own match boosts"
  ON public.match_boosts FOR SELECT
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.activate_match_boost()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_cost INT;
  v_current_balance INT;
  v_new_balance INT;
  v_current_expires TIMESTAMPTZ;
  v_new_expires TIMESTAMPTZ;
  v_boost_id BIGINT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT COALESCE((value->>'match_boost_24h_credits')::int, 30)
  INTO v_cost
  FROM public.pro_config
  WHERE key = 'credit_economy';
  v_cost := COALESCE(v_cost, 30);

  SELECT balance INTO v_current_balance
  FROM public.highlight_credit_balances
  WHERE user_id = v_user_id
  FOR UPDATE;

  IF COALESCE(v_current_balance, 0) < v_cost THEN
    RAISE EXCEPTION 'insufficient_credits';
  END IF;

  UPDATE public.highlight_credit_balances
  SET balance = balance - v_cost, updated_at = now()
  WHERE user_id = v_user_id
  RETURNING balance INTO v_new_balance;

  INSERT INTO public.highlight_credit_transactions (
    user_id, amount, balance_after, credit_source, description
  ) VALUES (
    v_user_id,
    -v_cost,
    v_new_balance,
    'spend_match_boost',
    'Impulso Match 24h (-' || v_cost || ' créditos)'
  );

  SELECT match_boost_expires_at INTO v_current_expires
  FROM public.profiles
  WHERE id = v_user_id
  FOR UPDATE;

  v_new_expires := GREATEST(COALESCE(v_current_expires, now()), now()) + INTERVAL '24 hours';

  UPDATE public.profiles
  SET match_boost_expires_at = v_new_expires
  WHERE id = v_user_id;

  INSERT INTO public.match_boosts (user_id, credits_spent, starts_at, expires_at)
  VALUES (v_user_id, v_cost, now(), v_new_expires)
  RETURNING id INTO v_boost_id;

  RETURN jsonb_build_object(
    'boost_id', v_boost_id,
    'expires_at', v_new_expires,
    'credits_spent', v_cost,
    'credits_remaining', v_new_balance
  );
END;
$$;

REVOKE ALL ON FUNCTION public.activate_match_boost() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.activate_match_boost() TO authenticated, service_role;

-- 3f. Update find_users_with_duplicate_slot & find_mutual_traders (+ is_match_boosted, prioritize boosted)
--     Preserves all index-only scan optimizations from 20261217163000_optimize_trade_matching_rpcs.sql!
DROP FUNCTION IF EXISTS public.find_users_with_duplicate_slot(bigint, bigint);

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
  distance_km double precision,
  is_match_boosted boolean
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

  SELECT template_id INTO v_template_id
  FROM user_template_copies
  WHERE id = p_copy_id AND user_id = v_user_id;

  IF v_template_id IS NULL THEN
    RETURN;
  END IF;

  SELECT p.country_code, pc.lat, pc.lon
  INTO v_my_country, v_my_lat, v_my_lon
  FROM profiles p
  LEFT JOIN postal_codes pc ON pc.postcode = p.postcode AND pc.country = p.country_code
  WHERE p.id = v_user_id;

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
      p.country_code,
      (p.match_boost_expires_at IS NOT NULL AND p.match_boost_expires_at > now()) AS is_boosted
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
    END AS distance_km,
    ou.is_boosted AS is_match_boosted
  FROM other_users ou
  LEFT JOIN ov_them_to_me t2m ON t2m.their_user_id = ou.their_user_id
  LEFT JOIN ov_me_to_them m2t ON m2t.their_user_id = ou.their_user_id
  LEFT JOIN postal_codes pc ON pc.country = ou.country_code AND pc.postcode = ou.postcode
  ORDER BY
    ou.is_boosted DESC,
    (COALESCE(t2m.cnt, 0) + COALESCE(m2t.cnt, 0)) DESC,
    COALESCE(m2t.cnt, 0) DESC,
    ou.nickname ASC;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.find_users_with_duplicate_slot(bigint, bigint) TO authenticated, anon, service_role;

DROP FUNCTION IF EXISTS public.find_mutual_traders(uuid, integer, text, text, text, integer, double precision, double precision, double precision, text, integer, integer);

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
  avatar_url text,
  is_match_boosted boolean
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
      (p.match_boost_expires_at IS NOT NULL AND p.match_boost_expires_at > now()) AS is_boosted,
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
      f.is_boosted,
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
    s.user_avatar_url,
    s.is_boosted
  FROM scored s
  ORDER BY
    s.is_boosted DESC,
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

GRANT EXECUTE ON FUNCTION public.find_mutual_traders(
  uuid, integer, text, text, text, integer, double precision, double precision, double precision, text, integer, integer
) TO authenticated, anon, service_role;

-- 3g. Onboarding Welcome Bonus (+25 cr) & Referrals (+50 cr each)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS welcome_bonus_claimed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS referral_code TEXT,
  ADD COLUMN IF NOT EXISTS referred_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_referral_code_unique
  ON public.profiles (referral_code)
  WHERE referral_code IS NOT NULL;

-- Deterministic collision-safe 8-char uppercase alphanumeric referral code generator
-- Uses readable alphabet without ambiguous 0/O/1/I characters
CREATE OR REPLACE FUNCTION public.generate_referral_code(p_user_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_alphabet CONSTANT TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_attempt INT := 0;
  v_bytes BYTEA;
  v_code TEXT;
  v_idx INT;
  i INT;
BEGIN
  LOOP
    v_bytes := decode(md5(p_user_id::text || ':cc_ref:' || v_attempt::text), 'hex');
    v_code := '';
    FOR i IN 0..7 LOOP
      v_idx := (get_byte(v_bytes, i) % 32) + 1;
      v_code := v_code || substr(v_alphabet, v_idx, 1);
    END LOOP;

    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM public.profiles WHERE referral_code = v_code AND id <> p_user_id
    );
    v_attempt := v_attempt + 1;
  END LOOP;

  RETURN v_code;
END;
$$;

REVOKE ALL ON FUNCTION public.generate_referral_code(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.generate_referral_code(UUID) TO service_role;

-- Backfill referral_code for all existing profiles
UPDATE public.profiles p
SET referral_code = public.generate_referral_code(p.id)
WHERE p.referral_code IS NULL;

-- Trigger to auto-assign referral_code on new profile inserts
CREATE OR REPLACE FUNCTION public.trg_fn_profiles_set_referral_code()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.referral_code IS NULL OR trim(NEW.referral_code) = '' THEN
    NEW.referral_code := public.generate_referral_code(NEW.id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_set_referral_code ON public.profiles;
CREATE TRIGGER trg_profiles_set_referral_code
  BEFORE INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_fn_profiles_set_referral_code();

-- Backfill welcome_bonus_claimed_at for EXISTING users who ALREADY have a valid
-- non-default postcode AND >= 1 album copy (avoids retroactive credit blast while
-- letting new signups & incomplete users claim +25 cr upon completing onboarding)
UPDATE public.profiles p
SET welcome_bonus_claimed_at = COALESCE(p.created_at, now())
WHERE p.welcome_bonus_claimed_at IS NULL
  AND p.postcode IS NOT NULL
  AND trim(p.postcode) <> ''
  AND p.postcode <> '28001'
  AND EXISTS (
    SELECT 1 FROM public.user_template_copies utc WHERE utc.user_id = p.id
  );

-- referrals table + RLS
CREATE TABLE IF NOT EXISTS public.referrals (
  id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  referrer_id       UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  referred_id       UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  referral_code     TEXT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'rewarded', 'rejected')),
  device_id         TEXT,
  rejection_reason  TEXT,
  rewarded_at       TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT referrals_no_self_referral CHECK (referrer_id <> referred_id),
  CONSTRAINT referrals_unique_referred UNIQUE (referred_id)
);

CREATE INDEX IF NOT EXISTS idx_referrals_referrer_status
  ON public.referrals (referrer_id, status);

ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own referrals" ON public.referrals;
CREATE POLICY "Users can view own referrals"
  ON public.referrals FOR SELECT
  USING (auth.uid() = referrer_id OR auth.uid() = referred_id);

-- Core idempotent onboarding reward engine (welcome +25 cr + referral +50 cr each)
CREATE OR REPLACE FUNCTION public.check_and_grant_onboarding_rewards(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_profile RECORD;
  v_cfg JSONB;
  v_welcome_credits INT;
  v_referral_credits INT;
  v_ref RECORD;
  v_shared_device BOOLEAN := false;
  v_welcome_granted BOOLEAN := false;
  v_referral_rewarded BOOLEAN := false;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN jsonb_build_object('welcome_granted', false, 'referral_rewarded', false);
  END IF;

  -- Serialize per-user onboarding check to prevent concurrent trigger double-grants
  PERFORM pg_advisory_xact_lock(hashtext('onboarding_reward:' || p_user_id::text));

  SELECT id, postcode, welcome_bonus_claimed_at, deleted_at, is_suspended
  INTO v_profile
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND
     OR v_profile.deleted_at IS NOT NULL
     OR COALESCE(v_profile.is_suspended, false) = true
     OR v_profile.welcome_bonus_claimed_at IS NOT NULL THEN
    RETURN jsonb_build_object('welcome_granted', false, 'referral_rewarded', false);
  END IF;

  -- Must have valid non-default postcode
  IF v_profile.postcode IS NULL OR trim(v_profile.postcode) = '' OR v_profile.postcode = '28001' THEN
    RETURN jsonb_build_object('welcome_granted', false, 'referral_rewarded', false);
  END IF;

  -- Must have at least 1 collection copy
  IF NOT EXISTS (
    SELECT 1 FROM public.user_template_copies utc WHERE utc.user_id = p_user_id
  ) THEN
    RETURN jsonb_build_object('welcome_granted', false, 'referral_rewarded', false);
  END IF;

  SELECT value INTO v_cfg
  FROM public.pro_config
  WHERE key = 'credit_economy';

  v_welcome_credits  := COALESCE((v_cfg->>'welcome_bonus_credits')::int, 25);
  v_referral_credits := COALESCE((v_cfg->>'referral_bonus_credits')::int, 50);

  -- 1. Mark claimed & grant welcome bonus (+25 cr)
  UPDATE public.profiles
  SET welcome_bonus_claimed_at = now()
  WHERE id = p_user_id
    AND welcome_bonus_claimed_at IS NULL;

  IF FOUND THEN
    PERFORM public.purchase_highlight_credits(
      p_user_id,
      v_welcome_credits,
      'welcome_bonus',
      'welcome_' || p_user_id::text
    );
    v_welcome_granted := true;
  END IF;

  -- 2. Check pending referral & grant +50 cr to BOTH referrer & referred
  SELECT * INTO v_ref
  FROM public.referrals
  WHERE referred_id = p_user_id
    AND status = 'pending'
  FOR UPDATE;

  IF FOUND THEN
    IF v_ref.referrer_id = p_user_id THEN
      UPDATE public.referrals
      SET status = 'rejected', rejection_reason = 'self_referral'
      WHERE id = v_ref.id;
    ELSE
      -- Anti-farming: verify no shared device fingerprint between referrer and referred
      SELECT EXISTS (
        SELECT 1
        FROM public.device_fingerprints df1
        JOIN public.device_fingerprints df2
          ON df1.fingerprint_hash = df2.fingerprint_hash
        WHERE df1.profile_id = v_ref.referrer_id
          AND df2.profile_id = p_user_id
      ) OR (
        v_ref.device_id IS NOT NULL AND EXISTS (
          SELECT 1
          FROM public.device_fingerprints df
          WHERE df.profile_id = v_ref.referrer_id
            AND df.fingerprint_hash = v_ref.device_id
        )
      ) OR (
        v_ref.device_id IS NOT NULL AND EXISTS (
          SELECT 1
          FROM public.pro_trial_claims ptc
          WHERE ptc.user_id = v_ref.referrer_id
            AND ptc.device_id = v_ref.device_id
        )
      ) INTO v_shared_device;

      IF v_shared_device THEN
        UPDATE public.referrals
        SET status = 'rejected', rejection_reason = 'shared_device'
        WHERE id = v_ref.id;
      ELSE
        UPDATE public.referrals
        SET status = 'rewarded', rewarded_at = now()
        WHERE id = v_ref.id;

        PERFORM public.purchase_highlight_credits(
          v_ref.referrer_id,
          v_referral_credits,
          'referral_bonus',
          'ref_referrer_' || v_ref.id::text
        );
        PERFORM public.purchase_highlight_credits(
          p_user_id,
          v_referral_credits,
          'referral_bonus',
          'ref_referred_' || v_ref.id::text
        );
        v_referral_rewarded := true;
      END IF;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'welcome_granted', v_welcome_granted,
    'referral_rewarded', v_referral_rewarded
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_and_grant_onboarding_rewards(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_and_grant_onboarding_rewards(UUID) TO service_role;

-- Triggers to evaluate onboarding rewards automatically on postcode completion or first album copy
CREATE OR REPLACE FUNCTION public.trg_fn_check_onboarding_on_copy()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  PERFORM public.check_and_grant_onboarding_rewards(NEW.user_id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_onboarding_rewards_on_copy ON public.user_template_copies;
CREATE TRIGGER trg_check_onboarding_rewards_on_copy
  AFTER INSERT ON public.user_template_copies
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_fn_check_onboarding_on_copy();

CREATE OR REPLACE FUNCTION public.trg_fn_check_onboarding_on_postcode()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  PERFORM public.check_and_grant_onboarding_rewards(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_check_onboarding_rewards_on_postcode ON public.profiles;
CREATE TRIGGER trg_check_onboarding_rewards_on_postcode
  AFTER UPDATE OF postcode ON public.profiles
  FOR EACH ROW
  WHEN (NEW.postcode IS DISTINCT FROM OLD.postcode AND NEW.welcome_bonus_claimed_at IS NULL)
  EXECUTE FUNCTION public.trg_fn_check_onboarding_on_postcode();

-- RPC: register_referral(p_referral_code TEXT, p_device_id TEXT DEFAULT NULL)
CREATE OR REPLACE FUNCTION public.register_referral(
  p_referral_code TEXT,
  p_device_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_code TEXT;
  v_referrer_id UUID;
  v_clean_device TEXT;
  v_claimed_at TIMESTAMPTZ;
  v_existing_ref_by UUID;
  v_shared_device BOOLEAN := false;
  v_final_status TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  v_code := upper(trim(COALESCE(p_referral_code, '')));
  IF v_code = '' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_code');
  END IF;

  SELECT welcome_bonus_claimed_at, referred_by
  INTO v_claimed_at, v_existing_ref_by
  FROM public.profiles
  WHERE id = v_user_id;

  IF v_existing_ref_by IS NOT NULL OR EXISTS (
    SELECT 1 FROM public.referrals WHERE referred_id = v_user_id
  ) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_referred');
  END IF;

  IF v_claimed_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'already_onboarded');
  END IF;

  SELECT id INTO v_referrer_id
  FROM public.profiles
  WHERE referral_code = v_code
    AND deleted_at IS NULL
    AND COALESCE(is_suspended, false) = false
  LIMIT 1;

  IF v_referrer_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'code_not_found');
  END IF;

  IF v_referrer_id = v_user_id THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'self_referral');
  END IF;

  v_clean_device := NULLIF(trim(COALESCE(p_device_id, '')), '');

  -- Check device sharing upfront
  SELECT EXISTS (
    SELECT 1
    FROM public.device_fingerprints df1
    JOIN public.device_fingerprints df2
      ON df1.fingerprint_hash = df2.fingerprint_hash
    WHERE df1.profile_id = v_referrer_id
      AND df2.profile_id = v_user_id
  ) OR (
    v_clean_device IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.device_fingerprints df
      WHERE df.profile_id = v_referrer_id AND df.fingerprint_hash = v_clean_device
    )
  ) INTO v_shared_device;

  IF v_shared_device THEN
    INSERT INTO public.referrals (referrer_id, referred_id, referral_code, status, device_id, rejection_reason)
    VALUES (v_referrer_id, v_user_id, v_code, 'rejected', v_clean_device, 'shared_device')
    ON CONFLICT (referred_id) DO NOTHING;

    RETURN jsonb_build_object('ok', false, 'reason', 'shared_device');
  END IF;

  INSERT INTO public.referrals (referrer_id, referred_id, referral_code, status, device_id)
  VALUES (v_referrer_id, v_user_id, v_code, 'pending', v_clean_device)
  ON CONFLICT (referred_id) DO NOTHING;

  UPDATE public.profiles
  SET referred_by = v_referrer_id
  WHERE id = v_user_id
    AND referred_by IS NULL;

  -- If user already has postcode + 1st copy, grant immediately
  PERFORM public.check_and_grant_onboarding_rewards(v_user_id);

  SELECT status INTO v_final_status
  FROM public.referrals
  WHERE referred_id = v_user_id;

  RETURN jsonb_build_object(
    'ok', true,
    'referrer_id', v_referrer_id,
    'status', COALESCE(v_final_status, 'pending')
  );
END;
$$;

REVOKE ALL ON FUNCTION public.register_referral(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_referral(TEXT, TEXT) TO authenticated, service_role;

-- 3h. Mutual Trade Bonus (+10 cr, max 3/week, >=7-day account) inside confirm_trade()
CREATE OR REPLACE FUNCTION public.confirm_trade(
  p_confirmation_id BIGINT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_caller_id UUID;
  v_requester_id UUID;
  v_listing_id BIGINT;
  v_sticker_count INT;
  v_note TEXT;
  v_row_updated INT;
  v_cfg JSONB;
  v_trade_credits INT;
  v_trade_weekly_max INT;
  v_participant_id UUID;
  v_acct_created TIMESTAMPTZ;
  v_weekly_count INT;
  v_tx_key TEXT;
  v_new_balance INT;
BEGIN
  -- 1. Get authenticated user ID
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- 2. Find and update the pending confirmation
  UPDATE public.trade_confirmations
  SET
    status = 'confirmed',
    confirmed_at = now()
  WHERE id = p_confirmation_id
    AND confirmer_id = v_caller_id
    AND status = 'pending'
  RETURNING requester_id, listing_id, sticker_count, note
  INTO v_requester_id, v_listing_id, v_sticker_count, v_note;

  GET DIAGNOSTICS v_row_updated = ROW_COUNT;
  IF v_row_updated = 0 THEN
    RAISE EXCEPTION 'No pending confirmation found or you are not authorized to confirm it';
  END IF;

  -- 3. Increment completed_trades on BOTH users
  UPDATE public.profiles
  SET completed_trades = completed_trades + 1
  WHERE id IN (v_requester_id, v_caller_id);

  -- 4. Recalculate trade_reputation_tier for both users
  UPDATE public.profiles
  SET trade_reputation_tier = CASE
    WHEN completed_trades >= 50 THEN 'leyenda'
    WHEN completed_trades >= 25 THEN 'veterano'
    WHEN completed_trades >= 10 THEN 'experto'
    WHEN completed_trades >= 3  THEN 'coleccionista'
    ELSE 'novato'
  END
  WHERE id IN (v_requester_id, v_caller_id);

  -- 5. Update user badge progress for 'trader' category
  PERFORM public.increment_badge_progress(v_requester_id, 'trader');
  PERFORM public.increment_badge_progress(v_caller_id, 'trader');

  -- 6. Insert notification for requester
  INSERT INTO public.notifications (
    user_id, kind, listing_id, actor_id, created_at, payload
  )
  VALUES (
    v_requester_id,
    'trade_confirmed',
    v_listing_id,
    v_caller_id,
    now(),
    jsonb_build_object(
      'sticker_count', v_sticker_count,
      'note', v_note,
      'confirmation_id', p_confirmation_id
    )
  );

  -- 7. Mutual Trade Credit Bonus (+10 cr, max 3/week, account >= 7 days old, idempotent per trade)
  SELECT value INTO v_cfg
  FROM public.pro_config
  WHERE key = 'credit_economy';

  v_trade_credits    := COALESCE((v_cfg->>'trade_reward_credits')::int, 10);
  v_trade_weekly_max := COALESCE((v_cfg->>'trade_reward_weekly_max')::int, 3);

  IF v_trade_credits > 0 AND v_trade_weekly_max > 0 THEN
    FOREACH v_participant_id IN ARRAY ARRAY[v_requester_id, v_caller_id]
    LOOP
      SELECT COALESCE(p.created_at, u.created_at)
      INTO v_acct_created
      FROM public.profiles p
      LEFT JOIN auth.users u ON u.id = p.id
      WHERE p.id = v_participant_id;

      IF v_acct_created IS NOT NULL AND v_acct_created <= now() - INTERVAL '7 days' THEN
        v_tx_key := 'trade_confirm_' || p_confirmation_id::text || '_' || v_participant_id::text;

        IF NOT EXISTS (
          SELECT 1
          FROM public.highlight_credit_transactions hct
          WHERE hct.user_id = v_participant_id
            AND hct.credit_source = 'trade_reward'
            AND hct.ls_order_id = v_tx_key
        ) THEN
          SELECT COUNT(*)::int INTO v_weekly_count
          FROM public.highlight_credit_transactions hct
          WHERE hct.user_id = v_participant_id
            AND hct.credit_source = 'trade_reward'
            AND hct.amount > 0
            AND hct.created_at >= now() - INTERVAL '7 days';

          IF v_weekly_count < v_trade_weekly_max THEN
            INSERT INTO public.highlight_credit_balances (user_id, balance, updated_at)
            VALUES (v_participant_id, v_trade_credits, now())
            ON CONFLICT (user_id) DO UPDATE
              SET balance = highlight_credit_balances.balance + v_trade_credits,
                  updated_at = now()
            RETURNING balance INTO v_new_balance;

            INSERT INTO public.highlight_credit_transactions (
              user_id, amount, balance_after, credit_source, ls_order_id, listing_id, description
            ) VALUES (
              v_participant_id,
              v_trade_credits,
              v_new_balance,
              'trade_reward',
              v_tx_key,
              v_listing_id,
              'Intercambio confirmado (+' || v_trade_credits || ' créditos)'
            );
          END IF;
        END IF;
      END IF;
    END LOOP;
  END IF;

  RETURN TRUE;
END;
$$;

-- 3i. Read-only Wallet RPC: get_my_credit_wallet() — single fast round-trip for Credits UI
CREATE OR REPLACE FUNCTION public.get_my_credit_wallet()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_is_pro BOOLEAN;
  v_balance INT;
  v_profile RECORD;
  v_ref_code TEXT;
  v_ref_count INT;
  v_ref_pending INT;
  v_ref_credits INT;
  v_ad_today INT;
  v_day_start TIMESTAMPTZ;
  v_econ JSONB;
  v_packs JSONB;
  v_recent_txs JSONB;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  v_is_pro := public.is_user_pro(v_user_id);
  v_day_start := date_trunc('day', now() AT TIME ZONE 'Europe/Madrid') AT TIME ZONE 'Europe/Madrid';

  SELECT value INTO v_econ FROM public.pro_config WHERE key = 'credit_economy';
  SELECT value INTO v_packs FROM public.pro_config WHERE key = 'credit_packs_config';

  SELECT
    pro_expires_at,
    match_boost_expires_at,
    welcome_bonus_claimed_at,
    referral_code
  INTO v_profile
  FROM public.profiles
  WHERE id = v_user_id;

  v_ref_code := v_profile.referral_code;
  IF v_ref_code IS NULL OR trim(v_ref_code) = '' THEN
    v_ref_code := public.generate_referral_code(v_user_id);
    UPDATE public.profiles SET referral_code = v_ref_code WHERE id = v_user_id;
  END IF;

  SELECT COALESCE(balance, 0) INTO v_balance
  FROM public.highlight_credit_balances
  WHERE user_id = v_user_id;
  v_balance := COALESCE(v_balance, 0);

  SELECT
    COUNT(*) FILTER (WHERE status = 'rewarded')::int,
    COUNT(*) FILTER (WHERE status = 'pending')::int
  INTO v_ref_count, v_ref_pending
  FROM public.referrals
  WHERE referrer_id = v_user_id;

  SELECT COALESCE(SUM(amount), 0)::int INTO v_ref_credits
  FROM public.highlight_credit_transactions
  WHERE user_id = v_user_id
    AND credit_source = 'referral_bonus'
    AND amount > 0;

  SELECT COALESCE(SUM(amount), 0)::int INTO v_ad_today
  FROM public.highlight_credit_transactions
  WHERE user_id = v_user_id
    AND credit_source = 'rewarded_ad'
    AND amount > 0
    AND created_at >= v_day_start;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', tx.id,
        'amount', tx.amount,
        'balance_after', tx.balance_after,
        'credit_source', tx.credit_source,
        'listing_id', tx.listing_id,
        'description', tx.description,
        'created_at', tx.created_at
      )
      ORDER BY tx.created_at DESC, tx.id DESC
    ),
    '[]'::jsonb
  ) INTO v_recent_txs
  FROM (
    SELECT id, amount, balance_after, credit_source, listing_id, description, created_at
    FROM public.highlight_credit_transactions
    WHERE user_id = v_user_id
    ORDER BY created_at DESC, id DESC
    LIMIT 20
  ) tx;

  RETURN jsonb_build_object(
    'balance', v_balance,
    'is_pro', v_is_pro,
    'pro_expires_at', CASE WHEN v_is_pro THEN v_profile.pro_expires_at ELSE NULL END,
    'match_boost_expires_at', v_profile.match_boost_expires_at,
    'is_match_boosted', (v_profile.match_boost_expires_at IS NOT NULL AND v_profile.match_boost_expires_at > now()),
    'welcome_bonus_claimed', (v_profile.welcome_bonus_claimed_at IS NOT NULL),
    'referral_code', v_ref_code,
    'referral_count', COALESCE(v_ref_count, 0),
    'referral_pending_count', COALESCE(v_ref_pending, 0),
    'referral_credits_earned', COALESCE(v_ref_credits, 0),
    'ad_credits_today', COALESCE(v_ad_today, 0),
    'ad_daily_cap', COALESCE((v_econ->>'ad_daily_cap_credits')::int, 90),
    'config', COALESCE(v_econ, '{}'::jsonb),
    'packs_config', COALESCE(v_packs, '{}'::jsonb),
    'recent_transactions', v_recent_txs
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_credit_wallet() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_credit_wallet() TO authenticated, service_role;

-- 3j. Harden activate_pro_trial against Web 200-credit trial farming
ALTER TABLE public.pro_trial_claims
  ADD COLUMN IF NOT EXISTS ip_hash TEXT,
  ADD COLUMN IF NOT EXISTS platform TEXT DEFAULT 'unknown';

CREATE INDEX IF NOT EXISTS idx_pro_trial_claims_ip_recent
  ON public.pro_trial_claims (ip_hash, claimed_at DESC)
  WHERE ip_hash IS NOT NULL;

CREATE OR REPLACE FUNCTION public.activate_pro_trial(p_device_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_email_confirmed_at TIMESTAMPTZ;
  v_profile RECORD;
  v_is_native_android BOOLEAN := false;
  v_headers JSONB;
  v_raw_ip TEXT;
  v_ip_hash TEXT;
  v_recent_ip_claims INT := 0;
  v_trial_days INT;
  v_patron_bonus INT;
  v_total_days INT;
  v_expires_at TIMESTAMPTZ;
  v_sub_id UUID;
  v_trial_credits INT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  IF length(trim(COALESCE(p_device_id, ''))) < 8 THEN
    RAISE EXCEPTION 'invalid_device_id';
  END IF;

  -- Require verified email to prevent burner-account farming
  SELECT email_confirmed_at INTO v_email_confirmed_at
  FROM auth.users
  WHERE id = v_user_id;

  IF v_email_confirmed_at IS NULL THEN
    RAISE EXCEPTION 'email_not_verified';
  END IF;

  SELECT is_patron, is_flagged, is_suspended, postcode
  INTO v_profile
  FROM public.profiles
  WHERE id = v_user_id;

  IF COALESCE(v_profile.is_flagged, false) OR COALESCE(v_profile.is_suspended, false) THEN
    RAISE EXCEPTION 'trial_not_eligible';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.pro_subscriptions
    WHERE user_id = v_user_id AND status IN ('trial', 'active') AND expires_at > now()
  ) THEN
    RAISE EXCEPTION 'already_pro';
  END IF;

  IF EXISTS (SELECT 1 FROM public.pro_trial_claims WHERE user_id = v_user_id) THEN
    RAISE EXCEPTION 'trial_already_claimed_user';
  END IF;

  IF EXISTS (SELECT 1 FROM public.pro_trial_claims WHERE device_id = p_device_id) THEN
    RAISE EXCEPTION 'trial_already_claimed_device';
  END IF;

  -- Cross-check device_fingerprints so alternate accounts on the same hardware device cannot farm trials
  IF EXISTS (
    SELECT 1
    FROM public.device_fingerprints df_me
    JOIN public.device_fingerprints df_other
      ON df_other.fingerprint_hash = df_me.fingerprint_hash
     AND df_other.profile_id <> v_user_id
    JOIN public.pro_trial_claims ptc
      ON ptc.user_id = df_other.profile_id
    WHERE df_me.profile_id = v_user_id
  ) OR EXISTS (
    SELECT 1
    FROM public.device_fingerprints df_match
    JOIN public.pro_trial_claims ptc
      ON ptc.user_id = df_match.profile_id
    WHERE df_match.fingerprint_hash = p_device_id
      AND df_match.profile_id <> v_user_id
  ) THEN
    RAISE EXCEPTION 'trial_already_claimed_device';
  END IF;

  -- Detect whether user has a registered native Android fingerprint
  SELECT EXISTS (
    SELECT 1 FROM public.device_fingerprints
    WHERE profile_id = v_user_id AND platform = 'android'
  ) INTO v_is_native_android;

  -- Extract client IP hash from PostgREST request headers (safely guarded)
  BEGIN
    v_headers := NULLIF(current_setting('request.headers', true), '')::jsonb;
    v_raw_ip := COALESCE(
      NULLIF(trim(v_headers->>'cf-connecting-ip'), ''),
      NULLIF(trim(split_part(COALESCE(v_headers->>'x-forwarded-for', ''), ',', 1)), ''),
      NULLIF(trim(v_headers->>'x-real-ip'), '')
    );
    IF v_raw_ip IS NOT NULL THEN
      v_ip_hash := md5(v_raw_ip || ':cc_pro_trial_v1');
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_ip_hash := NULL;
  END;

  -- Extra anti-farming guards for Web callers (native Android uses hardware DeviceFingerprintPlugin)
  IF NOT v_is_native_android THEN
    IF v_profile.postcode IS NULL OR trim(v_profile.postcode) = '' OR v_profile.postcode = '28001' THEN
      RAISE EXCEPTION 'profile_incomplete_for_trial';
    END IF;

    IF v_ip_hash IS NOT NULL THEN
      SELECT COUNT(*)::int INTO v_recent_ip_claims
      FROM public.pro_trial_claims
      WHERE ip_hash = v_ip_hash
        AND claimed_at >= now() - INTERVAL '30 days';

      IF v_recent_ip_claims >= 2 THEN
        RAISE EXCEPTION 'trial_rate_limited';
      END IF;
    END IF;
  END IF;

  SELECT (value->>'default')::int, (value->>'patron_bonus_days')::int
  INTO v_trial_days, v_patron_bonus
  FROM public.pro_config WHERE key = 'trial_duration_days';

  v_trial_days := COALESCE(v_trial_days, 7);
  v_patron_bonus := COALESCE(v_patron_bonus, 30);

  v_total_days := v_trial_days + CASE WHEN COALESCE(v_profile.is_patron, false) THEN v_patron_bonus ELSE 0 END;
  v_expires_at := now() + (v_total_days || ' days')::interval;

  INSERT INTO public.pro_subscriptions (user_id, status, plan, expires_at, device_id)
  VALUES (v_user_id, 'trial', 'trial_7d', v_expires_at, p_device_id)
  RETURNING id INTO v_sub_id;

  INSERT INTO public.pro_trial_claims (user_id, device_id, ip_hash, platform)
  VALUES (v_user_id, p_device_id, v_ip_hash, CASE WHEN v_is_native_android THEN 'android' ELSE 'web' END);

  UPDATE public.profiles
  SET is_pro = true, pro_expires_at = v_expires_at
  WHERE id = v_user_id;

  v_trial_credits := COALESCE(
    (SELECT (value->>'total_credits')::int FROM public.pro_config WHERE key = 'highlight_credits_trial'),
    200
  );

  PERFORM public.purchase_highlight_credits(
    v_user_id,
    v_trial_credits,
    'pro_grant',
    'pro_trial_' || v_sub_id::text
  );

  RETURN jsonb_build_object(
    'subscription_id', v_sub_id,
    'expires_at', v_expires_at,
    'trial_days', v_total_days,
    'is_patron_bonus', COALESCE(v_profile.is_patron, false),
    'highlight_credits', v_trial_credits
  );
END;
$$;

REVOKE ALL ON FUNCTION public.activate_pro_trial(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.activate_pro_trial(TEXT) TO authenticated, service_role;

-- =============================================================================
-- 4. PILLAR 4 — WORLD-TARGETED AFFILIATES / SPONSORS + OPTIONAL RATING + STATS
-- =============================================================================

-- 4a. Schema updates on affiliate_links
ALTER TABLE public.affiliate_links
  ADD COLUMN IF NOT EXISTS world TEXT NOT NULL DEFAULT 'all';

ALTER TABLE public.affiliate_links
  DROP CONSTRAINT IF EXISTS affiliate_links_world_check;

ALTER TABLE public.affiliate_links
  ADD CONSTRAINT affiliate_links_world_check
  CHECK (world IN ('all', 'football', 'pokemon', 'kiosco', 'tcg', 'sports'));

ALTER TABLE public.affiliate_links
  ALTER COLUMN rating DROP NOT NULL;

ALTER TABLE public.affiliate_links
  DROP CONSTRAINT IF EXISTS affiliate_links_rating_check;

ALTER TABLE public.affiliate_links
  ADD CONSTRAINT affiliate_links_rating_check
  CHECK (rating IS NULL OR (rating >= 0 AND rating <= 5));

DROP INDEX IF EXISTS public.uq_affiliate_active_placement;
CREATE UNIQUE INDEX uq_affiliate_active_placement
  ON public.affiliate_links (placement, world)
  WHERE is_active = true AND placement <> 'email';

COMMENT ON COLUMN public.affiliate_links.world
  IS 'Target collection world (all, football, pokemon, kiosco, tcg, sports); exact world preferred with fallback to all.';

-- 4b. Update admin_list_affiliate_links
CREATE OR REPLACE FUNCTION public.admin_list_affiliate_links()
RETURNS SETOF public.affiliate_links
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT * FROM public.affiliate_links
  ORDER BY
    CASE placement
      WHEN 'interstitial' THEN 0
      WHEN 'banner' THEN 1
      WHEN 'card_1' THEN 2
      WHEN 'card_2' THEN 3
      WHEN 'email' THEN 4
      ELSE 5
    END,
    CASE WHEN world = 'all' THEN 0 ELSE 1 END,
    world ASC,
    created_at DESC;
$$;

-- 4c. Update admin_upsert_affiliate_link (+ p_world, nullable p_rating directly cleared on UPDATE)
DO $$
DECLARE
  v_sig TEXT;
BEGIN
  FOR v_sig IN
    SELECT oid::regprocedure::text
    FROM pg_proc
    WHERE proname = 'admin_upsert_affiliate_link'
      AND pronamespace = 'public'::regnamespace
  LOOP
    EXECUTE 'DROP FUNCTION IF EXISTS ' || v_sig;
  END LOOP;
END $$;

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
  p_cta_text TEXT DEFAULT NULL,
  p_world TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_result_id UUID;
  v_existing_placement TEXT;
  v_existing_is_active BOOLEAN;
  v_existing_world TEXT;
  v_effective_placement TEXT;
  v_effective_is_active BOOLEAN;
  v_effective_world TEXT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF p_rating IS NOT NULL AND (p_rating < 0 OR p_rating > 5) THEN
    RAISE EXCEPTION 'Rating must be between 0 and 5 (or NULL)';
  END IF;

  IF p_id IS NOT NULL THEN
    SELECT placement, is_active, world
    INTO v_existing_placement, v_existing_is_active, v_existing_world
    FROM public.affiliate_links
    WHERE id = p_id;

    IF v_existing_placement IS NULL THEN
      RAISE EXCEPTION 'Affiliate link not found';
    END IF;

    v_effective_placement := v_existing_placement;
    v_effective_is_active := COALESCE(p_is_active, v_existing_is_active);
    v_effective_world := COALESCE(NULLIF(lower(trim(p_world)), ''), v_existing_world, 'all');
  ELSE
    v_effective_placement := p_placement;
    v_effective_is_active := COALESCE(p_is_active, true);
    v_effective_world := COALESCE(NULLIF(lower(trim(p_world)), ''), 'all');
  END IF;

  IF v_effective_world NOT IN ('all', 'football', 'pokemon', 'kiosco', 'tcg', 'sports') THEN
    RAISE EXCEPTION 'Invalid affiliate world: %', v_effective_world;
  END IF;

  -- Prevent violating uq_affiliate_active_placement (scoped to same placement + world)
  IF v_effective_placement IS NOT NULL
     AND v_effective_placement <> 'email'
     AND v_effective_is_active = true THEN
    UPDATE public.affiliate_links
    SET is_active = false, updated_at = now()
    WHERE placement = v_effective_placement
      AND world = v_effective_world
      AND is_active = true
      AND (p_id IS NULL OR id <> p_id);
  END IF;

  IF p_id IS NOT NULL THEN
    UPDATE public.affiliate_links
    SET
      image_url = COALESCE(p_image_url, image_url),
      title = COALESCE(p_title, title),
      subtitle = COALESCE(p_subtitle, subtitle),
      rating = p_rating, -- Direct assignment: passing NULL clears star rating
      destination_url = COALESCE(p_destination_url, destination_url),
      is_active = COALESCE(p_is_active, is_active),
      image_config = COALESCE(p_image_config, image_config),
      cta_text = NULLIF(TRIM(p_cta_text), ''),
      world = v_effective_world,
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
      cta_text,
      world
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
      NULLIF(TRIM(p_cta_text), ''),
      v_effective_world
    )
    RETURNING id INTO v_result_id;
  END IF;

  -- Mutual exclusivity with self-promo interstitials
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

GRANT EXECUTE ON FUNCTION public.admin_upsert_affiliate_link(
  UUID, TEXT, TEXT, TEXT, TEXT, NUMERIC, TEXT, BOOLEAN, JSONB, TEXT, TEXT
) TO authenticated, service_role;

-- 4d. Update admin_set_interstitial_mode so switching to 'affiliate' preserves multi-world active interstitials
CREATE OR REPLACE FUNCTION public.admin_set_interstitial_mode(
  p_mode TEXT,
  p_campaign_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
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
    IF NOT EXISTS (
      SELECT 1 FROM public.affiliate_links a WHERE a.placement = 'interstitial'
    ) THEN
      RAISE EXCEPTION 'Configura primero un enlace de afiliado intersticial en la pestaña Affiliates';
    END IF;

    UPDATE public.self_promo_campaigns
    SET is_active = false, updated_at = now()
    WHERE is_active = true;

    -- Preserve already-active per-world interstitials; activate latest if none are active
    IF NOT EXISTS (
      SELECT 1 FROM public.affiliate_links
      WHERE placement = 'interstitial' AND is_active = true
    ) THEN
      SELECT a.id INTO v_affiliate_id
      FROM public.affiliate_links a
      WHERE a.placement = 'interstitial'
      ORDER BY (a.world = 'all') DESC, a.updated_at DESC, a.created_at DESC
      LIMIT 1;

      UPDATE public.affiliate_links
      SET is_active = true, updated_at = now()
      WHERE id = v_affiliate_id;
    END IF;

    UPDATE public.interstitial_settings
    SET active_mode = 'affiliate', updated_at = now(), updated_by = auth.uid()
    WHERE id = 1;

  ELSIF p_mode = 'self_promo' THEN
    IF p_campaign_id IS NOT NULL THEN
      SELECT c.id INTO v_target_campaign_id
      FROM public.self_promo_campaigns c
      WHERE c.id = p_campaign_id;

      IF v_target_campaign_id IS NULL THEN
        RAISE EXCEPTION 'Campaña de autopromoción no encontrada';
      END IF;
    ELSE
      SELECT c.id INTO v_target_campaign_id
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

-- 4e. World-aware get_active_interstitial_affiliate(p_world), get_random_email_affiliate(p_world),
--     and get_interstitial_runtime_config(p_world)
DROP FUNCTION IF EXISTS public.get_active_interstitial_affiliate();
DROP FUNCTION IF EXISTS public.get_active_interstitial_affiliate(TEXT);

CREATE OR REPLACE FUNCTION public.get_active_interstitial_affiliate(
  p_world TEXT DEFAULT 'all'
)
RETURNS SETOF public.affiliate_links
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  WITH normalized AS (
    SELECT CASE
      WHEN lower(trim(COALESCE(p_world, ''))) IN ('football', 'pokemon', 'kiosco', 'tcg', 'sports')
        THEN lower(trim(p_world))
      ELSE 'all'
    END AS target_world
  )
  SELECT a.*
  FROM public.affiliate_links a
  CROSS JOIN normalized n
  WHERE a.placement = 'interstitial'
    AND a.is_active = true
    AND a.world IN (n.target_world, 'all')
    AND (SELECT s.active_mode FROM public.interstitial_settings s WHERE s.id = 1) = 'affiliate'
  ORDER BY (a.world = n.target_world) DESC, a.updated_at DESC
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_active_interstitial_affiliate(TEXT) TO anon, authenticated, service_role;

DROP FUNCTION IF EXISTS public.get_random_email_affiliate();
DROP FUNCTION IF EXISTS public.get_random_email_affiliate(TEXT);

CREATE OR REPLACE FUNCTION public.get_random_email_affiliate(
  p_world TEXT DEFAULT 'all'
)
RETURNS SETOF public.affiliate_links
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  WITH normalized AS (
    SELECT CASE
      WHEN lower(trim(COALESCE(p_world, ''))) IN ('football', 'pokemon', 'kiosco', 'tcg', 'sports')
        THEN lower(trim(p_world))
      ELSE 'all'
    END AS target_world
  )
  SELECT a.*
  FROM public.affiliate_links a
  CROSS JOIN normalized n
  WHERE a.placement = 'email'
    AND a.is_active = true
    AND a.world IN (n.target_world, 'all')
  ORDER BY (a.world = n.target_world) DESC, random()
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_random_email_affiliate(TEXT) TO anon, authenticated, service_role;

DROP FUNCTION IF EXISTS public.get_interstitial_runtime_config();
DROP FUNCTION IF EXISTS public.get_interstitial_runtime_config(TEXT);

CREATE OR REPLACE FUNCTION public.get_interstitial_runtime_config(
  p_world TEXT DEFAULT 'all'
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_mode TEXT;
  v_world TEXT;
  v_affiliate JSONB := NULL;
  v_campaign JSONB := NULL;
BEGIN
  v_world := CASE
    WHEN lower(trim(COALESCE(p_world, ''))) IN ('football', 'pokemon', 'kiosco', 'tcg', 'sports')
      THEN lower(trim(p_world))
    ELSE 'all'
  END;

  SELECT s.active_mode
  INTO v_mode
  FROM public.interstitial_settings s
  WHERE s.id = 1;

  v_mode := COALESCE(v_mode, 'off');

  IF v_mode = 'affiliate' THEN
    SELECT to_jsonb(a)
    INTO v_affiliate
    FROM public.affiliate_links a
    WHERE a.placement = 'interstitial'
      AND a.is_active = true
      AND a.world IN (v_world, 'all')
    ORDER BY (a.world = v_world) DESC, a.updated_at DESC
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

GRANT EXECUTE ON FUNCTION public.get_interstitial_runtime_config(TEXT) TO anon, authenticated, service_role;

-- 4f. Update record_affiliate_event to track anonymous /explorar clicks & impressions too
CREATE OR REPLACE FUNCTION public.record_affiliate_event(
  p_affiliate_id UUID,
  p_event_type TEXT,
  p_platform TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_platform TEXT;
BEGIN
  IF p_affiliate_id IS NULL THEN
    RETURN;
  END IF;

  IF p_event_type NOT IN ('impression', 'click', 'dismiss') THEN
    RETURN;
  END IF;

  v_platform := CASE
    WHEN p_platform IN ('web_desktop', 'web_mobile', 'android') THEN p_platform
    ELSE 'web_desktop'
  END;

  IF NOT EXISTS (SELECT 1 FROM public.affiliate_links WHERE id = p_affiliate_id) THEN
    RETURN;
  END IF;

  INSERT INTO public.affiliate_events (affiliate_id, user_id, event_type, platform)
  VALUES (p_affiliate_id, auth.uid(), p_event_type, v_platform);
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_affiliate_event(UUID, TEXT, TEXT) TO anon, authenticated, service_role;

-- 4g. Admin ROI stats per affiliate_link (30d + all-time impressions/clicks/dismissals)
CREATE OR REPLACE FUNCTION public.admin_get_affiliate_stats()
RETURNS TABLE (
  affiliate_link_id UUID,
  impressions_30d   BIGINT,
  clicks_30d        BIGINT,
  dismissals_30d    BIGINT,
  impressions_total BIGINT,
  clicks_total      BIGINT,
  dismissals_total  BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  RETURN QUERY
  SELECT
    a.id AS affiliate_link_id,
    COUNT(e.id) FILTER (WHERE e.event_type = 'impression' AND e.created_at >= now() - INTERVAL '30 days')::BIGINT AS impressions_30d,
    COUNT(e.id) FILTER (WHERE e.event_type = 'click'      AND e.created_at >= now() - INTERVAL '30 days')::BIGINT AS clicks_30d,
    COUNT(e.id) FILTER (WHERE e.event_type = 'dismiss'    AND e.created_at >= now() - INTERVAL '30 days')::BIGINT AS dismissals_30d,
    COUNT(e.id) FILTER (WHERE e.event_type = 'impression')::BIGINT AS impressions_total,
    COUNT(e.id) FILTER (WHERE e.event_type = 'click')::BIGINT      AS clicks_total,
    COUNT(e.id) FILTER (WHERE e.event_type = 'dismiss')::BIGINT    AS dismissals_total
  FROM public.affiliate_links a
  LEFT JOIN public.affiliate_events e ON e.affiliate_id = a.id
  GROUP BY a.id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_get_affiliate_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_affiliate_stats() TO authenticated, service_role;
