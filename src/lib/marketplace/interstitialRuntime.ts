import { createClient } from '@/lib/supabase/client';
import { isNative } from '@/lib/platform';
import { safeStorage } from '@/lib/safeStorage';
import {
  AFFILIATE_WORLDS,
  type AffiliateLink,
  type AffiliateWorld,
} from '@/types/affiliates';
import { fetchInterstitialAffiliate } from '@/lib/marketplace/interstitialAffiliate';
import type {
  InterstitialMode,
  InterstitialRuntimeConfig,
  SelfPromoCampaign,
  SelfPromoCampaignStats,
  SelfPromoCtaAction,
  SelfPromoEventType,
  SelfPromoHighlight,
  SelfPromoPlatform,
  SelfPromoSlide,
  SelfPromoSlideType,
} from '@/types/selfPromo';

export const WORLDS_LAUNCH_PROMO_SLUG = 'colecciones-mundos-lanzamiento-v1';
const SELF_PROMO_COMPLETED_SENTINEL = 'completed';

const DEFAULT_RUNTIME_CONFIG: InterstitialRuntimeConfig = {
  active_mode: 'off',
  affiliate: null,
  campaign: null,
};

const VALID_MODES = new Set<InterstitialMode>(['off', 'affiliate', 'self_promo']);
const VALID_SLIDE_TYPES = new Set<SelfPromoSlideType>([
  'hero',
  'features',
  'template_spotlight',
  'custom',
]);
const VALID_CTA_ACTIONS = new Set<SelfPromoCtaAction>([
  'next_slide',
  'link',
  'copy_template',
  'dismiss',
]);

export function normalizeInterstitialMode(value: unknown): InterstitialMode {
  if (typeof value === 'string' && VALID_MODES.has(value as InterstitialMode)) {
    return value as InterstitialMode;
  }
  return 'off';
}

export function normalizeSelfPromoHighlights(value: unknown): SelfPromoHighlight[] {
  if (!Array.isArray(value)) return [];
  const result: SelfPromoHighlight[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Record<string, unknown>;
    const title = typeof raw.title === 'string' ? raw.title.trim() : '';
    if (!title) continue;
    const highlight: SelfPromoHighlight = { title };
    if (typeof raw.icon === 'string' && raw.icon.trim()) {
      highlight.icon = raw.icon.trim();
    }
    if (typeof raw.description === 'string' && raw.description.trim()) {
      highlight.description = raw.description.trim();
    }
    result.push(highlight);
  }
  return result;
}

export function normalizeSelfPromoSlide(raw: unknown, fallbackIndex = 0): SelfPromoSlide {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawSlideType = typeof obj.slide_type === 'string' ? obj.slide_type : '';
  const rawCtaAction = typeof obj.cta_action === 'string' ? obj.cta_action : '';

  const slideType: SelfPromoSlideType = VALID_SLIDE_TYPES.has(rawSlideType as SelfPromoSlideType)
    ? (rawSlideType as SelfPromoSlideType)
    : 'template_spotlight';

  const ctaAction: SelfPromoCtaAction = VALID_CTA_ACTIONS.has(rawCtaAction as SelfPromoCtaAction)
    ? (rawCtaAction as SelfPromoCtaAction)
    : 'next_slide';

  const parsedTemplateId =
    obj.template_id !== null && obj.template_id !== undefined && obj.template_id !== ''
      ? Number(obj.template_id)
      : null;

  const secondaryImages = Array.isArray(obj.secondary_images)
    ? obj.secondary_images.filter((url): url is string => typeof url === 'string' && url.trim().length > 0)
    : [];

  return {
    id: typeof obj.id === 'string' ? obj.id : undefined,
    campaign_id: typeof obj.campaign_id === 'string' ? obj.campaign_id : undefined,
    sort_order: typeof obj.sort_order === 'number' && Number.isFinite(obj.sort_order)
      ? obj.sort_order
      : fallbackIndex,
    slide_type: slideType,
    badge_text: typeof obj.badge_text === 'string' ? obj.badge_text : null,
    meta_pill: typeof obj.meta_pill === 'string' ? obj.meta_pill : null,
    title: typeof obj.title === 'string' ? obj.title : '',
    subtitle: typeof obj.subtitle === 'string' ? obj.subtitle : null,
    image_url: typeof obj.image_url === 'string' ? obj.image_url : null,
    secondary_images: secondaryImages,
    highlights: normalizeSelfPromoHighlights(obj.highlights),
    cta_text: typeof obj.cta_text === 'string' ? obj.cta_text : null,
    cta_action: ctaAction,
    cta_url: typeof obj.cta_url === 'string' ? obj.cta_url : null,
    template_id: parsedTemplateId !== null && Number.isFinite(parsedTemplateId) ? parsedTemplateId : null,
    secondary_cta_text: typeof obj.secondary_cta_text === 'string' ? obj.secondary_cta_text : null,
    secondary_cta_url: typeof obj.secondary_cta_url === 'string' ? obj.secondary_cta_url : null,
    created_at: typeof obj.created_at === 'string' ? obj.created_at : undefined,
    updated_at: typeof obj.updated_at === 'string' ? obj.updated_at : undefined,
  };
}

export function normalizeSelfPromoStats(raw: unknown): SelfPromoCampaignStats | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  return {
    impressions: Number(obj.impressions) || 0,
    slide_views: Number(obj.slide_views) || 0,
    cta_clicks: Number(obj.cta_clicks) || 0,
    copy_clicks: Number(obj.copy_clicks) || 0,
    dismissals: Number(obj.dismissals) || 0,
  };
}

export function normalizeSelfPromoCampaign(raw: unknown): SelfPromoCampaign | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id) return null;

  const rawSlides = Array.isArray(obj.slides) ? obj.slides : [];
  const slides = rawSlides
    .map((slide, index) => normalizeSelfPromoSlide(slide, index))
    .sort((a, b) => a.sort_order - b.sort_order);

  const stats = normalizeSelfPromoStats(obj.stats);
  const rawMaxViews = Number(obj.max_views_per_device);
  const maxViewsPerDevice =
    Number.isFinite(rawMaxViews) && rawMaxViews >= 1
      ? Math.max(1, Math.min(20, Math.floor(rawMaxViews)))
      : 1;

  return {
    id: obj.id,
    slug: typeof obj.slug === 'string' ? obj.slug : '',
    name: typeof obj.name === 'string' ? obj.name : '',
    is_active: Boolean(obj.is_active),
    countdown_seconds: Math.max(0, Math.min(15, Number(obj.countdown_seconds) || 0)),
    show_to_pro: obj.show_to_pro === undefined ? true : Boolean(obj.show_to_pro),
    campaign_version: Math.max(1, Number(obj.campaign_version) || 1),
    max_views_per_device: maxViewsPerDevice,
    created_at: typeof obj.created_at === 'string' ? obj.created_at : '',
    updated_at: typeof obj.updated_at === 'string' ? obj.updated_at : '',
    slides,
    ...(stats ? { stats } : {}),
  };
}

/**
 * Detects current client platform for interstitial analytics tracking.
 * Matches `getInterstitialPlatform()` logic in `interstitialAffiliate.ts`.
 */
export function detectPlatform(): SelfPromoPlatform {
  if (isNative()) return 'android';
  if (typeof window !== 'undefined' && window.innerWidth < 768) {
    return 'web_mobile';
  }
  return 'web_desktop';
}

/**
 * Fetches the active interstitial runtime configuration (`off`, `affiliate`, or `self_promo`),
 * resolving world-targeted affiliate interstitials (`p_world` -> fallback `'all'`).
 * Fails silently and returns `{ active_mode: 'off', affiliate: null, campaign: null }` on error.
 */
export async function fetchInterstitialRuntimeConfig(
  world?: AffiliateWorld | string | null
): Promise<InterstitialRuntimeConfig> {
  try {
    const supabase = createClient();
    const cleanedWorld =
      typeof world === 'string' ? world.trim().toLowerCase() : '';
    const targetWorld: AffiliateWorld = (
      AFFILIATE_WORLDS as readonly string[]
    ).includes(cleanedWorld)
      ? (cleanedWorld as AffiliateWorld)
      : 'all';

    let usedLegacyRuntimeRpc = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let { data, error } = (await (supabase.rpc as any)(
      'get_interstitial_runtime_config',
      { p_world: targetWorld }
    )) as {
      data: Record<string, unknown> | null;
      error: unknown;
    };

    if (error) {
      usedLegacyRuntimeRpc = true;
      // Graceful fallback if DB migration adding p_world is not deployed yet
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const legacy = (await (supabase.rpc as any)(
        'get_interstitial_runtime_config'
      )) as {
        data: Record<string, unknown> | null;
        error: unknown;
      };
      data = legacy.data;
      error = legacy.error;
    }

    if (error || !data || typeof data !== 'object') {
      return DEFAULT_RUNTIME_CONFIG;
    }

    const activeMode = normalizeInterstitialMode(data.active_mode);
    let affiliate: AffiliateLink | null =
      activeMode === 'affiliate' &&
      data.affiliate &&
      typeof data.affiliate === 'object'
        ? (data.affiliate as AffiliateLink)
        : null;

    // Ensure world-targeted resolution via get_active_interstitial_affiliate(p_world)
    // when active_mode is 'affiliate' and runtime RPC was legacy or returned no row.
    if (activeMode === 'affiliate' && (usedLegacyRuntimeRpc || !affiliate)) {
      const resolvedAffiliate = await fetchInterstitialAffiliate(targetWorld);
      if (resolvedAffiliate) {
        affiliate = resolvedAffiliate;
      }
    }

    const campaign =
      activeMode === 'self_promo'
        ? normalizeSelfPromoCampaign(data.campaign)
        : null;

    return {
      active_mode: activeMode,
      affiliate,
      campaign,
    };
  } catch {
    return DEFAULT_RUNTIME_CONFIG;
  }
}

/**
 * Records a self-promotion interstitial event.
 * Non-critical tracking: swallows errors so UI interactions are never disrupted.
 */
export async function recordSelfPromoEvent(
  campaignId: string,
  eventType: SelfPromoEventType,
  slideId?: string | null
): Promise<void> {
  if (!campaignId) return;
  try {
    const supabase = createClient();
    const platform = detectPlatform();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (supabase.rpc as any)('record_self_promo_event', {
      p_campaign_id: campaignId,
      p_slide_id: slideId ?? null,
      p_event_type: eventType,
      p_platform: platform,
    });
  } catch {
    // Non-critical tracking
  }
}

/**
 * Builds the localStorage key used to track per-device views and completion
 * state for a given version of a self-promotion campaign.
 */
export function getSelfPromoSeenKey(
  userId: string,
  campaignId: string,
  campaignVersion: number
): string {
  return 'self_promo_seen_' + userId + '_' + campaignId + '_v' + campaignVersion;
}

/**
 * Builds the localStorage key used to mark a campaign completed by slug
 * (e.g., when a user completes the target destination such as `/elegir-mundo` directly).
 */
export function getSelfPromoCompletedSlugKey(
  userId: string,
  campaignSlug: string,
  campaignVersion = 1
): string {
  return (
    'self_promo_completed_' + userId + '_' + campaignSlug + '_v' + campaignVersion
  );
}

/**
 * Returns the numeric per-device view count for this campaign version.
 * Returns `Infinity` when completed or when a legacy `'true'` value exists
 * (so previously seen campaigns never re-appear).
 */
export function getSelfPromoViewCount(
  userId: string,
  campaignId: string,
  campaignVersion: number,
  campaignSlug?: string | null
): number {
  if (!userId || !campaignId) return 0;

  if (
    campaignSlug &&
    safeStorage.getItem(
      getSelfPromoCompletedSlugKey(userId, campaignSlug, campaignVersion)
    ) === 'true'
  ) {
    return Number.POSITIVE_INFINITY;
  }

  const raw = safeStorage.getItem(
    getSelfPromoSeenKey(userId, campaignId, campaignVersion)
  );
  if (raw === null) return 0;
  if (raw === 'true' || raw === SELF_PROMO_COMPLETED_SENTINEL) {
    return Number.POSITIVE_INFINITY;
  }

  const parsed = parseInt(raw, 10);
  if (Number.isFinite(parsed) && parsed >= 0) {
    return parsed;
  }

  // Treat any unexpected non-empty legacy sentinel as exhausted so users are never spammed
  return Number.POSITIVE_INFINITY;
}

/**
 * Returns true if the given user has already exhausted `maxViewsPerDevice` views
 * or completed this campaign version on this device.
 */
export function hasSeenSelfPromoCampaign(
  userId: string,
  campaignId: string,
  campaignVersion: number,
  maxViewsPerDevice = 1,
  campaignSlug?: string | null
): boolean {
  if (!userId || !campaignId) return false;
  const limit =
    Number.isFinite(maxViewsPerDevice) && maxViewsPerDevice >= 1
      ? Math.floor(maxViewsPerDevice)
      : 1;
  return (
    getSelfPromoViewCount(userId, campaignId, campaignVersion, campaignSlug) >=
    limit
  );
}

/**
 * Increments the per-device view count for this campaign version and returns the new count.
 * Preserves `'completed'` or legacy `'true'` sentinels without downgrading them.
 */
export function incrementSelfPromoCampaignView(
  userId: string,
  campaignId: string,
  campaignVersion: number
): number {
  if (!userId || !campaignId) return 0;
  const key = getSelfPromoSeenKey(userId, campaignId, campaignVersion);
  const raw = safeStorage.getItem(key);

  if (raw === 'true' || raw === SELF_PROMO_COMPLETED_SENTINEL) {
    return Number.POSITIVE_INFINITY;
  }

  const current = raw !== null ? parseInt(raw, 10) : 0;
  const next = Number.isFinite(current) && current >= 0 ? current + 1 : 1;
  safeStorage.setItem(key, String(next));
  return next;
}

/**
 * Backwards-compatible helper that records one view of this campaign version on this device.
 */
export function markSelfPromoCampaignSeen(
  userId: string,
  campaignId: string,
  campaignVersion: number
): void {
  incrementSelfPromoCampaignView(userId, campaignId, campaignVersion);
}

/**
 * Marks this campaign version as permanently completed on this device
 * (e.g., when the user clicks the primary action CTA) so it stops re-appearing.
 */
export function markSelfPromoCampaignCompleted(
  userId: string,
  campaignId: string,
  campaignVersion: number,
  campaignSlug?: string | null
): void {
  if (!userId || !campaignId) return;
  safeStorage.setItem(
    getSelfPromoSeenKey(userId, campaignId, campaignVersion),
    SELF_PROMO_COMPLETED_SENTINEL
  );
  if (campaignSlug) {
    safeStorage.setItem(
      getSelfPromoCompletedSlugKey(userId, campaignSlug, campaignVersion),
      'true'
    );
  }
}

/**
 * Marks a campaign completed on this device by slug (used when the user completes
 * the destination flow directly, e.g., choosing a world on `/elegir-mundo`).
 */
export function markSelfPromoCampaignCompletedBySlug(
  userId: string,
  campaignSlug: string,
  campaignVersion = 1
): void {
  if (!userId || !campaignSlug) return;
  safeStorage.setItem(
    getSelfPromoCompletedSlugKey(userId, campaignSlug, campaignVersion),
    'true'
  );
}
