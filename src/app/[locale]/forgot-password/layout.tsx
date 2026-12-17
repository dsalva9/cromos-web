import type { Metadata } from 'next';
import { siteConfig } from '@/config/site';

const FORGOT_PASSWORD_METADATA: Record<
    string,
    { title: string; description: string }
> = {
    es: {
        title: 'Recuperar Contraseña',
        description:
            'Recupera tu contraseña de CambioCromos para volver a acceder a tu cuenta y seguir intercambiando cromos.',
    },
    en: {
        title: 'Recover Password',
        description:
            'Recover your CambioCromos password to regain access to your account and keep trading stickers.',
    },
    pt: {
        title: 'Recuperar Palavra-passe',
        description:
            'Recupere a sua palavra-passe da CambioCromos para voltar a aceder à sua conta e continuar a trocar cromos.',
    },
};

export async function generateMetadata({
    params,
}: {
    params: Promise<{ locale: string }>;
}): Promise<Metadata> {
    const { locale } = await params;
    const meta =
        FORGOT_PASSWORD_METADATA[locale] ?? FORGOT_PASSWORD_METADATA.es;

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

export default function ForgotPasswordLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return children;
}
