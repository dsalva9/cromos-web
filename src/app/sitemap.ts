import { MetadataRoute } from 'next';
import { siteConfig } from '@/config/site';
import { routing } from '@/i18n/routing';
import { buildLocalizedAlternates } from '@/lib/seo/alternates';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { getAllArticles } from '@/lib/blog';

// Regenerate sitemap at most once per hour
export const revalidate = 3600;

const locales = routing.locales;
const defaultLocale = routing.defaultLocale;

/**
 * Build alternates map for a given path across all locales.
 * Delegates to buildLocalizedAlternates so sitemap.xml and HTML <head>
 * stay 100% aligned (es, en, pt + x-default -> defaultLocale).
 */
function buildAlternates(path: string) {
    const { languages } = buildLocalizedAlternates(defaultLocale, path);
    return { languages };
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const staticRoutes = [
        { path: '', changeFrequency: 'daily' as const, priority: 1 },
        { path: '/explorar', changeFrequency: 'daily' as const, priority: 0.8 },
        { path: '/albumes', changeFrequency: 'daily' as const, priority: 0.8 },
        { path: '/legal/about', changeFrequency: 'monthly' as const, priority: 0.5 },
        { path: '/legal/faq', changeFrequency: 'monthly' as const, priority: 0.5 },
        { path: '/legal/contact', changeFrequency: 'monthly' as const, priority: 0.4 },
        { path: '/legal/cookies', changeFrequency: 'monthly' as const, priority: 0.3 },
        { path: '/legal/privacy', changeFrequency: 'monthly' as const, priority: 0.3 },
        { path: '/legal/terms', changeFrequency: 'monthly' as const, priority: 0.3 },
        { path: '/advertise', changeFrequency: 'monthly' as const, priority: 0.3 },
    ];

    // Generate one entry per locale per static route
    const staticEntries: MetadataRoute.Sitemap = staticRoutes.flatMap((route) =>
        locales.map((loc) => ({
            url: `${siteConfig.url}/${loc}${route.path}`,
            lastModified: new Date(),
            changeFrequency: route.changeFrequency,
            priority: route.priority,
            alternates: buildAlternates(route.path),
        }))
    );

    // Fetch public albums for /albumes/[slug] pages
    let albumEntries: MetadataRoute.Sitemap = [];
    try {
        const cookieStore = await cookies();
        const supabase = createServerClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
            {
                cookies: {
                    get(name: string) {
                        return cookieStore.get(name)?.value;
                    },
                    set(name: string, value: string, options: CookieOptions) {
                        try { cookieStore.set({ name, value, ...options }); } catch { /* Ignored in SC */ }
                    },
                    remove(name: string, options: CookieOptions) {
                        try { cookieStore.set({ name, value: '', ...options }); } catch { /* Ignored in SC */ }
                    },
                },
            }
        );

        // Query public templates via RPC to get accurate total_slots count,
        // and only include albums with at least 10 stickers in sitemap.xml.
        // This avoids submitting thin/duplicate user test templates to search engines.
        const { data: templates } = await supabase.rpc('list_public_templates', {
            p_limit: 200,
            p_offset: 0,
            p_sort_by: 'popular',
        });

        if (templates) {
            const indexableTemplates = (templates as Array<{ slug?: string; total_slots?: number; created_at: string }>).filter(
                (t) => t.slug && (t.total_slots ?? 0) >= 10
            );

            albumEntries = indexableTemplates.flatMap((template) =>
                locales.map((loc) => ({
                    url: `${siteConfig.url}/${loc}/albumes/${template.slug}`,
                    lastModified: new Date(template.created_at),
                    changeFrequency: 'weekly' as const,
                    priority: 0.7,
                    alternates: buildAlternates(`/albumes/${template.slug}`),
                }))
            );
        }
    } catch {
        // If DB query fails, continue with other entries
    }

    // Blog entries
    const blogIndexEntries: MetadataRoute.Sitemap = locales.map((loc) => ({
        url: `${siteConfig.url}/${loc}/blog`,
        lastModified: new Date(),
        changeFrequency: 'weekly' as const,
        priority: 0.7,
        alternates: buildAlternates('/blog'),
    }));

    const articles = getAllArticles();
    const blogArticleEntries: MetadataRoute.Sitemap = articles.flatMap((article) =>
        locales.map((loc) => ({
            url: `${siteConfig.url}/${loc}/blog/${article.slug}`,
            lastModified: new Date(article.publishedAt),
            changeFrequency: 'monthly' as const,
            priority: 0.6,
            alternates: buildAlternates(`/blog/${article.slug}`),
        }))
    );

    return [...staticEntries, ...blogIndexEntries, ...blogArticleEntries, ...albumEntries];
}
