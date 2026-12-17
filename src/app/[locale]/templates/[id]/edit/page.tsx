'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import { useRouter } from '@/hooks/use-router';
import Link from '@/components/ui/link';
import { useTemplateDetails } from '@/hooks/templates/useTemplateDetails';
import { buildSaveTemplatePagesPayload } from '@/hooks/templates/useCreateTemplate';
import { useUser } from '@/components/providers/SupabaseProvider';
import { useProfileCompletion } from '@/components/providers/ProfileCompletionProvider';
import {
  TemplateCreationWizard,
  type TemplateData,
} from '@/components/templates/TemplateCreationWizard';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { AlertTriangle, ArrowLeft, Loader2, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import AuthGuard from '@/components/AuthGuard';
import { createClient } from '@/lib/supabase/client';
import { logger } from '@/lib/logger';
import { useTranslations } from 'next-intl';
import type { Json } from '@/types/database';
import { isTemplateCategory } from '@/types/templates';

function parsePositiveId(value: string | number | undefined | null): number | undefined {
  if (typeof value === 'number' && Number.isInteger(value) && value > 0) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isInteger(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return undefined;
}

export default function TemplateEditPage() {
  const params = useParams();
  const router = useRouter();
  const t = useTranslations('templates.edit');
  const { user, loading: authLoading } = useUser();
  const {
    isAdmin,
    loading: profileLoading,
    initialFetchDone,
  } = useProfileCompletion();
  const templateId = params.id as string;
  const supabase = useMemo(() => createClient(), []);

  const { data, loading, error } = useTemplateDetails(templateId);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingFormData, setPendingFormData] = useState<TemplateData | null>(null);
  const [deleteImpact, setDeleteImpact] = useState<{ pages: number; slots: number }>({
    pages: 0,
    slots: 0,
  });
  const redirectedRef = useRef(false);

  const profileReady = !authLoading && (!user || (initialFetchDone && !profileLoading));
  const isAuthor = Boolean(data?.template && user && data.template.author_id === user.id);
  const canEdit = isAuthor || isAdmin;

  // Check if user is author or admin (wait for profile loading before redirecting!)
  useEffect(() => {
    if (!profileReady || loading || !data?.template || !user) return;
    if (!canEdit && !redirectedRef.current) {
      redirectedRef.current = true;
      toast.error(t('noPermission'));
      router.push(`/templates/${templateId}`);
    }
  }, [profileReady, loading, data, user, canEdit, templateId, router, t]);

  // Map template details into wizard initialData preserving all IDs, first-class fields, and extra data keys
  const { initialData, initialPageIds, initialSlotIds } = useMemo(() => {
    if (!data) {
      return {
        initialData: null as TemplateData | null,
        initialPageIds: new Set<number>(),
        initialSlotIds: new Set<number>(),
      };
    }

    const pageIds = new Set<number>();
    const slotIds = new Set<number>();
    const itemSchema = data.template.item_schema || [];

    const mapped: TemplateData = {
      title: data.template.title,
      description: data.template.description || '',
      image_url: data.template.image_url || '',
      is_public: data.template.is_public,
      category: isTemplateCategory(data.template.category)
        ? data.template.category
        : 'football',
      terms_accepted: data.template.is_public,
      item_schema: itemSchema,
      pages: data.pages.map(page => {
        const numericPageId = parsePositiveId(page.id);
        if (numericPageId !== undefined) {
          pageIds.add(numericPageId);
        }

        return {
          ...(numericPageId !== undefined ? { id: numericPageId } : {}),
          title: page.title,
          // Normalize legacy NULL DB pages to 'team'
          type: page.type === 'special' ? 'special' : 'team',
          slots: page.slots.map(slot => {
            const numericSlotId = parsePositiveId(slot.id);
            if (numericSlotId !== undefined) {
              slotIds.add(numericSlotId);
            }

            // Preserve ONLY real DB keys in slot.data (never inject Nombre/Número into slot.data)
            const slotData: Record<string, string | number | boolean> = {
              ...(slot.data || {}),
            };

            return {
              ...(numericSlotId !== undefined ? { id: numericSlotId } : {}),
              slot_number: slot.slot_number,
              slot_variant: slot.slot_variant ?? null,
              global_number: slot.global_number ?? null,
              label: slot.label ?? null,
              is_special: Boolean(slot.is_special),
              data: slotData,
            };
          }),
        };
      }),
    };

    return {
      initialData: mapped,
      initialPageIds: pageIds,
      initialSlotIds: slotIds,
    };
  }, [data]);

  const copiesCount = data?.template.copies_count ?? 0;

  const executeSave = async (formData: TemplateData) => {
    setIsSubmitting(true);

    try {
      const validPages = formData.pages.filter(
        page => page.title.trim() !== '' && page.slots.length > 0
      );

      const pagesPayload = buildSaveTemplatePagesPayload(validPages);

      const saveRpcArgs = {
        p_template_id: Number(templateId),
        p_title: formData.title.trim(),
        p_description: formData.description.trim(),
        p_image_url: formData.image_url.trim(),
        p_is_public: formData.is_public,
        p_item_schema: (formData.item_schema || []) as unknown as Json,
        p_pages: pagesPayload,
        p_category: formData.category,
      };
      const { error: saveError } = await supabase.rpc(
        'save_template_structure',
        saveRpcArgs
      );

      if (saveError) throw saveError;

      toast.success(t('updateSuccess'));
      router.push(`/templates/${templateId}`);
    } catch (err) {
      logger.error('Error updating template:', err);
      toast.error(err instanceof Error ? err.message : t('updateError'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleWizardSubmit = async (formData: TemplateData) => {
    if (copiesCount > 0) {
      const survivingPageIds = new Set<number>();
      const survivingSlotIds = new Set<number>();

      for (const page of formData.pages) {
        if (typeof page.id === 'number') {
          survivingPageIds.add(page.id);
        }
        for (const slot of page.slots) {
          if (typeof slot.id === 'number') {
            survivingSlotIds.add(slot.id);
          }
        }
      }

      let deletedPages = 0;
      initialPageIds.forEach(id => {
        if (!survivingPageIds.has(id)) deletedPages += 1;
      });

      let deletedSlots = 0;
      initialSlotIds.forEach(id => {
        if (!survivingSlotIds.has(id)) deletedSlots += 1;
      });

      if (deletedPages > 0 || deletedSlots > 0) {
        setPendingFormData(formData);
        setDeleteImpact({ pages: deletedPages, slots: deletedSlots });
        setConfirmOpen(true);
        return;
      }
    }

    await executeSave(formData);
  };

  const handleConfirmDestructiveSave = async () => {
    if (!pendingFormData) return;
    const toSave = pendingFormData;
    setConfirmOpen(false);
    setPendingFormData(null);
    await executeSave(toSave);
  };

  if (loading || !profileReady) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <Loader2 className="h-8 w-8 text-gold animate-spin" />
      </div>
    );
  }

  if (error || !data || !initialData) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center space-y-4">
          <p className="text-red-500 dark:text-red-400 text-xl">{t('loadError')}</p>
          <Link href="/templates">
            <Button className="bg-gold text-black hover:bg-gold-light font-semibold">
              {t('backToCollections')}
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  if (user && !canEdit) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <Loader2 className="h-8 w-8 text-gold animate-spin" />
      </div>
    );
  }

  return (
    <AuthGuard>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 transition-colors duration-300">
        <div className="container mx-auto px-4 py-8 max-w-4xl">
          {/* Header */}
          <Link
            href={`/templates/${templateId}`}
            className="inline-flex items-center text-gold hover:text-gold-light mb-6 transition-colors"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            {t('backToCollection')}
          </Link>

          <div className="mb-6">
            <h1 className="text-3xl font-black uppercase text-gray-900 dark:text-white mb-2">
              {t('title')}
            </h1>
            <p className="text-gray-600 dark:text-gray-400">{t('subtitle')}</p>
          </div>

          {/* Non-destructive Progress Preservation Banner */}
          {copiesCount > 0 && (
            <div
              role="status"
              className="mb-6 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 p-4 text-sm text-emerald-900 dark:text-emerald-200 flex items-start gap-3"
            >
              <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                {t('preserveProgressBanner', { copies: copiesCount })}
              </p>
            </div>
          )}

          {/* Wizard */}
          <TemplateCreationWizard
            onSubmit={handleWizardSubmit}
            isSubmitting={isSubmitting}
            initialData={initialData}
            title={t('title')}
            isEditMode={true}
            copiesCount={copiesCount}
          />
        </div>
      </div>

      {/* Destructive Deletion Confirmation Dialog */}
      <Dialog
        open={confirmOpen}
        onOpenChange={nextOpen => {
          setConfirmOpen(nextOpen);
          if (!nextOpen) {
            setPendingFormData(null);
          }
        }}
      >
        <DialogContent className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl text-gray-900 dark:text-white">
              <AlertTriangle className="h-6 w-6 text-red-500 shrink-0" />
              {t('destructiveConfirmTitle')}
            </DialogTitle>
            <DialogDescription className="text-gray-600 dark:text-gray-300 pt-2 leading-relaxed">
              {t('destructiveConfirmDesc', {
                pages: deleteImpact.pages,
                slots: deleteImpact.slots,
                copies: copiesCount,
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => {
                setConfirmOpen(false);
                setPendingFormData(null);
              }}
              className="border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
            >
              {t('destructiveConfirmCancel')}
            </Button>
            <Button
              type="button"
              disabled={isSubmitting}
              onClick={handleConfirmDestructiveSave}
              className="bg-red-600 hover:bg-red-700 text-white font-bold"
            >
              {t('destructiveConfirmProceed')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AuthGuard>
  );
}
