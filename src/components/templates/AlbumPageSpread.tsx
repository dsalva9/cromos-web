'use client';

import { useEffect, useRef, useState, useCallback, type KeyboardEvent } from 'react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

export const STICKER_GRID_CLASS =
  'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4';

export interface AlbumSpreadPageTab {
  id: string | number;
  pageNumber: number;
  title: string;
  type?: string | null;
  totalCount: number;
  ownedCount?: number;
}

export interface AlbumPageSpreadProps {
  pages: AlbumSpreadPageTab[];
  activePageId: string;
  onPageChange: (pageId: string) => void;
  headerAction?: React.ReactNode;
  sectionLabel?: string;
  children: React.ReactNode;
}

export function AlbumPageSpread({
  pages,
  activePageId,
  onPageChange,
  headerAction,
  sectionLabel,
  children,
}: AlbumPageSpreadProps) {
  const t = useTranslations('templates.albumSpread');
  const tabsScrollRef = useRef<HTMLDivElement>(null);
  const hasMountedRef = useRef(false);
  const [scrollEdges, setScrollEdges] = useState({ left: false, right: false });

  const activeIndex = Math.max(
    0,
    pages.findIndex((p) => String(p.id) === String(activePageId))
  );
  const activePage = pages[activeIndex] ?? null;

  const updateScrollEdges = useCallback(() => {
    const el = tabsScrollRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setScrollEdges({
      left: el.scrollLeft > 4,
      right: maxScroll > 4 && el.scrollLeft < maxScroll - 4,
    });
  }, []);

  useEffect(() => {
    updateScrollEdges();
    window.addEventListener('resize', updateScrollEdges, { passive: true });
    return () => window.removeEventListener('resize', updateScrollEdges);
  }, [updateScrollEdges, pages.length]);

  // Horizontally center the active tab inside the strip without ever scrolling the window vertically
  useEffect(() => {
    const container = tabsScrollRef.current;
    if (!container) return;

    const activeBtn = container.querySelector<HTMLElement>('[data-state="active"]');
    if (activeBtn) {
      const targetLeft =
        activeBtn.offsetLeft - container.clientWidth / 2 + activeBtn.offsetWidth / 2;
      const clampedLeft = Math.max(
        0,
        Math.min(targetLeft, container.scrollWidth - container.clientWidth)
      );
      if (hasMountedRef.current || clampedLeft > 0) {
        container.scrollTo({
          left: clampedLeft,
          behavior: hasMountedRef.current ? 'smooth' : 'auto',
        });
      }
    }
    hasMountedRef.current = true;
    updateScrollEdges();
  }, [activePageId, pages.length, updateScrollEdges]);

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (pages.length <= 1) return;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % pages.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + pages.length) % pages.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = pages.length - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      const targetPage = pages[nextIdx];
      onPageChange(String(targetPage.id));
      const container = tabsScrollRef.current;
      const buttons = container?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
      buttons?.[nextIdx]?.focus();
    }
  };

  const resolvedSectionLabel =
    sectionLabel ??
    (activePage?.ownedCount !== undefined ? t('sectionAlbum') : t('sectionChecklist'));

  const currentPageNum = activeIndex + 1;

  return (
    <section className="w-full" aria-label={activePage?.title ?? resolvedSectionLabel}>
      {/* Folder-style Horizontal Page Index Tabs */}
      {pages.length > 0 && (
        <div className="relative">
          {/* Edge fade hints (only visible when strip actually overflows) */}
          {scrollEdges.left && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-0 bottom-[2px] w-7 z-20 bg-gradient-to-r from-gray-50 dark:from-slate-900 to-transparent"
            />
          )}
          {scrollEdges.right && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute right-0 top-0 bottom-[2px] w-8 z-20 bg-gradient-to-l from-gray-50 dark:from-slate-900 to-transparent"
            />
          )}

          <div
            ref={tabsScrollRef}
            onScroll={updateScrollEdges}
            role="tablist"
            aria-label={resolvedSectionLabel}
            className="flex items-end gap-1.5 sm:gap-2 overflow-x-auto scrollbar-hide pt-1 pr-2"
          >
            {pages.map((page, idx) => {
              const pageIdStr = String(page.id);
              const isActive = idx === activeIndex;
              const hasProgress = page.ownedCount !== undefined;
              const isCompleted =
                hasProgress && page.totalCount > 0 && (page.ownedCount ?? 0) >= page.totalCount;

              return (
                <button
                  key={pageIdStr}
                  type="button"
                  role="tab"
                  id={`album-tab-${pageIdStr}`}
                  aria-selected={isActive}
                  aria-controls={`album-panel-${pageIdStr}`}
                  tabIndex={isActive ? 0 : -1}
                  data-state={isActive ? 'active' : 'inactive'}
                  onClick={() => onPageChange(pageIdStr)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  title={page.title}
                  className={cn(
                    'group relative flex-shrink-0 inline-flex items-center gap-1.5 sm:gap-2 rounded-t-xl transition-all duration-150 select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-1',
                    isActive
                      ? 'z-10 -mb-[2px] bg-gold text-black font-black border-2 border-gray-900 dark:border-gold border-b-0 px-3.5 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm shadow-[0_-2px_10px_rgba(255,192,0,0.2)]'
                      : 'bg-[var(--album-tab-inactive-bg)] hover:bg-[var(--album-tab-inactive-hover)] text-stone-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-white font-semibold border border-b-0 border-stone-300/90 dark:border-slate-700/80 px-3 sm:px-3.5 py-1.5 sm:py-2 text-xs sm:text-sm'
                  )}
                >
                  <span className="max-w-[135px] sm:max-w-[185px] truncate">
                    {page.title}
                  </span>

                  <span
                    className={cn(
                      'font-mono text-[10px] sm:text-[11px] leading-none tabular-nums px-1.5 py-0.5',
                      isActive
                        ? 'rounded-md bg-black/15 text-black font-extrabold'
                        : isCompleted
                          ? 'rounded-md bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 font-bold'
                          : 'rounded-md bg-black/[0.04] dark:bg-white/[0.06] text-stone-500 dark:text-slate-400 font-semibold'
                    )}
                  >
                    {hasProgress ? `${page.ownedCount}/${page.totalCount}` : page.totalCount}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Archival Printed Paper Sheet */}
      <div
        role="tabpanel"
        id={activePage ? `album-panel-${String(activePage.id)}` : undefined}
        aria-labelledby={activePage ? `album-tab-${String(activePage.id)}` : undefined}
        className={cn(
          'album-paper-sheet relative border-2 border-gray-900/15 dark:border-slate-700 rounded-b-2xl rounded-tr-2xl shadow-sm p-3.5 sm:p-5 md:p-6',
          pages.length === 0 || activeIndex > 0 ? 'rounded-tl-xl' : 'rounded-tl-none'
        )}
      >
        {/* Spread Page Header Band */}
        {activePage && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 sm:mb-5 border-b border-stone-300/80 dark:border-slate-700/80">
            <div className="flex items-stretch gap-3 min-w-0">
              {/* Editorial Panini Spine Accent */}
              <div
                aria-hidden="true"
                className={cn(
                  'w-1.5 rounded-full shrink-0 my-0.5',
                  activePage.type === 'special'
                    ? 'bg-gradient-to-b from-purple-500 via-amber-400 to-gold'
                    : 'bg-gradient-to-b from-gold via-amber-400 to-amber-500'
                )}
              />

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.11em] text-stone-500 dark:text-slate-400">
                  <span>{resolvedSectionLabel}</span>
                  <span aria-hidden="true" className="opacity-50">
                    ·
                  </span>
                  <span className="font-mono tracking-normal">
                    {t('spacesCount', { count: activePage.totalCount })}
                  </span>
                </div>
                <h3 className="text-lg sm:text-2xl font-black uppercase tracking-tight text-gray-900 dark:text-stone-50 leading-tight mt-0.5 break-words">
                  {activePage.title}
                </h3>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap sm:flex-nowrap shrink-0">
              <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-stone-200/75 dark:bg-slate-800 border border-stone-300/90 dark:border-slate-700 font-mono text-[11px] sm:text-xs font-bold text-stone-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                {t('pageCounter', {
                  current: currentPageNum,
                  total: pages.length,
                })}
              </span>
              {headerAction}
            </div>
          </div>
        )}

        {/* Spread Body (Sticker Grid or Empty State) */}
        {children}
      </div>
    </section>
  );
}
