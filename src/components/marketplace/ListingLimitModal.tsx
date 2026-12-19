'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { VisuallyHidden } from '@radix-ui/react-visually-hidden';
import { Button } from '@/components/ui/button';
import {
  PackagePlus,
  ArrowLeftRight,
  Coins,
  Crown,
  Loader2,
  X,
  Clock,
  FolderOpen,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useTranslations, useLocale } from 'next-intl';
import {
  useListingQuota,
  type ListingLimitErrorCode,
} from '@/hooks/marketplace/useListingQuota';
import { useHighlightCredits } from '@/hooks/marketplace/useHighlightCredits';
import { CreditsWalletModal } from '@/components/credits/CreditsWalletModal';
import { toast } from '@/lib/toast';
import { createClient } from '@/lib/supabase/client';
import { track } from '@vercel/analytics/react';

export interface ListingLimitModalProps {
  open: boolean;
  userId: string;
  errorCode?: ListingLimitErrorCode | null;
  /** Switches `/marketplace/create` form to Group/Pack mode in-place */
  onSwitchToGroup?: () => void;
  /** Linked album copy ID (e.g. on `/mis-plantillas/[copyId]/publicar/[slotId]`) */
  copyId?: number | string | null;
  onClose: () => void;
  /** Called after unlocking +1 extra single listing with credits */
  onUnlocked?: () => void;
}

/**
 * Anti-Spam Helper Modal shown when any Phase 0 listing guardrail triggers.
 *
 * Replaces the legacy 2/day paywall (10 rewarded ads / €0.50 upload) with a helpful
 * guidance modal offering:
 *   1. Primary CTA (free): Group spares into 1 Pack ("Agrupar repes en 1 Lote (gratis)")
 *   2. Secondary CTA (free): Go to My Collection / Auto-Match
 *   3. Credit CTA: Unlock 1 extra single listing with unified Créditos (default 10 cr),
 *      or open CreditsWalletModal if balance is insufficient.
 */
export function ListingLimitModal({
  open,
  userId,
  errorCode = 'ERR_LONE_FOOTBALL_DAILY_LIMIT',
  onSwitchToGroup,
  copyId,
  onClose,
  onUnlocked,
}: ListingLimitModalProps) {
  const t = useTranslations('listingLimitModal');
  const locale = useLocale();
  const { limits, spendCreditsForExtraListing, refresh: refreshQuota } = useListingQuota();
  const { balance, extraListingCost, refresh: refreshWallet } = useHighlightCredits();

  const [spendingCredits, setSpendingCredits] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);

  const tr = useCallback(
    (
      key: string,
      fallback: string,
      values?: Record<string, string | number>
    ): string => {
      try {
        const fn = t as unknown as {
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
    [t]
  );

  const resolvedCode: ListingLimitErrorCode =
    errorCode ?? 'ERR_LONE_FOOTBALL_DAILY_LIMIT';
  const cost = extraListingCost || limits.extra_listing_credits || 10;
  const hasEnoughCredits = balance >= cost;

  // Analytics & refresh on open
  const trackedRef = useRef(false);
  useEffect(() => {
    if (open) {
      refreshQuota();
      void refreshWallet();
      if (!trackedRef.current) {
        trackedRef.current = true;
        track('listing_limit_modal_opened', {
          code: resolvedCode,
          lone_football_used: String(limits.lone_football.daily_used),
          lone_football_limit: String(limits.lone_football.daily_limit),
        });
        const supabase = createClient();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        supabase.from('analytics_events' as any).insert({
          event_name: 'listing_limit_modal_opened',
          user_id: userId,
          metadata: {
            error_code: resolvedCode,
            lone_football_used: limits.lone_football.daily_used,
            lone_football_limit: limits.lone_football.daily_limit,
          },
        }).then(() => {});
      }
    } else {
      trackedRef.current = false;
      setSpendingCredits(false);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleGroupPackAction = () => {
    if (onSwitchToGroup) {
      onSwitchToGroup();
      onClose();
      toast.success(
        tr(
          'switchedToPackToast',
          'Modo Lote activado. ¡Agrupa varios repetidos gratis en un solo anuncio!'
        )
      );
      return;
    }
    onClose();
    if (copyId) {
      window.location.href = `/${locale}/mis-plantillas/${copyId}`;
    } else {
      window.location.href = `/${locale}/marketplace/create?isGroup=true`;
    }
  };

  const handleGoToMatchOrCollection = () => {
    onClose();
    if (copyId) {
      window.location.href = `/${locale}/mis-plantillas/${copyId}`;
    } else {
      window.location.href = `/${locale}/intercambios/buscar`;
    }
  };

  const handleManageListings = () => {
    onClose();
    window.location.href = `/${locale}/marketplace/my-listings`;
  };

  const handleSpendExtraListing = async () => {
    if (spendingCredits) return;
    if (!hasEnoughCredits) {
      setWalletOpen(true);
      return;
    }

    setSpendingCredits(true);
    try {
      await spendCreditsForExtraListing();
      await refreshWallet();
      toast.success(
        tr(
          'extraListingUnlockedToast',
          '¡+1 anuncio suelto desbloqueado! Ya puedes publicar.'
        )
      );
      onUnlocked?.();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('insufficient_credits')) {
        setWalletOpen(true);
      } else {
        toast.error(
          tr('extraListingError', 'No se pudo desbloquear el anuncio extra. Inténtalo de nuevo.')
        );
      }
    } finally {
      setSpendingCredits(false);
    }
  };

  // Resolve tailored headline, subtitle & which actions apply for this errorCode
  const isLoneFootballDaily =
    resolvedCode === 'ERR_LONE_FOOTBALL_DAILY_LIMIT' ||
    resolvedCode === 'daily_listing_limit_reached';
  const isLoneFootballActive = resolvedCode === 'ERR_LONE_FOOTBALL_ACTIVE_LIMIT';
  const isCardWorldDaily = resolvedCode === 'ERR_CARD_WORLD_DAILY_LIMIT';
  const isCardWorldActive = resolvedCode === 'ERR_CARD_WORLD_ACTIVE_LIMIT';
  const isPackDaily = resolvedCode === 'ERR_PACK_DAILY_LIMIT';
  const isPackPerTemplate = resolvedCode === 'ERR_PACK_PER_TEMPLATE_LIMIT';
  const isBurst = resolvedCode === 'ERR_LISTING_BURST_LIMIT';
  const isDuplicateSlot = resolvedCode === 'ERR_DUPLICATE_ACTIVE_SLOT';

  const showGroupPackCta = isLoneFootballDaily || isLoneFootballActive;
  const showAutoMatchCta =
    isLoneFootballDaily || isLoneFootballActive || isPackDaily || isPackPerTemplate;
  const showCreditUnlockCta =
    (isLoneFootballDaily || isCardWorldDaily) && !limits.is_pro;
  const showManageListingsCta =
    isLoneFootballActive ||
    isCardWorldActive ||
    isPackDaily ||
    isPackPerTemplate ||
    isDuplicateSlot;

  const headerCopy = (() => {
    if (isLoneFootballDaily) {
      return {
        icon: PackagePlus,
        title: tr('antiSpamTitle', '¡Muchos cromos sueltos hoy!'),
        subtitle: tr(
          'antiSpamSubtitle',
          'Para mantener el Marketplace limpio tienes hasta {limit} cromos sueltos al día. ¡Agrúpalos en un Lote gratis o usa Match automático!',
          { limit: limits.lone_football.daily_limit }
        ),
      };
    }
    if (isLoneFootballActive) {
      return {
        icon: PackagePlus,
        title: tr('activeLoneTitle', 'Máximo de cromos sueltos activos'),
        subtitle: tr(
          'activeLoneSubtitle',
          'Ya tienes {limit} anuncios de cromos sueltos activos. Agrúpalos en un Lote gratis, archiva antiguos o pásate a PRO.',
          { limit: limits.lone_football.active_limit }
        ),
      };
    }
    if (isCardWorldDaily) {
      return {
        icon: Sparkles,
        title: tr('cardDailyTitle', 'Límite diario de cartas alcanzado'),
        subtitle: tr(
          'cardDailySubtitle',
          'Has alcanzado tu límite de {limit} cartas individuales hoy. Desbloquea +1 con créditos o pásate a PRO (50/día).',
          { limit: limits.card_world.daily_limit }
        ),
      };
    }
    if (isCardWorldActive) {
      return {
        icon: FolderOpen,
        title: tr('cardActiveTitle', 'Máximo de anuncios activos'),
        subtitle: tr(
          'cardActiveSubtitle',
          'Has alcanzado el máximo gratuito de {limit} anuncios activos. Gestiona tus anuncios o pásate a PRO para tener ilimitados.',
          { limit: limits.card_world.active_limit }
        ),
      };
    }
    if (isPackPerTemplate) {
      return {
        icon: PackagePlus,
        title: tr('packPerTemplateTitle', 'Máximo de lotes en esta colección'),
        subtitle: tr(
          'packPerTemplateSubtitle',
          'Puedes tener hasta {limit} lotes activos por colección. Edita uno existente para añadir más repetidos.',
          { limit: limits.group_pack.per_template_limit }
        ),
      };
    }
    if (isPackDaily) {
      return {
        icon: PackagePlus,
        title: tr('packDailyTitle', 'Límite diario de lotes alcanzado'),
        subtitle: tr(
          'packDailySubtitle',
          'Has publicado {limit} lotes hoy. Edita tus lotes activos o busca intercambios en Match automático.',
          { limit: limits.group_pack.daily_limit }
        ),
      };
    }
    if (isBurst) {
      return {
        icon: Clock,
        title: tr('burstTitle', '¡Vas muy rápido!'),
        subtitle: tr(
          'burstSubtitle',
          'Has publicado {limit} anuncios en menos de 10 minutos. Espera unos minutos antes de publicar el siguiente.',
          { limit: limits.burst.limit_10m }
        ),
      };
    }
    if (isDuplicateSlot) {
      return {
        icon: ShieldAlert,
        title: tr('duplicateSlotTitle', 'Ya tienes este cromo publicado'),
        subtitle: tr(
          'duplicateSlotSubtitle',
          'Ya tienes un anuncio activo para este mismo cromo. Puedes editarlo o destacarlo desde Mis Anuncios.'
        ),
      };
    }
    return {
      icon: PackagePlus,
      title: tr('antiSpamTitle', '¡Muchos cromos sueltos hoy!'),
      subtitle: tr(
        'antiSpamSubtitle',
        'Para mantener el Marketplace limpio tienes hasta {limit} cromos sueltos al día. ¡Agrúpalos en un Lote gratis o usa Match automático!',
        { limit: limits.lone_football.daily_limit }
      ),
    };
  })();

  const HeaderIcon = headerCopy.icon;

  return (
    <>
      <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
        <DialogContent
          className="w-[calc(100vw-1.5rem)] sm:max-w-md p-0 overflow-hidden max-h-[90dvh] flex flex-col rounded-2xl border-2 border-black dark:border-amber-400/60 shadow-2xl bg-white dark:bg-gray-900"
          showCloseButton={false}
        >
          <VisuallyHidden>
            <DialogTitle>{headerCopy.title}</DialogTitle>
          </VisuallyHidden>

          {/* ── Neo-Brutalist Gold Header ─────────────────────────────────── */}
          <div className="relative bg-gradient-to-br from-[#FFC000] via-amber-400 to-amber-500 px-5 pt-7 pb-5 text-center border-b-2 border-black shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="absolute top-3.5 right-3.5 p-1.5 rounded-full bg-black/15 hover:bg-black/25 text-black transition-colors"
              aria-label={tr('close', 'Cerrar')}
            >
              <X className="h-4 w-4 stroke-[2.5]" />
            </button>
            <div className="flex justify-center mb-3">
              <div className="p-3 bg-black text-[#FFC000] rounded-2xl border-2 border-black shadow-[2px_2px_0_rgba(0,0,0,0.3)]">
                <HeaderIcon className="h-7 w-7" />
              </div>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-black tracking-tight leading-tight">
              {headerCopy.title}
            </h2>
            <p className="text-black/80 text-xs sm:text-sm font-medium mt-1.5 leading-relaxed">
              {headerCopy.subtitle}
            </p>
          </div>

          {/* ── Helpful Actions Body ─────────────────────────────────────── */}
          <div className="p-5 space-y-3 overflow-y-auto flex-1 min-h-0 bg-white dark:bg-gray-900">
            {/* 1. PRIMARY FREE CTA: Group spares into 1 Pack */}
            {showGroupPackCta && (
              <Button
                type="button"
                onClick={handleGroupPackAction}
                className="w-full h-12 bg-[#FFC000] hover:bg-amber-400 text-black border-2 border-black font-black text-sm rounded-xl shadow-[3px_3px_0_#000] transition-transform active:translate-y-0.5"
              >
                <PackagePlus className="h-4 w-4 mr-2 shrink-0" />
                <span className="truncate">
                  {tr('ctaGroupPackFree', 'Agrupar repes en 1 Lote (gratis)')}
                </span>
              </Button>
            )}

            {/* 2. SECONDARY FREE CTA: Auto-Match in My Collection */}
            {showAutoMatchCta && (
              <Button
                type="button"
                variant="outline"
                onClick={handleGoToMatchOrCollection}
                className="w-full h-11 bg-white dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-900 dark:text-white border-2 border-black dark:border-gray-600 font-bold text-xs sm:text-sm rounded-xl"
              >
                <ArrowLeftRight className="h-4 w-4 mr-2 shrink-0 text-amber-600 dark:text-[#FFC000]" />
                <span className="truncate">
                  {tr('ctaGoToMatch', 'Ir a Mi Colección para Match automático')}
                </span>
              </Button>
            )}

            {/* Manage existing listings (for active/pack/duplicate slot caps) */}
            {showManageListingsCta && (
              <Button
                type="button"
                onClick={handleManageListings}
                variant={showGroupPackCta ? 'outline' : 'default'}
                className={
                  showGroupPackCta
                    ? 'w-full h-11 border-2 border-black dark:border-gray-600 font-bold text-xs sm:text-sm rounded-xl text-gray-900 dark:text-white'
                    : 'w-full h-12 bg-[#FFC000] hover:bg-amber-400 text-black border-2 border-black font-black text-sm rounded-xl shadow-[3px_3px_0_#000]'
                }
              >
                <FolderOpen className="h-4 w-4 mr-2 shrink-0" />
                {tr('ctaManageListings', 'Ver y gestionar Mis Anuncios')}
              </Button>
            )}

            {/* 3. CREDIT CTA: Unlock 1 extra single listing (10 credits) */}
            {showCreditUnlockCta && (
              <div className="rounded-xl border-2 border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/70 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-gray-700 dark:text-gray-300">
                    {tr('creditUnlockLabel', '¿Prefieres subir este suelto ahora?')}
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-[#FFC000] font-black text-[11px] tabular-nums shrink-0">
                    <Coins className="h-3 w-3" />
                    {balance} cr
                  </span>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  disabled={spendingCredits}
                  onClick={handleSpendExtraListing}
                  className="w-full h-10 rounded-xl border-2 border-amber-500 dark:border-[#FFC000] bg-amber-50/70 dark:bg-amber-950/30 text-amber-950 dark:text-[#FFC000] hover:bg-amber-100 dark:hover:bg-amber-900/40 font-black text-xs sm:text-sm"
                >
                  {spendingCredits ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Coins className="h-4 w-4 mr-2 shrink-0" />
                  )}
                  {hasEnoughCredits
                    ? tr('ctaSpendExtraCredit', 'Publicar 1 suelto extra ({cost} créditos)', {
                        cost,
                      })
                    : tr('ctaGetCreditsForExtra', 'Publicar 1 suelto extra ({cost} cr) · Conseguir créditos', {
                        cost,
                      })}
                </Button>
              </div>
            )}

            {/* 4. PRO Banner (when not PRO) */}
            {!limits.is_pro && !isBurst && !isDuplicateSlot && (
              <div className="rounded-xl bg-gradient-to-r from-amber-50 to-yellow-50 dark:from-amber-950/30 dark:to-gray-800 border border-amber-300 dark:border-amber-700/60 p-3.5">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-[#FFC000] text-black border border-black rounded-full shrink-0">
                    <Crown className="h-4 w-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-black text-gray-900 dark:text-white text-xs">
                      CambioCromos PRO
                    </p>
                    <p className="text-[11px] text-gray-600 dark:text-gray-300 mt-0.5 leading-snug">
                      {tr(
                        'proBannerNew',
                        'Anuncios activos ilimitados, 50/día, sin publicidad y 800 créditos/mes'
                      )}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    className="bg-black text-[#FFC000] hover:bg-gray-800 font-black text-xs px-3 shrink-0 rounded-lg"
                    onClick={() => {
                      onClose();
                      window.location.href = `/${locale}/pro`;
                    }}
                  >
                    {tr('proCta', 'Ver PRO')}
                  </Button>
                </div>
              </div>
            )}

            {/* Simple close CTA for burst / duplicate slot */}
            {(isBurst || isDuplicateSlot) && (
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                className="w-full h-10 border-2 border-black dark:border-gray-600 font-bold text-sm rounded-xl"
              >
                {tr('understood', 'Entendido')}
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Opens directly if user needs more credits for the +1 extra single unlock */}
      <CreditsWalletModal
        open={walletOpen}
        onClose={() => {
          setWalletOpen(false);
          void refreshWallet();
          refreshQuota();
        }}
        defaultTab="earn"
      />
    </>
  );
}
