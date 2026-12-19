'use client';

import { useCallback, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSupabaseClient, useUser } from '@/components/providers/SupabaseProvider';
import { QUERY_KEYS } from '@/lib/queryKeys';

/** Default credits awarded per completed rewarded ad (overridden live by pro_config.credit_economy). */
export const CREDITS_PER_AD = 15;

/** Default credit costs per highlight duration (overridden live by pro_config.credit_economy). */
export const HIGHLIGHT_COSTS: Record<'48_hours' | '7_days', number> = {
  '48_hours': 75,
  '7_days': 200,
};

/** Default max credits earnable per day from rewarded ads. */
export const DAILY_AD_CREDIT_CAP = 90;

/** Default credit cost for 24h Match Boost. */
export const MATCH_BOOST_COST = 30;

/** Default credit cost for 1 extra daily single listing. */
export const EXTRA_LISTING_COST = 10;

export const CREDIT_WALLET_QUERY_KEY = ['creditWallet'] as const;

export interface CreditEconomyConfig {
  ad_reward_credits: number;
  ad_daily_cap_credits: number;
  ad_cooldown_seconds: number;
  highlight_48h_credits: number;
  highlight_7d_credits: number;
  match_boost_24h_credits: number;
  extra_listing_credits: number;
  welcome_bonus_credits: number;
  trade_reward_credits: number;
  trade_reward_weekly_max: number;
  referral_bonus_credits: number;
  max_free_ad_balance: number;
}

export interface CreditPackItem {
  id: string;
  credits: number;
  price_eur: number;
}

export interface CreditPacksConfig {
  play_packs_enabled: boolean;
  packs: CreditPackItem[];
}

export interface CreditWalletTransaction {
  id: number;
  amount: number;
  balance_after: number;
  credit_source: string;
  listing_id: number | null;
  description: string | null;
  created_at: string;
}

export interface CreditWalletData {
  balance: number;
  isPro: boolean;
  proExpiresAt: string | null;
  matchBoostExpiresAt: string | null;
  isMatchBoosted: boolean;
  welcomeBonusClaimed: boolean;
  referralCode: string;
  referralCount: number;
  referralPendingCount: number;
  referralCreditsEarned: number;
  adCreditsToday: number;
  adDailyCap: number;
  config: CreditEconomyConfig;
  packsConfig: CreditPacksConfig;
  recentTransactions: CreditWalletTransaction[];
}

const DEFAULT_ECONOMY_CONFIG: CreditEconomyConfig = {
  ad_reward_credits: CREDITS_PER_AD,
  ad_daily_cap_credits: DAILY_AD_CREDIT_CAP,
  ad_cooldown_seconds: 30,
  highlight_48h_credits: HIGHLIGHT_COSTS['48_hours'],
  highlight_7d_credits: HIGHLIGHT_COSTS['7_days'],
  match_boost_24h_credits: MATCH_BOOST_COST,
  extra_listing_credits: EXTRA_LISTING_COST,
  welcome_bonus_credits: 25,
  trade_reward_credits: 10,
  trade_reward_weekly_max: 3,
  referral_bonus_credits: 50,
  max_free_ad_balance: 1000,
};

const DEFAULT_PACKS_CONFIG: CreditPacksConfig = {
  play_packs_enabled: false,
  packs: [
    { id: 'credits_350', credits: 350, price_eur: 2.99 },
    { id: 'credits_900', credits: 900, price_eur: 5.99 },
  ],
};

const EMPTY_WALLET: CreditWalletData = {
  balance: 0,
  isPro: false,
  proExpiresAt: null,
  matchBoostExpiresAt: null,
  isMatchBoosted: false,
  welcomeBonusClaimed: false,
  referralCode: '',
  referralCount: 0,
  referralPendingCount: 0,
  referralCreditsEarned: 0,
  adCreditsToday: 0,
  adDailyCap: DAILY_AD_CREDIT_CAP,
  config: DEFAULT_ECONOMY_CONFIG,
  packsConfig: DEFAULT_PACKS_CONFIG,
  recentTransactions: [],
};

function normalizeWallet(raw: Record<string, unknown> | null | undefined): CreditWalletData {
  if (!raw || typeof raw !== 'object') return EMPTY_WALLET;

  const rawCfg = (raw.config as Record<string, unknown> | undefined) ?? {};
  const config: CreditEconomyConfig = {
    ad_reward_credits: Number(rawCfg.ad_reward_credits ?? DEFAULT_ECONOMY_CONFIG.ad_reward_credits),
    ad_daily_cap_credits: Number(rawCfg.ad_daily_cap_credits ?? DEFAULT_ECONOMY_CONFIG.ad_daily_cap_credits),
    ad_cooldown_seconds: Number(rawCfg.ad_cooldown_seconds ?? DEFAULT_ECONOMY_CONFIG.ad_cooldown_seconds),
    highlight_48h_credits: Number(rawCfg.highlight_48h_credits ?? DEFAULT_ECONOMY_CONFIG.highlight_48h_credits),
    highlight_7d_credits: Number(rawCfg.highlight_7d_credits ?? DEFAULT_ECONOMY_CONFIG.highlight_7d_credits),
    match_boost_24h_credits: Number(rawCfg.match_boost_24h_credits ?? DEFAULT_ECONOMY_CONFIG.match_boost_24h_credits),
    extra_listing_credits: Number(rawCfg.extra_listing_credits ?? DEFAULT_ECONOMY_CONFIG.extra_listing_credits),
    welcome_bonus_credits: Number(rawCfg.welcome_bonus_credits ?? DEFAULT_ECONOMY_CONFIG.welcome_bonus_credits),
    trade_reward_credits: Number(rawCfg.trade_reward_credits ?? DEFAULT_ECONOMY_CONFIG.trade_reward_credits),
    trade_reward_weekly_max: Number(rawCfg.trade_reward_weekly_max ?? DEFAULT_ECONOMY_CONFIG.trade_reward_weekly_max),
    referral_bonus_credits: Number(rawCfg.referral_bonus_credits ?? DEFAULT_ECONOMY_CONFIG.referral_bonus_credits),
    max_free_ad_balance: Number(rawCfg.max_free_ad_balance ?? DEFAULT_ECONOMY_CONFIG.max_free_ad_balance),
  };

  const rawPacks = (raw.packs_config as Record<string, unknown> | undefined) ?? {};
  const packsList = Array.isArray(rawPacks.packs)
    ? (rawPacks.packs as Array<Record<string, unknown>>)
        .filter((p) => typeof p?.id === 'string')
        .map((p) => ({
          id: String(p.id),
          credits: Number(p.credits ?? 0),
          price_eur: Number(p.price_eur ?? 0),
        }))
    : DEFAULT_PACKS_CONFIG.packs;

  const packsConfig: CreditPacksConfig = {
    play_packs_enabled: Boolean(rawPacks.play_packs_enabled),
    packs: packsList.length > 0 ? packsList : DEFAULT_PACKS_CONFIG.packs,
  };

  const recentTransactions: CreditWalletTransaction[] = Array.isArray(raw.recent_transactions)
    ? (raw.recent_transactions as Array<Record<string, unknown>>).map((tx) => ({
        id: Number(tx.id ?? 0),
        amount: Number(tx.amount ?? 0),
        balance_after: Number(tx.balance_after ?? 0),
        credit_source: String(tx.credit_source ?? ''),
        listing_id: tx.listing_id != null ? Number(tx.listing_id) : null,
        description: tx.description != null ? String(tx.description) : null,
        created_at: String(tx.created_at ?? ''),
      }))
    : [];

  const matchBoostExpiresAt =
    typeof raw.match_boost_expires_at === 'string' ? raw.match_boost_expires_at : null;
  const isMatchBoosted =
    typeof raw.is_match_boosted === 'boolean'
      ? raw.is_match_boosted
      : Boolean(matchBoostExpiresAt && new Date(matchBoostExpiresAt).getTime() > Date.now());

  return {
    balance: Number(raw.balance ?? 0),
    isPro: Boolean(raw.is_pro),
    proExpiresAt: typeof raw.pro_expires_at === 'string' ? raw.pro_expires_at : null,
    matchBoostExpiresAt,
    isMatchBoosted,
    welcomeBonusClaimed: Boolean(raw.welcome_bonus_claimed),
    referralCode: typeof raw.referral_code === 'string' ? raw.referral_code : '',
    referralCount: Number(raw.referral_count ?? 0),
    referralPendingCount: Number(raw.referral_pending_count ?? 0),
    referralCreditsEarned: Number(raw.referral_credits_earned ?? 0),
    adCreditsToday: Number(raw.ad_credits_today ?? 0),
    adDailyCap: Number(raw.ad_daily_cap ?? config.ad_daily_cap_credits),
    config,
    packsConfig,
    recentTransactions,
  };
}

/**
 * Unified Créditos wallet hook powered by React Query + `get_my_credit_wallet()`.
 *
 * - Keeps balance, Match Boost status, referral stats, and recent transactions synced across
 *   SiteHeader, CreditsWalletModal, DestacaAnuncioModal, ListingLimitModal, Match & Profile.
 * - SSV-ONLY rewarded ad flow: NEVER calls `earn_rewarded_ad_credits` directly from client.
 */
export function useHighlightCredits() {
  const supabase = useSupabaseClient();
  const { user } = useUser();
  const queryClient = useQueryClient();

  const queryKey = useMemo(
    () => [...CREDIT_WALLET_QUERY_KEY, user?.id ?? 'anon'] as const,
    [user?.id]
  );

  const { data, isLoading, refetch } = useQuery({
    queryKey,
    queryFn: async (): Promise<CreditWalletData> => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: rpcData, error } = await (supabase as any).rpc('get_my_credit_wallet');
      if (error) throw error;
      return normalizeWallet(rpcData as Record<string, unknown>);
    },
    enabled: !!user,
    staleTime: 20_000,
  });

  const wallet = data ?? EMPTY_WALLET;

  const refresh = useCallback(async (): Promise<number> => {
    if (!user) return 0;
    const res = await refetch();
    return res.data?.balance ?? wallet.balance;
  }, [user, refetch, wallet.balance]);

  const invalidateWallet = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: CREDIT_WALLET_QUERY_KEY });
  }, [queryClient]);

  /**
   * Called after the user finishes watching a rewarded ad on native Android.
   *
   * SECURITY: Credits are granted strictly server-side by Google AdMob SSV
   * (`admob-ssv-callback` Edge Function). This method ONLY polls `get_my_credit_wallet()`
   * until the balance increases or times out — there is NO client-side fallback RPC.
   */
  const earnCredits = useCallback(async (): Promise<number> => {
    // Capture fresh baseline before polling SSV
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: initialData } = await (supabase as any).rpc('get_my_credit_wallet');
    const initialWallet = normalizeWallet(initialData as Record<string, unknown>);
    const startBalance = initialWallet.balance;

    // Pre-check daily ad cap & max ad wallet balance to surface clear errors
    if (initialWallet.adCreditsToday >= initialWallet.adDailyCap) {
      throw new Error('daily_limit_reached');
    }
    if (startBalance >= initialWallet.config.max_free_ad_balance) {
      throw new Error('max_ad_balance_reached');
    }

    // Poll up to ~10.5 seconds for Google's SSV callback to settle
    const maxAttempts = 7;
    const delayMs = 1500;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: polledData } = await (supabase as any).rpc('get_my_credit_wallet');
      if (polledData) {
        const polledWallet = normalizeWallet(polledData as Record<string, unknown>);
        if (polledWallet.balance > startBalance) {
          queryClient.setQueryData(queryKey, polledWallet);
          queryClient.invalidateQueries({ queryKey: QUERY_KEYS.listingQuota() });
          return polledWallet.balance;
        }
      }
    }

    // SSV hasn't landed yet — invalidate and inform caller gracefully
    invalidateWallet();
    throw new Error('credit_grant_timeout');
  }, [supabase, queryClient, queryKey, invalidateWallet]);

  /**
   * Activates a highlight for the given listing by spending credits (`activate_highlight`).
   */
  const activateHighlight = useCallback(
    async (listingId: number, duration: '48_hours' | '7_days') => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: res, error } = await (supabase as any).rpc('activate_highlight', {
        p_listing_id: listingId,
        p_duration: duration,
      });
      if (error) throw error;
      invalidateWallet();
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.listingsAll() });
      return res;
    },
    [supabase, invalidateWallet, queryClient]
  );

  /**
   * Activates (or extends) a 24h Match Boost for 30 credits (`activate_match_boost`).
   * Available to both Free and PRO users.
   */
  const activateMatchBoost = useCallback(async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: res, error } = await (supabase as any).rpc('activate_match_boost');
    if (error) throw error;
    invalidateWallet();
    return res as {
      boost_id: number;
      expires_at: string;
      credits_spent: number;
      credits_remaining: number;
    };
  }, [supabase, invalidateWallet]);

  const highlightCosts = useMemo(
    () => ({
      '48_hours': wallet.config.highlight_48h_credits,
      '7_days': wallet.config.highlight_7d_credits,
    }),
    [wallet.config.highlight_48h_credits, wallet.config.highlight_7d_credits]
  );

  return {
    balance: wallet.balance,
    loading: !!user && isLoading,
    wallet,
    config: wallet.config,
    packsConfig: wallet.packsConfig,
    highlightCosts,
    adRewardCredits: wallet.config.ad_reward_credits,
    adDailyCap: wallet.adDailyCap,
    adCreditsToday: wallet.adCreditsToday,
    matchBoostCost: wallet.config.match_boost_24h_credits,
    extraListingCost: wallet.config.extra_listing_credits,
    isMatchBoosted: wallet.isMatchBoosted,
    matchBoostExpiresAt: wallet.matchBoostExpiresAt,
    refresh,
    earnCredits,
    activateHighlight,
    activateMatchBoost,
  };
}
