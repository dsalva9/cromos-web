'use client';
/* eslint-disable @next/next/no-img-element -- Admin live preview renders arbitrary uploaded/external slide image URLs */

import { useState, useEffect, useMemo } from 'react';
import Link from '@/components/ui/link';
import { toast } from 'sonner';
import {
  Sparkles,
  Megaphone,
  PowerOff,
  Lock,
  Plus,
  Trash2,
  Pencil,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  Eye,
  Layers,
  MousePointerClick,
  Copy,
  XCircle,
  Monitor,
  Smartphone,
  ChevronLeft,
  ChevronRight,
  Check,
  Shield,
  RefreshCw,
  Star,
  Award,
  ExternalLink,
  ArrowRight,
  Loader2,
  X,
  BookTemplate,
  AlertTriangle,
  CheckCircle2,
  Image as ImageIcon,
  Save,
} from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { useAdminPromotions } from '@/hooks/admin/useAdminPromotions';
import { PromoSlideEditModal } from '@/components/admin/PromoSlideEditModal';
import type {
  InterstitialMode,
  SelfPromoCampaign,
  SelfPromoSlide,
  SelfPromoSlideType,
} from '@/types/selfPromo';

const COUNTDOWN_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: '0s (Instantáneo)' },
  { value: 2, label: '2s' },
  { value: 3, label: '3s' },
  { value: 5, label: '5s' },
];

const MAX_VIEWS_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 1, label: '1x' },
  { value: 2, label: '2x' },
  { value: 3, label: '3x' },
  { value: 5, label: '5x' },
];

const SLIDE_TYPE_BADGE: Record<
  SelfPromoSlideType,
  { label: string; className: string }
> = {
  hero: {
    label: 'Hero',
    className: 'bg-purple-500/20 text-purple-300 border border-purple-500/30',
  },
  features: {
    label: 'Features',
    className: 'bg-sky-500/20 text-sky-300 border border-sky-500/30',
  },
  template_spotlight: {
    label: 'Colección',
    className: 'bg-amber-500/20 text-amber-300 border border-amber-500/30',
  },
  custom: {
    label: 'Personalizado',
    className: 'bg-zinc-700/70 text-zinc-300 border border-zinc-600',
  },
};

function renderHighlightIcon(iconName?: string, className = 'w-3.5 h-3.5') {
  switch (iconName) {
    case 'shield':
      return <Shield className={className} />;
    case 'refresh':
      return <RefreshCw className={className} />;
    case 'lock':
      return <Lock className={className} />;
    case 'star':
      return <Star className={className} />;
    case 'award':
      return <Award className={className} />;
    case 'check':
      return <Check className={className} />;
    case 'sparkles':
    default:
      return <Sparkles className={className} />;
  }
}

function getFeatureIconAccent(iconName?: string): string {
  switch (iconName) {
    case 'shield':
      return 'bg-amber-100 text-amber-700 border-amber-200';
    case 'lock':
      return 'bg-indigo-100 text-indigo-700 border-indigo-200';
    case 'refresh':
      return 'bg-emerald-100 text-emerald-700 border-emerald-200';
    case 'star':
      return 'bg-yellow-100 text-yellow-700 border-yellow-200';
    case 'award':
      return 'bg-orange-100 text-orange-700 border-orange-200';
    case 'check':
      return 'bg-green-100 text-green-700 border-green-200';
    case 'sparkles':
    default:
      return 'bg-amber-100 text-amber-700 border-amber-200';
  }
}

function getCtaBadgeLabel(slide: SelfPromoSlide): {
  label: string;
  className: string;
} {
  switch (slide.cta_action) {
    case 'copy_template':
      return {
        label: slide.template_id
          ? `Copiar colección #${slide.template_id}`
          : 'Copiar colección',
        className: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30',
      };
    case 'link':
      return {
        label: slide.cta_url ? `Enlace: ${slide.cta_url}` : 'Enlace',
        className: 'bg-blue-500/15 text-blue-300 border border-blue-500/30',
      };
    case 'dismiss':
      return {
        label: 'Cerrar modal',
        className: 'bg-zinc-800 text-zinc-300 border border-zinc-700',
      };
    case 'next_slide':
    default:
      return {
        label: 'Siguiente slide',
        className: 'bg-zinc-800 text-zinc-300 border border-zinc-700',
      };
  }
}

function getDefaultCtaText(slide: SelfPromoSlide): string {
  if (slide.cta_text && slide.cta_text.trim()) return slide.cta_text;
  switch (slide.cta_action) {
    case 'copy_template':
      return 'COPIAR COLECCIÓN';
    case 'link':
      return 'VER MÁS';
    case 'dismiss':
      return 'ENTENDIDO';
    case 'next_slide':
    default:
      return 'SIGUIENTE';
  }
}

interface LiveOptionAPreviewProps {
  campaign: SelfPromoCampaign;
  slides: SelfPromoSlide[];
  activeIndex: number;
  onSelectIndex: (index: number) => void;
  viewport: 'desktop' | 'mobile';
  onViewportChange: (viewport: 'desktop' | 'mobile') => void;
}

function LiveOptionAPreview({
  campaign,
  slides,
  activeIndex,
  onSelectIndex,
  viewport,
  onViewportChange,
}: LiveOptionAPreviewProps) {
  const total = slides.length;
  const safeIndex = total > 0 ? Math.min(Math.max(activeIndex, 0), total - 1) : 0;
  const slide = total > 0 ? slides[safeIndex] : null;
  const isMobile = viewport === 'mobile';

  const handlePrev = () => {
    if (total <= 1) return;
    onSelectIndex(safeIndex > 0 ? safeIndex - 1 : total - 1);
  };

  const handleNext = () => {
    if (total <= 1) return;
    onSelectIndex(safeIndex < total - 1 ? safeIndex + 1 : 0);
  };

  return (
    <div className="rounded-xl border border-zinc-800 bg-[#111827] overflow-hidden flex flex-col">
      {/* Preview Header */}
      <div className="px-4 py-3 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-2 bg-[#0F172A]/80">
        <div className="flex items-center gap-2">
          <Eye className="w-4 h-4 text-gold" />
          <span className="text-sm font-bold text-white">Vista Previa en Vivo</span>
          {total > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-gold/15 text-gold border border-gold/30">
              Slide {safeIndex + 1} de {total}
            </span>
          )}
        </div>

        {/* Desktop / Mobile toggle */}
        <div className="inline-flex items-center rounded-lg bg-[#1F2937] p-0.5 border border-zinc-700">
          <button
            type="button"
            onClick={() => onViewportChange('desktop')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
              !isMobile
                ? 'bg-gold text-black shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            Desktop
          </button>
          <button
            type="button"
            onClick={() => onViewportChange('mobile')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
              isMobile
                ? 'bg-gold text-black shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            Mobile
          </button>
        </div>
      </div>

      {/* Stage Backdrop */}
      <div className="relative p-4 sm:p-6 bg-gradient-to-br from-[#0B1120] via-[#131C2E] to-[#0B1120] flex items-center justify-center min-h-[470px]">
        {/* Decorative subtle blurred app grid behind modal */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, rgba(255,192,0,0.22), transparent 45%), radial-gradient(circle at 80% 80%, rgba(59,130,246,0.18), transparent 45%)',
          }}
        />

        {!slide ? (
          <div className="relative z-10 text-center py-12 px-6 rounded-xl border border-dashed border-zinc-700 bg-zinc-900/60 max-w-xs">
            <Sparkles className="w-8 h-8 text-zinc-500 mx-auto mb-2" />
            <p className="text-sm font-medium text-zinc-300">Sin slides para previsualizar</p>
            <p className="text-xs text-zinc-500 mt-1">
              Añade tu primer slide a la izquierda para ver la tarjeta Spotlight en vivo.
            </p>
          </div>
        ) : (
          <div className="relative z-10 w-full flex items-center justify-center gap-2 sm:gap-3">
            {/* Left Carousel Arrow */}
            {total > 1 && (
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Slide anterior"
                className="w-8 h-8 rounded-full bg-white/95 hover:bg-gold text-black border-2 border-black shadow-md flex items-center justify-center shrink-0 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}

            {/* Option A Spotlight Card */}
            <div
              className={`transition-all duration-200 ${
                isMobile
                  ? 'w-[282px] rounded-[28px] p-2 bg-zinc-950 border-2 border-zinc-700 shadow-2xl'
                  : 'w-full max-w-[390px]'
              }`}
            >
              {isMobile && (
                <div className="w-16 h-1.5 rounded-full bg-zinc-700 mx-auto mb-2 mt-0.5" />
              )}

              <div className="bg-white text-gray-900 rounded-2xl border-2 border-black shadow-[0_14px_36px_rgba(0,0,0,0.45)] overflow-hidden flex flex-col">
                {/* Top Gold Brand Bar */}
                <div className="h-1.5 w-full bg-[#FFC000]" />

                <div className={`${isMobile ? 'p-3.5' : 'p-4'} space-y-3`}>
                  {/* Segmented Progress Bar */}
                  {total > 1 && (
                    <div className="flex items-center gap-1">
                      {slides.map((_, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => onSelectIndex(idx)}
                          aria-label={`Ir al slide ${idx + 1}`}
                          className={`h-1 flex-1 rounded-full transition-all ${
                            idx <= safeIndex ? 'bg-[#FFC000]' : 'bg-gray-200 hover:bg-gray-300'
                          }`}
                        />
                      ))}
                    </div>
                  )}

                  {/* Top Pill + Close/Countdown */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      {slide.badge_text ? (
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide border truncate max-w-full ${
                            slide.slide_type === 'features' ||
                            slide.badge_text.toUpperCase().includes('OFICIAL')
                              ? 'bg-[#FFC000] text-black border-black'
                              : 'bg-amber-50 text-amber-900 border-amber-300'
                          }`}
                        >
                          {slide.badge_text.toUpperCase().includes('OFICIAL') ? (
                            <Shield className="w-3 h-3 shrink-0" />
                          ) : (
                            <Sparkles className="w-3 h-3 shrink-0 text-amber-600" />
                          )}
                          <span className="truncate">{slide.badge_text}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-gray-100 text-gray-700 border border-gray-200">
                          NOVEDADES
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] font-semibold text-gray-400">
                        {safeIndex + 1}/{total}
                      </span>
                      {campaign.countdown_seconds > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-900 text-[#FFC000] text-[10px] font-black">
                          {campaign.countdown_seconds}s · ✕
                        </span>
                      ) : (
                        <span className="w-6 h-6 rounded-full border border-gray-300 bg-white text-gray-700 flex items-center justify-center text-xs font-bold">
                          <X className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Slide Type Specific Visual Stage */}
                  {slide.slide_type === 'hero' &&
                    (slide.secondary_images?.length ? (
                      <div className="relative rounded-xl bg-gradient-to-br from-[#FFF9DF] via-[#FFEA9F] to-[#FFD84A] border border-amber-300/80 px-3 pt-7 pb-3 overflow-hidden">
                        {slide.meta_pill && (
                          <span className="absolute top-2 right-2 z-20 px-2 py-0.5 rounded-full bg-black/90 text-[#FFC000] text-[9px] font-black uppercase tracking-wider">
                            {slide.meta_pill}
                          </span>
                        )}
                        <div className="relative flex items-center justify-center h-[112px]">
                          {slide.secondary_images?.[0] && (
                            <div className="w-[38%] h-[78%] -mr-5 rounded-lg overflow-hidden border-2 border-white shadow-md -rotate-6 bg-white shrink-0">
                              <img
                                src={slide.secondary_images[0]}
                                alt="Portada izquierda"
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}
                          <div className="relative z-10 w-[52%] h-full rounded-xl overflow-hidden border-2 border-white shadow-xl bg-white flex items-center justify-center shrink-0">
                            {slide.image_url ? (
                              <img
                                src={slide.image_url}
                                alt={slide.title}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <Sparkles className="w-8 h-8 text-amber-500" />
                            )}
                          </div>
                          {slide.secondary_images?.[1] && (
                            <div className="w-[38%] h-[78%] -ml-5 rounded-lg overflow-hidden border-2 border-white shadow-md rotate-6 bg-white shrink-0">
                              <img
                                src={slide.secondary_images[1]}
                                alt="Portada derecha"
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="relative aspect-[1200/630] w-full rounded-xl overflow-hidden border-2 border-black bg-[#FFF8E1] flex items-center justify-center">
                        {slide.image_url ? (
                          <img
                            src={slide.image_url}
                            alt={slide.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Sparkles className="w-8 h-8 text-amber-500" />
                        )}
                        {slide.meta_pill && (
                          <span className="absolute top-2 right-2 z-20 px-2 py-0.5 rounded-full bg-black/90 text-[#FFC000] text-[9px] font-black uppercase tracking-wider">
                            {slide.meta_pill}
                          </span>
                        )}
                      </div>
                    ))}

                  {(slide.slide_type === 'template_spotlight' ||
                    (slide.slide_type === 'custom' && slide.image_url)) && (
                    <div className="relative aspect-[16/9] w-full rounded-xl overflow-hidden border border-gray-200 bg-gradient-to-br from-amber-50 to-gray-100 flex items-center justify-center">
                      {slide.image_url ? (
                        <img
                          src={slide.image_url}
                          alt={slide.title}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <div className="flex flex-col items-center text-gray-400">
                          <ImageIcon className="w-8 h-8 mb-1" />
                          <span className="text-[10px]">Sin portada</span>
                        </div>
                      )}
                      {slide.badge_text?.toUpperCase().includes('OFICIAL') && (
                        <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FFC000] text-black border border-black text-[9px] font-black uppercase shadow-sm">
                          <CheckCircle2 className="w-2.5 h-2.5" />
                          OFICIAL
                        </span>
                      )}
                      {slide.meta_pill && (
                        <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-black/85 text-white text-[9px] font-bold">
                          {slide.meta_pill}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Title & Subtitle */}
                  <div className="space-y-1">
                    <h4
                      className={`font-black text-gray-900 leading-tight tracking-tight ${
                        isMobile ? 'text-base' : 'text-lg'
                      }`}
                    >
                      {slide.title || 'Título del slide'}
                    </h4>
                    {slide.subtitle && (
                      <p
                        className={`text-gray-600 leading-snug ${
                          isMobile ? 'text-[11px] line-clamp-3' : 'text-xs line-clamp-3'
                        }`}
                      >
                        {slide.subtitle}
                      </p>
                    )}
                  </div>

                  {/* Features Icon Cards */}
                  {slide.slide_type === 'features' && slide.highlights.length > 0 && (
                    <div className="space-y-2">
                      {slide.highlights.map((h, i) => (
                        <div
                          key={i}
                          className="flex items-start gap-2.5 p-2.5 rounded-xl bg-gray-50 border border-gray-200/90"
                        >
                          <div
                            className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${getFeatureIconAccent(
                              h.icon
                            )}`}
                          >
                            {renderHighlightIcon(h.icon, 'w-3.5 h-3.5')}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-gray-900 leading-tight">
                              {h.title}
                            </div>
                            {h.description && (
                              <p className="text-[10px] text-gray-600 leading-snug mt-0.5 line-clamp-2">
                                {h.description}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Highlight Chips for non-features */}
                  {slide.slide_type !== 'features' && slide.highlights.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {slide.highlights.map((h, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-gray-800 text-[10px] font-semibold"
                        >
                          <span className="text-amber-600">
                            {renderHighlightIcon(h.icon, 'w-3 h-3')}
                          </span>
                          {h.title}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Neo-brutalist Gold CTA */}
                  <div className="pt-0.5 space-y-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (slide.cta_action === 'next_slide') {
                          handleNext();
                        }
                      }}
                      className="w-full py-2.5 px-3 rounded-xl bg-[#FFC000] hover:bg-[#F5B800] text-black font-black text-xs uppercase tracking-wide border-2 border-black shadow-[0_3px_0_#000] active:translate-y-[1px] active:shadow-[0_2px_0_#000] transition-all flex items-center justify-center gap-1.5"
                    >
                      {slide.cta_action === 'copy_template' && (
                        <Copy className="w-3.5 h-3.5 shrink-0" />
                      )}
                      {slide.cta_action === 'link' && (
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate">{getDefaultCtaText(slide)}</span>
                      {slide.cta_action === 'next_slide' && (
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                      )}
                    </button>

                    {slide.secondary_cta_text && (
                      <div className="text-center">
                        <span className="text-[11px] font-semibold text-gray-500 underline underline-offset-2">
                          {slide.secondary_cta_text}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Pagination Dots Footer */}
                  <div className="pt-2 border-t border-gray-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 flex-wrap">
                      {slides.map((_, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => onSelectIndex(idx)}
                          aria-label={`Slide ${idx + 1}`}
                          className={`h-1.5 rounded-full transition-all ${
                            idx === safeIndex
                              ? 'w-4 bg-[#FFC000] border border-black/40'
                              : 'w-1.5 bg-gray-300 hover:bg-gray-400'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-[10px] font-medium text-gray-400">
                      {total === 1 ? 'Ahora no' : 'Saltar'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Carousel Arrow */}
            {total > 1 && (
              <button
                type="button"
                onClick={handleNext}
                aria-label="Siguiente slide"
                className="w-8 h-8 rounded-full bg-white/95 hover:bg-gold text-black border-2 border-black shadow-md flex items-center justify-center shrink-0 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Preview Metadata Footer */}
      <div className="px-4 py-2.5 border-t border-zinc-800 bg-[#0F172A]/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
        <div className="flex items-center gap-3 flex-wrap">
          <span>
            Cuenta atrás:{' '}
            <strong className="text-zinc-200">
              {campaign.countdown_seconds === 0
                ? '0s Instantáneo'
                : `${campaign.countdown_seconds}s`}
            </strong>
          </span>
          <span>·</span>
          <span>
            Audiencia:{' '}
            <strong className="text-zinc-200">
              {campaign.show_to_pro ? 'Todos + PRO' : 'Solo gratis'}
            </strong>
          </span>
          <span>·</span>
          <span>
            Límite:{' '}
            <strong className="text-zinc-200">
              {campaign.max_views_per_device}x / dispositivo
            </strong>
          </span>
          <span>·</span>
          <span>
            Versión: <strong className="text-gold">v{campaign.campaign_version}</strong>
          </span>
        </div>
        <span className="font-mono text-[10px] text-zinc-500">{campaign.slug}</span>
      </div>
    </div>
  );
}

export function PromotionsTab() {
  const {
    overview,
    loading,
    saving,
    error,
    fetchOverview,
    setInterstitialMode,
    upsertCampaign,
    resetCampaignSeen,
    deleteCampaign,
    saveSlides,
    uploadSlideImage,
    loadTemplatesForPicker,
  } = useAdminPromotions();

  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [switchingMode, setSwitchingMode] = useState<InterstitialMode | null>(null);

  // Campaign settings local draft for name
  const [campaignNameDraft, setCampaignNameDraft] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  // Confirmations
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmDeleteCampaignOpen, setConfirmDeleteCampaignOpen] = useState(false);
  const [deleteSlideIndexConfirm, setDeleteSlideIndexConfirm] = useState<number | null>(null);

  // New campaign modal
  const [newCampaignModalOpen, setNewCampaignModalOpen] = useState(false);
  const [newCampaignName, setNewCampaignName] = useState('');
  const [newCampaignCountdown, setNewCampaignCountdown] = useState(0);
  const [newCampaignMaxViews, setNewCampaignMaxViews] = useState(1);
  const [newCampaignShowToPro, setNewCampaignShowToPro] = useState(true);
  const [creatingCampaign, setCreatingCampaign] = useState(false);

  // Slide create/edit modal
  const [slideModalOpen, setSlideModalOpen] = useState(false);
  const [editingSlideIndex, setEditingSlideIndex] = useState<number | null>(null);
  const [openModalWithTemplatePicker, setOpenModalWithTemplatePicker] = useState(false);
  const [savingSlidesNow, setSavingSlidesNow] = useState(false);

  useEffect(() => {
    fetchOverview().catch(() => {
      // Error is stored in hook state and displayed below
    });
  }, [fetchOverview]);

  const campaigns = useMemo(() => overview?.campaigns ?? [], [overview]);
  const activeMode: InterstitialMode = overview?.active_mode ?? 'off';
  const affiliateInterstitial = overview?.affiliate_interstitial ?? null;

  const activeLiveCampaign = useMemo(
    () => campaigns.find((c) => c.is_active) ?? null,
    [campaigns]
  );

  // Ensure a valid selected campaign whenever campaigns list changes
  useEffect(() => {
    if (campaigns.length === 0) {
      setSelectedCampaignId(null);
      return;
    }
    if (selectedCampaignId && campaigns.some((c) => c.id === selectedCampaignId)) {
      return;
    }
    const defaultCampaign = campaigns.find((c) => c.is_active) ?? campaigns[0];
    setSelectedCampaignId(defaultCampaign.id);
    setPreviewIndex(0);
  }, [campaigns, selectedCampaignId]);

  const selectedCampaign = useMemo(
    () => campaigns.find((c) => c.id === selectedCampaignId) ?? null,
    [campaigns, selectedCampaignId]
  );

  // Sync name draft & preview index when switching selected campaign
  useEffect(() => {
    if (selectedCampaign) {
      setCampaignNameDraft(selectedCampaign.name);
      setPreviewIndex((prev) => {
        if (selectedCampaign.slides.length === 0) return 0;
        return Math.min(prev, selectedCampaign.slides.length - 1);
      });
    } else {
      setCampaignNameDraft('');
      setPreviewIndex(0);
    }
    setDeleteSlideIndexConfirm(null);
  }, [selectedCampaign]);

  const handleSwitchMode = async (mode: InterstitialMode) => {
    if (switchingMode) return;
    if (mode === 'affiliate' && !affiliateInterstitial) {
      toast.error(
        'Configura primero un enlace de afiliado intersticial en la pestaña Affiliates'
      );
      return;
    }
    if (mode === 'self_promo' && campaigns.length === 0) {
      toast.error('Crea primero una campaña de autopromoción');
      setNewCampaignModalOpen(true);
      return;
    }

    try {
      setSwitchingMode(mode);
      const targetCampaignId =
        mode === 'self_promo'
          ? selectedCampaign?.id ?? activeLiveCampaign?.id ?? campaigns[0]?.id ?? null
          : null;
      await setInterstitialMode(mode, targetCampaignId);

      if (mode === 'off') {
        toast.success('Intersticiales a pantalla completa desactivados');
      } else if (mode === 'affiliate') {
        toast.success('Modo Afiliado activado (Autopromoción pausada)');
      } else {
        const target = campaigns.find((c) => c.id === targetCampaignId);
        toast.success(
          `Modo Autopromoción activado${target ? `: «${target.name}»` : ''}`
        );
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Error al cambiar el modo de intersticial'
      );
    } finally {
      setSwitchingMode(null);
    }
  };

  const handleActivateSelectedCampaign = async () => {
    if (!selectedCampaign) return;
    try {
      setSwitchingMode('self_promo');
      await setInterstitialMode('self_promo', selectedCampaign.id);
      toast.success(`Campaña «${selectedCampaign.name}» activada como intersticial global`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al activar la campaña');
    } finally {
      setSwitchingMode(null);
    }
  };

  const handleSaveCampaignSettings = async (patch: {
    name?: string;
    countdown_seconds?: number;
    show_to_pro?: boolean;
    max_views_per_device?: number;
  }) => {
    if (!selectedCampaign) return;
    const nextName = (patch.name !== undefined ? patch.name : selectedCampaign.name).trim();
    if (!nextName) {
      toast.error('El nombre de la campaña no puede estar vacío');
      return;
    }

    try {
      setSavingSettings(true);
      await upsertCampaign({
        id: selectedCampaign.id,
        slug: selectedCampaign.slug,
        name: nextName,
        countdown_seconds: patch.countdown_seconds ?? selectedCampaign.countdown_seconds,
        show_to_pro: patch.show_to_pro ?? selectedCampaign.show_to_pro,
        max_views_per_device:
          patch.max_views_per_device ?? selectedCampaign.max_views_per_device,
        // Preserve active state so we never accidentally deactivate an active campaign
        is_active: selectedCampaign.is_active,
      });
      toast.success('Ajustes de campaña guardados');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al guardar los ajustes');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleResetSeen = async () => {
    if (!selectedCampaign) return;
    try {
      const newVersion = await resetCampaignSeen(selectedCampaign.id);
      setConfirmResetOpen(false);
      toast.success(
        `Visibilidad reiniciada (ahora v${newVersion}). Todos los usuarios volverán a ver esta campaña.`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Error al reiniciar el estado de visto'
      );
    }
  };

  const handleCreateCampaign = async () => {
    const trimmed = newCampaignName.trim();
    if (!trimmed) {
      toast.error('Introduce un nombre para la nueva campaña');
      return;
    }

    try {
      setCreatingCampaign(true);
      const newId = await upsertCampaign({
        name: trimmed,
        countdown_seconds: newCampaignCountdown,
        show_to_pro: newCampaignShowToPro,
        max_views_per_device: newCampaignMaxViews,
        is_active: false,
      });
      setSelectedCampaignId(newId);
      setPreviewIndex(0);
      setNewCampaignName('');
      setNewCampaignCountdown(0);
      setNewCampaignMaxViews(1);
      setNewCampaignShowToPro(true);
      setNewCampaignModalOpen(false);
      toast.success(`Campaña «${trimmed}» creada`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al crear la campaña');
    } finally {
      setCreatingCampaign(false);
    }
  };

  const handleDeleteCampaign = async () => {
    if (!selectedCampaign) return;
    const deletedName = selectedCampaign.name;
    try {
      await deleteCampaign(selectedCampaign.id);
      setConfirmDeleteCampaignOpen(false);
      setSelectedCampaignId(null);
      toast.success(`Campaña «${deletedName}» eliminada`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error al eliminar la campaña');
    }
  };

  const persistSlides = async (
    nextSlides: SelfPromoSlide[],
    successMessage: string,
    nextSelectedIndex?: number,
    options?: { silentError?: boolean }
  ) => {
    if (!selectedCampaign) return;
    const normalized = nextSlides.map((s, idx) => ({ ...s, sort_order: idx }));
    try {
      setSavingSlidesNow(true);
      await saveSlides(selectedCampaign.id, normalized);
      if (typeof nextSelectedIndex === 'number') {
        setPreviewIndex(
          normalized.length === 0
            ? 0
            : Math.min(Math.max(nextSelectedIndex, 0), normalized.length - 1)
        );
      }
      toast.success(successMessage);
    } catch (err) {
      if (options?.silentError) {
        throw err;
      }
      toast.error(err instanceof Error ? err.message : 'Error al guardar los slides');
    } finally {
      setSavingSlidesNow(false);
    }
  };

  const handleOpenAddSlide = (openPickerFirst = false) => {
    setEditingSlideIndex(null);
    setOpenModalWithTemplatePicker(openPickerFirst);
    setSlideModalOpen(true);
  };

  const handleOpenEditSlide = (index: number) => {
    setEditingSlideIndex(index);
    setOpenModalWithTemplatePicker(false);
    setPreviewIndex(index);
    setSlideModalOpen(true);
  };

  const handleSaveModalSlide = async (savedSlide: SelfPromoSlide) => {
    if (!selectedCampaign) return;
    const currentSlides = [...selectedCampaign.slides];
    if (editingSlideIndex !== null && editingSlideIndex >= 0 && editingSlideIndex < currentSlides.length) {
      currentSlides[editingSlideIndex] = savedSlide;
      await persistSlides(currentSlides, 'Slide actualizado', editingSlideIndex, {
        silentError: true,
      });
    } else {
      currentSlides.push({ ...savedSlide, sort_order: currentSlides.length });
      await persistSlides(currentSlides, 'Slide añadido', currentSlides.length - 1, {
        silentError: true,
      });
    }
  };

  const handleMoveSlide = async (index: number, direction: -1 | 1) => {
    if (!selectedCampaign) return;
    const target = index + direction;
    if (target < 0 || target >= selectedCampaign.slides.length) return;

    const nextSlides = [...selectedCampaign.slides];
    const [moved] = nextSlides.splice(index, 1);
    nextSlides.splice(target, 0, moved);

    const nextPreview =
      previewIndex === index
        ? target
        : previewIndex === target
          ? index
          : previewIndex;

    await persistSlides(nextSlides, 'Orden de slides guardado', nextPreview);
  };

  const handleDeleteSlide = async (index: number) => {
    if (!selectedCampaign) return;
    const nextSlides = selectedCampaign.slides.filter((_, idx) => idx !== index);
    setDeleteSlideIndexConfirm(null);
    const nextPreview =
      nextSlides.length === 0 ? 0 : Math.min(previewIndex, nextSlides.length - 1);
    await persistSlides(nextSlides, 'Slide eliminado', nextPreview);
  };

  if (loading && !overview) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-gold" />
      </div>
    );
  }

  if (error && !overview) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-6 text-center space-y-3">
        <AlertTriangle className="w-8 h-8 text-red-400 mx-auto" />
        <p className="text-sm font-medium text-red-300">{error}</p>
        <Button
          type="button"
          onClick={() => fetchOverview().catch(() => {})}
          className="bg-gold text-black hover:bg-gold/90"
        >
          Reintentar
        </Button>
      </div>
    );
  }

  const editingSlide =
    selectedCampaign &&
    editingSlideIndex !== null &&
    editingSlideIndex >= 0 &&
    editingSlideIndex < selectedCampaign.slides.length
      ? selectedCampaign.slides[editingSlideIndex]
      : null;

  const stats = selectedCampaign?.stats ?? {
    impressions: 0,
    slide_views: 0,
    cta_clicks: 0,
    copy_clicks: 0,
    dismissals: 0,
  };

  const ctaRate =
    stats.impressions > 0
      ? `${((stats.cta_clicks / stats.impressions) * 100).toFixed(1)}%`
      : null;

  const nameChanged =
    selectedCampaign !== null && campaignNameDraft.trim() !== selectedCampaign.name;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-gold" />
            Promotions &amp; Intersticiales
          </h2>
          <p className="text-zinc-400 text-sm mt-1">
            Control centralizado del modal a pantalla completa (Web + Android) y campañas de novedades.
          </p>
        </div>

        {/* Live status indicator */}
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-zinc-800 bg-[#111827] text-xs">
          <span
            className={`w-2 h-2 rounded-full ${
              activeMode === 'self_promo'
                ? 'bg-emerald-400 animate-pulse'
                : activeMode === 'affiliate'
                  ? 'bg-blue-400 animate-pulse'
                  : 'bg-zinc-500'
            }`}
          />
          <span className="text-zinc-300 font-medium">
            {activeMode === 'self_promo'
              ? `Autopromoción activa${activeLiveCampaign ? ` · ${activeLiveCampaign.slug}` : ''}`
              : activeMode === 'affiliate'
                ? 'Afiliado activo'
                : 'Intersticial desactivado (OFF)'}
          </span>
        </div>
      </div>

      {/* SECTION 1 — Global Interstitial Control (Mutually Exclusive) */}
      <div className="rounded-xl border border-zinc-800 bg-[#111827] p-5 sm:p-6 space-y-5 shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-white">
              Control Global de Intersticial (Excluyente)
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Cambia el modal a pantalla completa para toda la plataforma desde un único punto de control.
            </p>
          </div>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gold/10 border border-gold/40 text-gold text-xs font-semibold self-start sm:self-auto shrink-0">
            <Lock className="w-3.5 h-3.5" />
            Solo un modo puede estar activo a la vez
          </span>
        </div>

        {/* 3 Large Interactive Mode Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Mode 1: OFF */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => handleSwitchMode('off')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleSwitchMode('off');
              }
            }}
            aria-pressed={activeMode === 'off'}
            className={`relative rounded-xl border-2 p-4 text-left transition-all cursor-pointer select-none ${
              activeMode === 'off'
                ? 'border-gold bg-gold/10 shadow-[0_0_0_1px_rgba(255,192,0,0.2)]'
                : 'border-zinc-800 bg-[#1F2937]/60 hover:border-zinc-700 hover:bg-[#1F2937]'
            } ${switchingMode ? 'opacity-75 pointer-events-none' : ''}`}
          >
            <div className="flex items-start justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2">
                <span
                  className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                    activeMode === 'off' ? 'border-gold' : 'border-zinc-600'
                  }`}
                >
                  {activeMode === 'off' && (
                    <span className="w-2 h-2 rounded-full bg-gold" />
                  )}
                </span>
                <PowerOff
                  className={`w-4 h-4 ${
                    activeMode === 'off' ? 'text-gold' : 'text-zinc-400'
                  }`}
                />
                <span className="text-sm font-black uppercase tracking-wide text-white">
                  OFF
                </span>
                <span className="text-xs text-zinc-400">(Desactivado)</span>
              </div>

              {switchingMode === 'off' ? (
                <Loader2 className="w-4 h-4 animate-spin text-gold shrink-0" />
              ) : (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                    activeMode === 'off'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-zinc-800 text-zinc-500 border border-zinc-700'
                  }`}
                >
                  {activeMode === 'off' ? '● ACTIVO' : 'INACTIVO'}
                </span>
              )}
            </div>

            <p className="text-xs text-zinc-300 leading-relaxed">
              No muestra pop-ups intersticiales a pantalla completa.
            </p>
            <p className="text-[11px] text-zinc-500 mt-2">
              Los banners y tarjetas inline de afiliados siguen funcionando con normalidad.
            </p>
          </div>

          {/* Mode 2: AFFILIATE INTERSTITIAL */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => handleSwitchMode('affiliate')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleSwitchMode('affiliate');
              }
            }}
            aria-pressed={activeMode === 'affiliate'}
            className={`relative rounded-xl border-2 p-4 text-left transition-all cursor-pointer select-none ${
              activeMode === 'affiliate'
                ? 'border-gold bg-gold/10 shadow-[0_0_0_1px_rgba(255,192,0,0.2)]'
                : 'border-zinc-800 bg-[#1F2937]/60 hover:border-zinc-700 hover:bg-[#1F2937]'
            } ${switchingMode ? 'opacity-75 pointer-events-none' : ''}`}
          >
            <div className="flex items-start justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                    activeMode === 'affiliate' ? 'border-gold' : 'border-zinc-600'
                  }`}
                >
                  {activeMode === 'affiliate' && (
                    <span className="w-2 h-2 rounded-full bg-gold" />
                  )}
                </span>
                <Megaphone
                  className={`w-4 h-4 shrink-0 ${
                    activeMode === 'affiliate' ? 'text-gold' : 'text-zinc-400'
                  }`}
                />
                <span className="text-sm font-black uppercase tracking-wide text-white truncate">
                  AFFILIATE INTERSTITIAL
                </span>
              </div>

              {switchingMode === 'affiliate' ? (
                <Loader2 className="w-4 h-4 animate-spin text-gold shrink-0" />
              ) : (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                    activeMode === 'affiliate'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-zinc-800 text-zinc-500 border border-zinc-700'
                  }`}
                >
                  {activeMode === 'affiliate' ? '● ACTIVO' : 'INACTIVO'}
                </span>
              )}
            </div>

            <p className="text-xs text-zinc-300 leading-relaxed">
              Enlace de afiliado (Amazon / Partner) · Al iniciar sesión y cada varias acciones · 5s cuenta atrás · Oculto para PRO.
            </p>

            <div className="mt-2.5 pt-2 border-t border-zinc-800/80 flex items-center justify-between gap-2 text-[11px]">
              {affiliateInterstitial ? (
                <>
                  <span className="text-zinc-400 truncate">
                    Creatividad:{' '}
                    <strong className="text-zinc-200">{affiliateInterstitial.title}</strong>
                  </span>
                  <Link
                    href="/admin/affiliates"
                    onClick={(e) => e.stopPropagation()}
                    className="text-gold hover:underline font-semibold shrink-0"
                  >
                    Editar →
                  </Link>
                </>
              ) : (
                <>
                  <span className="text-amber-400">Sin enlace configurado</span>
                  <Link
                    href="/admin/affiliates"
                    onClick={(e) => e.stopPropagation()}
                    className="text-gold hover:underline font-semibold shrink-0"
                  >
                    Configurar en Affiliates →
                  </Link>
                </>
              )}
            </div>
          </div>

          {/* Mode 3: SELF-PROMOTION / NEWS */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => handleSwitchMode('self_promo')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleSwitchMode('self_promo');
              }
            }}
            aria-pressed={activeMode === 'self_promo'}
            className={`relative rounded-xl border-2 p-4 text-left transition-all cursor-pointer select-none ${
              activeMode === 'self_promo'
                ? 'border-gold bg-gold/10 shadow-[0_0_0_1px_rgba(255,192,0,0.2)]'
                : 'border-zinc-800 bg-[#1F2937]/60 hover:border-zinc-700 hover:bg-[#1F2937]'
            } ${switchingMode ? 'opacity-75 pointer-events-none' : ''}`}
          >
            <div className="flex items-start justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                    activeMode === 'self_promo' ? 'border-gold' : 'border-zinc-600'
                  }`}
                >
                  {activeMode === 'self_promo' && (
                    <span className="w-2 h-2 rounded-full bg-gold" />
                  )}
                </span>
                <Sparkles
                  className={`w-4 h-4 shrink-0 ${
                    activeMode === 'self_promo' ? 'text-gold' : 'text-zinc-400'
                  }`}
                />
                <span className="text-sm font-black uppercase tracking-wide text-gold truncate">
                  SELF-PROMOTION / NEWS
                </span>
              </div>

              {switchingMode === 'self_promo' ? (
                <Loader2 className="w-4 h-4 animate-spin text-gold shrink-0" />
              ) : (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                    activeMode === 'self_promo'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-zinc-800 text-zinc-500 border border-zinc-700'
                  }`}
                >
                  {activeMode === 'self_promo' ? '● ACTIVO' : 'INACTIVO'}
                </span>
              )}
            </div>

            <p className="text-xs text-zinc-300 leading-relaxed">
              Novedades de la web · Carrusel o anuncio de 1 slide · Configurable por dispositivo al iniciar sesión · Cierre fácil.
            </p>

            <div className="mt-2.5 pt-2 border-t border-zinc-800/80 text-[11px] text-gold/90 font-medium truncate">
              {activeLiveCampaign
                ? `Campaña activa: ${activeLiveCampaign.name} · ${activeLiveCampaign.slides.length} slides`
                : campaigns.length > 0
                  ? `${campaigns.length} campaña(s) lista(s) para activar`
                  : 'Crea una campaña abajo para activar'}
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 2 — Campaign Selector, Settings Bar & Analytics */}
      <div className="rounded-xl border border-zinc-800 bg-[#111827] p-5 sm:p-6 space-y-5 shadow-md">
        {/* Campaign Selector Pills + New Campaign */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-400 mr-1">
              Campañas:
            </span>
            {campaigns.map((c) => {
              const isSelected = c.id === selectedCampaign?.id;
              const isLive = activeMode === 'self_promo' && c.is_active;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCampaignId(c.id)}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                    isSelected
                      ? 'bg-gold/15 border-gold text-white'
                      : 'bg-[#1F2937] border-zinc-700 text-zinc-300 hover:border-zinc-500 hover:text-white'
                  }`}
                >
                  {isLive && (
                    <span
                      className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"
                      title="Campaña activa en producción"
                    />
                  )}
                  <span className="max-w-[220px] truncate">{c.name}</span>
                  <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-[10px] text-zinc-400">
                    {c.slides.length}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setNewCampaignModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-gold hover:bg-gold/90 text-black transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Nueva Campaña
            </button>
          </div>

          {selectedCampaign && (
            <div className="flex items-center gap-2 shrink-0">
              {!(activeMode === 'self_promo' && selectedCampaign.is_active) && (
                <button
                  type="button"
                  disabled={switchingMode !== null}
                  onClick={handleActivateSelectedCampaign}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 transition-colors disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Activar esta campaña
                </button>
              )}

              <button
                type="button"
                onClick={() => setConfirmDeleteCampaignOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-zinc-400 hover:text-red-400 hover:bg-red-500/10 border border-zinc-800 hover:border-red-500/30 transition-colors"
                title="Eliminar campaña"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Eliminar
              </button>
            </div>
          )}
        </div>

        {!selectedCampaign ? (
          <div className="rounded-xl border border-dashed border-zinc-700 bg-[#1F2937]/40 p-10 text-center space-y-3">
            <Sparkles className="w-10 h-10 text-zinc-500 mx-auto" />
            <h4 className="text-base font-bold text-white">No hay campañas configuradas</h4>
            <p className="text-xs text-zinc-400 max-w-md mx-auto">
              Crea una campaña de autopromoción para diseñar un carrusel de novedades y destacar colecciones en el modal de bienvenida.
            </p>
            <Button
              type="button"
              onClick={() => setNewCampaignModalOpen(true)}
              className="bg-gold hover:bg-gold/90 text-black font-bold normal-case"
            >
              <Plus className="w-4 h-4" />
              Crear primera campaña
            </Button>
          </div>
        ) : (
          <>
            {/* Campaign Settings Controls */}
            <div className="rounded-xl border border-zinc-800 bg-[#1F2937]/60 p-4 space-y-4">
              {/* Row 1: Campaign Name + Save */}
              <div className="flex flex-col lg:flex-row lg:items-end gap-3">
                <div className="flex-1 space-y-1">
                  <Label htmlFor="campaign-name-input" className="text-xs text-zinc-400">
                    Nombre de la campaña
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id="campaign-name-input"
                      value={campaignNameDraft}
                      onChange={(e) => setCampaignNameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && nameChanged) {
                          handleSaveCampaignSettings({ name: campaignNameDraft });
                        }
                      }}
                      className="bg-[#111827] border-zinc-700 text-white focus-visible:ring-gold"
                    />
                    <Button
                      type="button"
                      disabled={!nameChanged || savingSettings || saving}
                      onClick={() => handleSaveCampaignSettings({ name: campaignNameDraft })}
                      className="bg-gold hover:bg-gold/90 text-black font-bold border-black normal-case shrink-0"
                    >
                      {savingSettings ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      Guardar
                    </Button>
                  </div>
                </div>
              </div>

              {/* Row 2: Countdown + Show to PRO + Reset Seen */}
              <div className="pt-3 border-t border-zinc-800 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-4">
                  {/* Countdown Selector */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-medium text-zinc-400">
                      Cuenta atrás cierre:
                    </span>
                    <div className="inline-flex items-center rounded-lg bg-[#111827] p-0.5 border border-zinc-800">
                      {COUNTDOWN_OPTIONS.map((opt) => {
                        const selected = selectedCampaign.countdown_seconds === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            disabled={savingSettings || saving}
                            onClick={() => {
                              if (!selected) {
                                handleSaveCampaignSettings({ countdown_seconds: opt.value });
                              }
                            }}
                            className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all disabled:opacity-50 ${
                              selected
                                ? 'bg-gold text-black shadow-sm'
                                : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Divider */}
                  <div className="hidden sm:block h-5 w-px bg-zinc-700" />

                  {/* Max Views Per Device Selector */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-medium text-zinc-400">
                      Máx. vistas / dispositivo:
                    </span>
                    <div className="inline-flex items-center rounded-lg bg-[#111827] p-0.5 border border-zinc-800">
                      {MAX_VIEWS_OPTIONS.map((opt) => {
                        const selected =
                          (selectedCampaign.max_views_per_device ?? 1) === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            disabled={savingSettings || saving}
                            onClick={() => {
                              if (!selected) {
                                handleSaveCampaignSettings({
                                  max_views_per_device: opt.value,
                                });
                              }
                            }}
                            className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all disabled:opacity-50 ${
                              selected
                                ? 'bg-gold text-black shadow-sm'
                                : 'text-zinc-400 hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Divider */}
                  <div className="hidden sm:block h-5 w-px bg-zinc-700" />

                  {/* Show to PRO / Patron Switch */}
                  <div className="flex items-center gap-2.5">
                    <Switch
                      id="show-to-pro-switch"
                      checked={selectedCampaign.show_to_pro}
                      disabled={savingSettings || saving}
                      onCheckedChange={(checked) =>
                        handleSaveCampaignSettings({ show_to_pro: checked })
                      }
                    />
                    <Label
                      htmlFor="show-to-pro-switch"
                      className="text-xs text-zinc-300 cursor-pointer select-none"
                    >
                      Mostrar también a usuarios PRO / Patrons
                    </Label>
                  </div>
                </div>

                {/* Reset Seen Button */}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmResetOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-gold/50 bg-gold/10 hover:bg-gold/20 text-gold text-xs font-bold transition-colors shrink-0 disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reiniciar &quot;Visto&quot; (v{selectedCampaign.campaign_version})
                </button>
              </div>
            </div>

            {/* Analytics Bar (5 metric cards) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <div className="p-3.5 rounded-xl bg-[#1F2937]/70 border border-zinc-800 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-blue-500/15 border border-blue-500/20 flex items-center justify-center text-blue-400 shrink-0">
                  <Eye className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] text-zinc-400 truncate">Impresiones</div>
                  <div className="text-lg font-black text-white leading-tight">
                    {stats.impressions.toLocaleString('es-ES')}
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#1F2937]/70 border border-zinc-800 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-purple-500/15 border border-purple-500/20 flex items-center justify-center text-purple-400 shrink-0">
                  <Layers className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] text-zinc-400 truncate">Vistas de Slides</div>
                  <div className="text-lg font-black text-white leading-tight">
                    {stats.slide_views.toLocaleString('es-ES')}
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#1F2937]/70 border border-zinc-800 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-gold/15 border border-gold/25 flex items-center justify-center text-gold shrink-0">
                  <MousePointerClick className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] text-zinc-400 truncate">Clics CTA</div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-lg font-black text-white leading-tight">
                      {stats.cta_clicks.toLocaleString('es-ES')}
                    </span>
                    {ctaRate && (
                      <span className="text-[11px] font-bold text-emerald-400">{ctaRate}</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#1F2937]/70 border border-zinc-800 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0">
                  <Copy className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] text-zinc-400 truncate">Copiar Colección</div>
                  <div className="text-lg font-black text-emerald-400 leading-tight">
                    {stats.copy_clicks.toLocaleString('es-ES')}
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#1F2937]/70 border border-zinc-800 flex items-center gap-3 col-span-2 sm:col-span-1">
                <div className="w-9 h-9 rounded-lg bg-zinc-700/60 border border-zinc-700 flex items-center justify-center text-zinc-400 shrink-0">
                  <XCircle className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] text-zinc-400 truncate">Cierres</div>
                  <div className="text-lg font-black text-white leading-tight">
                    {stats.dismissals.toLocaleString('es-ES')}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* SECTION 3 — Split Workspace: Slides Manager (Left) + Live Option A Preview (Right) */}
      {selectedCampaign && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT: Slides Manager */}
          <div className="xl:col-span-7 rounded-xl border border-zinc-800 bg-[#111827] overflow-hidden shadow-md">
            {/* Manager Header */}
            <div className="px-5 py-4 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3 bg-[#0F172A]/80">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-white">
                    Slides del Carrusel ({selectedCampaign.slides.length})
                  </h3>
                  {savingSlidesNow ? (
                    <span className="inline-flex items-center gap-1 text-[11px] text-gold font-medium">
                      <Loader2 className="w-3 h-3 animate-spin" />
                      Guardando...
                    </span>
                  ) : (
                    <span className="text-[11px] text-zinc-500">
                      Guardado automático
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Haz clic en un slide para previsualizarlo a la derecha o usa las flechas para reordenar.
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleOpenAddSlide(false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gold hover:bg-gold/90 text-black font-bold text-xs transition-colors shrink-0"
              >
                <Plus className="w-4 h-4" />
                Añadir Slide
              </button>
            </div>

            {/* Slides List */}
            <div className="p-4 space-y-2.5">
              {selectedCampaign.slides.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-700 bg-[#1F2937]/40 p-10 text-center space-y-3">
                  <Layers className="w-9 h-9 text-zinc-500 mx-auto" />
                  <p className="text-sm font-medium text-zinc-300">
                    Esta campaña aún no tiene slides
                  </p>
                  <p className="text-xs text-zinc-500">
                    Añade slides manualmente o importa cualquier plantilla oficial con 1 clic.
                  </p>
                  <div className="flex items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleOpenAddSlide(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-gold text-black font-bold text-xs hover:bg-gold/90"
                    >
                      <BookTemplate className="w-3.5 h-3.5" />
                      Elegir de Plantillas
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenAddSlide(false)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-zinc-800 text-white font-semibold text-xs hover:bg-zinc-700 border border-zinc-700"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Slide en blanco
                    </button>
                  </div>
                </div>
              ) : (
                selectedCampaign.slides.map((slide, idx) => {
                  const isPreviewing = idx === previewIndex;
                  const typeMeta = SLIDE_TYPE_BADGE[slide.slide_type];
                  const ctaMeta = getCtaBadgeLabel(slide);

                  return (
                    <div
                      key={slide.id ?? `slide-${idx}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => setPreviewIndex(idx)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setPreviewIndex(idx);
                        }
                      }}
                      className={`group rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center gap-3 transition-all cursor-pointer ${
                        isPreviewing
                          ? 'border-gold bg-gold/[0.07] shadow-[0_0_0_1px_rgba(255,192,0,0.2)]'
                          : 'border-zinc-800 bg-[#1F2937]/60 hover:border-zinc-700 hover:bg-[#1F2937]'
                      }`}
                    >
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        {/* Slide Index */}
                        <span
                          className={`w-6 h-6 rounded-md text-xs font-black flex items-center justify-center shrink-0 ${
                            isPreviewing
                              ? 'bg-gold text-black'
                              : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                          }`}
                        >
                          {idx + 1}
                        </span>

                        {/* Mini Thumbnail */}
                        <div className="w-14 h-10 rounded-lg overflow-hidden border border-zinc-700 bg-zinc-900 flex items-center justify-center shrink-0">
                          {slide.image_url ? (
                            <img
                              src={slide.image_url}
                              alt={slide.title}
                              className="w-full h-full object-cover"
                            />
                          ) : slide.slide_type === 'features' ? (
                            <Shield className="w-5 h-5 text-gold" />
                          ) : slide.slide_type === 'hero' ? (
                            <Sparkles className="w-5 h-5 text-purple-400" />
                          ) : (
                            <ImageIcon className="w-4 h-4 text-zinc-600" />
                          )}
                        </div>

                        {/* Title, Subtitle, Badges */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-white truncate max-w-full">
                              {slide.title}
                            </span>
                            {isPreviewing && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-gold text-black shrink-0">
                                PREVIEW
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap mt-1">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${typeMeta.className}`}
                            >
                              {typeMeta.label}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-medium truncate max-w-[200px] ${ctaMeta.className}`}
                            >
                              {ctaMeta.label}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Row Actions */}
                      <div
                        className="flex items-center justify-end gap-1 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-zinc-800/80"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          disabled={idx === 0 || savingSlidesNow}
                          onClick={() => handleMoveSlide(idx, -1)}
                          title="Subir slide"
                          className="p-1.5 rounded-md border border-zinc-700/80 bg-zinc-900/70 text-zinc-300 hover:text-white hover:bg-zinc-700 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === selectedCampaign.slides.length - 1 || savingSlidesNow}
                          onClick={() => handleMoveSlide(idx, 1)}
                          title="Bajar slide"
                          className="p-1.5 rounded-md border border-zinc-700/80 bg-zinc-900/70 text-zinc-300 hover:text-white hover:bg-zinc-700 disabled:opacity-30 disabled:pointer-events-none transition-colors"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={savingSlidesNow}
                          onClick={() => handleOpenEditSlide(idx)}
                          title="Editar slide"
                          className="p-1.5 rounded-md border border-zinc-700/80 bg-zinc-900/70 text-zinc-300 hover:text-gold hover:border-gold/50 hover:bg-gold/10 transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        {deleteSlideIndexConfirm === idx ? (
                          <div className="flex items-center gap-1 ml-1">
                            <button
                              type="button"
                              disabled={savingSlidesNow}
                              onClick={() => handleDeleteSlide(idx)}
                              className="px-2 py-1 rounded bg-red-500/20 text-red-300 hover:bg-red-500/30 border border-red-500/40 text-[11px] font-bold"
                            >
                              Borrar
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteSlideIndexConfirm(null)}
                              className="px-2 py-1 rounded bg-zinc-800 text-zinc-300 hover:bg-zinc-700 text-[11px]"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={savingSlidesNow}
                            onClick={() => setDeleteSlideIndexConfirm(idx)}
                            title="Eliminar slide"
                            className="p-1.5 rounded-md border border-zinc-700/80 bg-zinc-900/70 text-zinc-400 hover:text-red-400 hover:border-red-500/40 hover:bg-red-500/10 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Bottom Quick Actions Bar */}
            <div className="px-4 py-3 border-t border-zinc-800 bg-[#0F172A]/60 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleOpenAddSlide(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1F2937] hover:bg-zinc-700 border border-zinc-700 text-xs font-medium text-zinc-200 transition-colors"
                >
                  <BookTemplate className="w-3.5 h-3.5 text-gold" />
                  Elegir de Plantillas existentes
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenAddSlide(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1F2937] hover:bg-zinc-700 border border-zinc-700 text-xs font-medium text-zinc-200 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5 text-zinc-400" />
                  Slide personalizado
                </button>
              </div>
              <span className="text-[11px] text-zinc-500">
                Cambios sincronizados al instante
              </span>
            </div>
          </div>

          {/* RIGHT: Live Option A Spotlight Card Preview */}
          <div className="xl:col-span-5 xl:sticky xl:top-4">
            <LiveOptionAPreview
              campaign={selectedCampaign}
              slides={selectedCampaign.slides}
              activeIndex={previewIndex}
              onSelectIndex={setPreviewIndex}
              viewport={previewViewport}
              onViewportChange={setPreviewViewport}
            />
          </div>
        </div>
      )}

      {/* Slide Create / Edit Modal */}
      {selectedCampaign && (
        <PromoSlideEditModal
          open={slideModalOpen}
          onOpenChange={setSlideModalOpen}
          slide={editingSlide}
          sortOrder={
            editingSlideIndex !== null
              ? editingSlideIndex
              : selectedCampaign.slides.length
          }
          onSave={handleSaveModalSlide}
          uploadSlideImage={uploadSlideImage}
          loadTemplatesForPicker={loadTemplatesForPicker}
          initialOpenTemplatePicker={openModalWithTemplatePicker}
        />
      )}

      {/* Create New Campaign Modal */}
      <Dialog open={newCampaignModalOpen} onOpenChange={setNewCampaignModalOpen}>
        <DialogContent className="bg-[#111827] border-zinc-800 text-white sm:max-w-md p-0 overflow-hidden">
          <DialogHeader className="px-6 py-4 border-b border-zinc-800 bg-[#0F172A]/80">
            <DialogTitle className="text-lg font-bold text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-gold" />
              Nueva Campaña de Autopromoción
            </DialogTitle>
            <DialogDescription className="text-zinc-400 text-xs">
              La nueva campaña se creará en borrador (inactiva) para que puedas añadir slides antes de activarla.
            </DialogDescription>
          </DialogHeader>

          <div className="px-6 py-5 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="new-campaign-name" className="text-zinc-200">
                Nombre de la campaña <span className="text-red-400">*</span>
              </Label>
              <Input
                id="new-campaign-name"
                value={newCampaignName}
                onChange={(e) => setNewCampaignName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newCampaignName.trim()) {
                    handleCreateCampaign();
                  }
                }}
                placeholder="Ej: Novedades Mundial 2026 + Liga Este"
                className="bg-[#1F2937] border-zinc-700 text-white placeholder:text-zinc-500"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-zinc-200 text-xs">Cuenta atrás para cerrar</Label>
              <div className="grid grid-cols-4 gap-1.5">
                {COUNTDOWN_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setNewCampaignCountdown(opt.value)}
                    className={`px-2 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                      newCampaignCountdown === opt.value
                        ? 'bg-gold text-black border-gold'
                        : 'bg-[#1F2937] text-zinc-300 border-zinc-700 hover:border-zinc-500'
                    }`}
                  >
                    {opt.value === 0 ? '0s' : `${opt.value}s`}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-zinc-200 text-xs">
                Máximo de impresiones por dispositivo (al iniciar sesión)
              </Label>
              <div className="grid grid-cols-4 gap-1.5">
                {MAX_VIEWS_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setNewCampaignMaxViews(opt.value)}
                    className={`px-2 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                      newCampaignMaxViews === opt.value
                        ? 'bg-gold text-black border-gold'
                        : 'bg-[#1F2937] text-zinc-300 border-zinc-700 hover:border-zinc-500'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between p-3 rounded-lg bg-[#1F2937]/70 border border-zinc-800">
              <div>
                <div className="text-xs font-semibold text-white">
                  Mostrar también a usuarios PRO / Patrons
                </div>
                <div className="text-[11px] text-zinc-400">
                  Recomendado ON para anuncios de novedades de la plataforma
                </div>
              </div>
              <Switch
                checked={newCampaignShowToPro}
                onCheckedChange={setNewCampaignShowToPro}
              />
            </div>
          </div>

          <div className="px-6 py-4 border-t border-zinc-800 bg-[#0F172A]/80 flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={creatingCampaign}
              onClick={() => setNewCampaignModalOpen(false)}
              className="text-zinc-300 hover:text-white hover:bg-zinc-800 normal-case"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={creatingCampaign || !newCampaignName.trim()}
              onClick={handleCreateCampaign}
              className="bg-gold hover:bg-gold/90 text-black font-bold border-black normal-case"
            >
              {creatingCampaign ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Creando...
                </>
              ) : (
                'Crear campaña'
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirm Reset "Seen" Modal */}
      <Dialog open={confirmResetOpen} onOpenChange={setConfirmResetOpen}>
        <DialogContent className="bg-[#111827] border-zinc-800 text-white sm:max-w-md p-0 overflow-hidden">
          <DialogHeader className="px-6 py-4 border-b border-zinc-800 bg-[#0F172A]/80">
            <DialogTitle className="text-base font-bold text-white flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-gold" />
              Reiniciar estado &quot;Visto&quot;
            </DialogTitle>
          </DialogHeader>
          <div className="px-6 py-4 text-sm text-zinc-300 space-y-2">
            <p>
              ¿Seguro que quieres incrementar la versión de{' '}
              <strong className="text-white">«{selectedCampaign?.name}»</strong> de{' '}
              <span className="text-gold font-bold">
                v{selectedCampaign?.campaign_version ?? 1}
              </span>{' '}
              a{' '}
              <span className="text-gold font-bold">
                v{(selectedCampaign?.campaign_version ?? 1) + 1}
              </span>
              ?
            </p>
            <p className="text-xs text-zinc-400">
              Todos los usuarios que ya cerraron esta campaña volverán a verla una vez en su próximo inicio de sesión o regreso.
            </p>
          </div>
          <div className="px-6 py-4 border-t border-zinc-800 bg-[#0F172A]/80 flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={saving}
              onClick={() => setConfirmResetOpen(false)}
              className="text-zinc-300 hover:text-white hover:bg-zinc-800 normal-case"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={saving}
              onClick={handleResetSeen}
              className="bg-gold hover:bg-gold/90 text-black font-bold border-black normal-case"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                'Sí, reiniciar visibilidad'
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Confirm Delete Campaign Modal */}
      <Dialog
        open={confirmDeleteCampaignOpen}
        onOpenChange={setConfirmDeleteCampaignOpen}
      >
        <DialogContent className="bg-[#111827] border-zinc-800 text-white sm:max-w-md p-0 overflow-hidden">
          <DialogHeader className="px-6 py-4 border-b border-zinc-800 bg-[#0F172A]/80">
            <DialogTitle className="text-base font-bold text-red-400 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              Eliminar campaña
            </DialogTitle>
          </DialogHeader>
          <div className="px-6 py-4 text-sm text-zinc-300 space-y-2">
            <p>
              ¿Seguro que deseas eliminar permanentemente{' '}
              <strong className="text-white">«{selectedCampaign?.name}»</strong> y todos sus{' '}
              {selectedCampaign?.slides.length ?? 0} slides?
            </p>
            {selectedCampaign?.is_active && activeMode === 'self_promo' && (
              <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
                Esta campaña está actualmente activa. Al eliminarla, el modo global de intersticial pasará automáticamente a <strong>OFF</strong>.
              </div>
            )}
          </div>
          <div className="px-6 py-4 border-t border-zinc-800 bg-[#0F172A]/80 flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={saving}
              onClick={() => setConfirmDeleteCampaignOpen(false)}
              className="text-zinc-300 hover:text-white hover:bg-zinc-800 normal-case"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={saving}
              onClick={handleDeleteCampaign}
              className="normal-case"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                'Eliminar definitivamente'
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
