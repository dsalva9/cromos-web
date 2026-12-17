import { Metadata } from 'next';
import { siteConfig } from '@/config/site';
import { buildLocalizedAlternates, getOgLocale } from '@/lib/seo/alternates';
import { getTranslations, setRequestLocale } from 'next-intl/server';

type Props = {
    params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { locale } = await params;
    const t = await getTranslations({ locale, namespace: 'legal.cookies' });
    const url = `${siteConfig.url}/${locale}/legal/cookies`;

    return {
        title: t('title'),
        description: t('intro').substring(0, 150) + '...',
        alternates: buildLocalizedAlternates(locale, '/legal/cookies'),
        openGraph: {
            title: `${t('title')} | ${siteConfig.name}`,
            description: t('intro').substring(0, 150) + '...',
            url,
            siteName: siteConfig.name,
            locale: getOgLocale(locale),
            type: 'website',
        },
    };
}

export default async function CookiesPage({ params }: Props) {
    const { locale } = await params;
    setRequestLocale(locale);
    const t = await getTranslations({ locale, namespace: 'legal.cookies' });
    
    return (
        <div className="prose dark:prose-invert max-w-none">
            <h1 className="text-3xl font-black uppercase mb-6 text-gold">{t('title')}</h1>

            <p>{t('intro')}</p>

            <h2>{t('section1Title')}</h2>
            <p>{t('section1Desc')}</p>

            <h2>{t('section2Title')}</h2>

            <h3>{t('section2Sub1')}</h3>
            <p>{t('section2Sub1Intro')}</p>
            <ul>
                <li>{t('section2Sub1Li1')}</li>
                <li>{t('section2Sub1Li2')}</li>
                <li>{t('section2Sub1Li3')}</li>
            </ul>

            <h3>{t('section2Sub2')}</h3>
            <p>{t('section2Sub2Intro')}</p>
            <ul>
                <li>{t('section2Sub2Li1')}</li>
                <li>{t('section2Sub2Li2')}</li>
            </ul>

            <h2>{t('section3Title')}</h2>
            <p>{t('section3Desc')}</p>
        </div>
    );
}
