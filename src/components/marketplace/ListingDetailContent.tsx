'use client';

import { ModernCard, ModernCardContent } from '@/components/ui/modern-card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { VisuallyHidden } from '@radix-ui/react-visually-hidden';
import Image from 'next/image';
import Link from 'next/link';
import {
  Calendar,
  ArrowRight,
  ArrowLeft,
  Trash,
  ChevronLeft,
  ChevronRight,
  X,
  ZoomIn,
  ShieldCheck,
  Globe,
  Sparkles,
} from 'lucide-react';
import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Listing } from '@/types/v1.6.0';
import { ShareButton } from '@/components/marketplace/ShareButton';
import { useUser, useSupabaseClient } from '@/components/providers/SupabaseProvider';
import { logger } from '@/lib/logger';
import { cn } from '@/lib/utils';

export interface GalleryImageItem {
  id?: number | string;
  image_url: string;
  thumbnail_url?: string | null;
  role?: string | null;
  sort_order?: number;
}

export interface DetailCardAttributes {
  language?: string;
  finish?: string;
  slab_company?: string;
  slab_grade?: string;
  [key: string]: string | undefined;
}

export type DetailListing = Listing & {
  condition?: string | null;
  card_attributes?: DetailCardAttributes | null;
  images?: GalleryImageItem[];
};

const CONDITION_DISPLAY: Record<
  string,
  { label: string; fullName: string; badgeClass: string }
> = {
  MT: {
    label: 'MT',
    fullName: 'Mint',
    badgeClass:
      'bg-emerald-100 text-emerald-900 border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-500/70',
  },
  NM: {
    label: 'NM',
    fullName: 'Near Mint',
    badgeClass:
      'bg-green-100 text-green-900 border-green-500 dark:bg-green-950/60 dark:text-green-300 dark:border-green-500/70',
  },
  EX: {
    label: 'EX',
    fullName: 'Excellent',
    badgeClass:
      'bg-lime-100 text-lime-900 border-lime-500 dark:bg-lime-950/60 dark:text-lime-300 dark:border-lime-500/70',
  },
  GD: {
    label: 'GD',
    fullName: 'Good',
    badgeClass:
      'bg-amber-100 text-amber-900 border-amber-500 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-500/70',
  },
  LP: {
    label: 'LP',
    fullName: 'Light Played',
    badgeClass:
      'bg-orange-100 text-orange-900 border-orange-500 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-500/70',
  },
  PL: {
    label: 'PL',
    fullName: 'Played',
    badgeClass:
      'bg-red-100 text-red-900 border-red-500 dark:bg-red-950/60 dark:text-red-300 dark:border-red-500/70',
  },
  PO: {
    label: 'PO',
    fullName: 'Poor',
    badgeClass:
      'bg-rose-100 text-rose-900 border-rose-600 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-500/70',
  },
  GRADED: {
    label: 'GRADED',
    fullName: 'Slab Certificado',
    badgeClass:
      'bg-indigo-100 text-indigo-900 border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-400/70',
  },
};

function getRoleDisplayLabel(role: string | null | undefined, index: number): string {
  if (index === 0 && (!role || role === 'front')) return 'Frontal';
  switch (role) {
    case 'front':
      return 'Frontal';
    case 'back':
      return 'Reverso';
    case 'slab_label':
      return 'Slab';
    case 'detail':
      return 'Detalle';
    default:
      return `Foto ${index + 1}`;
  }
}

/**
 * Reusable EU Condition pill + Card Attributes chips (Language / Finish / Slab Grade).
 * Exported so both authenticated (`/marketplace/[id]`) and public (`/explorar/[id]`) detail
 * pages stay visually identical.
 */
export function ListingConditionBadges({
  condition,
  cardAttributes,
  className,
}: {
  condition?: string | null;
  cardAttributes?: DetailCardAttributes | null;
  className?: string;
}) {
  const condMeta = condition ? CONDITION_DISPLAY[condition.toUpperCase()] : undefined;
  const language = cardAttributes?.language?.trim() || '';
  const finish = cardAttributes?.finish?.trim() || '';
  const slabCompany = cardAttributes?.slab_company?.trim() || '';
  const slabGrade = cardAttributes?.slab_grade?.trim() || '';
  const slabLabel = [slabCompany, slabGrade].filter(Boolean).join(' ');

  if (!condMeta && !language && !finish && !slabLabel) {
    return null;
  }

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      {condMeta && (
        <span
          className={cn(
            'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-black border-2 shadow-xs',
            condMeta.badgeClass
          )}
        >
          {condition?.toUpperCase() === 'GRADED' && (
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{condMeta.label}</span>
          <span className="font-semibold opacity-80">· {condMeta.fullName}</span>
        </span>
      )}

      {slabLabel && (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-black bg-indigo-600 text-white border-2 border-black shadow-xs">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          {slabLabel}
        </span>
      )}

      {language && (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-200 border border-gray-300 dark:border-gray-600">
          <Globe className="h-3 w-3 text-gray-500 dark:text-gray-400" />
          {language}
        </span>
      )}

      {finish && (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-700/70">
          <Sparkles className="h-3 w-3 text-amber-600 dark:text-amber-400" />
          {finish}
        </span>
      )}
    </div>
  );
}

// ============================================================================
// Multi-Photo Gallery + Fullscreen Lightbox (pinch-zoom, swipe, keyboard nav)
// ============================================================================

function getTouchDistance(t1: React.Touch, t2: React.Touch) {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}

function getTouchMidpoint(t1: React.Touch, t2: React.Touch) {
  return {
    x: (t1.clientX + t2.clientX) / 2,
    y: (t1.clientY + t2.clientY) / 2,
  };
}

interface ListingPhotoGalleryProps {
  images: GalleryImageItem[];
  title: string;
  isHighlighted?: boolean;
}

export function ListingPhotoGallery({
  images,
  title,
  isHighlighted = false,
}: ListingPhotoGalleryProps) {
  const validImages = useMemo(
    () => images.filter((img) => Boolean(img.image_url)),
    [images]
  );

  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Keep activeIndex in bounds when images array updates
  useEffect(() => {
    if (activeIndex >= validImages.length && validImages.length > 0) {
      setActiveIndex(0);
    }
  }, [activeIndex, validImages.length]);

  const total = validImages.length;
  const currentImage = validImages[activeIndex] ?? validImages[0] ?? null;

  const goPrev = useCallback(() => {
    if (total <= 1) return;
    setActiveIndex((prev) => (prev - 1 + total) % total);
  }, [total]);

  const goNext = useCallback(() => {
    if (total <= 1) return;
    setActiveIndex((prev) => (prev + 1) % total);
  }, [total]);

  // Inline stage horizontal touch swipe
  const stageTouchStartRef = useRef<{ x: number; y: number } | null>(null);
  const handleStageTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1 && total > 1) {
      stageTouchStartRef.current = {
        x: e.touches[0].clientX,
        y: e.touches[0].clientY,
      };
    }
  };
  const handleStageTouchEnd = (e: React.TouchEvent) => {
    if (!stageTouchStartRef.current || e.changedTouches.length === 0) return;
    const dx = e.changedTouches[0].clientX - stageTouchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - stageTouchStartRef.current.y;
    stageTouchStartRef.current = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) goNext();
      else goPrev();
    }
  };

  // Fullscreen Lightbox zoom/pan/swipe state
  const [scale, setScale] = useState(1);
  const [translate, setTranslate] = useState({ x: 0, y: 0 });
  const scaleRef = useRef(1);
  const translateRef = useRef({ x: 0, y: 0 });
  const initialDistRef = useRef(0);
  const initialScaleRef = useRef(1);
  const initialMidRef = useRef({ x: 0, y: 0 });
  const initialTranslateRef = useRef({ x: 0, y: 0 });
  const panStartRef = useRef({ x: 0, y: 0 });
  const isPanningRef = useRef(false);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastTapRef = useRef(0);
  const lightboxContainerRef = useRef<HTMLDivElement>(null);

  const resetZoom = useCallback(() => {
    scaleRef.current = 1;
    translateRef.current = { x: 0, y: 0 };
    setScale(1);
    setTranslate({ x: 0, y: 0 });
  }, []);

  // Reset zoom whenever user navigates to a different photo
  useEffect(() => {
    resetZoom();
  }, [activeIndex, resetZoom]);

  // Keyboard navigation while lightbox is open
  useEffect(() => {
    if (!lightboxOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'Escape') {
        resetZoom();
        setLightboxOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxOpen, goPrev, goNext, resetZoom]);

  const handleLightboxTouchStart = useCallback(
    (e: React.TouchEvent) => {
      if (e.touches.length === 2) {
        isPanningRef.current = false;
        swipeStartRef.current = null;
        initialDistRef.current = getTouchDistance(e.touches[0], e.touches[1]);
        initialScaleRef.current = scaleRef.current;
        initialMidRef.current = getTouchMidpoint(e.touches[0], e.touches[1]);
        initialTranslateRef.current = { ...translateRef.current };
        e.preventDefault();
      } else if (e.touches.length === 1) {
        const now = Date.now();
        if (now - lastTapRef.current < 300) {
          if (scaleRef.current > 1.1) {
            resetZoom();
          } else {
            const rect = lightboxContainerRef.current?.getBoundingClientRect();
            if (rect) {
              const cx = rect.left + rect.width / 2;
              const cy = rect.top + rect.height / 2;
              const tx = (cx - e.touches[0].clientX) * 1.5;
              const ty = (cy - e.touches[0].clientY) * 1.5;
              scaleRef.current = 2.5;
              translateRef.current = { x: tx, y: ty };
              setScale(2.5);
              setTranslate({ x: tx, y: ty });
            }
          }
          lastTapRef.current = 0;
          e.preventDefault();
          return;
        }
        lastTapRef.current = now;

        if (scaleRef.current > 1.1) {
          isPanningRef.current = true;
          swipeStartRef.current = null;
          panStartRef.current = {
            x: e.touches[0].clientX,
            y: e.touches[0].clientY,
          };
          initialTranslateRef.current = { ...translateRef.current };
          e.preventDefault();
        } else if (total > 1) {
          swipeStartRef.current = {
            x: e.touches[0].clientX,
            y: e.touches[0].clientY,
          };
        }
      }
    },
    [resetZoom, total]
  );

  const handleLightboxTouchMove = useCallback((e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      const ratio = dist / (initialDistRef.current || 1);
      const newScale = Math.min(Math.max(initialScaleRef.current * ratio, 1), 5);
      const mid = getTouchMidpoint(e.touches[0], e.touches[1]);
      const dx = mid.x - initialMidRef.current.x;
      const dy = mid.y - initialMidRef.current.y;

      scaleRef.current = newScale;
      translateRef.current = {
        x: initialTranslateRef.current.x + dx,
        y: initialTranslateRef.current.y + dy,
      };
      setScale(newScale);
      setTranslate({ ...translateRef.current });
      e.preventDefault();
    } else if (e.touches.length === 1 && isPanningRef.current) {
      const dx = e.touches[0].clientX - panStartRef.current.x;
      const dy = e.touches[0].clientY - panStartRef.current.y;
      translateRef.current = {
        x: initialTranslateRef.current.x + dx,
        y: initialTranslateRef.current.y + dy,
      };
      setTranslate({ ...translateRef.current });
      e.preventDefault();
    }
  }, []);

  const handleLightboxTouchEnd = useCallback(
    (e: React.TouchEvent) => {
      if (
        swipeStartRef.current &&
        scaleRef.current <= 1.05 &&
        e.changedTouches.length > 0
      ) {
        const dx = e.changedTouches[0].clientX - swipeStartRef.current.x;
        const dy = e.changedTouches[0].clientY - swipeStartRef.current.y;
        swipeStartRef.current = null;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          if (dx < 0) goNext();
          else goPrev();
          return;
        }
      }
      if (scaleRef.current <= 1.05) {
        resetZoom();
      }
      if (e.touches.length === 0) {
        isPanningRef.current = false;
      }
    },
    [goNext, goPrev, resetZoom]
  );

  return (
    <div>
      <ModernCard>
        <ModernCardContent className="p-0">
          {isHighlighted && (
            <div className="h-[3px] bg-gradient-to-r from-amber-500 via-yellow-300 to-amber-500 w-full" />
          )}
          <div
            className={cn(
              'relative min-h-[360px] sm:min-h-[420px] flex items-center justify-center rounded-lg overflow-hidden select-none',
              currentImage ? 'cursor-zoom-in' : '',
              isHighlighted
                ? 'bg-gradient-to-br from-amber-50 via-yellow-50/60 to-white dark:from-amber-950/30 dark:via-gray-900 dark:to-gray-800'
                : 'bg-white dark:bg-gray-800'
            )}
            onClick={() => currentImage && setLightboxOpen(true)}
            onTouchStart={handleStageTouchStart}
            onTouchEnd={handleStageTouchEnd}
          >
            {currentImage ? (
              <>
                <Image
                  key={currentImage.image_url}
                  src={currentImage.image_url}
                  alt={`${title} - ${getRoleDisplayLabel(currentImage.role, activeIndex)}`}
                  fill
                  sizes="(max-width: 768px) 100vw, (max-width: 1024px) 50vw, 40vw"
                  className="object-contain"
                  priority={activeIndex === 0}
                />

                {/* Top-right photo counter badge */}
                {total > 1 && (
                  <div className="absolute top-3 right-3 z-10 px-2.5 py-1 rounded-full bg-black/75 text-white backdrop-blur-sm text-xs font-black tracking-wide shadow">
                    {activeIndex + 1}/{total}
                  </div>
                )}

                {/* Bottom-left role pill */}
                {total > 1 && (
                  <div className="absolute bottom-3 left-3 z-10 px-2.5 py-1 rounded-md bg-black/70 text-white backdrop-blur-sm text-[11px] font-bold">
                    {getRoleDisplayLabel(currentImage.role, activeIndex)}
                  </div>
                )}

                {/* Bottom-right zoom hint icon */}
                <div
                  className="absolute bottom-3 right-3 z-10 p-1.5 rounded-full bg-black/55 text-white/90 backdrop-blur-sm pointer-events-none"
                  aria-hidden="true"
                >
                  <ZoomIn className="h-4 w-4" />
                </div>

                {/* Prev / Next arrows on main stage */}
                {total > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        goPrev();
                      }}
                      aria-label="Foto anterior"
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 z-10 h-9 w-9 rounded-full bg-white/90 dark:bg-gray-900/85 text-gray-900 dark:text-white border border-black/20 dark:border-gray-600 shadow-md flex items-center justify-center hover:bg-gold hover:text-black transition-colors"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        goNext();
                      }}
                      aria-label="Foto siguiente"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 z-10 h-9 w-9 rounded-full bg-white/90 dark:bg-gray-900/85 text-gray-900 dark:text-white border border-black/20 dark:border-gray-600 shadow-md flex items-center justify-center hover:bg-gold hover:text-black transition-colors"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </>
                )}
              </>
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <div className="text-9xl font-black text-gray-600 dark:text-gray-400">
                  {title.charAt(0).toUpperCase()}
                </div>
              </div>
            )}
          </div>
        </ModernCardContent>
      </ModernCard>

      {/* Thumbnail Strip */}
      {total > 1 && (
        <div
          className="flex gap-2.5 mt-3 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Galería de fotos del anuncio"
        >
          {validImages.map((img, idx) => {
            const isActive = idx === activeIndex;
            const thumbSrc = img.thumbnail_url || img.image_url;
            const roleLabel = getRoleDisplayLabel(img.role, idx);
            return (
              <button
                key={`${img.image_url}-${idx}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveIndex(idx)}
                className={cn(
                  'relative shrink-0 w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden bg-white dark:bg-gray-800 transition-all',
                  isActive
                    ? 'border-2 border-gold ring-2 ring-gold/50 opacity-100 scale-[1.02]'
                    : 'border-2 border-gray-200 dark:border-gray-700 opacity-70 hover:opacity-100'
                )}
              >
                <Image
                  src={thumbSrc}
                  alt={`${title} - ${roleLabel}`}
                  fill
                  sizes="80px"
                  className="object-contain"
                />
                <span className="absolute inset-x-0 bottom-0 bg-black/65 text-white text-[9px] font-bold py-0.5 text-center truncate px-1">
                  {roleLabel}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Fullscreen Lightbox Modal with Prev/Next, Keyboard, Swipe & Pinch-Zoom */}
      {currentImage && (
        <Dialog
          open={lightboxOpen}
          onOpenChange={(open) => {
            if (!open) {
              resetZoom();
              setLightboxOpen(false);
            }
          }}
        >
          <DialogContent className="max-w-[96vw] max-h-[96vh] p-0 border-none bg-transparent shadow-none flex items-center justify-center overflow-hidden">
            <VisuallyHidden>
              <DialogTitle>
                {title} ({activeIndex + 1}/{total})
              </DialogTitle>
            </VisuallyHidden>
            <div
              ref={lightboxContainerRef}
              className="relative w-full h-full flex items-center justify-center cursor-zoom-out touch-none"
              onClick={() => {
                if (scaleRef.current <= 1.05) {
                  resetZoom();
                  setLightboxOpen(false);
                }
              }}
              onTouchStart={handleLightboxTouchStart}
              onTouchMove={handleLightboxTouchMove}
              onTouchEnd={handleLightboxTouchEnd}
            >
              <div
                className="relative w-full h-[88vh] md:h-[92vh] will-change-transform"
                style={{
                  transform: `translate(${translate.x}px, ${translate.y}px) scale(${scale})`,
                  transition: scale === 1 ? 'transform 0.2s ease-out' : 'none',
                }}
              >
                <Image
                  key={`lb-${currentImage.image_url}`}
                  src={currentImage.image_url}
                  alt={`${title} - ${getRoleDisplayLabel(currentImage.role, activeIndex)}`}
                  fill
                  className="object-contain"
                  quality={100}
                  priority
                />
              </div>

              {/* Top-left counter + role */}
              {total > 1 && (
                <div className="absolute top-4 left-4 px-3 py-1.5 rounded-full bg-black/70 text-white text-xs font-black backdrop-blur-sm z-50 pointer-events-none">
                  {activeIndex + 1} / {total} ·{' '}
                  {getRoleDisplayLabel(currentImage.role, activeIndex)}
                </div>
              )}

              {/* Close Button */}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  resetZoom();
                  setLightboxOpen(false);
                }}
                className="absolute top-4 right-4 p-2 rounded-full bg-black/60 text-white hover:bg-black/85 transition-colors z-50"
                aria-label="Cerrar"
              >
                <X className="w-6 h-6" />
              </button>

              {/* Prev / Next Fullscreen Controls */}
              {total > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      goPrev();
                    }}
                    aria-label="Foto anterior"
                    className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/60 text-white hover:bg-gold hover:text-black transition-colors z-50"
                  >
                    <ChevronLeft className="w-6 h-6" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      goNext();
                    }}
                    aria-label="Foto siguiente"
                    className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/60 text-white hover:bg-gold hover:text-black transition-colors z-50"
                  >
                    <ChevronRight className="w-6 h-6" />
                  </button>

                  {/* Bottom dot switcher */}
                  <div
                    className="absolute bottom-5 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-sm z-50"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {validImages.map((_, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActiveIndex(idx)}
                        aria-label={`Ver foto ${idx + 1}`}
                        className={cn(
                          'h-2 rounded-full transition-all',
                          idx === activeIndex
                            ? 'w-6 bg-gold'
                            : 'w-2 bg-white/50 hover:bg-white/80'
                        )}
                      />
                    ))}
                  </div>
                </>
              )}

              {/* Touch zoom hint */}
              {scale <= 1.05 && total === 1 && (
                <div className="absolute bottom-6 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-black/40 text-white/80 text-xs pointer-events-none select-none md:hidden">
                  Pellizca para ampliar
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

// ============================================================================
// Public Detail Content (/explorar/[id])
// ============================================================================

interface ListingDetailContentProps {
  listing: DetailListing | null;
  error?: string | null;
  /** Currency symbol to show for sale prices. Defaults to '€'. */
  currencySymbol?: string;
}

export function ListingDetailContent({
  listing,
  error,
  currencySymbol = '€',
}: ListingDetailContentProps) {
  const { user } = useUser();
  const supabase = useSupabaseClient();
  const viewIncrementedRef = useRef<string | null>(null);

  // Hydrate multi-photo listing_images + condition + card_attributes on public page
  // (seamless even before SSR explorar/[id]/page.tsx passes them directly)
  const [hydratedImages, setHydratedImages] = useState<GalleryImageItem[] | null>(
    () => (listing?.images && listing.images.length > 0 ? listing.images : null)
  );
  const [hydratedCondition, setHydratedCondition] = useState<string | null>(
    () => listing?.condition ?? null
  );
  const [hydratedAttrs, setHydratedAttrs] = useState<DetailCardAttributes | null>(
    () => listing?.card_attributes ?? null
  );

  useEffect(() => {
    if (!listing) return;
    let cancelled = false;

    const needsImages = !listing.images || listing.images.length === 0;
    const needsMeta =
      listing.condition === undefined && listing.card_attributes === undefined;

    if (!needsImages && !needsMeta) return;

    void (async () => {
      try {
        const [imgsRes, metaRes] = await Promise.all([
          needsImages
            ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (supabase as any)
                .from('listing_images')
                .select('id, image_url, thumbnail_url, role, sort_order')
                .eq('listing_id', listing.id)
                .order('sort_order', { ascending: true })
            : Promise.resolve({ data: null }),
          needsMeta
            ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (supabase as any)
                .from('trade_listings')
                .select('condition, card_attributes')
                .eq('id', listing.id)
                .maybeSingle()
            : Promise.resolve({ data: null }),
        ]);

        if (cancelled) return;

        if (Array.isArray(imgsRes?.data) && imgsRes.data.length > 0) {
          setHydratedImages(imgsRes.data as GalleryImageItem[]);
        }
        if (metaRes?.data) {
          const row = metaRes.data as {
            condition?: string | null;
            card_attributes?: DetailCardAttributes | null;
          };
          if (typeof row.condition === 'string' && row.condition.length > 0) {
            setHydratedCondition(row.condition);
          }
          if (row.card_attributes && typeof row.card_attributes === 'object') {
            setHydratedAttrs(row.card_attributes);
          }
        }
      } catch {
        // Safe fallback to single image_url when migration hasn't run yet
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [listing, supabase]);

  useEffect(() => {
    if (
      listing &&
      (!user || user.id !== listing.user_id) &&
      viewIncrementedRef.current !== listing.id.toString()
    ) {
      viewIncrementedRef.current = listing.id.toString();
      const trackView = async () => {
        try {
          const { error: rpcError } = await supabase.rpc('increment_listing_views', {
            p_listing_id: listing.id,
          });
          if (rpcError) {
            logger.error('Failed to increment views via RPC on explorar detail:', rpcError);
          }
        } catch (err) {
          logger.error('Error invoking increment_listing_views on explorar detail:', err);
        }
      };
      void trackView();
    }
  }, [listing, user, supabase]);

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - date.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return 'hoy';
    if (diffDays === 1) return 'ayer';
    if (diffDays < 7) return `hace ${diffDays}d`;
    return `hace ${diffDays}d`;
  };

  if (error || !listing) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <div className="w-24 h-24 mx-auto mb-6 rounded-full bg-white dark:bg-gray-800 border-2 border-black flex items-center justify-center">
            <Trash className="h-12 w-12 text-gray-500" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
            Anuncio no encontrado
          </h2>
          <p className="text-gray-600 dark:text-gray-400 mb-6">
            {error || 'Este anuncio puede haber sido eliminado o ya no está disponible'}
          </p>
          <Link href="/explorar">
            <Button className="bg-gold text-black hover:bg-gold-light font-bold">
              Volver a Explorar
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  // Hide removed/deleted listings from public view
  if (listing.status === 'removed') {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <div className="w-24 h-24 mx-auto mb-6 rounded-full bg-white dark:bg-gray-800 border-2 border-black flex items-center justify-center">
            <Trash className="h-12 w-12 text-gray-500" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">
            Anuncio no disponible
          </h2>
          <p className="text-gray-600 dark:text-gray-400 mb-6">
            Este anuncio ya no está disponible
          </p>
          <Link href="/explorar">
            <Button className="bg-gold text-black hover:bg-gold-light font-bold">
              Volver a Explorar
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'active':
        return 'Disponible';
      case 'sold':
        return 'Completado';
      default:
        return status;
    }
  };

  const galleryImages: GalleryImageItem[] =
    hydratedImages && hydratedImages.length > 0
      ? hydratedImages
      : listing.image_url
        ? [
            {
              image_url: listing.image_url,
              thumbnail_url: listing.thumbnail_url ?? null,
              role: 'front',
              sort_order: 0,
            },
          ]
        : [];

  const effectiveCondition = hydratedCondition ?? listing.condition ?? null;
  const effectiveAttrs = hydratedAttrs ?? listing.card_attributes ?? null;

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <div className="container mx-auto px-4 py-8">
        {/* Header with back link and share */}
        <div className="flex items-center justify-between mb-6">
          <Link
            href="/explorar"
            className="inline-flex items-center gap-2 text-sm font-medium text-gray-600 dark:text-gray-400 hover:text-gold transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver al listado
          </Link>
          <ShareButton
            listingId={listing.id}
            listingTitle={listing.title}
            collectionName={listing.collection_name}
            variant="icon"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 max-w-6xl mx-auto">
          {/* Multi-Photo Gallery */}
          <div className="self-start lg:sticky lg:top-24">
            <ListingPhotoGallery
              images={galleryImages}
              title={listing.title}
              isHighlighted={Boolean(listing.is_highlighted)}
            />
          </div>

          {/* Details */}
          <div className="space-y-6">
            <div>
              {/* Status Badges */}
              <div className="flex flex-wrap gap-2 mb-4">
                <Badge
                  className={`
                    ${listing.status === 'active' ? 'bg-green-500' : ''}
                    ${listing.status === 'sold' ? 'bg-gray-500' : ''}
                    text-white uppercase border-2 border-black
                  `}
                >
                  {getStatusLabel(listing.status)}
                </Badge>

                <Badge
                  className={`
                    ${listing.is_group ? 'bg-purple-600' : 'bg-blue-600'}
                    text-white border-2 border-black
                  `}
                >
                  {listing.is_group ? 'Pack de cromos' : 'Cromo individual'}
                </Badge>

                {(listing.listing_type === 'intercambio' || listing.listing_type === 'ambos') && (
                  <Badge className="bg-gold text-black border-2 border-black">
                    🔄 Intercambio
                  </Badge>
                )}
                {(listing.listing_type === 'venta' || listing.listing_type === 'ambos') && (
                  <Badge className="bg-green-600 text-white border-2 border-black">
                    💰 Venta
                  </Badge>
                )}
              </div>

              <h1 className="text-3xl font-black text-gray-900 dark:text-white mb-3">
                {listing.title}
              </h1>

              {/* EU Condition Pill + Card Attributes Chips */}
              <ListingConditionBadges
                condition={effectiveCondition}
                cardAttributes={effectiveAttrs}
                className="mb-4"
              />

              {/* Basic Metadata */}
              <div className="flex flex-wrap gap-4 text-sm text-gray-600 dark:text-gray-400 mb-6">
                {listing.collection_name && (
                  <div>
                    <span className="font-bold">Colección:</span>{' '}
                    <span className="text-gold">{listing.collection_name}</span>
                  </div>
                )}
                <div className="flex items-center gap-1">
                  <Calendar className="h-4 w-4" />
                  Publicado {formatDate(listing.created_at)}
                </div>
              </div>

              {/* Panini Metadata Card */}
              {(listing.page_number ||
                listing.page_title ||
                listing.sticker_number ||
                listing.slot_variant ||
                listing.global_number) && (
                <ModernCard className="mb-6">
                  <ModernCardContent className="p-4">
                    <h3 className="font-bold text-gray-900 dark:text-white mb-3">
                      Detalles del Cromo
                    </h3>
                    <div className="space-y-2 text-sm">
                      {(listing.page_number || listing.page_title) && (
                        <div className="text-gray-600 dark:text-gray-400">
                          <span className="font-bold text-gray-900 dark:text-white">
                            Página:
                          </span>{' '}
                          {listing.page_number && `${listing.page_number}`}
                          {listing.page_number && listing.page_title && ' - '}
                          {listing.page_title}
                        </div>
                      )}
                      {(listing.sticker_number || listing.slot_variant) && (
                        <div className="text-gray-600 dark:text-gray-400">
                          <span className="font-bold text-gray-900 dark:text-white">
                            Número de cromo:
                          </span>{' '}
                          #{listing.sticker_number}
                          {listing.slot_variant}
                        </div>
                      )}
                      {listing.global_number && (
                        <div className="text-gray-600 dark:text-gray-400">
                          <span className="font-bold text-gray-900 dark:text-white">
                            Número global:
                          </span>{' '}
                          #{listing.global_number}
                        </div>
                      )}
                    </div>
                  </ModernCardContent>
                </ModernCard>
              )}

              {/* Description */}
              {listing.description && (
                <ModernCard className="mb-6">
                  <ModernCardContent className="p-4">
                    <h3 className="font-bold text-gray-900 dark:text-white mb-2">
                      Descripción
                    </h3>
                    <p className="text-gray-600 dark:text-gray-400 whitespace-pre-wrap">
                      {listing.description}
                    </p>
                  </ModernCardContent>
                </ModernCard>
              )}

              {/* Listing Type Info Card */}
              <ModernCard className="mb-6">
                <ModernCardContent className="p-4">
                  <h3 className="font-bold text-gray-900 dark:text-white mb-3">
                    Tipo de Anuncio
                  </h3>
                  <div className="space-y-2">
                    {(listing.listing_type === 'intercambio' ||
                      listing.listing_type === 'ambos') && (
                      <div className="flex items-center gap-2 text-sm">
                        <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-gold/15">
                          <span className="text-base">🔄</span>
                        </span>
                        <span className="text-gray-700 dark:text-gray-300">
                          Disponible para{' '}
                          <span className="font-semibold text-gold">intercambio</span>{' '}
                          con otros cromos
                        </span>
                      </div>
                    )}
                    {(listing.listing_type === 'venta' ||
                      listing.listing_type === 'ambos') && (
                      <div className="flex items-center gap-2 text-sm">
                        <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-green-100 dark:bg-green-900/30">
                          <span className="text-base">💰</span>
                        </span>
                        <span className="text-gray-700 dark:text-gray-300">
                          En venta por{' '}
                          <span className="font-bold text-green-600 dark:text-green-400 text-base">
                            {listing.price != null
                              ? `${Number(listing.price).toFixed(2)} ${currencySymbol}`
                              : '—'}
                          </span>
                        </span>
                      </div>
                    )}
                  </div>
                </ModernCardContent>
              </ModernCard>

              {/* Registration CTA */}
              <div className="bg-gold rounded-xl p-6 text-center">
                <h3 className="text-xl font-black uppercase text-black mb-2">
                  ¿Te interesa este cromo?
                </h3>
                <p className="text-black/80 font-medium mb-4">
                  Regístrate gratis para contactar al vendedor e iniciar un intercambio
                </p>
                <Button
                  asChild
                  size="lg"
                  className="bg-black hover:bg-gray-800 text-white font-black text-lg h-14 px-10 border-2 border-transparent shadow-xl transition-all hover:scale-105 rounded-full"
                >
                  <Link href="/signup">
                    Crear Cuenta Gratis <ArrowRight className="ml-2 w-5 h-5" />
                  </Link>
                </Button>
                <p className="mt-3 text-black/60 text-sm">
                  ¿Ya tienes cuenta?{' '}
                  <Link
                    href="/login"
                    className="font-bold text-black underline hover:no-underline"
                  >
                    Inicia Sesión
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
