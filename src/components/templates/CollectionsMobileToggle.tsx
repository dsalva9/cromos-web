'use client';

import { Compass, Library } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { useRouter } from '@/hooks/use-router';
import { useUser } from '@/components/providers/SupabaseProvider';
import { cn } from '@/lib/utils';

export interface CollectionsMobileToggleProps {
  active: 'explore' | 'my-albums';
  className?: string;
}

/**
 * Option B Mobile Segmented Toggle
 *
 * Rendered exclusively on mobile (`md:hidden`) at the top of `/templates` and
 * `/mis-plantillas` so both destinations live seamlessly under the single
 * "Colecciones" tab in MobileBottomNav while desktop keeps both in SiteHeader.
 */
export function CollectionsMobileToggle({
  active,
  className,
}: CollectionsMobileToggleProps) {
  const { user, wasAuthed } = useUser();
  const router = useRouter();
  const t = useTranslations('templates.mobileToggle');

  if (!user && !wasAuthed) {
    return null;
  }

  const handleChange = (nextValue: string) => {
    if (nextValue === active) return;
    if (nextValue === 'explore') {
      router.push('/templates');
    } else if (nextValue === 'my-albums') {
      router.push('/mis-plantillas');
    }
  };

  return (
    <div className={cn('md:hidden mb-4', className)}>
      <SegmentedTabs
        aria-label={t('ariaLabel')}
        value={active}
        onValueChange={handleChange}
        className="border-2 border-gray-900/15 dark:border-gray-700 rounded-xl bg-gray-100/90 dark:bg-gray-800/90 p-1 shadow-xs"
        tabs={[
          {
            value: 'explore',
            label: t('explore'),
            icon: <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />,
          },
          {
            value: 'my-albums',
            label: t('myAlbums'),
            icon: <Library className="h-4 w-4 shrink-0" aria-hidden="true" />,
          },
        ]}
      />
    </div>
  );
}
