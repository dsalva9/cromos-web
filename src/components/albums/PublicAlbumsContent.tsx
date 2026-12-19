'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslations } from 'next-intl';
import Link from '@/components/ui/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { AlbumShowcaseCard } from '@/components/home/AlbumShowcaseCard';
import { TemplateCardSkeleton } from '@/components/templates/TemplateCardSkeleton';
import { OfficialFilterToggle } from '@/components/templates/OfficialFilterToggle';
import { CategoryFilterPills } from '@/components/templates/CategoryFilterPills';
import { ContextualTip } from '@/components/ui/ContextualTip';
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
import { Template as ServerTemplate } from '@/lib/templates/server-templates';
import { Search, ArrowRight, Loader2, Lightbulb, Compass } from 'lucide-react';

interface PublicAlbumsContentProps {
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

export function PublicAlbumsContent({
  initialTemplates,
  initialCounts = null,
  initialCategory = null,
  initialOrigin,
  initialSearch = '',
  initialSortBy = DEFAULT_TEMPLATE_SORT,
  hasExplicitCategoryParam = false,
}: PublicAlbumsContentProps) {
  const t = useTranslations('albumes');
  const tTemplates = useTranslations('templates');
  const resolvedInitialOrigin =
    initialOrigin ?? getDefaultOriginForWorld(initialCategory);

  const [search, setSearch] = useState(initialSearch);
  const [sortBy, setSortBy] = useState<TemplateSortOption>(initialSortBy);
  const [originFilter, setOriginFilter] = useState<TemplateOriginFilter>(
    resolvedInitialOrigin
  );
  const [categoryFilter, setCategoryFilter] = useState<TemplateCategory | null>(
    initialCategory
  );
  const originManuallySelectedRef = useRef<boolean>(false);
  const appliedStoredWorldRef = useRef<boolean>(false);

  // Support optional ?tab=, ?category=, ?sort= deep-linking + localStorage world fallback
  useEffect(() => {
    const syncFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab');
      const category = params.get('category');
      const sort = params.get('sort');

      let nextCategory: TemplateCategory | null =
        category !== null ? parseCategoryParam(category) : initialCategory;

      if (
        !appliedStoredWorldRef.current &&
        !hasExplicitCategoryParam &&
        category === null &&
        initialCategory === null
      ) {
        appliedStoredWorldRef.current = true;
        const storedWorld = readPreferredWorldFromStorage();
        if (storedWorld && storedWorld !== 'all' && isTemplateCategory(storedWorld)) {
          nextCategory = storedWorld;
        }
      }

      setCategoryFilter(nextCategory);

      if (tab !== null) {
        originManuallySelectedRef.current = true;
        setOriginFilter(parseOriginTab(tab, nextCategory));
      } else if (!originManuallySelectedRef.current) {
        setOriginFilter(getDefaultOriginForWorld(nextCategory));
      }

      setSortBy(isTemplateSortOption(sort) ? sort : initialSortBy);
    };

    syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, [hasExplicitCategoryParam, initialCategory, initialSortBy]);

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

  const handleSortChange = useCallback((next: TemplateSortOption) => {
    setSortBy(next);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (next === DEFAULT_TEMPLATE_SORT) {
        url.searchParams.delete('sort');
      } else {
        url.searchParams.set('sort', next);
      }
      window.history.replaceState(window.history.state, '', url.toString());
    }
  }, []);

  const { templates, loading, hasMore, loadMore, counts } = useTemplates({
    search,
    sortBy,
    originFilter,
    category: categoryFilter,
    limit: 18,
    initialData: initialTemplates as Template[],
    initialOrigin: resolvedInitialOrigin,
    initialCategory,
    initialSearch,
    initialSortBy,
    initialCounts,
  });

  const effectiveCounts =
    counts ??
    (search.trim() === initialSearch && categoryFilter === initialCategory
      ? initialCounts
      : null);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <div className="container mx-auto px-4 py-8 md:py-12">
        {/* Header */}
        <div className="max-w-4xl mx-auto text-center mb-6">
          <h1 className="text-3xl md:text-5xl font-black uppercase text-gray-900 dark:text-white tracking-tight mb-3">
            {t('meta.jsonLdName')}
          </h1>
          <p className="text-base sm:text-lg text-gray-600 dark:text-gray-400 max-w-2xl mx-auto">
            {t('meta.description')}
          </p>
          <div className="mt-3 flex justify-center">
            <Link
              href="/elegir-mundo"
              className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-300 border border-amber-300/80 dark:border-amber-700 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors"
            >
              <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {tTemplates('index.buttons.changeWorld')}
            </Link>
          </div>
        </div>

        {/* World Tabs at TOP + Unified Search / Origin / Sort Toolbar */}
        <div className="max-w-6xl mx-auto space-y-3 mb-5">
          <CategoryFilterPills
            value={categoryFilter}
            onChange={handleCategoryFilterChange}
          />

          <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/90 p-3.5 sm:p-4 shadow-sm">
            <div className="flex flex-col lg:flex-row lg:items-center gap-3">
              <div className="relative flex-1 min-w-0">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-500 dark:text-gray-400" />
                <Input
                  type="text"
                  placeholder={t('filters.searchPlaceholder')}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 h-10 text-sm bg-white dark:bg-gray-800 border-2 border-gray-900 dark:border-gray-600 text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-gray-400 rounded-xl"
                />
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                <div className="shrink-0">
                  <OfficialFilterToggle
                    value={originFilter}
                    onChange={handleOriginFilterChange}
                    counts={effectiveCounts}
                  />
                </div>

                <Select
                  value={sortBy}
                  onValueChange={(v) => handleSortChange(v as TemplateSortOption)}
                >
                  <SelectTrigger
                    aria-label={tTemplates('filters.sortLabel')}
                    className="w-full sm:w-44 h-10 rounded-xl bg-white dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white font-medium shrink-0"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="popular">
                      {tTemplates('filters.sortPopular')}
                    </SelectItem>
                    <SelectItem value="active">
                      {tTemplates('filters.sortActive')}
                    </SelectItem>
                    <SelectItem value="recent">
                      {tTemplates('filters.sortRecent')}
                    </SelectItem>
                    <SelectItem value="rating">
                      {tTemplates('filters.sortRating')}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <ContextualTip
            tipId="tip-collections-marketplace-match-v1"
            icon={Lightbulb}
            title={tTemplates('index.liquidityTip.title')}
            description={tTemplates('index.liquidityTip.description')}
          />
        </div>

        {/* Loading Skeletons */}
        {loading && templates.length === 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 max-w-6xl mx-auto">
            {Array.from({ length: 6 }).map((_, i) => (
              <TemplateCardSkeleton key={i} />
            ))}
          </div>
        )}

        {/* 2-Column Desktop Grid */}
        {templates.length > 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 max-w-6xl mx-auto">
            {templates.map((template) => (
              <AlbumShowcaseCard key={template.id} template={template} />
            ))}
          </div>
        ) : !loading ? (
          <div className="text-center py-16">
            <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">
              {t('empty.title')}
            </h3>
            <p className="text-gray-600 dark:text-gray-400 mb-6">
              {t('empty.desc')}
            </p>
            {categoryFilter && (
              <Button
                variant="outline"
                onClick={() => handleCategoryFilterChange(null)}
                className="border-2 border-gray-300 dark:border-gray-600 font-semibold"
              >
                {tTemplates('categories.showAll')}
              </Button>
            )}
          </div>
        ) : null}

        {/* Load More */}
        {hasMore && (
          <div className="flex justify-center mt-8">
            <Button
              onClick={loadMore}
              disabled={loading}
              variant="outline"
              size="lg"
              className="border-2 border-gray-300 dark:border-gray-600 font-bold rounded-xl"
            >
              {loading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              {loading
                ? tTemplates('reviewList.loading')
                : tTemplates('index.buttons.loadMore')}
            </Button>
          </div>
        )}

        {/* Registration CTA */}
        <div className="max-w-4xl mx-auto mt-16 bg-gradient-to-r from-gold/10 to-amber-100/50 dark:from-gold/5 dark:to-amber-900/20 rounded-2xl border-2 border-gold/30 p-8 md:p-12 text-center">
          <h2 className="text-2xl md:text-3xl font-black uppercase text-gray-900 dark:text-white mb-4">
            {t('cta.title')}
          </h2>
          <p className="text-gray-600 dark:text-gray-400 mb-6 max-w-xl mx-auto">
            {t('cta.desc')}
          </p>
          <Button
            asChild
            size="lg"
            className="bg-[#FFC000] hover:bg-amber-400 text-black font-bold border-2 border-black shadow-xl"
          >
            <Link href="/signup">
              {t('cta.button')} <ArrowRight className="ml-2 h-5 w-5" />
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
