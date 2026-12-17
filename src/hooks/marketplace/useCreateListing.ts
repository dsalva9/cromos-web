import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSupabaseClient } from '@/components/providers/SupabaseProvider';
import { CreateListingForm } from '@/types/v1.6.0';
import { QUERY_KEYS } from '@/lib/queryKeys';
import { logger } from '@/lib/logger';

/** Custom error class for daily listing limit. */
export class DailyLimitReachedError extends Error {
  constructor() {
    super('daily_listing_limit_reached');
    this.name = 'DailyLimitReachedError';
  }
}

/**
 * Hook for creating marketplace listings, powered by React Query `useMutation`.
 *
 * On success, automatically:
 * - Invalidates listings cache so new listing appears in the marketplace
 * - Invalidates marketplace availability cache (counts change)
 * - Invalidates listing quota cache (used count increased)
 * - If it's a pack listing with structured `pack_items`, inserts them
 *   into the `listing_pack_items` table for searchability.
 *
 * On error, if the backend returns `daily_listing_limit_reached`,
 * throws a `DailyLimitReachedError` so the UI can show the
 * `ListingLimitModal` instead of a generic error toast.
 */
export function useCreateListing() {
  const supabase = useSupabaseClient();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (data: CreateListingForm): Promise<string> => {
      // 1. Create the listing via RPC
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: result, error } = await (supabase.rpc as any)(
        'create_trade_listing',
        {
          p_title: data.title,
          p_description: data.description || '',
          p_sticker_number: data.sticker_number || '',
          p_collection_name: data.collection_name || '',
          p_image_url: data.image_url || '',
          p_thumbnail_url: data.thumbnail_url || null,
          p_copy_id: data.copy_id ?? null,
          p_slot_id: data.slot_id ?? null,
          p_page_number: data.page_number ?? null,
          p_page_title: data.page_title || null,
          p_slot_variant: data.slot_variant || null,
          p_global_number: data.global_number ?? null,
          p_is_group: data.is_group || false,
          p_group_count: data.group_count || 1,
          p_listing_type: data.listing_type || 'intercambio',
          p_price: data.price ?? null,
          p_template_id: data.template_id ?? null,
        }
      );

      if (error) {
        // Detect daily listing limit error from the RPC
        if (error.message?.includes('daily_listing_limit_reached')) {
          throw new DailyLimitReachedError();
        }
        throw error;
      }
      if (!result) throw new Error('No listing ID returned');

      const listingId = result.toString();

      // 2. If pack listing with structured items, insert into listing_pack_items
      if (data.is_group && data.pack_items && data.pack_items.length > 0) {
        const rows = data.pack_items.map(item => ({
          listing_id: parseInt(listingId),
          template_id: item.template_id,
          slot_number: item.slot_number,
          slot_variant: item.slot_variant ?? null,
          page_title: item.page_title ?? null,
          label: item.label ?? null,
        }));

        const { error: insertError } = await supabase
          .from('listing_pack_items')
          .insert(rows);

        if (insertError) {
          // Non-fatal: listing was created successfully, log and continue
          logger.error('[useCreateListing] Failed to insert pack items:', insertError);
        }
      }

      return listingId;
    },

    onSuccess: () => {
      // Invalidate caches so UI reflects the new listing
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.listingsAll() });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.marketplaceAvailability() });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.listingQuota() });
    },

    onError: (error) => {
      // Daily listing limit is an expected business constraint, not an application error
      if (error instanceof DailyLimitReachedError) {
        logger.debug('[useCreateListing] Daily limit reached');
        return;
      }
      logger.error('[useCreateListing] Mutation error:', error);
    },
  });

  return {
    createListing: mutation.mutateAsync,
    loading: mutation.isPending,
  };
}

