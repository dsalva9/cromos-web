import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSupabaseClient } from '@/components/providers/SupabaseProvider';
import { QUERY_KEYS } from '@/lib/queryKeys';
import { CREDIT_WALLET_QUERY_KEY } from '@/hooks/marketplace/useHighlightCredits';
import { toast } from 'sonner';

export const PENDING_WELCOME_TOAST_KEY = 'cc_pending_welcome_bonus_toast';

export function useCopyTemplate() {
  const supabase = useSupabaseClient();
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);

  const copyTemplate = async (
    templateId: string,
    customTitle?: string
  ): Promise<string> => {
    try {
      setLoading(true);

      // Snapshot welcome bonus status before copying so we can celebrate when DB trigger unlocks +25 cr
      let wasWelcomeUnclaimed = false;
      let prevBalance = 0;
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const { data: beforeWallet } = await (supabase as any).rpc('get_my_credit_wallet');
        if (beforeWallet && beforeWallet.welcome_bonus_claimed === false) {
          wasWelcomeUnclaimed = true;
          prevBalance = Number(beforeWallet.balance ?? 0);
        }
      } catch {
        // Non-fatal
      }

      const { data, error } = await supabase.rpc('copy_template', {
        p_template_id: parseInt(templateId, 10),
        p_custom_title: customTitle || undefined,
      });

      if (error) {
        const code = (error as { code?: string; message?: string }).code;
        const message = (error as { code?: string; message?: string }).message || '';
        if (code === '23505' || message.toLowerCase().includes('duplicate')) {
          throw new Error('Ya has copiado esta colección.');
        }
        throw new Error(message || 'Error al copiar la colección.');
      }

      if (!data) {
        throw new Error('No se devolvió ningún ID de copia');
      }

      // Refresh collections & wallet caches
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.userCollections() });
      queryClient.invalidateQueries({ queryKey: CREDIT_WALLET_QUERY_KEY });

      // Check if DB onboarding trigger just granted +25 welcome credits (+ optional +50 referral)
      if (wasWelcomeUnclaimed) {
        try {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const { data: afterWallet } = await (supabase as any).rpc('get_my_credit_wallet');
          if (afterWallet && afterWallet.welcome_bonus_claimed === true) {
            const newBalance = Number(afterWallet.balance ?? prevBalance);
            const delta = Math.max(
              newBalance - prevBalance,
              Number(afterWallet?.config?.welcome_bonus_credits ?? 25)
            );
            if (delta > 0) {
              // Persist in sessionStorage so the toast ALSO displays cleanly after
              // useRouter() performs hard window.location.href navigation to /mis-plantillas/[copyId]
              try {
                if (typeof window !== 'undefined') {
                  sessionStorage.setItem(
                    PENDING_WELCOME_TOAST_KEY,
                    JSON.stringify({
                      delta,
                      ts: Date.now(),
                      originPath: window.location.pathname,
                    })
                  );
                }
              } catch {
                // Ignore storage errors
              }

              toast.success(
                `🎉 ¡+${delta} créditos de bienvenida desbloqueados! Ya están en tu saldo.`,
                { duration: 5500 }
              );
            }
          }
        } catch {
          // Non-fatal
        }
      }

      return data.toString();
    } finally {
      setLoading(false);
    }
  };

  return { copyTemplate, loading };
}
