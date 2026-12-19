import { useState, useCallback } from 'react';
import { useSupabaseClient } from '@/components/providers/SupabaseProvider';
import { resolveAvatarUrl } from '@/lib/profile/resolveAvatarUrl';
import { logger } from '@/lib/logger';

interface TradeMatch {
  match_user_id: string;
  nickname: string | null;
  avatar_url?: string | null;
  overlap_from_them_to_me: number;
  overlap_from_me_to_them: number;
  total_mutual_overlap: number;
  distance_km: number | null;
  postcode: string | null;
  score: number | null;
  is_match_boosted?: boolean;
}

interface SearchParams {
  userId: string;
  collectionId: number;
  filters: {
    rarity?: string;
    team?: string;
    query?: string;
    minOverlap?: number;
  };
  /** User latitude for location-based matching */
  lat?: number | null;
  /** User longitude for location-based matching */
  lon?: number | null;
  /** Search radius in km (default: no limit) */
  radiusKm?: number;
  /** Sort order: 'distance', 'overlap', or 'recent' */
  sort?: 'distance' | 'overlap' | 'recent';
  limit?: number;
  offset?: number;
}

export function useFindTraders() {
  const supabase = useSupabaseClient();
  const [matches, setMatches] = useState<TradeMatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [totalCount, setTotalCount] = useState(0);

  const searchTrades = useCallback(
    async ({
      userId,
      collectionId,
      filters,
      lat,
      lon,
      radiusKm,
      sort,
      limit = 20,
      offset = 0,
    }: SearchParams) => {
      try {
        setLoading(true);
        setError(null);

        // Prepare RPC parameters (location params only sent when coordinates are available)
        const rpcParams = {
          p_user_id: userId,
          p_collection_id: collectionId,
          p_rarity: filters.rarity || undefined,
          p_team: filters.team || undefined,
          p_query: filters.query || undefined,
          p_min_overlap: filters.minOverlap || 1,
          p_limit: limit,
          p_offset: offset,
          ...(lat != null && lon != null ? {
            p_lat: lat,
            p_lon: lon,
            ...(radiusKm != null ? { p_radius_km: radiusKm } : {}),
            ...(sort ? { p_sort: sort } : {}),
          } : {}),
        };

        const { data, error: rpcError } = await supabase.rpc(
          'find_mutual_traders',
          rpcParams
        );

        if (rpcError) {
          logger.error('RPC error:', rpcError);
          throw new Error('Error al buscar intercambios disponibles');
        }

        const results: TradeMatch[] = (data || []).map((m: TradeMatch) => ({
          ...m,
          avatar_url: resolveAvatarUrl(m.avatar_url, supabase),
        }));

        // Update state
        if (offset === 0) {
          // New search - replace results
          setMatches(results);
        } else {
          // Pagination - append results
          setMatches(prev => [...prev, ...results]);
        }

        // Update pagination state
        setHasMore(results.length === limit);
        setTotalCount(prev =>
          offset === 0 ? results.length : prev + results.length
        );
      } catch (err: unknown) {
        logger.error('Search trades error:', err);
        const errorMessage =
          err instanceof Error ? err.message : 'Error al buscar intercambios';
        setError(errorMessage);

        // Reset state on error
        if (offset === 0) {
          setMatches([]);
          setTotalCount(0);
          setHasMore(false);
        }
      } finally {
        setLoading(false);
      }
    },
    [supabase]
  );

  const clearResults = useCallback(() => {
    setMatches([]);
    setTotalCount(0);
    setHasMore(false);
    setError(null);
  }, []);

  return {
    matches,
    loading,
    error,
    hasMore,
    totalCount,
    searchTrades,
    clearResults,
  };
}

