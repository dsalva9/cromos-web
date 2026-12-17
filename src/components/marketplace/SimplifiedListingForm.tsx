'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { ModernCard, ModernCardContent } from '@/components/ui/modern-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ImageUpload } from '@/components/marketplace/ImageUpload';
import { CreateListingForm, isTemplateCategory } from '@/types/v1.6.0';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { containsForbiddenAppText } from '@/lib/validations/chat';
import { PackagePlus, FileText, ChevronDown, ChevronRight, X, LinkIcon } from 'lucide-react';
import {
  SuggestedCollectionPicker,
  type SelectedCollectionOption,
  type UserAlbumCopyOption,
} from '@/components/marketplace/SuggestedCollectionPicker';
import { useSupabaseClient } from '@/components/providers/SupabaseProvider';
import { useTranslations } from 'next-intl';
import { SponsoredBanner } from '@/components/marketplace/SponsoredBanner';
import type { AffiliateLink } from '@/types/affiliates';
import { fetchMarketplaceAffiliates } from '@/lib/marketplace/affiliates';
import { logger } from '@/lib/logger';
import { useListingQuota } from '@/hooks/marketplace/useListingQuota';
import { cn } from '@/lib/utils';

// Simplified listing schema with is_group support (extends base marketplace schema)
const baseSimplifiedListingSchema = z.object({
  title: z.string(),
  description: z.string().optional().or(z.literal('')),
  image_url: z.string(),
  collection_name: z.string().optional().or(z.literal('')),
  is_group: z.boolean(),
  listing_type: z.enum(['intercambio', 'venta', 'ambos']),
  price: z.number().optional(),
  terms_accepted: z.boolean(),
});

type SimplifiedListingFormData = z.infer<typeof baseSimplifiedListingSchema>;

const getSimplifiedListingSchema = (t: (key: string) => string) => z.object({
  title: z.string().min(3, t('titleMin')).max(100, t('titleMax')).refine(
    (val) => !containsForbiddenAppText(val),
    { message: t('forbiddenAppText') }
  ),
  description: z.string().max(1000, t('descriptionMax')).optional().or(z.literal('')).refine(
    (val) => !val || !containsForbiddenAppText(val),
    { message: t('forbiddenAppText') }
  ),
  image_url: z.string().min(1, t('imageRequired')),
  collection_name: z.string().optional().or(z.literal('')),
  is_group: z.boolean(),
  listing_type: z.enum(['intercambio', 'venta', 'ambos']),
  price: z.number().positive(t('pricePositive')).max(99999, t('priceMax')).optional(),
  terms_accepted: z.boolean().refine(val => val === true, {
    message: t('termsRequired'),
  }),
}).superRefine((data, ctx) => {
  if ((data.listing_type === 'venta' || data.listing_type === 'ambos') && (!data.price || data.price <= 0)) {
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
}

/** Small pill showing daily listing quota usage (e.g. "1/2 subidas hoy"). */
function QuotaPill() {
  const { quota, loading } = useListingQuota();

  if (loading) return null;

  if (quota.isPro) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/20 px-2.5 py-1 rounded-full">
        ⭐ PRO · Ilimitadas
      </span>
    );
  }

  const isNearLimit = quota.used >= quota.limit - 1;
  const isAtLimit = !quota.canCreate;

  return (
    <span className={cn(
      'inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full',
      isAtLimit
        ? 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-900/20'
        : isNearLimit
          ? 'text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-900/20'
          : 'text-gray-600 dark:text-gray-400 bg-gray-100 dark:bg-gray-800',
    )}>
      📦 {quota.used}/{quota.limit} subidas hoy
    </span>
  );
}

export function SimplifiedListingForm({
  initialData,
  onSubmit,
  loading,
  disablePackOption = false,
  currencySymbol = '€',
  qrData,
}: SimplifiedListingFormProps) {
  const supabase = useSupabaseClient();
  const [bannerAffiliate, setBannerAffiliate] = useState<AffiliateLink | null>(null);

  useEffect(() => {
    const loadAffiliates = async () => {
      const result = await fetchMarketplaceAffiliates();
      setBannerAffiliate(result.banner);
    };
    loadAffiliates();
  }, []);

  const [termsDialogOpen, setTermsDialogOpen] = useState(false);
  const [templates, setTemplates] = useState<UserAlbumCopyOption[]>([]);
  // Holds the thumbnail URL produced by ImageUpload alongside the full image
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);

  // Selected public catalog collection (optional — free text submits with template_id: undefined/null)
  const [selectedTemplate, setSelectedTemplate] = useState<SelectedCollectionOption | null>(() => {
    if (initialData?.template_id) {
      return {
        template_id: initialData.template_id,
        copy_id: initialData.copy_id,
        title: initialData.collection_name || '',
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
  const schema = useMemo(() => getSimplifiedListingSchema(t as any), [t]);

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
      listing_type: (initialData as any)?.listing_type || 'intercambio',
      price: (initialData as any)?.price || undefined,
      terms_accepted: false,
    },
    mode: 'onChange',
  });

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
    fetchTemplates();
  }, [supabase]);

  // If initialized via ?template_id= without a collection_name, hydrate the title lightly
  useEffect(() => {
    if (!initialData?.template_id || initialData.collection_name) return;
    let cancelled = false;

    const hydrateTemplateTitle = async () => {
      const { data } = await supabase
        .from('collection_templates')
        .select('id, title, image_url, category, is_featured')
        .eq('id', initialData.template_id!)
        .maybeSingle();

      if (cancelled || !data) return;
      setValue('collection_name', data.title, { shouldValidate: true });
      setSelectedTemplate((prev) =>
        prev && prev.template_id === data.id
          ? {
              ...prev,
              title: data.title,
              image_url: data.image_url,
              category: isTemplateCategory(data.category) ? data.category : null,
              is_featured: Boolean(data.is_featured),
            }
          : prev
      );
    };

    hydrateTemplateTitle();
    return () => {
      cancelled = true;
    };
  }, [initialData?.template_id, initialData?.collection_name, supabase, setValue]);

  // Fetch template pages/slots when a template copy is selected
  const fetchTemplatePages = useCallback(async (templateId: number) => {
    setLoadingPages(true);
    try {
      const { data, error } = await supabase.rpc('get_template_details', { p_template_id: templateId });
      if (error) throw error;
      const result = data as { pages?: TemplatePage[] } | null;
      setTemplatePages(result?.pages || []);
    } catch (err) {
      logger.error('Error fetching template pages:', err);
      setTemplatePages([]);
    } finally {
      setLoadingPages(false);
    }
  }, [supabase]);

  // Handle selection from SuggestedCollectionPicker (public catalog OR user's own album)
  const handleSuggestedCollectionSelect = useCallback((option: SelectedCollectionOption) => {
    setSelectedTemplate(option);
    setValue('collection_name', option.title, { shouldValidate: true });
    setSelectedPage(null);
    setSelectedSlot(null);

    // If the user already owns a copy of this collection, unlock the optional slot picker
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

    if (matchingCopy) {
      setSelectedCopy(matchingCopy);
      setSlotPickerExpanded(true);
      fetchTemplatePages(option.template_id);
    } else {
      setSelectedCopy(null);
      setTemplatePages([]);
      setSlotPickerExpanded(false);
    }
  }, [setValue, templates, fetchTemplatePages]);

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

  // Clear slot link (unlinks album slot; user can still keep or unlink the collection above)
  const handleClearSlotLink = useCallback(() => {
    setSelectedCopy(null);
    setSelectedPage(null);
    setSelectedSlot(null);
    setTemplatePages([]);
    setSlotPickerExpanded(false);
  }, []);

  const imageUrl = watch('image_url');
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

  const submitHandler = async (data: SimplifiedListingFormData) => {
    const payload: CreateListingForm = {
      title: data.title,
      description: data.description ?? '',
      sticker_number: selectedSlot
        ? `${selectedSlot.slot_number}${selectedSlot.slot_variant || ''}`
        : '',
      collection_name: data.collection_name || '',
      image_url: data.image_url,
      thumbnail_url: thumbnailUrl || undefined,
      is_group: data.is_group,
      group_count: data.is_group ? 1 : undefined,
      listing_type: data.listing_type || 'intercambio',
      price: data.price || undefined,
      // Always preserve template_id / copy_id when a collection is linked, even without a specific slot
      ...(selectedTemplate ? { template_id: selectedTemplate.template_id } : {}),
      ...(selectedCopy ? { copy_id: selectedCopy.copy_id } : {}),
      // Slot metadata (when linked to an album slot)
      ...(selectedSlot && selectedCopy && selectedPage ? {
        slot_id: selectedSlot.id,
        page_number: selectedPage.page_number,
        page_title: selectedPage.title,
        slot_variant: selectedSlot.slot_variant || undefined,
        global_number: selectedSlot.global_number || undefined,
      } : {}),
    };
    await onSubmit(payload);
  };

  return (
    <form onSubmit={handleSubmit(submitHandler)} noValidate>
      <SponsoredBanner affiliate={bannerAffiliate} />
      <ModernCard>
        <ModernCardContent className="p-6 space-y-6">
          {/* Listing Type Toggle */}
          {!disablePackOption && (
            <div className="space-y-3">
              <Label>{tCreate('adTypeLabel')}</Label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setValue('is_group', false, { shouldValidate: true })}
                  className={`p-4 rounded-lg border-2 transition-all ${!isGroup
                    ? 'border-gold bg-gold/10'
                    : 'border-gray-200 bg-white'
                    }`}
                >
                  <FileText className={`h-6 w-6 mx-auto mb-2 ${!isGroup ? 'text-gold' : 'text-gray-600'}`} />
                  <p className={`text-sm font-semibold ${!isGroup ? 'text-gold' : 'text-gray-700'}`}>
                    {tCreate('typeIndividual')}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setValue('is_group', true, { shouldValidate: true })}
                  className={`p-4 rounded-lg border-2 transition-all ${isGroup
                    ? 'border-gold bg-gold/10'
                    : 'border-gray-200 bg-white'
                    }`}
                >
                  <PackagePlus className={`h-6 w-6 mx-auto mb-2 ${isGroup ? 'text-gold' : 'text-gray-600'}`} />
                  <p className={`text-sm font-semibold ${isGroup ? 'text-gold' : 'text-gray-700'}`}>
                    {tCreate('typePack')}
                  </p>
                </button>
              </div>
              {isGroup && (
                <p className="text-xs text-yellow-800 dark:text-yellow-400 bg-yellow-100 dark:bg-yellow-900/20 border border-yellow-300 dark:border-yellow-700 p-3 rounded-lg">
                  {tCreate('packWarning')}
                </p>
              )}
            </div>
          )}

          {/* Image Upload - MANDATORY */}
          <div className="space-y-2">
            <Label>
              {tCreate('imageLabel')} <span className="text-red-500">*</span>
            </Label>
            <ImageUpload
              value={imageUrl}
              onChange={(url, thumbUrl) => {
                setValue('image_url', url || '', { shouldValidate: true });
                setThumbnailUrl(thumbUrl ?? null);
              }}
              qrData={qrData}
            />
            {errors.image_url && (
              <p className="text-sm text-red-500">{errors.image_url.message}</p>
            )}
            <p className="text-sm text-gray-600">
              {tCreate('imageRequired')}
            </p>
          </div>

          {/* Title */}
          <div className="space-y-2">
            <Label htmlFor="title">
              {tCreate('titleLabel')} <span className="text-red-500">*</span>
            </Label>
            <Input
              id="title"
              {...register('title')}
              placeholder={isGroup ? tCreate('titlePlaceholderGroup') : tCreate('titlePlaceholderIndividual')}
              className={`bg-white border-2 text-gray-900 ${errors.title ? 'border-red-500' : 'border-black'
                }`}
            />
            {errors.title && (
              <p className="text-sm text-red-500">{errors.title.message}</p>
            )}
          </div>

          {/* Collection (Optional searchable catalog suggestions + free text) */}
          <div className="space-y-2">
            <Label htmlFor="collection_name">{tCreate("collectionLabel")}</Label>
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
            <p className="text-sm text-gray-600">
              {tCreate('collectionOptional')}
            </p>
          </div>

          {/* Slot Picker - shown when a template copy is selected and it's individual */}
          {selectedCopy && !isGroup && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="flex items-center gap-1.5">
                  <LinkIcon className="h-3.5 w-3.5" />
                  {tCreate('linkAlbumLabel')}
                </Label>
                <button
                  type="button"
                  onClick={handleClearSlotLink}
                  className="text-xs text-gray-500 hover:text-red-500 transition-colors"
                >
                  {tCreate('unlink')}
                </button>
              </div>

              {selectedSlot && selectedPage ? (
                /* Selected slot display */
                <div className="flex items-center gap-2 bg-green-50 border-2 border-green-200 rounded-lg p-3">
                  <div className="flex-1">
                    <p className="text-sm font-bold text-green-800">
                      #{selectedSlot.slot_number}{selectedSlot.slot_variant || ''} — {selectedSlot.label || `Cromo ${selectedSlot.slot_number}`}
                    </p>
                    <p className="text-xs text-green-600">{selectedPage.title}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => { setSelectedSlot(null); setSelectedPage(null); setSlotPickerExpanded(true); }}
                    className="text-green-600 hover:text-green-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                /* Page/slot picker */
                <div className="border-2 border-gray-200 rounded-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setSlotPickerExpanded(!slotPickerExpanded)}
                    className="w-full flex items-center justify-between p-3 bg-gray-50 hover:bg-gray-100 transition-colors text-sm text-gray-700"
                  >
                    <span>{tCreate('selectFrom')} <strong>{selectedCopy.title}</strong></span>
                    {slotPickerExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  </button>
                  {slotPickerExpanded && (
                    <div className="max-h-64 overflow-y-auto border-t border-gray-200">
                      {loadingPages ? (
                        <div className="p-4 text-center text-gray-500 text-sm">{tCreate('loadingPages')}</div>
                      ) : templatePages.length === 0 ? (
                        <div className="p-4 text-center text-gray-500 text-sm">{tCreate('noPages')}</div>
                      ) : (
                        templatePages.map(page => (
                          <div key={page.id}>
                            {/* Page header - collapsible */}
                            <button
                              type="button"
                              onClick={() => setExpandedPageId(expandedPageId === page.id ? null : page.id)}
                              className="w-full px-3 py-2.5 bg-gray-100 hover:bg-gray-200 transition-colors flex items-center justify-between border-b border-gray-200"
                            >
                              <span className="text-xs font-bold text-gray-600 uppercase tracking-wider">
                                {page.title} ({page.slots_count})
                              </span>
                              {expandedPageId === page.id
                                ? <ChevronDown className="h-3.5 w-3.5 text-gray-400" />
                                : <ChevronRight className="h-3.5 w-3.5 text-gray-400" />
                              }
                            </button>
                            {/* Slots - shown only when page is expanded */}
                            {expandedPageId === page.id && page.slots?.map(slot => (
                              <button
                                key={slot.id}
                                type="button"
                                onClick={() => handleSlotSelect(page, slot)}
                                className="w-full text-left px-3 py-2 hover:bg-gold/10 transition-colors flex items-center gap-2 text-sm border-b border-gray-100 last:border-b-0"
                              >
                                <span className="font-mono text-xs text-gray-400 w-8 text-right shrink-0">#{slot.slot_number}{slot.slot_variant || ''}</span>
                                <span className="text-gray-900 truncate">{slot.label || `Cromo ${slot.slot_number}`}</span>
                                {slot.is_special && (
                                  <span className="text-[9px] bg-purple-100 text-purple-600 px-1 rounded font-bold shrink-0">ESP</span>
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
              <p className="text-xs text-gray-500">
                {tCreate('linkOptional')}
              </p>
            </div>
          )}

          {/* Listing Type - Exchange / Sale */}
          <div className="space-y-3">
            <Label>{tCreate('adTypeLabel')} <span className="text-red-500">*</span></Label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleListingTypeChange(!isForExchange, isForSale)}
                className={`p-4 rounded-lg border-2 transition-all flex items-center gap-3 ${isForExchange
                  ? 'border-gold bg-gold/10'
                  : 'border-gray-200 bg-white'
                  }`}
              >
                <span className="text-xl">🔄</span>
                <span className={`text-sm font-semibold ${isForExchange ? 'text-gold' : 'text-gray-700'}`}>
                  {tCreate('exchange')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleListingTypeChange(isForExchange, !isForSale)}
                className={`p-4 rounded-lg border-2 transition-all flex items-center gap-3 ${isForSale
                  ? 'border-green-500 bg-green-50'
                  : 'border-gray-200 bg-white'
                  }`}
              >
                <span className="text-xl">💰</span>
                <span className={`text-sm font-semibold ${isForSale ? 'text-green-600' : 'text-gray-700'}`}>
                  {tCreate('sale')}
                </span>
              </button>
            </div>

            {isForSale && (
              <div className="space-y-2">
                <Label htmlFor="price">{tCreate('priceLabel')} ({currencySymbol}) <span className="text-red-500">*</span></Label>
                <div className="relative">
                  <Input
                    id="price"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0.01"
                    {...register('price', { valueAsNumber: true })}
                    placeholder="ej. 5.00"
                    className={`bg-white border-2 text-gray-900 pl-8 ${errors.price ? 'border-red-500' : 'border-black'
                      }`}
                  />
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">{currencySymbol}</span>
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
              placeholder={isGroup ? tCreate('descPlaceholderGroup') : tCreate('descPlaceholderIndividual')}
              rows={6}
              className={`bg-white border-2 text-gray-900 resize-none ${errors.description ? 'border-red-500' : 'border-black'
                }`}
            />
            {errors.description && (
              <p className="text-sm text-red-500">{errors.description.message}</p>
            )}
            <p className="text-sm text-gray-600">
              {isGroup ? tCreate('descHelperGroup') : tCreate('descHelperIndividual')}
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
                className="mt-1 border-2 border-gray-400 dark:border-gray-300 data-[state=checked]:bg-gold data-[state=checked]:border-gold"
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
                    className="text-gold hover:text-gold-light underline"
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

          {/* Actions */}
          <div className="pt-2 flex items-center justify-between gap-3">
            {/* Quota pill */}
            <QuotaPill />

            <Button
              type="submit"
              disabled={loading || isSubmitting}
              className="bg-gold text-black hover:bg-gold-light"
            >
              {loading || isSubmitting ? tCreate('publishWait') : tCreate('publish')}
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
          <div className="space-y-4 text-gray-700">
            <p>
              {tCreate('termsBody')}
            </p>
            <div className="pt-4">
              <Button
                onClick={() => setTermsDialogOpen(false)}
                className="w-full bg-gold text-black hover:bg-gold-light"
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
