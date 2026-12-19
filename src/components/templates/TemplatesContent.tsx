'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import {
  useTemplates,
  isTemplateCategory,
  type Template,
  type TemplateCategory,
  type TemplateOriginFilter,
  type TemplateSortOption,
  type PublicTemplateCounts,
} from '@/hooks/templates/useTemplates';
import {
  DEFAULT_TEMPLATE_SORT,
  getDefaultOriginForWorld,
  isTemplateSortOption,
  readPreferredWorldFromStorage,
} from '@/types/templates';
import { TemplateCard } from '@/components/templates/TemplateCard';
import { TemplateFilters } from '@/components/templates/TemplateFilters';
import { CollectionsMobileToggle } from '@/components/templates/CollectionsMobileToggle';
import { TemplateCardSkeleton } from '@/components/templates/TemplateCardSkeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Button } from '@/components/ui/button';
import { Plus, FolderOpen, Loader2, Lightbulb, Compass, Gift } from 'lucide-react';
import Link from '@/components/ui/link';
import { ContextualTip } from '@/components/ui/ContextualTip';
import { useSearchParams } from 'next/navigation';
import { useUser } from '@/components/providers/SupabaseProvider';
import { useUserCollections } from '@/hooks/templates/useUserCollections';
import { useHighlightCredits } from '@/hooks/marketplace/useHighlightCredits';
import { Template as ServerTemplate } from '@/lib/templates/server-templates';
import { useTranslations } from 'next-intl';

interface TemplatesContentProps {
  initialTemplates: ServerTemplate[];
  initialCounts?: PublicTemplateCounts | null;
  initialCategory?: TemplateCategory | null;
  initialOrigin?: TemplateOriginFilter;
  initialSearch?: string;
  initialSortBy?: TemplateSortOption;
  hasExplicitCategoryParam?: boolean;
}

function parseOriginTab(
  param: string | null,
  category: TemplateCategory | null
): TemplateOriginFilter {
  if (param === 'official' || param === 'community' || param === 'all') {
    return param;
  }
  return getDefaultOriginForWorld(category);
}

function parseCategoryParam(param: string | null): TemplateCategory | null {
  return isTemplateCategory(param) ? param : null;
}

export function TemplatesContent({
  initialTemplates,
  initialCounts = null,
  initialCategory = null,
  initialOrigin,
  initialSearch = '',
  initialSortBy = DEFAULT_TEMPLATE_SORT,
  hasExplicitCategoryParam = false,
}: TemplatesContentProps) {
  const { user } = useUser();
  const { collections: userCopies, loading: userCopiesLoading } = useUserCollections();
  const { wallet, loading: walletLoading } = useHighlightCredits();
  const showWelcomeCreditBanner =
    Boolean(user) &&
    !userCopiesLoading &&
    !walletLoading &&
    userCopies.length === 0 &&
    !wallet.welcomeBonusClaimed;
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab');
  const categoryParam = searchParams.get('category');
  const sortParam = searchParams.get('sort');

  const resolvedInitialOrigin =
    initialOrigin ?? getDefaultOriginForWorld(initialCategory);

  const [searchQuery, setSearchQuery] = useState(
    searchParams.get('search') ?? initialSearch
  );
  const [sortBy, setSortBy] = useState<TemplateSortOption>(() =>
    isTemplateSortOption(sortParam) ? sortParam : initialSortBy
  );
  const [categoryFilter, setCategoryFilter] = useState<TemplateCategory | null>(
    () =>
      categoryParam !== null
        ? parseCategoryParam(categoryParam)
        : initialCategory
  );
  const [originFilter, setOriginFilter] = useState<TemplateOriginFilter>(() =>
    tabParam !== null
      ? parseOriginTab(
          tabParam,
          categoryParam !== null
            ? parseCategoryParam(categoryParam)
            : initialCategory
        )
      : resolvedInitialOrigin
  );

  const originManuallySelectedRef = useRef<boolean>(tabParam !== null);
  const appliedStoredWorldRef = useRef<boolean>(false);
  const isFirstUrlSyncRef = useRef<boolean>(true);
  const t = useTranslations('templates');

  // If user landed on /templates without ?category= and SSR didn't resolve a
  // profile preferred_world, smoothly fall back to localStorage preference once.
  useEffect(() => {
    if (appliedStoredWorldRef.current) return;
    appliedStoredWorldRef.current = true;

    if (hasExplicitCategoryParam || categoryParam !== null || initialCategory !== null) {
      return;
    }

    const storedWorld = readPreferredWorldFromStorage();
    if (storedWorld && storedWorld !== 'all' && isTemplateCategory(storedWorld)) {
      setCategoryFilter(storedWorld);
      if (!originManuallySelectedRef.current) {
        setOriginFilter(getDefaultOriginForWorld(storedWorld));
      }
    }
  }, [hasExplicitCategoryParam, categoryParam, initialCategory]);

  // Keep state in sync if URL ?tab=, ?category=, or ?sort= changes externally (e.g. browser back/forward)
  useEffect(() => {
    if (isFirstUrlSyncRef.current) {
      isFirstUrlSyncRef.current = false;
      return;
    }

    const nextCategory =
      categoryParam !== null
        ? parseCategoryParam(categoryParam)
        : initialCategory;
    setCategoryFilter(nextCategory);

    if (tabParam !== null) {
      originManuallySelectedRef.current = true;
      setOriginFilter(parseOriginTab(tabParam, nextCategory));
    } else if (!originManuallySelectedRef.current) {
      setOriginFilter(getDefaultOriginForWorld(nextCategory));
    }

    setSortBy(isTemplateSortOption(sortParam) ? sortParam : initialSortBy);
  }, [tabParam, categoryParam, sortParam, initialCategory, initialSortBy]);

  const {
    templates: fetchedTemplates,
    loading,
    error,
    hasMore,
    loadMore,
    counts,
  } = useTemplates({
    search: searchQuery,
    sortBy,
    originFilter,
    category: categoryFilter,
    limit: 12,
    initialData: initialTemplates as Template[],
    initialOrigin: resolvedInitialOrigin,
    initialCategory,
    initialSearch,
    initialSortBy,
    initialCounts,
  });

  const effectiveCounts =
    counts ??
    (searchQuery.trim() === initialSearch && categoryFilter === initialCategory
      ? initialCounts
      : null);

  const handleSearchChange = useCallback((value: string) => {
    setSearchQuery(value);
  }, []);

  const handleSortChange = useCallback((value: TemplateSortOption) => {
    setSortBy(value);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (value === DEFAULT_TEMPLATE_SORT) {
        url.searchParams.delete('sort');
      } else {
        url.searchParams.set('sort', value);
      }
      window.history.replaceState(window.history.state, '', url.toString());
    }
  }, []);

  const handleOriginFilterChange = useCallback(
    (next: TemplateOriginFilter) => {
      originManuallySelectedRef.current = true;
      setOriginFilter(next);
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        const defaultForCurrentWorld = getDefaultOriginForWorld(categoryFilter);
        if (next === defaultForCurrentWorld) {
          url.searchParams.delete('tab');
        } else {
          url.searchParams.set('tab', next);
        }
        window.history.replaceState(window.history.state, '', url.toString());
      }
    },
    [categoryFilter]
  );

  const handleCategoryFilterChange = useCallback(
    (next: TemplateCategory | null) => {
      setCategoryFilter(next);
      const nextDefaultOrigin = getDefaultOriginForWorld(next);
      if (!originManuallySelectedRef.current) {
        setOriginFilter(nextDefaultOrigin);
      }
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        if (!next) {
          url.searchParams.set('category', 'all');
        } else {
          url.searchParams.set('category', next);
        }
        if (!originManuallySelectedRef.current) {
          url.searchParams.delete('tab');
        }
        window.history.replaceState(window.history.state, '', url.toString());
      }
    },
    []
  );

  return (
    <>
      {/* Option B Mobile Segmented Toggle: [Explorar | Mis álbumes] */}
      <CollectionsMobileToggle active="explore" />

      {/* Page Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2.5 mb-1">
            <h1 className="text-3xl lg:text-4xl font-black uppercase tracking-tight text-gray-900 dark:text-white">
              {t('index.title')}
            </h1>
            <Link
              href="/elegir-mundo"
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-300 border border-amber-300/80 dark:border-amber-700 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors"
            >
              <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {t('index.buttons.changeWorld')}
            </Link>
          </div>
          <p className="text-sm sm:text-base text-gray-600 dark:text-gray-400">
            {t('index.subtitle')}
          </p>
        </div>

        {user && (
          <div className="flex flex-row gap-2 w-full md:w-auto">
            <Link href="/templates/my-templates" className="flex-1 sm:flex-initial">
              <Button
                variant="outline"
                className="border-2 border-gray-900/20 dark:border-gray-600 text-gray-900 dark:text-white hover:border-gray-900 dark:hover:border-gray-400 font-semibold w-full rounded-xl"
              >
                <FolderOpen className="mr-2 h-4 w-4" />
                {t('index.buttons.myCreations')}
              </Button>
            </Link>
            <Link
              href="/templates/create"
              className="hidden md:block sm:w-auto"
            >
              <Button className="bg-[#FFC000] text-black hover:bg-amber-400 border-2 border-black font-bold w-full rounded-xl">
                <Plus className="mr-2 h-4 w-4" />
                {t('index.buttons.create')}
              </Button>
            </Link>
          </div>
        )}
      </div>

      {/* Slim golden welcome bonus banner for new collectors with 0 albums */}
      {showWelcomeCreditBanner && (
        <div className="mb-4 rounded-xl border-2 border-black dark:border-[#FFC000] bg-gradient-to-r from-[#FFFBEB] via-amber-50 to-yellow-50 dark:from-amber-950/40 dark:to-gray-900 px-4 py-3 shadow-[3px_3px_0_#000] dark:shadow-none flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#FFC000] border-2 border-black text-black flex items-center justify-center shrink-0">
            <Gift className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs sm:text-sm font-black text-gray-900 dark:text-white leading-snug">
              {(t as unknown as { has?: (k: string) => boolean }).has?.('index.welcomeBonusTitle')
                ? t('index.welcomeBonusTitle', { amount: wallet.config.welcome_bonus_credits })
                : `¡Añade tu primera colección y gana +${wallet.config.welcome_bonus_credits} créditos gratis!`}
            </p>
            <p className="text-[11px] sm:text-xs text-gray-600 dark:text-gray-300 leading-snug mt-0.5">
              {(t as unknown as { has?: (k: string) => boolean }).has?.('index.welcomeBonusDesc')
                ? t('index.welcomeBonusDesc')
                : 'Pulsa "Añadir a mis álbumes" en cualquier colección de abajo para desbloquear tu bono de bienvenida.'}
            </p>
          </div>
        </div>
      )}

      {/* World Tabs (TOP) + Search + Origin + Sort */}
      <TemplateFilters
        searchQuery={searchQuery}
        onSearchChange={handleSearchChange}
        sortBy={sortBy}
        onSortChange={handleSortChange}
        originFilter={originFilter}
        onOriginFilterChange={handleOriginFilterChange}
        categoryFilter={categoryFilter}
        onCategoryFilterChange={handleCategoryFilterChange}
        counts={effectiveCounts}
      />

      {/* Dismissible Marketplace vs Match Contextual Tip */}
      <ContextualTip
        tipId="tip-collections-marketplace-match-v1"
        icon={Lightbulb}
        title={t('index.liquidityTip.title')}
        description={t('index.liquidityTip.description')}
        className="mt-4"
      />

      {error && (
        <div className="text-red-500 text-center py-8">
          {t('index.errors.loadFailed', { error })}
        </div>
      )}

      {/* Loading State - only when we have NO data to show */}
      {loading && fetchedTemplates.length === 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 mt-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <TemplateCardSkeleton key={i} />
          ))}
        </div>
      )}

      {/* 2-Column Desktop Grid */}
      {fetchedTemplates.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 mt-5">
          {fetchedTemplates.map((template: Template, index: number) => (
            <div
              key={template.id}
              className="animate-fade-in"
              style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
            >
              <TemplateCard template={template} />
            </div>
          ))}
        </div>
      )}

      {/* Loading More Spinner */}
      {loading && fetchedTemplates.length > 0 && (
        <div className="flex justify-center py-8">
          <Loader2 className="h-8 w-8 text-gold animate-spin" />
        </div>
      )}

      {/* Load More Button */}
      {hasMore && !loading && (
        <div className="flex justify-center mt-8">
          <Button
            onClick={loadMore}
            variant="outline"
            className="border-2 border-gray-900/20 dark:border-gray-600 font-bold rounded-xl px-6"
          >
            {t('index.buttons.loadMore')}
          </Button>
        </div>
      )}

      {!loading && fetchedTemplates.length === 0 && (
        <div className="mt-6">
          <EmptyState
            icon={FolderOpen}
            title={t('index.empty.searchTitle')}
            description={
              searchQuery || categoryFilter
                ? t('index.empty.searchDescription')
                : t('index.empty.quietDescription')
            }
            actionLabel={
              categoryFilter
                ? t('categories.showAll')
                : user
                  ? t('index.empty.action')
                  : undefined
            }
            actionHref={
              !categoryFilter && user ? '/templates/create' : undefined
            }
            onAction={
              categoryFilter
                ? () => handleCategoryFilterChange(null)
                : undefined
            }
          />
        </div>
      )}
    </>
  );
}
