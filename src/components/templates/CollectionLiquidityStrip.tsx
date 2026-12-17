'use client';

import Link from '@/components/ui/link';
import { Store, ArrowLeftRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

export interface CollectionLiquidityStripProps {
  adsCount: number;
  matchDuplicatesCount: number;
  marketplaceHref?: string;
  matchHref?: string;
  compact?: boolean;
  className?: string;
}

export function CollectionLiquidityStrip({
  adsCount,
  matchDuplicatesCount,
  marketplaceHref,
  matchHref,
  compact = false,
  className,
}: CollectionLiquidityStripProps) {
  const t = useTranslations('templates.card');
  const safeAds = Math.max(0, Math.floor(adsCount));
  const safeRepes = Math.max(0, Math.floor(matchDuplicatesCount));

  const adsLabel =
    safeAds === 0
      ? t('noAdsYet')
      : safeAds === 1
        ? t('adsCountSingular')
        : t('adsCountPlural', { count: safeAds });

  const repesLabel =
    safeRepes === 1
      ? t('repesCountSingular')
      : t('repesCountPlural', { count: safeRepes });

  const marketplaceClasses = cn(
    'flex items-center gap-2 rounded-xl border transition-colors min-w-0',
    compact ? 'px-2.5 py-2' : 'px-3 py-2.5',
    safeAds > 0
      ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800/80 text-blue-700 dark:text-blue-300'
      : 'bg-gray-100 dark:bg-gray-800/70 border-gray-200 dark:border-gray-700/80 text-gray-500 dark:text-gray-400',
    safeAds > 0 && marketplaceHref && 'hover:bg-blue-100/80 dark:hover:bg-blue-950/70'
  );

  const matchClasses = cn(
    'flex items-center gap-2 rounded-xl border transition-colors min-w-0',
    compact ? 'px-2.5 py-2' : 'px-3 py-2.5',
    safeRepes > 0
      ? 'bg-green-50 dark:bg-green-950/40 border-green-200 dark:border-green-800/80 text-green-700 dark:text-green-300'
      : 'bg-gray-100 dark:bg-gray-800/70 border-gray-200 dark:border-gray-700/80 text-gray-500 dark:text-gray-400',
    safeRepes > 0 && matchHref && 'hover:bg-green-100/80 dark:hover:bg-green-950/70'
  );

  const marketplaceInner = (
    <>
      <Store className="h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 leading-tight">
        <div className="text-xs sm:text-[13px] font-bold font-mono tabular-nums truncate">
          {adsLabel}
        </div>
        <div className="text-[11px] opacity-80 truncate">
          {t('marketplaceSublabel')}
        </div>
      </div>
    </>
  );

  const matchInner = (
    <>
      <ArrowLeftRight className="h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 leading-tight">
        <div className="text-xs sm:text-[13px] font-bold font-mono tabular-nums truncate">
          {repesLabel}
        </div>
        <div className="text-[11px] opacity-80 truncate">
          {t('matchSublabel')}
        </div>
      </div>
    </>
  );

  return (
    <div className={cn('grid grid-cols-2 gap-2', className)}>
      {safeAds > 0 && marketplaceHref ? (
        <Link href={marketplaceHref} className={marketplaceClasses}>
          {marketplaceInner}
        </Link>
      ) : (
        <div className={marketplaceClasses}>{marketplaceInner}</div>
      )}

      {safeRepes > 0 && matchHref ? (
        <Link href={matchHref} className={matchClasses}>
          {matchInner}
        </Link>
      ) : (
        <div className={matchClasses}>{matchInner}</div>
      )}
    </div>
  );
}
