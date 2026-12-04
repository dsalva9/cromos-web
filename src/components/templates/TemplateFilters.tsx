'use client';

import { SearchBar } from '@/components/marketplace/SearchBar';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  OfficialFilterToggle,
  OfficialFilterHelperBanner,
} from '@/components/templates/OfficialFilterToggle';
import type {
  TemplateOriginFilter,
  PublicTemplateCounts,
} from '@/hooks/templates/useTemplates';
import { useTranslations } from 'next-intl';

type SortOption = 'recent' | 'rating' | 'popular';

interface TemplateFiltersProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  sortBy: SortOption;
  onSortChange: (value: SortOption) => void;
  originFilter?: TemplateOriginFilter;
  onOriginFilterChange?: (value: TemplateOriginFilter) => void;
  counts?: PublicTemplateCounts | null;
}

export function TemplateFilters({
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
  originFilter,
  onOriginFilterChange,
  counts,
}: TemplateFiltersProps) {
  const t = useTranslations('templates.filters');

  return (
    <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/90 p-3 sm:p-4 shadow-sm space-y-3">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        {originFilter && onOriginFilterChange && (
          <div className="shrink-0">
            <OfficialFilterToggle
              value={originFilter}
              onChange={onOriginFilterChange}
              counts={counts}
              showHelperBanner={false}
            />
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 lg:max-w-xl lg:justify-end">
          <div className="flex-1 min-w-0">
            <SearchBar
              value={searchQuery}
              onChange={onSearchChange}
              placeholder={t('searchPlaceholder')}
              className="h-10 rounded-xl bg-white dark:bg-gray-800 border-2 border-gray-900 dark:border-gray-600 text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-gray-400"
            />
          </div>

          <Select value={sortBy} onValueChange={(v) => onSortChange(v as SortOption)}>
            <SelectTrigger
              aria-label={t('sortLabel')}
              className="w-full sm:w-44 h-10 rounded-xl bg-white dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white font-medium shrink-0"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="recent">{t('sortRecent')}</SelectItem>
              <SelectItem value="rating">{t('sortRating')}</SelectItem>
              <SelectItem value="popular">{t('sortPopular')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {originFilter && <OfficialFilterHelperBanner value={originFilter} />}
    </div>
  );
}
