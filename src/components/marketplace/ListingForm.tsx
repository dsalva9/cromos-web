'use client';

import { ModernCard, ModernCardContent } from '@/components/ui/modern-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  ImageUpload,
  uploadPendingListingPhotos,
  type ListingPhotoItem,
  type ListingPhotoRole,
  type UploadedListingImagePayload,
} from '@/components/marketplace/ImageUpload';
import type { DetectedSlabQr } from '@/lib/images/processImageBeforeUpload';
import { CreateListingForm } from '@/types/v1.6.0';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  getEditListingSchema,
  type EditListingFormData,
} from '@/lib/validations/marketplace.schemas';
import { useTranslations } from 'next-intl';
import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { useSupabaseClient, useUser } from '@/components/providers/SupabaseProvider';
import { ChevronDown, ChevronUp, Sparkles, ShieldCheck, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

export type ListingCondition =
  | 'MT'
  | 'NM'
  | 'EX'
  | 'GD'
  | 'LP'
  | 'PL'
  | 'PO'
  | 'GRADED';

export interface ListingCardAttributes {
  language?: string;
  finish?: string;
  slab_company?: string;
  slab_grade?: string;
}

export interface ListingImageInitialRow {
  id?: number | string;
  image_url: string;
  thumbnail_url?: string | null;
  role?: ListingPhotoRole | string | null;
  sort_order?: number;
}

export const EU_CONDITION_OPTIONS: ReadonlyArray<{
  code: ListingCondition;
  name: string;
  shortDesc: string;
  pillClass: string;
  activeClass: string;
}> = [
  {
    code: 'MT',
    name: 'Mint',
    shortDesc: 'Impecable',
    pillClass: 'border-emerald-500/60 text-emerald-700 dark:text-emerald-300',
    activeClass: 'bg-emerald-600 text-white border-black',
  },
  {
    code: 'NM',
    name: 'Near Mint',
    shortDesc: 'Casi nuevo',
    pillClass: 'border-green-500/60 text-green-700 dark:text-green-300',
    activeClass: 'bg-green-600 text-white border-black',
  },
  {
    code: 'EX',
    name: 'Excellent',
    shortDesc: 'Excelente',
    pillClass: 'border-lime-500/60 text-lime-700 dark:text-lime-300',
    activeClass: 'bg-lime-600 text-white border-black',
  },
  {
    code: 'GD',
    name: 'Good',
    shortDesc: 'Bueno',
    pillClass: 'border-amber-500/60 text-amber-700 dark:text-amber-300',
    activeClass: 'bg-amber-500 text-black border-black',
  },
  {
    code: 'LP',
    name: 'Light Played',
    shortDesc: 'Poco jugado',
    pillClass: 'border-orange-500/60 text-orange-700 dark:text-orange-300',
    activeClass: 'bg-orange-500 text-white border-black',
  },
  {
    code: 'PL',
    name: 'Played',
    shortDesc: 'Jugado',
    pillClass: 'border-red-400/60 text-red-700 dark:text-red-300',
    activeClass: 'bg-red-500 text-white border-black',
  },
  {
    code: 'PO',
    name: 'Poor',
    shortDesc: 'Desgastado',
    pillClass: 'border-rose-700/60 text-rose-800 dark:text-rose-300',
    activeClass: 'bg-rose-700 text-white border-black',
  },
  {
    code: 'GRADED',
    name: 'Graded',
    shortDesc: 'Slab certificado',
    pillClass: 'border-indigo-500/60 text-indigo-700 dark:text-indigo-300',
    activeClass: 'bg-indigo-600 text-white border-black',
  },
];

export const CARD_LANGUAGE_OPTIONS = [
  'ES',
  'EN',
  'JP',
  'PT',
  'FR',
  'DE',
  'IT',
  'KR',
  'ZH',
] as const;

export const CARD_FINISH_OPTIONS = [
  'Normal',
  'Holo',
  'Reverse Holo',
  'Foil',
  'Full Art',
  'Refractor',
  'Autógrafo',
  'Numerada',
] as const;

export const SLAB_COMPANY_OPTIONS = [
  'PSA',
  'CGC',
  'BGS',
  'PCA',
  'GRAAD',
  'AP',
  'ACE',
] as const;

function normalizeRole(role: string | null | undefined, index: number): ListingPhotoRole {
  if (role === 'front' || role === 'back' || role === 'detail' || role === 'slab_label') {
    return role;
  }
  return index === 0 ? 'front' : 'detail';
}

function isValidCondition(val: unknown): val is ListingCondition {
  return (
    typeof val === 'string' &&
    EU_CONDITION_OPTIONS.some((opt) => opt.code === val)
  );
}

interface EditListingFormInitialData {
  title: string;
  description: string;
  image_url: string;
  thumbnail_url?: string | null;
  collection_name?: string;
  sticker_number?: string;
  slot_variant?: string;
  page_number?: number | null;
  page_title?: string;
  global_number?: number | null;
  listing_type?: 'intercambio' | 'venta' | 'ambos';
  price?: number;
  condition?: ListingCondition | null;
  card_attributes?: ListingCardAttributes | null;
  images?: ListingImageInitialRow[];
}

export type ExtendedEditListingPayload = CreateListingForm & {
  condition?: ListingCondition | '';
  card_attributes?: ListingCardAttributes;
  images?: UploadedListingImagePayload[];
};

interface ListingFormProps {
  initialData: EditListingFormInitialData;
  onSubmit: (data: ExtendedEditListingPayload) => Promise<void>;
  loading?: boolean;
  currencySymbol?: string;
}

export function ListingForm({
  initialData,
  onSubmit,
  loading,
  currencySymbol = '€',
}: ListingFormProps) {
  const supabase = useSupabaseClient();
  const { user } = useUser();
  const params = useParams();
  const listingIdParam = typeof params?.id === 'string' ? params.id : null;

  const t = useTranslations('validations');
  const tCreate = useTranslations('createListing');
  const tr = useCallback(
    (key: string, fallback: string): string => {
      try {
        const translator = tCreate as unknown as {
          has?: (k: string) => boolean;
          (k: string): string;
        };
        if (typeof translator.has === 'function' && translator.has(key)) {
          return translator(key);
        }
      } catch {
        // Fallback below
      }
      return fallback;
    },
    [tCreate]
  );

  const schema = useMemo(() => getEditListingSchema(t as never), [t]);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<EditListingFormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: initialData.title || '',
      description: initialData.description || '',
      image_url: initialData.image_url || '',
      listing_type: initialData.listing_type || 'intercambio',
      price: initialData.price || undefined,
    },
    mode: 'onChange',
  });

  // Build initial multi-photo array from initialData.images or legacy image_url
  const [photos, setPhotos] = useState<ListingPhotoItem[]>(() => {
    if (initialData.images && initialData.images.length > 0) {
      return [...initialData.images]
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
        .map((img, idx) => ({
          id: `existing-${img.id ?? idx}`,
          role: normalizeRole(img.role, idx),
          previewUrl: img.image_url,
          uploadedUrl: img.image_url,
          uploadedThumbUrl: img.thumbnail_url ?? null,
        }));
    }
    if (initialData.image_url) {
      return [
        {
          id: 'existing-cover',
          role: 'front',
          previewUrl: initialData.image_url,
          uploadedUrl: initialData.image_url,
          uploadedThumbUrl: initialData.thumbnail_url ?? null,
        },
      ];
    }
    return [];
  });

  const [condition, setCondition] = useState<ListingCondition | null>(
    isValidCondition(initialData.condition) ? initialData.condition : null
  );
  const [cardAttributes, setCardAttributes] = useState<ListingCardAttributes>(
    () => ({
      language: initialData.card_attributes?.language || '',
      finish: initialData.card_attributes?.finish || '',
      slab_company: initialData.card_attributes?.slab_company || '',
      slab_grade: initialData.card_attributes?.slab_grade || '',
    })
  );
  const [showAttributes, setShowAttributes] = useState<boolean>(() => {
    const attrs = initialData.card_attributes;
    return Boolean(
      initialData.condition === 'GRADED' ||
        attrs?.language ||
        attrs?.finish ||
        attrs?.slab_company ||
        attrs?.slab_grade
    );
  });
  const [uploadingPhotos, setUploadingPhotos] = useState(false);

  // Track whether user already interacted so hydration fetch never clobbers user edits
  const userEditedPhotosRef = useRef(false);
  const userEditedConditionRef = useRef(false);
  const userEditedAttrsRef = useRef(false);

  // Hydrate listing_images + condition + card_attributes if edit/page.tsx didn't pass them yet
  useEffect(() => {
    const needsImages = initialData.images === undefined;
    const needsCondition = initialData.condition === undefined;
    const needsAttrs = initialData.card_attributes === undefined;

    if (!listingIdParam || (!needsImages && !needsCondition && !needsAttrs)) {
      return;
    }

    const numericId = parseInt(listingIdParam, 10);
    if (Number.isNaN(numericId)) return;

    let cancelled = false;

    void (async () => {
      try {
        const [imagesRes, listingRes] = await Promise.all([
          needsImages
            ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (supabase as any)
                .from('listing_images')
                .select('id, image_url, thumbnail_url, role, sort_order')
                .eq('listing_id', numericId)
                .order('sort_order', { ascending: true })
            : Promise.resolve({ data: null }),
          needsCondition || needsAttrs
            ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (supabase as any)
                .from('trade_listings')
                .select('condition, card_attributes, thumbnail_url')
                .eq('id', numericId)
                .maybeSingle()
            : Promise.resolve({ data: null }),
        ]);

        if (cancelled) return;

        const rows = (imagesRes?.data as ListingImageInitialRow[] | null) ?? null;
        if (rows && rows.length > 0 && !userEditedPhotosRef.current) {
          const hydratedPhotos: ListingPhotoItem[] = rows.map((img, idx) => ({
            id: `existing-${img.id ?? idx}`,
            role: normalizeRole(img.role, idx),
            previewUrl: img.image_url,
            uploadedUrl: img.image_url,
            uploadedThumbUrl: img.thumbnail_url ?? null,
          }));
          setPhotos(hydratedPhotos);
          setValue('image_url', hydratedPhotos[0]?.previewUrl || '', {
            shouldValidate: true,
          });
        } else if (
          listingRes?.data?.thumbnail_url &&
          !userEditedPhotosRef.current
        ) {
          setPhotos((prev) =>
            prev.length === 1 && !prev[0].uploadedThumbUrl
              ? [
                  {
                    ...prev[0],
                    uploadedThumbUrl: listingRes.data.thumbnail_url as string,
                  },
                ]
              : prev
          );
        }

        const meta = listingRes?.data as
          | {
              condition?: string | null;
              card_attributes?: ListingCardAttributes | null;
            }
          | null;

        if (meta) {
          if (needsCondition && !userEditedConditionRef.current && isValidCondition(meta.condition)) {
            setCondition(meta.condition);
            if (meta.condition === 'GRADED') {
              setShowAttributes(true);
            }
          }
          if (
            needsAttrs &&
            !userEditedAttrsRef.current &&
            meta.card_attributes &&
            typeof meta.card_attributes === 'object'
          ) {
            const hydratedAttrs: ListingCardAttributes = {
              language: meta.card_attributes.language || '',
              finish: meta.card_attributes.finish || '',
              slab_company: meta.card_attributes.slab_company || '',
              slab_grade: meta.card_attributes.slab_grade || '',
            };
            setCardAttributes(hydratedAttrs);
            if (
              hydratedAttrs.language ||
              hydratedAttrs.finish ||
              hydratedAttrs.slab_company ||
              hydratedAttrs.slab_grade
            ) {
              setShowAttributes(true);
            }
          }
        }
      } catch {
        // Safe no-op if listing_images migration hasn't been applied yet
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    listingIdParam,
    initialData.images,
    initialData.condition,
    initialData.card_attributes,
    supabase,
    setValue,
  ]);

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

  const handlePhotosChange = (nextPhotos: ListingPhotoItem[]) => {
    userEditedPhotosRef.current = true;
    setPhotos(nextPhotos);
    setValue('image_url', nextPhotos[0]?.previewUrl || '', {
      shouldValidate: true,
    });
  };

  const handleSlabQrDetected = (qr: DetectedSlabQr) => {
    if (!userEditedConditionRef.current || condition === null) {
      setCondition('GRADED');
    }
    setShowAttributes(true);
    setCardAttributes((prev) => ({
      ...prev,
      slab_company: prev.slab_company || qr.grader,
    }));
  };

  const handleSelectCondition = (next: ListingCondition | null) => {
    userEditedConditionRef.current = true;
    setCondition(next);
    if (next === 'GRADED') {
      setShowAttributes(true);
    }
  };

  const updateAttr = (key: keyof ListingCardAttributes, val: string) => {
    userEditedAttrsRef.current = true;
    setCardAttributes((prev) => ({ ...prev, [key]: val }));
  };

  const submitHandler = async (data: EditListingFormData) => {
    if (photos.length === 0) {
      toast.error('Añade al menos una imagen para tu anuncio');
      return;
    }

    try {
      setUploadingPhotos(true);
      const uploaded = await uploadPendingListingPhotos(
        supabase,
        user?.id ?? 'user',
        photos
      );

      // Build clean card_attributes object (omit empty keys; drop slab keys if not GRADED)
      const cleanedAttrs: ListingCardAttributes = {};
      if (cardAttributes.language?.trim()) {
        cleanedAttrs.language = cardAttributes.language.trim();
      }
      if (cardAttributes.finish?.trim()) {
        cleanedAttrs.finish = cardAttributes.finish.trim();
      }
      if (condition === 'GRADED') {
        if (cardAttributes.slab_company?.trim()) {
          cleanedAttrs.slab_company = cardAttributes.slab_company.trim();
        }
        if (cardAttributes.slab_grade?.trim()) {
          cleanedAttrs.slab_grade = cardAttributes.slab_grade.trim();
        }
      }

      const payload: ExtendedEditListingPayload = {
        title: data.title,
        description: data.description || '',
        sticker_number: initialData.sticker_number || '',
        collection_name: initialData.collection_name || '',
        image_url: uploaded.coverImageUrl || undefined,
        thumbnail_url: uploaded.coverThumbnailUrl || undefined,
        listing_type: data.listing_type || 'intercambio',
        price: data.price || undefined,
        // Empty string clears condition to NULL in update_trade_listing (#26)
        condition: condition ?? '',
        card_attributes: cleanedAttrs,
        images: uploaded.images,
      };

      await onSubmit(payload);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Error al subir las fotos del anuncio'
      );
    } finally {
      setUploadingPhotos(false);
    }
  };

  const isBusy = Boolean(loading || isSubmitting || uploadingPhotos);

  return (
    <form onSubmit={handleSubmit(submitHandler)} noValidate>
      <ModernCard>
        <ModernCardContent className="p-6 space-y-6">
          {/* Multi-Photo Deferred Image Upload */}
          <div className="space-y-2">
            <Label className="text-gray-900 dark:text-white font-bold">
              {tr('photosLabel', 'Fotos del Cromo (hasta 4)')}{' '}
              <span className="text-red-500">*</span>
            </Label>
            <ImageUpload
              photos={photos}
              onPhotosChange={handlePhotosChange}
              onSlabQrDetected={handleSlabQrDetected}
              disabled={isBusy}
            />
            {errors.image_url && (
              <p className="text-sm text-red-500">
                {errors.image_url.message as string}
              </p>
            )}
          </div>

          {/* Title */}
          <div className="space-y-2">
            <Label htmlFor="title" className="text-gray-900 dark:text-white font-bold">
              Título <span className="text-red-500">*</span>
            </Label>
            <Input
              id="title"
              aria-invalid={!!errors.title}
              {...register('title')}
              placeholder="ej. Messi Inter Miami 2024"
              className={`bg-white dark:bg-gray-900 border-2 text-gray-900 dark:text-white ${
                errors.title ? 'border-red-500' : 'border-black dark:border-gray-600'
              }`}
            />
            {errors.title && (
              <p className="text-sm text-red-500">
                {errors.title.message as string}
              </p>
            )}
          </div>

          {/* Read-only Cromo Details — mirrors the detail page "Detalles del Cromo" card */}
          {(initialData.collection_name ||
            initialData.sticker_number ||
            initialData.page_number ||
            initialData.global_number) && (
            <div className="rounded-lg bg-gray-50 dark:bg-gray-800 p-4 space-y-2 border border-gray-200 dark:border-gray-700">
              <h3 className="font-bold text-gray-900 dark:text-white mb-2 text-sm">
                Detalles del Cromo
              </h3>
              {initialData.collection_name && (
                <div className="text-sm text-gray-600 dark:text-gray-400">
                  <span className="font-bold text-gray-900 dark:text-white">
                    Colección:
                  </span>{' '}
                  {initialData.collection_name}
                </div>
              )}
              {(initialData.page_number || initialData.page_title) && (
                <div className="text-sm text-gray-600 dark:text-gray-400">
                  <span className="font-bold text-gray-900 dark:text-white">
                    Página:
                  </span>{' '}
                  {initialData.page_number && `${initialData.page_number}`}
                  {initialData.page_number && initialData.page_title && ' - '}
                  {initialData.page_title}
                </div>
              )}
              {(initialData.sticker_number || initialData.slot_variant) && (
                <div className="text-sm text-gray-600 dark:text-gray-400">
                  <span className="font-bold text-gray-900 dark:text-white">
                    Número de cromo:
                  </span>{' '}
                  #{initialData.sticker_number}
                  {initialData.slot_variant && initialData.slot_variant}
                </div>
              )}
              {initialData.global_number && (
                <div className="text-sm text-gray-600 dark:text-gray-400">
                  <span className="font-bold text-gray-900 dark:text-white">
                    Número global:
                  </span>{' '}
                  #{initialData.global_number}
                </div>
              )}
            </div>
          )}

          {/* Optional EU Condition Selector */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-gray-900 dark:text-white font-bold flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-gold" />
                {tr('conditionLabel', 'Estado (opcional · escala EU)')}
              </Label>
              {condition && (
                <button
                  type="button"
                  onClick={() => handleSelectCondition(null)}
                  className="text-xs font-semibold text-gray-500 hover:text-red-500 dark:text-gray-400 transition-colors"
                >
                  {tr('clearCondition', 'Sin especificar')}
                </button>
              )}
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-4 gap-2">
              {EU_CONDITION_OPTIONS.map((opt) => {
                const selected = condition === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() =>
                      handleSelectCondition(selected ? null : opt.code)
                    }
                    className={cn(
                      'px-2 py-2 rounded-lg border-2 text-left transition-all flex flex-col items-center justify-center text-center',
                      selected
                        ? `${opt.activeClass} shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]`
                        : `bg-white dark:bg-gray-900 ${opt.pillClass} hover:bg-gray-50 dark:hover:bg-gray-800`
                    )}
                  >
                    <span className="text-xs font-black tracking-wide">
                      {opt.code}
                    </span>
                    <span
                      className={cn(
                        'text-[10px] leading-tight mt-0.5 line-clamp-1',
                        selected
                          ? 'opacity-90'
                          : 'text-gray-500 dark:text-gray-400'
                      )}
                    >
                      {opt.name}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Optional Card Attributes Accordion (Language / Finish / Slab Grade) */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowAttributes((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white transition-colors"
              >
                {showAttributes ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
                {tr(
                  'cardAttributesToggle',
                  'Atributos de carta (idioma, acabado, slab · opcional)'
                )}
              </button>

              {showAttributes && (
                <div className="mt-3 p-4 rounded-xl bg-gray-50 dark:bg-gray-800/70 border border-gray-200 dark:border-gray-700 space-y-4">
                  {/* Language */}
                  <div className="space-y-1.5">
                    <Label className="text-xs font-bold text-gray-700 dark:text-gray-300">
                      {tr('attrLanguageLabel', 'Idioma')}
                    </Label>
                    <div className="flex flex-wrap gap-1.5">
                      {CARD_LANGUAGE_OPTIONS.map((lang) => {
                        const active = cardAttributes.language === lang;
                        return (
                          <button
                            key={lang}
                            type="button"
                            onClick={() =>
                              updateAttr('language', active ? '' : lang)
                            }
                            className={cn(
                              'px-2.5 py-1 rounded-md text-xs font-bold border transition-colors',
                              active
                                ? 'bg-gold text-black border-black'
                                : 'bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:border-black'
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
                      {tr('attrFinishLabel', 'Acabado / Variante')}
                    </Label>
                    <div className="flex flex-wrap gap-1.5">
                      {CARD_FINISH_OPTIONS.map((finish) => {
                        const active = cardAttributes.finish === finish;
                        return (
                          <button
                            key={finish}
                            type="button"
                            onClick={() =>
                              updateAttr('finish', active ? '' : finish)
                            }
                            className={cn(
                              'px-2.5 py-1 rounded-md text-xs font-bold border transition-colors',
                              active
                                ? 'bg-gold text-black border-black'
                                : 'bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:border-black'
                            )}
                          >
                            {finish}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Slab Grading Details (highlighted when GRADED is selected) */}
                  {condition === 'GRADED' && (
                    <div className="pt-2 border-t border-gray-200 dark:border-gray-700 space-y-3">
                      <div className="flex items-center gap-1.5 text-xs font-black text-indigo-700 dark:text-indigo-300">
                        <ShieldCheck className="h-4 w-4" />
                        {tr('attrSlabSection', 'Datos del Slab Certificado')}
                      </div>

                      <div className="space-y-1.5">
                        <Label className="text-xs font-bold text-gray-700 dark:text-gray-300">
                          {tr('attrSlabCompany', 'Empresa certificadora')}
                        </Label>
                        <div className="flex flex-wrap gap-1.5">
                          {SLAB_COMPANY_OPTIONS.map((company) => {
                            const active =
                              cardAttributes.slab_company === company;
                            return (
                              <button
                                key={company}
                                type="button"
                                onClick={() =>
                                  updateAttr(
                                    'slab_company',
                                    active ? '' : company
                                  )
                                }
                                className={cn(
                                  'px-2.5 py-1 rounded-md text-xs font-black border transition-colors',
                                  active
                                    ? 'bg-indigo-600 text-white border-black'
                                    : 'bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-600 hover:border-indigo-500'
                                )}
                              >
                                {company}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label
                          htmlFor="slab_grade"
                          className="text-xs font-bold text-gray-700 dark:text-gray-300"
                        >
                          {tr('attrSlabGrade', 'Nota / Grado')}
                        </Label>
                        <Input
                          id="slab_grade"
                          value={cardAttributes.slab_grade || ''}
                          onChange={(e) =>
                            updateAttr('slab_grade', e.target.value)
                          }
                          placeholder="ej. 10, 9.5, 9, Black Label 10"
                          maxLength={24}
                          className="bg-white dark:bg-gray-900 border-2 border-black dark:border-gray-600 text-gray-900 dark:text-white h-9 text-sm"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Listing Type - Exchange / Sale */}
          <div className="space-y-3">
            <Label className="text-gray-900 dark:text-white font-bold">
              Tipo de Anuncio <span className="text-red-500">*</span>
            </Label>
            <div className="grid grid-cols-2 gap-3">
              {/* Intercambio checkbox */}
              <button
                type="button"
                onClick={() => handleListingTypeChange(!isForExchange, isForSale)}
                className={`p-4 rounded-lg border-2 transition-all flex items-center gap-3 ${
                  isForExchange
                    ? 'border-gold bg-gold/10'
                    : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900'
                }`}
              >
                <span className="text-xl">🔄</span>
                <span
                  className={`text-sm font-semibold ${
                    isForExchange
                      ? 'text-amber-700 dark:text-gold'
                      : 'text-gray-700 dark:text-gray-300'
                  }`}
                >
                  Intercambio
                </span>
              </button>

              {/* Venta checkbox */}
              <button
                type="button"
                onClick={() => handleListingTypeChange(isForExchange, !isForSale)}
                className={`p-4 rounded-lg border-2 transition-all flex items-center gap-3 ${
                  isForSale
                    ? 'border-green-500 bg-green-50 dark:bg-green-950/30'
                    : 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900'
                }`}
              >
                <span className="text-xl">💰</span>
                <span
                  className={`text-sm font-semibold ${
                    isForSale
                      ? 'text-green-600 dark:text-green-400'
                      : 'text-gray-700 dark:text-gray-300'
                  }`}
                >
                  Venta
                </span>
              </button>
            </div>

            {/* Price input - visible when sale is selected */}
            {isForSale && (
              <div className="space-y-2">
                <Label
                  htmlFor="price"
                  className="text-gray-900 dark:text-white font-bold"
                >
                  Precio ({currencySymbol}) <span className="text-red-500">*</span>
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
                    className={`bg-white dark:bg-gray-900 border-2 text-gray-900 dark:text-white pl-8 ${
                      errors.price
                        ? 'border-red-500'
                        : 'border-black dark:border-gray-600'
                    }`}
                  />
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">
                    {currencySymbol}
                  </span>
                </div>
                {errors.price && (
                  <p className="text-sm text-red-500">
                    {errors.price.message as string}
                  </p>
                )}
              </div>
            )}

            {errors.listing_type && (
              <p className="text-sm text-red-500">
                {errors.listing_type.message as string}
              </p>
            )}
          </div>

          {/* Description */}
          <div className="space-y-2">
            <Label
              htmlFor="description"
              className="text-gray-900 dark:text-white font-bold"
            >
              Descripción
            </Label>
            <Textarea
              id="description"
              aria-invalid={!!errors.description}
              {...register('description')}
              placeholder="Describe el estado del cromo, si está nuevo, usado, etc."
              rows={4}
              className={`bg-white dark:bg-gray-900 border-2 text-gray-900 dark:text-white resize-none ${
                errors.description
                  ? 'border-red-500'
                  : 'border-black dark:border-gray-600'
              }`}
            />
            {errors.description && (
              <p className="text-sm text-red-500">
                {errors.description.message as string}
              </p>
            )}
          </div>

          {/* Submit */}
          <Button
            type="submit"
            disabled={isBusy}
            className="w-full bg-gold text-black hover:bg-gold-light font-black text-lg py-6 border-2 border-black"
          >
            {isBusy ? (
              <span className="inline-flex items-center gap-2">
                <Loader2 className="h-5 w-5 animate-spin" />
                {uploadingPhotos
                  ? tr('uploadingPhotos', 'Subiendo fotos...')
                  : 'Guardando...'}
              </span>
            ) : (
              'Guardar Cambios'
            )}
          </Button>
        </ModernCardContent>
      </ModernCard>
    </form>
  );
}
