'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  fetchNotificationPreferences,
  updateNotificationPreferences,
} from '@/lib/supabase/notification-preferences';
import type { GranularNotificationPreferences } from '@/types/notifications';
import { NotificationPreferencesMatrix } from '@/components/settings/NotificationPreferencesMatrix';
import { ModernCard, ModernCardContent } from '@/components/ui/modern-card';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { useSupabaseClient, useUser } from '@/components/providers/SupabaseProvider';
import { toast } from '@/lib/toast';
import { logger } from '@/lib/logger';
import { Mail, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

export function NotificationSettingsTab() {
  const t = useTranslations('settings');
  const supabase = useSupabaseClient();
  const { user } = useUser();
  const [preferences, setPreferences] = useState<GranularNotificationPreferences | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [marketingConsent, setMarketingConsent] = useState(false);
  const [marketingLoading, setMarketingLoading] = useState(true);
  const [marketingSaving, setMarketingSaving] = useState(false);

  const loadPreferences = useCallback(async () => {
    try {
      setLoading(true);
      const prefs = await fetchNotificationPreferences();
      setPreferences(prefs);
    } catch (error) {
      logger.error('[NotificationSettingsTab] Error loading preferences:', error);
      setMessage({
        type: 'error',
        text: t('notifications.messages.errorLoad'),
      });
    } finally {
      setLoading(false);
    }
  }, [t]);

  const loadMarketingConsent = useCallback(async () => {
    if (!user) {
      setMarketingLoading(false);
      return;
    }
    try {
      setMarketingLoading(true);
      const { data, error } = await supabase
        .from('profiles')
        .select('marketing_consent')
        .eq('id', user.id)
        .maybeSingle();

      if (error) throw error;
      setMarketingConsent(Boolean(data?.marketing_consent));
    } catch (error) {
      logger.error('[NotificationSettingsTab] Error loading marketing consent:', error);
      toast.error(t('notifications.marketing.errorLoad'));
    } finally {
      setMarketingLoading(false);
    }
  }, [supabase, user, t]);

  useEffect(() => {
    loadPreferences();
  }, [loadPreferences]);

  useEffect(() => {
    loadMarketingConsent();
  }, [loadMarketingConsent]);

  const handleToggleMarketingConsent = async (nextValue: boolean) => {
    if (marketingSaving) return;
    const previousValue = marketingConsent;
    setMarketingConsent(nextValue);
    setMarketingSaving(true);

    try {
      const { error } = await supabase.rpc('update_marketing_consent', {
        p_consent: nextValue,
        p_source: 'settings',
      });

      if (error) throw error;

      toast.success(
        nextValue
          ? t('notifications.marketing.enabledSuccess')
          : t('notifications.marketing.disabledSuccess')
      );
    } catch (error) {
      logger.error('[NotificationSettingsTab] Error updating marketing consent:', error);
      setMarketingConsent(previousValue);
      toast.error(t('notifications.marketing.errorSave'));
    } finally {
      setMarketingSaving(false);
    }
  };

  const handleSave = async (newPreferences: GranularNotificationPreferences) => {
    try {
      setSaving(true);
      await updateNotificationPreferences(newPreferences);
      setPreferences(newPreferences);
      setMessage({
        type: 'success',
        text: t('notifications.messages.success'),
      });

      // Clear message after 3 seconds
      setTimeout(() => setMessage(null), 3000);
    } catch (error) {
      logger.error('[NotificationSettingsTab] Error saving preferences:', error);
      setMessage({
        type: 'error',
        text: t('notifications.messages.errorSave'),
      });
      throw error;
    } finally {
      setSaving(false);
    }
  };

  if (loading || !preferences) {
    return (
      <div className="animate-pulse">
        <div className="space-y-4">
          <div className="h-32 bg-gray-200 dark:bg-gray-700 rounded"></div>
          <div className="h-64 bg-gray-200 dark:bg-gray-700 rounded"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Commercial Communications & Newsletter Consent */}
      <ModernCard className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
        <ModernCardContent className="p-4 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3 sm:gap-4 min-w-0">
              <div className="flex-shrink-0 w-10 h-10 rounded-full bg-amber-50 dark:bg-amber-900/20 flex items-center justify-center">
                <Mail className="w-5 h-5 text-gold" />
              </div>
              <div className="min-w-0">
                <Label
                  htmlFor="marketing-consent-toggle"
                  className="text-base font-bold text-gray-900 dark:text-white cursor-pointer"
                >
                  {t('notifications.marketing.title')}
                </Label>
                <p
                  id="marketing-consent-settings-desc"
                  className="text-sm text-gray-600 dark:text-gray-400 mt-1"
                >
                  {t('notifications.marketing.description')}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 pt-1">
              {(marketingLoading || marketingSaving) && (
                <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
              )}
              <Switch
                id="marketing-consent-toggle"
                checked={marketingConsent}
                onCheckedChange={handleToggleMarketingConsent}
                disabled={marketingLoading || marketingSaving}
                aria-label={t('notifications.marketing.toggleLabel')}
                aria-describedby="marketing-consent-settings-desc"
                className="data-[state=unchecked]:bg-gray-300 dark:data-[state=unchecked]:bg-gray-600"
              />
            </div>
          </div>
        </ModernCardContent>
      </ModernCard>

      {/* Success/Error Message */}
      {message && (
        <div
          className={`p-4 rounded-lg ${
            message.type === 'success'
              ? 'bg-green-50 dark:bg-green-900/20 text-green-800 dark:text-green-200'
              : 'bg-red-50 dark:bg-red-900/20 text-red-800 dark:text-red-200'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Granular Preferences Matrix */}
      <NotificationPreferencesMatrix
        preferences={preferences}
        onSave={handleSave}
        saving={saving}
      />
    </div>
  );
}
