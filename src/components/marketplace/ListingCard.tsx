'use client';

import { useState, useCallback } from 'react';
import { UserLink } from '@/components/ui/user-link';
import Link from '@/components/ui/link';
import Image from 'next/image';
import { MapPin, Flame, EyeOff, Sparkles, Crown, Camera } from 'lucide-react';
import { Listing } from '@/types/v1.6.0';
import '@/styles/highlight-animation.css';
import { useUser, useSupabaseClient } from '@/components/providers/SupabaseProvider';
import { ListingFavoriteButton } from '@/components/marketplace/ListingFavoriteButton';
import { resolveAvatarUrl, getAvatarFallback } from '@/lib/profile/resolveAvatarUrl';
import { cn } from '@/lib/utils';
import { ProBadge, ProAvatarRing } from '@/components/ui/ProBadge';
import { motion } from 'framer-motion';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { logger } from '@/lib/logger';
import { useQueryClient } from '@tanstack/react-query';

type CardListing = Listing & {
  images_count?: number | null;
  condition?: string | null;
  card_attributes?: {
    slab_company?: string;
    slab_grade?: string;
  } | null;
};

interface ListingCardProps {
  listing: CardListing;
}

const CARD_CONDITION_STYLES: Record<string, string> = {
  MT: 'bg-emerald-600/95 text-white border-emerald-300/60',
  NM: 'bg-green-600/95 text-white border-green-300/60',
  EX: 'bg-lime-600/95 text-white border-lime-300/60',
  GD: 'bg-amber-400/95 text-black border-amber-600/60',
  LP: 'bg-orange-500/95 text-white border-orange-300/60',
  PL: 'bg-red-500/95 text-white border-red-300/60',
  PO: 'bg-rose-700/95 text-white border-rose-400/60',
  GRADED: 'bg-indigo-600/95 text-white border-indigo-300/60',
};

function getCompactConditionBadge(listing: CardListing): { label: string; className: string } | null {
  const code = listing.condition?.toUpperCase();
  if (!code || !CARD_CONDITION_STYLES[code]) return null;
  if (code === 'GRADED') {
    const slab = [
      listing.card_attributes?.slab_company?.trim(),
      listing.card_attributes?.slab_grade?.trim(),
    ]
      .filter(Boolean)
      .join(' ');
    return {
      label: slab || 'GRADED',
      className: CARD_CONDITION_STYLES.GRADED,
    };
  }
  return { label: code, className: CARD_CONDITION_STYLES[code] };
}

/** Check if a listing was created within the last 12 hours */
function isNewListing(createdAt: string): boolean {
  const created = new Date(createdAt).getTime();
  const now = Date.now();
  return now - created < 12 * 60 * 60 * 1000;
}

export function ListingCard({ listing }: ListingCardProps) {
  const t = useTranslations('marketplace.card');
  const { user } = useUser();
  const supabase = useSupabaseClient();
  const queryClient = useQueryClient();
  const [ignored, setIgnored] = useState(false);

  const isNew = isNewListing(listing.created_at);
  const avatarUrl = resolveAvatarUrl(listing.author_avatar_url, supabase);
  const fallback = getAvatarFallback(listing.author_nickname);
  const isOwner = user?.id === listing.user_id;

  const handleIgnore = useCallback(async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      const { error } = await supabase.rpc('ignore_listing', {
        p_listing_id: listing.id,
      });
      if (error) throw error;
      setIgnored(true);
      toast.success(t('ignoreSuccess'));
      // Invalidate the listings cache so the card disappears on next render
      queryClient.invalidateQueries({ queryKey: ['listings'] });
    } catch (err) {
      logger.error('Error ignoring listing:', err);
      toast.error(t('ignoreError'));
    }
  }, [supabase, listing.id, t, queryClient]);

  if (ignored) return null;

  const getStatusColor = (status: string, isPack: boolean = false) => {
    switch (status) {
      case 'active':
        if (isPack) return 'bg-blue-100 text-blue-800 border-blue-200';
        return 'bg-green-100 text-green-800 border-green-200';
      case 'sold':
        return 'bg-gray-100 text-gray-800 border-gray-200';
      case 'removed':
        return 'bg-red-100 text-red-800 border-red-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'active':
        return listing.is_group ? t('status.pack') : null; // Only show PACK for groups
      case 'sold':
        return t('status.sold');
      case 'removed':
        return t('status.removed');
      default:
        return status;
    }
  };

  /** Human-readable relative time */
  const formatRelativeTimeLocale = (dateString: string): string => {
    const diff = Date.now() - new Date(dateString).getTime();
    const minutes = Math.floor(diff / 60_000);
    if (minutes < 1) return t('time.now');
    if (minutes < 60) return t('time.minutes', { count: minutes });
    const hours = Math.floor(minutes / 60);
    return t('time.hours', { count: hours });
  };

  const proStyle = listing.author_is_pro && !listing.is_highlighted;
  const imagesCount = Number(listing.images_count ?? 0);
  const conditionBadge = getCompactConditionBadge(listing);

  return (
    <div
      className={proStyle ? 'rounded-2xl' : undefined}
      style={proStyle ? {
        border: '2.5px solid #FFC000',
        boxShadow: '0 0 16px rgba(255,192,0,0.35)',
        borderRadius: '1rem',
      } : undefined}
    >
    <motion.div
      whileHover={{ y: -4, boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.1)' }}
      transition={{ type: 'spring', stiffness: 300, damping: 20 }}
      className={cn(
        "group relative h-full flex flex-col bg-white dark:bg-gray-800 rounded-2xl overflow-hidden shadow-sm dark:shadow-md transition-all duration-300",
        listing.is_highlighted
          ? "border-2 border-amber-400 dark:border-amber-500 shadow-[0_0_24px_rgba(245,158,11,0.45)] dark:shadow-[0_0_24px_rgba(245,158,11,0.25)] ring-2 ring-amber-300/50 dark:ring-amber-600/40"
          : listing.author_is_patron && !listing.author_is_pro
            ? "border border-amber-400/90 dark:border-amber-500/50 shadow-[0_0_12px_rgba(245,158,11,0.12)] bg-gradient-to-b from-amber-50/5 to-transparent dark:from-amber-950/5"
            : isNew && !proStyle
              ? "border border-orange-300/70 dark:border-orange-500/40 animate-flame-pulse"
              : !proStyle
                ? "border border-gray-200/60 dark:border-gray-700/50"
                : ""
      )}
    >
      {/* Golden shimmer top strip for highlighted listings */}
      {listing.is_highlighted && (
        <div className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-amber-500 via-yellow-300 to-amber-500 z-30 animate-pulse" />
      )}
      {/* PRO golden shimmer strip */}
      {proStyle && (
        <div className="absolute top-0 left-0 right-0 h-[3px] z-30 overflow-hidden">
          <div className="h-full w-[200%] bg-gradient-to-r from-transparent via-[#FFC000] to-transparent animate-[shimmer_2s_ease-in-out_infinite]" style={{ animation: 'shimmer 2s ease-in-out infinite' }} />
        </div>
      )}
      <Link href={`/marketplace/${listing.id}`} className="absolute inset-0 z-10" aria-label={`Ver anuncio: ${listing.title}`} />

      {/* Image Container */}
      <div className={cn(
        "relative aspect-square overflow-hidden flex items-center justify-center",
        listing.is_highlighted
          ? "bg-gradient-to-br from-amber-100 via-yellow-50 to-amber-50 dark:from-amber-950/40 dark:via-gray-900 dark:to-gray-900"
          : "bg-gradient-to-br from-amber-50 to-orange-50 dark:from-gray-800 dark:to-gray-900"
      )}>
        {(listing.thumbnail_url || listing.image_url) ? (
          <Image
            src={listing.thumbnail_url ?? listing.image_url!}
            alt={listing.title}
            fill
            className="object-contain transition-transform duration-500 group-hover:scale-105"
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-amber-50 to-orange-100/80 dark:from-gray-800 dark:to-gray-900">
            <span className="text-5xl font-black text-amber-300/60 dark:text-gray-600 select-none">
              {listing.title.charAt(0).toUpperCase()}
            </span>
          </div>
        )}

        {/* Favorite Button (z-20 to be clickable over the link) */}
        <div className="absolute top-2 left-2 z-20">
          <ListingFavoriteButton listingId={listing.id} variant="icon" />
        </div>

        {/* Status / New Badge / PRO Crown / Patron Badge */}
        <div className="absolute top-2 right-2 flex flex-col gap-1 z-10 pointer-events-none">
          {proStyle && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-gradient-to-r from-[#FFC000] to-amber-400 text-white border border-amber-500/60 backdrop-blur-sm shadow-md">
              <Crown className="h-2.5 w-2.5" />
              PRO
            </span>
          )}
          {listing.is_highlighted && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-400/95 text-white border border-amber-500/60 backdrop-blur-sm shadow-md">
              <Sparkles className="h-2.5 w-2.5" />
              {t('highlighted')}
            </span>
          )}
          {listing.author_is_patron && !listing.author_is_pro && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-amber-100/90 text-amber-800 border border-amber-300/60 backdrop-blur-sm shadow-sm dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700/40">
              ☕ {t('patron')}
            </span>
          )}
          {isNew && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-orange-100/90 text-orange-700 border border-orange-300/60 backdrop-blur-sm shadow-sm dark:bg-orange-900/60 dark:text-orange-200 dark:border-orange-600/40">
              <Flame className="h-3 w-3" />
              {t('new')}
            </span>
          )}
          {getStatusLabel(listing.status) && (
            <span
              className={cn(
                "px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider backdrop-blur-sm shadow-sm",
                getStatusColor(listing.status, listing.is_group ?? false)
              )}
            >
              {getStatusLabel(listing.status)}
            </span>
          )}
        </div>

        {/* Bottom-left Multi-Photo Count & EU Condition Pills */}
        {(imagesCount > 1 || conditionBadge) && (
          <div className="absolute bottom-2 left-2 flex items-center gap-1 z-10 pointer-events-none">
            {imagesCount > 1 && (
              <span
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-black bg-black/75 text-white border border-white/15 backdrop-blur-sm shadow-sm"
                aria-label={`${imagesCount} fotos`}
              >
                <Camera className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                {imagesCount}
              </span>
            )}
            {conditionBadge && (
              <span
                className={cn(
                  'inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider border backdrop-blur-sm shadow-sm',
                  conditionBadge.className
                )}
              >
                {conditionBadge.label}
              </span>
            )}
          </div>
        )}

        {/* Quick Ignore Button (bottom-right, away from badges) */}
        {user && !isOwner && (
          <div className="absolute bottom-2 right-2 z-20">
            <button
              onClick={handleIgnore}
              className="p-1.5 rounded-full bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm text-gray-400 hover:text-red-500 hover:bg-white dark:hover:bg-gray-700 transition-all duration-200 shadow-sm opacity-40 group-hover:opacity-100"
              title={t('ignore')}
              aria-label={t('ignore')}
            >
              <EyeOff className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Content */}
      <div className={cn(
        "p-3 flex flex-col flex-1 gap-2",
        proStyle && "bg-gradient-to-b from-amber-50/80 via-yellow-50/50 to-white dark:from-amber-950/30 dark:via-amber-900/10 dark:to-gray-800"
      )}>
        {/* Title & Collection */}
        <div className="min-h-[3rem]">
          <h3 className="font-bold text-gray-900 dark:text-white leading-tight line-clamp-2 text-sm group-hover:text-primary transition-colors">
            {listing.title}
          </h3>
          {listing.collection_name && (
            <p className="text-xs text-gray-500 dark:text-gray-400 line-clamp-1 mt-0.5">
              {listing.collection_name}
            </p>
          )}
        </div>

        {/* User Info Row */}
        <div className="flex items-center gap-2 mt-auto pt-2 border-t border-gray-100 dark:border-gray-700">
          <div className="z-20 relative block shrink-0">
            <Link href={`/users/${listing.user_id}`} className="block">
              <ProAvatarRing isPro={!!listing.author_is_pro} size="xs">
              <div 
                className={cn(
                  "relative w-6 h-6 rounded-full overflow-hidden bg-gray-200 dark:bg-gray-700",
                  !listing.author_is_pro && listing.author_is_patron 
                    ? "ring-2 ring-amber-400 dark:ring-amber-500" 
                    : !listing.author_is_pro
                      ? "ring-1 ring-gray-100 dark:ring-gray-700"
                      : ""
                )}
              >
                {avatarUrl ? (
                  <Image
                    src={avatarUrl}
                    alt={listing.author_nickname}
                    fill
                    className="object-cover"
                    sizes="24px"
                  />
                ) : (
                  <div
                    className={cn(
                      'w-full h-full flex items-center justify-center text-[10px] font-bold text-black',
                      fallback.gradientClass
                    )}
                  >
                    {fallback.initial}
                  </div>
                )}
              </div>
              </ProAvatarRing>
            </Link>
          </div>

          <div className="flex flex-col min-w-0 z-20 relative">
            <div className="flex items-center gap-1.5 min-w-0">
              <UserLink
                userId={listing.user_id}
                nickname={listing.author_nickname}
                variant="default"
                className="text-xs font-medium text-gray-900 dark:text-white hover:text-primary truncate block max-w-[100px] !text-gray-900 dark:!text-white transition-colors"
                forceSpan={false}
              />
              {listing.author_is_pro && (
                  <ProBadge size="sm" />
                )}
              {listing.author_is_patron && !listing.author_is_pro && (
                <span
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-black bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-400 border border-amber-200 dark:border-amber-800 shadow-sm whitespace-nowrap shrink-0"
                  title="Patrón de CambioCromos"
                >
                  ☕
                </span>
              )}
              {listing.author_completed_trades && listing.author_completed_trades > 0 ? (
                <span
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-black bg-yellow-100 text-yellow-800 dark:bg-yellow-950/40 dark:text-yellow-400 border border-yellow-200 dark:border-yellow-800 shadow-sm whitespace-nowrap shrink-0"
                  title={`${listing.author_completed_trades} intercambios completados`}
                >
                  ⭐ {listing.author_completed_trades}
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-1 text-[10px] text-gray-500 dark:text-gray-400">
              {listing.distance_km !== undefined && listing.distance_km !== null && (
                <span className="flex items-center">
                  <MapPin className="h-3 w-3 mr-0.5" />
                  {listing.distance_km}km
                </span>
              )}
              {isNew && (
                <>
                  {listing.distance_km != null && <span>·</span>}
                  <span className="flex items-center gap-0.5 text-orange-600 dark:text-orange-400 font-semibold">
                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-orange-500 animate-pulse" />
                    {formatRelativeTimeLocale(listing.created_at)}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Action Button */}
        <div className="hidden md:block mt-2 z-20 relative">
          <Link href={`/marketplace/${listing.id}`} className="block w-full">
            <button className="w-full bg-gold hover:bg-gold-light text-black font-black text-xs uppercase py-2.5 rounded-xl transition-all duration-200 shadow-sm hover:shadow">
              {t('viewDetails')}
            </button>
          </Link>
        </div>
      </div>
    </motion.div>
    </div>
  );
}
