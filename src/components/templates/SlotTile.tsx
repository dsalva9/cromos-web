'use client';

import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import { StickerSlotCard } from '@/components/templates/StickerSlotCard';

export interface SlotProgress {
  slot_id: number;
  label: string | null;
  is_special: boolean;
  status: 'missing' | 'owned' | 'duplicate';
  count: number;
  slot_number?: number;
  slot_variant?: string | null;
  global_number?: number | null;
  data?: Record<string, string | number | boolean> | null;
}

interface CustomField {
  name: string;
  type: string;
  required: boolean;
}

interface SlotListing {
  id: number;
  title: string;
  status: 'active' | 'sold' | 'removed';
}

interface SlotTileProps {
  slot: SlotProgress;
  onUpdate: (slotId: number, status: string, count: number) => Promise<void>;
  copyId: string;
  listing?: SlotListing;
  listingsLoading?: boolean;
  customFields?: CustomField[];
  inMarketplace?: boolean;
  hasUsersWithDupe?: boolean;
  onOpenTradeDrawer?: (slot: SlotProgress) => void;
  templateId?: number;
  collectionId?: number;
  isAuthenticated?: boolean;
}

export function SlotTile({
  slot,
  onUpdate,
  copyId,
  listing,
  listingsLoading,
  customFields = [],
  inMarketplace = false,
  hasUsersWithDupe = false,
  onOpenTradeDrawer,
  templateId,
  collectionId,
  isAuthenticated = false,
}: SlotTileProps) {
  const t = useTranslations('templates.slotTile');
  const [updating, setUpdating] = useState(false);
  const [localCount, setLocalCount] = useState(slot.count);

  useEffect(() => {
    setLocalCount(slot.count);
  }, [slot.count, slot.status]);

  const handleStatusClick = useCallback(async () => {
    let newStatus: string;
    let newCount: number;

    if (slot.status === 'missing') {
      // Missing -> Owned (count = 1)
      newStatus = 'owned';
      newCount = 1;
    } else if (slot.status === 'owned') {
      // Owned -> Duplicate (count = 2)
      newStatus = 'duplicate';
      newCount = 2;
    } else if (slot.status === 'duplicate' && localCount > 2) {
      // Duplicate with count > 2 -> Duplicate with count - 1
      newStatus = 'duplicate';
      newCount = localCount - 1;
    } else {
      // Duplicate with count <= 2 -> Owned
      newStatus = 'owned';
      newCount = 1;
    }

    try {
      setUpdating(true);
      await onUpdate(slot.slot_id, newStatus, newCount);
      setLocalCount(newCount);
      toast.success(t('updated'));
    } catch {
      toast.error(t('updateError'));
    } finally {
      setUpdating(false);
    }
  }, [slot.status, slot.slot_id, localCount, onUpdate, t]);

  const handleCountChange = useCallback(
    async (delta: number) => {
      let newStatus: string;
      let newCount: number;

      if (slot.status === 'missing') {
        return;
      } else if (slot.status === 'owned') {
        if (delta > 0) {
          newStatus = 'duplicate';
          newCount = 2;
        } else {
          newStatus = 'missing';
          newCount = 0;
        }
      } else if (slot.status === 'duplicate') {
        const effectiveDupCount = Math.max(2, localCount);
        const newTotalCount = effectiveDupCount + delta;
        if (newTotalCount <= 0) {
          newStatus = 'missing';
          newCount = 0;
        } else if (newTotalCount === 1) {
          newStatus = 'owned';
          newCount = 1;
        } else {
          newStatus = 'duplicate';
          newCount = newTotalCount;
        }
      } else {
        return;
      }

      try {
        setUpdating(true);
        await onUpdate(slot.slot_id, newStatus, newCount);
        setLocalCount(newCount);
      } catch {
        toast.error(t('countError'));
      } finally {
        setUpdating(false);
      }
    },
    [slot.status, slot.slot_id, localCount, onUpdate, t]
  );

  const handleCreateAlert = useCallback(() => {
    if (!templateId) return;
    const params = new URLSearchParams();
    params.set('template', String(templateId));
    if (slot.slot_number !== undefined && slot.slot_number !== null) {
      params.set('slot', String(slot.slot_number));
    }
    if (slot.slot_variant) params.set('variant', slot.slot_variant);
    if (collectionId) params.set('collection', String(collectionId));
    window.location.href = `/${document.documentElement.lang || 'es'}/alertas?${params.toString()}`;
  }, [templateId, slot.slot_number, slot.slot_variant, collectionId]);

  const handleOpenTradeDrawer = useCallback(() => {
    onOpenTradeDrawer?.(slot);
  }, [onOpenTradeDrawer, slot]);

  return (
    <StickerSlotCard
      mode="interactive"
      slot={{
        id: slot.slot_id,
        slot_number: slot.slot_number ?? 0,
        slot_variant: slot.slot_variant ?? null,
        global_number: slot.global_number ?? null,
        label: slot.label,
        is_special: slot.is_special,
        data: slot.data ?? null,
        status: slot.status,
        count: localCount,
      }}
      itemSchema={customFields}
      onStatusClick={handleStatusClick}
      onCountChange={handleCountChange}
      updating={updating}
      copyId={copyId}
      listing={listing}
      listingsLoading={listingsLoading}
      inMarketplace={inMarketplace}
      hasUsersWithDupe={hasUsersWithDupe}
      onOpenTradeDrawer={onOpenTradeDrawer ? handleOpenTradeDrawer : undefined}
      onCreateAlert={handleCreateAlert}
      canCreateAlert={Boolean(isAuthenticated && templateId)}
      templateId={templateId}
    />
  );
}
