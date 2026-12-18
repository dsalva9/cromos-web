'use client';

import { useState, useEffect } from 'react';
import Link from '@/components/ui/link';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { ModernCard, ModernCardContent } from '@/components/ui/modern-card';
import { CollectionLiquidityStrip } from '@/components/templates/CollectionLiquidityStrip';
import {
  Layout,
  ShieldCheck,
  Sparkles,
  Users,
  Star,
  BellPlus,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  isTemplateCategory,
  type TemplateCategory,
  type TemplateLiquidityMetrics,
  COLLECTORS_COLD_START_THRESHOLD,
  isCardWorld,
  isNewCollection,
  shouldShowRating,
  getEffectiveCollectorsCount,
  buildCollectionAlertHref,
} from '@/types/templates';

export interface AlbumShowcaseCardData extends TemplateLiquidityMetrics {
  id: string | number;
  title: string;
  description: string | null;
  image_url: string | null;
  pages_count: number;
  total_slots?: number;
  slug?: string;
  category?: TemplateCategory;
  is_featured?: boolean;
  author_nickname?: string;
  rating_avg?: number;
  rating_count?: number;
  copies_count?: number;
  created_at?: string;
}

interface AlbumShowcaseCardProps {
  template: AlbumShowcaseCardData;
  compact?: boolean;
}

export function AlbumShowcaseCard({
  template,
  compact = false,
}: AlbumShowcaseCardProps) {
  const t = useTranslations('templates');
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [template.image_url]);
  const href = template.slug
    ? `/albumes/${template.slug}`
    : `/albumes/${template.id}`;

  const isOfficial = template.is_featured === true;
  const adsCount = Math.max(0, Math.floor(template.marketplace_ads_count ?? 0));
  const matchRepesCount = Math.max(
    0,
    Math.floor(template.match_duplicates_count ?? 0)
  );
  const collectorsCount = getEffectiveCollectorsCount(
    template.active_collectors_count,
    template.copies_count
  );
  const showCollectorCount = collectorsCount >= COLLECTORS_COLD_START_THRESHOLD;
  const showNewBadge =
    !showCollectorCount && isNewCollection(template.created_at);
  const showRating =
    shouldShowRating(template.rating_count) &&
    typeof template.rating_avg === 'number';

  const totalSlots = template.total_slots ?? 0;
  const itemUnitLabel = isCardWorld(template.category)
    ? t('card.cards')
    : t('card.stickers');

  const categoryLabel =
    template.category && isTemplateCategory(template.category)
      ? t(`categories.${template.category}`)
      : null;

  const exploreMarketplaceHref = `/explorar?template_id=${template.id}`;
  const signupTemplateHref = `/signup?redirect=${encodeURIComponent(
    `/templates/${template.id}`
  )}`;
  const alertSignupHref = `/signup?redirect=${encodeURIComponent(
    buildCollectionAlertHref({
      templateId: template.id,
      title: template.title,
    })
  )}`;

  const primaryGoldBtnClass =
    'w-full h-10 px-2 sm:px-3 has-[>svg]:px-2 sm:has-[>svg]:px-3 gap-1 sm:gap-1.5 bg-[#FFC000] hover:bg-amber-400 text-black border-2 border-black font-bold normal-case tracking-tight text-[11px] sm:text-xs md:text-sm whitespace-nowrap rounded-xl shadow-xs transition-all';
  const secondaryOutlineBtnClass =
    'w-full h-10 px-2 sm:px-3 has-[>svg]:px-2 sm:has-[>svg]:px-3 gap-1 sm:gap-1.5 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 text-gray-900 dark:text-white border-2 border-gray-900/20 dark:border-gray-600 hover:border-gray-900 dark:hover:border-gray-400 font-semibold normal-case tracking-tight text-[11px] sm:text-xs md:text-sm whitespace-nowrap rounded-xl transition-all';

  return (
    <ModernCard
      className={`group rounded-2xl bg-white dark:bg-gray-900 transition-all duration-200 hover:shadow-lg h-full ${
        isOfficial
          ? 'border-2 border-black/85 dark:border-gold/70 ring-1 ring-gold/20 shadow-sm'
          : 'border border-gray-200 dark:border-gray-800 hover:border-gray-400 dark:hover:border-gray-600 shadow-sm'
      }`}
    >
      <ModernCardContent className="p-3.5 sm:p-4 flex flex-col h-full">
        {/* Top Horizontal Row: Left Compact Thumbnail + Header */}
        <div className="flex items-start gap-3 sm:gap-4">
          <Link
            href={href}
            aria-label={t('card.viewCollection', { title: template.title })}
            className="relative w-20 h-24 sm:w-24 sm:h-28 shrink-0 rounded-xl border border-amber-200/80 dark:border-gray-700 bg-gradient-to-br from-amber-50 to-orange-50 dark:from-gray-800 dark:to-gray-900 overflow-hidden block"
          >
            {template.image_url && !imgError ? (
              <Image
                src={template.image_url}
                alt={t('card.coverAlt', { title: template.title })}
                fill
                className="object-contain p-1.5 transition-transform duration-300 group-hover:scale-105"
                sizes="(max-width: 640px) 80px, 96px"
                onError={() => setImgError(true)}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <Layout className="w-8 h-8 text-amber-300 dark:text-gray-600" />
              </div>
            )}
          </Link>

          <div className="flex-1 min-w-0">
            {/* Badges Row */}
            <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
              {isOfficial ? (
                <span
                  title={t('card.officialTooltip')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wide bg-[#FFC000] text-black border border-black/80"
                >
                  <ShieldCheck
                    className="h-3 w-3 stroke-[2.5]"
                    aria-hidden="true"
                  />
                  {t('card.featured')}
                </span>
              ) : (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700">
                  {t('card.community')}
                </span>
              )}

              {showNewBadge && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                  <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                  {t('card.newCollection')}
                </span>
              )}
            </div>

            {/* Bold Title */}
            <Link href={href} className="block">
              <h3 className="font-bold text-gray-900 dark:text-white text-base sm:text-[17px] leading-snug line-clamp-2 hover:text-amber-700 dark:hover:text-gold transition-colors">
                {template.title}
              </h3>
            </Link>

            {/* World-aware 1-line metadata */}
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-gray-600 dark:text-gray-400">
              {totalSlots > 0 ? (
                <span className="font-medium">
                  <span className="font-mono tabular-nums font-semibold text-gray-900 dark:text-gray-200">
                    {totalSlots}
                  </span>{' '}
                  {itemUnitLabel}
                </span>
              ) : template.pages_count > 0 ? (
                <span className="font-medium">
                  <span className="font-mono tabular-nums font-semibold text-gray-900 dark:text-gray-200">
                    {template.pages_count}
                  </span>{' '}
                  {t('card.pages')}
                </span>
              ) : null}

              {showCollectorCount && (
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    <span className="font-mono tabular-nums font-semibold text-gray-900 dark:text-gray-200">
                      {collectorsCount}
                    </span>{' '}
                    {t('card.collectorsLabel')}
                  </span>
                </span>
              )}

              {showRating && (
                <span className="inline-flex items-center gap-1">
                  <Star
                    className="h-3.5 w-3.5 fill-[#FFC000] text-[#FFC000] shrink-0"
                    aria-hidden="true"
                  />
                  <span className="font-mono tabular-nums font-bold text-gray-900 dark:text-white">
                    {template.rating_avg!.toFixed(1)}
                  </span>
                  <span className="font-mono tabular-nums text-gray-500 dark:text-gray-400">
                    ({template.rating_count})
                  </span>
                </span>
              )}

              {!isOfficial && template.author_nickname && (
                <span className="truncate max-w-[150px]">
                  {t('card.by')}{' '}
                  <span className="font-medium text-gray-700 dark:text-gray-300">
                    {template.author_nickname}
                  </span>
                </span>
              )}

              {categoryLabel && (
                <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200/80 dark:border-gray-700/80">
                  {categoryLabel}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* 2-Column Color-Coded Liquidity Strip */}
        <CollectionLiquidityStrip
          adsCount={adsCount}
          matchDuplicatesCount={matchRepesCount}
          marketplaceHref={exploreMarketplaceHref}
          compact={compact}
          className="mt-3"
        />

        {/* State-Aware 2-Button Footer (hidden on compact home showcase cards) */}
        {!compact && (
          <div className="grid grid-cols-2 gap-1.5 sm:gap-2 mt-auto pt-3 border-t border-gray-100 dark:border-gray-800">
            {adsCount > 0 ? (
              <>
                <Button asChild size="sm" className={primaryGoldBtnClass}>
                  <Link href={exploreMarketplaceHref}>
                    <span className="tabular-nums">
                      {t('card.viewAds', { count: adsCount })}
                    </span>
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className={secondaryOutlineBtnClass}
                >
                  <Link href={signupTemplateHref}>
                    <span>{t('card.useTemplateShort')}</span>
                  </Link>
                </Button>
              </>
            ) : matchRepesCount > 0 ? (
              <>
                <Button asChild size="sm" className={primaryGoldBtnClass}>
                  <Link href={signupTemplateHref}>
                    <span>{t('card.useForMatch')}</span>
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className={secondaryOutlineBtnClass}
                >
                  <Link href={alertSignupHref}>
                    <BellPlus className="h-3.5 w-3.5 shrink-0" />
                    <span>{t('card.createAlert')}</span>
                  </Link>
                </Button>
              </>
            ) : (
              <>
                <Button asChild size="sm" className={primaryGoldBtnClass}>
                  <Link href={signupTemplateHref}>
                    <span>{t('card.startCollection')}</span>
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className={secondaryOutlineBtnClass}
                >
                  <Link href={alertSignupHref}>
                    <BellPlus className="h-3.5 w-3.5 shrink-0" />
                    <span>{t('card.createAlert')}</span>
                  </Link>
                </Button>
              </>
            )}
          </div>
        )}
      </ModernCardContent>
    </ModernCard>
  );
}
