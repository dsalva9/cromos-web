'use client';

import { useState, useCallback, useEffect } from 'react';
import {
    useTemplates,
    isTemplateCategory,
    type TemplateCategory,
    type TemplateOriginFilter,
    type PublicTemplateCounts,
} from '@/hooks/templates/useTemplates';
import { TemplateCard } from '@/components/templates/TemplateCard';
import { TemplateFilters } from '@/components/templates/TemplateFilters';
import { EmptyState } from '@/components/ui/empty-state';
import { Button } from '@/components/ui/button';
import { Plus, FolderOpen, Loader2, Lightbulb } from 'lucide-react';
import Link from '@/components/ui/link';
import { ContextualTip } from '@/components/ui/ContextualTip';
import { useSearchParams } from 'next/navigation';
import { useUser } from '@/components/providers/SupabaseProvider';
import { Template } from '@/lib/templates/server-templates';
import { TemplateCardSkeleton } from '@/components/skeletons/TemplateCardSkeleton';
import { useTranslations } from 'next-intl';

interface TemplatesContentProps {
    initialTemplates: Template[];
    initialCounts?: PublicTemplateCounts | null;
}

type SortOption = 'recent' | 'rating' | 'popular';

function parseOriginTab(param: string | null): TemplateOriginFilter {
    if (param === 'official' || param === 'community' || param === 'all') {
        return param;
    }
    return 'official';
}

function parseCategoryParam(param: string | null): TemplateCategory | null {
    return isTemplateCategory(param) ? param : null;
}

export function TemplatesContent({
    initialTemplates,
    initialCounts = null,
}: TemplatesContentProps) {
    const { user } = useUser();
    const searchParams = useSearchParams();
    const initialSearch = searchParams.get('search') || '';
    const tabParam = searchParams.get('tab');
    const categoryParam = searchParams.get('category');

    const [searchQuery, setSearchQuery] = useState(initialSearch);
    const [sortBy, setSortBy] = useState<SortOption>('recent');
    const [originFilter, setOriginFilter] = useState<TemplateOriginFilter>(() =>
        parseOriginTab(tabParam)
    );
    const [categoryFilter, setCategoryFilter] = useState<TemplateCategory | null>(() =>
        parseCategoryParam(categoryParam)
    );
    const t = useTranslations('templates');

    // Keep state in sync if URL ?tab= or ?category= changes externally (e.g. navigation / back)
    useEffect(() => {
        setOriginFilter(parseOriginTab(tabParam));
    }, [tabParam]);

    useEffect(() => {
        setCategoryFilter(parseCategoryParam(categoryParam));
    }, [categoryParam]);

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
        initialData: initialTemplates,
        initialOrigin: 'official',
        initialCounts,
    });

    const effectiveCounts =
        counts ?? (searchQuery.trim() === '' && !categoryFilter ? initialCounts : null);

    const handleSearchChange = useCallback((value: string) => {
        setSearchQuery(value);
    }, []);

    const handleSortChange = useCallback((value: SortOption) => {
        setSortBy(value);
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

    return (
        <>
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
                <div>
                    <h1 className="text-3xl lg:text-4xl font-black uppercase tracking-tight text-gray-900 dark:text-white mb-1.5">
                        {t('index.title')}
                    </h1>
                    <p className="text-gray-600 dark:text-gray-400">
                        {t('index.subtitle')}
                    </p>
                </div>

                {user && (
                    <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto">
                        <Link href="/templates/my-templates" className="w-full sm:w-auto">
                            <Button variant="outline" className="border-gold text-gold hover:bg-gold hover:text-black font-medium w-full">
                                <FolderOpen className="mr-2 h-4 w-4" />
                                {t('index.buttons.myCollections')}
                            </Button>
                        </Link>
                        <Link href="/templates/create" className="hidden md:block w-full sm:w-auto">
                            <Button className="bg-gold text-black hover:bg-gold-light font-medium w-full">
                                <Plus className="mr-2 h-4 w-4" />
                                {t('index.buttons.create')}
                            </Button>
                        </Link>
                    </div>
                )}
            </div>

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

            <ContextualTip
                tipId="tip-templates"
                icon={Lightbulb}
                title={t('index.tip.title')}
                description={t('index.tip.description')}
                className="mt-6"
            />

            {error && (
                <div className="text-red-500 text-center py-8">
                    {t('index.errors.loadFailed', { error })}
                </div>
            )}

            {/* Loading State - only when we have NO data to show */}
            {loading && fetchedTemplates.length === 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-6">
                    {Array.from({ length: 6 }).map((_, i) => (
                        <TemplateCardSkeleton key={i} />
                    ))}
                </div>
            )}

            {/* Templates Grid */}
            {fetchedTemplates.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-6">
                    {fetchedTemplates.map((template: Template, index: number) => (
                        <div
                            key={template.id}
                            className="animate-fade-in"
                            style={{ animationDelay: `${index * 50}ms` }}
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
                    <Button onClick={loadMore} variant="outline">
                        {t('index.buttons.loadMore')}
                    </Button>
                </div>
            )}

            {!loading && fetchedTemplates.length === 0 && (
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
                    actionHref={!categoryFilter && user ? '/templates/create' : undefined}
                    onAction={
                        categoryFilter
                            ? () => handleCategoryFilterChange(null)
                            : undefined
                    }
                />
            )}
        </>
    );
}
