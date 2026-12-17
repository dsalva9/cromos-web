'use client';

import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Layers, X } from 'lucide-react';
import { useSupabaseClient } from '@/components/providers/SupabaseProvider';
import { cn } from '@/lib/utils';

interface TemplateFilterChipProps {
  templateId: number;
  onClear: () => void;
  onTitleResolved?: (title: string) => void;
  className?: string;
}

/**
 * Removable filter chip shown at the top of Marketplace (/marketplace and /explorar)
 * when `?template_id=<id>` is active. Lightly fetches the template title via React Query
 * so both authenticated users and guests see the exact collection name.
 */
export function TemplateFilterChip({
  templateId,
  onClear,
  onTitleResolved,
  className,
}: TemplateFilterChipProps) {
  const supabase = useSupabaseClient();
  const t = useTranslations('marketplace.templateFilter');

  const { data: templateTitle } = useQuery<string | null>({
    queryKey: ['templateFilterTitle', templateId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('collection_templates')
        .select('title')
        .eq('id', templateId)
        .maybeSingle();

      if (error || !data) return null;
      return data.title ?? null;
    },
    staleTime: 10 * 60 * 1000,
    enabled: Number.isFinite(templateId) && templateId > 0,
  });

  useEffect(() => {
    if (templateTitle && onTitleResolved) {
      onTitleResolved(templateTitle);
    }
  }, [templateTitle, onTitleResolved]);

  return (
    <div className={cn('mb-5 flex items-center flex-wrap gap-2', className)}>
      <div
        role="status"
        className="inline-flex items-center gap-2 max-w-full rounded-full bg-gold/15 dark:bg-gold/15 border-2 border-black dark:border-gold/70 pl-3.5 pr-1.5 py-1.5 text-gray-900 dark:text-white shadow-sm"
      >
        <Layers className="h-4 w-4 text-black dark:text-gold shrink-0" aria-hidden="true" />
        <span className="text-xs sm:text-sm font-bold shrink-0">
          {t('label')}:
        </span>
        <span className="text-xs sm:text-sm font-semibold truncate max-w-[200px] sm:max-w-md">
          {templateTitle ?? `#${templateId}`}
        </span>
        <button
          type="button"
          onClick={onClear}
          aria-label={t('clear')}
          title={t('clear')}
          className="ml-0.5 inline-flex items-center justify-center h-6 w-6 rounded-full bg-black/10 dark:bg-white/15 hover:bg-black hover:text-white dark:hover:bg-gold dark:hover:text-black transition-colors shrink-0 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
