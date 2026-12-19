'use client';

import { useState } from 'react';
import { Coins } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { useHighlightCredits } from '@/hooks/marketplace/useHighlightCredits';
import {
  CreditsWalletModal,
  type CreditsWalletTab,
} from '@/components/credits/CreditsWalletModal';

interface CreditsHeaderChipProps {
  /** 'desktop' = full pill with border, 'mobile' = ultra-compact pill for 390px header, 'drawer' = full-width menu row */
  variant?: 'desktop' | 'mobile' | 'drawer';
  defaultTab?: CreditsWalletTab;
  onBeforeOpen?: () => void;
  className?: string;
}

/**
 * Compact Neo-Brutalist `🪙 {balance}` chip that opens the unified CreditsWalletModal.
 */
export function CreditsHeaderChip({
  variant = 'desktop',
  defaultTab = 'earn',
  onBeforeOpen,
  className,
}: CreditsHeaderChipProps) {
  const { balance, loading, isMatchBoosted } = useHighlightCredits();
  const [modalOpen, setModalOpen] = useState(false);
  const t = useTranslations('creditsWallet');

  const label = (() => {
    try {
      const fn = t as unknown as { has?: (k: string) => boolean; (k: string): string };
      if (typeof fn.has === 'function' && fn.has('chipTitle')) return fn('chipTitle');
    } catch {}
    return 'Créditos';
  })();

  const handleClick = () => {
    onBeforeOpen?.();
    setModalOpen(true);
  };

  if (variant === 'drawer') {
    return (
      <>
        <button
          type="button"
          onClick={handleClick}
          className={cn(
            'flex items-center justify-between gap-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border-2 border-black dark:border-[#FFC000]/70 text-gray-900 dark:text-white hover:bg-[#FFC000]/20 transition-colors w-full text-left',
            className
          )}
        >
          <span className="flex items-center gap-3 min-w-0">
            <Coins className="h-5 w-5 text-amber-600 dark:text-[#FFC000] shrink-0" />
            <span className="font-bold truncate">{label}</span>
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-black text-[#FFC000] text-xs font-black tabular-nums shrink-0">
            {loading ? '…' : balance}
            {isMatchBoosted && <span aria-hidden="true">⚡</span>}
          </span>
        </button>
        <CreditsWalletModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          defaultTab={defaultTab}
        />
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label={`${label}: ${balance}`}
        title={label}
        className={cn(
          'inline-flex items-center gap-1 rounded-full font-black tabular-nums transition-all shrink-0 cursor-pointer',
          'bg-[#FFFBEB] hover:bg-[#FFC000] text-gray-900 border-2 border-black shadow-[1px_1px_0_#000]',
          'dark:bg-amber-950/60 dark:hover:bg-amber-900/70 dark:text-[#FFC000] dark:border-[#FFC000] dark:shadow-none',
          variant === 'mobile'
            ? 'px-2 py-1 text-[11px] leading-none h-7'
            : 'px-2.5 py-1 text-xs leading-none h-8',
          className
        )}
      >
        <Coins
          className={cn(
            'shrink-0 text-amber-600 dark:text-[#FFC000]',
            variant === 'mobile' ? 'h-3.5 w-3.5' : 'h-4 w-4'
          )}
        />
        <span>{loading ? '·' : balance}</span>
      </button>

      <CreditsWalletModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        defaultTab={defaultTab}
      />
    </>
  );
}
