'use client';

import { useMemo, useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useParams } from 'next/navigation';
import { useUserProfile } from '@/hooks/social/useUserProfile';
import { ListingCard } from '@/components/marketplace/ListingCard';
import { UserRatingDialog } from '@/components/marketplace/UserRatingDialog';
import { triggerInAppReview } from '@/lib/inAppReview';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { FavoriteButton } from '@/components/social/FavoriteButton';
import { ReportButton } from '@/components/social/ReportButton';
import { IgnoreButton } from '@/components/social/IgnoreButton';
import { ProfileBadgesSimple } from '@/components/badges/ProfileBadgesSimple';
import {
  useUser,
  useSupabaseClient,
} from '@/components/providers/SupabaseProvider';
import { toast } from '@/lib/toast';
import { logger } from '@/lib/logger';
import { cn } from '@/lib/utils';
import { User, Star, Heart, Package, MapPin, Pencil, Ban, Trash2, ArrowLeftRight, Coins, Tv2, Loader2, Sparkles, Crown, AlertTriangle, Copy, Check, Wallet } from 'lucide-react';
import { isNative } from '@/lib/platform';
import { ProBadge, ProAvatarRing } from '@/components/ui/ProBadge';
import { useHighlightCredits } from '@/hooks/marketplace/useHighlightCredits';
import { useRewardedAd } from '@/hooks/useRewardedAd';
import { CreditsWalletModal } from '@/components/credits/CreditsWalletModal';

import {
  AvatarPicker,
  AvatarSelection,
} from '@/components/profile/AvatarPicker';
import { resolveAvatarUrl } from '@/lib/profile/resolveAvatarUrl';
import { useProfileCompletion } from '@/components/providers/ProfileCompletionProvider';
import { SUPPORTED_COUNTRIES } from '@/constants/countries';
import { validatePostcode, getPostcodeRule } from '@/lib/validations/postcode';
import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import { useTranslations } from 'next-intl';
import { UserTradeMatchSection } from '@/components/trades/UserTradeMatchSection';
import { getSupportMailtoUrl } from '@/lib/utils';
import { useMatchStats } from '@/hooks/social/useMatchStats';

type ListingFilter = 'active' | 'reserved' | 'sold' | 'removed';
interface Rating {
  rating: number;
  comment: string | null;
  created_at: string;
}

interface RatingDistribution {
  '5_star': number;
  '4_star': number;
  '3_star': number;
  '2_star': number;
  '1_star': number;
}

interface RatingSummary {
  rating_avg: number;
  rating_count: number;
  rating_distribution: RatingDistribution;
}

// Separate component to avoid hook rules violation (it's in a conditional render context)
function MatchStatCard({
  userId,
  renderStatCard,
}: {
  userId: string;
  renderStatCard: (icon: React.ReactElement, value: number | string, label: string, href?: string) => React.ReactNode;
}) {
  const t = useTranslations('profile.index.stats');
  const { matchCount } = useMatchStats(userId);
  return (
    <>
      {renderStatCard(
        <ArrowLeftRight className="h-6 w-6 mx-auto mb-2 text-gold" />,
        matchCount,
        t('activeMatches'),
        '/intercambios/buscar'
      )}
    </>
  );
}

export default function UserProfilePage() {
  const t = useTranslations('userProfile');
  const tp = useTranslations('profile');
  const params = useParams();
  const { user: currentUser } = useUser();
  const supabase = useSupabaseClient();
  const { updateProfile: updateCompletionProfile, refresh: refreshCompletion } =
    useProfileCompletion();
  const userId = params.userId as string;

  const { profile, listings, loading, error, refetch, adjustFavoritesCount } =
    useUserProfile(userId);
  const { enabled: multiCountryEnabled } = useFeatureFlag('multi_country');

  const [listingFilter, setListingFilter] = useState<ListingFilter>('active');
  const [visibleCount, setVisibleCount] = useState(8);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [formNickname, setFormNickname] = useState('');
  const [formPostcode, setFormPostcode] = useState('');
  const [formCountry, setFormCountry] = useState('ES');
  const [formAvatarPath, setFormAvatarPath] = useState<string | null>(null);
  const [avatarBlob, setAvatarBlob] = useState<{
    blob: Blob;
    fileName: string;
  } | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Ratings state
  const [ratingSummary, setRatingSummary] = useState<RatingSummary | null>(
    null
  );
  const [ratings, setRatings] = useState<Rating[]>([]);
  const [loadingRatings, setLoadingRatings] = useState(false);
  const [isCurrentUserAdmin, setIsCurrentUserAdmin] = useState(false);

  // Profile-level rating interaction state
  const isOwnProfile = currentUser?.id === userId;
  const [canRate, setCanRate] = useState(false);
  const [existingRating, setExistingRating] = useState<{ rating: number; comment: string | null } | null>(null);
  const [showRatingModal, setShowRatingModal] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setFormNickname(
      profile.nickname && profile.nickname !== 'Sin nombre'
        ? profile.nickname
        : ''
    );
    setFormPostcode(profile.postcode ?? '');
    setFormCountry(profile.country_code ?? 'ES');
    setFormAvatarPath(profile.avatar_url ?? null);
    setAvatarBlob(null);
  }, [profile, editDialogOpen]);

  const postcodeRule = useMemo(
    () => getPostcodeRule(formCountry),
    [formCountry]
  );

  // Check if current user is admin
  useEffect(() => {
    async function checkAdmin() {
      if (!currentUser) {
        setIsCurrentUserAdmin(false);
        return;
      }

      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('is_admin')
          .eq('id', currentUser.id)
          .single();

        if (!error && data) {
          setIsCurrentUserAdmin(data.is_admin ?? false);
        }
      } catch (err) {
        logger.error('Error checking admin status:', err);
        setIsCurrentUserAdmin(false);
      }
    }

    void checkAdmin();
  }, [currentUser, supabase]);

  // Fetch ratings (memoized to allow refetch on submit)
  const fetchRatings = useCallback(async () => {
    if (!userId) return;

    setLoadingRatings(true);
    try {
      // Fetch rating summary
      const { data: summaryData, error: summaryError } = await supabase.rpc(
        'get_user_rating_summary',
        { p_user_id: userId }
      );

      if (summaryError) throw summaryError;
      if (summaryData && summaryData.length > 0) {
        setRatingSummary(summaryData[0] as unknown as typeof ratingSummary);
      }

      // Fetch ratings (limit to 50 most recent)
      const { data: ratingsData, error: ratingsError } = await supabase.rpc(
        'get_user_ratings_anonymous',
        { p_user_id: userId, p_limit: 50, p_offset: 0 }
      );

      if (ratingsError) throw ratingsError;
      setRatings(ratingsData || []);
    } catch (err) {
      logger.error('Error fetching ratings:', err);
    } finally {
      setLoadingRatings(false);
    }
  }, [userId, supabase]);

  useEffect(() => {
    void fetchRatings();
  }, [fetchRatings]);

  // Check if current viewer can rate this user
  useEffect(() => {
    async function checkRatingEligibility() {
      if (!currentUser || !userId || isOwnProfile) {
        setCanRate(false);
        setExistingRating(null);
        return;
      }

      try {
        const { data: eligibility } = await supabase.rpc('can_rate_user', {
          p_target_id: userId
        });

        if (eligibility && eligibility.length > 0 && eligibility[0].can_rate) {
          setCanRate(true);
        } else {
          setCanRate(false);
        }

        const { data: myRatingData } = await supabase.rpc('get_my_rating_for_user', {
          p_rated_id: userId
        });

        if (myRatingData && myRatingData.length > 0) {
          setExistingRating({ rating: myRatingData[0].rating, comment: myRatingData[0].comment });
        } else {
          setExistingRating(null);
        }
      } catch (err) {
        logger.error('Error checking rating eligibility on profile:', err);
        setCanRate(false);
      }
    }

    void checkRatingEligibility();
  }, [currentUser, userId, isOwnProfile, supabase]);

  const handleSubmitRating = async (rating: number, comment?: string) => {
    if (!userId || !currentUser) return;

    const { error: submitError } = await supabase.rpc('upsert_user_rating', {
      p_rated_id: userId,
      p_rating: rating,
      p_comment: comment || undefined
    });

    if (submitError) {
      throw new Error(submitError.message);
    }

    setExistingRating({ rating, comment: comment || null });
    void triggerInAppReview('profile_rating_submitted');

    // Refresh ratings summary, list, and user profile aggregates
    void fetchRatings();
    void refetch();
  };

  const displayAvatarUrl = useMemo(
    () => resolveAvatarUrl(profile?.avatar_url ?? null, supabase),
    [profile?.avatar_url, supabase]
  );

  const previewAvatarUrl = useMemo(
    () => resolveAvatarUrl(formAvatarPath, supabase),
    [formAvatarPath, supabase]
  );

  const userCountryInfo = useMemo(
    () => SUPPORTED_COUNTRIES.find(c => c.code === profile?.country_code),
    [profile?.country_code]
  );

  const statusCounts = useMemo(() => {
    const counts: Record<ListingFilter, number> = {
      active: 0,
      reserved: 0,
      sold: 0,
      removed: 0,
    };
    listings.forEach(listing => {
      const status = listing.status as ListingFilter;
      if (status in counts) {
        counts[status] += 1;
      }
    });
    return counts;
  }, [listings]);

  // Unified credits and rewarded ad hooks for own profile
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

  // Preload ad when on Android and viewing own profile
  useEffect(() => {
    if (isAndroid && isOwnProfile && !adLoaded && !adLoading) {
      loadAd();
    }
  }, [isAndroid, isOwnProfile, adLoaded, adLoading, loadAd]);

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
        toast.success(tp('index.credits.successReward', { amount: adRewardCredits }));
        // Preload next ad
        loadAd();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'credit_grant_timeout') {
        toast.info(tp('index.credits.rewardProcessing'));
      } else if (msg.includes('rate_limited')) {
        toast.error(tp('index.credits.rateLimited'));
      } else if (msg.includes('daily_limit_reached') || msg.includes('max_ad_balance_reached')) {
        toast.error(tp('index.credits.dailyLimitReached'));
      } else {
        toast.error(tp('index.credits.adError'));
      }
    } finally {
      setWatchingAd(false);
    }
  };

  const availableStatuses = useMemo<ListingFilter[]>(
    () => (isOwnProfile ? ['active', 'reserved', 'sold', 'removed'] : ['active']),
    [isOwnProfile]
  );

  useEffect(() => {
    if (!availableStatuses.includes(listingFilter)) {
      setListingFilter(availableStatuses[0]);
    }
  }, [availableStatuses, listingFilter]);

  const filteredListings = useMemo(
    () =>
      listings.filter(
        listing =>
          availableStatuses.includes(listing.status as ListingFilter) &&
          listing.status === listingFilter
      ),
    [listings, listingFilter, availableStatuses]
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="animate-spin h-12 w-12 border-4 border-gold border-r-transparent rounded-full" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-900 dark:text-white text-xl mb-4">{t('notFoundTitle')}</p>
          <p className="text-gray-500 dark:text-gray-400 mt-4">
            {t('notFoundContact')}{' '}
            <a
              href={getSupportMailtoUrl()}
              className="text-gold hover:text-yellow-600 underline font-bold"
            >
              soporte@cambiocromos.com
            </a>
          </p>
        </div>
      </div>
    );
  }

  const emailDisplay = isOwnProfile ? (currentUser?.email ?? null) : null;

  const locationDisplay = profile.location_label ?? null;

  const listingTabs = availableStatuses.map(status => ({
    value: status,
    label: t(`status.${status}`),
    badge: (
      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-black/10 border border-black/30">
        {statusCounts[status]}
      </span>
    ),
  }));
  const handleAvatarSelection = async (selection: AvatarSelection) => {
    if (selection.type === 'preset') {
      // Preset avatar - just store the public path
      setFormAvatarPath(selection.value);
      setAvatarBlob(null);
    } else if (selection.type === 'upload') {
      // Uploaded image - store blob for later upload
      setAvatarBlob({ blob: selection.value, fileName: selection.fileName });
      // Create temporary preview
      const previewUrl = URL.createObjectURL(selection.value);
      setFormAvatarPath(previewUrl);
    } else if (selection.type === 'remove') {
      setFormAvatarPath(null);
      setAvatarBlob(null);
    }
  };

  const handleSaveProfile = async () => {
    if (!currentUser) return;

    const trimmedNickname = formNickname.trim();
    const trimmedPostcode = formPostcode.trim();

    if (!trimmedNickname) {
      toast.error(t('toast.nicknameRequired'));
      return;
    }

    if (trimmedNickname.toLowerCase() === 'sin nombre') {
      toast.error(t('toast.nicknameInvalid'));
      return;
    }

    if (!trimmedPostcode) {
      toast.error(t('toast.postcodeRequired', { field: postcodeRule.label.toLowerCase() }));
      return;
    }

    if (!validatePostcode(trimmedPostcode, formCountry)) {
      toast.error(t('toast.postcodeInvalid', { field: postcodeRule.label.toLowerCase(), placeholder: postcodeRule.placeholder }));
      return;
    }

    try {
      setSavingProfile(true);

      const { data: existingNickname, error: nicknameError } = await supabase
        .from('profiles')
        .select('id')
        .ilike('nickname', trimmedNickname)
        .neq('id', currentUser.id)
        .maybeSingle();

      if (nicknameError) {
        throw nicknameError;
      }

      if (existingNickname) {
        toast.error(t('toast.nicknameTaken'));
        return;
      }

      let finalAvatarPath = formAvatarPath;

      // Upload avatar blob if exists
      if (avatarBlob) {
        setUploadingAvatar(true);
        const storagePath = `avatars/${currentUser.id}/${avatarBlob.fileName}`;

        const { error: uploadError } = await supabase.storage
          .from('avatars')
          .upload(storagePath, avatarBlob.blob, {
            upsert: true,
            cacheControl: '3600',
            contentType: 'image/webp',
          });

        if (uploadError) throw uploadError;

        finalAvatarPath = storagePath;
        setUploadingAvatar(false);
      }

      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          nickname: trimmedNickname,
          postcode: trimmedPostcode,
          country_code: formCountry,
          avatar_url: finalAvatarPath,
        })
        .eq('id', currentUser.id);

      if (updateError) {
        if ('code' in updateError && updateError.code === '23505') {
          toast.error('Ese usuario ya está en uso. Prueba con otro.');
          return;
        }
        throw updateError;
      }

      toast.success(t('toast.profileUpdated'));
      setEditDialogOpen(false);
      if (isOwnProfile) {
        updateCompletionProfile({
          nickname: trimmedNickname,
          postcode: trimmedPostcode,
        });
        void refreshCompletion();
      }
      await refetch();
    } catch (updateErr) {
      let isValidationError = false;

      if (
        updateErr &&
        typeof updateErr === 'object'
      ) {
        const msg = 'message' in updateErr ? String(updateErr.message).toLowerCase() : '';
        const code = 'code' in updateErr ? String((updateErr as { code: string }).code) : '';

        if (
          msg.includes('codigo postal') ||
          msg.includes('postcode') ||
          code === 'P0001'
        ) {
          logger.warnLocal('Postcode validation error on profile update:', updateErr);
          toast.error(t('toast.postcodeApiError'));
          isValidationError = true;
        } else if (code === '23505') {
          logger.warnLocal('Nickname unique constraint error on profile update:', updateErr);
          toast.error('Ese usuario ya está en uso. Prueba con otro.');
          isValidationError = true;
        }
      }

      if (!isValidationError) {
        logger.error('Profile update failed', updateErr);
        toast.error(t('toast.updateError'));
      }
    } finally {
      setSavingProfile(false);
      setUploadingAvatar(false);
    }
  };

  const renderStatCard = (
    icon: React.ReactElement,
    value: number | string,
    label: string,
    href?: string
  ) => {
    const card = (
      <div className="text-center bg-gray-50 dark:bg-gray-800 rounded-xl p-4 border border-gray-100 dark:border-gray-700 hover:border-gray-200 dark:hover:border-gray-600 transition-colors">
        {icon}
        <p className="text-2xl font-black text-gray-900 dark:text-white">{value}</p>
        <p className="text-sm text-gray-500 dark:text-gray-400">{label}</p>
      </div>
    );

    if (!href) return card;

    return (
      <Link
        href={href}
        className="block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-white transition-transform hover:scale-[1.02]"
      >
        {card}
      </Link>
    );
  };

  const renderStars = (rating: number) => {
    return (
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map(star => (
          <Star
            key={star}
            className={`h-5 w-5 ${star <= rating ? 'fill-gold text-gold' : 'text-gray-200'
              }`}
          />
        ))}
      </div>
    );
  };

  const renderRatingBar = (count: number, total: number) => {
    const percentage = total > 0 ? (count / total) * 100 : 0;
    return (
      <div className="flex items-center gap-3 w-full">
        <div className="flex-1 h-3 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden border border-gray-200 dark:border-gray-700">
          <div
            className="h-full bg-gold transition-all"
            style={{ width: `${percentage}%` }}
          />
        </div>
        <span className="text-sm text-gray-500 dark:text-gray-400 font-bold min-w-[3rem] text-right">
          {count}
        </span>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <div className="container mx-auto px-4 py-8">
        <div className="space-y-6">
          {/* Flagged Banner */}
          {isOwnProfile && profile.is_flagged && (
            <div className="bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800 rounded-xl p-4 flex items-start sm:items-center gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-500 shrink-0 mt-0.5 sm:mt-0" />
              <p className="text-sm text-amber-800 dark:text-amber-400 font-medium">
                Tu cuenta está en revisión. Algunas funciones pueden estar limitadas temporalmente.
              </p>
            </div>
          )}

          {/* Profile Header */}
          <div 
            className={cn(
              "mb-8 rounded-2xl border shadow-sm transition-all duration-300",
              profile.is_pro
                ? "border-2 bg-white dark:bg-gray-800"
                : profile.is_patron 
                  ? "border-amber-300 dark:border-amber-800 bg-gradient-to-br from-amber-50/40 via-white to-orange-50/30 dark:from-amber-950/20 dark:via-gray-800 dark:to-orange-950/15" 
                  : "border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800"
            )}
            style={profile.is_pro ? {
              borderColor: '#FFC000',
              boxShadow: '0 0 20px rgba(255,192,0,0.25)',
              background: 'linear-gradient(135deg, rgba(255,192,0,0.06), transparent 60%)',
            } : undefined}
          >
            <div className="p-6">
              <div className="flex flex-col md:flex-row gap-6">
                {/* Avatar */}
                <div className="flex-shrink-0">
                  <ProAvatarRing isPro={!!profile.is_pro} size="lg">
                  {displayAvatarUrl ? (
                    <Image
                      src={displayAvatarUrl}
                      alt={profile.nickname}
                      width={120}
                      height={120}
                      className={cn(
                        "rounded-full object-cover shadow-sm bg-gray-50 dark:bg-gray-800",
                        !profile.is_pro && profile.is_patron 
                          ? "border-4 border-amber-400 dark:border-amber-500" 
                          : !profile.is_pro
                            ? "border border-gray-200 dark:border-gray-700"
                            : "border-4"
                      )}
                      style={profile.is_pro ? { borderColor: '#FFC000', boxShadow: '0 0 12px rgba(255,192,0,0.3)' } : undefined}
                    />
                  ) : (
                    <div 
                      className={cn(
                        "w-[120px] h-[120px] rounded-full flex items-center justify-center",
                        !profile.is_pro && profile.is_patron 
                          ? "border-4 border-amber-400 dark:border-amber-500 bg-amber-50 dark:bg-amber-950/20" 
                          : !profile.is_pro
                            ? "border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800"
                            : "border-4 bg-amber-50 dark:bg-amber-950/20"
                      )}
                      style={profile.is_pro ? { borderColor: '#FFC000', boxShadow: '0 0 12px rgba(255,192,0,0.3)' } : undefined}
                    >
                      <User className={cn("h-16 w-16", profile.is_pro ? "text-amber-500 dark:text-amber-400" : profile.is_patron ? "text-amber-500 dark:text-amber-400" : "text-gray-400")} />
                    </div>
                  )}
                  </ProAvatarRing>
                </div>

                {/* Info */}
                <div className="flex-1">
                  <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3 mb-4">
                    <div>
                      <h1 className="text-3xl font-black text-gray-900 dark:text-white mb-2 flex items-center gap-2">
                        {profile.nickname}
                        {profile.is_pro && (
                          currentUser?.id === userId ? (
                            <Link href={`/${params.locale}/pro`} className="hover:opacity-80 transition-opacity">
                              <ProBadge size="md" />
                            </Link>
                          ) : (
                            <ProBadge size="md" />
                          )
                        )}
                      </h1>

                      {/* Email & Location */}
                      {emailDisplay && (
                        <p className="text-gray-500 dark:text-gray-400 text-sm md:text-base font-medium">
                          {emailDisplay}
                        </p>
                      )}
                      <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400 mt-2">
                        <MapPin className="h-4 w-4 text-gray-400" />
                        <span>
                          {userCountryInfo && <span className="mr-1">{userCountryInfo.flag}</span>}
                          {locationDisplay ??
                            (isOwnProfile
                              ? t('addPostcodePrompt')
                              : t('locationUnavailable'))}
                        </span>
                      </div>

                      {/* Rating */}
                      <div className="flex items-center gap-2 mt-3">
                        <a
                          href="#valoraciones"
                          className="flex items-center gap-2 hover:opacity-80 transition-opacity"
                          onClick={e => {
                            e.preventDefault();
                            document
                              .getElementById('valoraciones')
                              ?.scrollIntoView({ behavior: 'smooth' });
                          }}
                        >
                          <div className="flex items-center gap-1 bg-gray-50 dark:bg-gray-800 px-2 py-1 rounded-lg border border-gray-100 dark:border-gray-700">
                            <Star className="h-5 w-5 fill-gold text-gold" />
                            <span className="text-gray-900 dark:text-white font-bold text-lg">
                              {profile.rating_avg.toFixed(1)}
                            </span>
                          </div>
                          <span className="text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors text-sm font-medium">
                            ({profile.rating_count}{' '}
                            {profile.rating_count === 1
                              ? t('ratingsCountOne')
                              : t('ratingsCountOther')}
                            )
                          </span>
                        </a>
                      </div>

                      {/* PRO badge */}
                      {profile.is_pro && (
                        <div className="flex items-center gap-2 mt-2">
                          <span
                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider text-white border-2 shadow-md"
                            style={{
                              background: 'linear-gradient(135deg, #FFC000, #F59E0B)',
                              borderColor: '#FFC000',
                              boxShadow: '2px 2px 0px 0px #B8860B, 0 0 12px rgba(255,192,0,0.3)',
                            }}
                          >
                            <Crown className="h-3.5 w-3.5" />
                            <span>CambioCromos PRO</span>
                          </span>
                        </div>
                      )}

                      {/* Patron badge */}
                      {profile.is_patron && !profile.is_pro && (
                        <div className="flex items-center gap-2 mt-2">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-400 border-2 border-amber-400 dark:border-amber-800 shadow-[2px_2px_0px_0px_rgba(245,158,11,1)]">
                            <span>☕</span>
                            <span>{tp('patron.badgeTitle')}</span>
                          </span>
                        </div>
                      )}

                      {/* Reputation badge */}
                      {profile.completed_trades > 0 && (
                        <div className="flex items-center gap-2 mt-2">
                          <span className={cn(
                            'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-black uppercase tracking-wider border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]',
                            profile.trade_reputation_tier === 'novato' && 'bg-gray-100 text-gray-700',
                            profile.trade_reputation_tier === 'coleccionista' && 'bg-blue-100 text-blue-800',
                            profile.trade_reputation_tier === 'experto' && 'bg-green-100 text-green-800',
                            profile.trade_reputation_tier === 'veterano' && 'bg-yellow-100 text-yellow-800',
                            profile.trade_reputation_tier === 'leyenda' && 'bg-purple-100 text-purple-800'
                          )}>
                            <span>
                              {profile.trade_reputation_tier === 'novato' && '🌱'}
                              {profile.trade_reputation_tier === 'coleccionista' && '📦'}
                              {profile.trade_reputation_tier === 'experto' && '⭐'}
                              {profile.trade_reputation_tier === 'veterano' && '🏆'}
                              {profile.trade_reputation_tier === 'leyenda' && '👑'}
                            </span>
                            <span>
                              {t(`reputation.${profile.trade_reputation_tier}`)}
                            </span>
                          </span>
                          <span className="text-sm font-medium text-gray-500 dark:text-gray-400">
                            · {profile.completed_trades} {profile.completed_trades === 1 ? 'intercambio' : 'intercambios'} completado{profile.completed_trades === 1 ? '' : 's'}
                          </span>
                        </div>
                      )}

                      {/* Badges - Admin and suspension badges only visible to admins */}
                      <div className="flex gap-2 mt-3">
                        {profile.is_admin && isCurrentUserAdmin && (
                          <Badge className="bg-red-50 text-red-600 border-red-100">
                            {t('badges.admin')}
                          </Badge>
                        )}
                        {profile.is_suspended && !profile.deleted_at && isCurrentUserAdmin && (
                          <Badge className="bg-red-50 text-red-600 border-red-100 flex items-center gap-1">
                            <Ban className="h-3 w-3" />
                            {t('badges.suspended')}
                          </Badge>
                        )}
                        {profile.deleted_at && isCurrentUserAdmin && (
                          <Badge className="bg-orange-50 text-orange-600 border-orange-100 flex items-center gap-1">
                            <Trash2 className="h-3 w-3" />
                            {t('badges.deleted')}
                          </Badge>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      {!isOwnProfile && currentUser && (
                        <div className="flex items-center gap-3 flex-wrap">
                          {canRate && (
                            <Button
                              onClick={() => setShowRatingModal(true)}
                              className="bg-gold text-black hover:bg-yellow-400 font-bold border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] text-xs sm:text-sm"
                              size="sm"
                            >
                              <Star className="w-4 h-4 mr-1.5 fill-black" />
                              {existingRating
                                ? t('ratings.updateRating')
                                : t('ratings.rateUser', { nickname: profile?.nickname || 'usuario' })}
                            </Button>
                          )}
                          <FavoriteButton
                            userId={userId}
                            onFavoriteDelta={adjustFavoritesCount}
                          />
                          <IgnoreButton
                            userId={userId}
                            variant="outline"
                            size="sm"
                          />
                          <ReportButton
                            entityType="user"
                            entityId={userId}
                            variant="outline"
                            size="sm"
                          />
                        </div>
                      )}

                      {isOwnProfile && (
                        <Dialog
                          open={editDialogOpen}
                          onOpenChange={setEditDialogOpen}
                        >
                          <DialogTrigger asChild>
                            <Button
                              variant="outline"
                              className="border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 hover:text-gray-900 dark:hover:text-white"
                            >
                              <Pencil className="w-4 h-4 mr-2" />
                              {t('editModal.btn')}
                            </Button>
                          </DialogTrigger>

                          <DialogContent className="max-w-2xl p-0 max-h-[calc(100dvh-6rem)]">
                            <div className="p-6 pb-4 flex-shrink-0">
                              <DialogHeader>
                                <DialogTitle>{t('editModal.title')}</DialogTitle>
                                <DialogDescription>
                                  {t('editModal.desc')}
                                </DialogDescription>
                              </DialogHeader>
                            </div>

                            <div className="px-6 pb-6 space-y-6 overflow-y-auto flex-1 min-h-0">
                              <div className="space-y-3">
                                <Label>{t('editModal.avatarLabel')}</Label>
                                <AvatarPicker
                                  currentAvatarUrl={previewAvatarUrl}
                                  onSelect={handleAvatarSelection}
                                  uploading={uploadingAvatar}
                                />
                              </div>

                              <div className="space-y-2">
                                <Label htmlFor="nickname">{t('editModal.nicknameLabel')}</Label>
                                <Input
                                  id="nickname"
                                  value={formNickname}
                                  onChange={event =>
                                    setFormNickname(event.target.value)
                                  }
                                  maxLength={50}
                                  placeholder={t('editModal.nicknamePlaceholder')}
                                  required
                                />
                              </div>

                              {multiCountryEnabled && (
                                <div className="space-y-2">
                                  <Label htmlFor="country">{t('editModal.countryLabel')}</Label>
                                  <Select value={formCountry} onValueChange={(val) => { setFormCountry(val); setFormPostcode(''); }}>
                                    <SelectTrigger id="country">
                                      <SelectValue placeholder={t('editModal.countryPlaceholder')} />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {SUPPORTED_COUNTRIES.map(country => (
                                        <SelectItem key={country.code} value={country.code}>
                                          {country.flag} {country.name}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                              )}

                              <div className="space-y-2">
                                <Label htmlFor="postcode">{postcodeRule.label}</Label>
                                <Input
                                  id="postcode"
                                  value={formPostcode}
                                  onChange={event =>
                                    setFormPostcode(event.target.value)
                                  }
                                  maxLength={postcodeRule.maxLength}
                                  placeholder={postcodeRule.placeholder}
                                  required
                                  inputMode={formCountry === 'AR' || formCountry === 'BR' ? 'text' : 'numeric'}
                                />
                                <p className="text-xs text-gray-400 dark:text-gray-500">
                                  {t('editModal.postcodeHint')}
                                </p>
                              </div>
                            </div>

                            <div className="p-6 pt-4 border-t border-gray-100 dark:border-gray-700 flex-shrink-0">
                              <DialogFooter className="sm:justify-between">
                                <Button
                                  variant="outline"
                                  className="border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
                                  onClick={() => setEditDialogOpen(false)}
                                  type="button"
                                  disabled={savingProfile}
                                >
                                  {t('editModal.cancel')}
                                </Button>
                                <Button
                                  className="bg-gold text-black hover:bg-gold-light font-bold"
                                  onClick={handleSaveProfile}
                                  type="button"
                                  disabled={savingProfile || uploadingAvatar}
                                >
                                  {savingProfile
                                    ? t('editModal.saving')
                                    : t('editModal.save')}
                                </Button>
                              </DialogFooter>
                            </div>
                          </DialogContent>
                        </Dialog>
                      )}
                    </div>
                  </div>

                  {/* Stats */}
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mt-6">
                    {renderStatCard(
                      <Package className="h-6 w-6 mx-auto mb-2 text-gold" />,
                      statusCounts.active,
                      t('stats.activeListings'),
                      isOwnProfile ? '/marketplace/my-listings' : undefined
                    )}

                    {renderStatCard(
                      <Heart className="h-6 w-6 mx-auto mb-2 text-gold" />,
                      profile.favorites_count,
                      t('stats.favorites'),
                      isOwnProfile ? '/favorites' : undefined
                    )}

                    {renderStatCard(
                      <span className="text-2xl block text-center mb-1">📬</span>,
                      profile.completed_trades,
                      t('stats.completedTrades')
                    )}

                    <a
                      href="#valoraciones"
                      onClick={e => {
                        e.preventDefault();
                        document
                          .getElementById('valoraciones')
                          ?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-white transition-transform hover:scale-[1.02]"
                    >
                      <div className="text-center bg-gray-50 dark:bg-gray-800 rounded-xl p-4 border border-gray-100 dark:border-gray-700 hover:border-gray-200 dark:hover:border-gray-600 transition-colors">
                        <Star className="h-6 w-6 mx-auto mb-2 text-gold" />
                        <p className="text-2xl font-black text-gray-900 dark:text-white">
                          {profile.rating_count}
                        </p>
                        <p className="text-sm text-gray-500 dark:text-gray-400">{t('ratings.title')}</p>
                      </div>
                    </a>

                    <MatchStatCard userId={userId} renderStatCard={renderStatCard} />
                  </div>

                  {/* UNIFIED CREDITS CARD */}
                  {isOwnProfile && (
                    <div className="mt-6 bg-gradient-to-br from-amber-500/10 via-yellow-500/5 to-orange-500/10 dark:from-amber-500/5 dark:to-orange-500/5 border-2 border-black dark:border-gray-700 rounded-2xl p-5 shadow-sm relative overflow-hidden">
                      <div className="absolute top-0 right-0 -mt-4 -mr-4 w-20 h-20 bg-amber-400/10 rounded-full blur-lg pointer-events-none" />

                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="p-2.5 bg-amber-100 dark:bg-amber-950/40 rounded-xl text-amber-600 dark:text-amber-400 shrink-0 border border-amber-200 dark:border-amber-900/50">
                            <Coins className="w-6 h-6" />
                          </div>
                          <div className="min-w-0">
                            <h4 className="text-base font-black text-gray-900 dark:text-white flex items-center gap-1.5">
                              {tp('index.credits.title')}
                            </h4>
                            <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5 max-w-md leading-relaxed">
                              {tp('index.credits.subtitle')}
                            </p>
                            <p className="text-[10px] text-gray-500 dark:text-gray-500 mt-1 italic">
                              {tp('index.credits.howToEarn')}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-2 self-stretch sm:self-auto shrink-0">
                          <div className="text-right">
                            <span className="text-[10px] text-gray-500 dark:text-gray-400 uppercase tracking-widest font-bold">
                              {tp('index.credits.title')}
                            </span>
                            <div className="text-3xl font-black text-amber-600 dark:text-amber-400 flex items-center gap-1.5 justify-end tabular-nums">
                              {creditsLoading ? (
                                <Loader2 className="w-6 h-6 animate-spin text-amber-500" />
                              ) : (
                                <>
                                  <span>{balance}</span>
                                  <Sparkles className="w-5 h-5 shrink-0 fill-amber-400 text-amber-400" />
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-2 justify-end w-full sm:w-auto">
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => setWalletOpen(true)}
                              className="bg-[#FFC000] hover:bg-amber-400 text-black font-black uppercase border-2 border-black shadow-[2px_2px_0_#000] px-3.5 h-9 rounded-lg text-xs"
                            >
                              <Wallet className="w-3.5 h-3.5 mr-1.5" />
                              {(tp as unknown as { has?: (k: string) => boolean }).has?.('index.credits.openWallet')
                                ? tp('index.credits.openWallet')
                                : 'Mi Cartera'}
                            </Button>

                            {isAndroid && (
                              <Button
                                onClick={handleWatchAd}
                                disabled={watchingAd}
                                size="sm"
                                className="bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-500 hover:to-orange-500 text-white font-black uppercase shadow-md px-3.5 h-9 rounded-lg text-xs"
                              >
                                {watchingAd ? (
                                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                                ) : (
                                  <Tv2 className="w-3.5 h-3.5 mr-1.5" />
                                )}
                                {watchingAd
                                  ? tp('index.credits.adLoading')
                                  : adLoading
                                    ? tp('index.credits.adPreparing')
                                    : tp('index.credits.watchAd', { amount: adRewardCredits })}
                              </Button>
                            )}
                          </div>
                        </div>
                      </div>

                      {referralUrl && (
                        <div className="mt-4 pt-3 border-t border-black/10 dark:border-gray-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="min-w-0">
                            <p className="text-[11px] font-black uppercase text-purple-700 dark:text-purple-300">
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
                            className="shrink-0 border-2 border-black dark:border-gray-600 font-bold text-xs h-8"
                          >
                            {copiedRef ? (
                              <>
                                <Check className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                                Copiado
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 mr-1" />
                                Copiar enlace
                              </>
                            )}
                          </Button>
                        </div>
                      )}

                      <CreditsWalletModal
                        open={walletOpen}
                        onClose={() => setWalletOpen(false)}
                      />
                    </div>
                  )}

                  {/* Patron CTA Card for own profile */}
                  {isOwnProfile && !profile.is_patron && (
                    <div className="mt-6 bg-gradient-to-r from-amber-500/10 via-amber-400/5 to-orange-500/10 border-2 border-dashed border-amber-300 dark:border-amber-800 rounded-2xl p-5 shadow-sm">
                      <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
                        <div className="w-12 h-12 rounded-full bg-amber-100 dark:bg-amber-900/50 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0 text-2xl border border-amber-200 dark:border-amber-800 shadow-[2px_2px_0px_0px_rgba(245,158,11,0.3)]">
                          ☕
                        </div>
                        <div className="flex-1">
                          <h4 className="text-base font-black text-amber-950 dark:text-amber-300">
                            {tp('patron.ctaTitle')}
                          </h4>
                          <p className="text-sm text-amber-800/80 dark:text-amber-400/80 mt-1 leading-relaxed">
                            {tp('patron.ctaDescription')}
                          </p>
                        </div>
                        <a
                          href="https://buymeacoffee.com/cambiocromos"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm uppercase px-5 py-2.5 rounded-xl transition-all duration-200 shadow-sm hover:shadow whitespace-nowrap shrink-0"
                        >
                          {tp('patron.ctaButton')}
                        </a>
                      </div>
                    </div>
                  )}

                  {/* BADGES SUBSECTION */}
                  <div className="mt-6 pt-6 border-t border-gray-200 dark:border-gray-700">
                    {profile.is_patron && (
                      <div className="mb-6 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/20 dark:to-orange-950/20 border border-amber-200 dark:border-amber-900/50 rounded-2xl p-4 flex items-center gap-4 shadow-sm">
                        <div className="w-12 h-12 rounded-full bg-amber-100 dark:bg-amber-900/50 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0 text-2xl border border-amber-200 dark:border-amber-800 shadow-[2px_2px_0px_0px_rgba(245,158,11,0.5)]">
                          ☕
                        </div>
                        <div>
                          <h4 className="text-sm font-black text-amber-950 dark:text-amber-300">
                            {tp('patron.badgeTitle')}
                          </h4>
                          <p className="text-xs text-amber-800/80 dark:text-amber-400/80 mt-1 leading-relaxed">
                            {tp('patron.badgeDescription')}
                          </p>
                        </div>
                      </div>
                    )}
                    <ProfileBadgesSimple userId={userId} isOwnProfile={isOwnProfile} />
                  </div>
                </div>
              </div>
            </div>
          </div>
      </div>

      {/* Trade Match Section — shows overlap with this user */}
      <UserTradeMatchSection userId={userId} nickname={profile?.nickname} avatarUrl={displayAvatarUrl} />

      {/* Active Listings Section */}
      {(isOwnProfile || statusCounts.active > 0) && (
        <div className="space-y-6 mt-8">
          <h2 className="text-2xl font-black text-gray-900 dark:text-white">
            {isOwnProfile ? t('listings.titleOwn') : t('listings.title')}
          </h2>

          {/* Tab bar – own profile only */}
          {isOwnProfile && (
            <SegmentedTabs
              tabs={listingTabs}
              value={listingFilter}
              onValueChange={(v) => {
                setListingFilter(v as ListingFilter);
                setVisibleCount(8);
              }}
            />
          )}

          {filteredListings.length === 0 ? (
            <div className="text-center py-16 border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-lg bg-white/50 dark:bg-gray-800/50">
              <p className="text-gray-500 dark:text-gray-400 text-lg">
                {isOwnProfile
                  ? t(`emptyListings.${listingFilter}`)
                  : t('listings.empty')}
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {filteredListings.slice(0, visibleCount).map(listing => (
                  <ListingCard key={listing.id} listing={listing} />
                ))}
              </div>
              {visibleCount < filteredListings.length && (
                <div className="flex justify-center mt-4">
                  <Button
                    variant="outline"
                    onClick={() => setVisibleCount(v => v + 8)}
                    className="border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 bg-white dark:bg-gray-800 hover:bg-gray-50 dark:hover:bg-gray-700 hover:text-gray-900 dark:hover:text-white"
                  >
                    {t('listings.seeMore')}
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      )}

        {/* Ratings Section */}
        <div id="valoraciones" className="space-y-6 mt-12 scroll-mt-8">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <h2 className="text-2xl font-black text-gray-900 dark:text-white">{t('ratings.title')}</h2>
            {canRate && !isOwnProfile && (
              <Button
                onClick={() => setShowRatingModal(true)}
                className="bg-gold text-black hover:bg-yellow-400 font-bold border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] text-xs sm:text-sm"
                size="sm"
              >
                <Star className="w-4 h-4 mr-1.5 fill-black" />
                {existingRating
                  ? t('ratings.updateRating')
                  : t('ratings.rateUser', { nickname: profile?.nickname || 'usuario' })}
              </Button>
            )}
          </div>

          {loadingRatings ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin h-12 w-12 border-4 border-gold border-r-transparent rounded-full" />
            </div>
          ) : ratingSummary && ratingSummary.rating_count > 0 ? (
            <>
              {/* Summary Card */}
              <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-sm p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Overall Rating */}
                  <div className="text-center md:text-left">
                    <div className="flex items-center justify-center md:justify-start gap-3 mb-2">
                      <span className="text-5xl font-black text-gray-900 dark:text-white">
                        {ratingSummary.rating_avg.toFixed(1)}
                      </span>
                      <Star className="h-8 w-8 fill-gold text-gold" />
                    </div>
                    <p className="text-gray-500 dark:text-gray-400">
                      {ratingSummary.rating_count === 1 ? t('ratings.basedOnOne', { count: ratingSummary.rating_count }) : t('ratings.basedOnOther', { count: ratingSummary.rating_count })}
                    </p>
                  </div>

                  {/* Rating Distribution */}
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-gray-700 dark:text-gray-300 min-w-[4rem]">
                        {t('ratings.stars5')}
                      </span>
                      {renderRatingBar(
                        ratingSummary.rating_distribution['5_star'],
                        ratingSummary.rating_count
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-gray-700 dark:text-gray-300 min-w-[4rem]">
                        {t('ratings.stars4')}
                      </span>
                      {renderRatingBar(
                        ratingSummary.rating_distribution['4_star'],
                        ratingSummary.rating_count
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-gray-700 dark:text-gray-300 min-w-[4rem]">
                        {t('ratings.stars3')}
                      </span>
                      {renderRatingBar(
                        ratingSummary.rating_distribution['3_star'],
                        ratingSummary.rating_count
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-gray-700 dark:text-gray-300 min-w-[4rem]">
                        {t('ratings.stars2')}
                      </span>
                      {renderRatingBar(
                        ratingSummary.rating_distribution['2_star'],
                        ratingSummary.rating_count
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-gray-700 dark:text-gray-300 min-w-[4rem]">
                        {t('ratings.stars1')}
                      </span>
                      {renderRatingBar(
                        ratingSummary.rating_distribution['1_star'],
                        ratingSummary.rating_count
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Ratings List */}
              <div className="space-y-4">
                {ratings.map((rating, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-sm p-4 transition-all hover:shadow-md"
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center gap-2">
                        {renderStars(rating.rating)}
                      </div>
                      <span className="text-xs text-gray-400 dark:text-gray-500 font-medium">
                        {new Date(rating.created_at).toLocaleDateString(
                          'es-ES',
                          {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                          }
                        )}
                      </span>
                    </div>

                    {/* Comment */}
                    {rating.comment && (
                      <p className="text-gray-700 dark:text-gray-300 text-sm mt-2 bg-gray-50 dark:bg-gray-900 p-3 rounded-xl border border-gray-100 dark:border-gray-700">
                        {rating.comment}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="text-center py-16 border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-lg bg-white/50 dark:bg-gray-800/50">
              <p className="text-gray-500 dark:text-gray-400 text-lg">
                {t('ratings.empty')}
              </p>
            </div>
          )}
        </div>

        {/* User Rating Dialog */}
        {canRate && !isOwnProfile && profile && (
          <UserRatingDialog
            open={showRatingModal}
            onOpenChange={setShowRatingModal}
            userToRate={{ id: userId, nickname: profile.nickname || 'Usuario' }}
            existingRating={existingRating}
            onSubmit={handleSubmitRating}
          />
        )}
      </div>
    </div>
  );
}
