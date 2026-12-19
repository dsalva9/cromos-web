'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Check, Hash } from 'lucide-react';
import { useTranslations } from 'next-intl';

import type { SlotProgress } from '@/types/v1.6.0';

interface QuickEntryModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  copyTitle: string;
  slots: SlotProgress[];
  onUpdateProgress: (slotId: number, status: 'missing' | 'owned' | 'duplicate', count?: number) => Promise<void>;
}

export function QuickEntryModal({
  open,
  onOpenChange,
  copyTitle,
  slots,
  onUpdateProgress,
}: QuickEntryModalProps) {
  const t = useTranslations('templates.quickEntryModal');
  const [checklistInput, setChecklistInput] = useState('');
  const [recentUpdates, setRecentUpdates] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  // Focus input when modal opens (Desktop only)
  useEffect(() => {
    if (open && window.matchMedia('(min-width: 768px)').matches) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [open]);

  const handleChecklistEntry = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const globalNum = parseInt(checklistInput.trim());

      if (isNaN(globalNum)) {
        setChecklistInput('');
        return;
      }

      const slot = slots.find(s => s.global_number === globalNum);

      if (!slot) {
        // Number not found
        setRecentUpdates(prev => [t('notFound', { number: globalNum }), ...prev.slice(0, 4)]);
        setChecklistInput('');
        return;
      }

      try {
        // Count tracks TOTAL copies owned (1 = owned, 2 = 1 spare, 3 = 2 spares, ...),
        // matching SlotTile.tsx and TemplateSummaryHeader.tsx.
        const newStatus = slot.status === 'missing' ? 'owned' : 'duplicate';
        const newCount =
          slot.status === 'missing'
            ? 1
            : slot.status === 'owned'
              ? 2
              : Math.max(slot.count, 2) + 1;

        await onUpdateProgress(slot.slot_id, newStatus, newCount);

        const displayMsg = t('success', { 
          number: globalNum, 
          label: slot.label || `Slot ${slot.slot_number}${slot.slot_variant || ''}`, 
          page: slot.page_title 
        });
        setRecentUpdates(prev => [displayMsg, ...prev.slice(0, 4)]);
        setChecklistInput('');
      } catch (error) {
        setRecentUpdates(prev => [t('error', { error: String(error) }), ...prev.slice(0, 4)]);
      }
    },
    [checklistInput, slots, onUpdateProgress, t]
  );

  const getSlotStatusBadge = (slot: SlotProgress) => {
    if (slot.status === 'owned') {
      return <Badge className="bg-green-100 text-green-700 border-green-200 border hover:bg-green-200">{t('owned')}</Badge>;
    } else if (slot.status === 'duplicate') {
      return <Badge className="bg-yellow-100 text-yellow-700 border-yellow-200 border hover:bg-yellow-200">{t('duplicate', { count: slot.count })}</Badge>;
    }
    return <Badge variant="outline" className="text-gray-500 border-gray-300">{t('missing')}</Badge>;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl bg-white text-gray-900 border-gray-200 max-h-[80vh] flex flex-col shadow-xl">
        <DialogHeader className="border-b border-gray-100 pb-4">
          <DialogTitle className="flex items-center gap-3 text-xl">
            <div className="bg-gold/20 p-2 rounded-lg">
              <Hash className="w-5 h-5 text-yellow-700" />
            </div>
            <div>
              <span className="block font-bold">{t('title')}</span>
              <span className="text-sm font-normal text-gray-500">{copyTitle}</span>
            </div>
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 flex flex-col overflow-hidden space-y-6 py-4">
          <div className="space-y-3">
            <Label htmlFor="checklist-number" className="text-gray-700 font-bold">{t('checklistNumber')}</Label>
            <form onSubmit={handleChecklistEntry} className="flex gap-3">
              <div className="relative flex-1">
                <Input
                  ref={inputRef}
                  id="checklist-number"
                  type="number"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={checklistInput}
                  onChange={(e) => setChecklistInput(e.target.value)}
                  placeholder={t('placeholder')}
                  className="bg-gray-50 border-gray-200 text-gray-900 h-12 text-lg pl-4 focus:ring-gold focus:border-gold placeholder:text-gray-400"
                />
                <div className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-mono border border-gray-200 rounded px-1.5 py-0.5 bg-white">
                  ENTER
                </div>
              </div>
              <Button type="submit" className="bg-gold text-black hover:bg-gold-light h-12 px-6 font-bold shadow-sm">
                <Check className="w-5 h-5 mr-2" />
                {t('markBtn')}
              </Button>
            </form>
            <p className="text-xs text-green-600 flex items-center gap-2 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
              {t('activeMode')}
            </p>
          </div>

          {recentUpdates.length > 0 && (
            <div className="space-y-2 animate-in fade-in slide-in-from-top-2">
              <Label className="text-gray-400 text-xs uppercase tracking-wider font-bold">{t('recentUpdates')}</Label>
              <div className="bg-gray-50 rounded-xl p-3 space-y-2 border border-gray-200 shadow-inner">
                {recentUpdates.map((update, idx) => (
                  <div key={idx} className="text-sm text-gray-700 flex items-center gap-2 font-mono">
                    {update}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex-1 overflow-y-auto bg-gray-50 rounded-xl border border-gray-200 p-4 shadow-inner">
            <h3 className="font-bold text-gray-700 mb-4 flex items-center gap-2">
              <Hash className="w-4 h-4 text-gray-400" />
              {t('reference')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 text-sm">
              {slots
                .filter(s => s.global_number !== null)
                .sort((a, b) => (a.global_number || 0) - (b.global_number || 0))
                .slice(0, 20)
                .map(slot => (
                  <div key={slot.slot_id} className="flex justify-between items-center py-1 border-b border-gray-200 last:border-0 hover:bg-gray-100 px-2 rounded -mx-2 transition-colors">
                    <span className="text-gray-600 font-mono">
                      <span className="text-gray-400 mr-2">#{slot.global_number}</span>
                      {slot.label || `Slot ${slot.slot_number}${slot.slot_variant || ''}`}
                    </span>
                    {getSlotStatusBadge(slot)}
                  </div>
                ))}
              {slots.filter(s => s.global_number !== null).length > 20 && (
                <div className="col-span-1 sm:col-span-2 text-gray-400 text-center py-4 text-xs uppercase tracking-wider">
                  {t('andMore', { count: slots.filter(s => s.global_number !== null).length - 20 })}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-4 border-t border-gray-100">
          <Button
            onClick={() => onOpenChange(false)}
            variant="ghost"
            className="text-gray-500 hover:text-gray-900 hover:bg-gray-100"
          >
            {t('close')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
