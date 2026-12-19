import { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { siteConfig } from '@/config/site';
import { buildLocalizedAlternates, getOgLocale } from '@/lib/seo/alternates';
import {
  getPublicTemplates,
  getPublicTemplateCounts,
} from '@/lib/templates/server-templates';
import { PublicAlbumsContent } from '@/components/albums/PublicAlbumsContent';
import {
  DEFAULT_TEMPLATE_SORT,
  getDefaultOriginForWorld,
  isTemplateCategory,
  isTemplateSortOption,
  type TemplateCategory,
  type TemplateOriginFilter,
  type TemplateSortOption,
} from '@/types/templates';

export const revalidate = 60;

type Props = {
  params: Promise<{ locale: string }>;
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

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'albumes' });
  const url = `${siteConfig.url}/${locale}/albumes`;

  return {
    title: t('meta.title'),
    description: t('meta.description'),
    alternates: buildLocalizedAlternates(locale, '/albumes'),
    openGraph: {
      title: t('meta.title'),
      description: t('meta.description'),
      url,
      siteName: siteConfig.name,
      locale: getOgLocale(locale),
      type: 'website',
    },
  };
}

export default async function AlbumesPage({ params, searchParams }: Props) {
  const [{ locale }, sp] = await Promise.all([params, searchParams]);
  const t = await getTranslations({ locale, namespace: 'albumes' });

  const rawCategory = sp.category ?? null;
  const hasExplicitCategoryParam = rawCategory !== null;
  const initialCategory: TemplateCategory | null = isTemplateCategory(
    rawCategory
  )
    ? rawCategory
    : null;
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

  const [initialTemplates, initialCounts] = await Promise.all([
    getPublicTemplates({
      limit: 18,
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

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: t('meta.jsonLdName'),
    description: t('meta.description'),
    url: `${siteConfig.url}/${locale}/albumes`,
    isPartOf: {
      '@type': 'WebSite',
      name: siteConfig.name,
      url: siteConfig.url,
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <PublicAlbumsContent
        initialTemplates={initialTemplates}
        initialCounts={initialCounts}
        initialCategory={initialCategory}
        initialOrigin={initialOrigin}
        initialSearch={initialSearch}
        initialSortBy={initialSortBy}
        hasExplicitCategoryParam={hasExplicitCategoryParam}
      />
    </>
  );
}
