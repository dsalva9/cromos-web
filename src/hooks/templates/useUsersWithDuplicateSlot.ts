import { useQuery } from '@tanstack/react-query';
import { useSupabaseClient, useUser } from '@/components/providers/SupabaseProvider';
import { QUERY_KEYS } from '@/lib/queryKeys';
import { logger } from '@/lib/logger';
import { isTransientNetworkError } from '@/lib/supabase/notifications';
import { resolveAvatarUrl } from '@/lib/profile/resolveAvatarUrl';

export interface UserWithDuplicateSlot {
  match_user_id: string;
  nickname: string;
  avatar_url: string | null;
  postcode: string | null;
  overlap_from_them_to_me: number;
  overlap_from_me_to_them: number;
  total_mutual_overlap: number;
  distance_km: number | null;
  is_match_boosted?: boolean;
}

/**
 * Returns other users who have a specific sticker as a duplicate,
 * along with their mutual trade overlap.
 *
 * Used by the sticker tile drawer to find trade partners for missing stickers.
 */
export function useUsersWithDuplicateSlot(slotId: number | null, copyId: number) {
  const supabase = useSupabaseClient();
  const { user } = useUser();

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: QUERY_KEYS.usersWithDuplicateSlot(slotId, copyId),
    queryFn: async (): Promise<UserWithDuplicateSlot[]> => {
      if (!slotId || !copyId) return [];

      const { data: result, error: rpcError } = await supabase.rpc(
        'find_users_with_duplicate_slot',
        {
          p_slot_id: slotId,
          p_copy_id: copyId,
        }
      );

      if (rpcError) {
        if (isTransientNetworkError(rpcError)) {
          logger.info('[useUsersWithDuplicateSlot] RPC aborted (navigation):', rpcError);
        } else {
          logger.error('[useUsersWithDuplicateSlot] RPC error:', rpcError);
        }
        throw rpcError;
      }

      return ((result as UserWithDuplicateSlot[]) ?? []).map((u) => ({
        ...u,
        avatar_url: resolveAvatarUrl(u.avatar_url, supabase),
      }));
    },
    enabled: !!user && !!slotId && !!copyId,
    staleTime: 60 * 1000, // 1 minute
  });

  const errorMessage = error
    ? error instanceof Error
      ? error.message
      : typeof error === 'object' && 'message' in error
        ? String((error as { message?: unknown }).message)
        : 'Unknown error'
    : null;

  return {
    users: data ?? [],
    loading: isLoading,
    isFetching,
    error: errorMessage,
    refetch,
  };
}
