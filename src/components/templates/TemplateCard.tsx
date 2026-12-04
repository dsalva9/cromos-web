'use client';

import { useState } from 'react';
import { ModernCard, ModernCardContent } from '@/components/ui/modern-card';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { UserLink } from '@/components/ui/user-link';
import Link from '@/components/ui/link';
import Image from 'next/image';
import { User, Star, Copy, FileText, Layout, Eye, EyeOff, Edit, ShieldCheck } from 'lucide-react';
import { useCopyTemplate } from '@/hooks/templates/useCopyTemplate';
import { useUser } from '@/components/providers/SupabaseProvider';
import { useRouter } from '@/hooks/use-router';
import { toast } from 'sonner';
import { createRipple } from '@/lib/animations';
import { DeletionCountdown } from '@/components/deletion';
import { useTranslations } from 'next-intl';
import { isTemplateCategory, type TemplateCategory } from '@/types/v1.6.0';

export interface TemplateCardData {
  id: string | number;
  author_id: string;
  author_nickname: string;
  title: string;
  description: string | null;
  image_url: string | null;
  rating_avg: number;
  rating_count: number;
  copies_count: number;
  pages_count: number;
  total_slots?: number;
  slug?: string;
  category?: TemplateCategory;
  created_at: string;
  is_public?: boolean;
  is_featured?: boolean;
  deleted_at?: string | null;
  scheduled_for?: string | null;
}

interface TemplateCardProps {
  template: TemplateCardData;
  showVisibility?: boolean;
  showEditButton?: boolean;
  linkPrefix?: string;
  publicMode?: boolean;
}

export function TemplateCard({
  template,
  showVisibility = false,
  showEditButton = false,
  linkPrefix = '/templates',
  publicMode = false,
}: TemplateCardProps) {
  const { user } = useUser();
  const router = useRouter();
  const { copyTemplate, loading } = useCopyTemplate();
  const [copied, setCopied] = useState(false);
  const t = useTranslations('templates');

  const templateHref = template.slug && linkPrefix !== '/templates'
    ? `${linkPrefix}/${template.slug}`
    : `${linkPrefix}/${template.id}`;

  const handleCopy = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    createRipple(e, 'rgba(0, 0, 0, 0.3)');

    if (!user) {
      router.push('/login');
      return;
    }

    try {
      const copyId = await copyTemplate(String(template.id));
      setCopied(true);
      toast.success(t('card.success'));
      setTimeout(() => {
        router.push(`/mis-plantillas/${copyId}`);
      }, 1000);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t('card.error')
      );
    }
  };

  const isFeatured = template.is_featured === true;
  const categoryLabel =
    template.category && isTemplateCategory(template.category)
      ? t(`categories.${template.category}`)
      : null;

  return (
    <ModernCard className={`hover:scale-[1.02] hover:shadow-lg dark:hover:shadow-xl transition-all duration-300 h-full shadow-sm dark:shadow-md ${
      isFeatured
        ? 'border-2 border-gold/60 ring-1 ring-gold/20 shadow-gold/10'
        : 'border border-gray-200/60 dark:border-slate-700/50'
    }`}>
      <ModernCardContent className="p-0 flex flex-col h-full">
        {/* Image */}
        <Link
          href={templateHref}
          aria-label={t('card.viewCollection', { title: template.title })}
          className="block"
        >
          <div className="relative aspect-video bg-gradient-to-br from-amber-50 to-orange-50 dark:from-slate-700 dark:to-slate-800 cursor-pointer">
            {template.image_url ? (
              <Image
                src={template.image_url}
                alt={t('card.coverAlt', { title: template.title })}
                fill
                className="object-contain"
                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <Layout className="w-16 h-16 text-amber-200/60 dark:text-slate-500/50" />
              </div>
            )}

            {isFeatured && (
              <div className="absolute top-2 left-2 z-10">
                <div
                  title={t('card.officialTooltip')}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold uppercase tracking-wide bg-gradient-to-r from-amber-400 via-gold to-yellow-400 text-black shadow-md ring-1 ring-black/15"
                >
                  <ShieldCheck className="h-3.5 w-3.5 stroke-[2.5]" />
                  {t('card.featured')}
                </div>
              </div>
            )}

            {/* Badges (Visibility and Deletion) */}
            <div className="absolute top-2 right-2 flex flex-col gap-2">
              {template.deleted_at && (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-red-500/80 backdrop-blur-sm text-white shadow-sm">
                  <FileText className="h-3 w-3" />
                  {t('card.deleted')}
                </div>
              )}

              {showVisibility && template.is_public !== undefined && (
                <div
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold backdrop-blur-sm shadow-sm ${template.is_public
                    ? 'bg-green-500/80 text-white'
                    : 'bg-slate-700/80 text-slate-300'
                    }`}
                >
                  {template.is_public ? (
                    <>
                      <Eye className="h-3 w-3" />
                      {t('card.public')}
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-3 w-3" />
                      {t('card.private')}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </Link>

        {/* Content */}
        <div className="p-4 flex flex-col h-full">
          <div className="flex-grow space-y-3">
            <Link
              href={templateHref}
              className="block hover:text-gold transition-colors"
            >
              <h3 className="font-bold text-gray-900 dark:text-white text-lg line-clamp-2">
                {template.title}
              </h3>
            </Link>

            {template.description && (
              <p className="text-sm text-slate-400 line-clamp-2">
                {template.description}
              </p>
            )}

            {/* Deletion Countdown */}
            {template.deleted_at && template.scheduled_for && (
              <Alert className="bg-yellow-900/20 border-yellow-700 p-2">
                <DeletionCountdown
                  deletedAt={template.deleted_at}
                  scheduledFor={template.scheduled_for}
                  entityType="template"
                  className="text-xs"
                />
              </Alert>
            )}

            <div className="flex items-center gap-4 text-sm text-slate-400">
              <div className="flex items-center gap-1">
                <Star className="h-4 w-4 fill-gold text-gold" />
                <span className="font-bold text-gray-900 dark:text-white">
                  {template.rating_avg.toFixed(1)}
                </span>
                <span className="text-gray-500 dark:text-slate-400">({template.rating_count})</span>
              </div>

              <div className="flex items-center gap-1">
                <Copy className="h-4 w-4" />
                <span>{template.copies_count}</span>
              </div>

              <div className="flex items-center gap-1">
                <FileText className="h-4 w-4" />
                <span>
                  {template.pages_count} {t('card.pages')} - {template.total_slots ?? 0}{' '}
                  {t('card.stickers')}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-sm text-slate-400">
              <div className="flex items-center gap-1.5 min-w-0">
                <div className="w-5 h-5 rounded-full bg-slate-700 flex items-center justify-center p-1 shrink-0">
                  <User className="h-3 w-3 text-slate-400" />
                </div>
                <span className="line-clamp-1">
                  {t('card.by')}{' '}
                  <UserLink
                    userId={template.author_id}
                    nickname={template.author_nickname}
                    variant="subtle"
                    forceSpan={true}
                  />
                </span>
              </div>

              {categoryLabel && (
                <span className="shrink-0 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 border border-gray-200/80 dark:border-slate-700/80">
                  {categoryLabel}
                </span>
              )}
            </div>
          </div>

          {publicMode ? (
            <Link href={templateHref} className="w-full mt-3 block">
              <Button
                className="w-full bg-gold text-black hover:bg-gold-light font-medium relative overflow-hidden transition-all duration-300"
                size="sm"
              >
                <Eye className="mr-2 h-4 w-4" />
                {t('card.viewAlbum')}
              </Button>
            </Link>
          ) : showEditButton ? (
            <Link
              href={`/templates/${template.id}/edit`}
              className="w-full mt-3 block"
            >
              <Button
                className="w-full bg-gold text-black hover:bg-gold-light font-medium relative overflow-hidden transition-all duration-300"
                size="sm"
              >
                <Edit className="mr-2 h-4 w-4" />
                {t('card.edit')}
              </Button>
            </Link>
          ) : (
            <Button
              onClick={handleCopy}
              disabled={loading || copied}
              className="w-full bg-gold text-black hover:bg-gold-light font-medium relative overflow-hidden transition-all duration-300 mt-3"
              size="sm"
            >
              {copied ? (
                <>
                  <Copy className="mr-2 h-4 w-4" />
                  {t('card.copied')}
                </>
              ) : loading ? (
                t('card.copying')
              ) : (
                <>
                  <Copy className="mr-2 h-4 w-4" />
                  {t('card.copy')}
                </>
              )}
            </Button>
          )}
        </div>
      </ModernCardContent>
    </ModernCard>
  );
}
