'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from '@/hooks/use-router';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ModernCard } from '@/components/ui/modern-card';
import AuthGuard from '@/components/AuthGuard';
import { useUser, useSupabaseClient } from '@/components/providers/SupabaseProvider';
import { useProfileData } from '@/hooks/profile/useProfileData';
import { ProfileBadges } from '@/components/profile/ProfileBadges';
import { toast } from '@/lib/toast';
import { logger } from '@/lib/logger';
import {
  User,
  Calendar,
  Users,
  Edit3,
  CheckCircle,
  XCircle,
  EyeOff,
  Coins,
  Tv2,
  Loader2,
  Sparkles,
  Copy,
  Check,
  Wallet,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { isNative } from '@/lib/platform';
import { useHighlightCredits } from '@/hooks/marketplace/useHighlightCredits';
import { useRewardedAd } from '@/hooks/useRewardedAd';
import { CreditsWalletModal } from '@/components/credits/CreditsWalletModal';

function ProfileContent() {
  const { user, loading: userLoading } = useUser();
  const supabase = useSupabaseClient();
  const router = useRouter();
  const t = useTranslations('profile.index');

  // Unified credits and rewarded ad hooks
  const {
    balance,
    loading: creditsLoading,
    wallet,
    adRewardCredits,
    earnCredits,
  } = useHighlightCredits();
  const { loadAd, showRewardedAd, isLoading: adLoading, isLoaded: adLoaded } = useRewardedAd();
  const [watchingAd, setWatchingAd] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);

  const referralUrl = wallet.referralCode
    ? `https://www.cambiocromos.com/?ref=${wallet.referralCode}`
    : '';

  const handleCopyReferral = async () => {
    if (!referralUrl) return;
    try {
      await navigator.clipboard.writeText(referralUrl);
      setCopiedRef(true);
      toast.success('Enlace de invitación copiado');
      setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      toast.error('No se pudo copiar el enlace');
    }
  };

  useEffect(() => {
    setIsAndroid(isNative());
  }, []);

  // Preload ad when on Android
  useEffect(() => {
    if (isAndroid && !adLoaded && !adLoading) {
      loadAd();
    }
  }, [isAndroid, adLoaded, adLoading, loadAd]);

  const handleWatchAd = async () => {
    if (watchingAd) return;
    setWatchingAd(true);
    try {
      if (!adLoaded) {
        await loadAd();
      }
      const rewarded = await showRewardedAd();
      if (rewarded) {
        await earnCredits();
        toast.success(t('credits.successReward', { amount: adRewardCredits }));
        // Preload next ad
        loadAd();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'credit_grant_timeout') {
        toast.info(t('credits.rewardProcessing'));
      } else if (msg.includes('rate_limited')) {
        toast.error(t('credits.rateLimited'));
      } else if (msg.includes('daily_limit_reached') || msg.includes('max_ad_balance_reached')) {
        toast.error(t('credits.dailyLimitReached'));
      } else {
        toast.error(t('credits.adError'));
      }
    } finally {
      setWatchingAd(false);
    }
  };

  // Profile data
  const {
    profile,
    nickname,
    ownedCollections: originalOwnedCollections,
    loading,
    error,
  } = useProfileData();

  // Local state for optimistic updates
  const [optimisticOwnedCollections, setOptimisticOwnedCollections] = useState(
    originalOwnedCollections
  );
  const [optimisticNickname, setOptimisticNickname] = useState(nickname);

  // Use optimistic data when available, fallback to original
  const ownedCollections =
    optimisticOwnedCollections.length >= 0
      ? optimisticOwnedCollections
      : originalOwnedCollections;
  const displayNickname = optimisticNickname || nickname;

  // Sync optimistic state when original data changes
  useEffect(() => {
    setOptimisticOwnedCollections(originalOwnedCollections);
    setOptimisticNickname(nickname);
  }, [originalOwnedCollections, nickname]);

  const [actionLoading, setActionLoading] = useState<{
    [key: string]: boolean;
  }>({});

  // Local UI state
  const [editingNickname, setEditingNickname] = useState(false);
  const [tempNickname, setTempNickname] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingNickname && window.matchMedia('(min-width: 768px)').matches) {
      // Small timeout to ensure element is rendered
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [editingNickname]);



  // Handle nickname editing
  const handleEditNickname = () => {
    setTempNickname(displayNickname);
    setEditingNickname(true);
  };

  const handleSaveNickname = async () => {
    if (!user) return;

    const actionKey = 'nick-user';
    const newNickname = tempNickname.trim();

    // Take snapshot for rollback
    const previousNickname = optimisticNickname;

    try {
      setActionLoading(prev => ({ ...prev, [actionKey]: true }));

      // Optimistic update
      setOptimisticNickname(newNickname);
      setEditingNickname(false);
      toast.success(t('successMessage'));

      // Server call
      const { error } = await supabase.from('profiles').upsert(
        {
          id: user.id,
          nickname: newNickname || null,
        },
        { onConflict: 'id' }
      );

      if (error) throw error;
    } catch (err) {
      logger.error('Error updating nickname:', err);

      // Rollback optimistic update
      setOptimisticNickname(previousNickname);
      setEditingNickname(true);
      toast.error(t('errorMessage'));
    } finally {
      setActionLoading(prev => ({ ...prev, [actionKey]: false }));
    }
  };

  const handleCancelNickname = () => {
    setTempNickname('');
    setEditingNickname(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSaveNickname();
    } else if (e.key === 'Escape') {
      handleCancelNickname();
    }
  };



  // Loading and error states
  if (userLoading || loading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-gray-900 dark:text-white text-xl">{t('loading')}</div>
      </div>
    );
  }

  if (!user) {
    router.push('/login');
    return null;
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center space-y-4 text-gray-900 dark:text-white">
          <h1 className="text-2xl font-bold uppercase">{t('errorTitle')}</h1>
          <p>{error}</p>
          <Button
            onClick={() => window.location.reload()}
            className="bg-gold hover:bg-yellow-400 text-gray-900 border-2 border-black font-bold uppercase"
          >
            {t('retryButton')}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-4xl font-black uppercase text-gray-900 dark:text-white drop-shadow-lg mb-2">
            {t('title')}
          </h1>
          <p className="text-gray-600 dark:text-gray-400">{t('subtitle')}</p>

          {/* Quick Actions */}
          <div className="flex justify-center gap-4 mt-6">
            <Button
              variant="outline"
              size="sm"
              onClick={() => router.push('/profile/ignored')}
              className="border-2 border-black dark:border-gray-600 text-gray-900 dark:text-white bg-white dark:bg-gray-800 hover:bg-gold hover:text-gray-900"
            >
              <EyeOff className="w-4 h-4 mr-2" />
              {t('ignoredUsers')}
            </Button>
          </div>
        </div>

        {/* Profile Card */}
        <div className="mb-12">
          <ModernCard className="bg-white dark:bg-gray-800 border-2 border-black dark:border-gray-700 rounded-md shadow-xl overflow-hidden">
            {/* Gradient Header */}
            <div className="bg-gradient-to-r from-blue-500 to-purple-600 p-4 sm:p-6">
              <div className="flex items-center gap-4 sm:gap-6 min-w-0">
                {/* Avatar */}
                <div className="relative shrink-0">
                  <div className="w-16 h-16 sm:w-24 sm:h-24 bg-white/20 backdrop-blur-sm rounded-full flex items-center justify-center shadow-xl border-4 border-white/30">
                    <User className="w-8 h-8 sm:w-12 sm:h-12 text-white" />
                  </div>
                  <div className="absolute -bottom-1 -right-1 w-6 h-6 sm:w-8 sm:h-8 bg-green-400 rounded-full flex items-center justify-center shadow-lg">
                    <CheckCircle className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                  </div>
                </div>

                {/* Profile Info */}
                <div className="flex-1 min-w-0 text-white">
                  {editingNickname ? (
                    <div className="space-y-3">
                      <div className="flex space-x-2">
                        <Input
                          value={tempNickname}
                          onChange={e => setTempNickname(e.target.value)}
                          placeholder={t('usernamePlaceholder')}
                          className="bg-gray-50 border-2 border-black text-gray-900 focus:border-gold focus:ring-gold flex-1 min-w-0"
                          onKeyDown={handleKeyDown}
                          ref={inputRef}
                          disabled={actionLoading['nick-user']}
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          onClick={handleSaveNickname}
                          className="bg-gold hover:bg-yellow-400 text-gray-900 border-2 border-black font-bold uppercase"
                          disabled={actionLoading['nick-user']}
                          type="button"
                        >
                          {actionLoading['nick-user'] ? (
                            t('saving')
                          ) : (
                            <>
                              <CheckCircle className="w-4 h-4 mr-1" />
                              {t('saveButton')}
                            </>
                          )}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={handleCancelNickname}
                          className="bg-[#E84D4D] hover:bg-red-600 text-white border-2 border-black font-bold uppercase"
                          disabled={actionLoading['nick-user']}
                          type="button"
                        >
                          <XCircle className="w-4 h-4 mr-1" />
                          {t('cancelButton')}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 sm:gap-3 mb-1.5 min-w-0">
                        <h2 className="text-xl sm:text-3xl font-bold truncate">
                          {displayNickname || t('noName')}
                        </h2>
                        <Button
                          size="sm"
                          onClick={handleEditNickname}
                          className="bg-white/20 hover:bg-white/30 backdrop-blur-sm border border-white/30 text-white p-2 shrink-0"
                          type="button"
                        >
                          <Edit3 className="w-4 h-4" />
                        </Button>
                      </div>
                      <p className="text-white/90 text-xs sm:text-sm mb-3 break-all">
                        {user?.email}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs sm:text-sm">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-4 h-4 shrink-0" />
                          <span>
                            {t('since')}{' '}
                            {new Date(
                              profile?.created_at || ''
                            ).toLocaleDateString()}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Users className="w-4 h-4 shrink-0" />
                          <span>
                            {(ownedCollections?.length || 0) === 1
                              ? t('collectionsCount', { count: 1 })
                              : t('collectionsCountPlural', { count: ownedCollections?.length || 0 })}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </ModernCard>
        </div>

        {/* UNIFIED CREDITS CARD */}
        <div className="mb-12">
          <ModernCard className="bg-gradient-to-br from-amber-500/10 via-yellow-500/5 to-orange-500/10 dark:from-amber-500/5 dark:to-orange-500/5 border-2 border-black dark:border-gray-700 rounded-md shadow-xl p-6 relative overflow-hidden">
            {/* Background shimmer effect */}
            <div className="absolute top-0 right-0 -mt-4 -mr-4 w-24 h-24 bg-amber-400/10 rounded-full blur-xl pointer-events-none" />

            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
              <div className="flex items-start gap-4 min-w-0">
                <div className="p-3 bg-amber-100 dark:bg-amber-950/40 rounded-xl text-amber-600 dark:text-amber-400 shrink-0 border border-amber-200 dark:border-amber-900/50">
                  <Coins className="w-8 h-8" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xl font-black text-gray-900 dark:text-white flex items-center gap-2">
                    {t('credits.title')}
                  </h3>
                  <p className="text-sm text-gray-600 dark:text-gray-400 mt-1 max-w-xl">
                    {t('credits.subtitle')}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-500 mt-2 italic">
                    {t('credits.howToEarn')}
                  </p>
                </div>
              </div>

              <div className="flex flex-col items-end gap-3 self-stretch md:self-auto shrink-0">
                <div className="text-right">
                  <span className="text-xs text-gray-500 dark:text-gray-400 uppercase tracking-widest font-bold">
                    {t('credits.title')}
                  </span>
                  <div className="text-4xl font-black text-amber-600 dark:text-amber-400 flex items-center gap-2 mt-0.5 justify-end tabular-nums">
                    {creditsLoading ? (
                      <Loader2 className="w-8 h-8 animate-spin text-amber-500" />
                    ) : (
                      <>
                        <span>{balance}</span>
                        <Sparkles className="w-6 h-6 shrink-0 fill-amber-400 text-amber-400 animate-pulse" />
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto">
                  <Button
                    type="button"
                    onClick={() => setWalletOpen(true)}
                    className="w-full sm:w-auto bg-[#FFC000] hover:bg-amber-400 text-black font-black uppercase border-2 border-black shadow-[2px_2px_0_#000] px-5 h-10 rounded-lg text-xs"
                  >
                    <Wallet className="w-4 h-4 mr-1.5" />
                    {(t as unknown as { has?: (k: string) => boolean }).has?.('credits.openWallet')
                      ? t('credits.openWallet')
                      : 'Mi Cartera'}
                  </Button>

                  {isAndroid && (
                    <Button
                      onClick={handleWatchAd}
                      disabled={watchingAd}
                      className="w-full sm:w-auto bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-500 hover:to-orange-500 text-white font-black uppercase border-2 border-black/10 shadow-lg px-5 h-10 rounded-lg text-xs"
                    >
                      {watchingAd ? (
                        <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                      ) : (
                        <Tv2 className="w-4 h-4 mr-1.5" />
                      )}
                      {watchingAd
                        ? t('credits.adLoading')
                        : adLoading
                          ? t('credits.adPreparing')
                          : t('credits.watchAd', { amount: adRewardCredits })}
                    </Button>
                  )}
                </div>
              </div>
            </div>

            {/* Personal Referral Invite Bar (+50 cr each) */}
            {referralUrl && (
              <div className="mt-5 pt-4 border-t border-black/10 dark:border-gray-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-black uppercase text-purple-700 dark:text-purple-300">
                    🎁 Invita amigos (+{wallet.config.referral_bonus_credits} créditos cada uno)
                  </p>
                  <p className="text-[11px] text-gray-600 dark:text-gray-400 truncate mt-0.5">
                    {referralUrl}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleCopyReferral}
                  className="shrink-0 border-2 border-black dark:border-gray-600 font-bold text-xs h-9"
                >
                  {copiedRef ? (
                    <>
                      <Check className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 mr-1.5" />
                      Copiar enlace
                    </>
                  )}
                </Button>
              </div>
            )}
          </ModernCard>
        </div>

        <CreditsWalletModal
          open={walletOpen}
          onClose={() => setWalletOpen(false)}
        />

        {/* BADGES SECTION */}
        <div className="mb-12">
          <ProfileBadges userId={user.id} isOwnProfile={true} isPatron={profile?.is_patron} />
        </div>


      </div>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <AuthGuard>
      <ProfileContent />
    </AuthGuard>
  );
}
