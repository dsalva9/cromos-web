import type { Metadata } from 'next';
import { siteConfig } from '@/config/site';

const SIGNUP_METADATA: Record<string, { title: string; description: string }> = {
    es: {
        title: 'Crear Cuenta',
        description:
            'Crea tu cuenta en CambioCromos y empieza a coleccionar e intercambiar cromos y cartas coleccionables con la comunidad.',
    },
    en: {
        title: 'Create Account',
        description:
            'Create your CambioCromos account and start collecting and trading stickers and trading cards with the community.',
    },
    pt: {
        title: 'Criar Conta',
        description:
            'Crie a sua conta na CambioCromos e comece a colecionar e trocar figurinhas e cartas colecionáveis com a comunidade.',
    },
};

export async function generateMetadata({
    params,
}: {
    params: Promise<{ locale: string }>;
}): Promise<Metadata> {
    const { locale } = await params;
    const meta = SIGNUP_METADATA[locale] ?? SIGNUP_METADATA.es;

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

export default function SignupLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return children;
}
