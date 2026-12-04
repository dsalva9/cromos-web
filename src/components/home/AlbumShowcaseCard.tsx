'use client';

import Link from '@/components/ui/link';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { ModernCard, ModernCardContent } from '@/components/ui/modern-card';
import { FileText, Layout, Eye, ShieldCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { isTemplateCategory, type TemplateCategory } from '@/types/v1.6.0';

export interface AlbumShowcaseCardData {
  id: string | number;
  title: string;
  description: string | null;
  image_url: string | null;
  pages_count: number;
  total_slots?: number;
  slug?: string;
  category?: TemplateCategory;
  is_featured?: boolean;
}

interface AlbumShowcaseCardProps {
  template: AlbumShowcaseCardData;
  compact?: boolean;
}

export function AlbumShowcaseCard({ template, compact = false }: AlbumShowcaseCardProps) {
  const t = useTranslations('templates');
  const href = template.slug
    ? `/albumes/${template.slug}`
    : `/albumes/${template.id}`;
  const isOfficial = template.is_featured === true;
  const categoryLabel =
    template.category && isTemplateCategory(template.category)
      ? t(`categories.${template.category}`)
      : null;

  return (
    <Link href={href} className="block group">
      <ModernCard
        className={`h-full transition-all duration-300 hover:shadow-xl hover:-translate-y-1 ${
          isOfficial
            ? 'border-2 border-gold/60 ring-1 ring-gold/20 shadow-gold/10 hover:border-gold'
            : 'hover:border-gold/40'
        }`}
      >
        <ModernCardContent className="p-0 flex flex-col h-full">
          {/* Image */}
          <div className="relative aspect-[4/3] bg-gradient-to-br from-amber-50 to-orange-50 dark:from-slate-700 dark:to-slate-800 rounded-t-xl overflow-hidden">
            {template.image_url ? (
              <Image
                src={template.image_url}
                alt={template.title}
                fill
                className="object-contain p-2 group-hover:scale-105 transition-transform duration-300"
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <Layout className="w-16 h-16 text-amber-200/60 dark:text-slate-500/50" />
              </div>
            )}

            {isOfficial && (
              <div className="absolute top-2.5 left-2.5 z-10">
                <div
                  title={t('card.officialTooltip')}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wide bg-gradient-to-r from-amber-400 via-gold to-yellow-400 text-black shadow-md ring-1 ring-black/15"
                >
                  <ShieldCheck className="h-3.5 w-3.5 stroke-[2.5]" />
                  {t('card.featured')}
                </div>
              </div>
            )}
          </div>

          {/* Content */}
          <div className="p-4 flex flex-col flex-1">
            <h3 className="font-bold text-gray-900 dark:text-white text-base line-clamp-2 mb-1">
              {template.title}
            </h3>

            {template.description && (
              <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-2 mb-3">
                {template.description}
              </p>
            )}

            <div className={`flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500 dark:text-gray-400 mt-auto ${compact ? '' : 'mb-3'}`}>
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex items-center gap-1 shrink-0">
                  <FileText className="h-3.5 w-3.5" />
                  {template.pages_count} pág.
                </span>
                {template.total_slots != null && template.total_slots > 0 && (
                  <span className="flex items-center gap-1 shrink-0">
                    <Layout className="h-3.5 w-3.5" />
                    {template.total_slots} cromos
                  </span>
                )}
              </div>

              {categoryLabel && (
                <span className="shrink-0 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 border border-gray-200/80 dark:border-slate-700/80">
                  {categoryLabel}
                </span>
              )}
            </div>

            {!compact && (
              <Button
                className="w-full bg-gold text-black hover:bg-gold-light font-medium transition-all duration-300"
                size="sm"
              >
                <Eye className="mr-2 h-4 w-4" />
                {t('card.viewAlbum')}
              </Button>
            )}
          </div>
        </ModernCardContent>
      </ModernCard>
    </Link>
  );
}
