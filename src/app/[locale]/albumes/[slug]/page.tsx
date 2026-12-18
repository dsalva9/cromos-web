import { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { notFound, redirect, permanentRedirect } from 'next/navigation';
import { siteConfig } from '@/config/site';
import {
  getPublicTemplateBySlug,
  getSlugByNumericId,
} from '@/lib/templates/server-templates';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import { buildLocalizedAlternates, getOgLocale } from '@/lib/seo/alternates';
import { buildOfficialCollectionSeo } from '@/lib/seo/official-collection-seo';
import { PublicAlbumDetailContent } from '@/components/albums/PublicAlbumDetailContent';

export const revalidate = 60;

type Props = { params: Promise<{ locale: string; slug: string }> };

const isHttpUrl = (url?: string | null): url is string =>
  !!url && (url.startsWith('http://') || url.startsWith('https://'));

async function resolveTemplate(slug: string, locale: string) {
  // If slug is purely numeric, redirect to the actual slug URL
  if (/^\d+$/.test(slug)) {
    const actualSlug = await getSlugByNumericId(parseInt(slug));
    if (actualSlug) {
      permanentRedirect(`/${locale}/albumes/${actualSlug}`);
    }
    return null;
  }
  return getPublicTemplateBySlug(slug);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale, namespace: 'albumes' });
  const albumUrl = `${siteConfig.url}/${locale}/albumes/${slug}`;

  // For numeric slugs, don't generate rich metadata (they'll redirect)
  if (/^\d+$/.test(slug)) {
    return { robots: { index: false, follow: true } };
  }

  const result = await getPublicTemplateBySlug(slug);

  if (!result) {
    return {
      title: t('detail.meta.notFoundTitle'),
      description: t('detail.meta.notFoundDesc'),
      robots: { index: false, follow: true },
    };
  }

  const { template } = result.data;
  const totalSlots = result.data.pages.reduce(
    (sum, p) => sum + p.slots_count,
    0
  );
  const totalPages = result.data.pages.length;

  const officialSeo =
    template.is_featured === true
      ? buildOfficialCollectionSeo(
          {
            slug: template.slug || slug,
            title: template.title,
            description: template.description,
            category: template.category,
            is_featured: template.is_featured,
          },
          await getTranslations({
            locale,
            namespace: 'albumes.detail.officialSeo',
          })
        )
      : null;

  const fallbackTitle = `${template.title} — ${t('detail.meta.titleSuffix')}`;
  const authorLabel = template.is_featured
    ? siteConfig.name
    : template.author_nickname;
  const fallbackDescription = t('detail.meta.descriptionTemplate', {
    title: template.title,
    author: authorLabel,
    pages: totalPages.toString(),
    slots: totalSlots.toString(),
  });

  const resolvedTitle = officialSeo
    ? { absolute: officialSeo.metaTitle }
    : fallbackTitle;
  const resolvedDescription = officialSeo
    ? officialSeo.metaDescription
    : fallbackDescription;

  const ogImage = isHttpUrl(template.image_url)
    ? template.image_url
    : `${siteConfig.url}/assets/LogoBlanco.png`;

  // Only index official curated collections (`is_featured === true`) with
  // sufficient content (>= 10 items) to prevent community duplicates from
  // cannibalizing official SEO landing pages and to avoid thin-content
  // indexing penalties. Community templates remain accessible to users but
  // emit noindex, follow with no competing canonical/hreflang tags.
  const isIndexable = template.is_featured === true && totalSlots >= 10;

  return {
    title: resolvedTitle,
    description: resolvedDescription,
    robots: { index: isIndexable, follow: true },
    ...(isIndexable
      ? { alternates: buildLocalizedAlternates(locale, `/albumes/${slug}`) }
      : {}),
    openGraph: {
      title: resolvedTitle,
      description: resolvedDescription,
      url: albumUrl,
      siteName: siteConfig.name,
      locale: getOgLocale(locale),
      type: 'website',
      images: [{ url: ogImage }],
    },
    twitter: {
      card: 'summary_large_image',
      title: resolvedTitle,
      description: resolvedDescription,
      images: [ogImage],
    },
  };
}

export default async function AlbumDetailPage({ params }: Props) {
  const { locale, slug } = await params;
  const result = await resolveTemplate(slug, locale);

  if (!result) {
    notFound();
  }

  // Redirect authenticated users to /templates/[id] for the full app experience
  const supabase = await createServerSupabaseClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (session?.user) {
    redirect(`/${locale}/templates/${result.templateId}`);
  }

  const { data, templateId } = result;
  const { template } = data;

  const officialSeo =
    template.is_featured === true
      ? buildOfficialCollectionSeo(
          {
            slug: template.slug || slug,
            title: template.title,
            description: template.description,
            category: template.category,
            is_featured: template.is_featured,
          },
          await getTranslations({
            locale,
            namespace: 'albumes.detail.officialSeo',
          })
        )
      : null;

  const hasValidImageUrl = isHttpUrl(template.image_url);

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'CreativeWork',
    name: officialSeo ? officialSeo.metaTitle : template.title,
    ...(officialSeo
      ? { description: officialSeo.metaDescription }
      : template.description
        ? { description: template.description }
        : {}),
    image: hasValidImageUrl
      ? template.image_url
      : `${siteConfig.url}/assets/LogoBlanco.png`,
    url: `${siteConfig.url}/${locale}/albumes/${slug}`,
    inLanguage: locale,
    dateCreated: template.created_at,
    ...(template.is_featured
      ? {
          author: {
            '@type': 'Organization',
            name: siteConfig.name,
          },
        }
      : template.author_nickname
        ? {
            author: {
              '@type': 'Person',
              name: template.author_nickname,
            },
          }
        : {}),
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
      <PublicAlbumDetailContent
        data={data}
        templateId={templateId}
        officialSeo={officialSeo}
      />
    </>
  );
}
