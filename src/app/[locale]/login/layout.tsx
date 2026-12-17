import type { Metadata } from 'next';
import { siteConfig } from '@/config/site';

const LOGIN_METADATA: Record<string, { title: string; description: string }> = {
    es: {
        title: 'Iniciar Sesión',
        description:
            'Inicia sesión en CambioCromos para gestionar tu colección de cromos, intercambiar con otros coleccionistas y acceder al marketplace.',
    },
    en: {
        title: 'Log In',
        description:
            'Log in to CambioCromos to manage your sticker collection, trade with other collectors, and access the marketplace.',
    },
    pt: {
        title: 'Iniciar Sessão',
        description:
            'Inicie sessão na CambioCromos para gerir a sua coleção de cromos, trocar com outros colecionadores e aceder ao marketplace.',
    },
};

export async function generateMetadata({
    params,
}: {
    params: Promise<{ locale: string }>;
}): Promise<Metadata> {
    const { locale } = await params;
    const meta = LOGIN_METADATA[locale] ?? LOGIN_METADATA.es;

    return {
        title: meta.title,
        description: meta.description,
        robots: {
            index: false,
            follow: false,
        },
        openGraph: {
            title: meta.title,
            description: meta.description,
            siteName: siteConfig.name,
            type: 'website',
        },
    };
}

export default function LoginLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return children;
}
