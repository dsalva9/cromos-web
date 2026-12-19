import { useState, useEffect, useCallback } from 'react';
import { useSupabaseClient } from '@/components/providers/SupabaseProvider';
import { Listing } from '@/types/v1.6.0';
import { logger } from '@/lib/logger';

export interface ListingImageRecord {
  id?: number;
  image_url: string;
  thumbnail_url?: string | null;
  role?: 'front' | 'back' | 'detail' | 'slab_label' | string;
  sort_order: number;
}

export interface ListingCardAttributesMap {
  language?: string;
  finish?: string;
  slab_company?: string;
  slab_grade?: string;
  [key: string]: string | undefined;
}

export interface ListingWithMedia extends Listing {
  condition?: string | null;
  card_attributes?: ListingCardAttributesMap | null;
  images?: ListingImageRecord[];
  images_count?: number;
}

export function useListing(listingId: string) {
  const supabase = useSupabaseClient();
  const [listing, setListing] = useState<ListingWithMedia | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchListing = useCallback(async () => {
    try {
      setLoading(true);
      const numericId = parseInt(listingId, 10);

      // Get listing with author info
      const { data, error: fetchError } = await supabase
        .from('trade_listings')
        .select(
          `
          *,
          author:profiles!user_id (
            nickname,
            avatar_url,
            is_suspended,
            deleted_at,
            postcode,
            country_code,
            completed_trades,
            is_patron,
            is_pro
          )
        `
        )
        .eq('id', numericId)
        .single();

      if (fetchError) throw fetchError;

      if (data) {
        // Resolve author location from postal_codes using author's country
        let authorLocation: string | null = null;
        if (data.author.postcode) {
          const authorCountry = data.author.country_code ?? 'ES';
          const { data: locData } = await supabase
            .from('postal_codes')
            .select('municipio, provincia')
            .eq('postcode', data.author.postcode)
            .eq('country', authorCountry)
            .maybeSingle();

          const loc = locData as { municipio?: string | null; provincia?: string | null } | null;
          if (loc?.municipio && loc?.provincia) {
            authorLocation = `${loc.municipio}, ${loc.provincia}`;
          } else if (loc?.municipio) {
            authorLocation = loc.municipio;
          } else if (loc?.provincia) {
            authorLocation = loc.provincia;
          } else {
            authorLocation = `CP ${data.author.postcode}`;
          }
        }

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const raw = data as any;
        const legacyFallbackImages: ListingImageRecord[] = data.image_url
          ? [
              {
                image_url: data.image_url,
                thumbnail_url: raw.thumbnail_url ?? null,
                role: 'front',
                sort_order: 0,
              },
            ]
          : [];

        const rawCondition: string | null =
          typeof raw.condition === 'string' && raw.condition.length > 0
            ? raw.condition
            : null;
        const rawCardAttributes: ListingCardAttributesMap | null =
          raw.card_attributes &&
          typeof raw.card_attributes === 'object' &&
          !Array.isArray(raw.card_attributes)
            ? (raw.card_attributes as ListingCardAttributesMap)
            : null;

        setListing({
          id: data.id,
          user_id: data.user_id,
          author_nickname: data.author.nickname ?? '',
          author_avatar_url: data.author.avatar_url ?? null,
          author_location: authorLocation,
          author_is_suspended: data.author.is_suspended, // Include suspension status
          author_deleted_at: data.author.deleted_at, // Include author deletion timestamp
          author_country_code: data.author.country_code ?? 'ES', // For currency display
          deleted_at: data.deleted_at, // Include listing deletion timestamp
          title: data.title,
          description: data.description,
          sticker_number: data.sticker_number,
          collection_name: data.collection_name,
          image_url: data.image_url,
          thumbnail_url: raw.thumbnail_url ?? null,
          status: data.status ?? 'active',
          views_count: data.views_count ?? 0,
          created_at: data.created_at ?? '',
          copy_id: data.copy_id,
          slot_id: data.slot_id,
          // Panini metadata
          page_number: data.page_number,
          page_title: data.page_title,
          slot_variant: data.slot_variant,
          global_number: data.global_number,
          // Pack/individual listing type
          is_group: data.is_group,
          group_count: data.group_count,
          // Listing type (exchange/sale/both) — cast through any until DB types are regenerated
          listing_type: raw.listing_type || 'intercambio',
          price: raw.price,
          author_completed_trades: Number(data.author.completed_trades ?? 0),
          author_is_patron: data.author.is_patron,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          author_is_pro: (data.author as any).is_pro ?? false,
          is_highlighted: false, // will be set below
          condition: rawCondition,
          card_attributes: rawCardAttributes,
          images: legacyFallbackImages,
          images_count: legacyFallbackImages.length,
        });

        // Fetch listing_images and active highlight in parallel
        const [imgsRes, hlRes] = await Promise.all([
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (supabase as any)
            .from('listing_images')
            .select('id, image_url, thumbnail_url, role, sort_order')
            .eq('listing_id', numericId)
            .order('sort_order', { ascending: true })
            .then(
              (res: { data: ListingImageRecord[] | null; error: unknown }) => res,
              () => ({ data: null, error: null })
            ),
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (supabase as any)
            .from('listing_highlights')
            .select('id, expires_at')
            .eq('listing_id', numericId)
            .gt('expires_at', new Date().toISOString())
            .maybeSingle()
            .then(
              (res: { data: { id: number; expires_at?: string | null } | null }) => res,
              () => ({ data: null })
            ),
        ]);

        const fetchedImages =
          Array.isArray(imgsRes?.data) && imgsRes.data.length > 0
            ? (imgsRes.data as ListingImageRecord[])
            : legacyFallbackImages;
        const hlData = hlRes?.data ?? null;

        setListing((prev) =>
          prev
            ? {
                ...prev,
                is_highlighted: !!hlData,
                highlight_expires_at: hlData?.expires_at ?? null,
                images: fetchedImages,
                images_count: fetchedImages.length,
              }
            : null
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, [supabase, listingId]);

  useEffect(() => {
    fetchListing();
  }, [fetchListing]);

  const incrementViews = useCallback(async () => {
    try {
      const { error: rpcError } = await supabase.rpc('increment_listing_views', {
        p_listing_id: parseInt(listingId, 10),
      });
      if (rpcError) {
        logger.error('Failed to increment views via RPC:', rpcError);
        return;
      }

      // Update local state
      setListing((prev) =>
        prev ? { ...prev, views_count: (prev.views_count || 0) + 1 } : null
      );
    } catch (err) {
      logger.error('Failed to increment views:', err);
    }
  }, [supabase, listingId]);

  return {
    listing,
    loading,
    error,
    incrementViews,
    refetch: fetchListing,
  };
}
