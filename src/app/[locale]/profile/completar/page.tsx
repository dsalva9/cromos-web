'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import AuthGuard from '@/components/AuthGuard';
import {
  useUser,
  useSupabaseClient,
} from '@/components/providers/SupabaseProvider';
import { useProfileCompletion } from '@/components/providers/ProfileCompletionProvider';
import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import {
  AvatarPicker,
  AvatarSelection,
} from '@/components/profile/AvatarPicker';
import { resolveAvatarUrl } from '@/lib/profile/resolveAvatarUrl';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { toast } from '@/lib/toast';
import { logger } from '@/lib/logger';
import { useRouter } from '@/hooks/use-router';
import { SUPPORTED_COUNTRIES } from '@/constants/countries';
import { validatePostcode, getPostcodeRule } from '@/lib/validations/postcode';
import { InstallAppModal } from '@/components/pwa/InstallAppModal';
import { isWeb } from '@/lib/platform';
import { getSupportMailtoUrl } from '@/lib/utils';
import { useTranslations } from 'next-intl';
import { readSafeRedirectParam } from '@/lib/auth/safe-redirect';
import { Gift } from 'lucide-react';

function CompleteProfileContent() {
  const { user } = useUser();
  const supabase = useSupabaseClient();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { profile, initialFetchDone, updateProfile, refresh, markComplete } =
    useProfileCompletion();
  const { enabled: multiCountryEnabled } = useFeatureFlag('multi_country');
  const t = useTranslations('profile.completar');
  const tErrors = useTranslations('auth.errors');

  const postCompletionUrl = useMemo(() => {
    const deepLink = readSafeRedirectParam(searchParams, {
      rejectMarketplace: true,
    });
    return deepLink ?? '/elegir-mundo?onboarding=1';
  }, [searchParams]);

  const [formNickname, setFormNickname] = useState('');
  const [formPostcode, setFormPostcode] = useState('');
  const [formCountryCode, setFormCountryCode] = useState('ES');
  const [formAvatarPath, setFormAvatarPath] = useState<string | null>(null);
  const [avatarBlob, setAvatarBlob] = useState<{
    blob: Blob;
    fileName: string;
  } | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const seededUserIdRef = useRef<string | null>(null);

  const previewAvatarUrl = useMemo(
    () => resolveAvatarUrl(formAvatarPath, supabase),
    [formAvatarPath, supabase]
  );

  // Get postcode rules for the currently selected country
  const postcodeRule = useMemo(
    () => getPostcodeRule(formCountryCode),
    [formCountryCode]
  );

  // Seed form fields ONCE per user after the initial profile fetch settles,
  // so background auth/profile refreshes never wipe in-progress user edits.
  useEffect(() => {
    if (!user) {
      seededUserIdRef.current = null;
      setLoadingProfile(true);
      return;
    }
    if (seededUserIdRef.current && seededUserIdRef.current !== user.id) {
      seededUserIdRef.current = null;
      setLoadingProfile(true);
    }
    if (!initialFetchDone || !profile) return;
    if (seededUserIdRef.current === user.id) return;

    seededUserIdRef.current = user.id;
    setFormNickname(profile.nickname ?? '');
    // Clear default/placeholder postcode so new users must enter their own
    const isDefaultPostcode = !profile.postcode || profile.postcode === '28001';
    setFormPostcode(isDefaultPostcode ? '' : (profile.postcode ?? ''));
    setFormCountryCode(profile.country_code ?? 'ES');
    setFormAvatarPath(profile.avatar_url ?? null);
    setAvatarBlob(null);
    setErrorMessage(null);
    setLoadingProfile(false);
  }, [user, profile, initialFetchDone]);

  const handleAvatarSelection = (selection: AvatarSelection) => {
    if (selection.type === 'preset') {
      setFormAvatarPath(selection.value);
      setAvatarBlob(null);
      setErrorMessage(null);
    } else if (selection.type === 'upload') {
      setAvatarBlob({ blob: selection.value, fileName: selection.fileName });
      const previewUrl = URL.createObjectURL(selection.value);
      setFormAvatarPath(previewUrl);
      setErrorMessage(null);
    } else if (selection.type === 'remove') {
      setFormAvatarPath(null);
      setAvatarBlob(null);
    }
  };

  const handleSave = async () => {
    if (!user) return;

    const trimmedNickname = formNickname.trim();
    const trimmedPostcode = formPostcode.trim();

    if (!trimmedNickname) {
      setErrorMessage(t('errors.missingUsername'));
      return;
    }

    if (
      trimmedNickname.toLowerCase() === 'sin nombre' ||
      trimmedNickname.toLowerCase() === 'no name' ||
      trimmedNickname.toLowerCase() === 'sem nome'
    ) {
      setErrorMessage(t('errors.invalidUsername1'));
      return;
    }

    if (trimmedNickname.toLowerCase().startsWith('pending_')) {
      setErrorMessage(t('errors.invalidUsername2'));
      return;
    }

    if (!trimmedPostcode) {
      setErrorMessage(
        t('errors.missingPostcode', { label: postcodeRule.label })
      );
      return;
    }

    if (!validatePostcode(trimmedPostcode, formCountryCode)) {
      setErrorMessage(
        t('errors.invalidPostcode', {
          label: postcodeRule.label,
          placeholder: postcodeRule.placeholder,
        })
      );
      return;
    }

    if (!formAvatarPath?.trim() && !avatarBlob) {
      setErrorMessage(t('errors.missingAvatar'));
      return;
    }

    setErrorMessage(null);
    setSaving(true);

    try {
      // Ensure nickname is unique (case-insensitive)
      const { data: existingNickname, error: nicknameError } = await supabase
        .from('profiles')
        .select('id')
        .ilike('nickname', trimmedNickname)
        .neq('id', user.id)
        .maybeSingle();

      if (nicknameError) {
        throw nicknameError;
      }

      if (existingNickname) {
        setErrorMessage(t('errors.nicknameTaken'));
        setSaving(false);
        return;
      }

      let finalAvatarPath = formAvatarPath;

      if (avatarBlob) {
        const storagePath = `avatars/${user.id}/${avatarBlob.fileName}`;

        const { error: uploadError } = await supabase.storage
          .from('avatars')
          .upload(storagePath, avatarBlob.blob, {
            upsert: true,
            cacheControl: '3600',
            contentType: avatarBlob.blob.type,
          });

        if (uploadError) throw uploadError;

        finalAvatarPath = storagePath;
      }

      const { error: updateError } = await supabase.from('profiles').upsert(
        {
          id: user.id,
          nickname: trimmedNickname,
          postcode: trimmedPostcode,
          avatar_url: finalAvatarPath,
          country_code: formCountryCode,
        },
        { onConflict: 'id' }
      );

      if (updateError) {
        if ('code' in updateError && updateError.code === '23505') {
          setErrorMessage(t('errors.nicknameTaken'));
          setSaving(false);
          return;
        }
        throw updateError;
      }

      updateProfile({
        nickname: trimmedNickname,
        postcode: trimmedPostcode,
        avatar_url: finalAvatarPath,
        country_code: formCountryCode,
      });

      // Lock isComplete=true BEFORE navigating — prevents the guard from
      // redirecting back during the transient re-fetch period.
      markComplete();

      // Non-blocking refresh — the optimistic updateProfile + markComplete
      // are sufficient; the DB re-fetch can settle after navigation.
      refresh().catch(() => {
        /* swallow — data is already optimistic */
      });

      toast.success(t('successMessage'));

      // On mobile web, show install modal before redirecting
      if (isWeb() && typeof window !== 'undefined' && window.innerWidth < 768) {
        setShowInstallModal(true);
      } else {
        router.push(postCompletionUrl);
      }
    } catch (error) {
      // Extract user-friendly error from Supabase DB errors
      let isValidationError = false;
      if (error && typeof error === 'object' && 'code' in error) {
        const dbError = error as { code: string; message?: string };
        if (
          dbError.code === 'P0001' &&
          dbError.message?.toLowerCase().includes('postcode')
        ) {
          setErrorMessage(
            t('errors.invalidPostcode', {
              label: postcodeRule.label,
              placeholder: postcodeRule.placeholder,
            })
          );
          isValidationError = true;
        } else if (dbError.code === '23505') {
          setErrorMessage(t('errors.nicknameTaken'));
          isValidationError = true;
        }
      }

      if (isValidationError) {
        logger.warnLocal('Validation error completing profile:', error);
      } else {
        logger.error('Error completing profile', error);
        setErrorMessage('profile_save_error');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="container mx-auto px-4">
        <div className="max-w-3xl mx-auto bg-white border-2 border-black rounded-xl shadow-xl p-8">
          <header className="mb-8">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FFFBEB] border-2 border-black shadow-[2px_2px_0_#000] text-xs font-black text-gray-900 mb-4">
              <Gift className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                {(t as unknown as { has?: (k: string) => boolean }).has?.('welcomeBonusBanner')
                  ? t('welcomeBonusBanner')
                  : 'Paso 1 de 2 · Completa tu código postal y añade tu 1ª colección para ganar +25 créditos'}
              </span>
            </div>
            <h1 className="text-3xl md:text-4xl font-black text-gray-900">
              {t('title')}
            </h1>
            <p className="text-gray-600 mt-2">{t('subtitle')}</p>
          </header>

          {loadingProfile ? (
            <div className="h-64 flex items-center justify-center">
              <span className="text-gray-600">{t('loading')}</span>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="space-y-3">
                <Label>{t('avatarLabel')}</Label>
                <AvatarPicker
                  currentAvatarUrl={previewAvatarUrl}
                  onSelect={handleAvatarSelection}
                  uploading={saving && !!avatarBlob}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="nickname">{t('usernameLabel')}</Label>
                <Input
                  id="nickname"
                  value={formNickname}
                  onChange={event => {
                    setFormNickname(event.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  maxLength={50}
                  placeholder={t('usernamePlaceholder')}
                  required
                  disabled={saving}
                />
              </div>

              {/* Country Picker — only shown when multi_country flag is enabled */}
              {multiCountryEnabled && (
                <div className="space-y-2">
                  <Label htmlFor="country">{t('countryLabel')}</Label>
                  <select
                    id="country"
                    value={formCountryCode}
                    onChange={e => {
                      setFormCountryCode(e.target.value);
                      // Clear postcode when country changes since format is different
                      setFormPostcode('');
                      setErrorMessage(null);
                    }}
                    disabled={saving}
                    className="w-full rounded-md border-2 border-black bg-white px-3 py-2 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-gold focus:border-gold"
                  >
                    {SUPPORTED_COUNTRIES.map(c => (
                      <option key={c.code} value={c.code}>
                        {c.flag} {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="postcode">{postcodeRule.label}</Label>
                <Input
                  id="postcode"
                  value={formPostcode}
                  onChange={event => {
                    setFormPostcode(event.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  maxLength={postcodeRule.maxLength}
                  placeholder={postcodeRule.placeholder}
                  inputMode={
                    formCountryCode === 'AR' || formCountryCode === 'BR'
                      ? 'text'
                      : 'numeric'
                  }
                  required
                  disabled={saving}
                />
                <p className="text-xs text-gray-600">{t('postcodeNote')}</p>
              </div>

              {errorMessage && (
                <div className="bg-red-600/80 border-2 border-black rounded-md px-4 py-3 text-sm font-bold text-white">
                  {errorMessage === 'profile_save_error' ? (
                    <>
                      {t('errors.saveFailed')}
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
                  ) : (
                    errorMessage
                  )}
                </div>
              )}

              <div className="flex justify-end">
                <Button
                  className="bg-gold text-gray-900 border-2 border-black hover:bg-yellow-400"
                  onClick={handleSave}
                  disabled={saving}
                >
                  {saving ? t('saving') : t('saveButton')}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Post-onboarding install modal */}
      <InstallAppModal
        open={showInstallModal}
        onClose={() => {
          setShowInstallModal(false);
          router.push(postCompletionUrl);
        }}
      />
    </div>
  );
}

export default function CompleteProfilePage() {
  return (
    <AuthGuard>
      <Suspense fallback={<div className="min-h-screen bg-gray-50" />}>
        <CompleteProfileContent />
      </Suspense>
    </AuthGuard>
  );
}
