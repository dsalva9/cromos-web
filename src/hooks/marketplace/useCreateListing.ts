import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSupabaseClient } from '@/components/providers/SupabaseProvider';
import { CreateListingForm } from '@/types/v1.6.0';
import { QUERY_KEYS } from '@/lib/queryKeys';
import { logger } from '@/lib/logger';
import {
  extractListingLimitErrorCode,
  type ListingLimitErrorCode,
} from '@/hooks/marketplace/useListingQuota';

/** Custom error class for anti-spam / listing-limit backend constraints. */
export class DailyLimitReachedError extends Error {
  public readonly code: ListingLimitErrorCode;
  public readonly hint?: string;

  constructor(
    code: ListingLimitErrorCode = 'ERR_LONE_FOOTBALL_DAILY_LIMIT',
    hint?: string
  ) {
    super(code);
    this.name = 'DailyLimitReachedError';
    this.code = code;
    this.hint = hint;
  }
}

/**
 * Hook for creating marketplace listings, powered by React Query `useMutation`.
 *
 * Passes multi-photo (`p_images`), optional EU `p_condition`, and `p_card_attributes`
 * to `create_trade_listing` and maps all Phase 0 `ERR_*` anti-spam codes into
 * `DailyLimitReachedError` so callers can display the Anti-Spam Helper Modal.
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
          p_condition: data.condition || null,
          p_card_attributes:
            data.card_attributes && Object.keys(data.card_attributes).length > 0
              ? data.card_attributes
              : null,
          p_images:
            data.images && data.images.length > 0 ? data.images : null,
        }
      );

      if (error) {
        const limitCode = extractListingLimitErrorCode(error.message);
        if (limitCode) {
          throw new DailyLimitReachedError(
            limitCode,
            (error as { hint?: string }).hint || undefined
          );
        }
        throw error;
      }
      if (!result) throw new Error('No listing ID returned');

      const listingId = result.toString();

      // 2. If pack listing with structured items, insert into listing_pack_items
      if (data.is_group && data.pack_items && data.pack_items.length > 0) {
        const rows = data.pack_items.map(item => ({
          listing_id: parseInt(listingId, 10),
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
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.listingsAll() });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.marketplaceAvailability() });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.listingQuota() });
    },

    onError: (error) => {
      if (error instanceof DailyLimitReachedError) {
        logger.debug('[useCreateListing] Listing anti-spam limit reached:', error.code);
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
