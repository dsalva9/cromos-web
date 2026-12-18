'use client';

import { useState, useMemo, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import Link from '@/components/ui/link';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { ModernCard, ModernCardContent } from '@/components/ui/modern-card';
import {
  AlbumPageSpread,
  STICKER_GRID_CLASS,
  type AlbumSpreadPageTab,
} from '@/components/templates/AlbumPageSpread';
import { StickerSlotCard } from '@/components/templates/StickerSlotCard';
import { OfficialAlbumGuide } from '@/components/albums/OfficialAlbumGuide';
import type { TemplateDetailsResponse } from '@/lib/templates/server-templates';
import type { OfficialCollectionSeo } from '@/lib/seo/official-collection-seo';
import {
  Star,
  UserPlus,
  FileText,
  Users,
  Share2,
  Check,
  Layout,
  ShieldCheck,
  Info,
  Eye,
  Store,
  Sparkles,
} from 'lucide-react';
import {
  COLLECTORS_COLD_START_THRESHOLD,
  isCardWorld,
  isNewCollection,
  shouldShowRating,
} from '@/types/templates';

interface PublicAlbumDetailContentProps {
  data: TemplateDetailsResponse;
  templateId: number;
  officialSeo?: OfficialCollectionSeo | null;
}

export function PublicAlbumDetailContent({
  data,
  templateId,
  officialSeo = null,
}: PublicAlbumDetailContentProps) {
  const t = useTranslations('albumes.detail');
  const tTemplates = useTranslations('templates.detail');
  const tCard = useTranslations('templates.card');
  const tSpread = useTranslations('templates.albumSpread');
  const { template, pages } = data;
  const [linkCopied, setLinkCopied] = useState(false);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [template.image_url]);

  // Default to Page 1 so SSR immediately renders all tab titles + Page 1's sticker empty-space cards
  const [activePageId, setActivePageId] = useState<string>(() =>
    pages[0] ? String(pages[0].id) : ''
  );

  const isOfficial = template.is_featured === true;
  const activeOfficialSeo = isOfficial ? (officialSeo ?? null) : null;
  const totalSlots = pages.reduce((sum, p) => sum + p.slots_count, 0);
  const showRating = shouldShowRating(template.rating_count);
  const showCollectorCount =
    (template.copies_count ?? 0) >= COLLECTORS_COLD_START_THRESHOLD;
  const showNewBadge =
    !showCollectorCount && isNewCollection(template.created_at);
  const isCards = activeOfficialSeo
    ? activeOfficialSeo.itemType === 'cards'
    : isCardWorld(template.category);
  const itemUnitLabel = isCards ? tCard('cards') : t('stickers');

  const trimmedDescription = template.description?.trim() ?? '';
  const normalizedDescription = trimmedDescription.toLowerCase();
  const hasDistinctDescription =
    trimmedDescription.length > 0 &&
    normalizedDescription !== template.title.trim().toLowerCase() &&
    (!activeOfficialSeo ||
      normalizedDescription !==
        activeOfficialSeo.displayName.trim().toLowerCase());

  const resolvedActivePageId = useMemo(() => {
    if (pages.length === 0) return '';
    if (activePageId && pages.some(p => String(p.id) === activePageId)) {
      return activePageId;
    }
    return String(pages[0].id);
  }, [pages, activePageId]);

  const spreadPages: AlbumSpreadPageTab[] = useMemo(
    () =>
      pages.map(page => ({
        id: page.id,
        pageNumber: page.page_number,
        title: page.title,
        type: page.type,
        totalCount: page.slots?.length ?? page.slots_count ?? 0,
      })),
    [pages]
  );

  const activePage = useMemo(
    () =>
      pages.find(p => String(p.id) === resolvedActivePageId) ??
      pages[0] ??
      null,
    [pages, resolvedActivePageId]
  );

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <div className="container mx-auto px-4 py-6 md:py-10">
        {/* Navigation */}
        <div className="flex items-center justify-between max-w-6xl mx-auto mb-6">
          <Link
            href="/albumes"
            className="text-sm font-medium text-gray-600 dark:text-gray-400 hover:text-gold transition-colors"
          >
            {t('backLink')}
          </Link>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleCopyLink}
            className="text-gray-600 dark:text-gray-400"
          >
            {linkCopied ? (
              <>
                <Check className="h-4 w-4 mr-1" /> {t('linkCopied')}
              </>
            ) : (
              <>
                <Share2 className="h-4 w-4 mr-1" /> {t('shareTitle')}
              </>
            )}
          </Button>
        </div>

        {/* Hero & CTA */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8 max-w-6xl mx-auto mb-10">
          {/* Main Hero Info */}
          <div className="lg:col-span-2 space-y-6">
            {/* Cover Image */}
            <ModernCard
              className={
                isOfficial
                  ? 'border-2 border-gold/60 ring-1 ring-gold/20'
                  : undefined
              }
            >
              <ModernCardContent className="p-0">
                <div className="relative aspect-video bg-gradient-to-br from-amber-50 to-orange-50 dark:from-slate-700 dark:to-slate-800 rounded-xl overflow-hidden">
                  {template.image_url && !imgError ? (
                    <Image
                      src={template.image_url}
                      alt={
                        activeOfficialSeo
                          ? activeOfficialSeo.displayName
                          : template.title
                      }
                      fill
                      className="object-contain"
                      sizes="(max-width: 1024px) 100vw, 66vw"
                      priority
                      onError={() => setImgError(true)}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <Layout className="w-24 h-24 text-amber-200/60 dark:text-slate-500/50" />
                    </div>
                  )}

                  {isOfficial && (
                    <div className="absolute top-3 left-3 z-10">
                      <div
                        title={tCard('officialTooltip')}
                        className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wide bg-gradient-to-r from-amber-400 via-gold to-yellow-400 text-black shadow-md ring-1 ring-black/15"
                      >
                        <ShieldCheck className="h-3.5 w-3.5 stroke-[2.5]" />
                        {tTemplates('officialBadge')}
                      </div>
                    </div>
                  )}
                </div>
              </ModernCardContent>
            </ModernCard>

            {/* Title & Stats */}
            <div>
              <div className="flex flex-wrap items-center gap-3 mb-3">
                <h1 className="text-2xl sm:text-3xl md:text-4xl font-black uppercase text-gray-900 dark:text-white tracking-tight leading-tight">
                  {activeOfficialSeo ? activeOfficialSeo.h1 : template.title}
                </h1>
                {isOfficial && (
                  <span
                    title={tCard('officialTooltip')}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wide bg-gradient-to-r from-amber-400 via-gold to-yellow-400 text-black shadow-sm ring-1 ring-black/15 shrink-0"
                  >
                    <ShieldCheck
                      className="h-3.5 w-3.5 stroke-[2.5]"
                      aria-hidden="true"
                    />
                    {tTemplates('officialBadge')}
                  </span>
                )}
              </div>
              {activeOfficialSeo ? (
                <div className="space-y-2.5 mb-4">
                  <p className="text-base sm:text-lg text-gray-700 dark:text-gray-200 leading-relaxed font-normal">
                    {activeOfficialSeo.intro}
                  </p>
                  {hasDistinctDescription && (
                    <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                      {trimmedDescription}
                    </p>
                  )}
                </div>
              ) : (
                template.description && (
                  <p className="text-gray-600 dark:text-gray-400 mb-4">
                    {template.description}
                  </p>
                )
              )}
              <div className="flex flex-wrap items-center gap-4 text-sm text-gray-500 dark:text-gray-400">
                {!isOfficial && template.author_nickname && (
                  <span>
                    {t('by')}{' '}
                    <strong className="text-gray-900 dark:text-white">
                      {template.author_nickname}
                    </strong>
                  </span>
                )}
                {showRating && (
                  <div className="flex items-center gap-1">
                    <Star className="h-4 w-4 fill-gold text-gold" />
                    <span className="font-bold text-gray-900 dark:text-white font-mono tabular-nums">
                      {template.rating_avg.toFixed(1)}
                    </span>
                    <span className="font-mono tabular-nums">
                      ({template.rating_count} {t('ratingsSuffix')})
                    </span>
                  </div>
                )}
                <div className="flex items-center gap-1">
                  <FileText className="h-4 w-4" />
                  <span>
                    <span className="font-mono tabular-nums font-semibold text-gray-900 dark:text-white">
                      {pages.length}
                    </span>{' '}
                    {t('pages')}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <Layout className="h-4 w-4" />
                  <span>
                    <span className="font-mono tabular-nums font-semibold text-gray-900 dark:text-white">
                      {totalSlots}
                    </span>{' '}
                    {itemUnitLabel}
                  </span>
                </div>
                {showCollectorCount ? (
                  <div className="flex items-center gap-1">
                    <Users className="h-4 w-4" />
                    <span>
                      <span className="font-mono tabular-nums font-semibold text-gray-900 dark:text-white">
                        {template.copies_count}
                      </span>{' '}
                      {t('collectors')}
                    </span>
                  </div>
                ) : showNewBadge ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    {tCard('newCollection')}
                  </span>
                ) : null}
              </div>

              {/* Official vs Community Matches Callout */}
              {isOfficial ? (
                <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-300/80 bg-amber-50/90 dark:border-gold/40 dark:bg-gold/10 p-4">
                  <ShieldCheck className="h-5 w-5 text-amber-600 dark:text-gold shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-amber-950 dark:text-gold">
                      {tTemplates('officialBannerTitle')}
                    </p>
                    <p className="text-xs sm:text-sm text-amber-900/85 dark:text-amber-100/85">
                      {tTemplates('officialBannerDesc')}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="mt-5 flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800/70 p-4">
                  <Info className="h-5 w-5 text-slate-600 dark:text-slate-300 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {tTemplates('communityBannerTitle')}
                    </p>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                      {tTemplates('communityBannerDesc')}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Sidebar CTA */}
          <div className="lg:col-span-1">
            <div className="sticky top-24">
              <ModernCard className="border-2 border-gold/30">
                <ModernCardContent className="p-6 space-y-4">
                  <h2 className="text-lg font-black uppercase text-gray-900 dark:text-white">
                    {t('copyTitle')}
                  </h2>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    {t('copyDesc')}
                  </p>
                  <Button
                    asChild
                    className="w-full bg-[#FFC000] hover:bg-amber-400 text-black font-bold border-2 border-black shadow-lg text-base h-12"
                  >
                    <Link href={`/signup?redirect=/templates/${templateId}`}>
                      <UserPlus className="mr-2 h-5 w-5" />
                      {t('copyButton')}
                    </Link>
                  </Button>
                  <Button
                    asChild
                    variant="outline"
                    className="w-full border-2 border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950/60 font-bold h-11"
                  >
                    <Link href={`/explorar?template_id=${templateId}`}>
                      <Store className="mr-2 h-4 w-4" />
                      {tTemplates('viewMarketplaceAds')}
                    </Link>
                  </Button>
                  <div className="text-center">
                    <Link
                      href={`/login?redirect=/templates/${templateId}`}
                      className="text-sm text-gray-500 dark:text-gray-400 hover:text-gold transition-colors"
                    >
                      {t('signInLink')}
                    </Link>
                  </div>
                </ModernCardContent>
              </ModernCard>
            </div>
          </div>
        </div>

        {/* Official 4-step Visual Guide */}
        {activeOfficialSeo && (
          <OfficialAlbumGuide seo={activeOfficialSeo} templateId={templateId} />
        )}

        {/* Concepto A Full-Width Read-Only Album Spread Checklist */}
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-wrap items-center gap-3 mb-5">
            <h2 className="text-2xl font-black uppercase text-gray-900 dark:text-white tracking-tight border-b-4 border-gold pb-1.5 w-fit">
              {t('checklist')}
            </h2>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-stone-200/85 dark:bg-slate-800 text-stone-700 dark:text-slate-300 border border-stone-300/80 dark:border-slate-700">
              <Eye className="h-3.5 w-3.5 opacity-75" aria-hidden="true" />
              {tSpread('previewBadge')}
            </span>
          </div>

          {pages.length > 0 ? (
            <AlbumPageSpread
              pages={spreadPages}
              activePageId={resolvedActivePageId}
              onPageChange={setActivePageId}
              sectionLabel={tSpread('sectionChecklist')}
            >
              {activePage && (activePage.slots?.length ?? 0) > 0 ? (
                <div className={STICKER_GRID_CLASS}>
                  {activePage.slots.map(slot => (
                    <StickerSlotCard
                      key={slot.id}
                      mode="preview"
                      slot={slot}
                      itemSchema={template.item_schema}
                    />
                  ))}
                </div>
              ) : (
                <div className="py-10 text-center text-sm text-stone-500 dark:text-slate-400">
                  <FileText className="w-10 h-10 text-stone-400 dark:text-slate-600 mx-auto mb-2" />
                </div>
              )}
            </AlbumPageSpread>
          ) : (
            <ModernCard>
              <ModernCardContent className="p-8 text-center">
                <FileText className="w-12 h-12 text-gray-400 dark:text-gray-600 mx-auto mb-3" />
              </ModernCardContent>
            </ModernCard>
          )}
        </div>
      </div>
    </div>
  );
}
