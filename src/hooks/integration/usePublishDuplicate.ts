import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSupabaseClient } from '@/components/providers/SupabaseProvider';
import { DailyLimitReachedError } from '@/hooks/marketplace/useCreateListing';
import { extractListingLimitErrorCode } from '@/hooks/marketplace/useListingQuota';
import { QUERY_KEYS } from '@/lib/queryKeys';
import type { ListingCardAttributes } from '@/types/v1.6.0';
import type { UploadedListingImagePayload } from '@/components/marketplace/ImageUpload';

export function usePublishDuplicate() {
  const supabase = useSupabaseClient();
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);

  const publishDuplicate = async (
    copyId: number,
    slotId: number,
    customData?: {
      title?: string;
      description?: string;
      sticker_number?: string;
      collection_name?: string;
      image_url?: string;
      thumbnail_url?: string;
      listing_type?: 'intercambio' | 'venta' | 'ambos';
      price?: number;
      condition?: string | null;
      card_attributes?: ListingCardAttributes | null;
      images?: UploadedListingImagePayload[];
    }
  ): Promise<string> => {
    try {
      setLoading(true);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase.rpc as any)(
        'publish_duplicate_to_marketplace',
        {
          p_copy_id: copyId,
          p_slot_id: slotId,
          p_title: customData?.title || 'Cromo',
          p_description: customData?.description || null,
          p_image_url: customData?.image_url || null,
          p_listing_type: customData?.listing_type || 'intercambio',
          p_price: customData?.price ?? null,
          p_thumbnail_url: customData?.thumbnail_url || null,
          p_condition: customData?.condition || null,
          p_card_attributes:
            customData?.card_attributes &&
            Object.keys(customData.card_attributes).length > 0
              ? customData.card_attributes
              : null,
          p_images:
            customData?.images && customData.images.length > 0
              ? customData.images
              : null,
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
      if (!data) throw new Error('No se devolvió ID del anuncio');

      const listingId = data.toString();

      // Update optional overrides if explicitly passed
      if (customData?.sticker_number || customData?.collection_name) {
        const updates: Record<string, string> = {};
        if (customData.sticker_number) updates.sticker_number = customData.sticker_number;
        if (customData.collection_name) updates.collection_name = customData.collection_name;

        const { error: updateError } = await supabase
          .from('trade_listings')
          .update(updates)
          .eq('id', parseInt(listingId, 10));

        if (updateError) throw updateError;
      }

      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.listingsAll() });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.marketplaceAvailability() });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.listingQuota() });

      return listingId;
    } finally {
      setLoading(false);
    }
  };

  return { publishDuplicate, loading };
}
