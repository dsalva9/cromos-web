'use client';

import { useState, useMemo } from 'react';
import { SlotTile, SlotProgress as TileSlotProgress } from '@/components/templates/SlotTile';
import {
  AlbumPageSpread,
  STICKER_GRID_CLASS,
  type AlbumSpreadPageTab,
} from '@/components/templates/AlbumPageSpread';
import { SlotTradeDrawer } from '@/components/templates/SlotTradeDrawer';
import { TemplateFilter } from '@/components/templates/TemplateSummaryHeader';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useSlotListings } from '@/hooks/templates/useSlotListings';
import { Check, X, Copy as CopyIcon, CheckCircle2, LayoutGrid } from 'lucide-react';
import { logger } from '@/lib/logger';
import { useTranslations } from 'next-intl';
import { triggerInAppReview } from '@/lib/inAppReview';

interface SlotProgress {
  slot_id: number;
  page_id: number;
  page_number: number;
  page_title: string;
  slot_number: number;
  slot_variant: string | null;
  global_number: number | null;
  label: string | null;
  is_special: boolean;
  status: 'missing' | 'owned' | 'duplicate';
  count: number;
  data?: Record<string, string | number | boolean> | null;
}

interface CustomField {
  name: string;
  type: string;
  required: boolean;
}

interface TemplateProgressGridProps {
  progress: SlotProgress[];
  onUpdateSlot: (
    slotId: number,
    status: string,
    count: number
  ) => Promise<void>;
  onUpdateMultipleSlots?: (
    updates: { slotId: number; status: string; count: number }[]
  ) => Promise<void>;
  copyId: string;
  customFields?: CustomField[];
  marketplaceSlotIds?: Set<number>;
  dupeSlotIds?: Set<number>;
  templateId?: number;
  collectionId?: number;
  isAuthenticated?: boolean;
  activeFilter?: TemplateFilter;
  onFilterChange?: (filter: TemplateFilter) => void;
}

export function TemplateProgressGrid({
  progress,
  onUpdateSlot,
  onUpdateMultipleSlots,
  copyId,
  customFields = [],
  marketplaceSlotIds,
  dupeSlotIds,
  templateId,
  collectionId,
  isAuthenticated,
  activeFilter = 'all',
  onFilterChange,
}: TemplateProgressGridProps) {
  const t = useTranslations('templates.progressGrid');
  const tSummary = useTranslations('templates.summaryHeader');
  const [selectedPage, setSelectedPage] = useState<number>(1);
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [isCompletingPage, setIsCompletingPage] = useState(false);
  const [tradeDrawerSlot, setTradeDrawerSlot] = useState<TileSlotProgress | null>(null);
  const [tradeDrawerOpen, setTradeDrawerOpen] = useState(false);
  const { slotListings, loading: listingsLoading } = useSlotListings(copyId);

  const handleOpenTradeDrawer = (slot: TileSlotProgress) => {
    setTradeDrawerSlot(slot);
    setTradeDrawerOpen(true);
  };

  // Group slots by page and extract page titles
  const { pageGroups, pageTitles, pageNumbers, spreadPages } = useMemo(() => {
    const groups = progress.reduce(
      (acc, slot) => {
        if (!acc[slot.page_number]) {
          acc[slot.page_number] = [];
        }
        acc[slot.page_number].push(slot);
        return acc;
      },
      {} as Record<number, SlotProgress[]>
    );

    const titles: Record<number, string> = {};
    Object.entries(groups).forEach(([pageNum, slots]) => {
      if (slots.length > 0) {
        titles[parseInt(pageNum, 10)] =
          slots[0].page_title || t('pageFallback', { pageNum });
      }
    });

    // Sort slots within each page by slot_number, then variant
    Object.values(groups).forEach((slots) => {
      slots.sort((a, b) => {
        if (a.slot_number !== b.slot_number) {
          return a.slot_number - b.slot_number;
        }
        return (a.slot_variant || '').localeCompare(b.slot_variant || '');
      });
    });

    const sortedPageNums = Object.keys(groups)
      .map(Number)
      .sort((a, b) => a - b);

    const tabs: AlbumSpreadPageTab[] = sortedPageNums.map((pageNum) => {
      const slots = groups[pageNum] || [];
      const ownedCount = slots.filter(
        (s) => s.status === 'owned' || s.status === 'duplicate'
      ).length;
      return {
        id: pageNum,
        pageNumber: pageNum,
        title: titles[pageNum] || t('pageFallback', { pageNum }),
        totalCount: slots.length,
        ownedCount,
      };
    });

    return {
      pageGroups: groups,
      pageTitles: titles,
      pageNumbers: sortedPageNums,
      spreadPages: tabs,
    };
  }, [progress, t]);

  const effectiveSelectedPage = pageGroups[selectedPage]
    ? selectedPage
    : (pageNumbers[0] ?? 1);

  const rawPageSlots = useMemo(
    () => pageGroups[effectiveSelectedPage] || [],
    [pageGroups, effectiveSelectedPage]
  );

  // Filter slots for current page based on activeFilter
  const pageFilteredSlots = useMemo(() => {
    if (activeFilter === 'all') return rawPageSlots;
    if (activeFilter === 'owned') {
      return rawPageSlots.filter(
        (s) => s.status === 'owned' || s.status === 'duplicate'
      );
    }
    if (activeFilter === 'duplicate') {
      return rawPageSlots.filter((s) => s.status === 'duplicate');
    }
    if (activeFilter === 'missing') {
      return rawPageSlots.filter((s) => s.status === 'missing');
    }
    return rawPageSlots;
  }, [rawPageSlots, activeFilter]);

  const currentPageTitle =
    pageTitles[effectiveSelectedPage] ||
    t('pageFallback', { pageNum: effectiveSelectedPage });

  const hasMissingOnPage = rawPageSlots.some((s) => s.status === 'missing');

  const handleCompleteAllPage = async () => {
    setIsCompletingPage(true);
    try {
      const slotsToUpdate = (pageGroups[effectiveSelectedPage] || []).filter(
        (slot) => slot.status === 'missing'
      );

      if (slotsToUpdate.length === 0) {
        setConfirmDialogOpen(false);
        return;
      }

      if (onUpdateMultipleSlots) {
        // Bulk update all missing slots in a single DB query
        await onUpdateMultipleSlots(
          slotsToUpdate.map((slot) => ({
            slotId: slot.slot_id,
            status: 'owned',
            count: 0,
          }))
        );
      } else {
        // Fallback to sequential updates (instead of Promise.all) to prevent connection pool exhaustion
        for (const slot of slotsToUpdate) {
          await onUpdateSlot(slot.slot_id, 'owned', 0);
        }
      }

      setConfirmDialogOpen(false);
      void triggerInAppReview('template_page_completed');
    } catch (error) {
      logger.error('Error completing page:', error);
    } finally {
      setIsCompletingPage(false);
    }
  };

  const completePageAction = hasMissingOnPage ? (
    <Button
      type="button"
      onClick={() => setConfirmDialogOpen(true)}
      variant="outline"
      size="sm"
      className="bg-white dark:bg-slate-800 border-2 border-gray-900 dark:border-gold text-gray-900 dark:text-gold hover:bg-gold hover:text-black dark:hover:bg-gold dark:hover:text-black transition-all duration-200 font-bold text-xs sm:text-sm h-8 sm:h-9 px-3 rounded-lg shadow-2xs"
    >
      <CheckCircle2 className="mr-1.5 h-3.5 w-3.5 sm:h-4 sm:w-4" />
      {t('completePageBtn')}
    </Button>
  ) : undefined;

  return (
    <div className="space-y-6">
      <AlbumPageSpread
        pages={spreadPages}
        activePageId={String(effectiveSelectedPage)}
        onPageChange={(pageId) => setSelectedPage(Number(pageId))}
        headerAction={completePageAction}
      >
        {/* Active Filter Banner inside the spread */}
        {activeFilter !== 'all' && (
          <div
            className={`mb-4 sm:mb-5 flex items-center justify-between gap-3 p-3 sm:p-3.5 rounded-xl border shadow-2xs transition-all animate-in fade-in slide-in-from-top-2 duration-300 ${
              activeFilter === 'owned'
                ? 'bg-emerald-50/95 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-950 dark:text-emerald-200'
                : activeFilter === 'duplicate'
                  ? 'bg-amber-50/95 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-950 dark:text-amber-200'
                  : 'bg-red-50/95 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-950 dark:text-red-200'
            }`}
          >
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div
                className={`p-1.5 sm:p-2 rounded-lg shrink-0 ${
                  activeFilter === 'owned'
                    ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-black'
                    : activeFilter === 'duplicate'
                      ? 'bg-amber-500 text-black dark:bg-gold dark:text-black'
                      : 'bg-red-600 text-white dark:bg-red-500 dark:text-white'
                }`}
              >
                {activeFilter === 'owned' && <Check className="w-4 h-4" />}
                {activeFilter === 'duplicate' && <CopyIcon className="w-4 h-4" />}
                {activeFilter === 'missing' && <X className="w-4 h-4" />}
              </div>
              <div className="text-sm min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-xs uppercase tracking-wider opacity-80">
                    {t('filterActive')}:
                  </span>
                  <span className="font-black text-sm">
                    {activeFilter === 'owned'
                      ? tSummary('stats.owned')
                      : activeFilter === 'duplicate'
                        ? tSummary('stats.duplicates')
                        : tSummary('stats.missing')}
                  </span>
                </div>
                <p className="text-xs opacity-75 mt-0.5">
                  {t('filterShowing')} <strong>{pageFilteredSlots.length}</strong>{' '}
                  {t('filterOfTotal', { total: rawPageSlots.length })}
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onFilterChange?.('all')}
              className={`h-8 px-3 text-xs font-bold shrink-0 border rounded-lg transition-colors ${
                activeFilter === 'owned'
                  ? 'border-emerald-300 dark:border-emerald-700 bg-white/85 dark:bg-emerald-900/50 hover:bg-emerald-100 dark:hover:bg-emerald-900 text-emerald-800 dark:text-emerald-200'
                  : activeFilter === 'duplicate'
                    ? 'border-amber-300 dark:border-amber-700 bg-white/85 dark:bg-amber-900/50 hover:bg-amber-100 dark:hover:bg-amber-900 text-amber-800 dark:text-amber-200'
                    : 'border-red-300 dark:border-red-700 bg-white/85 dark:bg-red-900/50 hover:bg-red-100 dark:hover:bg-red-900 text-red-800 dark:text-red-200'
              }`}
            >
              <X className="w-3.5 h-3.5 mr-1" />
              {t('clearFilter')}
            </Button>
          </div>
        )}

        {/* Sticker Grid or Empty Filtered State */}
        {pageFilteredSlots.length > 0 ? (
          <div className={STICKER_GRID_CLASS}>
            {pageFilteredSlots.map((slot) => (
              <SlotTile
                key={slot.slot_id}
                slot={slot}
                onUpdate={onUpdateSlot}
                copyId={copyId}
                listing={slotListings[slot.slot_id]}
                listingsLoading={listingsLoading}
                customFields={customFields}
                inMarketplace={marketplaceSlotIds?.has(slot.slot_id) ?? false}
                hasUsersWithDupe={dupeSlotIds?.has(slot.slot_id) ?? false}
                onOpenTradeDrawer={handleOpenTradeDrawer}
                templateId={templateId}
                collectionId={collectionId}
                isAuthenticated={isAuthenticated}
              />
            ))}
          </div>
        ) : (
          <div className="py-12 px-4 flex flex-col items-center justify-center text-center bg-white/85 dark:bg-slate-900/80 rounded-xl border border-dashed border-stone-300 dark:border-slate-700">
            <div
              className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-3 ${
                activeFilter === 'missing'
                  ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400'
                  : activeFilter === 'duplicate'
                    ? 'bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400'
                    : 'bg-stone-100 dark:bg-slate-800 text-stone-400 dark:text-slate-400'
              }`}
            >
              {activeFilter === 'missing' && <CheckCircle2 className="w-7 h-7" />}
              {activeFilter === 'duplicate' && <CopyIcon className="w-7 h-7" />}
              {(activeFilter === 'owned' || activeFilter === 'all') && (
                <LayoutGrid className="w-7 h-7" />
              )}
            </div>
            <h4 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white mb-1">
              {activeFilter === 'missing'
                ? t('emptyMissingTitle')
                : activeFilter === 'duplicate'
                  ? t('emptyDuplicatesTitle')
                  : activeFilter === 'owned'
                    ? t('emptyOwnedTitle')
                    : t('emptyFilterTitle')}
            </h4>
            <p className="text-xs sm:text-sm text-stone-500 dark:text-slate-400 max-w-md mb-5">
              {activeFilter === 'missing'
                ? t('emptyMissingDesc', { pageTitle: currentPageTitle })
                : activeFilter === 'duplicate'
                  ? t('emptyDuplicatesDesc', { pageTitle: currentPageTitle })
                  : activeFilter === 'owned'
                    ? t('emptyOwnedDesc', { pageTitle: currentPageTitle })
                    : t('emptyFilterDesc', { pageTitle: currentPageTitle })}
            </p>
            {activeFilter !== 'all' && (
              <Button
                type="button"
                variant="outline"
                onClick={() => onFilterChange?.('all')}
                className="border-stone-300 dark:border-slate-600 text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 font-bold text-xs"
              >
                {t('showAllStickers')}
              </Button>
            )}
          </div>
        )}
      </AlbumPageSpread>

      {/* Slot Trade Drawer */}
      <SlotTradeDrawer
        open={tradeDrawerOpen}
        onOpenChange={setTradeDrawerOpen}
        slot={tradeDrawerSlot}
        copyId={copyId}
        templateId={templateId}
      />

      {/* Confirmation Dialog */}
      <Dialog open={confirmDialogOpen} onOpenChange={setConfirmDialogOpen}>
        <DialogContent className="bg-white dark:bg-gray-800 text-gray-900 dark:text-white border-gray-200 dark:border-gray-700 shadow-xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold flex items-center gap-2">
              <CheckCircle2 className="text-gold" />
              {t('completePageTitle')}
            </DialogTitle>
            <DialogDescription className="text-gray-500 dark:text-gray-400 pt-2">
              {t('completePageDesc')}
            </DialogDescription>
          </DialogHeader>

          <div className="bg-gray-50 dark:bg-gray-900 p-4 rounded-lg border border-gray-100 dark:border-gray-700 text-sm text-gray-700 dark:text-gray-300">
            <p>{t('thisAction')}</p>
            <ul className="list-disc list-inside mt-2 space-y-1 text-gray-600 dark:text-gray-400">
              <li>
                {t.rich('markAsOwned', {
                  ownedTag: (chunks) => <strong>{chunks}</strong>,
                })}
              </li>
              <li>{t('wontModify')}</li>
            </ul>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="ghost"
              onClick={() => setConfirmDialogOpen(false)}
              disabled={isCompletingPage}
              className="border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-700"
            >
              {t('cancel')}
            </Button>
            <Button
              onClick={handleCompleteAllPage}
              disabled={isCompletingPage}
              className="bg-gold text-black hover:bg-gold-light font-bold"
            >
              {isCompletingPage ? t('completing') : t('confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
