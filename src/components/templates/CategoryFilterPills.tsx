'use client';

import type { ComponentType } from 'react';
import {
  LayoutGrid,
  Trophy,
  Sparkles,
  Star,
  Medal,
  Layers,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import {
  TEMPLATE_CATEGORIES,
  type TemplateCategory,
} from '@/types/v1.6.0';

export interface CategoryFilterPillsProps {
  value: TemplateCategory | null;
  onChange: (value: TemplateCategory | null) => void;
  className?: string;
}

type CategoryOptionKey = 'all' | TemplateCategory;

const CATEGORY_ICONS: Record<
  CategoryOptionKey,
  ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
> = {
  all: LayoutGrid,
  football: Trophy,
  pokemon: Sparkles,
  kiosco: Star,
  sports: Medal,
  tcg: Layers,
};

export function CategoryFilterPills({
  value,
  onChange,
  className,
}: CategoryFilterPillsProps) {
  const t = useTranslations('templates.categories');

  const options: Array<{
    key: CategoryOptionKey;
    value: TemplateCategory | null;
    label: string;
  }> = [
    { key: 'all', value: null, label: t('all') },
    ...TEMPLATE_CATEGORIES.map((category) => ({
      key: category,
      value: category,
      label: t(category),
    })),
  ];

  return (
    <div
      role="group"
      aria-label={t('label')}
      className={cn(
        'flex items-center gap-2 overflow-x-auto scrollbar-hide pb-0.5 max-w-full min-w-0',
        className
      )}
    >
      {options.map((option) => {
        const isActive = value === option.value;
        const Icon = CATEGORY_ICONS[option.key];

        return (
          <button
            key={option.key}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(option.value)}
            className={cn(
              'shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 sm:px-3.5 py-1.5 text-xs sm:text-sm whitespace-nowrap transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-1',
              isActive
                ? 'bg-gold text-black font-bold border-2 border-black shadow-sm'
                : 'border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/80 font-medium text-gray-700 dark:text-gray-300 hover:border-gray-400 dark:hover:border-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-white'
            )}
          >
            <Icon
              className={cn(
                'h-3.5 w-3.5 shrink-0',
                isActive
                  ? 'text-black stroke-[2.5]'
                  : 'text-gray-500 dark:text-gray-400'
              )}
              aria-hidden={true}
            />
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
