'use client';
/* eslint-disable @next/next/no-img-element -- World covers load from Supabase template-images and support graceful per-image fallback */

import { useEffect, useState, useCallback, type ComponentType } from 'react';
import { useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import {
  ArrowRight,
  ArrowLeftRight,
  Check,
  Compass,
  Layers,
  Loader2,
  Medal,
  Sparkles,
  Star,
  Store,
  Trophy,
  BookOpen,
  Gift,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  useSupabaseClient,
  useUser,
} from '@/components/providers/SupabaseProvider';
import { useRouter } from '@/hooks/use-router';
import { safeStorage } from '@/lib/safeStorage';
import {
  markSelfPromoCampaignCompletedBySlug,
  WORLDS_LAUNCH_PROMO_SLUG,
} from '@/lib/marketplace/interstitialRuntime';
import { isTemplateCategory, type TemplateCategory } from '@/types/v1.6.0';
import {
  buildDefaultWorldCatalogSummary,
  normalizeWorldCatalogSummary,
  PREFERRED_WORLD_STORAGE_KEY,
  WORLD_CATALOG_META,
  WORLD_ORDER,
  type PreferredWorld,
  type WorldCatalogSummaryMap,
} from './worldCatalog';

const WORLD_ICONS: Record<
  TemplateCategory,
  ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
> = {
  football: Trophy,
  pokemon: Sparkles,
  kiosco: Star,
  tcg: Layers,
  sports: Medal,
};

interface WorldCoverFanProps {
  world: TemplateCategory;
  covers: string[];
  worldTitle: string;
}

function WorldCoverFan({ world, covers, worldTitle }: WorldCoverFanProps) {
  const meta = WORLD_CATALOG_META[world];
  const isPortrait = meta.coverOrientation === 'portrait';

  // Per-slot fallback tracking in case a remote cover fails to load
  const [slotUrls, setSlotUrls] = useState<[string, string, string]>([
    covers[0] || meta.fallbackCovers[0],
    covers[1] || meta.fallbackCovers[1],
    covers[2] || meta.fallbackCovers[2],
  ]);

  useEffect(() => {
    setSlotUrls([
      covers[0] || meta.fallbackCovers[0],
      covers[1] || meta.fallbackCovers[1],
      covers[2] || meta.fallbackCovers[2],
    ]);
  }, [covers, meta.fallbackCovers]);

  const handleImgError = (slotIndex: 0 | 1 | 2) => {
    setSlotUrls((prev) => {
      const fallback = meta.fallbackCovers[slotIndex];
      if (prev[slotIndex] === fallback) return prev;
      const next: [string, string, string] = [...prev];
      next[slotIndex] = fallback;
      return next;
    });
  };

  const [centerCover, leftCover, rightCover] = slotUrls;

  return (
    <div
      className={cn(
        'relative w-full h-[142px] sm:h-[156px] rounded-2xl overflow-hidden border border-black/10 dark:border-white/10 bg-gradient-to-br px-3 pt-4 pb-3 select-none',
        meta.stageClass
      )}
    >
      {/* Subtle sunlit radial accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 w-48 h-28 rounded-full bg-[#FFC000]/20 dark:bg-[#FFC000]/10 blur-2xl"
      />

      {isPortrait ? (
        <div className="relative flex items-center justify-center h-full">
          {/* Left tilted sticker album */}
          <div className="absolute left-[11%] sm:left-[12%] top-1/2 -translate-y-[46%] w-[31%] max-w-[92px] aspect-[3/4] rounded-xl overflow-hidden bg-white dark:bg-gray-900 border-2 border-white dark:border-gray-700 shadow-md -rotate-10 transition-transform duration-200 group-hover:-rotate-12 group-hover:-translate-x-1">
            <img
              src={leftCover}
              alt=""
              loading="lazy"
              draggable={false}
              onError={() => handleImgError(1)}
              className="w-full h-full object-cover object-top"
            />
          </div>

          {/* Right tilted sticker album */}
          <div className="absolute right-[11%] sm:right-[12%] top-1/2 -translate-y-[46%] w-[31%] max-w-[92px] aspect-[3/4] rounded-xl overflow-hidden bg-white dark:bg-gray-900 border-2 border-white dark:border-gray-700 shadow-md rotate-10 transition-transform duration-200 group-hover:rotate-12 group-hover:translate-x-1">
            <img
              src={rightCover}
              alt=""
              loading="lazy"
              draggable={false}
              onError={() => handleImgError(2)}
              className="w-full h-full object-cover object-top"
            />
          </div>

          {/* Center hero album */}
          <div className="relative z-10 w-[37%] max-w-[106px] aspect-[3/4] rounded-xl overflow-hidden bg-white dark:bg-gray-900 border-[2.5px] border-black dark:border-[#FFC000] ring-2 ring-white/90 dark:ring-gray-900 shadow-[0_10px_22px_-6px_rgba(0,0,0,0.35)] transition-transform duration-200 group-hover:scale-[1.04]">
            <img
              src={centerCover}
              alt={worldTitle}
              draggable={false}
              onError={() => handleImgError(0)}
              className="w-full h-full object-cover object-top"
            />
          </div>
        </div>
      ) : (
        <div className="relative flex items-center justify-center h-full">
          {/* Left tilted landscape set */}
          <div className="absolute left-1 sm:left-2 top-1/2 -translate-y-[48%] w-[48%] max-w-[162px] aspect-[16/10] rounded-xl overflow-hidden bg-white dark:bg-gray-900 border-2 border-white dark:border-gray-700 shadow-md -rotate-6 transition-transform duration-200 group-hover:-rotate-8 group-hover:-translate-x-1">
            <img
              src={leftCover}
              alt=""
              loading="lazy"
              draggable={false}
              onError={() => handleImgError(1)}
              className="w-full h-full object-cover"
            />
          </div>

          {/* Right tilted landscape set */}
          <div className="absolute right-1 sm:right-2 top-1/2 -translate-y-[48%] w-[48%] max-w-[162px] aspect-[16/10] rounded-xl overflow-hidden bg-white dark:bg-gray-900 border-2 border-white dark:border-gray-700 shadow-md rotate-6 transition-transform duration-200 group-hover:rotate-8 group-hover:translate-x-1">
            <img
              src={rightCover}
              alt=""
              loading="lazy"
              draggable={false}
              onError={() => handleImgError(2)}
              className="w-full h-full object-cover"
            />
          </div>

          {/* Center hero set */}
          <div className="relative z-10 w-[64%] max-w-[208px] aspect-[16/10] rounded-xl overflow-hidden bg-white dark:bg-gray-900 border-[2.5px] border-black dark:border-[#FFC000] ring-2 ring-white/90 dark:ring-gray-900 shadow-[0_12px_26px_-6px_rgba(0,0,0,0.38)] transition-transform duration-200 group-hover:scale-[1.04]">
            <img
              src={centerCover}
              alt={worldTitle}
              draggable={false}
              onError={() => handleImgError(0)}
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export interface WorldPickerViewProps {
  initialSummary?: WorldCatalogSummaryMap;
}

export function WorldPickerView({ initialSummary }: WorldPickerViewProps) {
  const { user } = useUser();
  const supabase = useSupabaseClient();
  const router = useRouter();
  const locale = useLocale();
  const searchParams = useSearchParams();
  const t = useTranslations('worlds');

  const isOnboarding = searchParams.get('onboarding') === '1';

  const safeT = useCallback(
    (
      key: string,
      fallback: string,
      values?: Record<string, string | number>
    ): string => {
      if (t.has(key)) {
        return t(key, values);
      }
      if (!values) return fallback;
      return fallback.replace(/\{(\w+)\}/g, (_, k: string) =>
        values[k] !== undefined ? String(values[k]) : `{${k}}`
      );
    },
    [t]
  );

  const [summary, setSummary] = useState<WorldCatalogSummaryMap>(
    () => initialSummary ?? buildDefaultWorldCatalogSummary()
  );
  const [selectedWorld, setSelectedWorld] = useState<TemplateCategory | null>(
    null
  );
  const [submittingWorld, setSubmittingWorld] =
    useState<PreferredWorld | null>(null);

  // Restore previously chosen world from localStorage (when returning to change world)
  useEffect(() => {
    const stored = safeStorage.getItem(PREFERRED_WORLD_STORAGE_KEY);
    if (stored && isTemplateCategory(stored)) {
      setSelectedWorld(stored);
    }
  }, []);

  // Fetch fresh live counts & covers from get_world_catalog_summary() RPC
  useEffect(() => {
    let cancelled = false;

    const loadSummary = async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data, error } = await (supabase.rpc as any)(
          'get_world_catalog_summary'
        );
        if (cancelled || error || !data) return;
        setSummary(normalizeWorldCatalogSummary(data));
      } catch {
        // Graceful fallback — curated verified Supabase covers already render
      }
    };

    void loadSummary();
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  const getWorldTitle = useCallback(
    (world: TemplateCategory): string =>
      safeT(`items.${world}.title`, WORLD_CATALOG_META[world].defaultTitle),
    [safeT]
  );

  const getWorldSubtitle = useCallback(
    (world: TemplateCategory): string =>
      safeT(
        `items.${world}.subtitle`,
        WORLD_CATALOG_META[world].defaultSubtitle
      ),
    [safeT]
  );

  const commitAndNavigate = useCallback(
    async (world: PreferredWorld) => {
      if (submittingWorld !== null) return;
      setSubmittingWorld(world);

      // 1. Persist preference immediately in localStorage
      safeStorage.setItem(PREFERRED_WORLD_STORAGE_KEY, world);

      // 2. If authenticated, mark launch promo completed on this device so users
      // who already picked a world are never nagged again, and persist to DB.
      if (user?.id) {
        markSelfPromoCampaignCompletedBySlug(
          user.id,
          WORLDS_LAUNCH_PROMO_SLUG,
          1
        );

        try {
          // Non-blocking with brief ceiling so navigation stays snappy even on slow networks
          await Promise.race([
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (supabase.rpc as any)('set_preferred_world', { p_world: world }),
            new Promise<void>((resolve) => setTimeout(resolve, 600)),
          ]);
        } catch {
          // Graceful fallback: localStorage already holds the selected world
        }
      }

      // 3. Navigate to authenticated /templates or guest /albumes
      const basePath = user ? '/templates' : '/albumes';
      const targetUrl =
        world === 'all'
          ? basePath
          : `${basePath}?category=${encodeURIComponent(world)}`;

      router.push(targetUrl);
    },
    [submittingWorld, user, supabase, router]
  );

  const handleCardClick = (world: TemplateCategory) => {
    if (submittingWorld !== null) return;
    if (selectedWorld === world) {
      // Second tap on an already-selected card enters immediately
      void commitAndNavigate(world);
      return;
    }
    setSelectedWorld(world);
  };

  const numberLocale =
    locale === 'en' ? 'en-US' : locale === 'pt' ? 'pt-BR' : 'es-ES';

  const selectedWorldTitle = selectedWorld
    ? getWorldTitle(selectedWorld)
    : null;

  // Responsive 5-card grid placement:
  // Mobile: 1 col | Tablet (md): 2 cols (5th centered) | Desktop (lg): 3 top + 2 centered bottom
  const getGridItemClass = (index: number): string => {
    if (index === 3) {
      return 'lg:col-start-2 lg:col-span-2';
    }
    if (index === 4) {
      return 'md:col-span-2 md:max-w-[calc(50%-0.5rem)] md:mx-auto md:w-full lg:max-w-none lg:mx-0 lg:col-span-2';
    }
    return 'lg:col-span-2';
  };

  return (
    <div className="min-h-[calc(100dvh-var(--header-height,4rem))] w-full overflow-x-clip bg-gradient-to-b from-[#FFFDF7] via-gray-50 to-gray-100/80 dark:from-gray-950 dark:via-gray-900 dark:to-gray-950">
      <div className="container mx-auto max-w-6xl px-4 sm:px-6 pt-6 sm:pt-10 pb-10 sm:pb-14">
        {/* Hero Header */}
        <header className="text-center max-w-2xl mx-auto mb-7 sm:mb-10">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFFBEB] dark:bg-amber-950/50 border-2 border-black dark:border-[#FFC000] text-[11px] sm:text-xs font-black uppercase tracking-wider text-gray-900 dark:text-[#FFC000] shadow-[0_2px_0_#000] dark:shadow-none mb-3.5">
            {isOnboarding ? (
              <Gift className="h-3.5 w-3.5 stroke-[2.5] shrink-0 text-amber-600 dark:text-[#FFC000]" />
            ) : (
              <Compass className="h-3.5 w-3.5 stroke-[2.5] shrink-0" />
            )}
            <span>
              {isOnboarding
                ? safeT(
                    'onboardingBonusBadge',
                    'Paso 2 de 2 · Elige tu mundo y añade 1 colección para ganar +25 créditos'
                  )
                : safeT('badge', 'Mundos de colecciones')}
            </span>
          </div>

          <h1 className="text-2xl sm:text-4xl font-black text-gray-900 dark:text-white tracking-tight leading-[1.12]">
            {safeT('title', '¿Qué coleccionas hoy?')}
          </h1>

          <p className="mt-2.5 text-sm sm:text-base font-medium text-gray-600 dark:text-gray-300 leading-relaxed">
            {safeT(
              'subtitle',
              'Elige tu mundo principal para entrar directo a sus colecciones, anuncios del Marketplace y repetidos en Match. Podrás cambiar cuando quieras.'
            )}
          </p>
        </header>

        {/* 5 World Cards Grid */}
        <div
          role="radiogroup"
          aria-label={safeT('gridAriaLabel', 'Elige tu mundo de colecciones')}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4 sm:gap-5"
        >
          {WORLD_ORDER.map((worldId, idx) => {
            const meta = WORLD_CATALOG_META[worldId];
            const stats = summary[worldId];
            const Icon = WORLD_ICONS[worldId];
            const title = getWorldTitle(worldId);
            const subtitle = getWorldSubtitle(worldId);
            const isSelected = selectedWorld === worldId;
            const isSubmittingThis = submittingWorld === worldId;

            const hasCollections = stats.collections_count > 0;
            const hasAds = stats.active_ads_count > 0;
            const hasMatchDupes = stats.match_duplicates_count > 0;
            const hasAnyPositiveSupply =
              hasCollections || hasAds || hasMatchDupes;

            return (
              <button
                key={worldId}
                type="button"
                role="radio"
                aria-checked={isSelected}
                data-testid={`world-card-${worldId}`}
                disabled={submittingWorld !== null}
                onClick={() => handleCardClick(worldId)}
                className={cn(
                  'group relative text-left rounded-2xl p-3.5 sm:p-4 flex flex-col transition-all duration-200 cursor-pointer focus:outline-none focus-visible:ring-4 focus-visible:ring-[#FFC000]/50 disabled:cursor-wait',
                  getGridItemClass(idx),
                  isSelected
                    ? 'border-2 border-black bg-[#FFFBEB] dark:bg-amber-950/30 dark:border-[#FFC000] ring-4 ring-[#FFC000]/25 shadow-[0_6px_0_#000] dark:shadow-[0_6px_24px_rgba(255,192,0,0.18)] -translate-y-0.5'
                    : 'border-2 border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 hover:border-black dark:hover:border-[#FFC000]/70 hover:shadow-[0_4px_0_#000] dark:hover:shadow-lg hover:-translate-y-0.5'
                )}
              >
                {/* Selected Badge */}
                {isSelected && (
                  <span
                    data-testid={`world-selected-pill-${worldId}`}
                    className="absolute top-5 right-5 z-20 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FFC000] text-black border-2 border-black text-[10px] font-black uppercase tracking-wider shadow-[0_2px_0_#000]"
                  >
                    <Check className="h-3 w-3 stroke-[3]" />
                    <span>{safeT('selectedBadge', 'Seleccionado')}</span>
                  </span>
                )}

                {/* Fanned Real Collection Covers */}
                <WorldCoverFan
                  world={worldId}
                  covers={stats.cover_urls}
                  worldTitle={title}
                />

                {/* Card Content */}
                <div className="mt-3.5 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={cn(
                          'inline-flex items-center justify-center w-8 h-8 rounded-xl border shrink-0',
                          isSelected
                            ? 'bg-[#FFC000] text-black border-black'
                            : meta.iconChipClass
                        )}
                      >
                        <Icon className="h-4 w-4 stroke-[2.25]" aria-hidden />
                      </span>
                      <h2 className="text-lg sm:text-xl font-black text-gray-900 dark:text-white tracking-tight truncate">
                        {title}
                      </h2>
                    </div>

                    {isSubmittingThis ? (
                      <Loader2 className="h-4 w-4 animate-spin text-black dark:text-[#FFC000] shrink-0" />
                    ) : (
                      <ArrowRight
                        className={cn(
                          'h-4 w-4 shrink-0 transition-transform duration-150',
                          isSelected
                            ? 'text-black dark:text-[#FFC000] translate-x-0.5'
                            : 'text-gray-400 group-hover:text-gray-900 dark:group-hover:text-white group-hover:translate-x-0.5'
                        )}
                      />
                    )}
                  </div>

                  <p className="mt-1.5 text-xs sm:text-sm font-medium text-gray-600 dark:text-gray-300 leading-snug line-clamp-2">
                    {subtitle}
                  </p>

                  {/* Positive-Only Supply Pills (never negative social proof) */}
                  {hasAnyPositiveSupply && (
                    <div className="mt-3 pt-2.5 border-t border-gray-100 dark:border-gray-800/80 flex flex-wrap items-center gap-1.5">
                      {hasCollections && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[11px] font-bold text-gray-700 dark:text-gray-200 tabular-nums">
                          <BookOpen className="h-3 w-3 text-gray-500 dark:text-gray-400 shrink-0" />
                          <span>
                            {stats.collections_count === 1
                              ? safeT('stats.collectionsSingular', '1 colección')
                              : safeT('stats.collections', '{count} colecciones', {
                                  count:
                                    stats.collections_count.toLocaleString(
                                      numberLocale
                                    ),
                                })}
                          </span>
                        </span>
                      )}

                      {hasMatchDupes && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-50 dark:bg-green-950/50 border border-green-200 dark:border-green-800/70 text-[11px] font-bold text-green-700 dark:text-green-300 tabular-nums">
                          <ArrowLeftRight className="h-3 w-3 shrink-0" />
                          <span>
                            {stats.match_duplicates_count === 1
                              ? safeT(
                                  'stats.matchDuplicatesSingular',
                                  '1 repe en Match'
                                )
                              : safeT(
                                  'stats.matchDuplicates',
                                  '{count} repes en Match',
                                  {
                                    count:
                                      stats.match_duplicates_count.toLocaleString(
                                        numberLocale
                                      ),
                                  }
                                )}
                          </span>
                        </span>
                      )}

                      {hasAds && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/70 text-[11px] font-bold text-blue-700 dark:text-blue-300 tabular-nums">
                          <Store className="h-3 w-3 shrink-0" />
                          <span>
                            {stats.active_ads_count === 1
                              ? safeT('stats.adsSingular', '1 anuncio')
                              : safeT('stats.ads', '{count} anuncios', {
                                  count:
                                    stats.active_ads_count.toLocaleString(
                                      numberLocale
                                    ),
                                })}
                          </span>
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Sticky (mobile) / Centered (desktop) Action Bar */}
        <div
          className={cn(
            'mt-5 sm:mt-9 z-20 sticky md:static transition-all',
            'rounded-2xl bg-white/95 dark:bg-gray-900/95 backdrop-blur-md border-2 border-black dark:border-gray-700 p-2.5 sm:p-4 shadow-[0_10px_28px_rgba(0,0,0,0.16)] md:bg-transparent md:dark:bg-transparent md:backdrop-blur-none md:border-0 md:p-0 md:shadow-none'
          )}
          style={{
            bottom: user
              ? 'calc(4.5rem + env(safe-area-inset-bottom, 0px))'
              : 'max(0.5rem, env(safe-area-inset-bottom, 0px))',
          }}
        >
          <div className="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-4 max-w-xl mx-auto">
            <button
              type="button"
              data-testid="world-picker-primary-cta"
              disabled={!selectedWorld || submittingWorld !== null}
              onClick={() => {
                if (selectedWorld) {
                  void commitAndNavigate(selectedWorld);
                }
              }}
              className={cn(
                'w-full sm:w-auto sm:min-w-[260px] py-2.5 sm:py-3.5 px-4 sm:px-6 rounded-xl border-2 border-black font-black text-xs sm:text-sm uppercase tracking-wide flex items-center justify-center gap-2 transition-all duration-150',
                selectedWorld
                  ? 'bg-[#FFC000] hover:bg-[#E5AC00] text-black shadow-[0_3px_0_#000] sm:shadow-[0_4px_0_#000] active:translate-y-[1px] active:shadow-none cursor-pointer'
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-400 dark:text-gray-500 border-gray-300 dark:border-gray-700 cursor-not-allowed'
              )}
            >
              {submittingWorld && submittingWorld !== 'all' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                  <span>{safeT('entering', 'Entrando...')}</span>
                </>
              ) : selectedWorldTitle ? (
                <>
                  <span>
                    {safeT('enterWorldCta', 'Entrar en {world}', {
                      world: selectedWorldTitle,
                    })}
                  </span>
                  <ArrowRight className="h-4 w-4 stroke-[2.5] shrink-0" />
                </>
              ) : (
                <span>
                  {safeT('selectPrompt', 'Selecciona un mundo arriba')}
                </span>
              )}
            </button>

            <button
              type="button"
              data-testid="world-picker-skip-cta"
              disabled={submittingWorld !== null}
              onClick={() => void commitAndNavigate('all')}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 py-1.5 sm:py-2.5 px-3 sm:px-4 rounded-xl text-xs sm:text-sm font-bold text-gray-700 dark:text-gray-200 hover:text-black dark:hover:text-[#FFC000] hover:bg-gray-100 dark:hover:bg-gray-800/80 transition-colors cursor-pointer disabled:opacity-50"
            >
              {submittingWorld === 'all' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                  <span>{safeT('entering', 'Entrando...')}</span>
                </>
              ) : (
                <>
                  <span>{safeT('skipCta', 'Saltar y ver todos')}</span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
