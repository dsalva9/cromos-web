'use client';
/* eslint-disable @next/next/no-img-element -- Slide artwork may load from promo-images or admin-entered URLs outside next.config remotePatterns */

import {
  useEffect,
  useState,
  useRef,
  useCallback,
  type MouseEvent,
} from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Copy,
  Loader2,
  ShieldCheck,
  Lock,
  RefreshCw,
  Sparkles,
  Star,
  Award,
  Check,
  ExternalLink,
} from 'lucide-react';
import { motion, AnimatePresence, type PanInfo } from 'framer-motion';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import { useUser } from '@/components/providers/SupabaseProvider';
import { useCopyTemplate } from '@/hooks/templates/useCopyTemplate';
import { useRouter } from '@/hooks/use-router';
import {
  markSelfPromoCampaignCompleted,
  recordSelfPromoEvent,
} from '@/lib/marketplace/interstitialRuntime';
import type {
  SelfPromoCampaign,
  SelfPromoHighlight,
  SelfPromoSlide,
} from '@/types/selfPromo';

export interface SelfPromoInterstitialOverlayProps {
  campaign: SelfPromoCampaign;
  onClose: () => void;
  previewMode?: boolean;
  initialSlideIndex?: number;
}

const SWIPE_DISTANCE_THRESHOLD = 50;
const SWIPE_VELOCITY_THRESHOLD = 450;

function renderHighlightIcon(iconName?: string, className = 'h-4 w-4') {
  const normalized = (iconName || 'check').toLowerCase().trim();
  switch (normalized) {
    case 'shield':
      return <ShieldCheck className={className} />;
    case 'lock':
      return <Lock className={className} />;
    case 'refresh':
      return <RefreshCw className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'star':
      return <Star className={className} />;
    case 'award':
      return <Award className={className} />;
    case 'check':
    default:
      return <Check className={className} />;
  }
}

function getFeatureIconTileClasses(iconName?: string): string {
  const normalized = (iconName || 'check').toLowerCase().trim();
  switch (normalized) {
    case 'shield':
      return 'bg-amber-100/90 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-700/40';
    case 'lock':
      return 'bg-indigo-100/90 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-700/40';
    case 'refresh':
      return 'bg-emerald-100/90 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-700/40';
    case 'sparkles':
      return 'bg-yellow-100/90 dark:bg-yellow-900/40 text-amber-700 dark:text-yellow-300 border-yellow-200/80 dark:border-yellow-700/40';
    case 'star':
      return 'bg-orange-100/90 dark:bg-orange-900/40 text-orange-700 dark:text-orange-300 border-orange-200/80 dark:border-orange-700/40';
    case 'award':
      return 'bg-amber-100/90 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 border-amber-300/80 dark:border-amber-700/40';
    case 'check':
    default:
      return 'bg-amber-100/90 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 border-amber-200/80 dark:border-amber-700/40';
  }
}

function isExternalUrl(url: string): boolean {
  return /^https?:\/\//i.test(url.trim());
}

export function SelfPromoInterstitialOverlay({
  campaign,
  onClose,
  previewMode = false,
  initialSlideIndex = 0,
}: SelfPromoInterstitialOverlayProps) {
  const slides = campaign.slides;
  const totalSlides = slides.length;

  const clampIndex = useCallback(
    (idx: number) => {
      if (totalSlides <= 0) return 0;
      return Math.max(0, Math.min(totalSlides - 1, idx));
    },
    [totalSlides]
  );

  const initialCountdown = Math.max(0, Number(campaign.countdown_seconds) || 0);

  const [{ index: currentIndex, direction, hasNavigated }, setNavState] =
    useState<{
      index: number;
      direction: number;
      hasNavigated: boolean;
    }>(() => ({
      index: clampIndex(initialSlideIndex),
      direction: 1,
      hasNavigated: false,
    }));
  const [secondsLeft, setSecondsLeft] = useState<number>(initialCountdown);
  const [isClosing, setIsClosing] = useState<boolean>(false);
  const [copyingTemplateId, setCopyingTemplateId] = useState<number | null>(
    null
  );

  const { user } = useUser();
  const router = useRouter();
  const { copyTemplate } = useCopyTemplate();
  const tPromo = useTranslations('promoModal');

  const notNowLabel = tPromo.has('notNow') ? tPromo('notNow') : 'Ahora no';
  const skipLabel = tPromo.has('skip') ? tPromo('skip') : 'Saltar';
  const closeHintLabel = tPromo.has('closeHint')
    ? tPromo('closeHint')
    : 'Haz clic fuera o pulsa ✕ para cerrar';
  const closeAriaLabel = tPromo.has('closeAriaLabel')
    ? tPromo('closeAriaLabel')
    : 'Cerrar novedades';

  const impressionRecordedRef = useRef<boolean>(false);
  const viewedSlidesRef = useRef<Set<number>>(new Set());
  const closedRef = useRef<boolean>(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const bodyScrollRef = useRef<HTMLDivElement>(null);

  const currentSlide: SelfPromoSlide | undefined = slides[currentIndex];
  const currentSlideIdRef = useRef<string | null>(currentSlide?.id ?? null);
  currentSlideIdRef.current = currentSlide?.id ?? null;

  const canDismiss = secondsLeft <= 0 && copyingTemplateId === null;
  const canGoPrev = currentIndex > 0;
  const canGoNext = currentIndex < totalSlides - 1;

  // Keep slide index in bounds if campaign slides or initialSlideIndex change (e.g., preview mode)
  useEffect(() => {
    if (previewMode) {
      const clamped = clampIndex(initialSlideIndex);
      setNavState((prev) =>
        prev.index === clamped
          ? prev
          : {
              index: clamped,
              direction: clamped >= prev.index ? 1 : -1,
              hasNavigated: true,
            }
      );
    }
  }, [previewMode, initialSlideIndex, clampIndex]);

  useEffect(() => {
    if (previewMode) {
      setSecondsLeft(Math.max(0, Number(campaign.countdown_seconds) || 0));
    }
  }, [previewMode, campaign.countdown_seconds]);

  // Reset scroll to top on slide change
  useEffect(() => {
    if (bodyScrollRef.current) {
      bodyScrollRef.current.scrollTop = 0;
    }
  }, [currentIndex]);

  // Preload adjacent slide images for snappy transitions
  useEffect(() => {
    if (typeof window === 'undefined' || totalSlides <= 1) return;
    const indicesToPreload = [currentIndex + 1, currentIndex - 1].filter(
      (idx) => idx >= 0 && idx < totalSlides
    );
    indicesToPreload.forEach((idx) => {
      const target = slides[idx];
      if (target?.image_url) {
        const img = new window.Image();
        img.src = target.image_url;
      }
    });
  }, [currentIndex, slides, totalSlides]);

  // Record impression once on mount (skipped in preview mode)
  useEffect(() => {
    if (previewMode || impressionRecordedRef.current || !campaign?.id) return;
    impressionRecordedRef.current = true;
    const firstSlide = slides[clampIndex(initialSlideIndex)];
    void recordSelfPromoEvent(
      campaign.id,
      'impression',
      firstSlide?.id ?? null
    );
  }, [previewMode, campaign?.id, slides, initialSlideIndex, clampIndex]);

  // Record deduplicated slide_view when navigating to each slide
  useEffect(() => {
    if (previewMode || !campaign?.id || !currentSlide) return;
    if (viewedSlidesRef.current.has(currentIndex)) return;
    viewedSlidesRef.current.add(currentIndex);
    void recordSelfPromoEvent(
      campaign.id,
      'slide_view',
      currentSlide.id ?? null
    );
  }, [previewMode, campaign?.id, currentIndex, currentSlide]);

  // Lock body scroll while open (skipped in preview mode)
  useEffect(() => {
    if (previewMode) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.focus();
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [previewMode]);

  // Countdown timer when campaign.countdown_seconds > 0
  useEffect(() => {
    if (secondsLeft <= 0) {
      if (!previewMode) {
        closeBtnRef.current?.focus();
      }
      return;
    }
    const timer = setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [secondsLeft, previewMode]);

  const finishClose = useCallback(
    (immediate = false) => {
      if (closedRef.current) return;
      closedRef.current = true;
      if (immediate) {
        onClose();
        return;
      }
      setIsClosing(true);
      setTimeout(() => {
        onClose();
      }, 150);
    },
    [onClose]
  );

  const handleDismiss = useCallback(
    (slideId?: string | null) => {
      if (!canDismiss) return;
      if (!previewMode && !closedRef.current) {
        void recordSelfPromoEvent(
          campaign.id,
          'dismiss',
          slideId ?? currentSlideIdRef.current ?? null
        );
      }
      finishClose(false);
    },
    [canDismiss, previewMode, campaign.id, finishClose]
  );

  const goToSlide = useCallback(
    (nextIndex: number) => {
      const clamped = clampIndex(nextIndex);
      setNavState((prev) => {
        if (clamped === prev.index) return prev;
        return {
          index: clamped,
          direction: clamped > prev.index ? 1 : -1,
          hasNavigated: true,
        };
      });
    },
    [clampIndex]
  );

  const goNext = useCallback(() => {
    setNavState((prev) => {
      if (prev.index >= totalSlides - 1) return prev;
      return {
        index: prev.index + 1,
        direction: 1,
        hasNavigated: true,
      };
    });
  }, [totalSlides]);

  const goPrev = useCallback(() => {
    setNavState((prev) => {
      if (prev.index <= 0) return prev;
      return {
        index: prev.index - 1,
        direction: -1,
        hasNavigated: true,
      };
    });
  }, []);

  // Keyboard navigation (ArrowLeft / ArrowRight / Escape) & browser back button (popstate)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (copyingTemplateId !== null) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'Escape' && canDismiss) {
        e.preventDefault();
        handleDismiss();
      }
    };

    const handlePopState = () => {
      finishClose(true);
    };

    window.addEventListener('keydown', handleKeyDown);
    if (!previewMode) {
      window.addEventListener('popstate', handlePopState);
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (!previewMode) {
        window.removeEventListener('popstate', handlePopState);
      }
    };
  }, [
    copyingTemplateId,
    goNext,
    goPrev,
    canDismiss,
    handleDismiss,
    finishClose,
    previewMode,
  ]);

  const navigateToUrl = useCallback(
    async (rawUrl: string, eventPromise?: Promise<void>) => {
      const trimmed = rawUrl.trim();
      if (!trimmed) return;

      if (previewMode) {
        toast.info(`Vista previa: abriría ${trimmed}`);
        return;
      }

      if (isExternalUrl(trimmed)) {
        window.open(trimmed, '_blank', 'noopener,noreferrer');
        finishClose(false);
        return;
      }

      if (eventPromise) {
        await Promise.race([
          eventPromise,
          new Promise<void>((resolve) => setTimeout(resolve, 250)),
        ]);
      }

      finishClose(true);
      router.push(trimmed.startsWith('/') ? trimmed : `/${trimmed}`);
    },
    [previewMode, finishClose, router]
  );

  const handlePrimaryCtaClick = useCallback(
    async (slide: SelfPromoSlide) => {
      if (copyingTemplateId !== null) return;

      switch (slide.cta_action) {
        case 'next_slide': {
          if (currentIndex < totalSlides - 1) {
            if (!previewMode) {
              void recordSelfPromoEvent(
                campaign.id,
                'cta_click',
                slide.id ?? null
              );
            }
            goNext();
          } else {
            if (!canDismiss) return;
            if (!previewMode) {
              void recordSelfPromoEvent(
                campaign.id,
                'cta_click',
                slide.id ?? null
              );
            }
            finishClose(false);
          }
          return;
        }

        case 'dismiss': {
          if (!canDismiss) return;
          if (!previewMode && !closedRef.current) {
            void recordSelfPromoEvent(
              campaign.id,
              'dismiss',
              slide.id ?? null
            );
          }
          finishClose(false);
          return;
        }

        case 'link': {
          if (previewMode) {
            toast.info(
              `Vista previa: abriría ${slide.cta_url || 'enlace configurado'}`
            );
            return;
          }
          if (user?.id) {
            markSelfPromoCampaignCompleted(
              user.id,
              campaign.id,
              campaign.campaign_version,
              campaign.slug
            );
          }
          const eventPromise = recordSelfPromoEvent(
            campaign.id,
            'cta_click',
            slide.id ?? null
          );
          if (slide.cta_url) {
            await navigateToUrl(slide.cta_url, eventPromise);
          } else {
            finishClose(false);
          }
          return;
        }

        case 'copy_template': {
          if (previewMode) {
            toast.info(
              slide.template_id
                ? `Vista previa: copiaría la colección #${slide.template_id}`
                : 'Vista previa: acción copiar colección'
            );
            return;
          }
          if (!slide.template_id) {
            toast.error('No se encontró la plantilla asociada a esta colección.');
            return;
          }

          setCopyingTemplateId(slide.template_id);
          const eventPromise = recordSelfPromoEvent(
            campaign.id,
            'copy_template',
            slide.id ?? null
          );

          try {
            const copyId = await copyTemplate(String(slide.template_id));
            if (user?.id) {
              markSelfPromoCampaignCompleted(
                user.id,
                campaign.id,
                campaign.campaign_version,
                campaign.slug
              );
            }
            toast.success('¡Colección copiada a tus álbumes!');
            await Promise.race([
              eventPromise,
              new Promise<void>((resolve) => setTimeout(resolve, 300)),
            ]);
            finishClose(true);
            router.push(`/mis-plantillas/${copyId}`);
          } catch (error) {
            toast.error(
              error instanceof Error
                ? error.message
                : 'Error al copiar la colección.'
            );
            setCopyingTemplateId(null);
          }
          return;
        }
      }
    },
    [
      copyingTemplateId,
      canDismiss,
      previewMode,
      user?.id,
      campaign.id,
      campaign.campaign_version,
      campaign.slug,
      currentIndex,
      totalSlides,
      goNext,
      finishClose,
      navigateToUrl,
      copyTemplate,
      router,
    ]
  );

  const handleSecondaryCtaClick = useCallback(
    async (slide: SelfPromoSlide) => {
      if (copyingTemplateId !== null || !slide.secondary_cta_url) return;
      if (previewMode) {
        toast.info(`Vista previa: abriría ${slide.secondary_cta_url}`);
        return;
      }
      const eventPromise = recordSelfPromoEvent(
        campaign.id,
        'cta_click',
        slide.id ?? null
      );
      await navigateToUrl(slide.secondary_cta_url, eventPromise);
    },
    [copyingTemplateId, previewMode, campaign.id, navigateToUrl]
  );

  const handleBackdropClick = (e: MouseEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    handleDismiss();
  };

  const handleDragEnd = (
    _: globalThis.MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (totalSlides <= 1 || copyingTemplateId !== null) return;
    const { offset, velocity } = info;
    if (
      offset.x < -SWIPE_DISTANCE_THRESHOLD ||
      velocity.x < -SWIPE_VELOCITY_THRESHOLD
    ) {
      goNext();
    } else if (
      offset.x > SWIPE_DISTANCE_THRESHOLD ||
      velocity.x > SWIPE_VELOCITY_THRESHOLD
    ) {
      goPrev();
    }
  };

  if (totalSlides === 0 || !currentSlide) {
    return null;
  }

  const isCopyingThisSlide =
    copyingTemplateId !== null &&
    currentSlide.template_id !== null &&
    copyingTemplateId === currentSlide.template_id;

  const isHeroSlide = currentSlide.slide_type === 'hero';
  const showOfficialOverlayBadge =
    currentSlide.slide_type === 'template_spotlight' ||
    Boolean(currentSlide.badge_text?.toUpperCase().includes('OFICIAL'));

  const renderPrimaryCta = (slide: SelfPromoSlide) => {
    if (!slide.cta_text && slide.cta_action !== 'copy_template') {
      return null;
    }

    const label =
      slide.cta_text ||
      (slide.cta_action === 'copy_template'
        ? 'COPIAR COLECCIÓN'
        : slide.cta_action === 'next_slide'
          ? 'SIGUIENTE'
          : 'CONTINUAR');

    const isDismissBlocked =
      (slide.cta_action === 'dismiss' ||
        (slide.cta_action === 'next_slide' && !canGoNext)) &&
      !canDismiss;

    return (
      <div className="mt-4">
        <button
          type="button"
          data-testid="self-promo-primary-cta"
          onClick={() => void handlePrimaryCtaClick(slide)}
          disabled={copyingTemplateId !== null || isDismissBlocked}
          className="w-full py-3 sm:py-3.5 px-5 bg-[#FFC000] hover:bg-[#E5AC00] text-black border-2 border-black font-black text-xs sm:text-sm uppercase tracking-wide rounded-xl shadow-[0_3px_0_#000] hover:shadow-[0_4px_0_#000] active:translate-y-[1px] active:shadow-none transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed"
        >
          {slide.cta_action === 'copy_template' ? (
            isCopyingThisSlide ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                <span>Copiando colección...</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4 stroke-[2.5] shrink-0" />
                <span className="truncate">{label}</span>
              </>
            )
          ) : slide.cta_action === 'link' &&
            slide.cta_url &&
            isExternalUrl(slide.cta_url) ? (
            <>
              <span className="truncate">{label}</span>
              <ExternalLink className="h-4 w-4 stroke-[2.5] shrink-0" />
            </>
          ) : slide.cta_action === 'dismiss' ? (
            <span className="truncate">
              {isDismissBlocked && secondsLeft > 0
                ? `${label} (${secondsLeft}s)`
                : label}
            </span>
          ) : (
            <>
              <span className="truncate">
                {isDismissBlocked && secondsLeft > 0
                  ? `${label} (${secondsLeft}s)`
                  : label}
              </span>
              {!isDismissBlocked && (
                <ArrowRight className="h-4 w-4 stroke-[2.5] shrink-0" />
              )}
            </>
          )}
        </button>

        {slide.secondary_cta_text && slide.secondary_cta_url && (
          <button
            type="button"
            data-testid="self-promo-secondary-cta"
            onClick={() => void handleSecondaryCtaClick(slide)}
            disabled={copyingTemplateId !== null}
            className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 py-1 text-xs sm:text-sm font-bold text-gray-600 dark:text-gray-300 hover:text-gray-950 dark:hover:text-[#FFC000] transition-colors cursor-pointer disabled:opacity-50"
          >
            <span>{slide.secondary_cta_text}</span>
            {!slide.secondary_cta_text.includes('→') && (
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            )}
          </button>
        )}
      </div>
    );
  };

  const renderHighlightPills = (highlights: SelfPromoHighlight[]) => {
    if (!highlights || highlights.length === 0) return null;
    return (
      <div className="mt-3.5 flex flex-wrap gap-1.5 sm:gap-2">
        {highlights.map((item, idx) => (
          <span
            key={`${item.title}-${idx}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50/90 dark:bg-gray-800 border border-amber-200/80 dark:border-gray-700 text-[11px] sm:text-xs font-bold text-gray-800 dark:text-gray-200"
          >
            <span className="flex items-center justify-center w-4 h-4 rounded-full bg-[#FFC000] text-black shrink-0">
              {renderHighlightIcon(
                isHeroSlide ? 'check' : item.icon,
                'h-2.5 w-2.5 stroke-[3]'
              )}
            </span>
            <span>{item.title}</span>
          </span>
        ))}
      </div>
    );
  };

  const renderSlideBody = (slide: SelfPromoSlide) => {
    if (slide.slide_type === 'hero') {
      const leftFanImage = slide.secondary_images?.[0] || null;
      const rightFanImage = slide.secondary_images?.[1] || null;
      const hasFanImages = Boolean(leftFanImage || rightFanImage);

      return (
        <div className="flex flex-col">
          {/* Hero artwork stage: 3-card fan if secondary_images are configured, or full-bleed 1200x630 banner */}
          {hasFanImages ? (
            <div className="relative rounded-2xl bg-gradient-to-br from-amber-50 via-yellow-50/80 to-amber-100/70 dark:from-gray-800 dark:via-gray-900 dark:to-amber-950/35 border border-amber-200/80 dark:border-amber-500/20 px-3 sm:px-5 pt-10 pb-5 mb-4 overflow-hidden">
              {/* Soft golden sunlit radial glow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 w-64 h-40 rounded-full bg-[#FFC000]/25 blur-2xl"
              />

              {slide.meta_pill && (
                <div className="absolute top-2.5 right-2.5 z-20 inline-flex items-center px-2.5 py-1 rounded-full bg-gray-950/90 text-[#FFC000] text-[10px] sm:text-[11px] font-black uppercase tracking-wider shadow-md border border-[#FFC000]/30">
                  {slide.meta_pill}
                </div>
              )}

              <div className="relative flex items-center justify-center h-[130px] min-[380px]:h-[148px] sm:h-[180px]">
                {leftFanImage && (
                  <div className="absolute left-0 sm:left-2 top-1/2 -translate-y-1/2 w-[44%] aspect-video rounded-xl overflow-hidden border-2 border-white dark:border-gray-700 shadow-lg -rotate-6 bg-white dark:bg-gray-900 z-0">
                    <img
                      src={leftFanImage}
                      alt=""
                      draggable={false}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                {rightFanImage && (
                  <div className="absolute right-0 sm:right-2 top-1/2 -translate-y-1/2 w-[44%] aspect-video rounded-xl overflow-hidden border-2 border-white dark:border-gray-700 shadow-lg rotate-6 bg-white dark:bg-gray-900 z-0">
                    <img
                      src={rightFanImage}
                      alt=""
                      draggable={false}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                {slide.image_url && (
                  <div className="relative z-10 w-[62%] sm:w-[60%] aspect-video rounded-xl overflow-hidden border-[3px] border-[#FFC000] ring-2 ring-white/95 dark:ring-gray-900 shadow-[0_14px_30px_-8px_rgba(0,0,0,0.4)] bg-white dark:bg-gray-900">
                    <img
                      src={slide.image_url}
                      alt={slide.title}
                      draggable={false}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
              </div>
            </div>
          ) : (
            slide.image_url && (
              <div className="relative rounded-2xl overflow-hidden border-2 border-black dark:border-[#FFC000]/60 bg-[#FFF8E1] dark:bg-gray-800 shadow-[0_8px_24px_-8px_rgba(0,0,0,0.22)] mb-4">
                {slide.meta_pill && (
                  <div className="absolute top-2.5 right-2.5 z-20 inline-flex items-center px-2.5 py-1 rounded-full bg-gray-950/90 text-[#FFC000] text-[10px] sm:text-[11px] font-black uppercase tracking-wider shadow-md border border-[#FFC000]/30">
                    {slide.meta_pill}
                  </div>
                )}
                <div className="relative w-full aspect-[1200/630]">
                  <img
                    src={slide.image_url}
                    alt={slide.title}
                    draggable={false}
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            )
          )}

          <h2 className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white leading-tight tracking-tight">
            {slide.title}
          </h2>

          {slide.subtitle && (
            <p className="mt-2 text-xs sm:text-sm font-medium text-gray-600 dark:text-gray-300 leading-relaxed">
              {slide.subtitle}
            </p>
          )}

          {renderHighlightPills(slide.highlights)}
          {renderPrimaryCta(slide)}
        </div>
      );
    }

    if (slide.slide_type === 'features') {
      return (
        <div className="flex flex-col">
          {slide.meta_pill && (
            <span className="mb-1.5 inline-flex self-start items-center px-2.5 py-0.5 rounded-md bg-amber-100/90 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 text-[10px] font-black uppercase tracking-wider border border-amber-200/80 dark:border-amber-700/40">
              {slide.meta_pill}
            </span>
          )}

          <h2 className="text-xl sm:text-2xl font-black text-gray-900 dark:text-white leading-tight tracking-tight">
            {slide.title}
          </h2>

          {slide.subtitle && (
            <p className="mt-1.5 text-xs sm:text-sm font-medium text-gray-600 dark:text-gray-300 leading-relaxed">
              {slide.subtitle}
            </p>
          )}

          {slide.highlights && slide.highlights.length > 0 && (
            <div className="mt-3.5 space-y-2.5">
              {slide.highlights.map((item, idx) => (
                <div
                  key={`${item.title}-${idx}`}
                  className="flex items-start gap-3 p-3 rounded-2xl bg-gray-50/95 dark:bg-gray-800/75 border border-gray-200/80 dark:border-gray-700/80"
                >
                  <div
                    className={`flex items-center justify-center w-9 h-9 rounded-xl border shrink-0 mt-0.5 ${getFeatureIconTileClasses(
                      item.icon
                    )}`}
                  >
                    {renderHighlightIcon(item.icon, 'h-4.5 w-4.5 stroke-[2.25]')}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-xs sm:text-sm font-extrabold text-gray-900 dark:text-white leading-snug">
                      {item.title}
                    </h3>
                    {item.description && (
                      <p className="mt-0.5 text-[11px] sm:text-xs font-medium text-gray-600 dark:text-gray-300 leading-relaxed">
                        {item.description}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {renderPrimaryCta(slide)}
        </div>
      );
    }

    // 'template_spotlight' and 'custom'
    return (
      <div className="flex flex-col">
        {slide.image_url && (
          <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-gradient-to-br from-amber-50 via-white to-amber-100/60 dark:from-gray-800 dark:via-gray-900 dark:to-gray-800 border border-amber-200/80 dark:border-gray-700 shadow-sm mb-4">
            <img
              src={slide.image_url}
              alt={slide.title}
              draggable={false}
              className="w-full h-full object-contain"
            />

            {showOfficialOverlayBadge && (
              <div className="absolute top-2.5 left-2.5 z-10 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] sm:text-[11px] font-black uppercase tracking-wide bg-gradient-to-r from-amber-400 via-[#FFC000] to-yellow-400 text-black shadow-md ring-1 ring-black/20">
                <ShieldCheck className="h-3.5 w-3.5 stroke-[2.5] shrink-0" />
                <span>OFICIAL</span>
              </div>
            )}

            {slide.meta_pill && (
              <div className="absolute top-2.5 right-2.5 z-10 inline-flex items-center px-2.5 py-1 rounded-full bg-gray-950/90 text-[#FFC000] text-[10px] sm:text-[11px] font-black uppercase tracking-wider shadow-md border border-[#FFC000]/30 backdrop-blur-xs">
                {slide.meta_pill}
              </div>
            )}
          </div>
        )}

        {!slide.image_url && slide.meta_pill && (
          <span className="mb-1.5 inline-flex self-start items-center px-2.5 py-0.5 rounded-full bg-gray-950 text-[#FFC000] text-[10px] font-black uppercase tracking-wider">
            {slide.meta_pill}
          </span>
        )}

        <h2 className="text-lg sm:text-xl font-black text-gray-900 dark:text-white leading-tight tracking-tight">
          {slide.title}
        </h2>

        {slide.subtitle && (
          <p className="mt-1.5 text-xs sm:text-sm font-medium text-gray-600 dark:text-gray-300 leading-relaxed line-clamp-3">
            {slide.subtitle}
          </p>
        )}

        {renderHighlightPills(slide.highlights)}
        {renderPrimaryCta(slide)}
      </div>
    );
  };

  return (
    <AnimatePresence>
      {!isClosing && (
        <motion.div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={campaign.name || 'Novedades CambioCromos'}
          tabIndex={-1}
          data-testid="self-promo-interstitial-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={handleBackdropClick}
          className={`fixed inset-0 z-[var(--z-interstitial,10000)] bg-black/75 backdrop-blur-md flex flex-col items-center justify-center p-3 sm:p-6 select-none overflow-hidden ${
            canDismiss ? 'cursor-pointer' : 'cursor-default'
          }`}
          style={{
            paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))',
            paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))',
            paddingLeft: 'max(0.75rem, env(safe-area-inset-left, 0px))',
            paddingRight: 'max(0.75rem, env(safe-area-inset-right, 0px))',
          }}
        >
          {/* Ambient golden glow behind the card */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden"
          >
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] h-[520px] bg-[#FFC000]/12 rounded-full blur-3xl" />
          </div>

          {/* Centered [prevBtn] [card] [nextBtn] wrapper so desktop arrows never clip or cover artwork */}
          <div
            className="relative z-10 flex items-center justify-center gap-3 sm:gap-5 w-full max-w-[660px]"
            onClick={handleBackdropClick}
          >
            {/* Desktop Left External Flanking Arrow */}
            {totalSlides > 1 && (
              <button
                type="button"
                data-testid="self-promo-prev-desktop"
                aria-label="Diapositiva anterior"
                onClick={(e) => {
                  e.stopPropagation();
                  goPrev();
                }}
                disabled={!canGoPrev || copyingTemplateId !== null}
                className={`hidden sm:flex shrink-0 items-center justify-center w-11 h-11 rounded-full transition-all duration-150 ${
                  canGoPrev
                    ? 'bg-white/95 dark:bg-gray-800/95 text-gray-900 dark:text-white border-2 border-white/80 hover:border-[#FFC000] hover:bg-[#FFC000] hover:text-black shadow-lg hover:scale-105 active:scale-95 cursor-pointer'
                    : 'bg-white/15 text-white/40 border border-white/25 cursor-not-allowed'
                }`}
              >
                <ChevronLeft className="h-5 w-5 stroke-[2.5]" />
              </button>
            )}

            {/* Main Spotlight Modal Card */}
            <motion.div
              data-testid="self-promo-interstitial-card"
              initial={{ scale: 0.94, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.96, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 26 }}
              onClick={(e) => e.stopPropagation()}
              className="relative min-w-0 w-full max-w-[420px] sm:max-w-[520px] max-h-[calc(100dvh-1.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] flex flex-col bg-white dark:bg-gray-900 rounded-3xl border-t-4 border-t-[#FFC000] border border-gray-200/80 dark:border-gray-700 shadow-[0_25px_70px_-15px_rgba(0,0,0,0.85)] overflow-hidden cursor-default"
            >
              {/* Segmented Story Progress Bar */}
              {totalSlides > 1 && (
                <div
                  className="shrink-0 px-4 sm:px-6 pt-3.5 pb-1 flex items-center gap-1.5"
                  role="tablist"
                  aria-label="Progreso de diapositivas"
                >
                  {slides.map((s, idx) => {
                    const isCompletedOrActive = idx <= currentIndex;
                    return (
                      <button
                        key={s.id || `seg-${idx}`}
                        type="button"
                        role="tab"
                        aria-selected={idx === currentIndex}
                        aria-label={`Ir a diapositiva ${idx + 1} de ${totalSlides}: ${s.title}`}
                        onClick={() => goToSlide(idx)}
                        disabled={copyingTemplateId !== null}
                        className="group flex-1 py-1.5 -my-1.5 cursor-pointer focus:outline-none disabled:cursor-not-allowed"
                      >
                        <span
                          className={`block h-1.5 w-full rounded-full transition-colors duration-200 ${
                            isCompletedOrActive
                              ? 'bg-[#FFC000]'
                              : 'bg-gray-200 dark:bg-gray-700 group-hover:bg-[#FFC000]/50'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Header Bar: Top-Left Badge + Top-Right Hint & Dismiss/Countdown */}
              <div className="shrink-0 px-4 sm:px-6 pt-2.5 pb-3 flex items-center justify-between gap-2">
                <div className="min-w-0 flex items-center">
                  {isHeroSlide ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50/95 dark:bg-amber-950/50 border border-[#FFC000] text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-gray-900 dark:text-amber-100 shadow-xs max-w-full">
                      <img
                        src="/assets/LogoBlanco.png"
                        alt="CambioCromos"
                        draggable={false}
                        className="h-4 w-4 object-contain shrink-0"
                      />
                      <span className="truncate">
                        {currentSlide.badge_text || 'NOVEDADES · CAMBIOCROMOS'}
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFC000] border-2 border-black text-[10px] sm:text-[11px] font-black uppercase tracking-wider text-black shadow-[0_2px_0_#000] max-w-full">
                      <ShieldCheck className="h-3.5 w-3.5 stroke-[2.5] shrink-0" />
                      <span className="truncate">
                        {currentSlide.badge_text || 'OFICIAL'}
                      </span>
                    </span>
                  )}
                </div>

                <div
                  className="flex items-center gap-2 shrink-0"
                  aria-live="polite"
                >
                  {canDismiss && (
                    <span className="hidden sm:inline text-[11px] font-medium text-gray-400 dark:text-gray-500 whitespace-nowrap">
                      {closeHintLabel}
                    </span>
                  )}

                  {totalSlides > 1 && (
                    <span className="sm:hidden text-xs font-bold text-gray-400 dark:text-gray-500 tabular-nums">
                      {currentIndex + 1} / {totalSlides}
                    </span>
                  )}

                  {secondsLeft > 0 ? (
                    <div
                      data-testid="self-promo-countdown"
                      className="flex items-center justify-center min-w-[34px] h-[34px] px-2 rounded-full bg-amber-50 dark:bg-gray-800 text-gray-900 dark:text-amber-200 font-black text-xs border-2 border-[#FFC000] tabular-nums"
                      title={`Podrás cerrar en ${secondsLeft}s`}
                    >
                      {secondsLeft}s
                    </div>
                  ) : (
                    <button
                      ref={closeBtnRef}
                      type="button"
                      data-testid="self-promo-close-btn"
                      aria-label={closeAriaLabel}
                      onClick={() => handleDismiss()}
                      disabled={copyingTemplateId !== null}
                      className="flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white dark:bg-gray-800 hover:bg-[#FFC000] text-gray-800 dark:text-gray-100 hover:text-black border-2 border-[#FFC000] shadow-xs transition-all duration-150 hover:scale-105 active:scale-95 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFC000] focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <X className="h-4 w-4 sm:h-4.5 sm:w-4.5 stroke-[2.5]" />
                    </button>
                  )}
                </div>
              </div>

              {/* Scrollable Swipeable Slide Body */}
              <div
                ref={bodyScrollRef}
                className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain px-4 sm:px-6 pb-4"
              >
                <motion.div
                  key={currentSlide.id || `slide-${currentIndex}`}
                  initial={
                    hasNavigated
                      ? { opacity: 0, x: direction >= 0 ? 28 : -28 }
                      : false
                  }
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  drag={
                    totalSlides > 1 && copyingTemplateId === null ? 'x' : false
                  }
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.18}
                  dragDirectionLock
                  onDragEnd={handleDragEnd}
                  className={totalSlides > 1 ? 'touch-pan-y' : undefined}
                >
                  {renderSlideBody(currentSlide)}
                </motion.div>
              </div>

              {/* Footer Strip inside Card */}
              <div
                className={`shrink-0 px-4 sm:px-6 py-3 border-t border-gray-100 dark:border-gray-800 bg-gray-50/75 dark:bg-gray-900/95 flex items-center gap-2 ${
                  totalSlides === 1 ? 'justify-center' : 'justify-between'
                }`}
              >
                {/* Left: Clickable pagination dots (desktop) or compact mobile nav buttons */}
                {totalSlides > 1 && (
                  <div className="flex items-center gap-1.5 min-w-0">
                    {/* Desktop pagination dots */}
                    <div className="hidden sm:flex items-center gap-1">
                      {slides.map((s, idx) => {
                        const isActive = idx === currentIndex;
                        return (
                          <button
                            key={s.id || `dot-${idx}`}
                            type="button"
                            aria-label={`Diapositiva ${idx + 1} de ${totalSlides}`}
                            aria-current={isActive ? 'step' : undefined}
                            onClick={() => goToSlide(idx)}
                            disabled={copyingTemplateId !== null}
                            className={`h-2 rounded-full transition-all duration-200 cursor-pointer disabled:cursor-not-allowed ${
                              isActive
                                ? 'w-5 bg-[#FFC000]'
                                : 'w-2 bg-gray-300 dark:bg-gray-600 hover:bg-[#FFC000]/60'
                            }`}
                          />
                        );
                      })}
                    </div>

                    {/* Mobile accessible prev/next fallback buttons */}
                    <div className="flex sm:hidden items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="self-promo-prev-mobile"
                        aria-label="Diapositiva anterior"
                        onClick={goPrev}
                        disabled={!canGoPrev || copyingTemplateId !== null}
                        className="flex items-center justify-center w-8 h-8 rounded-full border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed active:scale-95 transition-transform"
                      >
                        <ChevronLeft className="h-4 w-4 stroke-[2.5]" />
                      </button>
                      <button
                        type="button"
                        data-testid="self-promo-next-mobile"
                        aria-label="Siguiente diapositiva"
                        onClick={goNext}
                        disabled={!canGoNext || copyingTemplateId !== null}
                        className={`flex items-center justify-center w-8 h-8 rounded-full border transition-transform active:scale-95 ${
                          canGoNext
                            ? 'border-black bg-[#FFC000] text-black shadow-[0_1px_0_#000] cursor-pointer'
                            : 'border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-400 opacity-35 cursor-not-allowed'
                        }`}
                      >
                        <ChevronRight className="h-4 w-4 stroke-[2.5]" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Center: Slide counter & arrow/swipe hint */}
                {totalSlides > 1 && (
                  <p className="text-[11px] font-semibold text-gray-400 dark:text-gray-500 text-center truncate tabular-nums">
                    <span className="hidden sm:inline">
                      {currentIndex + 1} / {totalSlides} · Usa las flechas o
                      desliza →
                    </span>
                    <span className="sm:hidden">
                      {currentIndex + 1} / {totalSlides}
                    </span>
                  </p>
                )}

                {/* Dismiss button: "Ahora no" for 1-slide promos, "Saltar" for multi-slide carousels */}
                <button
                  type="button"
                  data-testid="self-promo-skip-btn"
                  onClick={() => handleDismiss()}
                  disabled={!canDismiss}
                  className={
                    totalSlides === 1
                      ? 'w-full sm:w-auto py-1.5 px-5 rounded-xl text-xs sm:text-sm font-bold text-gray-600 dark:text-gray-300 hover:text-gray-950 dark:hover:text-white hover:bg-gray-200/70 dark:hover:bg-gray-800 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed'
                      : 'shrink-0 text-xs font-bold text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white underline underline-offset-4 decoration-gray-300 dark:decoration-gray-600 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:no-underline px-1 py-0.5'
                  }
                >
                  {totalSlides === 1
                    ? secondsLeft > 0
                      ? `${notNowLabel} (${secondsLeft}s)`
                      : notNowLabel
                    : secondsLeft > 0
                      ? `${skipLabel} (${secondsLeft}s)`
                      : skipLabel}
                </button>
              </div>
            </motion.div>

            {/* Desktop Right External Flanking Arrow */}
            {totalSlides > 1 && (
              <button
                type="button"
                data-testid="self-promo-next-desktop"
                aria-label="Siguiente diapositiva"
                onClick={(e) => {
                  e.stopPropagation();
                  goNext();
                }}
                disabled={!canGoNext || copyingTemplateId !== null}
                className={`hidden sm:flex shrink-0 items-center justify-center w-11 h-11 rounded-full transition-all duration-150 ${
                  canGoNext
                    ? 'bg-white text-gray-900 border-2 border-[#FFC000] shadow-[0_0_24px_rgba(255,192,0,0.45)] hover:bg-[#FFC000] hover:text-black hover:scale-105 active:scale-95 cursor-pointer'
                    : 'bg-white/15 text-white/40 border border-white/25 cursor-not-allowed'
                }`}
              >
                <ChevronRight className="h-5 w-5 stroke-[2.5]" />
              </button>
            )}
          </div>

          {/* Mobile subtle bottom swipe hint below the card */}
          {totalSlides > 1 && (
            <div className="sm:hidden relative z-10 mt-2.5 flex justify-center pointer-events-none">
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/20 text-[11px] font-semibold text-white/90 shadow-sm">
                ← Desliza con el dedo →
              </span>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
