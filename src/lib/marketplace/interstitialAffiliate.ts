import { createClient } from '@/lib/supabase/client';
import { isNative } from '@/lib/platform';
import {
  AFFILIATE_WORLDS,
  type AffiliateLink,
  type AffiliateWorld,
} from '@/types/affiliates';

function normalizeWorldArg(world?: AffiliateWorld | string | null): AffiliateWorld {
  const cleaned = typeof world === 'string' ? world.trim().toLowerCase() : '';
  return (AFFILIATE_WORLDS as readonly string[]).includes(cleaned)
    ? (cleaned as AffiliateWorld)
    : 'all';
}

/**
 * Fetches the currently active 'interstitial' affiliate link for `world`,
 * preferring an exact world match and falling back to `'all'`.
 * Fails silently and returns null if none is active or on network error.
 */
export async function fetchInterstitialAffiliate(
  world?: AffiliateWorld | string | null
): Promise<AffiliateLink | null> {
  try {
    const supabase = createClient();
    const targetWorld = normalizeWorldArg(world);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = (await (supabase.rpc as any)(
      'get_active_interstitial_affiliate',
      { p_world: targetWorld }
    )) as {
      data: AffiliateLink[] | null;
      error: unknown;
    };

    if (!error) {
      if (!data || data.length === 0) return null;
      return data[0];
    }

    // Graceful fallback if DB migration with p_world has not yet rolled out
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const fallback = (await (supabase.rpc as any)(
      'get_active_interstitial_affiliate'
    )) as {
      data: AffiliateLink[] | null;
      error: unknown;
    };

    if (fallback.error || !fallback.data || fallback.data.length === 0) {
      return null;
    }

    return fallback.data[0];
  } catch {
    return null;
  }
}

/**
 * Detects current client platform for analytics tracking.
 */
export function getInterstitialPlatform(): 'android' | 'web_mobile' | 'web_desktop' {
  if (isNative()) return 'android';
  if (typeof window !== 'undefined' && window.innerWidth < 768) {
    return 'web_mobile';
  }
  return 'web_desktop';
}

/**
 * Records an affiliate event ('impression' | 'click' | 'dismiss') fire-and-forget.
 * Works across all sponsor placements (banner, card_1, card_2, interstitial).
 */
export function recordAffiliateEvent(
  affiliateId: string,
  eventType: 'impression' | 'click' | 'dismiss'
): void {
  if (!affiliateId) return;
  try {
    const supabase = createClient();
    const platform = getInterstitialPlatform();
    void Promise.resolve(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (supabase.rpc as any)('record_affiliate_event', {
        p_affiliate_id: affiliateId,
        p_event_type: eventType,
        p_platform: platform,
      })
    ).catch(() => {
      // Non-critical tracking
    });
  } catch {
    // Non-critical tracking
  }
}
