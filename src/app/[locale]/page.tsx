import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { createServerSupabaseClient } from '@/lib/supabase/server';
import LandingPage from '@/components/home/LandingPage';
import NativeRedirectHandler from '@/components/native/NativeRedirectHandler';
import { siteConfig } from '@/config/site';
import { buildLocalizedAlternates, getOgLocale } from '@/lib/seo/alternates';

type Props = {
  params: Promise<{ locale: string }>;
};

const organizationJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: siteConfig.name,
  url: siteConfig.url,
  logo: `${siteConfig.url}/assets/LogoBlanco.png`,
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'home' });
  const title = t('meta.title');
  const description = t('meta.description');

  return {
    title: {
      absolute: title,
    },
    description,
    alternates: buildLocalizedAlternates(locale, ''),
    openGraph: {
      title,
      description,
      url: `${siteConfig.url}/${locale}`,
      locale: getOgLocale(locale),
      siteName: siteConfig.name,
      type: 'website',
      images: ['/og-image.png'],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: ['/og-image.png'],
    },
  };
}

export default async function Home({ params }: Props) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'home' });

  const websiteJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: siteConfig.name,
    url: `${siteConfig.url}/${locale}`,
    description: t('meta.description'),
    inLanguage: locale,
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${siteConfig.url}/${locale}/explorar?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };

  const supabase = await createServerSupabaseClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  const isAuthenticated = !!session?.user;

  // Authenticated web users are redirected by middleware to /marketplace.
  // NativeRedirectHandler covers Capacitor/PWA edge cases.
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
      />
      <NativeRedirectHandler isAuthenticated={isAuthenticated}>
        <LandingPage />
      </NativeRedirectHandler>
    </>
  );
}
