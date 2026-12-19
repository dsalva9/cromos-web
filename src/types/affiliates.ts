/**
 * Image configuration for per-viewport zoom and position control.
 */
export interface ImageViewConfig {
  scale: number;
  x: number;
  y: number;
}

export interface ImageConfig {
  mobile: ImageViewConfig;
  desktop: ImageViewConfig;
}

export const DEFAULT_IMAGE_CONFIG: ImageConfig = {
  mobile: { scale: 1, x: 0, y: 0 },
  desktop: { scale: 1, x: 0, y: 0 },
};

export type AffiliateWorld =
  | 'all'
  | 'football'
  | 'pokemon'
  | 'kiosco'
  | 'tcg'
  | 'sports';

export const AFFILIATE_WORLDS: readonly AffiliateWorld[] = [
  'all',
  'football',
  'pokemon',
  'kiosco',
  'tcg',
  'sports',
] as const;

export const AFFILIATE_WORLD_META: Record<
  AffiliateWorld,
  { label: string; shortLabel: string; emoji: string; badgeClass: string }
> = {
  all: {
    label: 'Todos los mundos (Fallback)',
    shortLabel: 'Todos',
    emoji: '🌍',
    badgeClass: 'bg-zinc-700/80 text-zinc-200 border-zinc-600',
  },
  football: {
    label: 'Fútbol',
    shortLabel: 'Fútbol',
    emoji: '⚽',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  pokemon: {
    label: 'Pokémon',
    shortLabel: 'Pokémon',
    emoji: '⚡',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  kiosco: {
    label: 'Kiosco y Pop',
    shortLabel: 'Kiosco',
    emoji: '🏪',
    badgeClass: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
  },
  tcg: {
    label: 'Otros TCG',
    shortLabel: 'TCG',
    emoji: '🃏',
    badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  },
  sports: {
    label: 'Otros Deportes',
    shortLabel: 'Deportes',
    emoji: '🏀',
    badgeClass: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  },
};

/**
 * Affiliate link type for marketplace sponsored content and email promotions.
 * Maps to the `affiliate_links` table in Supabase.
 */
export interface AffiliateLink {
  id: string;
  placement: 'banner' | 'card_1' | 'card_2' | 'email' | 'interstitial';
  world?: AffiliateWorld | null;
  image_url: string;
  title: string;
  subtitle: string;
  rating: number | null;
  destination_url: string;
  is_active: boolean;
  image_config: ImageConfig;
  cta_text?: string | null;
  created_at: string;
  updated_at: string;
}

export type AffiliatePlacement = AffiliateLink['placement'];

export interface InterstitialStats {
  impressions: number;
  clicks: number;
  dismissals: number;
}

export interface AffiliateLinkStats {
  affiliate_link_id: string;
  impressions_30d: number;
  clicks_30d: number;
  dismissals_30d: number;
  impressions_total: number;
  clicks_total: number;
  dismissals_total: number;
}
