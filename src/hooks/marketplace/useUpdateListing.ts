import { useState } from 'react';
import { useSupabaseClient } from '@/components/providers/SupabaseProvider';
import type { UploadedListingImagePayload } from '@/components/marketplace/ImageUpload';

export type UpdateListingCondition =
  | 'MT'
  | 'NM'
  | 'EX'
  | 'GD'
  | 'LP'
  | 'PL'
  | 'PO'
  | 'GRADED';

export interface UpdateListingCardAttributes {
  language?: string;
  finish?: string;
  slab_company?: string;
  slab_grade?: string;
  [key: string]: string | undefined;
}

export interface UpdateListingInput {
  title: string;
  description?: string;
  sticker_number?: string;
  collection_name?: string;
  image_url?: string;
  thumbnail_url?: string;
  listing_type?: 'intercambio' | 'venta' | 'ambos';
  price?: number;
  /** Pass `''` or `null` to clear condition to NULL in DB; omit (`undefined`) to keep existing */
  condition?: UpdateListingCondition | '' | null;
  /** Pass `{}` or `null` to clear card_attributes; omit (`undefined`) to keep existing */
  card_attributes?: UpdateListingCardAttributes | null;
  /** Pass ordered array to replace `listing_images` (and mirror photo 0 to cover); omit to keep existing */
  images?: UploadedListingImagePayload[];
}

export function useUpdateListing() {
  const supabase = useSupabaseClient();
  const [loading, setLoading] = useState(false);

  const updateListing = async (
    listingId: string,
    data: UpdateListingInput
  ): Promise<void> => {
    try {
      setLoading(true);

      const rpcPayload: Record<string, unknown> = {
        p_listing_id: parseInt(listingId, 10),
        p_title: data.title,
        p_description: data.description || undefined,
        p_sticker_number: data.sticker_number || undefined,
        p_collection_name: data.collection_name || undefined,
        p_image_url: data.image_url || undefined,
        p_thumbnail_url: data.thumbnail_url || undefined,
        p_listing_type: data.listing_type || undefined,
        p_price: data.price || undefined,
      };

      if (data.condition !== undefined) {
        // Per DB contract (#26): empty string clears condition to NULL; NULL/omitted preserves existing
        rpcPayload.p_condition = data.condition === null ? '' : data.condition;
      }
      if (data.card_attributes !== undefined) {
        rpcPayload.p_card_attributes = data.card_attributes ?? {};
      }
      if (data.images !== undefined) {
        rpcPayload.p_images = data.images;
      }

      // Cast until generated database.ts includes the trailing Phase 0 params
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { error } = await (supabase.rpc as any)(
        'update_trade_listing',
        rpcPayload
      );

      if (error) throw error;
    } catch (error) {
      throw error;
    } finally {
      setLoading(false);
    }
  };

  return { updateListing, loading };
}
