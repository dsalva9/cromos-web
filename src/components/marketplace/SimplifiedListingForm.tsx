'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { ModernCard, ModernCardContent } from '@/components/ui/modern-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  ImageUpload,
  uploadPendingListingPhotos,
  revokeListingPhotoPreviews,
  MAX_LISTING_PHOTOS,
  type ListingPhotoItem,
} from '@/components/marketplace/ImageUpload';
import {
  EU_CONDITION_OPTIONS,
  CARD_LANGUAGE_OPTIONS,
  CARD_FINISH_OPTIONS,
  SLAB_COMPANY_OPTIONS,
  type ListingCondition,
  type ListingCardAttributes,
} from '@/components/marketplace/ListingForm';
import type { DetectedSlabQr } from '@/lib/images/processImageBeforeUpload';
import { CreateListingForm, isTemplateCategory } from '@/types/v1.6.0';
import { isCardWorld } from '@/types/templates';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { containsForbiddenAppText } from '@/lib/validations/chat';
import {
  PackagePlus,
  FileText,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  X,
  LinkIcon,
  ShieldCheck,
  Sparkles,
  Loader2,
} from 'lucide-react';
import {
  SuggestedCollectionPicker,
  type SelectedCollectionOption,
  type UserAlbumCopyOption,
} from '@/components/marketplace/SuggestedCollectionPicker';
import { useSupabaseClient, useUser } from '@/components/providers/SupabaseProvider';
import { useTranslations } from 'next-intl';
import { SponsoredBanner } from '@/components/marketplace/SponsoredBanner';
import type { AffiliateLink } from '@/types/affiliates';
import { fetchMarketplaceAffiliates } from '@/lib/marketplace/affiliates';
import { logger } from '@/lib/logger';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

// Simplified listing form shape with is_group support
interface SimplifiedListingFormData {
  title: string;
  description?: string;
  image_url: string;
  collection_name?: string;
  is_group: boolean;
  listing_type: 'intercambio' | 'venta' | 'ambos';
  price?: number;
  terms_accepted: boolean;
}

const getSimplifiedListingSchema = (t: (key: string) => string) =>
  z
    .object({
      title: z
        .string()
        .min(3, t('titleMin'))
        .max(100, t('titleMax'))
        .refine((val) => !containsForbiddenAppText(val), {
          message: t('forbiddenAppText'),
        }),
      description: z
        .string()
        .max(1000, t('descriptionMax'))
        .optional()
        .or(z.literal(''))
        .refine((val) => !val || !containsForbiddenAppText(val), {
          message: t('forbiddenAppText'),
        }),
      image_url: z.string().min(1, t('imageRequired')),
      collection_name: z.string().optional().or(z.literal('')),
      is_group: z.boolean(),
      listing_type: z.enum(['intercambio', 'venta', 'ambos']),
      price: z
        .number()
        .positive(t('pricePositive'))
        .max(99999, t('priceMax'))
        .optional(),
      terms_accepted: z.boolean().refine((val) => val === true, {
        message: t('termsRequired'),
      }),
    })
    .superRefine((data, ctx) => {
      if (
        (data.listing_type === 'venta' || data.listing_type === 'ambos') &&
        (!data.price || data.price <= 0)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: t('priceRequired'),
          path: ['price'],
        });
      }
    });

export interface QRGenerationData {
  userId: string;
  copyId: number;
  copyTitle: string;
  nickname: string;
}

interface SimplifiedListingFormProps {
  initialData?: Partial<CreateListingForm>;
  onSubmit: (data: CreateListingForm) => Promise<void>;
  loading?: boolean;
  disablePackOption?: boolean;
  currencySymbol?: string;
  /** When provided, shows a "Generate QR" button in the image upload area */
  qrData?: QRGenerationData;
  /** Increment to programmatically switch the form to Group/Pack mode in-place */
  forceGroupTrigger?: number;
  /** Notifies parent when the linked album copy changes */
  onLinkedCopyChange?: (copyId: number | null) => void;
}

export function SimplifiedListingForm({
  initialData,
  onSubmit,
  loading,
  disablePackOption = false,
  currencySymbol = '€',
  qrData,
  forceGroupTrigger = 0,
  onLinkedCopyChange,
}: SimplifiedListingFormProps) {
  const supabase = useSupabaseClient();
  const { user } = useUser();
  const [bannerAffiliate, setBannerAffiliate] = useState<AffiliateLink | null>(null);

  const [termsDialogOpen, setTermsDialogOpen] = useState(false);
  const [templates, setTemplates] = useState<UserAlbumCopyOption[]>([]);

  // Multi-photo deferred upload state
  const [photos, setPhotos] = useState<ListingPhotoItem[]>(() => {
    if (initialData?.image_url) {
      return [
        {
          id: 'initial-cover',
          role: 'front',
          previewUrl: initialData.image_url,
          uploadedUrl: initialData.image_url,
          uploadedThumbUrl: initialData.thumbnail_url ?? null,
        },
      ];
    }
    return [];
  });
  const photosRef = useRef<ListingPhotoItem[]>(photos);
  photosRef.current = photos;
  const [uploadingPhotos, setUploadingPhotos] = useState(false);

  // Revoke local object URLs on unmount to avoid memory leaks
  useEffect(() => {
    return () => {
      revokeListingPhotoPreviews(photosRef.current);
    };
  }, []);

  // Optional EU condition & card_attributes state
  const [condition, setCondition] = useState<ListingCondition | null>(
    (initialData?.condition as ListingCondition | null) ?? null
  );
  const [cardAttributes, setCardAttributes] = useState<ListingCardAttributes>(() => ({
    language: initialData?.card_attributes?.language || '',
    finish: initialData?.card_attributes?.finish || '',
    slab_company: initialData?.card_attributes?.slab_company || '',
    slab_grade: initialData?.card_attributes?.slab_grade || '',
  }));
  const [detailsExpanded, setDetailsExpanded] = useState<boolean>(
    () =>
      isCardWorld(initialData?.category ?? null) ||
      Boolean(initialData?.condition) ||
      Boolean(initialData?.card_attributes?.slab_company)
  );
  const [attributesOpen, setAttributesOpen] = useState<boolean>(
    () =>
      Boolean(initialData?.card_attributes?.language) ||
      Boolean(initialData?.card_attributes?.finish) ||
      Boolean(initialData?.card_attributes?.slab_company)
  );

  // Selected public catalog collection (optional — free text submits with template_id: undefined/null)
  const [selectedTemplate, setSelectedTemplate] = useState<SelectedCollectionOption | null>(() => {
    if (initialData?.template_id) {
      return {
        template_id: initialData.template_id,
        copy_id: initialData.copy_id,
        title: initialData.collection_name || '',
        category: initialData.category ?? null,
      };
    }
    return null;
  });

  // Slot picker state
  interface TemplateSlot {
    id: number;
    slot_number: number;
    slot_variant: string | null;
    global_number: number | null;
    label: string | null;
    is_special: boolean;
  }
  interface TemplatePage {
    id: number;
    page_number: number;
    title: string;
    type: string;
    slots_count: number;
    slots: TemplateSlot[];
  }
  const [selectedCopy, setSelectedCopy] = useState<UserAlbumCopyOption | null>(() => {
    if (initialData?.copy_id && initialData?.template_id) {
      return {
        copy_id: initialData.copy_id,
        template_id: initialData.template_id,
        title: initialData.collection_name || '',
      };
    }
    return null;
  });
  const [templatePages, setTemplatePages] = useState<TemplatePage[]>([]);
  const [selectedPage, setSelectedPage] = useState<TemplatePage | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<TemplateSlot | null>(null);
  const [loadingPages, setLoadingPages] = useState(false);
  const [slotPickerExpanded, setSlotPickerExpanded] = useState(false);
  const [expandedPageId, setExpandedPageId] = useState<number | null>(null);

  const t = useTranslations('validations');
  const tCreate = useTranslations('createListing');

  const trCreate = useCallback(
    (
      key: string,
      fallback: string,
      values?: Record<string, string | number>
    ): string => {
      try {
        const fn = tCreate as unknown as {
          has?: (k: string) => boolean;
          (k: string, v?: Record<string, string | number>): string;
        };
        if (typeof fn.has === 'function' && fn.has(key)) {
          return fn(key, values);
        }
      } catch {
        // Fallback below
      }
      if (!values) return fallback;
      return fallback.replace(/\{(\w+)\}/g, (_, k: string) =>
        values[k] !== undefined ? String(values[k]) : `{${k}}`
      );
    },
    [tCreate]
  );

  const schema = useMemo(
    () => getSimplifiedListingSchema((key) => t(key as Parameters<typeof t>[0])),
    [t]
  );

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<SimplifiedListingFormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: initialData?.title || '',
      description: initialData?.description || '',
      image_url: initialData?.image_url || '',
      collection_name: initialData?.collection_name || '',
      is_group: initialData?.is_group || false,
      listing_type: initialData?.listing_type || 'intercambio',
      price: initialData?.price || undefined,
      terms_accepted: false,
    },
    mode: 'onChange',
  });

  // React to programmatic "switch to pack" from ListingLimitModal
  useEffect(() => {
    if (forceGroupTrigger > 0 && !disablePackOption) {
      setValue('is_group', true, { shouldValidate: true });
    }
  }, [forceGroupTrigger, disablePackOption, setValue]);

  // Notify parent when selectedCopy changes
  useEffect(() => {
    onLinkedCopyChange?.(selectedCopy?.copy_id ?? null);
  }, [selectedCopy, onLinkedCopyChange]);

  // Load world-targeted sponsor banner (auto-hides for PRO via SponsoredBanner)
  useEffect(() => {
    let cancelled = false;
    const loadAffiliates = async () => {
      const result = await fetchMarketplaceAffiliates(
        selectedTemplate?.category ?? initialData?.category ?? undefined
      );
      if (!cancelled) {
        setBannerAffiliate(result.banner);
      }
    };
    void loadAffiliates();
    return () => {
      cancelled = true;
    };
  }, [selectedTemplate?.category, initialData?.category]);

  // Determine whether active collection is a Card World (Pokémon, TCG, Sports)
  const activeCategory = selectedTemplate?.category ?? initialData?.category ?? null;
  const activeIsCardWorld = isCardWorld(activeCategory);

  useEffect(() => {
    if (activeIsCardWorld) {
      setDetailsExpanded(true);
    }
  }, [activeIsCardWorld]);

  // Fetch user's templates for the collection selector
  useEffect(() => {
    const fetchTemplates = async () => {
      const { data } = await supabase.rpc('get_my_template_copies');
      if (data) {
        const copies: UserAlbumCopyOption[] = data.map(
          (row: { copy_id: number; template_id: number; title: string; image_url?: string | null }) => ({
            copy_id: row.copy_id,
            template_id: row.template_id,
            title: row.title,
            image_url: row.image_url ?? null,
          })
        );
        setTemplates(copies);
      }
    };
    void fetchTemplates();
  }, [supabase]);

  // Fetch template pages/slots for any linked catalog template (copy NOT required!)
  const fetchTemplatePages = useCallback(
    async (templateId: number) => {
      setLoadingPages(true);
      try {
        const { data, error } = await supabase.rpc('get_template_details', {
          p_template_id: templateId,
        });
        if (error) throw error;
        const result = data as { pages?: TemplatePage[] } | null;
        setTemplatePages(result?.pages || []);
      } catch (err) {
        logger.error('Error fetching template pages:', err);
        setTemplatePages([]);
      } finally {
        setLoadingPages(false);
      }
    },
    [supabase]
  );

  // If initialized via ?template_id= without a category/title, hydrate template metadata & pages
  useEffect(() => {
    if (!initialData?.template_id) return;
    let cancelled = false;

    const hydrateTemplate = async () => {
      const { data } = await supabase
        .from('collection_templates')
        .select('id, title, image_url, category, is_featured')
        .eq('id', initialData.template_id!)
        .maybeSingle();

      if (cancelled || !data) return;
      if (!initialData.collection_name) {
        setValue('collection_name', data.title, { shouldValidate: true });
      }
      const parsedCat = isTemplateCategory(data.category) ? data.category : null;
      setSelectedTemplate((prev) =>
        prev && prev.template_id === data.id
          ? {
              ...prev,
              title: prev.title || data.title,
              image_url: data.image_url,
              category: parsedCat,
              is_featured: Boolean(data.is_featured),
            }
          : prev
      );
      if (parsedCat && isCardWorld(parsedCat)) {
        setDetailsExpanded(true);
      }
    };

    void hydrateTemplate();
    if (!initialData.is_group && !disablePackOption) {
      void fetchTemplatePages(initialData.template_id);
    }

    return () => {
      cancelled = true;
    };
  }, [
    initialData?.template_id,
    initialData?.collection_name,
    initialData?.is_group,
    disablePackOption,
    supabase,
    setValue,
    fetchTemplatePages,
  ]);

  // Handle selection from SuggestedCollectionPicker (public catalog OR user's own album)
  const handleSuggestedCollectionSelect = useCallback(
    (option: SelectedCollectionOption) => {
      setSelectedTemplate(option);
      setValue('collection_name', option.title, { shouldValidate: true });
      setSelectedPage(null);
      setSelectedSlot(null);

      // Link user's own copy if they own one, but ALWAYS allow slot picking on catalog template!
      const matchingCopy =
        templates.find((tpl) => tpl.template_id === option.template_id) ??
        (option.copy_id
          ? {
              copy_id: option.copy_id,
              template_id: option.template_id,
              title: option.title,
              image_url: option.image_url ?? null,
            }
          : null);

      setSelectedCopy(matchingCopy);
      setSlotPickerExpanded(true);
      void fetchTemplatePages(option.template_id);

      if (isCardWorld(option.category ?? null)) {
        setDetailsExpanded(true);
      }
    },
    [setValue, templates, fetchTemplatePages]
  );

  // Clear linked catalog template (keeps any typed collection_name as free text)
  const handleClearCollectionSelection = useCallback(() => {
    setSelectedTemplate(null);
    setSelectedCopy(null);
    setSelectedPage(null);
    setSelectedSlot(null);
    setTemplatePages([]);
    setSlotPickerExpanded(false);
  }, []);

  // Handle slot selection
  const handleSlotSelect = useCallback((page: TemplatePage, slot: TemplateSlot) => {
    setSelectedPage(page);
    setSelectedSlot(slot);
    setSlotPickerExpanded(false);
  }, []);

  // Clear slot selection only
  const handleClearSlotLink = useCallback(() => {
    setSelectedPage(null);
    setSelectedSlot(null);
    setSlotPickerExpanded(false);
  }, []);

  // Handle multi-photo changes and sync required field for Zod validation
  const handlePhotosChange = useCallback(
    (nextPhotos: ListingPhotoItem[]) => {
      setPhotos(nextPhotos);
      const firstPreview = nextPhotos[0]?.uploadedUrl || nextPhotos[0]?.previewUrl || '';
      setValue('image_url', firstPreview, { shouldValidate: true });
    },
    [setValue]
  );

  // Auto-prefill GRADED & slab_company when ImageUpload detects a PSA/CGC/BGS/PCA/GRAAD/AP/ACE QR
  const handleSlabQrDetected = useCallback((qr: DetectedSlabQr) => {
    setCondition('GRADED');
    setDetailsExpanded(true);
    setAttributesOpen(true);
    setCardAttributes((prev) => ({
      ...prev,
      slab_company: qr.grader || prev.slab_company || '',
    }));
  }, []);

  const collectionNameValue = watch('collection_name') || '';
  const termsAccepted = watch('terms_accepted');
  const isGroup = watch('is_group');
  const listingType = watch('listing_type');

  // Derive checkbox states from listing_type
  const isForExchange = listingType === 'intercambio' || listingType === 'ambos';
  const isForSale = listingType === 'venta' || listingType === 'ambos';

  const handleListingTypeChange = (exchange: boolean, sale: boolean) => {
    let newType: 'intercambio' | 'venta' | 'ambos' = 'intercambio';
    if (exchange && sale) newType = 'ambos';
    else if (sale) newType = 'venta';
    else if (exchange) newType = 'intercambio';
    else return;
    setValue('listing_type', newType, { shouldValidate: true });
    if (!sale) {
      setValue('price', undefined, { shouldValidate: true });
    }
  };

  const buildCleanAttributes = (): ListingCardAttributes | undefined => {
    const cleaned: ListingCardAttributes = {};
    if (cardAttributes.language?.trim()) cleaned.language = cardAttributes.language.trim();
    if (cardAttributes.finish?.trim()) cleaned.finish = cardAttributes.finish.trim();
    if (condition === 'GRADED' || cardAttributes.slab_company?.trim()) {
      if (cardAttributes.slab_company?.trim()) {
        cleaned.slab_company = cardAttributes.slab_company.trim();
      }
      if (cardAttributes.slab_grade?.trim()) {
        cleaned.slab_grade = cardAttributes.slab_grade.trim();
      }
    }
    return Object.keys(cleaned).length > 0 ? cleaned : undefined;
  };

  const submitHandler = async (data: SimplifiedListingFormData) => {
    if (photos.length === 0) {
      setValue('image_url', '', { shouldValidate: true });
      return;
    }

    let uploadedImages: CreateListingForm['images'];
    let coverImageUrl = data.image_url;
    let coverThumbnailUrl: string | undefined;

    try {
      setUploadingPhotos(true);
      const uploadResult = await uploadPendingListingPhotos(
        supabase,
        user?.id || 'usr',
        photos
      );

      // Persist uploaded URLs onto local photo items so retries (e.g. after unlocking +1 slot)
      // reuse already-uploaded storage objects without creating duplicates!
      if (uploadResult.images.length > 0) {
        setPhotos((prev) =>
          prev.map((photo, idx) => {
            const uploaded = uploadResult.images[idx];
            if (!uploaded) return photo;
            return {
              ...photo,
              uploadedUrl: uploaded.image_url,
              uploadedThumbUrl: uploaded.thumbnail_url,
              blob: undefined,
              thumbBlob: undefined,
            };
          })
        );
      }

      uploadedImages = uploadResult.images;
      coverImageUrl = uploadResult.coverImageUrl || data.image_url;
      coverThumbnailUrl = uploadResult.coverThumbnailUrl ?? undefined;
    } catch (uploadErr) {
      logger.error('[SimplifiedListingForm] Photo upload failed:', uploadErr);
      toast.error(
        uploadErr instanceof Error
          ? uploadErr.message
          : trCreate('uploadPhotosError', 'Error al subir las fotos. Inténtalo de nuevo.')
      );
      return;
    } finally {
      setUploadingPhotos(false);
    }

    const cleanAttrs = buildCleanAttributes();

    const payload: CreateListingForm = {
      title: data.title,
      description: data.description ?? '',
      sticker_number: selectedSlot
        ? `${selectedSlot.slot_number}${selectedSlot.slot_variant || ''}`
        : '',
      collection_name: data.collection_name || '',
      image_url: coverImageUrl,
      thumbnail_url: coverThumbnailUrl,
      images: uploadedImages,
      condition: condition ?? undefined,
      card_attributes: cleanAttrs,
      is_group: data.is_group,
      group_count: data.is_group ? initialData?.group_count || 1 : undefined,
      listing_type: data.listing_type || 'intercambio',
      price: data.price || undefined,
      // Always preserve template_id / copy_id when a collection is linked
      ...(selectedTemplate ? { template_id: selectedTemplate.template_id } : {}),
      ...(selectedCopy ? { copy_id: selectedCopy.copy_id } : {}),
      // Relaxed slot linking: link canonical slot_id even without owning a user copy!
      ...(selectedSlot && selectedPage && !data.is_group
        ? {
            slot_id: selectedSlot.id,
            page_number: selectedPage.page_number,
            page_title: selectedPage.title,
            slot_variant: selectedSlot.slot_variant || undefined,
            global_number: selectedSlot.global_number || undefined,
          }
        : {}),
    };

    await onSubmit(payload);
  };

  const busy = Boolean(loading || isSubmitting || uploadingPhotos);

  return (
    <form onSubmit={handleSubmit(submitHandler)} noValidate>
      <SponsoredBanner affiliate={bannerAffiliate} />
      <ModernCard>
        <ModernCardContent className="p-5 sm:p-6 space-y-6">
          {/* Listing Type Toggle (Individual vs Pack) */}
          {!disablePackOption && (
            <div className="space-y-3">
              <Label>{tCreate('adTypeLabel')}</Label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setValue('is_group', false, { shouldValidate: true })}
                  className={cn(
                    'p-4 rounded-xl border-2 transition-all',
                    !isGroup
                      ? 'border-black dark:border-[#FFC000] bg-[#FFC000]/15 shadow-[2px_2px_0_#000] dark:shadow-none'
                      : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-gray-400'
                  )}
                >
                  <FileText
                    className={cn(
                      'h-6 w-6 mx-auto mb-2',
                      !isGroup ? 'text-amber-600 dark:text-[#FFC000]' : 'text-gray-500 dark:text-gray-400'
                    )}
                  />
                  <p
                    className={cn(
                      'text-sm font-bold',
                      !isGroup ? 'text-gray-900 dark:text-[#FFC000]' : 'text-gray-700 dark:text-gray-300'
                    )}
                  >
                    {tCreate('typeIndividual')}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setValue('is_group', true, { shouldValidate: true })}
                  className={cn(
                    'p-4 rounded-xl border-2 transition-all',
                    isGroup
                      ? 'border-black dark:border-[#FFC000] bg-[#FFC000]/15 shadow-[2px_2px_0_#000] dark:shadow-none'
                      : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:border-gray-400'
                  )}
                >
                  <PackagePlus
                    className={cn(
                      'h-6 w-6 mx-auto mb-2',
                      isGroup ? 'text-amber-600 dark:text-[#FFC000]' : 'text-gray-500 dark:text-gray-400'
                    )}
                  />
                  <p
                    className={cn(
                      'text-sm font-bold',
                      isGroup ? 'text-gray-900 dark:text-[#FFC000]' : 'text-gray-700 dark:text-gray-300'
                    )}
                  >
                    {tCreate('typePack')}
                  </p>
                </button>
              </div>
              {isGroup && (
                <p className="text-xs text-amber-900 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700 p-3 rounded-lg">
                  {tCreate('packWarning')}
                </p>
              )}
            </div>
          )}

          {/* Deferred Multi-Photo Upload (up to 4 photos) — MANDATORY */}
          <div className="space-y-2">
            <Label>
              {trCreate('photosLabel', tCreate('imageLabel'))}{' '}
              <span className="text-red-500">*</span>
            </Label>
            <ImageUpload
              photos={photos}
              onPhotosChange={handlePhotosChange}
              maxPhotos={MAX_LISTING_PHOTOS}
              onSlabQrDetected={handleSlabQrDetected}
              qrData={qrData}
              disabled={busy}
            />
            {errors.image_url && (
              <p className="text-sm text-red-500 font-medium">{errors.image_url.message}</p>
            )}
          </div>

          {/* Title */}
          <div className="space-y-2">
            <Label htmlFor="title">
              {tCreate('titleLabel')} <span className="text-red-500">*</span>
            </Label>
            <Input
              id="title"
              {...register('title')}
              placeholder={
                isGroup
                  ? tCreate('titlePlaceholderGroup')
                  : tCreate('titlePlaceholderIndividual')
              }
              className={cn(
                'bg-white dark:bg-gray-800 border-2 text-gray-900 dark:text-white',
                errors.title ? 'border-red-500' : 'border-black dark:border-gray-600'
              )}
            />
            {errors.title && (
              <p className="text-sm text-red-500">{errors.title.message}</p>
            )}
          </div>

          {/* Collection (Optional searchable catalog suggestions + free text) */}
          <div className="space-y-2">
            <Label htmlFor="collection_name">{tCreate('collectionLabel')}</Label>
            <SuggestedCollectionPicker
              id="collection_name"
              value={collectionNameValue}
              selectedTemplate={selectedTemplate}
              userCopies={templates}
              onValueChange={(nextValue) =>
                setValue('collection_name', nextValue, { shouldValidate: true })
              }
              onSelectCollection={handleSuggestedCollectionSelect}
              onClearSelection={handleClearCollectionSelection}
              placeholder={tCreate('collectionPlaceholder')}
            />
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
              {tCreate('collectionOptional')}
            </p>
          </div>

          {/* Slot Picker — available for ANY selected catalog template (even without owning a copy!) */}
          {selectedTemplate && !isGroup && !disablePackOption && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="flex items-center gap-1.5">
                  <LinkIcon className="h-3.5 w-3.5" />
                  {tCreate('linkAlbumLabel')}
                </Label>
                {selectedSlot && (
                  <button
                    type="button"
                    onClick={handleClearSlotLink}
                    className="text-xs text-gray-500 hover:text-red-500 transition-colors"
                  >
                    {tCreate('unlink')}
                  </button>
                )}
              </div>

              {selectedSlot && selectedPage ? (
                <div className="flex items-center gap-2 bg-green-50 dark:bg-green-950/30 border-2 border-green-300 dark:border-green-700 rounded-lg p-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-green-800 dark:text-green-300 truncate">
                      #{selectedSlot.slot_number}
                      {selectedSlot.slot_variant || ''} —{' '}
                      {selectedSlot.label || `Cromo ${selectedSlot.slot_number}`}
                    </p>
                    <p className="text-xs text-green-600 dark:text-green-400 truncate">
                      {selectedPage.title}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSlot(null);
                      setSelectedPage(null);
                      setSlotPickerExpanded(true);
                    }}
                    className="text-green-700 dark:text-green-400 hover:text-green-900"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <div className="border-2 border-gray-200 dark:border-gray-700 rounded-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setSlotPickerExpanded(!slotPickerExpanded)}
                    className="w-full flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700/80 transition-colors text-sm text-gray-700 dark:text-gray-200"
                  >
                    <span className="truncate">
                      {tCreate('selectFrom')} <strong>{selectedTemplate.title}</strong>
                    </span>
                    {slotPickerExpanded ? (
                      <ChevronDown className="h-4 w-4 shrink-0" />
                    ) : (
                      <ChevronRight className="h-4 w-4 shrink-0" />
                    )}
                  </button>
                  {slotPickerExpanded && (
                    <div className="max-h-64 overflow-y-auto border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900">
                      {loadingPages ? (
                        <div className="p-4 text-center text-gray-500 text-sm">
                          {tCreate('loadingPages')}
                        </div>
                      ) : templatePages.length === 0 ? (
                        <div className="p-4 text-center text-gray-500 text-sm">
                          {tCreate('noPages')}
                        </div>
                      ) : (
                        templatePages.map((page) => (
                          <div key={page.id}>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedPageId(expandedPageId === page.id ? null : page.id)
                              }
                              className="w-full px-3 py-2.5 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors flex items-center justify-between border-b border-gray-200 dark:border-gray-700"
                            >
                              <span className="text-xs font-bold text-gray-600 dark:text-gray-300 uppercase tracking-wider truncate">
                                {page.title} ({page.slots_count})
                              </span>
                              {expandedPageId === page.id ? (
                                <ChevronDown className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5 text-gray-400 shrink-0" />
                              )}
                            </button>
                            {expandedPageId === page.id &&
                              page.slots?.map((slot) => (
                                <button
                                  key={slot.id}
                                  type="button"
                                  onClick={() => handleSlotSelect(page, slot)}
                                  className="w-full text-left px-3 py-2 hover:bg-[#FFC000]/15 transition-colors flex items-center gap-2 text-sm border-b border-gray-100 dark:border-gray-800 last:border-b-0"
                                >
                                  <span className="font-mono text-xs text-gray-400 w-8 text-right shrink-0">
                                    #{slot.slot_number}
                                    {slot.slot_variant || ''}
                                  </span>
                                  <span className="text-gray-900 dark:text-gray-100 truncate">
                                    {slot.label || `Cromo ${slot.slot_number}`}
                                  </span>
                                  {slot.is_special && (
                                    <span className="text-[9px] bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-300 px-1 rounded font-bold shrink-0">
                                      ESP
                                    </span>
                                  )}
                                </button>
                              ))}
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {tCreate('linkOptional')}
              </p>
            </div>
          )}

          {/* Optional EU Condition & Card Attributes (Prominent on Card Worlds, collapsible on Football) */}
          {!isGroup && (
            <div className="rounded-xl border-2 border-gray-200 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-800/40 overflow-hidden">
              <button
                type="button"
                onClick={() => setDetailsExpanded((prev) => !prev)}
                className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-gray-100/80 dark:hover:bg-gray-800 transition-colors"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Sparkles className="h-4 w-4 text-amber-500 shrink-0" />
                  <span className="text-sm font-bold text-gray-900 dark:text-white truncate">
                    {trCreate('conditionLabel', 'Estado y detalles (opcional)')}
                  </span>
                  {condition && (
                    <span className="px-2 py-0.5 rounded-full bg-black text-[#FFC000] text-[10px] font-black uppercase shrink-0">
                      {condition}
                    </span>
                  )}
                </span>
                {detailsExpanded ? (
                  <ChevronUp className="h-4 w-4 text-gray-500 shrink-0" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-gray-500 shrink-0" />
                )}
              </button>

              {detailsExpanded && (
                <div className="px-4 pb-4 pt-1 space-y-4 border-t border-gray-200 dark:border-gray-700">
                  {/* EU Condition Pills */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-gray-400">
                        {trCreate('conditionScaleLabel', 'Estado (escala europea)')}
                      </span>
                      {condition && (
                        <button
                          type="button"
                          onClick={() => setCondition(null)}
                          className="text-xs font-semibold text-gray-500 hover:text-red-500 transition-colors"
                        >
                          {trCreate('clearCondition', 'Quitar estado')}
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                      {EU_CONDITION_OPTIONS.map((opt) => {
                        const isActive = condition === opt.code;
                        return (
                          <button
                            key={opt.code}
                            type="button"
                            onClick={() =>
                              setCondition(isActive ? null : opt.code)
                            }
                            title={`${opt.name} — ${opt.shortDesc}`}
                            className={cn(
                              'px-2 py-2 rounded-lg border-2 text-center transition-all flex flex-col items-center justify-center',
                              isActive
                                ? opt.activeClass
                                : cn(
                                    'bg-white dark:bg-gray-900 hover:bg-gray-100 dark:hover:bg-gray-800',
                                    opt.pillClass
                                  )
                            )}
                          >
                            <span className="text-xs font-black leading-none">
                              {opt.code}
                            </span>
                            <span
                              className={cn(
                                'text-[9px] leading-tight mt-0.5 truncate max-w-full',
                                isActive ? 'opacity-90' : 'text-gray-500 dark:text-gray-400'
                              )}
                            >
                              {opt.shortDesc}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Card Attributes Toggle (Language, Finish, Grading Slab) */}
                  <div className="space-y-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setAttributesOpen((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-[#FFC000] hover:underline"
                    >
                      {attributesOpen ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                      {trCreate(
                        'cardAttributesToggle',
                        'Idioma, acabado y datos de gradación (opcional)'
                      )}
                    </button>

                    {(attributesOpen || condition === 'GRADED') && (
                      <div className="space-y-3 bg-white dark:bg-gray-900/70 border border-gray-200 dark:border-gray-700 rounded-xl p-3.5">
                        {/* Language */}
                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold text-gray-700 dark:text-gray-300">
                            {trCreate('attrLanguageLabel', 'Idioma')}
                          </Label>
                          <div className="flex flex-wrap gap-1.5">
                            {CARD_LANGUAGE_OPTIONS.map((lang) => {
                              const active = cardAttributes.language === lang;
                              return (
                                <button
                                  key={lang}
                                  type="button"
                                  onClick={() =>
                                    setCardAttributes((prev) => ({
                                      ...prev,
                                      language: active ? '' : lang,
                                    }))
                                  }
                                  className={cn(
                                    'px-2.5 py-1 rounded-md text-xs font-bold border transition-colors',
                                    active
                                      ? 'bg-black text-[#FFC000] border-black dark:bg-[#FFC000] dark:text-black'
                                      : 'bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-700 hover:border-black'
                                  )}
                                >
                                  {lang}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Finish */}
                        <div className="space-y-1.5">
                          <Label className="text-xs font-bold text-gray-700 dark:text-gray-300">
                            {trCreate('attrFinishLabel', 'Acabado')}
                          </Label>
                          <div className="flex flex-wrap gap-1.5">
                            {CARD_FINISH_OPTIONS.map((finish) => {
                              const active = cardAttributes.finish === finish;
                              return (
                                <button
                                  key={finish}
                                  type="button"
                                  onClick={() =>
                                    setCardAttributes((prev) => ({
                                      ...prev,
                                      finish: active ? '' : finish,
                                    }))
                                  }
                                  className={cn(
                                    'px-2.5 py-1 rounded-md text-xs font-bold border transition-colors',
                                    active
                                      ? 'bg-black text-[#FFC000] border-black dark:bg-[#FFC000] dark:text-black'
                                      : 'bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-700 hover:border-black'
                                  )}
                                >
                                  {finish}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Slab Grading Info */}
                        {(condition === 'GRADED' || Boolean(cardAttributes.slab_company)) && (
                          <div className="pt-2 border-t border-gray-200 dark:border-gray-700 space-y-2.5">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                              <ShieldCheck className="h-3.5 w-3.5" />
                              {trCreate('attrSlabSection', 'Gradación (Slab)')}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <div className="space-y-1">
                                <Label className="text-[11px] text-gray-600 dark:text-gray-400">
                                  {trCreate('attrSlabCompany', 'Certificadora')}
                                </Label>
                                <div className="flex flex-wrap gap-1">
                                  {SLAB_COMPANY_OPTIONS.map((comp) => {
                                    const active = cardAttributes.slab_company === comp;
                                    return (
                                      <button
                                        key={comp}
                                        type="button"
                                        onClick={() =>
                                          setCardAttributes((prev) => ({
                                            ...prev,
                                            slab_company: active ? '' : comp,
                                          }))
                                        }
                                        className={cn(
                                          'px-2 py-1 rounded text-[11px] font-black border transition-colors',
                                          active
                                            ? 'bg-indigo-600 text-white border-black'
                                            : 'bg-gray-50 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-700'
                                        )}
                                      >
                                        {comp}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                              <div className="space-y-1">
                                <Label
                                  htmlFor="slab_grade"
                                  className="text-[11px] text-gray-600 dark:text-gray-400"
                                >
                                  {trCreate('attrSlabGrade', 'Nota (ej. 10, 9.5)')}
                                </Label>
                                <Input
                                  id="slab_grade"
                                  value={cardAttributes.slab_grade || ''}
                                  onChange={(e) =>
                                    setCardAttributes((prev) => ({
                                      ...prev,
                                      slab_grade: e.target.value,
                                    }))
                                  }
                                  placeholder="10"
                                  maxLength={12}
                                  className="h-8 text-xs bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-600"
                                />
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Listing Type - Exchange / Sale */}
          <div className="space-y-3">
            <Label>
              {tCreate('adTypeLabel')} <span className="text-red-500">*</span>
            </Label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleListingTypeChange(!isForExchange, isForSale)}
                className={cn(
                  'p-4 rounded-xl border-2 transition-all flex items-center gap-3',
                  isForExchange
                    ? 'border-black dark:border-[#FFC000] bg-[#FFC000]/15'
                    : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800'
                )}
              >
                <span className="text-xl">🔄</span>
                <span
                  className={cn(
                    'text-sm font-bold',
                    isForExchange
                      ? 'text-gray-900 dark:text-[#FFC000]'
                      : 'text-gray-700 dark:text-gray-300'
                  )}
                >
                  {tCreate('exchange')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleListingTypeChange(isForExchange, !isForSale)}
                className={cn(
                  'p-4 rounded-xl border-2 transition-all flex items-center gap-3',
                  isForSale
                    ? 'border-green-600 bg-green-50 dark:bg-green-950/30'
                    : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800'
                )}
              >
                <span className="text-xl">💰</span>
                <span
                  className={cn(
                    'text-sm font-bold',
                    isForSale
                      ? 'text-green-700 dark:text-green-400'
                      : 'text-gray-700 dark:text-gray-300'
                  )}
                >
                  {tCreate('sale')}
                </span>
              </button>
            </div>

            {isForSale && (
              <div className="space-y-2">
                <Label htmlFor="price">
                  {tCreate('priceLabel')} ({currencySymbol}){' '}
                  <span className="text-red-500">*</span>
                </Label>
                <div className="relative">
                  <Input
                    id="price"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0.01"
                    {...register('price', { valueAsNumber: true })}
                    placeholder="ej. 5.00"
                    className={cn(
                      'bg-white dark:bg-gray-800 border-2 text-gray-900 dark:text-white pl-8',
                      errors.price ? 'border-red-500' : 'border-black dark:border-gray-600'
                    )}
                  />
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">
                    {currencySymbol}
                  </span>
                </div>
                {errors.price && (
                  <p className="text-sm text-red-500">{errors.price.message}</p>
                )}
              </div>
            )}
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label htmlFor="description">
              {tCreate('descLabel')} <span className="text-red-500">*</span>
            </Label>
            <Textarea
              id="description"
              {...register('description')}
              placeholder={
                isGroup
                  ? tCreate('descPlaceholderGroup')
                  : tCreate('descPlaceholderIndividual')
              }
              rows={6}
              className={cn(
                'bg-white dark:bg-gray-800 border-2 text-gray-900 dark:text-white resize-none',
                errors.description ? 'border-red-500' : 'border-black dark:border-gray-600'
              )}
            />
            {errors.description && (
              <p className="text-sm text-red-500">{errors.description.message}</p>
            )}
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
              {isGroup
                ? tCreate('descHelperGroup')
                : tCreate('descHelperIndividual')}
            </p>
          </div>

          {/* Terms of Use */}
          <div className="space-y-2 pt-2">
            <div className="flex items-start space-x-3">
              <Checkbox
                id="terms"
                checked={termsAccepted}
                onCheckedChange={(checked) =>
                  setValue('terms_accepted', checked === true, {
                    shouldValidate: true,
                  })
                }
                className="mt-1 border-2 border-gray-400 dark:border-gray-300 data-[state=checked]:bg-[#FFC000] data-[state=checked]:border-black"
              />
              <div className="flex-1">
                <Label
                  htmlFor="terms"
                  className="text-sm text-gray-700 dark:text-gray-300 cursor-pointer"
                >
                  {tCreate('termsPrefix')}{' '}
                  <button
                    type="button"
                    onClick={() => setTermsDialogOpen(true)}
                    className="text-amber-600 dark:text-[#FFC000] hover:underline font-semibold"
                  >
                    {tCreate('termsLink')}
                  </button>
                  <span className="text-red-500 ml-1">*</span>
                </Label>
                {errors.terms_accepted && (
                  <p className="text-sm text-red-500 mt-1">
                    {errors.terms_accepted.message}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Actions — old "0/2 subidas hoy" pill removed cleanly */}
          <div className="pt-2 flex justify-end">
            <Button
              type="submit"
              disabled={busy}
              className="w-full sm:w-auto px-8 h-12 bg-[#FFC000] text-black hover:bg-amber-400 border-2 border-black font-black uppercase rounded-xl shadow-[3px_3px_0_#000] transition-transform active:translate-y-0.5"
            >
              {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {uploadingPhotos
                ? trCreate('uploadingPhotos', 'Subiendo fotos...')
                : loading || isSubmitting
                  ? tCreate('publishWait')
                  : tCreate('publish')}
            </Button>
          </div>
        </ModernCardContent>
      </ModernCard>

      {/* Terms Dialog */}
      <Dialog open={termsDialogOpen} onOpenChange={setTermsDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-2xl font-bold">
              {tCreate('termsTitle')}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 text-gray-700 dark:text-gray-300">
            <p>{tCreate('termsBody')}</p>
            <div className="pt-4">
              <Button
                type="button"
                onClick={() => setTermsDialogOpen(false)}
                className="w-full bg-[#FFC000] text-black hover:bg-amber-400 border-2 border-black font-bold"
              >
                {tCreate('termsClose')}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </form>
  );
}
