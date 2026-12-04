import { useState, useCallback } from 'react';
import { logger } from '@/lib/logger';
import {
  adminGetInterstitialOverview,
  adminSetInterstitialMode,
  adminUpsertSelfPromoCampaign,
  adminResetSelfPromoSeen,
  adminDeleteSelfPromoCampaign,
  adminSaveSelfPromoSlides,
  uploadPromoSlideImage,
  fetchTemplatesForPromoPicker,
} from '@/lib/admin/selfPromotions';
import type {
  AdminInterstitialOverview,
  InterstitialMode,
  SelfPromoSlide,
  TemplatePickerOption,
  UpsertSelfPromoCampaignInput,
} from '@/types/selfPromo';

export interface UseAdminPromotionsReturn {
  overview: AdminInterstitialOverview | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
  fetchOverview: () => Promise<AdminInterstitialOverview>;
  setInterstitialMode: (
    mode: InterstitialMode,
    campaignId?: string | null
  ) => Promise<AdminInterstitialOverview>;
  upsertCampaign: (input: UpsertSelfPromoCampaignInput) => Promise<string>;
  resetCampaignSeen: (campaignId: string) => Promise<number>;
  deleteCampaign: (campaignId: string) => Promise<void>;
  saveSlides: (campaignId: string, slides: SelfPromoSlide[]) => Promise<SelfPromoSlide[]>;
  uploadSlideImage: (file: File) => Promise<string>;
  loadTemplatesForPicker: () => Promise<TemplatePickerOption[]>;
}

export function useAdminPromotions(): UseAdminPromotionsReturn {
  const [overview, setOverview] = useState<AdminInterstitialOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchOverview = useCallback(async (): Promise<AdminInterstitialOverview> => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminGetInterstitialOverview();
      setOverview(data);
      return data;
    } catch (err) {
      logger.error('Error in useAdminPromotions.fetchOverview:', err);
      const message =
        err instanceof Error ? err.message : 'Error al cargar la configuración de promociones';
      setError(message);
      throw err instanceof Error ? err : new Error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  const setInterstitialMode = useCallback(
    async (
      mode: InterstitialMode,
      campaignId?: string | null
    ): Promise<AdminInterstitialOverview> => {
      setSaving(true);
      setError(null);
      try {
        const updated = await adminSetInterstitialMode(mode, campaignId ?? null);
        setOverview(updated);
        return updated;
      } catch (err) {
        logger.error('Error in useAdminPromotions.setInterstitialMode:', err);
        const message =
          err instanceof Error ? err.message : 'Error al cambiar el modo de intersticial';
        setError(message);
        throw err instanceof Error ? err : new Error(message);
      } finally {
        setSaving(false);
      }
    },
    []
  );

  const upsertCampaign = useCallback(
    async (input: UpsertSelfPromoCampaignInput): Promise<string> => {
      setSaving(true);
      setError(null);
      try {
        const id = await adminUpsertSelfPromoCampaign(input);
        const refreshed = await adminGetInterstitialOverview();
        setOverview(refreshed);
        return id;
      } catch (err) {
        logger.error('Error in useAdminPromotions.upsertCampaign:', err);
        const message =
          err instanceof Error ? err.message : 'Error al guardar la campaña';
        setError(message);
        throw err instanceof Error ? err : new Error(message);
      } finally {
        setSaving(false);
      }
    },
    []
  );

  const resetCampaignSeen = useCallback(async (campaignId: string): Promise<number> => {
    setSaving(true);
    setError(null);
    try {
      const newVersion = await adminResetSelfPromoSeen(campaignId);
      setOverview((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          campaigns: prev.campaigns.map((c) =>
            c.id === campaignId ? { ...c, campaign_version: newVersion } : c
          ),
        };
      });
      const refreshed = await adminGetInterstitialOverview();
      setOverview(refreshed);
      return newVersion;
    } catch (err) {
      logger.error('Error in useAdminPromotions.resetCampaignSeen:', err);
      const message =
        err instanceof Error ? err.message : 'Error al reiniciar el estado de visto';
      setError(message);
      throw err instanceof Error ? err : new Error(message);
    } finally {
      setSaving(false);
    }
  }, []);

  const deleteCampaign = useCallback(async (campaignId: string): Promise<void> => {
    setSaving(true);
    setError(null);
    try {
      await adminDeleteSelfPromoCampaign(campaignId);
      const refreshed = await adminGetInterstitialOverview();
      setOverview(refreshed);
    } catch (err) {
      logger.error('Error in useAdminPromotions.deleteCampaign:', err);
      const message =
        err instanceof Error ? err.message : 'Error al eliminar la campaña';
      setError(message);
      throw err instanceof Error ? err : new Error(message);
    } finally {
      setSaving(false);
    }
  }, []);

  const saveSlides = useCallback(
    async (campaignId: string, slides: SelfPromoSlide[]): Promise<SelfPromoSlide[]> => {
      setSaving(true);
      setError(null);
      try {
        const savedSlides = await adminSaveSelfPromoSlides(campaignId, slides);
        setOverview((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            campaigns: prev.campaigns.map((c) =>
              c.id === campaignId ? { ...c, slides: savedSlides } : c
            ),
          };
        });
        return savedSlides;
      } catch (err) {
        logger.error('Error in useAdminPromotions.saveSlides:', err);
        const message =
          err instanceof Error ? err.message : 'Error al guardar los slides';
        setError(message);
        throw err instanceof Error ? err : new Error(message);
      } finally {
        setSaving(false);
      }
    },
    []
  );

  const uploadSlideImage = useCallback(async (file: File): Promise<string> => {
    try {
      return await uploadPromoSlideImage(file);
    } catch (err) {
      logger.error('Error in useAdminPromotions.uploadSlideImage:', err);
      const message =
        err instanceof Error ? err.message : 'Error al subir la imagen';
      throw err instanceof Error ? err : new Error(message);
    }
  }, []);

  const loadTemplatesForPicker = useCallback(async (): Promise<TemplatePickerOption[]> => {
    try {
      return await fetchTemplatesForPromoPicker();
    } catch (err) {
      logger.error('Error in useAdminPromotions.loadTemplatesForPicker:', err);
      const message =
        err instanceof Error ? err.message : 'Error al cargar las plantillas';
      throw err instanceof Error ? err : new Error(message);
    }
  }, []);

  return {
    overview,
    loading,
    saving,
    error,
    fetchOverview,
    setInterstitialMode,
    upsertCampaign,
    resetCampaignSeen,
    deleteCampaign,
    saveSlides,
    uploadSlideImage,
    loadTemplatesForPicker,
  };
}
