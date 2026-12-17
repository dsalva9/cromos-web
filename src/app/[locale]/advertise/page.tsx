import { Metadata } from 'next';
import { siteConfig } from '@/config/site';
import { buildLocalizedAlternates, getOgLocale } from '@/lib/seo/alternates';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AdvertiseClient } from './AdvertiseClient';

type Props = {
    params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { locale } = await params;
    const t = await getTranslations({ locale, namespace: 'advertise' });
    const url = `${siteConfig.url}/${locale}/advertise`;

    return {
        title: t('metaTitle'),
        description: t('metaDescription'),
        alternates: buildLocalizedAlternates(locale, '/advertise'),
        openGraph: {
            title: `${t('metaTitle')} | ${siteConfig.name}`,
            description: t('metaDescription'),
            url,
            siteName: siteConfig.name,
            locale: getOgLocale(locale),
            type: 'website',
        },
    };
}

export default async function AdvertisePage({ params }: Props) {
    const { locale } = await params;
    
    // Enable static rendering
    setRequestLocale(locale);

    return <AdvertiseClient />;
}
