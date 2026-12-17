import { createClient } from '@/lib/supabase/client';
import { logger } from '@/lib/logger';
import {
  normalizeInterstitialMode,
  normalizeSelfPromoCampaign,
  normalizeSelfPromoSlide,
} from '@/lib/marketplace/interstitialRuntime';
import type { AffiliateLink } from '@/types/affiliates';
import type {
  AdminInterstitialOverview,
  InterstitialMode,
  SelfPromoCampaign,
  SelfPromoSlide,
  TemplatePickerOption,
  UpsertSelfPromoCampaignInput,
} from '@/types/selfPromo';

const PROMO_IMAGES_BUCKET = 'promo-images';
const MAX_PROMO_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB
const ALLOWED_PROMO_IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function toError(err: unknown, fallbackMessage: string): Error {
  if (err instanceof Error && err.message) {
    return err;
  }
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) {
      return new Error(msg);
    }
  }
  return new Error(fallbackMessage);
}

function normalizeOverview(raw: unknown): AdminInterstitialOverview {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const activeMode = normalizeInterstitialMode(obj.active_mode);
  const affiliateInterstitial =
    obj.affiliate_interstitial && typeof obj.affiliate_interstitial === 'object'
      ? (obj.affiliate_interstitial as AffiliateLink)
      : null;

  const rawCampaigns = Array.isArray(obj.campaigns) ? obj.campaigns : [];
  const campaigns: SelfPromoCampaign[] = rawCampaigns
    .map((item) => normalizeSelfPromoCampaign(item))
    .filter((campaign): campaign is SelfPromoCampaign => campaign !== null);

  return {
    active_mode: activeMode,
    affiliate_interstitial: affiliateInterstitial,
    campaigns,
  };
}

/**
 * Fetches the admin interstitial overview: current mutually exclusive mode,
 * interstitial affiliate link (if configured), and all self-promo campaigns with slides & stats.
 */
export async function adminGetInterstitialOverview(): Promise<AdminInterstitialOverview> {
  const supabase = createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase.rpc as any)('admin_get_interstitial_overview');

  if (error) {
    logger.error('Error fetching interstitial overview:', error);
    throw toError(error, 'Error al cargar la configuración de intersticiales');
  }

  return normalizeOverview(data);
}

/**
 * Switches the global interstitial mode ('off' | 'affiliate' | 'self_promo').
 * Server-side RPC enforces mutual exclusivity and returns the updated overview.
 */
export async function adminSetInterstitialMode(
  mode: InterstitialMode,
  campaignId?: string | null
): Promise<AdminInterstitialOverview> {
  const supabase = createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase.rpc as any)('admin_set_interstitial_mode', {
    p_mode: mode,
    p_campaign_id: campaignId ?? null,
  });

  if (error) {
    logger.error('Error updating interstitial mode:', error);
    throw toError(error, 'Error al cambiar el modo de intersticial');
  }

  return normalizeOverview(data);
}

/**
 * Creates or updates a self-promotion campaign and returns its UUID.
 */
export async function adminUpsertSelfPromoCampaign(
  input: UpsertSelfPromoCampaignInput
): Promise<string> {
  const supabase = createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase.rpc as any)('admin_upsert_self_promo_campaign', {
    p_id: input.id ?? null,
    p_slug: input.slug ?? null,
    p_name: input.name,
    p_countdown_seconds: input.countdown_seconds ?? 0,
    p_show_to_pro: input.show_to_pro ?? true,
    p_is_active: input.is_active ?? false,
    p_max_views_per_device: input.max_views_per_device ?? null,
  });

  if (error) {
    logger.error('Error saving self-promo campaign:', error);
    throw toError(error, 'Error al guardar la campaña de autopromoción');
  }

  return String(data);
}

/**
 * Increments a campaign's version so users who previously dismissed it see it again on next login.
 * Returns the new `campaign_version`.
 */
export async function adminResetSelfPromoSeen(campaignId: string): Promise<number> {
  const supabase = createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase.rpc as any)('admin_reset_self_promo_seen', {
    p_campaign_id: campaignId,
  });

  if (error) {
    logger.error('Error resetting self-promo campaign version:', error);
    throw toError(error, 'Error al reiniciar la visibilidad de la campaña');
  }

  return Number(data) || 1;
}

/**
 * Deletes a self-promotion campaign and its slides.
 */
export async function adminDeleteSelfPromoCampaign(campaignId: string): Promise<void> {
  const supabase = createClient();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase.rpc as any)('admin_delete_self_promo_campaign', {
    p_campaign_id: campaignId,
  });

  if (error) {
    logger.error('Error deleting self-promo campaign:', error);
    throw toError(error, 'Error al eliminar la campaña de autopromoción');
  }
}

/**
 * Saves the ordered slides for a self-promotion campaign atomically.
 * Preserves existing slide IDs where applicable and returns the persisted slides list.
 */
export async function adminSaveSelfPromoSlides(
  campaignId: string,
  slides: SelfPromoSlide[]
): Promise<SelfPromoSlide[]> {
  const supabase = createClient();

  const payload = slides.map((slide, index) => ({
    id: slide.id ?? null,
    sort_order: index,
    slide_type: slide.slide_type,
    badge_text: slide.badge_text ?? null,
    meta_pill: slide.meta_pill ?? null,
    title: slide.title,
    subtitle: slide.subtitle ?? null,
    image_url: slide.image_url ?? null,
    secondary_images: Array.isArray(slide.secondary_images) ? slide.secondary_images : [],
    highlights: Array.isArray(slide.highlights) ? slide.highlights : [],
    cta_text: slide.cta_text ?? null,
    cta_action: slide.cta_action,
    cta_url: slide.cta_url ?? null,
    template_id: slide.template_id ?? null,
    secondary_cta_text: slide.secondary_cta_text ?? null,
    secondary_cta_url: slide.secondary_cta_url ?? null,
  }));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase.rpc as any)('admin_save_self_promo_slides', {
    p_campaign_id: campaignId,
    p_slides: payload,
  });

  if (error) {
    logger.error('Error saving self-promo slides:', error);
    throw toError(error, 'Error al guardar los slides de la campaña');
  }

  const savedSlides = Array.isArray(data) ? data : [];
  return savedSlides
    .map((slide, index) => normalizeSelfPromoSlide(slide, index))
    .sort((a, b) => a.sort_order - b.sort_order);
}

/**
 * Uploads a slide image to the `promo-images` Supabase Storage bucket.
 * Enforces max 5MB size and JPG/PNG/WebP MIME types before upload, and returns the public URL.
 */
export async function uploadPromoSlideImage(file: File): Promise<string> {
  if (!file || file.size === 0) {
    throw new Error('La imagen está vacía.');
  }

  const extFromMime = ALLOWED_PROMO_IMAGE_TYPES[file.type];
  if (!extFromMime) {
    throw new Error('Formato no soportado. Usa JPG, PNG o WebP.');
  }

  if (file.size > MAX_PROMO_IMAGE_BYTES) {
    throw new Error('La imagen excede el límite de 5MB.');
  }

  const supabase = createClient();
  const fileName = `${crypto.randomUUID()}.${extFromMime}`;

  const { error: uploadError } = await supabase.storage
    .from(PROMO_IMAGES_BUCKET)
    .upload(fileName, file, {
      cacheControl: '31536000',
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    logger.error('Error uploading promo slide image:', uploadError);
    throw toError(uploadError, 'Error al subir la imagen del slide');
  }

  const { data: urlData } = supabase.storage
    .from(PROMO_IMAGES_BUCKET)
    .getPublicUrl(fileName);

  return urlData.publicUrl;
}

interface TemplatePickerRow {
  id: number;
  title: string;
  description: string | null;
  image_url: string | null;
  is_featured: boolean;
  template_pages?: Array<{ slots_count: number | null }> | null;
}

/**
 * Fetches public, non-deleted collection templates ordered by official/featured status,
 * featured priority, and popularity for 1-click selection in the admin promo slide editor.
 */
export async function fetchTemplatesForPromoPicker(): Promise<TemplatePickerOption[]> {
  const supabase = createClient();

  const { data, error } = await supabase
    .from('collection_templates')
    .select(
      'id, title, description, image_url, is_featured, featured_priority, copies_count, template_pages(slots_count)'
    )
    .eq('is_public', true)
    .is('deleted_at', null)
    .is('suspended_at', null)
    .order('is_featured', { ascending: false })
    .order('featured_priority', { ascending: true, nullsFirst: false })
    .order('copies_count', { ascending: false, nullsFirst: false })
    .limit(150);

  if (!error && Array.isArray(data)) {
    return (data as unknown as TemplatePickerRow[]).map((row) => {
      const totalSlots = Array.isArray(row.template_pages)
        ? row.template_pages.reduce((sum, page) => sum + (Number(page?.slots_count) || 0), 0)
        : null;

      return {
        id: row.id,
        title: row.title,
        description: row.description ?? null,
        image_url: row.image_url ?? null,
        is_featured: Boolean(row.is_featured),
        total_slots: totalSlots,
      };
    });
  }

  // Fallback without template_pages join in case of RLS or relationship constraints
  const { data: fallbackData, error: fallbackError } = await supabase
    .from('collection_templates')
    .select('id, title, description, image_url, is_featured, featured_priority, copies_count')
    .eq('is_public', true)
    .is('deleted_at', null)
    .is('suspended_at', null)
    .order('is_featured', { ascending: false })
    .order('featured_priority', { ascending: true, nullsFirst: false })
    .order('copies_count', { ascending: false, nullsFirst: false })
    .limit(150);

  if (fallbackError) {
    logger.error('Error fetching templates for promo picker:', fallbackError);
    throw toError(fallbackError, 'Error al cargar las plantillas disponibles');
  }

  return (fallbackData || []).map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description ?? null,
    image_url: row.image_url ?? null,
    is_featured: Boolean(row.is_featured),
    total_slots: null,
  }));
}
