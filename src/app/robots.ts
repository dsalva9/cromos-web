import { MetadataRoute } from 'next';
import { siteConfig } from '@/config/site';

export default function robots(): MetadataRoute.Robots {
    return {
        rules: {
            userAgent: '*',
            allow: '/',
            disallow: [
                '/api/',
                '/admin/',
                '/*/admin/',
                '/debug/',
                '/test-error/',
                '/test-rls/',
                '/ui-demo/',
                '/search/',
                '/_next/static/',
                '/auth/callback',
            ],
        },
        sitemap: `${siteConfig.url}/sitemap.xml`,
    };
}
