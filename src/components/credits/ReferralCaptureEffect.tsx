'use client';

import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSupabaseClient, useUser } from '@/components/providers/SupabaseProvider';
import { useDeviceId } from '@/hooks/useDeviceId';
import { safeStorage } from '@/lib/safeStorage';
import { toast } from '@/lib/toast';
import { CREDIT_WALLET_QUERY_KEY } from '@/hooks/marketplace/useHighlightCredits';
import { PENDING_WELCOME_TOAST_KEY } from '@/hooks/templates/useCopyTemplate';
import { useTranslations } from 'next-intl';

export const PENDING_REFERRAL_STORAGE_KEY = 'cc_pending_referral_code';

const TERMINAL_REASONS = new Set([
  'invalid_code',
  'already_referred',
  'already_onboarded',
  'code_not_found',
  'self_referral',
  'shared_device',
]);

/**
 * Captures `?ref=CODE` from any landing URL into localStorage (`safeStorage`)
 * and calls `register_referral(p_referral_code, p_device_id)` once the user is authenticated.
 *
 * Mounted cleanly inside the locale layout without touching ProfileCompletionProvider.
 */
export function ReferralCaptureEffect() {
  const supabase = useSupabaseClient();
  const { user, loading } = useUser();
  const { deviceId } = useDeviceId();
  const queryClient = useQueryClient();
  const t = useTranslations('creditsWallet');
  const attemptedForUserRef = useRef<string | null>(null);

  // 1. Capture `?ref=` query parameter immediately on mount / URL landing
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const params = new URLSearchParams(window.location.search);
      const rawRef = params.get('ref');
      if (rawRef) {
        const cleaned = rawRef.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (cleaned.length >= 4 && cleaned.length <= 16) {
          safeStorage.setItem(PENDING_REFERRAL_STORAGE_KEY, cleaned);
        }
      }
    } catch {
      // Non-fatal
    }
  }, []);

  // 1b. Surface deferred +25 cr welcome bonus toast after hard redirect to /mis-plantillas/[copyId]
  useEffect(() => {
    if (typeof window === 'undefined' || loading || !user?.id) return;
    try {
      const raw = sessionStorage.getItem(PENDING_WELCOME_TOAST_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        delta?: number;
        ts?: number;
        originPath?: string;
      };
      const isFresh = typeof parsed.ts === 'number' && Date.now() - parsed.ts < 60_000;
      const navigatedAway = parsed.originPath !== window.location.pathname;
      if (!isFresh) {
        sessionStorage.removeItem(PENDING_WELCOME_TOAST_KEY);
        return;
      }
      if (navigatedAway && parsed.delta && parsed.delta > 0) {
        sessionStorage.removeItem(PENDING_WELCOME_TOAST_KEY);
        queryClient.invalidateQueries({ queryKey: CREDIT_WALLET_QUERY_KEY });
        const fn = t as unknown as {
          has?: (k: string) => boolean;
          (k: string, v?: Record<string, string | number>): string;
        };
        const msg =
          typeof fn.has === 'function' && fn.has('welcomeUnlockedToast')
            ? fn('welcomeUnlockedToast', { amount: parsed.delta })
            : `🎉 ¡+${parsed.delta} créditos de bienvenida desbloqueados! Ya están en tu saldo.`;
        toast.success(msg, { duration: 5500 });
      }
    } catch {
      // Ignore storage errors
    }
  }, [loading, user?.id, queryClient, t]);

  // 2. Register stored referral code once user is authenticated
  useEffect(() => {
    if (loading || !user?.id) return;
    if (attemptedForUserRef.current === user.id) return;

    const storedCode = safeStorage.getItem(PENDING_REFERRAL_STORAGE_KEY);
    if (!storedCode) return;

    attemptedForUserRef.current = user.id;

    let cancelled = false;

    const submitReferral = async () => {
      try {
        const resolvedDeviceId =
          deviceId || safeStorage.getItem('cc_device_id') || null;

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data, error } = await (supabase.rpc as any)('register_referral', {
          p_referral_code: storedCode,
          p_device_id: resolvedDeviceId,
        });

        if (cancelled) return;

        if (error) {
          // Transient error — allow retry on next page load
          return;
        }

        const result = (data ?? {}) as {
          ok?: boolean;
          status?: string;
          reason?: string;
        };

        if (result.ok) {
          safeStorage.removeItem(PENDING_REFERRAL_STORAGE_KEY);
          queryClient.invalidateQueries({ queryKey: CREDIT_WALLET_QUERY_KEY });

          const tr = (key: string, fallback: string) => {
            try {
              const fn = t as unknown as { has?: (k: string) => boolean; (k: string): string };
              if (typeof fn.has === 'function' && fn.has(key)) return fn(key);
            } catch {}
            return fallback;
          };

          if (result.status === 'rewarded') {
            toast.success(
              tr(
                'referralRewardedToast',
                '🎉 ¡Invitación completada! Has recibido +50 créditos.'
              )
            );
          } else {
            toast.info(
              tr(
                'referralPendingToast',
                '🎁 ¡Código de invitación aplicado! Completa tu código postal y añade tu 1ª colección para ganar +25 y +50 créditos.'
              )
            );
          }
          return;
        }

        if (result.reason && TERMINAL_REASONS.has(result.reason)) {
          safeStorage.removeItem(PENDING_REFERRAL_STORAGE_KEY);
        }
      } catch {
        // Non-fatal — retry next session if needed
      }
    };

    void submitReferral();

    return () => {
      cancelled = true;
    };
  }, [loading, user?.id, deviceId, supabase, queryClient, t]);

  return null;
}
