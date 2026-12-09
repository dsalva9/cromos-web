-- Migration: Add explicit marketing/newsletter consent tracking and enforce across exports & Resend sync
-- Created: 2026-12-09
--
-- SAFETY:
-- - Existing profiles default to marketing_consent = false (no backfill, GDPR-compliant).
-- - Signup trigger reads NEW.raw_user_meta_data->>'marketing_consent' safely (defaults to false if absent, e.g. OAuth).
-- - Enforces marketing_consent = true in:
--     1. public.get_subscriber_emails() (Mailrelay CSV export) + restricts EXECUTE to service_role only
--     2. public.newsletter_eligible_profiles view (Resend bulk sync)
--     3. public.sync_new_user_to_resend() (Resend auto-sync on email confirmation)
--     4. public.sync_marketing_consent_to_resend() (Resend subscribe/unsubscribe when consent changes)

-- =============================================================================
-- 1. Add marketing consent columns to public.profiles
-- =============================================================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS marketing_consent BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS marketing_consent_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS marketing_consent_source TEXT;

COMMENT ON COLUMN public.profiles.marketing_consent IS 'Explicit opt-in consent to receive commercial communications and newsletters.';
COMMENT ON COLUMN public.profiles.marketing_consent_at IS 'Timestamp of the most recent explicit marketing consent choice (grant or withdrawal).';
COMMENT ON COLUMN public.profiles.marketing_consent_source IS 'Origin of the most recent marketing consent choice: signup, settings, or profile_completion.';

CREATE INDEX IF NOT EXISTS idx_profiles_marketing_consent
  ON public.profiles (id)
  WHERE marketing_consent = true AND deleted_at IS NULL;

-- =============================================================================
-- 2. Update handle_new_auth_user() to persist marketing consent from signup metadata
-- =============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $$
DECLARE
  v_nickname TEXT;
  v_postcode TEXT;
  v_prefix TEXT;
  v_suffix TEXT;
  v_has_marketing_meta BOOLEAN;
  v_marketing_consent BOOLEAN;
  v_marketing_consent_at TIMESTAMPTZ;
  v_marketing_consent_source TEXT;
BEGIN
  -- Prefer client-supplied metadata, trimmed
  v_nickname := NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'nickname', '')), '');
  v_postcode := NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'postcode', '')), '');

  -- Generate a football-themed random nickname if none supplied
  IF v_nickname IS NULL OR lower(trim(v_nickname)) = 'sin nombre' THEN
    -- Pick a random prefix (football-themed)
    v_prefix := (ARRAY[
      'Gol', 'Crack', 'Balon', 'Liga', 'Regate',
      'Chilena', 'Volea', 'Tiki', 'Copa', 'Fuera',
      'Once', 'Pichichi'
    ])[floor(random() * 12 + 1)::int];

    -- Pick a random suffix (animal/character-themed)
    v_suffix := (ARRAY[
      'Tigre', 'Leon', 'Halcon', 'Dragon', 'Fenix',
      'Rayo', 'Titan', 'Ninja', 'Gato', 'Lobo',
      'Panda', 'Toro'
    ])[floor(random() * 12 + 1)::int];

    -- Combine: prefix + suffix + 2-digit number (e.g. GolTigre42)
    v_nickname := v_prefix || v_suffix || lpad(floor(random() * 100)::text, 2, '0');
  END IF;

  -- Parse explicit marketing consent safely without cast errors.
  -- When absent (e.g. OAuth signup), defaults safely to false with NULL timestamp/source.
  v_has_marketing_meta := (
    NEW.raw_user_meta_data IS NOT NULL
    AND NEW.raw_user_meta_data ? 'marketing_consent'
    AND NEW.raw_user_meta_data->>'marketing_consent' IS NOT NULL
  );
  v_marketing_consent := lower(COALESCE(NEW.raw_user_meta_data->>'marketing_consent', '')) = 'true';
  v_marketing_consent_at := CASE WHEN v_has_marketing_meta THEN NOW() ELSE NULL END;
  v_marketing_consent_source := CASE WHEN v_has_marketing_meta THEN 'signup' ELSE NULL END;

  INSERT INTO public.profiles (
    id,
    nickname,
    postcode,
    marketing_consent,
    marketing_consent_at,
    marketing_consent_source,
    created_at,
    updated_at
  )
  VALUES (
    NEW.id,
    v_nickname,
    v_postcode,  -- NULL if not provided (forces profile completion)
    v_marketing_consent,
    v_marketing_consent_at,
    v_marketing_consent_source,
    COALESCE(NEW.created_at, NOW()),
    COALESCE(NEW.updated_at, NOW())
  )
  ON CONFLICT (id) DO UPDATE
    SET nickname = EXCLUDED.nickname,
        postcode = EXCLUDED.postcode,
        marketing_consent = EXCLUDED.marketing_consent,
        marketing_consent_at = EXCLUDED.marketing_consent_at,
        marketing_consent_source = EXCLUDED.marketing_consent_source,
        updated_at = COALESCE(NEW.updated_at, NOW());

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.handle_new_auth_user() IS 'Creates/updates profile on signup with football-themed random nickname, NULL postcode to force profile completion, and explicit marketing consent metadata.';

-- =============================================================================
-- 3. Authenticated RPC to grant or withdraw marketing consent in-app
-- =============================================================================
CREATE OR REPLACE FUNCTION public.update_marketing_consent(
  p_consent BOOLEAN,
  p_source TEXT DEFAULT 'settings'
)
RETURNS TABLE(
  marketing_consent BOOLEAN,
  marketing_consent_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_source TEXT;
  v_now TIMESTAMPTZ := NOW();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_consent IS NULL THEN
    RAISE EXCEPTION 'Consent value cannot be null';
  END IF;

  v_source := CASE
    WHEN p_source IN ('settings', 'signup', 'profile_completion') THEN p_source
    ELSE 'settings'
  END;

  RETURN QUERY
  UPDATE public.profiles AS p
  SET marketing_consent = p_consent,
      marketing_consent_at = v_now,
      marketing_consent_source = v_source,
      updated_at = v_now
  WHERE p.id = v_user_id
    AND p.deleted_at IS NULL
  RETURNING p.marketing_consent, p.marketing_consent_at;
END;
$$;

COMMENT ON FUNCTION public.update_marketing_consent(BOOLEAN, TEXT) IS 'Updates authenticated user marketing/newsletter consent with timestamp and whitelisted source.';

REVOKE ALL ON FUNCTION public.update_marketing_consent(BOOLEAN, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_marketing_consent(BOOLEAN, TEXT) TO authenticated;

-- =============================================================================
-- 4. Gate Resend auto-sync on email confirmation by marketing_consent
-- =============================================================================
CREATE OR REPLACE FUNCTION public.sync_new_user_to_resend()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $$
DECLARE
  v_nickname TEXT;
  v_marketing_consent BOOLEAN;
  v_deleted_at TIMESTAMPTZ;
  v_is_suspended BOOLEAN;
  v_url TEXT := 'https://cuzuzitadwmrlocqhhtu.supabase.co/functions/v1/sync-resend-contact';
  v_anon_key TEXT := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN1enV6aXRhZHdtcmxvY3FoaHR1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTc5MjY3ODIsImV4cCI6MjA3MzUwMjc4Mn0.1nh2CH7-LCa3bQHVfTdRxaAJbkpiKOEOH6L0vp91V8o';
BEGIN
  -- Only sync when email transitions from unconfirmed to confirmed
  IF OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL AND NEW.email IS NOT NULL THEN
    SELECT p.nickname, p.marketing_consent, p.deleted_at, p.is_suspended
    INTO v_nickname, v_marketing_consent, v_deleted_at, v_is_suspended
    FROM public.profiles p
    WHERE p.id = NEW.id;

    IF v_marketing_consent IS TRUE AND v_deleted_at IS NULL AND COALESCE(v_is_suspended, false) = false THEN
      BEGIN
        PERFORM net.http_post(
          url := v_url,
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'Authorization', 'Bearer ' || v_anon_key
          ),
          body := jsonb_build_object(
            'action', 'create',
            'email', NEW.email,
            'user_id', NEW.id,
            'nickname', COALESCE(v_nickname, '')
          )
        );
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING '[sync_new_user_to_resend] Failed to invoke sync-resend-contact for user %: %', NEW.id, SQLERRM;
      END;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.sync_new_user_to_resend() IS 'Syncs newly confirmed users to Resend only when profiles.marketing_consent is true and profile is active.';

-- =============================================================================
-- 5. Sync Resend when a user toggles marketing_consent in their profile
-- =============================================================================
CREATE OR REPLACE FUNCTION public.sync_marketing_consent_to_resend()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $$
DECLARE
  v_email TEXT;
  v_email_confirmed_at TIMESTAMPTZ;
  v_action TEXT;
  v_url TEXT := 'https://cuzuzitadwmrlocqhhtu.supabase.co/functions/v1/sync-resend-contact';
  v_anon_key TEXT := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN1enV6aXRhZHdtcmxvY3FoaHR1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTc5MjY3ODIsImV4cCI6MjA3MzUwMjc4Mn0.1nh2CH7-LCa3bQHVfTdRxaAJbkpiKOEOH6L0vp91V8o';
BEGIN
  -- Skip soft-deleted or suspended profiles
  IF NEW.deleted_at IS NOT NULL OR COALESCE(NEW.is_suspended, false) = true THEN
    RETURN NEW;
  END IF;

  SELECT u.email, u.email_confirmed_at
  INTO v_email, v_email_confirmed_at
  FROM auth.users u
  WHERE u.id = NEW.id;

  -- Only sync confirmed users with an email address
  IF v_email IS NULL OR v_email_confirmed_at IS NULL THEN
    RETURN NEW;
  END IF;

  v_action := CASE WHEN NEW.marketing_consent IS TRUE THEN 'create' ELSE 'unsubscribe' END;

  BEGIN
    PERFORM net.http_post(
      url := v_url,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || v_anon_key
      ),
      body := jsonb_build_object(
        'action', v_action,
        'email', v_email,
        'user_id', NEW.id,
        'nickname', COALESCE(NEW.nickname, '')
      )
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING '[sync_marketing_consent_to_resend] Failed to invoke sync-resend-contact for user %: %', NEW.id, SQLERRM;
  END;

  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.sync_marketing_consent_to_resend() IS 'Syncs marketing consent changes (create/unsubscribe) to Resend for confirmed active profiles.';

DROP TRIGGER IF EXISTS on_profile_marketing_consent_changed ON public.profiles;
CREATE TRIGGER on_profile_marketing_consent_changed
  AFTER UPDATE OF marketing_consent ON public.profiles
  FOR EACH ROW
  WHEN (OLD.marketing_consent IS DISTINCT FROM NEW.marketing_consent)
  EXECUTE FUNCTION public.sync_marketing_consent_to_resend();

-- =============================================================================
-- 6. Update get_subscriber_emails() to require marketing_consent & restrict access
-- =============================================================================
CREATE OR REPLACE FUNCTION public.get_subscriber_emails(
  p_start_date TIMESTAMPTZ DEFAULT NULL,
  p_end_date TIMESTAMPTZ DEFAULT NULL
)
RETURNS TABLE(email TEXT)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT u.email::text
  FROM auth.users u
  INNER JOIN public.profiles p ON p.id = u.id
  WHERE u.email_confirmed_at IS NOT NULL
    AND u.email IS NOT NULL
    AND p.marketing_consent = true
    AND p.deleted_at IS NULL
    AND COALESCE(p.is_suspended, false) = false
    AND (p_start_date IS NULL OR u.created_at >= p_start_date)
    AND (p_end_date IS NULL OR u.created_at <= p_end_date)
  ORDER BY u.email;
$$;

COMMENT ON FUNCTION public.get_subscriber_emails(TIMESTAMPTZ, TIMESTAMPTZ) IS 'Returns confirmed, active subscriber emails with explicit marketing_consent = true for admin Mailrelay CSV export. Restricted to service_role.';

REVOKE ALL ON FUNCTION public.get_subscriber_emails(TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_subscriber_emails(TIMESTAMPTZ, TIMESTAMPTZ) TO service_role;

-- =============================================================================
-- 7. Recreate newsletter_eligible_profiles view requiring marketing_consent = true
-- =============================================================================
DROP VIEW IF EXISTS public.newsletter_eligible_profiles;

CREATE OR REPLACE VIEW public.newsletter_eligible_profiles
WITH (security_invoker = true) AS
SELECT
    p.id,
    p.nickname,
    p.is_admin,
    u.email,
    u.email_confirmed_at
FROM public.profiles p
JOIN auth.users u ON p.id = u.id
WHERE p.deleted_at IS NULL
  AND COALESCE(p.is_suspended, false) = false
  AND p.marketing_consent = true
  AND u.email_confirmed_at IS NOT NULL
  AND (
      (u.last_sign_in_at IS NOT NULL AND u.last_sign_in_at >= NOW() - INTERVAL '2 months')
      OR (u.last_sign_in_at IS NULL AND u.created_at >= NOW() - INTERVAL '15 days')
  );

REVOKE ALL ON public.newsletter_eligible_profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.newsletter_eligible_profiles TO service_role;
