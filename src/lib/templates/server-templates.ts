import { cache } from 'react';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { logger } from '@/lib/logger';
import { isTransientNetworkError } from '@/lib/supabase/notifications';
import type {
    ItemFieldDefinition,
    TemplateCategory,
} from '@/types/v1.6.0';
import {
    DEFAULT_TEMPLATE_SORT,
    type TemplateLiquidityMetrics,
    type TemplateSortOption,
} from '@/types/templates';
export {
    TEMPLATE_CATEGORIES,
    isTemplateCategory,
    type TemplateCategory,
} from '@/types/v1.6.0';

export type TemplateOriginFilter = 'official' | 'community' | 'all';

export interface PublicTemplateCounts {
    official: number;
    community: number;
    total: number;
}

export interface Template extends TemplateLiquidityMetrics {
    id: number;
    author_id: string;
    author_nickname: string;
    title: string;
    description: string | null;
    image_url: string | null;
    rating_avg: number;
    rating_count: number;
    copies_count: number;
    pages_count: number;
    total_slots?: number;
    created_at: string;
    deleted_at?: string | null;
    is_featured?: boolean;
    country_code?: string;
    slug?: string;
    category?: TemplateCategory;
}

export interface GetTemplatesParams {
    search?: string;
    sortBy?: TemplateSortOption;
    limit?: number;
    offset?: number;
    countryCode?: string | null;
    isFeatured?: boolean | null;
    category?: TemplateCategory | null;
}

const EMPTY_COUNTS: PublicTemplateCounts = {
    official: 0,
    community: 0,
    total: 0,
};

async function createTemplatesServerClient() {
    const cookieStore = await cookies();

    return createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
            cookies: {
                get(name: string) {
                    return cookieStore.get(name)?.value;
                },
                set(name: string, value: string, options: CookieOptions) {
                    try {
                        cookieStore.set({ name, value, ...options });
                    } catch {
                        // The `set` method was called from a Server Component.
                        // This can be ignored if you have middleware refreshing
                        // user sessions.
                    }
                },
                remove(name: string, options: CookieOptions) {
                    try {
                        cookieStore.set({ name, value: '', ...options });
                    } catch {
                        // The `remove` method was called from a Server Component.
                        // This can be ignored if you have middleware refreshing
                        // user sessions.
                    }
                },
            },
        }
    );
}

export async function getPublicTemplates(params: GetTemplatesParams = {}) {
    const {
        search = '',
        sortBy = DEFAULT_TEMPLATE_SORT,
        limit = 12,
        offset = 0,
        countryCode,
        isFeatured = null,
        category = null,
    } = params;

    const supabase = await createTemplatesServerClient();

    try {
        // Resolve country for sort priority unless explicitly provided by caller
        let userCountryCode: string | null = countryCode ?? null;

        if (countryCode === undefined) {
            const { data: { session } } = await supabase.auth.getSession();

            if (session?.user) {
                const { data: profile } = await supabase
                    .from('profiles')
                    .select('country_code')
                    .eq('id', session.user.id)
                    .single();

                if (profile?.country_code) {
                    // Check feature flag before applying country sort
                    const { data: flagResult } = await supabase.rpc('check_feature_flag', {
                        p_flag_id: 'multi_country',
                    });
                    if (flagResult === true) {
                        userCountryCode = profile.country_code;
                    }
                }
            }
        }

        const { data, error } = await supabase.rpc(
            'list_public_templates',
            {
                p_limit: limit,
                p_offset: offset,
                p_search: search || null,
                p_sort_by: sortBy,
                p_country_code: userCountryCode,
                p_is_featured: isFeatured ?? null,
                ...(category ? { p_category: category } : {}),
            }
        );

        if (error) {
            if (isTransientNetworkError(error)) {
                logger.warnLocal('Transient network error fetching public templates on server:', error);
                return [];
            }
            logger.error('Error fetching public templates on server:', error);
            throw new Error(error.message);
        }

        return (data || []) as Template[];
    } catch (error) {
        if (isTransientNetworkError(error)) {
            logger.warnLocal('Transient network error fetching public templates on server:', error);
        } else {
            logger.error('Exception fetching public templates on server:', error);
        }
        return [];
    }
}

export async function getPublicTemplateCounts(
    search?: string,
    countryCode?: string | null,
    category?: TemplateCategory | null
): Promise<PublicTemplateCounts> {
    const supabase = await createTemplatesServerClient();

    try {
        const { data, error } = await supabase.rpc(
            'get_public_template_counts',
            {
                p_search: search || null,
                p_country_code: countryCode ?? null,
                ...(category ? { p_category: category } : {}),
            }
        );

        if (error) {
            if (isTransientNetworkError(error)) {
                logger.warnLocal('Transient network error fetching public template counts on server:', error);
            } else {
                logger.error('Error fetching public template counts on server:', error);
            }
            return { ...EMPTY_COUNTS };
        }

        const row = Array.isArray(data) ? data[0] : data;
        if (!row) {
            return { ...EMPTY_COUNTS };
        }

        return {
            official: Number(row.official_count ?? 0),
            community: Number(row.community_count ?? 0),
            total: Number(row.total_count ?? 0),
        };
    } catch (error) {
        if (isTransientNetworkError(error)) {
            logger.warnLocal('Transient network error fetching public template counts on server:', error);
        } else {
            logger.error('Exception fetching public template counts on server:', error);
        }
        return { ...EMPTY_COUNTS };
    }
}

// --- Types for template detail pages ---

export interface TemplateSlot {
    id: string;
    slot_number: number;
    slot_variant: string | null;
    global_number: number | null;
    label: string | null;
    is_special: boolean;
    data?: Record<string, string | number | boolean | null> | null;
}

export interface TemplatePage {
    id: string;
    page_number: number;
    title: string;
    type: 'team' | 'special';
    slots_count: number;
    slots: TemplateSlot[];
}

export interface TemplateDetailsData {
    id: string;
    author_id: string;
    author_nickname: string;
    title: string;
    description: string | null;
    image_url: string | null;
    is_public: boolean;
    is_featured?: boolean;
    featured_priority?: number | null;
    rating_avg: number;
    rating_count: number;
    copies_count: number;
    created_at: string;
    updated_at: string;
    deleted_at: string | null;
    slug?: string;
    category?: TemplateCategory;
    item_schema?: ItemFieldDefinition[] | null;
}

export interface TemplateDetailsResponse {
    template: TemplateDetailsData;
    pages: TemplatePage[];
}

/**
 * Fetches a public template's full details (metadata + pages + slots) by slug.
 * Returns null if not found, not public, or deleted.
 */
export const getPublicTemplateBySlug = cache(async (slug: string): Promise<{ data: TemplateDetailsResponse; templateId: number } | null> => {
    const cookieStore = await cookies();
    const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
            cookies: {
                get(name: string) { return cookieStore.get(name)?.value; },
                set(name: string, value: string, options: CookieOptions) {
                    try { cookieStore.set({ name, value, ...options }); } catch { /* SC context */ }
                },
                remove(name: string, options: CookieOptions) {
                    try { cookieStore.set({ name, value: '', ...options }); } catch { /* SC context */ }
                },
            },
        }
    );

    try {
        // Resolve slug to template ID
        const { data: slugResult, error: slugError } = await supabase.rpc('resolve_template_slug', { p_slug: slug });
        if (slugError || !slugResult || slugResult.length === 0) return null;

        const templateId = slugResult[0].template_id;

        // Fetch full template details
        const { data: result, error: detailError } = await supabase.rpc('get_template_details', { p_template_id: templateId });
        if (detailError || !result) return null;

        const response = result as unknown as TemplateDetailsResponse;

        // Critical guard: ensure template is public
        if (!response.template.is_public) return null;
        if (response.template.deleted_at) return null;

        // Ensure is_featured / featured_priority are populated even if RPC response omits them
        if (response.template.is_featured === undefined) {
            const { data: featuredMeta } = await supabase
                .from('collection_templates')
                .select('is_featured, featured_priority')
                .eq('id', templateId)
                .maybeSingle();

            if (featuredMeta) {
                response.template.is_featured = Boolean(featuredMeta.is_featured);
                response.template.featured_priority = featuredMeta.featured_priority ?? null;
            }
        }

        return { data: response, templateId };
    } catch (error) {
        logger.error('Error fetching public template by slug:', error);
        return null;
    }
});

/**
 * Lightweight lookup: resolves a numeric template ID to its slug.
 * Used for redirecting /albumes/47 → /albumes/panini-world-cup-2026.
 */
export const getSlugByNumericId = cache(async (id: number): Promise<string | null> => {
    const cookieStore = await cookies();
    const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
            cookies: {
                get(name: string) { return cookieStore.get(name)?.value; },
                set(name: string, value: string, options: CookieOptions) {
                    try { cookieStore.set({ name, value, ...options }); } catch { /* SC context */ }
                },
                remove(name: string, options: CookieOptions) {
                    try { cookieStore.set({ name, value: '', ...options }); } catch { /* SC context */ }
                },
            },
        }
    );

    try {
        const { data, error } = await supabase.rpc('resolve_template_id', { p_id: id });
        if (error || !data || data.length === 0) return null;
        return data[0].template_slug;
    } catch (error) {
        logger.error('Error resolving template ID to slug:', error);
        return null;
    }
});

/**
 * Resolves a slug to a numeric template ID.
 * Used by proxy middleware for auth redirects.
 */
export const getTemplateIdBySlug = cache(async (slug: string): Promise<number | null> => {
    const cookieStore = await cookies();
    const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
            cookies: {
                get(name: string) { return cookieStore.get(name)?.value; },
                set(name: string, value: string, options: CookieOptions) {
                    try { cookieStore.set({ name, value, ...options }); } catch { /* SC context */ }
                },
                remove(name: string, options: CookieOptions) {
                    try { cookieStore.set({ name, value: '', ...options }); } catch { /* SC context */ }
                },
            },
        }
    );

    try {
        const { data, error } = await supabase.rpc('resolve_template_slug', { p_slug: slug });
        if (error || !data || data.length === 0) return null;
        return data[0].template_id;
    } catch (error) {
        logger.error('Error resolving slug to template ID:', error);
        return null;
    }
});
