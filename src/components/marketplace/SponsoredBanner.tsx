'use client';

import { useEffect, useRef } from 'react';
import Image from 'next/image';
import { Star, ChevronRight, Shield } from 'lucide-react';
import { motion } from 'framer-motion';
import { useTranslations, useLocale } from 'next-intl';
import type { AffiliateWorld, ImageConfig } from '@/types/affiliates';
import { useOptionalProfileCompletion } from '@/components/providers/ProfileCompletionProvider';
import {
  hasVisibleRating,
  isProfileAdFree,
  observeAffiliateImpression,
  recordAffiliateEvent,
} from '@/lib/marketplace/affiliates';
import { cn } from '@/lib/utils';

export interface SponsoredBannerProps {
  affiliate?: {
    id?: string;
    image_url: string;
    title: string;
    subtitle?: string | null;
    rating?: number | null;
    destination_url: string;
    image_config?: ImageConfig;
    cta_text?: string | null;
    world?: AffiliateWorld | null;
  } | null;
  /** Hide banner for PRO / Patron users (defaults to true so all placements honor "Sin anuncios") */
  hideForPro?: boolean;
  /** Optional explicit PRO override when caller already resolved ad-free status */
  isPro?: boolean;
  /** Layout variant: 'default' (full card, e.g. SimplifiedListingForm) or 'inline' (compact hero strip) */
  variant?: 'default' | 'inline';
  /** Optional wrapper className */
  className?: string;
}

export function SponsoredBanner({
  affiliate,
  hideForPro = true,
  isPro,
  variant = 'default',
  className,
}: SponsoredBannerProps) {
  const t = useTranslations('marketplace.sponsored');
  const locale = useLocale();
  const profileCtx = useOptionalProfileCompletion();
  const anchorRef = useRef<HTMLAnchorElement | null>(null);

  const effectiveIsPro = isPro ?? isProfileAdFree(profileCtx?.profile);
  const shouldHide = !affiliate || (hideForPro && effectiveIsPro);

  useEffect(() => {
    if (shouldHide || !affiliate?.id) return;
    return observeAffiliateImpression(
      anchorRef.current,
      affiliate.id,
      variant === 'inline' ? 'marketplace_banner' : 'sponsored_banner'
    );
  }, [shouldHide, affiliate?.id, variant]);

  if (shouldHide || !affiliate) {
    return null;
  }

  const visibleRating: number = hasVisibleRating(affiliate.rating)
    ? affiliate.rating
    : 0;
  const showRating = visibleRating > 0;

  const clampOffset = (value: number | undefined, limit: number) => {
    const n = Number(value) || 0;
    return Math.max(-limit, Math.min(limit, n));
  };
  const clampScale = (value: number | undefined) => {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return 1;
    return Math.max(0.6, Math.min(2.2, n));
  };

  const mobileTransform = affiliate.image_config?.mobile
    ? `translate(${clampOffset(affiliate.image_config.mobile.x, 18)}px, ${clampOffset(affiliate.image_config.mobile.y, 18)}px) scale(${clampScale(affiliate.image_config.mobile.scale)}) rotate(3deg)`
    : undefined;
  const desktopTransform = affiliate.image_config?.desktop
    ? `translate(${clampOffset(affiliate.image_config.desktop.x, 24)}px, ${clampOffset(affiliate.image_config.desktop.y, 24)}px) scale(${clampScale(affiliate.image_config.desktop.scale)}) rotate(3deg)`
    : undefined;

  const handleClick = () => {
    if (affiliate.id) {
      recordAffiliateEvent(affiliate.id, 'click');
    }
  };

  // Helper to render rating stars
  const renderStars = (rating: number, sizeClass = 'h-3.5 w-3.5') => {
    const fullCount = Math.max(0, Math.min(5, Math.floor(rating)));
    const hasHalf = rating % 1 >= 0.4 && rating % 1 <= 0.8 && fullCount < 5;
    const emptyCount = Math.max(0, 5 - fullCount - (hasHalf ? 1 : 0));

    return (
      <div className="flex items-center gap-0.5 text-amber-400">
        {Array.from({ length: fullCount }).map((_, i) => (
          <Star
            key={`full-${i}`}
            className={`${sizeClass} fill-current text-amber-400 stroke-amber-400`}
          />
        ))}
        {hasHalf && (
          <div
            className="relative w-3.5 h-3.5"
            style={{
              width: sizeClass === 'h-3 w-3' ? '0.75rem' : '0.875rem',
              height: sizeClass === 'h-3 w-3' ? '0.75rem' : '0.875rem',
            }}
          >
            <Star
              className={`absolute inset-0 ${sizeClass} text-gray-200 dark:text-gray-600 stroke-gray-200 dark:stroke-gray-600`}
            />
            <div className="absolute inset-0 overflow-hidden w-1/2">
              <Star
                className={`${sizeClass} fill-current text-amber-400 stroke-amber-400`}
              />
            </div>
          </div>
        )}
        {Array.from({ length: emptyCount }).map((_, i) => (
          <Star
            key={`empty-${i}`}
            className={`${sizeClass} text-gray-200 dark:text-gray-600 stroke-gray-200 dark:stroke-gray-600`}
          />
        ))}
      </div>
    );
  };

  const fallbackVisitCta = t.has('ctaVisit') ? t('ctaVisit') : 'Ver oferta';

  // Compact horizontal hero strip (used in Marketplace & Public Marketplace)
  if (variant === 'inline') {
    const desktopCta =
      affiliate.cta_text || (showRating ? t('ctaBook') : fallbackVisitCta);
    const mobileCta =
      affiliate.cta_text || (showRating ? 'Amazon' : fallbackVisitCta);

    return (
      <div className={cn('mt-2 md:mt-3 max-w-2xl w-full', className)}>
        <a
          ref={anchorRef}
          href={affiliate.destination_url}
          target="_blank"
          rel="noopener sponsored nofollow"
          onClick={handleClick}
          className="flex items-center gap-3 bg-gradient-to-r from-amber-50 to-orange-50/70 dark:from-amber-950/15 dark:to-orange-950/10 border border-amber-200/80 dark:border-amber-900/40 rounded-xl p-2.5 sm:p-3 shadow-sm hover:border-amber-300 dark:hover:border-amber-800 transition-all duration-300 cursor-pointer group"
        >
          <div className="relative w-12 h-12 sm:w-14 sm:h-14 shrink-0 rounded-lg overflow-hidden border border-amber-200/70 dark:border-amber-800/50 shadow-[2px_2px_0px_0px_rgba(245,158,11,0.15)] bg-white flex items-center justify-center p-1">
            <Image
              src={affiliate.image_url}
              alt={affiliate.title}
              width={56}
              height={56}
              priority
              className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105"
              sizes="(max-width: 640px) 48px, 56px"
            />
          </div>
          <div className="flex-1 min-w-0 text-left">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[8px] font-black bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200/30 uppercase tracking-wider">
                {t('badge')}
              </span>
              {showRating && (
                <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold">
                  {'⭐'.repeat(Math.max(1, Math.min(5, Math.floor(visibleRating))))} (
                  {visibleRating.toLocaleString(locale, {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  })}
                  )
                </span>
              )}
            </div>
            <h4 className="text-xs md:text-sm font-black text-amber-950 dark:text-amber-200 mt-1 truncate">
              {affiliate.title}
            </h4>
            {affiliate.subtitle && (
              <p className="text-[10px] md:text-xs text-amber-800/80 dark:text-amber-400/80 mt-0.5 truncate">
                {affiliate.subtitle}
              </p>
            )}
          </div>
          <div className="shrink-0 flex items-center justify-center text-[10px] sm:text-xs font-black uppercase text-amber-600 dark:text-amber-400 gap-0.5 bg-amber-100/50 dark:bg-amber-900/30 px-2 py-1 sm:px-3 sm:py-1.5 rounded-lg border border-amber-200/40 dark:border-amber-800/40 group-hover:bg-amber-500 group-hover:text-white group-hover:border-amber-500 transition-all duration-200">
            <span className="hidden sm:inline">{desktopCta}</span>
            <span className="sm:hidden">{mobileCta}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </div>
        </a>
      </div>
    );
  }

  return (
    <motion.a
      ref={anchorRef}
      href={affiliate.destination_url}
      target="_blank"
      rel="noopener sponsored nofollow"
      onClick={handleClick}
      whileHover={{ y: -1, boxShadow: '0 6px 15px -5px rgba(83, 63, 198, 0.12)' }}
      transition={{ type: 'spring', stiffness: 300, damping: 25 }}
      className={cn(
        'group block relative w-full border border-purple-100 dark:border-purple-900/30 bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm overflow-hidden mb-6 select-none cursor-pointer',
        className
      )}
    >
      {/* Background soft glowing blur */}
      <div className="absolute top-0 right-1/4 w-24 h-24 bg-purple-200/20 dark:bg-purple-900/10 rounded-full blur-xl pointer-events-none" />

      {/* ==================== MOBILE LAYOUT (< 640px) ==================== */}
      <div className="block sm:hidden relative z-20">
        <div className="grid grid-cols-12 gap-2 items-center">
          {/* Left Column: Badge + Text */}
          <div className="col-span-8 flex flex-col items-start gap-1.5">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[8px] font-black uppercase bg-[#E8E6F8] text-[#533FC6] border border-[#533FC6]/15 dark:bg-[#2D2A4A] dark:text-[#A79AFE] dark:border-[#A79AFE]/20">
              <Shield className="h-2 w-2 fill-[#533FC6]/10" />
              {t('recomendado')}
            </span>
            <h2 className="text-sm font-black text-gray-900 dark:text-white uppercase leading-tight tracking-tight line-clamp-2">
              {affiliate.title}
            </h2>
          </div>

          {/* Right Column: Rotated Image with glowing backdrop */}
          <div className="col-span-4 flex justify-end relative h-16 w-full pr-1">
            <div className="absolute w-12 h-12 bg-purple-600/10 rounded-full blur-xs top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
            <div className="relative w-16 h-16 overflow-hidden rounded-lg bg-white/95 p-1 flex items-center justify-center">
              <Image
                src={affiliate.image_url}
                alt={affiliate.title}
                width={64}
                height={64}
                className="w-full h-full object-contain transform rotate-3"
                style={mobileTransform ? { transform: mobileTransform } : undefined}
                sizes="64px"
                priority
              />
            </div>
          </div>

          {/* Bottom Row: Rating (if present) or subtitle on left, CTA on right */}
          <div
            className={cn(
              'col-span-12 flex items-center gap-2 pt-2.5 mt-1.5 border-t border-gray-100 dark:border-gray-700/50',
              showRating || affiliate.subtitle ? 'justify-between' : 'justify-end'
            )}
          >
            {showRating ? (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-black text-gray-700 dark:text-gray-200">
                  {visibleRating.toLocaleString(locale, {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1,
                  })}
                </span>
                {renderStars(visibleRating, 'h-3 w-3')}
              </div>
            ) : affiliate.subtitle ? (
              <p className="text-[11px] font-medium text-gray-500 dark:text-gray-400 truncate">
                {affiliate.subtitle}
              </p>
            ) : null}

            {/* CTA Div (styled as button) */}
            <div className="bg-[#533FC6] text-white font-black text-[9px] uppercase py-2 px-3 rounded-lg flex items-center gap-1 shadow-sm shrink-0">
              <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />
              <span>{affiliate.cta_text || t('completarAlbum')}</span>
              <ChevronRight className="h-3 w-3" />
            </div>
          </div>
        </div>
      </div>

      {/* ==================== DESKTOP LAYOUT (>= 640px) ==================== */}
      <div className="hidden sm:flex items-center justify-between w-full gap-4 relative z-20">
        {/* Left Section: Badge + Text with Underline */}
        <div className="flex-1 min-w-0 flex flex-col items-start gap-1.5">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-[#E8E6F8] text-[#533FC6] border border-[#533FC6]/15 dark:bg-[#2D2A4A] dark:text-[#A79AFE] dark:border-[#A79AFE]/20">
            <Shield className="h-2.5 w-2.5 fill-[#533FC6]/10 dark:fill-[#A79AFE]/10" />
            {t('recomendado')}
          </span>
          <div className="relative mt-0.5 max-w-sm">
            <h2 className="text-base font-black text-gray-900 dark:text-white uppercase leading-tight tracking-tight line-clamp-2">
              {affiliate.title}
            </h2>
            {!showRating && affiliate.subtitle && (
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 line-clamp-1">
                {affiliate.subtitle}
              </p>
            )}
            {/* Underline SVG */}
            <svg
              className="w-36 h-1.5 text-[#533FC6] dark:text-[#A79AFE] mt-0.5 opacity-80"
              viewBox="0 0 200 8"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M2 6C40 2 120 2 198 6"
                stroke="currentColor"
                strokeWidth="4"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>

        {/* Center Section: Compact rotated image */}
        <div className="relative w-24 h-20 flex items-center justify-center shrink-0">
          <div className="absolute w-16 h-16 bg-purple-600/10 dark:bg-purple-500/20 rounded-full blur-xs group-hover:scale-110 transition-transform duration-500" />
          <motion.div
            animate={{ y: [0, -2, 0] }}
            transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
            className="relative w-20 h-20"
          >
            <Image
              src={affiliate.image_url}
              alt={affiliate.title}
              fill
              className="object-contain transform rotate-3 group-hover:rotate-6 transition-transform duration-300"
              style={desktopTransform ? { transform: desktopTransform } : undefined}
              sizes="100px"
              priority
            />
          </motion.div>
        </div>

        {/* Right Section: Optional Rating + Star Button */}
        <div className="flex flex-col items-end gap-1.5 shrink-0">
          {showRating && (
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-black text-gray-700 dark:text-gray-200">
                {visibleRating.toLocaleString(locale, {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })}
              </span>
              {renderStars(visibleRating, 'h-3.5 w-3.5')}
            </div>
          )}

          {/* CTA Div (styled as button) */}
          <div className="bg-[#533FC6] text-white font-black text-[10px] uppercase py-2.5 px-4 rounded-xl flex items-center gap-1.5 transition-all duration-200 shadow-sm group-hover:bg-[#4332A6] shrink-0">
            <Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400 shrink-0" />
            <span>{affiliate.cta_text || t('completarAlbum')}</span>
            <ChevronRight className="h-3.5 w-3.5 shrink-0" />
          </div>
        </div>
      </div>
    </motion.a>
  );
}
