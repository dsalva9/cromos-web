import { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { siteConfig } from '@/config/site';
import { buildLocalizedAlternates, getOgLocale } from '@/lib/seo/alternates';
import {
  getPublicTemplates,
  getPublicTemplateCounts,
} from '@/lib/templates/server-templates';
import { PublicAlbumsContent } from '@/components/albums/PublicAlbumsContent';

export const revalidate = 60;

type Props = { params: Promise<{ locale: string }> };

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

export default async function AlbumesPage({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'albumes' });
  const [initialTemplates, initialCounts] = await Promise.all([
    getPublicTemplates({ limit: 18, sortBy: 'recent', isFeatured: true }),
    getPublicTemplateCounts(),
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
      />
    </>
  );
}
