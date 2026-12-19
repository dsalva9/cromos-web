import { useState, useCallback } from 'react';
import { createClient } from '@/lib/supabase/client';
import { logger } from '@/lib/logger';
import type {
  AffiliateLink,
  AffiliateLinkStats,
  AffiliateWorld,
  ImageConfig,
  InterstitialStats,
} from '@/types/affiliates';
import { DEFAULT_IMAGE_CONFIG } from '@/types/affiliates';

const supabase = createClient();

export interface UpsertAffiliatePayload {
  id?: string;
  placement: string;
  world?: AffiliateWorld;
  image_url: string;
  title: string;
  subtitle: string;
  rating: number | null;
  destination_url: string;
  is_active?: boolean;
  image_config?: ImageConfig;
  cta_text?: string | null;
}

interface UseAdminAffiliatesReturn {
  affiliates: AffiliateLink[];
  statsById: Record<string, AffiliateLinkStats>;
  interstitialStats: InterstitialStats;
  loading: boolean;
  error: string | null;
  saving: boolean;
  fetchAffiliates: () => Promise<void>;
  upsertAffiliate: (data: UpsertAffiliatePayload) => Promise<string>;
  deleteAffiliate: (id: string) => Promise<void>;
  uploadImage: (file: File) => Promise<string>;
}

export function useAdminAffiliates(): UseAdminAffiliatesReturn {
  const [affiliates, setAffiliates] = useState<AffiliateLink[]>([]);
  const [statsById, setStatsById] = useState<Record<string, AffiliateLinkStats>>({});
  const [interstitialStats, setInterstitialStats] = useState<InterstitialStats>({
    impressions: 0,
    clicks: 0,
    dismissals: 0,
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchAffiliates = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error: rpcError } = await (supabase.rpc as any)(
        'admin_list_affiliate_links'
      );
      if (rpcError) throw rpcError;

      const normalizedLinks: AffiliateLink[] = ((data as AffiliateLink[]) || []).map(
        (item) => ({
          ...item,
          world: (item.world || 'all') as AffiliateWorld,
          rating:
            item.rating === null || item.rating === undefined
              ? null
              : Number(item.rating),
        })
      );
      setAffiliates(normalizedLinks);

      // Fetch per-affiliate 30d + all-time ROI stats (non-fatal)
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data: allStatsData, error: statsErr } = await (supabase.rpc as any)(
          'admin_get_affiliate_stats'
        );
        if (!statsErr && Array.isArray(allStatsData)) {
          const map: Record<string, AffiliateLinkStats> = {};
          for (const raw of allStatsData) {
            if (!raw || typeof raw !== 'object') continue;
            const id = String(raw.affiliate_link_id ?? raw.affiliate_id ?? '');
            if (!id) continue;
            map[id] = {
              affiliate_link_id: id,
              impressions_30d: Number(raw.impressions_30d) || 0,
              clicks_30d: Number(raw.clicks_30d) || 0,
              dismissals_30d: Number(raw.dismissals_30d) || 0,
              impressions_total: Number(raw.impressions_total) || 0,
              clicks_total: Number(raw.clicks_total) || 0,
              dismissals_total: Number(raw.dismissals_total) || 0,
            };
          }
          setStatsById(map);
        }
      } catch {
        // Non-fatal if stats RPC is not deployed yet
      }

      // Fetch aggregate interstitial event stats (non-fatal)
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data: statsData } = await (supabase.rpc as any)(
          'admin_get_interstitial_stats'
        );
        const row = Array.isArray(statsData) ? statsData[0] : statsData;
        if (row) {
          setInterstitialStats({
            impressions: Number(row.impressions) || 0,
            clicks: Number(row.clicks) || 0,
            dismissals: Number(row.dismissals) || 0,
          });
        }
      } catch {
        // Ignore if stats RPC fails
      }
    } catch (err) {
      logger.error('Error fetching affiliate links:', err);
      setError(
        err instanceof Error ? err.message : 'Failed to fetch affiliate links'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const upsertAffiliate = useCallback(
    async (data: UpsertAffiliatePayload): Promise<string> => {
      setSaving(true);
      setError(null);
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data: resultId, error: rpcError } = await (supabase.rpc as any)(
          'admin_upsert_affiliate_link',
          {
            p_id: data.id || null,
            p_placement: data.placement,
            p_image_url: data.image_url,
            p_title: data.title,
            p_subtitle: data.subtitle,
            p_rating: data.rating ?? null,
            p_destination_url: data.destination_url,
            p_is_active: data.is_active ?? true,
            p_image_config: data.image_config ?? DEFAULT_IMAGE_CONFIG,
            p_cta_text: data.cta_text ?? null,
            p_world: data.world ?? 'all',
          }
        );
        if (rpcError) throw rpcError;
        await fetchAffiliates();
        return resultId as string;
      } catch (err) {
        logger.error('Error saving affiliate link:', err);
        const errorMessage =
          err instanceof Error ? err.message : 'Failed to save affiliate link';
        setError(errorMessage);
        throw new Error(errorMessage);
      } finally {
        setSaving(false);
      }
    },
    [fetchAffiliates]
  );

  const deleteAffiliate = useCallback(
    async (id: string) => {
      setError(null);
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { error: rpcError } = await (supabase.rpc as any)(
          'admin_delete_affiliate_link',
          { p_id: id }
        );
        if (rpcError) throw rpcError;
        await fetchAffiliates();
      } catch (err) {
        logger.error('Error deleting affiliate link:', err);
        const errorMessage =
          err instanceof Error ? err.message : 'Failed to delete affiliate link';
        setError(errorMessage);
        throw new Error(errorMessage);
      }
    },
    [fetchAffiliates]
  );

  const uploadImage = useCallback(async (file: File): Promise<string> => {
    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
    const fileName = `${crypto.randomUUID()}.${ext}`;
    const filePath = `${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from('affiliate-images')
      .upload(filePath, file, {
        cacheControl: '31536000',
        upsert: false,
      });

    if (uploadError) {
      logger.error('Error uploading affiliate image:', uploadError);
      throw new Error(uploadError.message);
    }

    const { data: urlData } = supabase.storage
      .from('affiliate-images')
      .getPublicUrl(filePath);

    return urlData.publicUrl;
  }, []);

  return {
    affiliates,
    statsById,
    interstitialStats,
    loading,
    error,
    saving,
    fetchAffiliates,
    upsertAffiliate,
    deleteAffiliate,
    uploadImage,
  };
}
