'use client';

import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSupabaseClient } from '@/components/providers/SupabaseProvider';
import { QUERY_KEYS } from '@/lib/queryKeys';

export const LISTING_LIMIT_ERROR_CODES = [
  'ERR_LONE_FOOTBALL_DAILY_LIMIT',
  'ERR_LONE_FOOTBALL_ACTIVE_LIMIT',
  'ERR_PACK_DAILY_LIMIT',
  'ERR_PACK_PER_TEMPLATE_LIMIT',
  'ERR_CARD_WORLD_DAILY_LIMIT',
  'ERR_CARD_WORLD_ACTIVE_LIMIT',
  'ERR_LISTING_BURST_LIMIT',
  'ERR_DUPLICATE_ACTIVE_SLOT',
  'daily_listing_limit_reached',
] as const;

export type ListingLimitErrorCode = (typeof LISTING_LIMIT_ERROR_CODES)[number];

/**
 * Extracts a known anti-spam / listing-limit error code from a Postgres RPC error message.
 */
export function extractListingLimitErrorCode(
  message?: string | null
): ListingLimitErrorCode | null {
  if (!message) return null;
  for (const code of LISTING_LIMIT_ERROR_CODES) {
    if (message.includes(code)) {
      return code;
    }
  }
  return null;
}

export interface ListingLimitsBucket {
  daily_used: number;
  daily_base_limit: number;
  daily_limit: number;
  active_used: number;
  active_limit: number; // -1 = unlimited (PRO)
  can_create: boolean;
}

export interface ListingLimits {
  is_pro: boolean;
  credit_balance: number;
  extra_listing_credits: number;
  extra_unlocks_today: number;
  burst: {
    used_10m: number;
    limit_10m: number;
    can_create: boolean;
  };
  lone_football: ListingLimitsBucket;
  group_pack: {
    daily_used: number;
    daily_limit: number;
    per_template_limit: number;
    can_create: boolean;
  };
  card_world: ListingLimitsBucket;
  limits_config: Record<string, number>;
}

/** Backward-compatible summary shape alongside full world-aware limits */
export interface ListingQuota {
  used: number;
  limit: number;
  extraUnlocks: number;
  canCreate: boolean;
  isPro: boolean;
  creditBalance: number;
  extraListingCredits: number;
  limits: ListingLimits;
}

export interface SpendExtraListingResult {
  ok: boolean;
  creditsSpent: number;
  newBalance: number;
  extraUnlocksToday: number;
  remainingToday: number;
  limits?: ListingLimits;
}

const DEFAULT_LIMITS: ListingLimits = {
  is_pro: false,
  credit_balance: 0,
  extra_listing_credits: 10,
  extra_unlocks_today: 0,
  burst: { used_10m: 0, limit_10m: 5, can_create: true },
  lone_football: {
    daily_used: 0,
    daily_base_limit: 5,
    daily_limit: 5,
    active_used: 0,
    active_limit: 25,
    can_create: true,
  },
  group_pack: {
    daily_used: 0,
    daily_limit: 4,
    per_template_limit: 2,
    can_create: true,
  },
  card_world: {
    daily_used: 0,
    daily_base_limit: 20,
    daily_limit: 20,
    active_used: 0,
    active_limit: 60,
    can_create: true,
  },
  limits_config: {},
};

function normalizeLimits(raw: Record<string, unknown> | null | undefined): ListingLimits {
  if (!raw || typeof raw !== 'object') return DEFAULT_LIMITS;
  const burst = (raw.burst as Record<string, unknown> | undefined) ?? {};
  const lf = (raw.lone_football as Record<string, unknown> | undefined) ?? {};
  const gp = (raw.group_pack as Record<string, unknown> | undefined) ?? {};
  const cw = (raw.card_world as Record<string, unknown> | undefined) ?? {};

  return {
    is_pro: Boolean(raw.is_pro),
    credit_balance: Number(raw.credit_balance ?? 0),
    extra_listing_credits: Number(raw.extra_listing_credits ?? 10),
    extra_unlocks_today: Number(raw.extra_unlocks_today ?? 0),
    burst: {
      used_10m: Number(burst.used_10m ?? 0),
      limit_10m: Number(burst.limit_10m ?? 5),
      can_create: burst.can_create !== false,
    },
    lone_football: {
      daily_used: Number(lf.daily_used ?? 0),
      daily_base_limit: Number(lf.daily_base_limit ?? 5),
      daily_limit: Number(lf.daily_limit ?? 5),
      active_used: Number(lf.active_used ?? 0),
      active_limit: Number(lf.active_limit ?? 25),
      can_create: lf.can_create !== false,
    },
    group_pack: {
      daily_used: Number(gp.daily_used ?? 0),
      daily_limit: Number(gp.daily_limit ?? 4),
      per_template_limit: Number(gp.per_template_limit ?? 2),
      can_create: gp.can_create !== false,
    },
    card_world: {
      daily_used: Number(cw.daily_used ?? 0),
      daily_base_limit: Number(cw.daily_base_limit ?? 20),
      daily_limit: Number(cw.daily_limit ?? 20),
      active_used: Number(cw.active_used ?? 0),
      active_limit: Number(cw.active_limit ?? 60),
      can_create: cw.can_create !== false,
    },
    limits_config: (raw.limits_config as Record<string, number> | undefined) ?? {},
  };
}

/**
 * Manages world-aware anti-spam listing limits via `get_my_listing_limits()`
 * and credit-backed extra slot unlocking via `spend_credits_for_extra_listing()`.
 */
export function useListingQuota() {
  const supabase = useSupabaseClient();
  const queryClient = useQueryClient();

  const { data: limits, isLoading } = useQuery({
    queryKey: QUERY_KEYS.listingQuota(),
    queryFn: async (): Promise<ListingLimits> => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data, error } = await (supabase as any).rpc('get_my_listing_limits');
      if (error) throw error;
      return normalizeLimits(data as Record<string, unknown>);
    },
    staleTime: 30_000,
  });

  const resolvedLimits = limits ?? DEFAULT_LIMITS;

  const refresh = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.listingQuota() });
    queryClient.invalidateQueries({ queryKey: ['creditWallet'] });
  }, [queryClient]);

  /**
   * Debits configured `extra_listing_credits` (default 10) from the user's
   * unified Créditos wallet and unlocks +1 daily single listing slot.
   */
  const spendCreditsForExtraListing = useCallback(async (): Promise<SpendExtraListingResult> => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (supabase as any).rpc('spend_credits_for_extra_listing');
    if (error) throw error;

    refresh();

    const raw = (data ?? {}) as Record<string, unknown>;
    return {
      ok: Boolean(raw.ok ?? true),
      creditsSpent: Number(raw.credits_spent ?? resolvedLimits.extra_listing_credits),
      newBalance: Number(raw.new_balance ?? 0),
      extraUnlocksToday: Number(raw.extra_unlocks_today ?? 1),
      remainingToday: Number(raw.remaining_today ?? 1),
      limits: raw.limits ? normalizeLimits(raw.limits as Record<string, unknown>) : undefined,
    };
  }, [supabase, refresh, resolvedLimits.extra_listing_credits]);

  const quota: ListingQuota = {
    used: resolvedLimits.lone_football.daily_used,
    limit: resolvedLimits.is_pro ? -1 : resolvedLimits.lone_football.daily_limit,
    extraUnlocks: resolvedLimits.extra_unlocks_today,
    canCreate: resolvedLimits.lone_football.can_create,
    isPro: resolvedLimits.is_pro,
    creditBalance: resolvedLimits.credit_balance,
    extraListingCredits: resolvedLimits.extra_listing_credits,
    limits: resolvedLimits,
  };

  return {
    quota,
    limits: resolvedLimits,
    loading: isLoading,
    refresh,
    spendCreditsForExtraListing,
  };
}
