'use client';

import { SearchBar } from '@/components/marketplace/SearchBar';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { OfficialFilterToggle } from '@/components/templates/OfficialFilterToggle';
import { CategoryFilterPills } from '@/components/templates/CategoryFilterPills';
import type {
  TemplateOriginFilter,
  PublicTemplateCounts,
  TemplateCategory,
  TemplateSortOption,
} from '@/hooks/templates/useTemplates';
import { useTranslations } from 'next-intl';

interface TemplateFiltersProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  sortBy: TemplateSortOption;
  onSortChange: (value: TemplateSortOption) => void;
  originFilter?: TemplateOriginFilter;
  onOriginFilterChange?: (value: TemplateOriginFilter) => void;
  categoryFilter?: TemplateCategory | null;
  onCategoryFilterChange?: (value: TemplateCategory | null) => void;
  counts?: PublicTemplateCounts | null;
}

export function TemplateFilters({
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
  originFilter,
  onOriginFilterChange,
  categoryFilter = null,
  onCategoryFilterChange,
  counts,
}: TemplateFiltersProps) {
  const t = useTranslations('templates.filters');

  return (
    <div className="space-y-3">
      {/* World Tabs at TOP (above search & origin filters) */}
      {onCategoryFilterChange && (
        <CategoryFilterPills
          value={categoryFilter}
          onChange={onCategoryFilterChange}
        />
      )}

      {/* Unified Search + Origin + Sort Toolbar */}
      <div className="rounded-2xl border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900/90 p-3 sm:p-4 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          {/* Single Search Bar */}
          <div className="flex-1 min-w-0">
            <SearchBar
              value={searchQuery}
              onChange={onSearchChange}
              placeholder={t('searchPlaceholder')}
              className="h-10 rounded-xl bg-white dark:bg-gray-800 border-2 border-gray-900 dark:border-gray-600 text-gray-900 dark:text-white placeholder:text-gray-500 dark:placeholder:text-gray-400"
            />
          </div>

          {/* Origin Segmented Filter + Sort */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            {originFilter && onOriginFilterChange && (
              <div className="shrink-0">
                <OfficialFilterToggle
                  value={originFilter}
                  onChange={onOriginFilterChange}
                  counts={counts}
                />
              </div>
            )}

            <Select
              value={sortBy}
              onValueChange={(v) => onSortChange(v as TemplateSortOption)}
            >
              <SelectTrigger
                aria-label={t('sortLabel')}
                className="w-full sm:w-44 h-10 rounded-xl bg-white dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white font-medium shrink-0"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="recent">{t('sortRecent')}</SelectItem>
                <SelectItem value="active">{t('sortActive')}</SelectItem>
                <SelectItem value="popular">{t('sortPopular')}</SelectItem>
                <SelectItem value="rating">{t('sortRating')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>
    </div>
  );
}
