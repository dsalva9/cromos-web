'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { VisuallyHidden } from '@radix-ui/react-visually-hidden';
import { Button } from '@/components/ui/button';
import {
  Coins,
  X,
  Tv2,
  Loader2,
  Zap,
  Sparkles,
  Users,
  Copy,
  Check,
  Share2,
  Gift,
  ArrowUpRight,
  ArrowDownLeft,
  Handshake,
  Crown,
  ShoppingBag,
  PlusCircle,
  Clock,
  CheckCircle2,
  History,
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { useTranslations, useLocale } from 'next-intl';
import { cn } from '@/lib/utils';
import {
  useHighlightCredits,
  type CreditPackItem,
} from '@/hooks/marketplace/useHighlightCredits';
import { useRewardedAd } from '@/hooks/useRewardedAd';
import { useInAppPurchase } from '@/hooks/useInAppPurchase';
import { toast } from '@/lib/toast';
import Link from '@/components/ui/link';

export type CreditsWalletTab = 'earn' | 'spend' | 'history';

interface CreditsWalletModalProps {
  open: boolean;
  onClose: () => void;
  defaultTab?: CreditsWalletTab;
}

const CREDIT_SOURCE_STYLE: Record<
  string,
  { fallbackLabel: string; badgeClass: string }
> = {
  ls_purchase: {
    fallbackLabel: 'Compra Web',
    badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  google_play: {
    fallbackLabel: 'Google Play',
    badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  stripe_purchase: {
    fallbackLabel: 'Compra',
    badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  rewarded_ad: {
    fallbackLabel: 'Anuncio',
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  },
  welcome_bonus: {
    fallbackLabel: 'Bienvenida',
    badgeClass: 'bg-yellow-100 text-yellow-900 dark:bg-yellow-950/60 dark:text-yellow-300',
  },
  trade_reward: {
    fallbackLabel: 'Intercambio',
    badgeClass: 'bg-green-100 text-green-800 dark:bg-green-950/60 dark:text-green-300',
  },
  referral_bonus: {
    fallbackLabel: 'Invitación',
    badgeClass: 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300',
  },
  pro_grant: {
    fallbackLabel: 'PRO',
    badgeClass: 'bg-amber-200 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200',
  },
  spend_highlight: {
    fallbackLabel: 'Destacado',
    badgeClass: 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300',
  },
  spend_match_boost: {
    fallbackLabel: 'Impulso Match',
    badgeClass: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300',
  },
  spend_extra_listing: {
    fallbackLabel: 'Anuncio extra',
    badgeClass: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
  },
  spend_ai_scan: {
    fallbackLabel: 'Escáner IA',
    badgeClass: 'bg-pink-100 text-pink-800 dark:bg-pink-950/60 dark:text-pink-300',
  },
  admin_grant: {
    fallbackLabel: 'Admin',
    badgeClass: 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300',
  },
  refund: {
    fallbackLabel: 'Reembolso',
    badgeClass: 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300',
  },
};

export function formatRemainingHoursMinutes(expiresAt: string | null): string | null {
  if (!expiresAt) return null;
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return null;
  const totalMinutes = Math.ceil(diffMs / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0 && minutes > 0) return `${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h`;
  return `${minutes}m`;
}

export function CreditsWalletModal({
  open,
  onClose,
  defaultTab = 'earn',
}: CreditsWalletModalProps) {
  const t = useTranslations('creditsWallet');
  const locale = useLocale();
  const [activeTab, setActiveTab] = useState<CreditsWalletTab>(defaultTab);
  const [isNativeApp, setIsNativeApp] = useState(false);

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

  const {
    balance,
    loading: walletLoading,
    wallet,
    config,
    packsConfig,
    highlightCosts,
    adRewardCredits,
    adDailyCap,
    adCreditsToday,
    matchBoostCost,
    extraListingCost,
    isMatchBoosted,
    matchBoostExpiresAt,
    refresh,
    earnCredits,
    activateMatchBoost,
  } = useHighlightCredits();

  const { loadAd, showRewardedAd, isLoading: adLoading, isLoaded: adLoaded } = useRewardedAd();
  const { purchaseProduct } = useInAppPurchase();

  const [watchingAd, setWatchingAd] = useState(false);
  const [boostingMatch, setBoostingMatch] = useState(false);
  const [purchasingPackId, setPurchasingPackId] = useState<string | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  useEffect(() => {
    setIsNativeApp(Capacitor.isNativePlatform());
  }, []);

  useEffect(() => {
    if (open) {
      setActiveTab(defaultTab);
      void refresh();
    }
  }, [open, defaultTab, refresh]);

  useEffect(() => {
    if (open && isNativeApp && !adLoaded && !adLoading) {
      loadAd();
    }
  }, [open, isNativeApp, adLoaded, adLoading, loadAd]);

  const referralUrl = useMemo(() => {
    if (!wallet.referralCode) return '';
    return `https://www.cambiocromos.com/?ref=${wallet.referralCode}`;
  }, [wallet.referralCode]);

  const boostRemaining = useMemo(
    () => formatRemainingHoursMinutes(matchBoostExpiresAt),
    [matchBoostExpiresAt]
  );

  const adCapReached = adCreditsToday >= adDailyCap;
  const maxAdBalanceReached = balance >= config.max_free_ad_balance;
  const adProgressPct = Math.min(
    100,
    adDailyCap > 0 ? Math.round((adCreditsToday / adDailyCap) * 100) : 0
  );

  const handleWatchAd = async () => {
    if (watchingAd || adCapReached || maxAdBalanceReached) return;
    setWatchingAd(true);
    try {
      if (!adLoaded) await loadAd();
      const rewarded = await showRewardedAd();
      if (rewarded) {
        try {
          await earnCredits();
          toast.success(
            tr('adRewardSuccess', '+{amount} créditos añadidos a tu saldo', {
              amount: adRewardCredits,
            })
          );
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : '';
          if (msg === 'credit_grant_timeout') {
            toast.info(
              tr(
                'adRewardProcessing',
                'Estamos verificando tu recompensa. Aparecerá en tu saldo en unos segundos.'
              )
            );
          } else if (msg.includes('daily_limit_reached')) {
            toast.error(
              tr('adDailyLimitReached', 'Has alcanzado el límite diario de créditos por anuncios.')
            );
          } else if (msg.includes('max_ad_balance_reached')) {
            toast.error(
              tr('adMaxBalanceReached', 'Has alcanzado el saldo máximo acumulable con anuncios.')
            );
          } else if (msg.includes('rate_limited')) {
            toast.error(tr('adRateLimited', 'Espera unos segundos antes de ver otro anuncio.'));
          } else {
            toast.error(tr('adError', 'No se pudo cargar el anuncio. Inténtalo de nuevo.'));
          }
        }
        loadAd();
      }
    } catch {
      toast.error(tr('adError', 'No se pudo cargar el anuncio. Inténtalo de nuevo.'));
    } finally {
      setWatchingAd(false);
    }
  };

  const handleActivateMatchBoost = async () => {
    if (boostingMatch) return;
    if (balance < matchBoostCost) {
      setActiveTab('earn');
      toast.info(
        tr('insufficientCreditsHint', 'Necesitas {needed} créditos más. ¡Consíguelos gratis aquí!', {
          needed: matchBoostCost - balance,
        })
      );
      return;
    }

    setBoostingMatch(true);
    try {
      await activateMatchBoost();
      toast.success(
        tr('matchBoostSuccess', '⚡ ¡Impulso Match activado por 24 horas!')
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('insufficient_credits')) {
        setActiveTab('earn');
        toast.error(tr('insufficientCredits', 'No tienes suficientes créditos.'));
      } else {
        toast.error(tr('matchBoostError', 'No se pudo activar el Impulso Match.'));
      }
    } finally {
      setBoostingMatch(false);
    }
  };

  const handleBuyPlayPack = async (pack: CreditPackItem) => {
    if (!isNativeApp || !packsConfig.play_packs_enabled || purchasingPackId) return;
    setPurchasingPackId(pack.id);
    try {
      const result = await purchaseProduct(pack.id);
      if (result.success) {
        await refresh();
        toast.success(
          tr('packPurchaseSuccess', '¡+{credits} créditos añadidos!', {
            credits: result.creditsGranted ?? pack.credits,
          })
        );
      } else if (result.error !== 'cancelled') {
        toast.error(result.error || tr('packPurchaseError', 'Error al completar la compra.'));
      }
    } catch {
      toast.error(tr('packPurchaseError', 'Error al completar la compra.'));
    } finally {
      setPurchasingPackId(null);
    }
  };

  const handleCopyReferral = async () => {
    if (!referralUrl) return;
    try {
      await navigator.clipboard.writeText(referralUrl);
      setCopiedRef(true);
      toast.success(tr('referralCopied', 'Enlace de invitación copiado'));
      setTimeout(() => setCopiedRef(false), 2200);
    } catch {
      toast.error(tr('referralCopyError', 'No se pudo copiar el enlace'));
    }
  };

  const handleShareReferral = async () => {
    if (!referralUrl) return;
    const shareText = tr(
      'referralShareText',
      '¡Únete a CambioCromos con mi enlace y ganamos +{amount} créditos cada uno al completar tu perfil y tu primera colección!',
      { amount: config.referral_bonus_credits }
    );
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'CambioCromos',
          text: shareText,
          url: referralUrl,
        });
        return;
      } catch {
        // Fall back to clipboard if user cancels or share fails
      }
    }
    await handleCopyReferral();
  };

  const showPlayPacks =
    isNativeApp && packsConfig.play_packs_enabled && packsConfig.packs.length > 0;

  const dateLocale = locale === 'en' ? 'en-US' : locale === 'pt' ? 'pt-BR' : 'es-ES';

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent
        className="w-[calc(100%-1.5rem)] max-w-[calc(100vw-1.5rem)] sm:max-w-lg p-0 overflow-hidden overflow-x-hidden max-h-[90dvh] flex flex-col rounded-2xl border-2 border-black dark:border-amber-400/60 shadow-2xl bg-white dark:bg-gray-900"
        showCloseButton={false}
      >
        <VisuallyHidden>
          <DialogTitle>{tr('title', 'Mis Créditos')}</DialogTitle>
        </VisuallyHidden>

        {/* ── Neo-Brutalist Gold Hero Header ───────────────────────────────── */}
        <div className="relative bg-gradient-to-br from-[#FFC000] via-amber-400 to-amber-500 px-4 sm:px-5 pt-5 sm:pt-6 pb-4 sm:pb-5 border-b-2 border-black shrink-0 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3.5 right-3.5 p-1.5 rounded-full bg-black/15 hover:bg-black/25 text-black transition-colors"
            aria-label={tr('close', 'Cerrar')}
          >
            <X className="h-4 w-4 stroke-[2.5]" />
          </button>

          <div className="flex items-center gap-3.5 pr-8">
            <div className="w-12 h-12 rounded-xl bg-black text-[#FFC000] border-2 border-black flex items-center justify-center shadow-[2px_2px_0_rgba(0,0,0,0.3)] shrink-0">
              <Coins className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-black uppercase tracking-wider text-black/75">
                  {tr('balanceLabel', 'Tu saldo de Créditos')}
                </span>
                {wallet.isPro && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black text-[#FFC000] text-[10px] font-black uppercase">
                    <Crown className="h-3 w-3" />
                    PRO
                  </span>
                )}
              </div>
              <div className="flex items-baseline gap-2 mt-0.5">
                {walletLoading ? (
                  <Loader2 className="h-6 w-6 animate-spin text-black" />
                ) : (
                  <span className="text-3xl font-black text-black tabular-nums leading-none">
                    {balance.toLocaleString(dateLocale)}
                  </span>
                )}
                <span className="text-sm font-black uppercase text-black/80">
                  {tr('creditsUnit', 'créditos')}
                </span>
              </div>
            </div>
          </div>

          <p className="text-xs font-semibold text-black/80 mt-2.5 leading-snug">
            {tr(
              'subtitle',
              'Úsalos para destacar anuncios, impulsar tu perfil en Match o publicar sueltos extra.'
            )}
          </p>

          {/* Segmented Tabs */}
          <div className="grid grid-cols-3 gap-1.5 mt-4 bg-black/10 p-1 rounded-xl border border-black/20">
            {(
              [
                { id: 'earn', label: tr('tabEarn', 'Ganar') },
                { id: 'spend', label: tr('tabSpend', 'Usar') },
                { id: 'history', label: tr('tabHistory', 'Historial') },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'py-1.5 px-2 rounded-lg text-xs font-black uppercase tracking-wide transition-all',
                  activeTab === tab.id
                    ? 'bg-black text-[#FFC000] shadow-sm'
                    : 'text-black/80 hover:bg-black/10'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* ── Scrollable Body ──────────────────────────────────────────────── */}
        <div className="p-3.5 sm:p-5 space-y-3.5 overflow-y-auto overflow-x-hidden flex-1 min-h-0 min-w-0">
          {/* TAB 1: EARN */}
          {activeTab === 'earn' && (
            <>
              {/* 1. Rewarded Ad (Native Android) */}
              {isNativeApp ? (
                <div className="rounded-xl border-2 border-black dark:border-amber-500/50 bg-amber-50/80 dark:bg-amber-950/25 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-[#FFC000] text-black border-2 border-black shrink-0">
                        <Tv2 className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-black text-sm text-gray-900 dark:text-white leading-tight">
                          {tr('watchAdTitle', 'Ver anuncio recompensado')}
                        </p>
                        <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">
                          {tr('watchAdDesc', '+{amount} créditos al instante · máx. {cap}/día', {
                            amount: adRewardCredits,
                            cap: adDailyCap,
                          })}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 px-2 py-0.5 rounded-full bg-black text-[#FFC000] text-xs font-black">
                      +{adRewardCredits} cr
                    </span>
                  </div>

                  {/* Daily Progress */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-bold text-gray-600 dark:text-gray-400">
                      <span>{tr('adTodayLabel', 'Ganados hoy')}</span>
                      <span className="tabular-nums">
                        {adCreditsToday}/{adDailyCap} cr
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden border border-black/10">
                      <div
                        className="h-full bg-[#FFC000] transition-all duration-300"
                        style={{ width: `${adProgressPct}%` }}
                      />
                    </div>
                  </div>

                  <Button
                    type="button"
                    onClick={handleWatchAd}
                    disabled={watchingAd || adCapReached || maxAdBalanceReached}
                    className="w-full bg-[#FFC000] hover:bg-amber-400 text-black border-2 border-black font-black uppercase text-xs min-h-10 h-auto py-2 px-3 rounded-xl shadow-[2px_2px_0_#000] disabled:opacity-60"
                  >
                    {watchingAd ? (
                      <Loader2 className="h-4 w-4 mr-1.5 animate-spin shrink-0" />
                    ) : (
                      <Tv2 className="h-4 w-4 mr-1.5 shrink-0" />
                    )}
                    <span className="truncate">
                      {adCapReached
                        ? tr('adCapReachedBtn', 'Límite diario completado')
                        : maxAdBalanceReached
                          ? tr('adMaxBalanceBtn', 'Saldo máximo por anuncios alcanzado')
                          : watchingAd
                            ? tr('adWatching', 'Mostrando anuncio...')
                            : adLoading
                              ? tr('adPreparing', 'Preparando anuncio...')
                              : tr('watchAdBtn', 'Ver anuncio (+{amount} cr)', {
                                  amount: adRewardCredits,
                                })}
                    </span>
                  </Button>
                </div>
              ) : (
                <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/20 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-300">
                  <Tv2 className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>
                    {tr(
                      'androidAdTip',
                      'En la app de Android también puedes ganar +{amount} créditos gratis por cada anuncio visto.',
                      { amount: adRewardCredits }
                    )}
                  </span>
                </div>
              )}

              {/* 2. Referral Card (+50 cr each) */}
              <div className="rounded-xl border-2 border-black dark:border-gray-700 bg-white dark:bg-gray-800/90 p-3.5 sm:p-4 space-y-3 min-w-0 overflow-hidden">
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="flex items-start gap-2.5 sm:gap-3 min-w-0 flex-1">
                    <div className="p-2 rounded-lg bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-300 dark:border-purple-700 shrink-0">
                      <Users className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-black text-sm text-gray-900 dark:text-white leading-tight">
                        {tr('referralTitle', 'Invita a un coleccionista')}
                      </p>
                      <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5 leading-snug">
                        {tr(
                          'referralDesc',
                          'Ambos ganáis +{amount} créditos cuando tu amigo complete su perfil y añada su primera colección.',
                          { amount: config.referral_bonus_credits }
                        )}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 px-2 py-0.5 rounded-full bg-purple-600 text-white text-xs font-black">
                    +{config.referral_bonus_credits} cr
                  </span>
                </div>

                {referralUrl && (
                  <div className="space-y-2 min-w-0">
                    <div className="flex items-center gap-2 bg-gray-100 dark:bg-gray-900 border border-gray-300 dark:border-gray-700 rounded-lg px-2.5 py-2 min-w-0 overflow-hidden">
                      <code className="block text-[11px] sm:text-xs font-mono text-gray-800 dark:text-gray-200 truncate flex-1 min-w-0">
                        {referralUrl}
                      </code>
                      <button
                        type="button"
                        onClick={handleCopyReferral}
                        className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-black text-[#FFC000] text-[11px] font-black uppercase hover:bg-gray-800 transition-colors"
                      >
                        {copiedRef ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            {tr('copied', 'Copiado')}
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            {tr('copy', 'Copiar')}
                          </>
                        )}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 text-[11px] font-semibold text-gray-500 dark:text-gray-400 flex-wrap">
                        <span>
                          {tr('referralStats', '{done} completados · {pending} pendientes', {
                            done: wallet.referralCount,
                            pending: wallet.referralPendingCount,
                          })}
                        </span>
                        {wallet.referralCreditsEarned > 0 && (
                          <span className="text-purple-600 dark:text-purple-400 font-bold">
                            (+{wallet.referralCreditsEarned} cr)
                          </span>
                        )}
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleShareReferral}
                        className="h-7 px-2.5 text-xs font-bold border-black dark:border-gray-600"
                      >
                        <Share2 className="h-3.5 w-3.5 mr-1.5" />
                        {tr('share', 'Compartir')}
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {/* 3. Mutual Trade Reward (+10 cr) */}
              <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/60 p-3.5 flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="p-2 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 shrink-0">
                    <Handshake className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-gray-900 dark:text-white leading-tight">
                      {tr('tradeRewardTitle', 'Confirma tus intercambios')}
                    </p>
                    <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">
                      {tr(
                        'tradeRewardDesc',
                        'Gana +{amount} créditos al confirmar cada cambio mutuo (hasta {max}/semana).',
                        {
                          amount: config.trade_reward_credits,
                          max: config.trade_reward_weekly_max,
                        }
                      )}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-xs font-black">
                  +{config.trade_reward_credits} cr
                </span>
              </div>

              {/* 4. Welcome Bonus (+25 cr) */}
              <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/60 p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="p-2 rounded-lg bg-yellow-100 dark:bg-yellow-950/50 text-amber-700 dark:text-amber-300 shrink-0">
                    <Gift className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-gray-900 dark:text-white leading-tight">
                      {tr('welcomeBonusTitle', 'Bono de bienvenida')}
                    </p>
                    <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">
                      {wallet.welcomeBonusClaimed
                        ? tr('welcomeBonusClaimed', '¡Bono ya desbloqueado!')
                        : tr(
                            'welcomeBonusPending',
                            'Completa tu código postal y añade tu 1ª colección para recibir +{amount} cr.',
                            { amount: config.welcome_bonus_credits }
                          )}
                    </p>
                  </div>
                </div>
                {wallet.welcomeBonusClaimed ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0" />
                ) : (
                  <Link
                    href="/templates"
                    onClick={onClose}
                    className="shrink-0 px-2.5 py-1 rounded-lg bg-[#FFC000] text-black border border-black text-xs font-black uppercase hover:bg-amber-400 transition-colors"
                  >
                    +{config.welcome_bonus_credits} cr
                  </Link>
                )}
              </div>

              {/* 5. Google Play Credit Packs (Android Native ONLY + feature-flag gated) */}
              {showPlayPacks && (
                <div className="rounded-xl border-2 border-black dark:border-amber-500/60 bg-white dark:bg-gray-800 p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <ShoppingBag className="h-4 w-4 text-amber-500" />
                    <h3 className="font-black text-sm uppercase text-gray-900 dark:text-white">
                      {tr('playPacksTitle', 'Packs de Créditos (Google Play)')}
                    </h3>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {packsConfig.packs.map((pack) => {
                      const isBusy = purchasingPackId === pack.id;
                      const formattedPrice = pack.price_eur.toFixed(2).replace('.', ',') + '€';
                      return (
                        <button
                          key={pack.id}
                          type="button"
                          disabled={purchasingPackId !== null}
                          onClick={() => handleBuyPlayPack(pack)}
                          className="rounded-xl border-2 border-black dark:border-amber-400/70 bg-amber-50/70 dark:bg-gray-900 p-3 text-left hover:bg-[#FFC000]/25 transition-all disabled:opacity-50"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-black text-base text-gray-900 dark:text-white tabular-nums">
                              {pack.credits}
                            </span>
                            <Coins className="h-4 w-4 text-amber-500 shrink-0" />
                          </div>
                          <p className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase">
                            {tr('creditsUnit', 'créditos')}
                          </p>
                          <div className="mt-2 inline-flex items-center justify-center w-full py-1 rounded-lg bg-black text-[#FFC000] text-xs font-black">
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              formattedPrice
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {/* TAB 2: SPEND */}
          {activeTab === 'spend' && (
            <>
              {/* 1. Match Boost 24h (30 cr) — Everyone (Free & PRO) */}
              <div className="rounded-xl border-2 border-black dark:border-[#FFC000] bg-gradient-to-br from-amber-50 to-yellow-50/80 dark:from-amber-950/30 dark:to-gray-800 p-3.5 sm:p-4 space-y-3 min-w-0 overflow-hidden">
                <div className="flex items-start justify-between gap-2.5 min-w-0">
                  <div className="flex items-start gap-2.5 sm:gap-3 min-w-0 flex-1">
                    <div className="p-2 rounded-lg bg-[#FFC000] text-black border-2 border-black shrink-0">
                      <Zap className="h-4 w-4 fill-black" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-black text-sm text-gray-900 dark:text-white">
                          {tr('matchBoostTitle', 'Impulsar mi perfil en Match (24h)')}
                        </p>
                        {isMatchBoosted && boostRemaining && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black uppercase">
                            <Clock className="h-3 w-3" />
                            {tr('matchBoostActiveTime', 'Activo · {time}', {
                              time: boostRemaining,
                            })}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-600 dark:text-gray-300 mt-0.5 leading-snug">
                        {tr(
                          'matchBoostDesc',
                          'Aparece el primero en las búsquedas de Match y en el buscador de repetidos con insignia dorada durante 24 horas.'
                        )}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-black text-[#FFC000] text-xs font-black">
                    {matchBoostCost} cr
                  </span>
                </div>

                <Button
                  type="button"
                  onClick={handleActivateMatchBoost}
                  disabled={boostingMatch}
                  className="w-full bg-[#FFC000] hover:bg-amber-400 text-black border-2 border-black font-black uppercase text-xs h-10 rounded-xl shadow-[2px_2px_0_#000] px-3"
                >
                  {boostingMatch ? (
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin shrink-0" />
                  ) : (
                    <Zap className="h-4 w-4 mr-1.5 fill-black shrink-0" />
                  )}
                  <span className="truncate">
                    {isMatchBoosted
                      ? tr('matchBoostExtendBtn', 'Extender +24h ({cost} cr)', {
                          cost: matchBoostCost,
                        })
                      : balance >= matchBoostCost
                        ? tr('matchBoostBtn', 'Impulsar mi perfil 24h ({cost} cr)', {
                            cost: matchBoostCost,
                          })
                        : tr('matchBoostNeedMore', 'Necesitas {needed} cr más · Ganar gratis', {
                            needed: matchBoostCost - balance,
                          })}
                  </span>
                </Button>
              </div>

              {/* 2. Highlight a Listing (75 cr / 200 cr) */}
              <div className="rounded-xl border-2 border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/80 p-3.5 sm:p-4 space-y-2.5 min-w-0 overflow-hidden">
                <div className="flex items-start justify-between gap-2.5 min-w-0">
                  <div className="flex items-start gap-2.5 sm:gap-3 min-w-0 flex-1">
                    <div className="p-2 rounded-lg bg-orange-100 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 shrink-0">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-black text-sm text-gray-900 dark:text-white">
                        {tr('highlightTitle', 'Destacar un anuncio')}
                      </p>
                      <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">
                        {tr(
                          'highlightDesc',
                          'Coloca tu anuncio en lo más alto del Marketplace: 48h por {cost48} cr o 7 días por {cost7d} cr.',
                          {
                            cost48: highlightCosts['48_hours'],
                            cost7d: highlightCosts['7_days'],
                          }
                        )}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs font-black text-amber-600 dark:text-amber-400">
                    {highlightCosts['48_hours']} / {highlightCosts['7_days']} cr
                  </span>
                </div>
                <Link
                  href="/marketplace/my-listings"
                  onClick={onClose}
                  className="inline-flex items-center justify-center w-full py-2 px-3 rounded-lg border-2 border-black dark:border-gray-600 text-xs font-black uppercase text-gray-900 dark:text-white hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                >
                  {tr('highlightCta', 'Elegir anuncio para destacar')}
                </Link>
              </div>

              {/* 3. Extra Single Listing (10 cr) */}
              <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 p-3.5 flex items-start justify-between gap-2.5 min-w-0 overflow-hidden">
                <div className="flex items-start gap-2.5 sm:gap-3 min-w-0 flex-1">
                  <div className="p-2 rounded-lg bg-sky-100 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 shrink-0">
                    <PlusCircle className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-gray-900 dark:text-white">
                      {tr('extraListingTitle', 'Anuncio suelto extra')}
                    </p>
                    <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">
                      {tr(
                        'extraListingDesc',
                        'Si superas el límite diario de cromos sueltos, puedes desbloquear +1 al instante por {cost} cr (o publicar un Lote gratis).',
                        { cost: extraListingCost }
                      )}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 text-xs font-black text-sky-700 dark:text-sky-300">
                  {extraListingCost} cr
                </span>
              </div>

              {/* 4. PRO Upsell (if not PRO) */}
              {!wallet.isPro && (
                <div className="rounded-xl bg-gradient-to-r from-amber-50 to-yellow-50 dark:from-amber-950/40 dark:to-gray-800 border-2 border-amber-400/70 p-3.5 flex items-center justify-between gap-2.5 min-w-0 overflow-hidden">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div className="p-2 rounded-full bg-[#FFC000] text-black shrink-0">
                      <Crown className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-black text-xs text-gray-900 dark:text-white">
                        CambioCromos PRO
                      </p>
                      <p className="text-[11px] text-gray-600 dark:text-gray-300 truncate">
                        {tr('proUpsellDesc', '800 créditos/mes + sin anuncios + ilimitados')}
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/pro"
                    onClick={onClose}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-black text-[#FFC000] text-xs font-black uppercase hover:bg-gray-800 transition-colors"
                  >
                    {tr('proUpsellCta', 'Ver PRO')}
                  </Link>
                </div>
              )}
            </>
          )}

          {/* TAB 3: HISTORY */}
          {activeTab === 'history' && (
            <div className="space-y-2.5">
              {wallet.recentTransactions.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <div className="w-12 h-12 rounded-full bg-gray-100 dark:bg-gray-800 mx-auto flex items-center justify-center text-gray-400">
                    <History className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-bold text-gray-700 dark:text-gray-300">
                    {tr('historyEmptyTitle', 'Aún no tienes movimientos')}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {tr(
                      'historyEmptyDesc',
                      'Cuando ganes o uses créditos, verás aquí tu historial.'
                    )}
                  </p>
                </div>
              ) : (
                wallet.recentTransactions.map((tx) => {
                  const isPositive = tx.amount > 0;
                  const meta = CREDIT_SOURCE_STYLE[tx.credit_source] ?? {
                    fallbackLabel: tx.credit_source,
                    badgeClass: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
                  };
                  const sourceLabel = tr(`sources.${tx.credit_source}`, meta.fallbackLabel);
                  return (
                    <div
                      key={tx.id}
                      className="p-3 rounded-xl border border-gray-200 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-800/50 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={cn(
                            'p-1.5 rounded-lg shrink-0',
                            isPositive
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                              : 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400'
                          )}
                        >
                          {isPositive ? (
                            <ArrowUpRight className="h-4 w-4" />
                          ) : (
                            <ArrowDownLeft className="h-4 w-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={cn(
                                'px-1.5 py-0.5 rounded text-[10px] font-bold',
                                meta.badgeClass
                              )}
                            >
                              {sourceLabel}
                            </span>
                            {tx.created_at && (
                              <span className="text-[10px] text-gray-400">
                                {new Date(tx.created_at).toLocaleDateString(dateLocale, {
                                  day: 'numeric',
                                  month: 'short',
                                })}
                              </span>
                            )}
                          </div>
                          {tx.description && (
                            <p className="text-xs font-medium text-gray-700 dark:text-gray-300 truncate mt-0.5">
                              {tx.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <span
                          className={cn(
                            'font-black text-sm tabular-nums block',
                            isPositive
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          )}
                        >
                          {isPositive ? `+${tx.amount}` : tx.amount}
                        </span>
                        <span className="text-[10px] text-gray-400 tabular-nums">
                          {tx.balance_after} cr
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
