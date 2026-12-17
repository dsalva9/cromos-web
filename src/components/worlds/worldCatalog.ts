import { isTemplateCategory, type TemplateCategory } from '@/types/v1.6.0';

export const PREFERRED_WORLD_STORAGE_KEY = 'cambiocromos_preferred_world';

export type PreferredWorld = 'all' | TemplateCategory;

export const WORLD_ORDER: readonly TemplateCategory[] = [
  'football',
  'pokemon',
  'kiosco',
  'tcg',
  'sports',
] as const;

export interface WorldCatalogMeta {
  id: TemplateCategory;
  /** Default Spanish title (overridden by next-intl `worlds.items.<id>.title`) */
  defaultTitle: string;
  /** Default Spanish examples subtitle (overridden by next-intl `worlds.items.<id>.subtitle`) */
  defaultSubtitle: string;
  /** Curated real Supabase covers: [centerHero, leftCard, rightCard] */
  fallbackCovers: readonly [string, string, string];
  /** Album cover orientation for crisp framing inside the fanned cover strip */
  coverOrientation: 'portrait' | 'landscape';
  /** Soft backdrop gradient behind fanned covers */
  stageClass: string;
  /** Subtle icon/accent pill style */
  iconChipClass: string;
}

const STORAGE_BASE =
  'https://cuzuzitadwmrlocqhhtu.supabase.co/storage/v1/object/public/template-images';

export const WORLD_CATALOG_META: Record<TemplateCategory, WorldCatalogMeta> = {
  football: {
    id: 'football',
    defaultTitle: 'Fútbol',
    defaultSubtitle: 'LaLiga, Megacracks, Adrenalyn XL, Mundial 2026',
    fallbackCovers: [
      `${STORAGE_BASE}/LALIGA_2025-26.png`,
      `${STORAGE_BASE}/MEGACRACKS_2025-26.png`,
      `${STORAGE_BASE}/panini_adrenalyn_fifa_365_2027.webp`,
    ],
    coverOrientation: 'portrait',
    stageClass:
      'from-emerald-50 via-amber-50/60 to-emerald-100/75 dark:from-emerald-950/50 dark:via-gray-900 dark:to-gray-800/90',
    iconChipClass:
      'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-700/60',
  },
  pokemon: {
    id: 'pokemon',
    defaultTitle: 'Pokémon',
    defaultSubtitle:
      '151, Evoluciones Prismáticas, 30.º Aniversario y expansiones JCC',
    fallbackCovers: [
      `${STORAGE_BASE}/pokemon_escarlata_purpura_151.webp`,
      `${STORAGE_BASE}/pokemon_evoluciones_prismaticas.webp`,
      `${STORAGE_BASE}/pokemon_celebracion_30_aniversario.webp`,
    ],
    coverOrientation: 'landscape',
    stageClass:
      'from-amber-50 via-yellow-50/80 to-orange-100/70 dark:from-amber-950/45 dark:via-gray-900 dark:to-gray-800/90',
    iconChipClass:
      'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700/60',
  },
  kiosco: {
    id: 'kiosco',
    defaultTitle: 'Kiosco y Pop',
    defaultSubtitle: 'Minecraft, Dragon Ball, SuperThings, cine y series',
    fallbackCovers: [
      `${STORAGE_BASE}/panini_minecraft_challenges.webp`,
      `${STORAGE_BASE}/panini_dragon_ball_daima.webp`,
      `${STORAGE_BASE}/superthings_power_super_card_game.webp`,
    ],
    coverOrientation: 'landscape',
    stageClass:
      'from-teal-50 via-emerald-50/70 to-sky-100/70 dark:from-teal-950/45 dark:via-gray-900 dark:to-gray-800/90',
    iconChipClass:
      'bg-teal-100 text-teal-900 border-teal-300 dark:bg-teal-950/70 dark:text-teal-200 dark:border-teal-700/60',
  },
  tcg: {
    id: 'tcg',
    defaultTitle: 'Otros TCG',
    defaultSubtitle: 'One Piece Card Game, Magic: The Gathering, Lorcana',
    fallbackCovers: [
      `${STORAGE_BASE}/onepiece_op17_worlds_strongest_warriors.webp`,
      `${STORAGE_BASE}/mtg_final_fantasy.webp`,
      `${STORAGE_BASE}/lorcana_hyperia_city.webp`,
    ],
    coverOrientation: 'landscape',
    stageClass:
      'from-violet-50 via-purple-50/70 to-indigo-100/70 dark:from-violet-950/45 dark:via-gray-900 dark:to-gray-800/90',
    iconChipClass:
      'bg-violet-100 text-violet-900 border-violet-300 dark:bg-violet-950/70 dark:text-violet-200 dark:border-violet-700/60',
  },
  sports: {
    id: 'sports',
    defaultTitle: 'Otros Deportes',
    defaultSubtitle: 'NBA, Fórmula 1, EuroLeague, tenis y motor',
    fallbackCovers: [
      `${STORAGE_BASE}/topps_nba_flagship_2025_26.webp`,
      `${STORAGE_BASE}/topps_f1_turbo_attax_2026.webp`,
      `${STORAGE_BASE}/panini_euroleague_2025_26.webp`,
    ],
    coverOrientation: 'landscape',
    stageClass:
      'from-blue-50 via-sky-50/70 to-indigo-100/70 dark:from-blue-950/45 dark:via-gray-900 dark:to-gray-800/90',
    iconChipClass:
      'bg-blue-100 text-blue-900 border-blue-300 dark:bg-blue-950/70 dark:text-blue-200 dark:border-blue-700/60',
  },
};

export interface WorldCatalogSummaryRow {
  category: TemplateCategory;
  collections_count: number;
  active_ads_count: number;
  match_duplicates_count: number;
  cover_urls: string[];
}

export type WorldCatalogSummaryMap = Record<
  TemplateCategory,
  WorldCatalogSummaryRow
>;

function isRenderableCoverUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  // Prefer lightweight remote URLs or local assets over inline data URIs
  return trimmed.startsWith('https://') || trimmed.startsWith('/');
}

/**
 * Merges live RPC `cover_urls` with curated verified Supabase fallbacks so every
 * world card always renders a crisp 3-cover layered fan.
 */
export function resolveWorldCovers(
  category: TemplateCategory,
  liveUrls?: unknown
): [string, string, string] {
  const fallbacks = WORLD_CATALOG_META[category].fallbackCovers;
  const unique: string[] = [];

  if (Array.isArray(liveUrls)) {
    for (const rawUrl of liveUrls) {
      if (isRenderableCoverUrl(rawUrl) && !unique.includes(rawUrl)) {
        unique.push(rawUrl);
        if (unique.length === 3) break;
      }
    }
  }

  for (const fallback of fallbacks) {
    if (unique.length === 3) break;
    if (!unique.includes(fallback)) {
      unique.push(fallback);
    }
  }

  return [
    unique[0] ?? fallbacks[0],
    unique[1] ?? fallbacks[1],
    unique[2] ?? fallbacks[2],
  ];
}

export function buildDefaultWorldCatalogSummary(): WorldCatalogSummaryMap {
  return {
    football: {
      category: 'football',
      collections_count: 0,
      active_ads_count: 0,
      match_duplicates_count: 0,
      cover_urls: [...WORLD_CATALOG_META.football.fallbackCovers],
    },
    pokemon: {
      category: 'pokemon',
      collections_count: 0,
      active_ads_count: 0,
      match_duplicates_count: 0,
      cover_urls: [...WORLD_CATALOG_META.pokemon.fallbackCovers],
    },
    kiosco: {
      category: 'kiosco',
      collections_count: 0,
      active_ads_count: 0,
      match_duplicates_count: 0,
      cover_urls: [...WORLD_CATALOG_META.kiosco.fallbackCovers],
    },
    tcg: {
      category: 'tcg',
      collections_count: 0,
      active_ads_count: 0,
      match_duplicates_count: 0,
      cover_urls: [...WORLD_CATALOG_META.tcg.fallbackCovers],
    },
    sports: {
      category: 'sports',
      collections_count: 0,
      active_ads_count: 0,
      match_duplicates_count: 0,
      cover_urls: [...WORLD_CATALOG_META.sports.fallbackCovers],
    },
  };
}

export function normalizeWorldCatalogSummary(
  raw: unknown
): WorldCatalogSummaryMap {
  const summary = buildDefaultWorldCatalogSummary();
  if (!Array.isArray(raw)) return summary;

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const rawCat = typeof row.category === 'string' ? row.category.trim() : '';
    if (!isTemplateCategory(rawCat)) continue;

    summary[rawCat] = {
      category: rawCat,
      collections_count: Math.max(0, Number(row.collections_count) || 0),
      active_ads_count: Math.max(0, Number(row.active_ads_count) || 0),
      match_duplicates_count: Math.max(
        0,
        Number(row.match_duplicates_count) || 0
      ),
      cover_urls: resolveWorldCovers(rawCat, row.cover_urls),
    };
  }

  return summary;
}

export function isPreferredWorld(
  value: string | null | undefined
): value is PreferredWorld {
  return value === 'all' || isTemplateCategory(value);
}
