'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Link from '@/components/ui/link';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { ModernCard, ModernCardContent } from '@/components/ui/modern-card';
import type {
  TemplateDetailsResponse,
  TemplateSlot,
} from '@/lib/templates/server-templates';
import type { ItemFieldDefinition } from '@/types/v1.6.0';
import { Star, UserPlus, FileText, Users, Share2, Check, Layout, ShieldCheck, Info } from 'lucide-react';

function getVisibleCustomFields(
  itemSchema: ItemFieldDefinition[] | null | undefined,
  slotData: TemplateSlot['data']
): Array<{ name: string; value: string }> {
  if (!Array.isArray(itemSchema) || itemSchema.length === 0 || !slotData) {
    return [];
  }

  return itemSchema.flatMap((field) => {
    const value = slotData[field.name];
    if (
      value === undefined ||
      value === null ||
      (typeof value === 'string' && value.trim() === '')
    ) {
      return [];
    }
    return [{ name: field.name, value: String(value) }];
  });
}

interface PublicAlbumDetailContentProps {
  data: TemplateDetailsResponse;
  templateId: number;
}

export function PublicAlbumDetailContent({ data, templateId }: PublicAlbumDetailContentProps) {
  const t = useTranslations('albumes.detail');
  const tTemplates = useTranslations('templates.detail');
  const tCard = useTranslations('templates.card');
  const { template, pages } = data;
  const [linkCopied, setLinkCopied] = useState(false);

  const isOfficial = template.is_featured === true;
  const totalSlots = pages.reduce((sum, p) => sum + p.slots_count, 0);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch { /* ignore */ }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      <div className="container mx-auto px-4 py-6 md:py-10">
        {/* Navigation */}
        <div className="flex items-center justify-between mb-6">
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
              <><Check className="h-4 w-4 mr-1" /> {t('linkCopied')}</>
            ) : (
              <><Share2 className="h-4 w-4 mr-1" /> {t('shareTitle')}</>
            )}
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-8">
            {/* Cover Image */}
            <ModernCard className={isOfficial ? 'border-2 border-gold/60 ring-1 ring-gold/20' : undefined}>
              <ModernCardContent className="p-0">
                <div className="relative aspect-video bg-gradient-to-br from-amber-50 to-orange-50 dark:from-slate-700 dark:to-slate-800 rounded-xl overflow-hidden">
                  {template.image_url ? (
                    <Image
                      src={template.image_url}
                      alt={template.title}
                      fill
                      className="object-contain"
                      sizes="(max-width: 1024px) 100vw, 66vw"
                      priority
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
                <h1 className="text-3xl md:text-4xl font-black uppercase text-gray-900 dark:text-white tracking-tight">
                  {template.title}
                </h1>
                {isOfficial && (
                  <span
                    title={tCard('officialTooltip')}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wide bg-gradient-to-r from-amber-400 via-gold to-yellow-400 text-black shadow-sm ring-1 ring-black/15 shrink-0"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 stroke-[2.5]" />
                    {tTemplates('officialBadge')}
                  </span>
                )}
              </div>
              {template.description && (
                <p className="text-gray-600 dark:text-gray-400 mb-4">
                  {template.description}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-4 text-sm text-gray-500 dark:text-gray-400">
                <span>{t('by')} <strong className="text-gray-900 dark:text-white">{template.author_nickname}</strong></span>
                <div className="flex items-center gap-1">
                  <Star className="h-4 w-4 fill-gold text-gold" />
                  <span className="font-bold text-gray-900 dark:text-white">{template.rating_avg.toFixed(1)}</span>
                  <span>({template.rating_count} {t('ratingsSuffix')})</span>
                </div>
                <div className="flex items-center gap-1">
                  <FileText className="h-4 w-4" />
                  <span>{pages.length} {t('pages')}</span>
                </div>
                <div className="flex items-center gap-1">
                  <Layout className="h-4 w-4" />
                  <span>{totalSlots} {t('stickers')}</span>
                </div>
                <div className="flex items-center gap-1">
                  <Users className="h-4 w-4" />
                  <span>{template.copies_count} {t('collectors')}</span>
                </div>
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

            {/* Checklist */}
            <div>
              <h2 className="text-2xl font-black uppercase text-gray-900 dark:text-white tracking-tight border-b-4 border-gold pb-2 w-fit mb-6">
                {t('checklist')}
              </h2>
              <div className="space-y-6">
                {pages.map((page) => (
                  <ModernCard key={page.id}>
                    <ModernCardContent className="p-4 md:p-6">
                      <h3 className="font-bold text-gray-900 dark:text-white mb-3">
                        {t('page')} {page.page_number}: {page.title}
                        <span className="ml-2 text-sm font-normal text-gray-500 dark:text-gray-400">
                          ({page.slots_count} {t('stickers')})
                        </span>
                      </h3>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2">
                        {(page.slots ?? []).map((slot) => {
                          const customFieldEntries = getVisibleCustomFields(
                            template.item_schema,
                            slot.data
                          );

                          return (
                            <div
                              key={slot.id}
                              className={`px-3 py-2 rounded-lg text-sm flex flex-col ${
                                slot.is_special
                                  ? 'bg-gold/10 border border-gold/30 text-amber-900 dark:text-gold'
                                  : 'bg-gray-100 dark:bg-gray-800 border border-transparent text-gray-700 dark:text-gray-300'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1 flex-wrap">
                                <span
                                  className={`font-mono font-bold text-xs shrink-0 ${
                                    slot.is_special
                                      ? 'text-amber-800 dark:text-gold'
                                      : 'text-gray-600 dark:text-gray-400'
                                  }`}
                                >
                                  #{slot.slot_number}
                                  {slot.slot_variant || ''}
                                </span>
                                {slot.is_special && (
                                  <span className="text-[10px] font-bold uppercase leading-tight bg-gold/25 text-amber-900 dark:bg-gold/20 dark:text-gold px-1.5 py-0.5 rounded shrink-0">
                                    {t('special')}
                                  </span>
                                )}
                              </div>
                              <span
                                className={`text-xs font-medium mt-0.5 block break-words ${
                                  slot.is_special
                                    ? 'text-amber-950 dark:text-gold'
                                    : 'text-gray-900 dark:text-gray-100'
                                }`}
                              >
                                {slot.label || `Cromo ${slot.slot_number}`}
                              </span>
                              {customFieldEntries.length > 0 && (
                                <div
                                  className={`mt-1.5 pt-1.5 border-t space-y-0.5 text-[11px] leading-snug ${
                                    slot.is_special
                                      ? 'border-gold/25'
                                      : 'border-gray-200 dark:border-gray-700'
                                  }`}
                                >
                                  {customFieldEntries.map((entry) => (
                                    <div
                                      key={entry.name}
                                      className="break-words"
                                    >
                                      <span
                                        className={
                                          slot.is_special
                                            ? 'font-medium text-amber-800/85 dark:text-gold/75'
                                            : 'font-medium text-gray-500 dark:text-gray-400'
                                        }
                                      >
                                        {entry.name}:
                                      </span>{' '}
                                      <span
                                        className={
                                          slot.is_special
                                            ? 'text-amber-950 dark:text-amber-100'
                                            : 'text-gray-700 dark:text-gray-300'
                                        }
                                      >
                                        {entry.value}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </ModernCardContent>
                  </ModernCard>
                ))}
              </div>
            </div>
          </div>

          {/* Sidebar CTA */}
          <div className="lg:col-span-1">
            <div className="sticky top-24">
              <ModernCard className="border-2 border-gold/30">
                <ModernCardContent className="p-6 space-y-4">
                  <h3 className="text-lg font-black uppercase text-gray-900 dark:text-white">
                    {t('copyTitle')}
                  </h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    {t('copyDesc')}
                  </p>
                  <Button
                    asChild
                    className="w-full bg-gold hover:bg-yellow-400 text-black font-bold border-2 border-black shadow-lg text-base h-12"
                  >
                    <Link href={`/signup?redirect=/templates/${templateId}`}>
                      <UserPlus className="mr-2 h-5 w-5" />
                      {t('copyButton')}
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
      </div>
    </div>
  );
}
