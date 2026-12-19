import { isTemplateCategory, type TemplateCategory } from '@/types/v1.6.0';
import { safeStorage } from '@/lib/safeStorage';

export {
  TEMPLATE_CATEGORIES,
  isTemplateCategory,
  type TemplateCategory,
} from '@/types/v1.6.0';

export type TemplateOriginFilter = 'official' | 'community' | 'all';
export type TemplateSortOption = 'recent' | 'active' | 'popular' | 'rating';
export type PreferredWorld = 'all' | TemplateCategory;

export const DEFAULT_TEMPLATE_SORT: TemplateSortOption = 'popular';

export const PREFERRED_WORLD_STORAGE_KEY = 'cambiocromos_preferred_world';

export const COLLECTORS_COLD_START_THRESHOLD = 10;
export const NEW_COLLECTION_WINDOW_DAYS = 60;
export const RATING_MIN_COUNT_THRESHOLD = 3;

export const NICHE_WORLD_CATEGORIES: readonly TemplateCategory[] = [
  'pokemon',
  'kiosco',
  'sports',
  'tcg',
] as const;

export interface TemplateLiquidityMetrics {
  active_collectors_count?: number | null;
  marketplace_ads_count?: number | null;
  match_duplicates_count?: number | null;
  user_copy_id?: number | null;
  user_completion_pct?: number | null;
}

export function isCardWorld(category?: string | null): boolean {
  return category === 'pokemon' || category === 'tcg';
}

export function isNicheWorld(category?: TemplateCategory | null): boolean {
  if (!category) return false;
  return (NICHE_WORLD_CATEGORIES as readonly string[]).includes(category);
}

export function getDefaultOriginForWorld(
  category?: TemplateCategory | null
): TemplateOriginFilter {
  return isNicheWorld(category) ? 'all' : 'official';
}

export function isTemplateSortOption(
  value: string | null | undefined
): value is TemplateSortOption {
  return (
    value === 'recent' ||
    value === 'active' ||
    value === 'popular' ||
    value === 'rating'
  );
}

export function isPreferredWorld(
  value: string | null | undefined
): value is PreferredWorld {
  return value === 'all' || isTemplateCategory(value);
}

export function shouldShowRating(ratingCount?: number | null): boolean {
  return (ratingCount ?? 0) >= RATING_MIN_COUNT_THRESHOLD;
}

export function getEffectiveCollectorsCount(
  activeCollectorsCount?: number | null,
  copiesCount?: number | null
): number {
  if (typeof activeCollectorsCount === 'number' && Number.isFinite(activeCollectorsCount)) {
    return Math.max(0, Math.floor(activeCollectorsCount));
  }
  return Math.max(0, Math.floor(copiesCount ?? 0));
}

export function isNewCollection(createdAt?: string | null): boolean {
  if (!createdAt) return false;
  const createdMs = Date.parse(createdAt);
  if (Number.isNaN(createdMs)) return false;
  const ageMs = Date.now() - createdMs;
  const maxAgeMs = NEW_COLLECTION_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  // Allow up to 24h clock skew for freshly created collections
  return ageMs >= -24 * 60 * 60 * 1000 && ageMs <= maxAgeMs;
}

export function buildCollectionAlertHref(params: {
  templateId: string | number;
  title: string;
  userCopyId?: number | null;
}): string {
  const query = new URLSearchParams();
  query.set('search', params.title);
  query.set('template', String(params.templateId));
  query.set('templateName', params.title);
  if (params.userCopyId != null) {
    query.set('collection', String(params.userCopyId));
  }
  return `/alertas?${query.toString()}`;
}

export function readPreferredWorldFromStorage(): PreferredWorld | null {
  const stored = safeStorage.getItem(PREFERRED_WORLD_STORAGE_KEY);
  return isPreferredWorld(stored) ? stored : null;
}
