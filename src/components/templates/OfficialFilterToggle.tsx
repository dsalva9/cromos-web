'use client';

import { ShieldCheck, Users, Info } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import type {
  TemplateOriginFilter,
  PublicTemplateCounts,
} from '@/hooks/templates/useTemplates';

export interface OfficialFilterToggleProps {
  value: TemplateOriginFilter;
  onChange: (value: TemplateOriginFilter) => void;
  counts?: PublicTemplateCounts | null;
  showHelperBanner?: boolean;
  className?: string;
}

export function OfficialFilterHelperBanner({
  value,
  className,
}: {
  value: TemplateOriginFilter;
  className?: string;
}) {
  const t = useTranslations('templates.filters');

  if (value === 'all') {
    return null;
  }

  const isOfficial = value === 'official';
  const rawMessage = isOfficial
    ? t('officialHelperBanner')
    : t('communityHelperBanner');
  const separatorIndex = rawMessage.indexOf(' · ');
  const lead =
    separatorIndex >= 0 ? rawMessage.slice(0, separatorIndex) : rawMessage;
  const tail =
    separatorIndex >= 0 ? rawMessage.slice(separatorIndex) : '';

  return (
    <div
      role="status"
      className={cn(
        'flex items-start sm:items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm leading-snug transition-colors',
        isOfficial
          ? 'border-amber-300/80 bg-amber-50/95 text-amber-950 dark:border-gold/35 dark:bg-gold/10 dark:text-amber-100'
          : 'border-gray-200 bg-gray-100/90 text-gray-700 dark:border-gray-700 dark:bg-gray-800/75 dark:text-gray-300',
        className
      )}
    >
      {isOfficial ? (
        <ShieldCheck
          className="h-4 w-4 text-amber-600 dark:text-gold shrink-0 mt-0.5 sm:mt-0"
          aria-hidden="true"
        />
      ) : (
        <Info
          className="h-4 w-4 text-gray-500 dark:text-gray-400 shrink-0 mt-0.5 sm:mt-0"
          aria-hidden="true"
        />
      )}
      <p>
        <span
          className={cn(
            'font-bold',
            isOfficial
              ? 'text-amber-950 dark:text-gold'
              : 'text-gray-900 dark:text-white'
          )}
        >
          {lead}
        </span>
        {tail && <span className="opacity-90">{tail}</span>}
      </p>
    </div>
  );
}

export function OfficialFilterToggle({
  value,
  onChange,
  counts,
  showHelperBanner = true,
  className,
}: OfficialFilterToggleProps) {
  const t = useTranslations('templates.filters');

  const tabs: Array<{
    key: TemplateOriginFilter;
    label: string;
    count?: number;
    icon?: 'official' | 'community';
  }> = [
    {
      key: 'official',
      label: t('officialTab'),
      count: counts?.official,
      icon: 'official',
    },
    {
      key: 'community',
      label: t('communityTab'),
      count: counts?.community,
      icon: 'community',
    },
    {
      key: 'all',
      label: t('allTab'),
      count: counts?.total,
    },
  ];

  return (
    <div className={cn('space-y-3', className)}>
      <div
        role="tablist"
        aria-label={t('officialTab')}
        className="inline-flex flex-wrap sm:flex-nowrap items-center gap-1 rounded-xl border-2 border-gray-900 dark:border-gray-600 bg-white dark:bg-gray-900 p-1 shadow-sm w-full sm:w-auto"
      >
        {tabs.map((tab) => {
          const isActive = value === tab.key;
          const isOfficialTab = tab.key === 'official';

          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange(tab.key)}
              className={cn(
                'flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-lg px-2 sm:px-3.5 py-1.5 text-[11px] sm:text-sm whitespace-nowrap transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-1',
                isActive && isOfficialTab &&
                  'bg-gold text-black font-bold border-2 border-black shadow-sm',
                isActive && !isOfficialTab &&
                  'bg-gray-900 text-white dark:bg-white dark:text-gray-950 font-bold border-2 border-black dark:border-white shadow-sm',
                !isActive &&
                  'border-2 border-transparent font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-white'
              )}
            >
              {tab.icon === 'official' && (
                <ShieldCheck
                  className={cn(
                    'h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0',
                    isActive
                      ? 'text-black stroke-[2.5]'
                      : 'text-amber-600 dark:text-gold'
                  )}
                  aria-hidden="true"
                />
              )}
              {tab.icon === 'community' && (
                <Users
                  className={cn(
                    'h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0',
                    isActive
                      ? 'text-white dark:text-gray-950'
                      : 'text-gray-500 dark:text-gray-400'
                  )}
                  aria-hidden="true"
                />
              )}
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-[10px] sm:text-[11px] font-mono font-bold leading-none tabular-nums',
                    isActive && isOfficialTab && 'bg-black/15 text-black',
                    isActive && !isOfficialTab &&
                      'bg-white/20 text-white dark:bg-black/15 dark:text-gray-950',
                    !isActive &&
                      'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
                  )}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {showHelperBanner && <OfficialFilterHelperBanner value={value} />}
    </div>
  );
}
