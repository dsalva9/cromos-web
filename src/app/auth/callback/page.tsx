'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useSupabaseClient } from '@/components/providers/SupabaseProvider';
import { logger } from '@/lib/logger';
import { isProfileComplete } from '@/lib/profile/isProfileComplete';
import { setPasswordRecoveryFlag } from '@/components/auth/PasswordRecoveryGuard';
import { getCallbackMessage, CallbackMessageKey } from '../callback-messages';
import { safeStorage } from '@/lib/safeStorage';
import {
  clearPendingAuthRedirect,
  consumePendingAuthRedirect,
  isPasswordResetPath,
  sanitizeRedirectPath,
  withLocalePrefix,
} from '@/lib/auth/safe-redirect';

const PROFILE_COMPLETION_ROUTE = '/profile/completar';
const DEFAULT_LOCALE = 'es';

/** Read stored locale preference, with fallback to 'es'. */
function getStoredLocale(): string {
  if (typeof window === 'undefined') return DEFAULT_LOCALE;
  return safeStorage.getItem('locale') || DEFAULT_LOCALE;
}

/** Prefix a path with a locale segment. */
function lp(path: string, locale: string): string {
  return withLocalePrefix(path, locale);
}

export default function AuthCallback() {
  const supabase = useSupabaseClient();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const hasRun = useRef(false);
  const mountedRef = useRef(true);

  const locale = getStoredLocale();
  const msg = useCallback(
    (key: CallbackMessageKey) => getCallbackMessage(locale, key),
    [locale]
  );

  useEffect(() => {
    // Always mark as mounted on every effect invocation (including StrictMode remount)
    mountedRef.current = true;

    // Only run the actual callback logic once
    if (!hasRun.current) {
      hasRun.current = true;

      const handleAuthCallback = async () => {
        try {
          // Check for next parameter in URL (search or hash)
          const searchParams = new URLSearchParams(window.location.search);
          const hashParams = new URLSearchParams(
            window.location.hash.substring(1)
          );

          const rawNext =
            (searchParams.get('next') || hashParams.get('next'))?.trim() ||
            null;
          const safeNext = rawNext
            ? sanitizeRedirectPath(rawNext, { allowResetPassword: true })
            : consumePendingAuthRedirect();
          if (rawNext) {
            clearPendingAuthRedirect();
          }
          const isPasswordReset = isPasswordResetPath(safeNext);
          const code = searchParams.get('code') || hashParams.get('code');

          // Fragments often contain the tokens directly on some mobile redirects
          const accessToken =
            hashParams.get('access_token') || searchParams.get('access_token');
          const refreshToken =
            hashParams.get('refresh_token') ||
            searchParams.get('refresh_token');

          logger.info('Auth callback details', {
            url: window.location.href,
            hasCode: !!code,
            hasAccessToken: !!accessToken,
            next: safeNext,
          });

          // 1. Handle explicit code exchange (PKCE)
          let hadPkceError = false;
          if (code) {
            logger.info('Exchanging code for session...');
            const { error: exchangeError } =
              await supabase.auth.exchangeCodeForSession(code);
            if (exchangeError) {
              const isPkceError =
                exchangeError.code === 'pkce_code_verifier_not_found' ||
                exchangeError.code === 'bad_code_verifier' ||
                exchangeError.message
                  ?.toLowerCase()
                  .includes('code verifier') ||
                exchangeError.message?.toLowerCase().includes('code challenge');

              if (isPkceError) {
                // PKCE verifier can be lost on mobile (in-app browser switches context)
                // or when cookies expire — downgrade to info so it doesn't flood Sentry
                logger.info(
                  'PKCE/code verifier error during exchange, will attempt session recovery',
                  {
                    code: exchangeError.code,
                    message: exchangeError.message,
                  }
                );
                hadPkceError = true;
              } else {
                logger.error(
                  'Error exchanging code for session:',
                  exchangeError
                );
              }
            } else {
              logger.info('Code exchanged successfully');
              // Clear the code from URL to prevent re-exchange on refresh
              if (typeof window !== 'undefined') {
                const url = new URL(window.location.href);
                url.searchParams.delete('code');
                window.history.replaceState({}, '', url.toString());
              }
            }
          }

          // 2. Handle implicit tokens if present
          if (accessToken && refreshToken) {
            logger.info('Tokens found in URL, setting session manually...');
            const { data: setData, error: setError } =
              await supabase.auth.setSession({
                access_token: accessToken,
                refresh_token: refreshToken,
              });

            if (setError) {
              logger.error('Error setting session from tokens:', setError);
            } else {
              logger.info('Session set successfully from tokens', {
                user: setData.session?.user?.id,
              });
            }
          }

          // Check if this is a password recovery flow
          if (isPasswordReset) {
            setPasswordRecoveryFlag();
            logger.info('Password recovery flag set');
          }

          // Get the current session to verify we are logged in
          const { data: sessionData, error: sessionError } =
            await supabase.auth.getSession();

          logger.info('Final session check', {
            hasSession: !!sessionData.session,
            userId: sessionData.session?.user?.id,
            error: sessionError?.message,
          });

          if (sessionError) {
            logger.error('Error getting session:', sessionError);
            setError(msg('authError'));
            return;
          }

          const sessionUser = sessionData.session?.user;

          if (!sessionUser) {
            const baseLoginUrl = lp('/login', getStoredLocale());
            const loginFallbackUrl =
              safeNext && !isPasswordReset
                ? `${baseLoginUrl}?redirect=${encodeURIComponent(safeNext)}`
                : baseLoginUrl;

            // If PKCE verifier was lost (common on mobile), show a friendly retry message
            if (hadPkceError) {
              logger.info(
                'Session recovery failed after PKCE error, redirecting to login'
              );
              if (mountedRef.current) {
                setError(msg('sessionFailed'));
                // Auto-redirect to login after a short delay so the user sees the message
                setTimeout(() => {
                  if (mountedRef.current) router.push(loginFallbackUrl);
                }, 3000);
              }
            } else {
              logger.warn(
                'No authenticated user found after processing callback'
              );
              if (mountedRef.current) {
                setError(msg('linkExpired'));
                setTimeout(() => {
                  if (mountedRef.current) router.push(loginFallbackUrl);
                }, 3000);
              }
            }
            return;
          }

          // Get user profile (with retry for transient failures)
          let profile = null;
          let profileError = null;
          for (let attempt = 0; attempt < 3; attempt++) {
            const result = await supabase
              .from('profiles')
              .select(
                'suspended_at, deleted_at, nickname, postcode, avatar_url, locale'
              )
              .eq('id', sessionUser.id)
              .single();

            profileError = result.error;
            profile = result.data;

            if (!profileError) break;

            logger.warn(
              `Profile query attempt ${attempt + 1} failed:`,
              profileError
            );
            // Wait 500ms before retrying (skip wait on last attempt)
            if (attempt < 2) {
              await new Promise(resolve => setTimeout(resolve, 500));
            }
          }

          if (profileError) {
            logger.error('All profile query attempts failed:', profileError);
            // Redirect to target (or home) — let ProfileCompletionGuard handle it
            // instead of blindly redirecting to profile completion
            const fallbackLocale = profile?.locale || getStoredLocale();
            const fallbackTarget = isPasswordReset
              ? '/profile/reset-password'
              : safeNext || '/marketplace';
            if (mountedRef.current) {
              router.push(lp(fallbackTarget, fallbackLocale));
            }
            return;
          }

          if (profile?.suspended_at || profile?.deleted_at) {
            await supabase.auth.signOut();
            if (mountedRef.current) {
              setError(msg('accountSuspended'));
            }
            return;
          }

          const userLocale = profile?.locale || getStoredLocale();

          // Preserve password-recovery fast path regardless of profile completion
          if (isPasswordReset) {
            logger.info('Redirecting to password reset');
            if (mountedRef.current) {
              router.push(lp('/profile/reset-password', userLocale));
            }
            return;
          }

          const complete = isProfileComplete(
            profile?.nickname ?? null,
            profile?.postcode ?? null,
            profile?.avatar_url ?? null
          );

          if (complete) {
            safeStorage.setItem('custom_interstitial_pending', 'true');
            safeStorage.setItem('interstitial_session_count', '0');
            const destination = lp(safeNext || '/marketplace', userLocale);
            logger.info('Redirecting completed profile to:', destination);
            if (mountedRef.current) router.push(destination);
            return;
          }

          const completionBase = lp(PROFILE_COMPLETION_ROUTE, userLocale);
          const completionDestination = safeNext
            ? `${completionBase}?next=${encodeURIComponent(
                lp(safeNext, userLocale)
              )}`
            : completionBase;

          logger.info('Redirecting incomplete profile to completion:', {
            hasNext: !!safeNext,
          });
          if (mountedRef.current) router.push(completionDestination);
        } catch (err) {
          logger.error('Unexpected error in auth callback:', err);
          if (mountedRef.current) setError(msg('unexpectedError'));
        }
      };

      handleAuthCallback();
    }

    return () => {
      mountedRef.current = false;
    };
  }, [supabase, router, msg]);

  if (error) {
    return (
      <div className="container mx-auto px-4 py-8 text-center">
        <div className="bg-red-600 text-white px-6 py-4 rounded-md border-4 border-black max-w-md mx-auto">
          <h2 className="text-xl font-black mb-2">{msg('accessDenied')}</h2>
          <p>{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 text-center">
      <p className="text-white">{msg('processing')}</p>
    </div>
  );
}
