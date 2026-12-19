import { useMemo, useCallback, useState, useEffect } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useSupabaseClient } from '@/components/providers/SupabaseProvider';
import { useProfileCompletion } from '@/components/providers/ProfileCompletionProvider';
import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import { QUERY_KEYS } from '@/lib/queryKeys';
import type { TemplateCategory } from '@/types/v1.6.0';
import {
  DEFAULT_TEMPLATE_SORT,
  type TemplateLiquidityMetrics,
  type TemplateOriginFilter,
  type TemplateSortOption,
} from '@/types/templates';
export {
  TEMPLATE_CATEGORIES,
  isTemplateCategory,
  type TemplateCategory,
  type TemplateOriginFilter,
  type TemplateSortOption,
  type TemplateLiquidityMetrics,
} from '@/types/templates';

export interface PublicTemplateCounts {
  official: number;
  community: number;
  total: number;
}

export interface Template extends TemplateLiquidityMetrics {
  id: number;
  author_id: string;
  author_nickname: string;
  title: string;
  description: string | null;
  image_url: string | null;
  rating_avg: number;
  rating_count: number;
  copies_count: number;
  pages_count: number;
  total_slots?: number;
  created_at: string;
  deleted_at?: string | null;
  is_featured?: boolean;
  country_code?: string;
  slug?: string;
  category?: TemplateCategory;
}

interface UseTemplatesParams {
  search?: string;
  sortBy?: TemplateSortOption;
  originFilter?: TemplateOriginFilter;
  category?: TemplateCategory | null;
  limit?: number;
  countryCode?: string | null;
  initialData?: Template[];
  initialOrigin?: TemplateOriginFilter;
  initialCategory?: TemplateCategory | null;
  initialSearch?: string;
  initialSortBy?: TemplateSortOption;
  initialCounts?: PublicTemplateCounts | null;
}

/**
 * Hook for fetching and managing template listings with pagination and origin counts.
 *
 * Powered by React Query (`useInfiniteQuery` + `useQuery`) — provides automatic caching,
 * deduplication, stale-while-revalidate, and background refetching.
 *
 * `originFilter` defaults to `'all'` to keep existing callers (e.g. Home `AlbumsShowcase`)
 * backwards-compatible; catalog pages (`/templates`, `/albumes`) pass `originFilter`
 * defaulting to `'official'`.
 *
 * Search input is debounced by 250ms to avoid excessive API calls.
 */
export function useTemplates({
  search = '',
  sortBy = DEFAULT_TEMPLATE_SORT,
  originFilter = 'all',
  category = null,
  limit = 12,
  countryCode,
  initialData,
  initialOrigin = 'official',
  initialCategory = null,
  initialSearch = '',
  initialSortBy = DEFAULT_TEMPLATE_SORT,
  initialCounts,
}: UseTemplatesParams = {}) {
  const supabase = useSupabaseClient();
  const { profile } = useProfileCompletion();
  const { enabled: multiCountryEnabled } = useFeatureFlag('multi_country');
  const profileCountryCode = multiCountryEnabled ? (profile?.country_code ?? 'ES') : undefined;
  const effectiveCountryCode =
    countryCode !== undefined ? (countryCode ?? undefined) : profileCountryCode;

  // Debounce search input by 250ms
  const [deferredSearch, setDeferredSearch] = useState(search);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDeferredSearch(search);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const pIsFeatured =
    originFilter === 'official'
      ? true
      : originFilter === 'community'
        ? false
        : null;

  // Only hydrate from SSR initialData when filters match the SSR defaults
  // and the provided items match the active origin filter.
  const initialDataMatchesOrigin =
    Boolean(initialData && initialData.length > 0) &&
    originFilter === initialOrigin &&
    (originFilter === 'all' ||
      (originFilter === 'official' &&
        initialData!.every((template) => template.is_featured === true)) ||
      (originFilter === 'community' &&
        initialData!.every((template) => !template.is_featured)));

  const isDefaultQuery =
    deferredSearch === initialSearch &&
    sortBy === initialSortBy &&
    category === initialCategory &&
    initialDataMatchesOrigin;

  const effectiveInitialData = isDefaultQuery && initialData
    ? { initialData: { pages: [initialData], pageParams: [0] } }
    : {};

  const {
    data,
    error: queryError,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
  } = useInfiniteQuery({
    queryKey: QUERY_KEYS.templates(
      deferredSearch,
      sortBy,
      effectiveCountryCode,
      originFilter,
      category
    ),
    queryFn: async ({ pageParam = 0 }) => {
      const { data, error: rpcError } = await supabase.rpc(
        'list_public_templates',
        {
          p_limit: limit,
          p_offset: pageParam,
          p_search: deferredSearch || undefined,
          p_sort_by: sortBy,
          p_country_code: effectiveCountryCode ?? undefined,
          p_is_featured: pIsFeatured ?? undefined,
          ...(category ? { p_category: category } : {}),
        }
      );

      if (rpcError) throw rpcError;

      return (data || []) as unknown as Template[];
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage, allPages) => {
      if (lastPage.length < limit) return undefined;
      return allPages.reduce((total, page) => total + page.length, 0);
    },
    ...effectiveInitialData,
  });

  // Fetch official / community / total counts keyed on search + countryCode + category
  // (never refetched on pagination loadMore, sortBy changes, or origin tab switches).
  const {
    data: countsData,
    refetch: refetchCounts,
  } = useQuery<PublicTemplateCounts | null>({
    queryKey: QUERY_KEYS.templateCounts(
      deferredSearch,
      effectiveCountryCode,
      category
    ),
    queryFn: async () => {
      const { data: rpcData, error: rpcError } = await supabase.rpc(
        'get_public_template_counts',
        {
          p_search: deferredSearch || undefined,
          p_country_code: effectiveCountryCode ?? undefined,
          ...(category ? { p_category: category } : {}),
        }
      );

      if (rpcError) throw rpcError;

      const row = Array.isArray(rpcData) ? rpcData[0] : rpcData;
      if (!row) {
        return { official: 0, community: 0, total: 0 };
      }

      return {
        official: Number(row.official_count ?? 0),
        community: Number(row.community_count ?? 0),
        total: Number(row.total_count ?? 0),
      };
    },
    placeholderData: (previousData) => previousData,
    ...(deferredSearch === initialSearch &&
    category === initialCategory &&
    initialCounts &&
    initialCounts.total > 0
      ? { initialData: initialCounts }
      : {}),
  });

  // Flatten all pages into a single array
  const templates = useMemo(
    () => data?.pages.flat() ?? [],
    [data]
  );

  const counts: PublicTemplateCounts | null =
    countsData ??
    (deferredSearch === initialSearch &&
    category === initialCategory &&
    initialCounts &&
    initialCounts.total > 0
      ? initialCounts
      : null);

  const loading = isLoading || isFetchingNextPage;
  const error = queryError
    ? (queryError instanceof Error ? queryError.message : 'Error desconocido')
    : null;
  const hasMore = hasNextPage ?? false;

  const loadMore = useCallback(() => {
    if (!loading && hasMore) {
      fetchNextPage();
    }
  }, [loading, hasMore, fetchNextPage]);

  const handleRefetch = useCallback(() => {
    refetch();
    refetchCounts();
  }, [refetch, refetchCounts]);

  return {
    templates,
    counts,
    loading,
    error,
    hasMore,
    loadMore,
    refetch: handleRefetch,
  };
}
