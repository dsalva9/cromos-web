import type { AffiliateLink } from '@/types/affiliates';

export type InterstitialMode = 'off' | 'affiliate' | 'self_promo';

export type SelfPromoSlideType = 'hero' | 'features' | 'template_spotlight' | 'custom';

export type SelfPromoCtaAction = 'next_slide' | 'link' | 'copy_template' | 'dismiss';

export type SelfPromoEventType =
  | 'impression'
  | 'slide_view'
  | 'cta_click'
  | 'copy_template'
  | 'dismiss';

export type SelfPromoPlatform = 'web_desktop' | 'web_mobile' | 'android';

export interface SelfPromoHighlight {
  icon?: string;
  title: string;
  description?: string;
}

export interface SelfPromoSlide {
  id?: string;
  campaign_id?: string;
  sort_order: number;
  slide_type: SelfPromoSlideType;
  badge_text: string | null;
  meta_pill: string | null;
  title: string;
  subtitle: string | null;
  image_url: string | null;
  secondary_images: string[];
  highlights: SelfPromoHighlight[];
  cta_text: string | null;
  cta_action: SelfPromoCtaAction;
  cta_url: string | null;
  template_id: number | null;
  secondary_cta_text: string | null;
  secondary_cta_url: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface SelfPromoCampaignStats {
  impressions: number;
  slide_views: number;
  cta_clicks: number;
  copy_clicks: number;
  dismissals: number;
}

export interface SelfPromoCampaign {
  id: string;
  slug: string;
  name: string;
  is_active: boolean;
  countdown_seconds: number;
  show_to_pro: boolean;
  campaign_version: number;
  max_views_per_device: number;
  created_at: string;
  updated_at: string;
  slides: SelfPromoSlide[];
  stats?: SelfPromoCampaignStats;
}

export interface InterstitialRuntimeConfig {
  active_mode: InterstitialMode;
  affiliate: AffiliateLink | null;
  campaign: SelfPromoCampaign | null;
}

export interface AdminInterstitialOverview {
  active_mode: InterstitialMode;
  affiliate_interstitial: AffiliateLink | null;
  campaigns: SelfPromoCampaign[];
}

export interface TemplatePickerOption {
  id: number;
  title: string;
  description: string | null;
  image_url: string | null;
  is_featured: boolean;
  total_slots?: number | null;
}

export interface UpsertSelfPromoCampaignInput {
  id?: string | null;
  slug?: string | null;
  name: string;
  countdown_seconds?: number;
  show_to_pro?: boolean;
  is_active?: boolean;
  max_views_per_device?: number;
}
