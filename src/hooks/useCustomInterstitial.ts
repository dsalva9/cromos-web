'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { usePathname } from 'next/navigation';
import { useUser } from '@/components/providers/SupabaseProvider';
import { useProfileCompletion } from '@/components/providers/ProfileCompletionProvider';
import {
  fetchInterstitialRuntimeConfig,
  hasSeenSelfPromoCampaign,
  incrementSelfPromoCampaignView,
} from '@/lib/marketplace/interstitialRuntime';
import { resolveActiveAffiliateWorld } from '@/lib/marketplace/affiliates';
import { safeStorage } from '@/lib/safeStorage';
import type { InterstitialRuntimeConfig } from '@/types/selfPromo';

export const CUSTOM_INTERSTITIAL_PENDING_KEY = 'custom_interstitial_pending';
export const CUSTOM_INTERSTITIAL_LAST_ACTIVITY_KEY = 'custom_interstitial_last_activity';
export const CUSTOM_INTERSTITIAL_LAST_SECTION_KEY = 'custom_interstitial_last_section';

export type ActiveInterstitialOverlay = 'self_promo' | 'affiliate' | null;

const SESSION_INACTIVITY_MS = 30 * 60 * 1000; // 30 minutes

const EMPTY_RUNTIME_CONFIG: InterstitialRuntimeConfig = {
  active_mode: 'off',
  affiliate: null,
  campaign: null,
};

const INTERSTITIAL_EXEMPT_PATHS = [
  '/login',
  '/signup',
  '/register',
  '/forgot-password',
  '/profile/reset-password',
  '/profile/completar',
  '/elegir-mundo',
  '/advertise',
  '/admin',
  '/marketplace/create',
];

/**
 * Helper to check if the current route is exempt from showing any interstitial.
 */
export function isInterstitialExemptRoute(pathname?: string | null): boolean {
  if (!pathname) return true;
  const clean = pathname.replace(/^\/(es|en|pt)(?=\/|$)/, '') || '/';
  if (clean.startsWith('/auth')) return true;
  if (clean.includes('/publicar/') || clean.endsWith('/publicar')) return true;
  return INTERSTITIAL_EXEMPT_PATHS.some(
    (p) => clean === p || clean.startsWith(p + '/')
  );
}

export function useCustomInterstitial(isAdFree: boolean) {
  const { user, loading: authLoading } = useUser();
  const { profile, isComplete, loading: profileLoading, initialFetchDone } = useProfileCompletion();
  const pathname = usePathname();
  const userId = user?.id ?? null;

  const activeWorld = useMemo(
    () =>
      resolveActiveAffiliateWorld({
        profilePreferredWorld: profile?.preferred_world,
      }),
    [profile?.preferred_world]
  );

  const [runtimeConfig, setRuntimeConfig] = useState<InterstitialRuntimeConfig>(
    EMPTY_RUNTIME_CONFIG
  );
  const [runtimeLoaded, setRuntimeLoaded] = useState(false);
  const [activeOverlay, setActiveOverlay] = useState<ActiveInterstitialOverlay>(null);

  const resolveRef = useRef<((shown: boolean) => void) | null>(null);
  const runtimeConfigRef = useRef<InterstitialRuntimeConfig>(EMPTY_RUNTIME_CONFIG);
  const runtimeLoadedRef = useRef<boolean>(false);
  const activeOverlayRef = useRef<ActiveInterstitialOverlay>(null);

  runtimeConfigRef.current = runtimeConfig;
  runtimeLoadedRef.current = runtimeLoaded;
  activeOverlayRef.current = activeOverlay;

  // Clear session state on sign-out so next login always triggers fresh.
  // IMPORTANT: Never clear `self_promo_seen_*` keys on sign-out ("once per user per device per campaign").
  useEffect(() => {
    if (!authLoading && !userId) {
      safeStorage.removeItem(CUSTOM_INTERSTITIAL_LAST_ACTIVITY_KEY);
      safeStorage.removeItem(CUSTOM_INTERSTITIAL_PENDING_KEY);
      safeStorage.removeItem(CUSTOM_INTERSTITIAL_LAST_SECTION_KEY);
      activeOverlayRef.current = null;
      setActiveOverlay(null);
      runtimeConfigRef.current = EMPTY_RUNTIME_CONFIG;
      setRuntimeConfig(EMPTY_RUNTIME_CONFIG);
      runtimeLoadedRef.current = false;
      setRuntimeLoaded(false);
      if (resolveRef.current) {
        const r = resolveRef.current;
        resolveRef.current = null;
        r(false);
      }
    }
  }, [authLoading, userId]);

  const loadRuntimeConfig = useCallback(async (): Promise<InterstitialRuntimeConfig> => {
    const data = await fetchInterstitialRuntimeConfig(activeWorld);
    runtimeConfigRef.current = data;
    setRuntimeConfig(data);
    runtimeLoadedRef.current = true;
    setRuntimeLoaded(true);
    return data;
  }, [activeWorld]);

  // Fetch runtime config for ALL authenticated users (including PRO/Patron for Self-Promotion news)
  useEffect(() => {
    if (authLoading || !userId) return;
    let cancelled = false;
    runtimeLoadedRef.current = false;
    setRuntimeLoaded(false);

    void fetchInterstitialRuntimeConfig(activeWorld).then((data) => {
      if (cancelled) return;
      runtimeConfigRef.current = data;
      setRuntimeConfig(data);
      runtimeLoadedRef.current = true;
      setRuntimeLoaded(true);
    });

    return () => {
      cancelled = true;
    };
  }, [authLoading, userId, activeWorld]);

  // Detect new session (>30 min inactivity) and update activity timestamp for ALL authenticated users
  useEffect(() => {
    if (authLoading || !userId || !initialFetchDone || profileLoading || !isComplete) {
      return;
    }

    const now = Date.now();
    const rawLastActivity = safeStorage.getItem(CUSTOM_INTERSTITIAL_LAST_ACTIVITY_KEY);
    const lastActivity = rawLastActivity ? parseInt(rawLastActivity, 10) : 0;

    if (!lastActivity || now - lastActivity > SESSION_INACTIVITY_MS) {
      safeStorage.setItem(CUSTOM_INTERSTITIAL_PENDING_KEY, 'true');
      safeStorage.setItem('interstitial_session_count', '0');
    }

    safeStorage.setItem(CUSTOM_INTERSTITIAL_LAST_ACTIVITY_KEY, String(now));
  }, [authLoading, userId, initialFetchDone, profileLoading, isComplete, pathname]);

  // Consume `custom_interstitial_pending` when on a non-exempt route with completed profile
  useEffect(() => {
    if (authLoading || !userId || !initialFetchDone || profileLoading || !isComplete) {
      return;
    }
    if (isInterstitialExemptRoute(pathname)) {
      return;
    }
    if (!runtimeLoaded) {
      return;
    }
    if (activeOverlay !== null) {
      return;
    }

    const isPending = safeStorage.getItem(CUSTOM_INTERSTITIAL_PENDING_KEY) === 'true';
    if (!isPending) return;

    // Clear pending flag once evaluated on a valid route
    safeStorage.removeItem(CUSTOM_INTERSTITIAL_PENDING_KEY);

    const { active_mode, campaign, affiliate } = runtimeConfig;

    if (active_mode === 'self_promo') {
      if (
        campaign &&
        campaign.slides.length > 0 &&
        (!isAdFree || campaign.show_to_pro)
      ) {
        const maxViews = campaign.max_views_per_device ?? 1;
        const alreadyExhausted = hasSeenSelfPromoCampaign(
          userId,
          campaign.id,
          campaign.campaign_version,
          maxViews,
          campaign.slug
        );
        if (!alreadyExhausted) {
          // Increment per-device view count immediately so hard navigations or
          // tab closes still record this login session's impression accurately.
          incrementSelfPromoCampaignView(
            userId,
            campaign.id,
            campaign.campaign_version
          );
          safeStorage.setItem('interstitial_last_shown', String(Date.now()));
          activeOverlayRef.current = 'self_promo';
          setActiveOverlay('self_promo');
        }
      }
      return;
    }

    if (active_mode === 'affiliate') {
      if (!isAdFree && affiliate) {
        const now = Date.now();
        safeStorage.setItem('interstitial_last_shown', String(now));
        const currentCount = parseInt(
          safeStorage.getItem('interstitial_session_count') || '0',
          10
        );
        safeStorage.setItem('interstitial_session_count', String(currentCount + 1));
        activeOverlayRef.current = 'affiliate';
        setActiveOverlay('affiliate');
      }
      return;
    }

    // active_mode === 'off': nothing to show
  }, [
    authLoading,
    userId,
    initialFetchDone,
    profileLoading,
    isComplete,
    isAdFree,
    pathname,
    runtimeLoaded,
    runtimeConfig,
    activeOverlay,
  ]);

  // Programmatic trigger for subsequent web interstitials (nav / loadMore)
  // ONLY shows Affiliate interstitial — NEVER Self-Promotion
  const showCustomInterstitial = useCallback(async (): Promise<boolean> => {
    if (
      isAdFree ||
      !userId ||
      !isComplete ||
      isInterstitialExemptRoute(pathname) ||
      activeOverlayRef.current !== null
    ) {
      return false;
    }

    let currentConfig = runtimeConfigRef.current;
    if (!runtimeLoadedRef.current) {
      currentConfig = await loadRuntimeConfig();
    }

    if (currentConfig.active_mode !== 'affiliate' || !currentConfig.affiliate) {
      return false;
    }

    const now = Date.now();
    safeStorage.setItem('interstitial_last_shown', String(now));
    const sc = parseInt(safeStorage.getItem('interstitial_session_count') || '0', 10);
    safeStorage.setItem('interstitial_session_count', String(sc + 1));

    activeOverlayRef.current = 'affiliate';
    setActiveOverlay('affiliate');

    return new Promise<boolean>((resolve) => {
      resolveRef.current = resolve;
    });
  }, [isAdFree, userId, isComplete, pathname, loadRuntimeConfig]);

  const dismissInterstitial = useCallback(() => {
    activeOverlayRef.current = null;
    setActiveOverlay(null);
    const now = Date.now();
    safeStorage.setItem('interstitial_last_shown', String(now));
    safeStorage.setItem(CUSTOM_INTERSTITIAL_LAST_ACTIVITY_KEY, String(now));
    if (resolveRef.current) {
      const r = resolveRef.current;
      resolveRef.current = null;
      r(true);
    }
  }, []);

  return {
    activeMode: runtimeConfig.active_mode,
    affiliate: runtimeConfig.affiliate,
    campaign: runtimeConfig.campaign,
    activeOverlay,
    isVisible: activeOverlay !== null,
    showCustomInterstitial,
    dismissInterstitial,
    dismissCustomInterstitial: dismissInterstitial,
  };
}
