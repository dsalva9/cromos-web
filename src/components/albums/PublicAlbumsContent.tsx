'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import Link from '@/components/ui/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AlbumShowcaseCard } from '@/components/home/AlbumShowcaseCard';
import { TemplateCardSkeleton } from '@/components/skeletons/TemplateCardSkeleton';
import { OfficialFilterToggle } from '@/components/templates/OfficialFilterToggle';
import { CategoryFilterPills } from '@/components/templates/CategoryFilterPills';
import {
  useTemplates,
  isTemplateCategory,
  type TemplateCategory,
  type TemplateOriginFilter,
  type PublicTemplateCounts,
} from '@/hooks/templates/useTemplates';
import { Template } from '@/lib/templates/server-templates';
import { Search, ArrowRight, Loader2 } from 'lucide-react';

interface PublicAlbumsContentProps {
  initialTemplates: Template[];
  initialCounts?: PublicTemplateCounts | null;
}

function parseOriginTab(param: string | null): TemplateOriginFilter {
  if (param === 'official' || param === 'community' || param === 'all') {
    return param;
  }
  return 'official';
}

function parseCategoryParam(param: string | null): TemplateCategory | null {
  return isTemplateCategory(param) ? param : null;
}

export function PublicAlbumsContent({
  initialTemplates,
  initialCounts = null,
}: PublicAlbumsContentProps) {
  const t = useTranslations('albumes');
  const tTemplates = useTranslations('templates');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'popular' | 'rating'>('recent');
  const [originFilter, setOriginFilter] = useState<TemplateOriginFilter>('official');
  const [categoryFilter, setCategoryFilter] = useState<TemplateCategory | null>(null);

  // Support optional ?tab= and ?category= deep-linking without SSR Suspense bailout
  useEffect(() => {
    const syncFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab');
      const category = params.get('category');
      setOriginFilter(parseOriginTab(tab));
      setCategoryFilter(parseCategoryParam(category));
    };

    syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, []);

  const handleOriginFilterChange = useCallback((next: TemplateOriginFilter) => {
    setOriginFilter(next);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (next === 'official') {
        url.searchParams.delete('tab');
      } else {
        url.searchParams.set('tab', next);
      }
      window.history.replaceState(window.history.state, '', url.toString());
    }
  }, []);

  const handleCategoryFilterChange = useCallback((next: TemplateCategory | null) => {
    setCategoryFilter(next);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (!next) {
        url.searchParams.delete('category');
      } else {
        url.searchParams.set('category', next);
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
    initialData: initialTemplates,
    initialOrigin: 'official',
    initialCounts,
  });

  const effectiveCounts =
    counts ?? (search.trim() === '' && !categoryFilter ? initialCounts : null);

  const sortOptions: { value: 'recent' | 'popular' | 'rating'; label: string }[] = [
    { value: 'recent', label: t('filters.sortRecent') },
    { value: 'popular', label: t('filters.sortPopular') },
    { value: 'rating', label: t('filters.sortRating') },
  ];

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <div className="container mx-auto px-4 py-8 md:py-12">
        {/* Header */}
        <div className="max-w-4xl mx-auto text-center mb-8">
          <h1 className="text-3xl md:text-5xl font-black uppercase text-gray-900 dark:text-white tracking-tight mb-4">
            {t('meta.jsonLdName')}
          </h1>
          <p className="text-lg text-gray-600 dark:text-gray-400 max-w-2xl mx-auto">
            {t('meta.description')}
          </p>
        </div>

        {/* Concepto A Unified Filter Toolbar */}
        <div className="max-w-6xl mx-auto mb-8 rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/90 p-3.5 sm:p-4 shadow-sm">
          <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
            <div className="shrink-0">
              <OfficialFilterToggle
                value={originFilter}
                onChange={handleOriginFilterChange}
                counts={effectiveCounts}
              />
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 xl:max-w-2xl xl:justify-end">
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

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {sortOptions.map((option) => (
                  <Button
                    key={option.value}
                    variant={sortBy === option.value ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setSortBy(option.value)}
                    className={
                      sortBy === option.value
                        ? 'h-10 bg-gold text-black hover:bg-gold-light font-bold border-2 border-black rounded-xl'
                        : 'h-10 border-2 border-gray-200 dark:border-gray-700 font-medium rounded-xl'
                    }
                  >
                    {option.label}
                  </Button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-800">
            <CategoryFilterPills
              value={categoryFilter}
              onChange={handleCategoryFilterChange}
            />
          </div>
        </div>

        {/* Loading Skeletons */}
        {loading && templates.length === 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
            {Array.from({ length: 6 }).map((_, i) => (
              <TemplateCardSkeleton key={i} />
            ))}
          </div>
        )}

        {/* Grid */}
        {templates.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
            {templates.map((template) => (
              <AlbumShowcaseCard
                key={template.id}
                template={template}
              />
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
              className="border-2 border-gray-300 dark:border-gray-600 font-bold"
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
            className="bg-gold hover:bg-yellow-400 text-black font-bold border-2 border-black shadow-xl"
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
