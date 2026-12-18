'use client';

import { useId } from 'react';
import Link from '@/components/ui/link';
import { Button } from '@/components/ui/button';
import {
  ClipboardList,
  CheckSquare,
  Users,
  ArrowLeftRight,
  UserPlus,
  type LucideIcon,
} from 'lucide-react';
import type {
  OfficialCollectionSeo,
  OfficialSeoStep,
} from '@/lib/seo/official-collection-seo';

export interface OfficialAlbumGuideProps {
  seo: OfficialCollectionSeo;
  templateId: number;
}

const STEP_ICON_MAP: Record<OfficialSeoStep['icon'], LucideIcon> = {
  checklist: ClipboardList,
  mark: CheckSquare,
  collectors: Users,
  trade: ArrowLeftRight,
};

export function OfficialAlbumGuide({
  seo,
  templateId,
}: OfficialAlbumGuideProps) {
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className="max-w-6xl mx-auto mb-10 rounded-2xl border border-gold/40 dark:border-gold/30 bg-white dark:bg-gray-900/90 shadow-md p-5 sm:p-7"
    >
      <div className="mb-5 sm:mb-6">
        <h2
          id={headingId}
          className="text-xl sm:text-2xl font-black uppercase tracking-tight text-gray-900 dark:text-white border-b-4 border-gold pb-1.5 w-fit"
        >
          {seo.stepsHeading}
        </h2>
      </div>

      <ol className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {seo.steps.map(step => {
          const StepIcon = STEP_ICON_MAP[step.icon];

          return (
            <li
              key={step.number}
              className="rounded-xl border border-gray-200/90 dark:border-gray-700/80 bg-gray-50/80 dark:bg-gray-800/70 p-4 sm:p-5 flex items-start gap-4 transition-colors hover:border-gold/60"
            >
              <div
                className="h-11 w-11 shrink-0 rounded-xl bg-gold/15 dark:bg-gold/15 border border-gold/40 flex items-center justify-center text-amber-700 dark:text-gold"
                aria-hidden="true"
              >
                <StepIcon className="h-5 w-5" aria-hidden="true" />
              </div>

              <div className="min-w-0">
                <h3 className="text-base font-bold text-gray-900 dark:text-white leading-snug flex items-start gap-2">
                  <span className="inline-flex items-center justify-center rounded-md bg-gold/25 dark:bg-gold/20 px-1.5 py-0.5 mt-0.5 text-xs font-black font-mono tabular-nums text-amber-900 dark:text-gold shrink-0">
                    {step.number}
                  </span>
                  <span>{step.title}</span>
                </h3>
                <p className="mt-1.5 text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                  {step.description}
                </p>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="mt-6 rounded-xl border border-amber-300/80 bg-amber-50/90 dark:border-gold/35 dark:bg-gold/10 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <p className="text-sm sm:text-base font-semibold text-gray-900 dark:text-white leading-snug">
          {seo.ctaText}
        </p>
        <Button
          asChild
          size="lg"
          className="bg-[#FFC000] hover:bg-amber-400 text-black font-black uppercase tracking-wide border-2 border-black shadow-md shrink-0 whitespace-normal sm:whitespace-nowrap text-center w-full sm:w-auto min-h-11 h-auto py-2.5 has-[>svg]:px-5"
        >
          <Link href={`/signup?redirect=/templates/${templateId}`}>
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            {seo.ctaButton}
          </Link>
        </Button>
      </div>
    </section>
  );
}
