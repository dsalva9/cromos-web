import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { logger } from '@/lib/logger';
import { isTemplateCategory, type TemplateCategory } from '@/types/v1.6.0';

export interface TemplateCopy {
    copy_id: string;
    template_id: string;
    title: string;
    image_url?: string;
    is_active: boolean;
    copied_at: string;
    original_author_nickname: string;
    original_author_id: string;
    completed_slots: number;
    total_slots: number;
    completion_percentage: number;
    is_featured?: boolean;
    category?: TemplateCategory | null;
}

interface RawTemplateCopyRow {
    copy_id: string | number;
    template_id: string | number;
    title: string;
    image_url?: string | null;
    is_active: boolean;
    copied_at: string;
    original_author_nickname: string;
    original_author_id: string;
    completed_slots?: number | null;
    total_slots?: number | null;
}

export async function getMyTemplateCopies() {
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
                    try {
                        cookieStore.set({ name, value, ...options });
                    } catch {
                        // Ignored in SC
                    }
                },
                remove(name: string, options: CookieOptions) {
                    try {
                        cookieStore.set({ name, value: '', ...options });
                    } catch {
                        // Ignored in SC
                    }
                },
            },
        }
    );

    try {
        const { data: { session } } = await supabase.auth.getSession();

        if (!session) {
            // Return null to indicate need for redirect
            return null;
        }

        // Call RPC
        const { data, error } = await supabase.rpc('get_my_template_copies');

        if (error) {
            logger.error('Error fetching my template copies on server:', error);
            throw error;
        }

        // Process data to calculate percentage (same logic as client)
        const processedCopies: TemplateCopy[] = ((data || []) as RawTemplateCopyRow[]).map((copy) => {
            const completed = copy.completed_slots || 0;
            const total = copy.total_slots || 0;
            const completionPercentage =
                total > 0 ? Math.round((completed / total) * 100) : 0;

            return {
                copy_id: String(copy.copy_id),
                template_id: String(copy.template_id),
                title: copy.title,
                image_url: copy.image_url ?? undefined,
                is_active: copy.is_active,
                copied_at: copy.copied_at,
                original_author_nickname: copy.original_author_nickname,
                original_author_id: copy.original_author_id,
                completed_slots: completed,
                total_slots: total,
                completion_percentage: completionPercentage,
            };
        });

        // Lightly enrich copies with official flag & world category so /mis-plantillas
        // hides author names on official templates and displays "cartas" for Pokémon/TCG.
        const templateIds = Array.from(
            new Set(
                processedCopies
                    .map((copy) => Number(copy.template_id))
                    .filter((id) => Number.isFinite(id) && id > 0)
            )
        );

        if (templateIds.length > 0) {
            const { data: templateMetaRows } = await supabase
                .from('collection_templates')
                .select('id, is_featured, category')
                .in('id', templateIds);

            if (templateMetaRows && templateMetaRows.length > 0) {
                const metaById = new Map<
                    number,
                    { is_featured: boolean; category: TemplateCategory | null }
                >();
                for (const row of templateMetaRows) {
                    metaById.set(Number(row.id), {
                        is_featured: Boolean(row.is_featured),
                        category: isTemplateCategory(row.category) ? row.category : null,
                    });
                }

                for (const copy of processedCopies) {
                    const meta = metaById.get(Number(copy.template_id));
                    if (meta) {
                        copy.is_featured = meta.is_featured;
                        copy.category = meta.category;
                    }
                }
            }
        }

        return processedCopies;
    } catch (error) {
        logger.error('Exception fetching my template copies:', error);
        return [];
    }
}
