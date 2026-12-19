import { createClient } from '@/lib/supabase/client';
import { safeStorage } from '@/lib/safeStorage';
import { readPreferredWorldFromStorage } from '@/types/templates';
import {
  AFFILIATE_WORLDS,
  type AffiliateLink,
  type AffiliateWorld,
} from '@/types/affiliates';
import { recordAffiliateEvent } from '@/lib/marketplace/interstitialAffiliate';

export { recordAffiliateEvent };
export { AFFILIATE_WORLDS, type AffiliateWorld };

export function isAffiliateWorld(
  value: string | null | undefined
): value is AffiliateWorld {
  if (!value) return false;
  return (AFFILIATE_WORLDS as readonly string[]).includes(value);
}

export function normalizeAffiliateWorld(
  value: string | null | undefined
): AffiliateWorld {
  const cleaned = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return isAffiliateWorld(cleaned) ? cleaned : 'all';
}

/**
 * Resolves the active affiliate/sponsor world with deterministic fallback chain:
 * activeTemplateCategory -> profilePreferredWorld -> localStorage('cambiocromos_preferred_world') -> 'all'
 */
export function resolveActiveAffiliateWorld(options?: {
  templateCategory?: string | null;
  profilePreferredWorld?: string | null;
}): AffiliateWorld {
  const fromTemplate = options?.templateCategory?.trim().toLowerCase();
  if (fromTemplate && isAffiliateWorld(fromTemplate) && fromTemplate !== 'all') {
    return fromTemplate;
  }

  const fromProfile = options?.profilePreferredWorld?.trim().toLowerCase();
  if (fromProfile && isAffiliateWorld(fromProfile)) {
    return fromProfile;
  }

  const fromStorage = readPreferredWorldFromStorage();
  if (fromStorage && isAffiliateWorld(fromStorage)) {
    return fromStorage;
  }

  return 'all';
}

/**
 * Returns true if the user currently has an active PRO subscription or Patron status
 * (and should therefore see zero ads / sponsored banners / sponsored cards).
 */
export function isProfileAdFree(
  profile?: {
    is_pro?: boolean;
    pro_expires_at?: string | null;
    is_patron?: boolean;
  } | null
): boolean {
  if (profile) {
    if (profile.is_patron) return true;
    if (profile.is_pro) {
      if (!profile.pro_expires_at) return true;
      const expiresMs = Date.parse(profile.pro_expires_at);
      if (Number.isNaN(expiresMs) || expiresMs > Date.now()) {
        return true;
      }
    }
    return false;
  }
  return safeStorage.getItem('cc_is_pro') === 'true';
}

/**
 * Only display star ratings when rating is explicitly provided and > 0.
 * Allows local Spanish card shop / kiosco sponsors to omit Amazon-style star ratings.
 */
export function hasVisibleRating(
  rating: number | null | undefined
): rating is number {
  return typeof rating === 'number' && Number.isFinite(rating) && rating > 0;
}

function pickAffiliateForWorld(
  active: AffiliateLink[],
  placement: 'banner' | 'card_1' | 'card_2',
  targetWorld: AffiliateWorld
): AffiliateLink | null {
  const candidates = active.filter((a) => a.placement === placement);
  if (candidates.length === 0) return null;

  if (targetWorld !== 'all') {
    const exactMatch = candidates.find(
      (a) => normalizeAffiliateWorld(a.world) === targetWorld
    );
    if (exactMatch) return exactMatch;
  }

  const fallbackAll = candidates.find(
    (a) => normalizeAffiliateWorld(a.world) === 'all'
  );
  return fallbackAll || null;
}

/**
 * Fetches active affiliate links for marketplace placements (banner, card_1, card_2),
 * preferring an active row matching `world` and gracefully falling back to `'all'`.
 *
 * When `world` is omitted (`undefined`), automatically resolves the user's preferred world
 * from storage so legacy callers like SimplifiedListingForm also get world targeting.
 */
export async function fetchMarketplaceAffiliates(
  world?: AffiliateWorld | string | null
): Promise<{
  banner: AffiliateLink | null;
  card_1: AffiliateLink | null;
  card_2: AffiliateLink | null;
}> {
  const supabase = createClient();
  const targetWorld: AffiliateWorld =
    world === undefined
      ? resolveActiveAffiliateWorld()
      : normalizeAffiliateWorld(world);

  // Use RPC to bypass generated type constraints and return all columns including `world`
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = (await (supabase.rpc as any)('admin_list_affiliate_links')) as {
    data: AffiliateLink[] | null;
    error: unknown;
  };

  if (error || !data) {
    return { banner: null, card_1: null, card_2: null };
  }

  const active = data.filter((a) => a.is_active);

  return {
    banner: pickAffiliateForWorld(active, 'banner', targetWorld),
    card_1: pickAffiliateForWorld(active, 'card_1', targetWorld),
    card_2: pickAffiliateForWorld(active, 'card_2', targetWorld),
  };
}

// Per-session impression deduplication to avoid spamming `affiliate_events`
// across re-renders, React StrictMode double-effects, or scroll bounce.
const recordedSessionImpressions = new Set<string>();

/**
 * Observes a sponsor DOM element with IntersectionObserver and records at most
 * one 'impression' event per (slotKey, affiliateId) per browser session once
 * visible in the viewport. Returns a cleanup callback for React useEffect.
 */
export function observeAffiliateImpression(
  element: Element | null,
  affiliateId: string | null | undefined,
  slotKey: string
): () => void {
  if (!element || !affiliateId) return () => {};

  const dedupeKey = `${slotKey}:${affiliateId}`;
  if (recordedSessionImpressions.has(dedupeKey)) {
    return () => {};
  }

  const fireOnce = () => {
    if (recordedSessionImpressions.has(dedupeKey)) return;
    recordedSessionImpressions.add(dedupeKey);
    recordAffiliateEvent(affiliateId, 'impression');
  };

  if (
    typeof window === 'undefined' ||
    typeof IntersectionObserver === 'undefined'
  ) {
    fireOnce();
    return () => {};
  }

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.35) {
          fireOnce();
          observer.disconnect();
          break;
        }
      }
    },
    { threshold: [0.35] }
  );

  observer.observe(element);
  return () => {
    observer.disconnect();
  };
}
