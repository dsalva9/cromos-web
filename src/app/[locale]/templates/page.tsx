import {
  getPublicTemplates,
  getPublicTemplateCounts,
} from '@/lib/templates/server-templates';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { TemplatesContent } from '@/components/templates/TemplatesContent';
import {
  DEFAULT_TEMPLATE_SORT,
  getDefaultOriginForWorld,
  isTemplateCategory,
  isTemplateSortOption,
  type TemplateCategory,
  type TemplateOriginFilter,
  type TemplateSortOption,
} from '@/types/templates';
import { Metadata } from 'next';

// Revalidate every 60 seconds - enables ISR caching for faster page loads
// See: /docs/isr-page-caching.md for details
export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Colecciones y Álbumes',
  description:
    'Explora colecciones de cromos y cartas por mundos: fútbol, Pokémon, Kiosco, TCG y más. Encuentra anuncios en Marketplace y repetidos listos para Match.',
};

type Props = {
  searchParams: Promise<{
    category?: string;
    tab?: string;
    search?: string;
    sort?: string;
  }>;
};

function parseOriginParam(
  tab: string | undefined,
  category: TemplateCategory | null
): TemplateOriginFilter {
  if (tab === 'official' || tab === 'community' || tab === 'all') {
    return tab;
  }
  return getDefaultOriginForWorld(category);
}

export default async function TemplatesPage({ searchParams }: Props) {
  const sp = await searchParams;
  const rawCategory = sp.category ?? null;
  const hasExplicitCategoryParam = rawCategory !== null;

  let initialCategory: TemplateCategory | null = isTemplateCategory(rawCategory)
    ? rawCategory
    : null;

  // Respect authenticated user's saved preferred_world on SSR when no ?category= param is present
  if (!hasExplicitCategoryParam) {
    try {
      const supabase = await createServerSupabaseClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (session?.user) {
        const { data: profileRow } = await supabase
          .from('profiles')
          .select('id, preferred_world' as 'id')
          .eq('id', session.user.id)
          .maybeSingle();

        const preferred = (
          profileRow as unknown as { preferred_world?: string | null } | null
        )?.preferred_world;

        if (isTemplateCategory(preferred)) {
          initialCategory = preferred;
        }
      }
    } catch {
      // Graceful fallback if preferred_world column is not yet deployed
    }
  }

  const initialOrigin = parseOriginParam(sp.tab, initialCategory);
  const initialSortBy: TemplateSortOption = isTemplateSortOption(sp.sort)
    ? sp.sort
    : DEFAULT_TEMPLATE_SORT;
  const initialSearch = sp.search?.trim() || '';

  const isFeaturedFilter =
    initialOrigin === 'official'
      ? true
      : initialOrigin === 'community'
        ? false
        : null;

  // Fetch initial templates and tab counts in parallel on the server
  // matching the active world & origin filter with zero flash
  const [initialTemplates, initialCounts] = await Promise.all([
    getPublicTemplates({
      limit: 12,
      sortBy: initialSortBy,
      search: initialSearch,
      isFeatured: isFeaturedFilter,
      category: initialCategory,
    }),
    getPublicTemplateCounts(
      initialSearch || undefined,
      undefined,
      initialCategory
    ),
  ]);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <div className="container mx-auto px-4 py-6 sm:py-8">
        <TemplatesContent
          initialTemplates={initialTemplates}
          initialCounts={initialCounts}
          initialCategory={initialCategory}
          initialOrigin={initialOrigin}
          initialSearch={initialSearch}
          initialSortBy={initialSortBy}
          hasExplicitCategoryParam={hasExplicitCategoryParam}
        />
      </div>
    </div>
  );
}
