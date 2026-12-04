'use client';
/* eslint-disable @next/next/no-img-element -- Admin slide editor previews arbitrary uploaded/external image URLs */

import { useState, useEffect, useRef, useMemo, type ChangeEvent } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import {
  Sparkles,
  Shield,
  RefreshCw,
  Lock,
  Star,
  Award,
  Check,
  Upload,
  Loader2,
  Image as ImageIcon,
  Plus,
  Trash2,
  Search,
  ChevronDown,
  ChevronUp,
  Layers,
  LayoutGrid,
  Wand2,
  X,
  BookTemplate,
} from 'lucide-react';
import type {
  SelfPromoCtaAction,
  SelfPromoHighlight,
  SelfPromoSlide,
  SelfPromoSlideType,
  TemplatePickerOption,
} from '@/types/selfPromo';

export interface PromoSlideEditModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  slide: SelfPromoSlide | null;
  sortOrder: number;
  onSave: (slide: SelfPromoSlide) => Promise<void> | void;
  uploadSlideImage: (file: File) => Promise<string>;
  loadTemplatesForPicker: () => Promise<TemplatePickerOption[]>;
  initialOpenTemplatePicker?: boolean;
}

const SLIDE_TYPE_OPTIONS: Array<{
  value: SelfPromoSlideType;
  label: string;
  description: string;
  icon: typeof Sparkles;
}> = [
  {
    value: 'hero',
    label: 'Hero',
    description: 'Portada con abanico de 3 imágenes',
    icon: Sparkles,
  },
  {
    value: 'features',
    label: 'Features',
    description: 'Lista de novedades con iconos',
    icon: Layers,
  },
  {
    value: 'template_spotlight',
    label: 'Colección',
    description: 'Destaca una plantilla 16:9',
    icon: LayoutGrid,
  },
  {
    value: 'custom',
    label: 'Personalizado',
    description: 'Anuncio libre o enlace',
    icon: Wand2,
  },
];

const CTA_ACTION_OPTIONS: Array<{
  value: SelfPromoCtaAction;
  label: string;
}> = [
  { value: 'next_slide', label: 'Siguiente slide' },
  { value: 'copy_template', label: 'Copiar colección (plantilla)' },
  { value: 'link', label: 'Abrir enlace / ruta' },
  { value: 'dismiss', label: 'Cerrar anuncio' },
];

const HIGHLIGHT_ICONS: Array<{
  value: string;
  label: string;
  icon: typeof Sparkles;
}> = [
  { value: 'sparkles', label: 'Destello', icon: Sparkles },
  { value: 'shield', label: 'Oficial', icon: Shield },
  { value: 'refresh', label: 'Sync', icon: RefreshCw },
  { value: 'lock', label: 'Privado', icon: Lock },
  { value: 'star', label: 'Estrella', icon: Star },
  { value: 'award', label: 'Premio', icon: Award },
  { value: 'check', label: 'Check', icon: Check },
];

const DARK_INPUT_CLASS =
  'bg-[#1F2937] border-zinc-700 text-white placeholder:text-zinc-500 focus-visible:ring-gold focus-visible:border-gold';

export function PromoSlideEditModal({
  open,
  onOpenChange,
  slide,
  sortOrder,
  onSave,
  uploadSlideImage,
  loadTemplatesForPicker,
  initialOpenTemplatePicker = false,
}: PromoSlideEditModalProps) {
  // Form fields
  const [slideType, setSlideType] = useState<SelfPromoSlideType>('template_spotlight');
  const [badgeText, setBadgeText] = useState('');
  const [metaPill, setMetaPill] = useState('');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [secondaryImageLeft, setSecondaryImageLeft] = useState('');
  const [secondaryImageRight, setSecondaryImageRight] = useState('');
  const [highlights, setHighlights] = useState<SelfPromoHighlight[]>([]);
  const [ctaText, setCtaText] = useState('');
  const [ctaAction, setCtaAction] = useState<SelfPromoCtaAction>('next_slide');
  const [ctaUrl, setCtaUrl] = useState('');
  const [templateId, setTemplateId] = useState<number | null>(null);
  const [secondaryCtaText, setSecondaryCtaText] = useState('');
  const [secondaryCtaUrl, setSecondaryCtaUrl] = useState('');

  // Template picker state
  const [templates, setTemplates] = useState<TemplatePickerOption[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [templatesLoaded, setTemplatesLoaded] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [ctaTemplateSearch, setCtaTemplateSearch] = useState('');
  const [ctaTemplateDropdownOpen, setCtaTemplateDropdownOpen] = useState(false);

  // Upload & saving state
  const [uploadingSlot, setUploadingSlot] = useState<'main' | 'left' | 'right' | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const mainFileInputRef = useRef<HTMLInputElement>(null);
  const leftFileInputRef = useRef<HTMLInputElement>(null);
  const rightFileInputRef = useRef<HTMLInputElement>(null);
  const isMountedRef = useRef(true);
  const templatesInFlightRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Initialize form whenever modal opens or slide changes
  useEffect(() => {
    if (!open) return;

    if (slide) {
      setSlideType(slide.slide_type);
      setBadgeText(slide.badge_text ?? '');
      setMetaPill(slide.meta_pill ?? '');
      setTitle(slide.title ?? '');
      setSubtitle(slide.subtitle ?? '');
      setImageUrl(slide.image_url ?? '');
      setSecondaryImageLeft(slide.secondary_images?.[0] ?? '');
      setSecondaryImageRight(slide.secondary_images?.[1] ?? '');
      setHighlights(
        Array.isArray(slide.highlights)
          ? slide.highlights.map((h) => ({
              icon: h.icon || 'sparkles',
              title: h.title || '',
              description: h.description || '',
            }))
          : []
      );
      setCtaText(slide.cta_text ?? '');
      setCtaAction(slide.cta_action ?? 'next_slide');
      setCtaUrl(slide.cta_url ?? '');
      setTemplateId(slide.template_id ?? null);
      setSecondaryCtaText(slide.secondary_cta_text ?? '');
      setSecondaryCtaUrl(slide.secondary_cta_url ?? '');
      setPickerOpen(false);
    } else {
      setSlideType('template_spotlight');
      setBadgeText('');
      setMetaPill('');
      setTitle('');
      setSubtitle('');
      setImageUrl('');
      setSecondaryImageLeft('');
      setSecondaryImageRight('');
      setHighlights([]);
      setCtaText('SIGUIENTE');
      setCtaAction('next_slide');
      setCtaUrl('');
      setTemplateId(null);
      setSecondaryCtaText('');
      setSecondaryCtaUrl('');
      setPickerOpen(initialOpenTemplatePicker);
    }

    setPickerSearch('');
    setCtaTemplateSearch('');
    setCtaTemplateDropdownOpen(false);
  }, [open, slide, initialOpenTemplatePicker]);

  // Lazy load templates when modal opens
  useEffect(() => {
    if (!open || templatesLoaded || templatesInFlightRef.current) return;
    templatesInFlightRef.current = true;
    setTemplatesLoading(true);
    loadTemplatesForPicker()
      .then((list) => {
        if (!isMountedRef.current) return;
        setTemplates(list);
        setTemplatesLoaded(true);
      })
      .catch((err) => {
        if (!isMountedRef.current) return;
        toast.error(
          err instanceof Error ? err.message : 'Error al cargar las plantillas existentes'
        );
      })
      .finally(() => {
        templatesInFlightRef.current = false;
        if (isMountedRef.current) {
          setTemplatesLoading(false);
        }
      });
  }, [open, templatesLoaded, loadTemplatesForPicker]);

  const filteredPickerTemplates = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        String(t.id).includes(q.replace('#', ''))
    );
  }, [templates, pickerSearch]);

  const filteredCtaTemplates = useMemo(() => {
    const q = ctaTemplateSearch.trim().toLowerCase();
    if (!q) return templates.slice(0, 40);
    return templates
      .filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          String(t.id).includes(q.replace('#', ''))
      )
      .slice(0, 40);
  }, [templates, ctaTemplateSearch]);

  const selectedCtaTemplate = useMemo(
    () => (templateId ? templates.find((t) => t.id === templateId) ?? null : null),
    [templates, templateId]
  );

  const handlePickTemplateQuickFill = (t: TemplatePickerOption) => {
    setSlideType('template_spotlight');
    setTitle(t.title);
    setSubtitle(t.description ?? '');
    setImageUrl(t.image_url ?? '');
    setTemplateId(t.id);
    setCtaText('COPIAR COLECCIÓN');
    setCtaAction('copy_template');
    setCtaUrl('');
    setSecondaryCtaText('Ver lista de cartas');
    setSecondaryCtaUrl(`/templates/${t.id}`);
    setBadgeText(t.is_featured ? 'OFICIAL' : 'DESTACADA');
    setMetaPill(t.total_slots && t.total_slots > 0 ? `${t.total_slots} cartas` : '');
    setPickerOpen(false);
    toast.success(`Plantilla #${t.id} aplicada al slide`);
  };

  const handleUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    slot: 'main' | 'left' | 'right'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      setUploadingSlot(slot);
      const url = await uploadSlideImage(file);
      if (slot === 'main') {
        setImageUrl(url);
      } else if (slot === 'left') {
        setSecondaryImageLeft(url);
      } else {
        setSecondaryImageRight(url);
      }
      toast.success('Imagen subida correctamente');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al subir la imagen');
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleAddHighlight = () => {
    setHighlights((prev) => [
      ...prev,
      { icon: 'sparkles', title: '', description: '' },
    ]);
  };

  const handleUpdateHighlight = (
    index: number,
    patch: Partial<SelfPromoHighlight>
  ) => {
    setHighlights((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...patch } : item))
    );
  };

  const handleRemoveHighlight = (index: number) => {
    setHighlights((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      toast.error('El título del slide es obligatorio');
      return;
    }

    if (
      ctaAction === 'copy_template' &&
      (!templateId || !Number.isInteger(templateId) || templateId <= 0)
    ) {
      toast.error('Selecciona una plantilla válida para la acción "Copiar colección"');
      return;
    }

    if (ctaAction === 'link' && !ctaUrl.trim()) {
      toast.error('Introduce una URL de destino para la acción "Abrir enlace"');
      return;
    }

    const cleanedSecondaryImages =
      slideType === 'hero'
        ? [secondaryImageLeft.trim(), secondaryImageRight.trim()].filter(Boolean)
        : [];

    const cleanedHighlights: SelfPromoHighlight[] = highlights
      .map((h) => {
        const cleanTitle = h.title.trim();
        const cleanDesc = (h.description ?? '').trim();
        return {
          icon: h.icon || 'sparkles',
          title: cleanTitle,
          ...(cleanDesc ? { description: cleanDesc } : {}),
        };
      })
      .filter((h) => h.title.length > 0);

    const nextSlide: SelfPromoSlide = {
      ...(slide?.id ? { id: slide.id } : {}),
      ...(slide?.campaign_id ? { campaign_id: slide.campaign_id } : {}),
      sort_order: slide ? slide.sort_order : sortOrder,
      slide_type: slideType,
      badge_text: badgeText.trim() || null,
      meta_pill: metaPill.trim() || null,
      title: trimmedTitle,
      subtitle: subtitle.trim() || null,
      image_url: imageUrl.trim() || null,
      secondary_images: cleanedSecondaryImages,
      highlights: cleanedHighlights,
      cta_text: ctaText.trim() || null,
      cta_action: ctaAction,
      cta_url: ctaAction === 'link' ? ctaUrl.trim() || null : null,
      template_id: ctaAction === 'copy_template' ? templateId : null,
      secondary_cta_text: secondaryCtaText.trim() || null,
      secondary_cta_url: secondaryCtaUrl.trim() || null,
    };

    try {
      setIsSaving(true);
      await onSave(nextSlide);
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar el slide');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-[#111827] border-zinc-800 text-white sm:max-w-[780px] p-0 overflow-hidden flex flex-col">
        <DialogHeader className="shrink-0 px-6 py-4 border-b border-zinc-800 bg-[#0F172A]/80">
          <DialogTitle className="text-lg font-bold text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-gold" />
            {slide ? 'Editar Slide' : 'Nuevo Slide'}
          </DialogTitle>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-6">
          {/* Quick-Fill from Existing Templates */}
          <div className="rounded-xl border border-gold/30 bg-[#1F2937]/70 overflow-hidden">
            <button
              type="button"
              onClick={() => setPickerOpen((prev) => !prev)}
              className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-zinc-800/60 transition-colors"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-gold/15 border border-gold/30 flex items-center justify-center text-gold">
                  <BookTemplate className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-white">
                    Elegir de Plantillas existentes
                  </div>
                  <div className="text-xs text-zinc-400">
                    Autorrellena título, portada, enlace y acción «Copiar colección» en 1 clic
                  </div>
                </div>
              </div>
              {pickerOpen ? (
                <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
              )}
            </button>

            {pickerOpen && (
              <div className="px-4 pb-4 pt-2 border-t border-zinc-800 space-y-3 bg-[#111827]/70">
                <div className="relative">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    placeholder="Buscar plantilla por título o #ID (ej. Pokémon, 156, Mundial)..."
                    className={`pl-9 h-9 text-sm ${DARK_INPUT_CLASS}`}
                  />
                </div>

                {templatesLoading ? (
                  <div className="flex items-center justify-center py-6 text-zinc-400 text-sm gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-gold" />
                    Cargando plantillas disponibles...
                  </div>
                ) : filteredPickerTemplates.length === 0 ? (
                  <div className="text-center py-5 text-xs text-zinc-500">
                    No se encontraron plantillas que coincidan con «{pickerSearch}».
                  </div>
                ) : (
                  <div className="max-h-56 overflow-y-auto divide-y divide-zinc-800/80 rounded-lg border border-zinc-800 bg-[#1F2937]/60">
                    {filteredPickerTemplates.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handlePickTemplateQuickFill(t)}
                        className="w-full px-3 py-2.5 flex items-center gap-3 text-left hover:bg-zinc-800 transition-colors"
                      >
                        <div className="w-12 h-9 rounded-md bg-zinc-900 border border-zinc-700 overflow-hidden shrink-0 flex items-center justify-center">
                          {t.image_url ? (
                            <img
                              src={t.image_url}
                              alt={t.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImageIcon className="w-4 h-4 text-zinc-600" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono text-zinc-400">#{t.id}</span>
                            <span className="text-sm font-medium text-white truncate">
                              {t.title}
                            </span>
                            {t.is_featured && (
                              <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase rounded bg-gold/20 text-gold border border-gold/30 shrink-0">
                                OFICIAL
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-zinc-400 truncate mt-0.5">
                            {t.total_slots ? `${t.total_slots} cartas · ` : ''}
                            {t.description || 'Sin descripción'}
                          </div>
                        </div>
                        <span className="text-xs font-semibold text-gold shrink-0">
                          Usar →
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Slide Type */}
          <div className="space-y-2">
            <Label className="text-zinc-200">Tipo de slide</Label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {SLIDE_TYPE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = slideType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSlideType(opt.value)}
                    className={`p-3 rounded-lg border text-left transition-all ${
                      active
                        ? 'border-gold bg-gold/10 text-white'
                        : 'border-zinc-800 bg-[#1F2937]/60 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-semibold text-xs mb-1">
                      <Icon className={`w-3.5 h-3.5 ${active ? 'text-gold' : 'text-zinc-400'}`} />
                      {opt.label}
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-snug">{opt.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Badge & Meta Pill */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="promo-badge" className="text-zinc-200">
                Badge superior
              </Label>
              <Input
                id="promo-badge"
                value={badgeText}
                onChange={(e) => setBadgeText(e.target.value)}
                placeholder="Ej: OFICIAL · 30.º ANIVERSARIO"
                className={DARK_INPUT_CLASS}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="promo-meta" className="text-zinc-200">
                Etiqueta meta
              </Label>
              <Input
                id="promo-meta"
                value={metaPill}
                onChange={(e) => setMetaPill(e.target.value)}
                placeholder="Ej: 161 cartas · 75 especiales"
                className={DARK_INPUT_CLASS}
              />
            </div>
          </div>

          {/* Title & Subtitle */}
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="promo-title" className="text-zinc-200">
                Título <span className="text-red-400">*</span>
              </Label>
              <Input
                id="promo-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej: ¡Llega Pokémon TCG y nuevas Plantillas Oficiales!"
                className={DARK_INPUT_CLASS}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="promo-subtitle" className="text-zinc-200">
                Subtítulo / Descripción
              </Label>
              <Textarea
                id="promo-subtitle"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Descripción breve que aparece debajo del título..."
                rows={3}
                className={`${DARK_INPUT_CLASS} resize-y`}
              />
            </div>
          </div>

          {/* Main Image */}
          <div className="space-y-2">
            <Label htmlFor="promo-image-url" className="text-zinc-200">
              Imagen principal
            </Label>
            <div className="flex flex-col sm:flex-row gap-3 items-start">
              <div className="w-28 h-20 rounded-lg border border-zinc-700 bg-[#1F2937] overflow-hidden shrink-0 flex items-center justify-center relative">
                {imageUrl ? (
                  <>
                    <img
                      src={imageUrl}
                      alt="Vista previa"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setImageUrl('')}
                      className="absolute top-1 right-1 p-0.5 rounded-full bg-black/75 text-white hover:bg-red-600 transition-colors"
                      title="Quitar imagen"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </>
                ) : (
                  <ImageIcon className="w-6 h-6 text-zinc-600" />
                )}
              </div>

              <div className="flex-1 w-full space-y-2">
                <div className="flex gap-2">
                  <Input
                    id="promo-image-url"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://... (o sube una imagen)"
                    className={`flex-1 ${DARK_INPUT_CLASS}`}
                  />
                  <input
                    ref={mainFileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => handleUpload(e, 'main')}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    disabled={uploadingSlot !== null}
                    onClick={() => mainFileInputRef.current?.click()}
                    className="border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-white font-semibold normal-case shrink-0"
                  >
                    {uploadingSlot === 'main' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Upload className="w-4 h-4" />
                    )}
                    Subir imagen
                  </Button>
                </div>
                <p className="text-[11px] text-zinc-500">
                  JPG, PNG o WebP (máx. 5 MB). Se sube al bucket público{' '}
                  <code className="text-zinc-400">promo-images</code>.
                </p>
              </div>
            </div>
          </div>

          {/* Secondary Images for Hero Fan */}
          {slideType === 'hero' && (
            <div className="p-4 rounded-xl border border-zinc-800 bg-[#1F2937]/50 space-y-3">
              <div>
                <Label className="text-zinc-200">
                  Imágenes secundarias del abanico (Hero)
                </Label>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Opcional: 2 portadas laterales que aparecen inclinadas detrás de la imagen principal.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Left Fan Image */}
                <div className="space-y-1.5">
                  <Label className="text-xs text-zinc-400">Portada izquierda</Label>
                  <div className="flex items-center gap-2">
                    {secondaryImageLeft && (
                      <div className="w-10 h-10 rounded border border-zinc-700 overflow-hidden shrink-0">
                        <img
                          src={secondaryImageLeft}
                          alt="Izquierda"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <Input
                      value={secondaryImageLeft}
                      onChange={(e) => setSecondaryImageLeft(e.target.value)}
                      placeholder="URL imagen izquierda..."
                      className={`h-9 text-xs ${DARK_INPUT_CLASS}`}
                    />
                    <input
                      ref={leftFileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => handleUpload(e, 'left')}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingSlot !== null}
                      onClick={() => leftFileInputRef.current?.click()}
                      className="h-9 px-2.5 rounded-md bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 flex items-center justify-center shrink-0 disabled:opacity-50"
                      title="Subir imagen izquierda"
                    >
                      {uploadingSlot === 'left' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Right Fan Image */}
                <div className="space-y-1.5">
                  <Label className="text-xs text-zinc-400">Portada derecha</Label>
                  <div className="flex items-center gap-2">
                    {secondaryImageRight && (
                      <div className="w-10 h-10 rounded border border-zinc-700 overflow-hidden shrink-0">
                        <img
                          src={secondaryImageRight}
                          alt="Derecha"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <Input
                      value={secondaryImageRight}
                      onChange={(e) => setSecondaryImageRight(e.target.value)}
                      placeholder="URL imagen derecha..."
                      className={`h-9 text-xs ${DARK_INPUT_CLASS}`}
                    />
                    <input
                      ref={rightFileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => handleUpload(e, 'right')}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingSlot !== null}
                      onClick={() => rightFileInputRef.current?.click()}
                      className="h-9 px-2.5 rounded-md bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 flex items-center justify-center shrink-0 disabled:opacity-50"
                      title="Subir imagen derecha"
                    >
                      {uploadingSlot === 'right' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Highlights / Key Points */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-zinc-200">Highlights / Puntos clave</Label>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {slideType === 'features'
                    ? 'Se muestran como tarjetas con icono, título y descripción.'
                    : 'Se muestran como chips destacados debajo de la descripción.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddHighlight}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs font-semibold text-gold transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Añadir punto
              </button>
            </div>

            {highlights.length === 0 ? (
              <div className="text-xs text-zinc-500 border border-dashed border-zinc-800 rounded-lg p-3 text-center">
                Sin puntos clave. Haz clic en «+ Añadir punto» para añadir chips o tarjetas de ventajas.
              </div>
            ) : (
              <div className="space-y-2.5">
                {highlights.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-lg border border-zinc-800 bg-[#1F2937]/60 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1 flex-wrap">
                        {HIGHLIGHT_ICONS.map((iconOpt) => {
                          const IconComp = iconOpt.icon;
                          const isSelected = (item.icon || 'sparkles') === iconOpt.value;
                          return (
                            <button
                              key={iconOpt.value}
                              type="button"
                              onClick={() =>
                                handleUpdateHighlight(idx, { icon: iconOpt.value })
                              }
                              title={iconOpt.label}
                              className={`p-1.5 rounded-md border transition-colors ${
                                isSelected
                                  ? 'bg-gold/20 border-gold text-gold'
                                  : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
                              }`}
                            >
                              <IconComp className="w-3.5 h-3.5" />
                            </button>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveHighlight(idx)}
                        className="p-1.5 text-zinc-400 hover:text-red-400 hover:bg-red-500/10 rounded-md transition-colors"
                        title="Eliminar punto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-2">
                      <Input
                        value={item.title}
                        onChange={(e) =>
                          handleUpdateHighlight(idx, { title: e.target.value })
                        }
                        placeholder="Título del punto clave (ej: Sello Oficial verificado)"
                        className={`h-9 text-xs ${DARK_INPUT_CLASS}`}
                      />
                      <Input
                        value={item.description ?? ''}
                        onChange={(e) =>
                          handleUpdateHighlight(idx, { description: e.target.value })
                        }
                        placeholder={
                          slideType === 'features'
                            ? 'Descripción de la característica...'
                            : 'Descripción opcional (usada en tipo Features)...'
                        }
                        className={`h-9 text-xs ${DARK_INPUT_CLASS}`}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Primary CTA */}
          <div className="p-4 rounded-xl border border-zinc-800 bg-[#1F2937]/50 space-y-4">
            <Label className="text-zinc-200 font-semibold block">
              Botón principal (CTA)
            </Label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="promo-cta-text" className="text-xs text-zinc-400">
                  Texto del botón
                </Label>
                <Input
                  id="promo-cta-text"
                  value={ctaText}
                  onChange={(e) => setCtaText(e.target.value)}
                  placeholder="Ej: COPIAR COLECCIÓN"
                  className={DARK_INPUT_CLASS}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="promo-cta-action" className="text-xs text-zinc-400">
                  Acción al pulsar
                </Label>
                <select
                  id="promo-cta-action"
                  value={ctaAction}
                  onChange={(e) => setCtaAction(e.target.value as SelfPromoCtaAction)}
                  className="flex h-10 w-full rounded-md border border-zinc-700 bg-[#1F2937] px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-gold focus:border-gold"
                >
                  {CTA_ACTION_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value} className="bg-[#111827] text-white">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {ctaAction === 'copy_template' && (
              <div className="space-y-2">
                <Label className="text-xs text-zinc-400">
                  Plantilla a copiar <span className="text-red-400">*</span>
                </Label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <button
                      type="button"
                      onClick={() => setCtaTemplateDropdownOpen((prev) => !prev)}
                      className="w-full h-10 px-3 rounded-md border border-zinc-700 bg-[#1F2937] text-sm text-left flex items-center justify-between text-white hover:border-zinc-600"
                    >
                      <span className="truncate">
                        {selectedCtaTemplate
                          ? `#${selectedCtaTemplate.id} — ${selectedCtaTemplate.title}`
                          : templateId
                            ? `Plantilla #${templateId}`
                            : 'Seleccionar plantilla...'}
                      </span>
                      <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0 ml-2" />
                    </button>

                    {ctaTemplateDropdownOpen && (
                      <div className="mt-1.5 rounded-lg border border-zinc-700 bg-[#111827] shadow-xl overflow-hidden">
                        <div className="p-2 border-b border-zinc-800">
                          <Input
                            value={ctaTemplateSearch}
                            onChange={(e) => setCtaTemplateSearch(e.target.value)}
                            placeholder="Filtrar plantilla..."
                            className={`h-8 text-xs ${DARK_INPUT_CLASS}`}
                          />
                        </div>
                        <div className="max-h-44 overflow-y-auto divide-y divide-zinc-800/70">
                          {filteredCtaTemplates.map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => {
                                setTemplateId(t.id);
                                setCtaTemplateDropdownOpen(false);
                              }}
                              className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between hover:bg-zinc-800 ${
                                templateId === t.id ? 'bg-gold/15 text-gold' : 'text-zinc-200'
                              }`}
                            >
                              <span className="truncate">
                                <span className="font-mono text-zinc-400 mr-1.5">#{t.id}</span>
                                {t.title}
                              </span>
                              {t.is_featured && (
                                <span className="text-[10px] font-bold text-gold ml-2 shrink-0">
                                  OFICIAL
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <Input
                    type="number"
                    min={1}
                    step={1}
                    value={templateId ?? ''}
                    onChange={(e) => {
                      const val = e.target.value.trim();
                      if (!val) {
                        setTemplateId(null);
                        return;
                      }
                      const parsed = Number.parseInt(val, 10);
                      setTemplateId(Number.isFinite(parsed) && parsed > 0 ? parsed : null);
                    }}
                    placeholder="ID #"
                    className={`sm:w-28 ${DARK_INPUT_CLASS}`}
                    title="ID numérico de la plantilla"
                  />
                </div>
              </div>
            )}

            {ctaAction === 'link' && (
              <div className="space-y-1.5">
                <Label htmlFor="promo-cta-url" className="text-xs text-zinc-400">
                  URL de destino <span className="text-red-400">*</span>
                </Label>
                <Input
                  id="promo-cta-url"
                  value={ctaUrl}
                  onChange={(e) => setCtaUrl(e.target.value)}
                  placeholder="/templates o https://..."
                  className={DARK_INPUT_CLASS}
                />
              </div>
            )}
          </div>

          {/* Secondary CTA */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="promo-secondary-text" className="text-zinc-200 text-xs">
                Enlace secundario — Texto (opcional)
              </Label>
              <Input
                id="promo-secondary-text"
                value={secondaryCtaText}
                onChange={(e) => setSecondaryCtaText(e.target.value)}
                placeholder="Ej: Ver lista de cartas"
                className={DARK_INPUT_CLASS}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="promo-secondary-url" className="text-zinc-200 text-xs">
                Enlace secundario — URL (opcional)
              </Label>
              <Input
                id="promo-secondary-url"
                value={secondaryCtaUrl}
                onChange={(e) => setSecondaryCtaUrl(e.target.value)}
                placeholder="Ej: /templates/156"
                className={DARK_INPUT_CLASS}
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 px-6 py-4 border-t border-zinc-800 bg-[#0F172A]/80 flex items-center justify-end gap-3">
          <Button
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={isSaving || uploadingSlot !== null}
            className="text-zinc-300 hover:text-white hover:bg-zinc-800 normal-case font-medium"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={isSaving || uploadingSlot !== null}
            className="bg-gold hover:bg-gold/90 text-black font-bold border-black normal-case"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Guardando...
              </>
            ) : slide ? (
              'Guardar cambios'
            ) : (
              'Añadir slide'
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
