import { createClient } from '@/lib/supabase/client';
import { isNative } from '@/lib/platform';
import { safeStorage } from '@/lib/safeStorage';
import type { AffiliateLink } from '@/types/affiliates';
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

  return {
    id: obj.id,
    slug: typeof obj.slug === 'string' ? obj.slug : '',
    name: typeof obj.name === 'string' ? obj.name : '',
    is_active: Boolean(obj.is_active),
    countdown_seconds: Math.max(0, Math.min(15, Number(obj.countdown_seconds) || 0)),
    show_to_pro: obj.show_to_pro === undefined ? true : Boolean(obj.show_to_pro),
    campaign_version: Math.max(1, Number(obj.campaign_version) || 1),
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
 * Fetches the active interstitial runtime configuration (`off`, `affiliate`, or `self_promo`).
 * Fails silently and returns `{ active_mode: 'off', affiliate: null, campaign: null }` on error.
 */
export async function fetchInterstitialRuntimeConfig(): Promise<InterstitialRuntimeConfig> {
  try {
    const supabase = createClient();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = (await (supabase.rpc as any)('get_interstitial_runtime_config')) as {
      data: Record<string, unknown> | null;
      error: unknown;
    };

    if (error || !data || typeof data !== 'object') {
      return DEFAULT_RUNTIME_CONFIG;
    }

    const activeMode = normalizeInterstitialMode(data.active_mode);
    const affiliate =
      activeMode === 'affiliate' && data.affiliate && typeof data.affiliate === 'object'
        ? (data.affiliate as AffiliateLink)
        : null;
    const campaign =
      activeMode === 'self_promo' ? normalizeSelfPromoCampaign(data.campaign) : null;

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
 * Builds the localStorage key used to track whether a user has already seen a given
 * version of a self-promotion campaign.
 */
export function getSelfPromoSeenKey(
  userId: string,
  campaignId: string,
  campaignVersion: number
): string {
  return 'self_promo_seen_' + userId + '_' + campaignId + '_v' + campaignVersion;
}

/**
 * Returns true if the given user has already seen this version of the campaign on this device.
 */
export function hasSeenSelfPromoCampaign(
  userId: string,
  campaignId: string,
  campaignVersion: number
): boolean {
  if (!userId || !campaignId) return false;
  return safeStorage.getItem(getSelfPromoSeenKey(userId, campaignId, campaignVersion)) !== null;
}

/**
 * Marks this version of the self-promotion campaign as seen for the given user.
 */
export function markSelfPromoCampaignSeen(
  userId: string,
  campaignId: string,
  campaignVersion: number
): void {
  if (!userId || !campaignId) return;
  safeStorage.setItem(getSelfPromoSeenKey(userId, campaignId, campaignVersion), 'true');
}
