'use client';

import { siteConfig } from '@/config/site';

import { Suspense, useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSupabaseClient } from '@/components/providers/SupabaseProvider';
import Link from '@/components/ui/link';
import Image from 'next/image';
import { GoogleIcon } from '@/components/ui/google-icon';
import { Capacitor } from '@capacitor/core';
import { logger } from '@/lib/logger';
import { isProfileComplete } from '@/lib/profile/isProfileComplete';
import { safeStorage } from '@/lib/safeStorage';
import { getSupportMailtoUrl } from '@/lib/utils';
import { useLocale, useTranslations } from 'next-intl';
import {
  mapSupabaseError,
  getTranslatedAuthError,
} from '@/lib/auth/auth-errors';
import {
  buildAuthCallbackUrl,
  clearPendingAuthRedirect,
  readSafeRedirectParam,
  savePendingAuthRedirect,
  withLocalePrefix,
} from '@/lib/auth/safe-redirect';

function LoginPageContent() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const supabase = useSupabaseClient();
  const searchParams = useSearchParams();
  const locale = useLocale();
  const t = useTranslations('auth.login');
  const tErrors = useTranslations('auth.errors');

  const safeRedirect = useMemo(
    () => readSafeRedirectParam(searchParams),
    [searchParams]
  );
  const localizedNext = useMemo(
    () => (safeRedirect ? withLocalePrefix(safeRedirect, locale) : null),
    [safeRedirect, locale]
  );
  const targetUrl = localizedNext ?? `/${locale}/marketplace`;
  const completionUrl = localizedNext
    ? `/${locale}/profile/completar?next=${encodeURIComponent(localizedNext)}`
    : `/${locale}/profile/completar`;
  const signupHref = safeRedirect
    ? `/signup?redirect=${encodeURIComponent(safeRedirect)}`
    : '/signup';

  // Redirect if already logged in
  useEffect(() => {
    let active = true;
    const checkAuth = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!active || !session) return;

      const userId = session.user?.id;
      if (!userId) {
        clearPendingAuthRedirect();
        window.location.href = targetUrl;
        return;
      }

      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('nickname, postcode, avatar_url, is_suspended')
        .eq('id', userId)
        .maybeSingle();

      if (!active) return;

      if (profileData?.is_suspended) {
        clearPendingAuthRedirect();
        await supabase.auth.signOut();
        return;
      }

      clearPendingAuthRedirect();

      if (profileError) {
        window.location.href = targetUrl;
        return;
      }

      const profileIsComplete =
        !!profileData &&
        isProfileComplete(
          profileData.nickname,
          profileData.postcode,
          profileData.avatar_url
        );

      window.location.href = profileIsComplete ? targetUrl : completionUrl;
    };
    checkAuth();
    return () => {
      active = false;
    };
  }, [supabase, targetUrl, completionUrl]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();

    setLoading(true);
    setError('');

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        const mappedKey = mapSupabaseError(error.message);
        setError(mappedKey || error.message);
      } else {
        const userId = data?.user?.id;

        if (!userId) {
          clearPendingAuthRedirect();
          window.location.href = targetUrl;
          return;
        }

        // Check if user is suspended
        // Note: We need to check immediately before SupabaseProvider signs them out
        const { data: profileData, error: profileError } = await supabase
          .from('profiles')
          .select('nickname, postcode, avatar_url, is_suspended')
          .eq('id', userId)
          .maybeSingle();

        logger.debug('Profile data:', profileData, 'Error:', profileError);

        // If no profile data returned (null), redirect to profile completion
        if (!profileData && !profileError) {
          logger.debug(
            'No profile data found, redirecting to profile completion'
          );
          clearPendingAuthRedirect();
          window.location.href = completionUrl;
          return;
        }

        // If profile query failed, redirect to target and let guards handle it
        if (profileError) {
          logger.warn(
            'Profile query error during login, redirecting to target',
            profileError
          );
          clearPendingAuthRedirect();
          window.location.href = targetUrl;
          return;
        }

        // If user is suspended, sign them out and show error
        if (profileData?.is_suspended) {
          logger.debug('User is suspended, signing out');
          clearPendingAuthRedirect();
          await supabase.auth.signOut();
          setLoading(false);
          setError('suspended');
          return;
        }

        const profileIsComplete = isProfileComplete(
          profileData?.nickname,
          profileData?.postcode,
          profileData?.avatar_url
        );

        if (profileIsComplete) {
          safeStorage.setItem('custom_interstitial_pending', 'true');
          safeStorage.setItem('interstitial_session_count', '0');
        }
        clearPendingAuthRedirect();
        // Hard redirect — avoids App Router startTransition that gets stuck
        window.location.href = profileIsComplete ? targetUrl : completionUrl;
      }
    } catch (err) {
      logger.error('Unexpected login error:', err);
      setError('unexpected');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError('');

    try {
      // Determine redirect URL based on platform
      const isNative = Capacitor.isNativePlatform();
      const callbackBase = isNative
        ? 'com.cambiocromos.app://auth/callback'
        : window.location.origin;
      const redirectTo = buildAuthCallbackUrl(callbackBase, localizedNext);

      savePendingAuthRedirect(localizedNext);
      logger.debug('Google login redirect TO:', redirectTo);

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          queryParams: {
            access_type: 'offline',
            prompt: 'consent',
          },
        },
      });

      if (error) {
        setError(error.message);
        setLoading(false);
      }
      // On success: don't reset loading — browser will redirect away
    } catch {
      setError('googleUnexpected');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-gray-50 dark:bg-gray-900 flex flex-col items-center justify-start sm:justify-center px-4 pt-2 sm:pt-0 pb-8 sm:py-0">
      {/* Logo/Header */}
      <div className="mb-0 sm:mb-2 text-center">
        <div className="relative w-24 h-24 sm:w-48 sm:h-48 mx-auto">
          <Image
            src="/assets/LogoBlanco.png"
            alt="Logo"
            fill
            className="object-contain drop-shadow-xl"
            priority
          />
        </div>
      </div>
      <h1 className="text-xl sm:text-3xl font-black uppercase text-gray-900 dark:text-white mb-2 sm:mb-2">
        {siteConfig.name}
      </h1>

      {/* Login Card */}
      <div className="w-full max-w-md bg-white dark:bg-gray-800 border-2 border-black rounded-md shadow-xl overflow-hidden">
        <div className="p-4 sm:p-8">
          <div className="text-center mb-4 sm:mb-8">
            <h2 className="text-xl sm:text-2xl font-black uppercase text-gray-900 dark:text-white mb-1 sm:mb-2">
              {t('title')}
            </h2>
            <p className="text-sm sm:text-base text-gray-600 dark:text-gray-400 font-medium whitespace-nowrap">
              {t('subtitle')}
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-3 sm:space-y-6">
            <div className="space-y-1 sm:space-y-2">
              <label
                htmlFor="email"
                className="text-xs sm:text-sm font-bold uppercase text-gray-900 dark:text-white"
              >
                {t('emailLabel')}
              </label>

              <Input
                id="email"
                type="email"
                placeholder={t('emailPlaceholder')}
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                className="h-10 sm:h-12 rounded-md bg-gray-50 dark:bg-gray-900 border-2 border-black text-gray-900 dark:text-white placeholder-gray-400 focus:border-gold focus:ring-gold"
              />
            </div>

            <div className="space-y-1 sm:space-y-2">
              <label
                htmlFor="password"
                className="text-xs sm:text-sm font-bold uppercase text-gray-900 dark:text-white"
              >
                {t('passwordLabel')}
              </label>

              <Input
                id="password"
                type="password"
                placeholder={t('passwordPlaceholder')}
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                className="h-10 sm:h-12 rounded-md bg-gray-50 dark:bg-gray-900 border-2 border-black text-gray-900 dark:text-white placeholder-gray-400 focus:border-gold focus:ring-gold"
              />
            </div>

            {error && (
              <div className="bg-[#E84D4D] border-2 border-black rounded-md p-4">
                <p className="text-sm text-white font-bold">
                  {error === 'suspended' ? (
                    <>
                      {tErrors('suspended')}{' '}
                      <a
                        href={getSupportMailtoUrl(
                          undefined,
                          'Soporte Admin - CambioCromos'
                        )}
                        className="underline hover:text-gray-200"
                      >
                        admin@cambiocromos.com
                      </a>
                    </>
                  ) : (
                    <>
                      {getTranslatedAuthError(error, tErrors)}
                      <br />
                      <br />
                      {tErrors('contactSupport')}{' '}
                      <a
                        href={getSupportMailtoUrl()}
                        className="underline hover:text-gray-200"
                      >
                        soporte@cambiocromos.com
                      </a>
                    </>
                  )}
                </p>
              </div>
            )}

            <Button
              type="submit"
              className="w-full bg-gold hover:bg-yellow-400 text-gray-900 font-black uppercase h-10 sm:py-3 rounded-md shadow-xl border-2 border-black transition-all duration-200"
              disabled={loading}
            >
              {loading ? t('loading') : t('submitButton')}
            </Button>
          </form>

          <div className="relative my-4 sm:my-8">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t-2 border-gray-200 dark:border-gray-700"></span>
            </div>
            <div className="relative flex justify-center text-sm uppercase">
              <span className="bg-white dark:bg-gray-800 px-4 text-gray-500 font-bold text-xs">
                {t('or')}
              </span>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full bg-white dark:bg-gray-700 hover:bg-gray-50 dark:hover:bg-gray-600 text-gray-900 dark:text-white font-bold h-10 sm:py-3 rounded-md shadow-lg border-2 border-black flex items-center justify-center gap-3 transition-all duration-200 text-sm"
            onClick={handleGoogleLogin}
            disabled={loading}
          >
            <GoogleIcon className="w-4 h-4 sm:w-5 sm:h-5" />
            <span>{t('googleButton')}</span>
          </Button>

          <div className="mt-4 sm:mt-8 text-center space-y-2 sm:space-y-4">
            <Link
              href="/forgot-password"
              className="text-xs sm:text-sm text-gold hover:text-yellow-400 font-bold hover:underline"
            >
              {t('forgotPassword')}
            </Link>

            <div className="border-t-2 border-gray-200 dark:border-gray-700 pt-2 sm:pt-4">
              <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 font-medium">
                {t('noAccount')}{' '}
                <Link
                  href={signupHref}
                  className="text-gold hover:text-yellow-400 font-bold hover:underline"
                >
                  {t('createAccount')}
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Back to Home */}
      <div className="mt-8">
        <Link
          href="/"
          className="text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white text-sm font-bold hover:underline"
        >
          {t('backToHome')}
        </Link>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[calc(100vh-4rem)] bg-gray-50 dark:bg-gray-900" />
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}
