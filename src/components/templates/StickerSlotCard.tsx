'use client';

import { useMemo } from 'react';
import {
  BellPlus,
  Check,
  Circle,
  ExternalLink,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from '@/components/ui/link';
import { cn } from '@/lib/utils';
import type { ItemFieldDefinition } from '@/types/v1.6.0';

export interface StickerSlotPreviewItem {
  id: string | number;
  slot_number: number;
  slot_variant?: string | null;
  global_number?: number | null;
  label?: string | null;
  is_special?: boolean;
  data?: Record<string, string | number | boolean | null | undefined> | null;
}

export interface StickerSlotListing {
  id: number;
  title: string;
  status: 'active' | 'sold' | 'removed';
}

export interface StickerSlotCardCustomField {
  name: string;
  type?: string;
  required?: boolean;
}

export interface StickerSlotCardProps {
  mode: 'interactive' | 'preview';
  slot: StickerSlotPreviewItem & {
    status?: 'missing' | 'owned' | 'duplicate';
    count?: number;
  };
  itemSchema?: ReadonlyArray<ItemFieldDefinition | StickerSlotCardCustomField> | null;
  onStatusClick?: () => void;
  onCountChange?: (delta: number) => void;
  updating?: boolean;
  copyId?: string;
  listing?: StickerSlotListing;
  listingsLoading?: boolean;
  inMarketplace?: boolean;
  hasUsersWithDupe?: boolean;
  onOpenTradeDrawer?: () => void;
  onCreateAlert?: () => void;
  canCreateAlert?: boolean;
  templateId?: number;
  className?: string;
}

interface MetadataPill {
  key: string;
  label: string | null;
  value: string;
  tone: 'neutral' | 'gold' | 'purple';
  isCheckboxTrue?: boolean;
  priority: number;
}

const IGNORED_EXTRA_DATA_KEYS = new Set([
  'label',
  'slot_number',
  'slot_variant',
  'global_number',
  'is_special',
  'id',
  'slot_id',
]);

function normalizeMetadataKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function isRarityMetadataKey(name: string): boolean {
  const norm = normalizeMetadataKey(name);
  return (
    norm.includes('rareza') ||
    norm.includes('rarity') ||
    norm.includes('raridade')
  );
}

function isAccentMetadataKey(name: string): boolean {
  if (isRarityMetadataKey(name)) return true;
  const norm = normalizeMetadataKey(name);
  return (
    norm.includes('foil') ||
    norm.includes('brillo') ||
    norm.includes('brilho') ||
    norm.includes('metal') ||
    norm.includes('especial') ||
    norm.includes('special') ||
    norm.includes('holo') ||
    norm.includes('limitada') ||
    norm.includes('limited') ||
    norm.includes('parallel') ||
    norm.includes('paralela') ||
    norm.includes('refractor') ||
    norm.includes('prizm') ||
    norm.includes('shiny')
  );
}

function buildMetadataPills(
  slot: StickerSlotPreviewItem,
  itemSchema: ReadonlyArray<ItemFieldDefinition | StickerSlotCardCustomField> | null | undefined,
  variantBadgeText: string | null
): MetadataPill[] {
  const pills: MetadataPill[] = [];
  const seenKeys = new Set<string>();
  const normalizedLabel = (slot.label ?? '').trim().toLowerCase();
  const slotNumStr = String(slot.slot_number);

  if (variantBadgeText) {
    pills.push({
      key: '__variant',
      label: null,
      value: variantBadgeText,
      tone: 'gold',
      priority: 2,
    });
  }

  const slotData = slot.data;
  if (!slotData || typeof slotData !== 'object' || Array.isArray(slotData)) {
    return pills;
  }

  const slotDataEntries = Object.entries(slotData);
  const lowerDataMap = new Map<string, unknown>();
  for (const [key, val] of slotDataEntries) {
    const keyLower = key.trim().toLowerCase();
    if (keyLower && !lowerDataMap.has(keyLower)) {
      lowerDataMap.set(keyLower, val);
    }
  }

  const pushEntry = (
    fieldName: string,
    rawVal: unknown,
    isExtraKey: boolean,
    fieldType?: string
  ) => {
    const trimmedName = fieldName.trim();
    const keyLower = trimmedName.toLowerCase();
    if (!keyLower || seenKeys.has(keyLower)) return;
    if (isExtraKey && (trimmedName.startsWith('_') || IGNORED_EXTRA_DATA_KEYS.has(keyLower))) {
      return;
    }

    if (rawVal === undefined || rawVal === null || rawVal === false) return;

    const isRarity = isRarityMetadataKey(trimmedName);
    const isAccent = isAccentMetadataKey(trimmedName);

    if (
      rawVal === true ||
      (fieldType === 'checkbox' &&
        (String(rawVal).trim().toLowerCase() === 'true' || String(rawVal).trim() === '1'))
    ) {
      seenKeys.add(keyLower);
      pills.push({
        key: trimmedName,
        label: null,
        value: trimmedName,
        tone: 'purple',
        isCheckboxTrue: true,
        priority: isRarity ? 0 : 1,
      });
      return;
    }

    if (
      fieldType === 'checkbox' &&
      (String(rawVal).trim().toLowerCase() === 'false' ||
        String(rawVal).trim() === '0' ||
        String(rawVal).trim() === '')
    ) {
      seenKeys.add(keyLower);
      return;
    }

    if (typeof rawVal === 'object') return;

    const strVal = String(rawVal).trim();
    if (!strVal) return;

    // Avoid duplicating exact card name (except explicit accent/rarity fields) or bare slot number
    if (!isAccent && normalizedLabel && strVal.toLowerCase() === normalizedLabel) return;
    if ((keyLower === 'label' || keyLower === 'slot_number') && strVal === slotNumStr) return;

    seenKeys.add(keyLower);
    pills.push({
      key: trimmedName,
      label: trimmedName,
      value: strVal,
      tone: isAccent ? 'purple' : 'neutral',
      priority: isRarity ? 0 : isAccent ? 1 : 3,
    });
  };

  if (Array.isArray(itemSchema)) {
    for (const field of itemSchema) {
      if (field?.name) {
        const directVal = slotData[field.name];
        const resolvedVal =
          directVal !== undefined ? directVal : lowerDataMap.get(field.name.trim().toLowerCase());
        pushEntry(field.name, resolvedVal, false, field.type);
      }
    }
  }

  for (const [key, value] of slotDataEntries) {
    pushEntry(key, value, true);
  }

  // Prioritize Rareza/Rarity first, then special/checkbox accents, Variant, and neutral attributes
  pills.sort((a, b) => a.priority - b.priority);

  return pills;
}

function EmptySilhouetteSvg({
  isSpecial,
  size = 'default',
}: {
  isSpecial: boolean;
  size?: 'default' | 'compact' | 'mini';
}) {
  const sizeClass =
    size === 'mini'
      ? 'w-8 h-[38px] sm:w-10 sm:h-[46px]'
      : size === 'compact'
        ? 'w-10 h-[46px] sm:w-12 sm:h-[56px]'
        : 'w-16 h-[72px] sm:w-[74px] sm:h-[84px]';

  if (isSpecial) {
    return (
      <svg
        viewBox="0 0 84 96"
        fill="none"
        aria-hidden="true"
        className={cn(sizeClass, 'text-purple-500/30 dark:text-purple-300/25')}
      >
        <path
          d="M42 8L70 19V47C70 65.5 57.8 80.2 42 87C26.2 80.2 14 65.5 14 47V19L42 8Z"
          stroke="currentColor"
          strokeWidth="2.2"
          fill="currentColor"
          fillOpacity="0.14"
        />
        <path
          d="M42 16L63 24.5V46.5C63 61 53.5 72.8 42 78.5C30.5 72.8 21 61 21 46.5V24.5L42 16Z"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeDasharray="3 3"
        />
        <path
          d="M42 29L45.3 37.8L54.7 38.3L47.4 44.2L49.8 53.3L42 48.1L34.2 53.3L36.6 44.2L29.3 38.3L38.7 37.8L42 29Z"
          stroke="currentColor"
          strokeWidth="1.4"
          fill="currentColor"
          fillOpacity="0.18"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 84 96"
      fill="none"
      aria-hidden="true"
      className={cn(sizeClass, 'text-stone-500/25 dark:text-stone-400/25')}
    >
      <circle
        cx="42"
        cy="31"
        r="14.5"
        stroke="currentColor"
        strokeWidth="2.2"
        fill="currentColor"
        fillOpacity="0.12"
      />
      <path
        d="M15 84C15 67 25.5 55 42 55C58.5 55 69 67 69 84"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="currentColor"
        fillOpacity="0.12"
      />
      <path
        d="M34 56L42 64L50 56"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PastedStickerArtwork({
  slotNumber,
  slotVariant,
  isSpecial,
  stampText,
  stickerWord,
  specialWord,
  accentTag,
  variant,
}: {
  slotNumber: number;
  slotVariant?: string | null;
  isSpecial: boolean;
  stampText: string;
  stickerWord: string;
  specialWord: string;
  accentTag?: string | null;
  variant: 'owned' | 'duplicate';
}) {
  const numDisplay = `#${slotNumber}${slotVariant || ''}`;
  const chestNum = String(slotNumber).slice(0, 4);
  const topHeaderLabel = accentTag
    ? isSpecial
      ? `★ ${accentTag}`
      : accentTag
    : isSpecial
      ? `★ ${specialWord}`
      : stickerWord;

  const bgGradient =
    variant === 'owned'
      ? isSpecial
        ? 'bg-gradient-to-br from-indigo-700 via-emerald-700 to-amber-600'
        : 'bg-gradient-to-br from-emerald-600 via-teal-700 to-emerald-950'
      : isSpecial
        ? 'bg-gradient-to-br from-purple-700 via-teal-700 to-amber-600'
        : 'bg-gradient-to-br from-teal-700 via-emerald-800 to-slate-950';

  return (
    <span
      className={cn(
        'relative w-full h-full rounded-[4px] overflow-hidden flex flex-col justify-between p-1.5 sm:p-2 text-white',
        bgGradient
      )}
    >
      {/* Subtle geometric card rays */}
      <svg
        viewBox="0 0 120 160"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-20"
      >
        <polygon points="60,72 0,0 38,0" fill="white" />
        <polygon points="60,72 82,0 120,0" fill="white" />
        <polygon points="60,72 120,96 120,160" fill="white" />
        <circle cx="60" cy="70" r="36" stroke="white" strokeWidth="1" fill="none" opacity="0.5" />
      </svg>

      {/* Glossy vinyl sheen */}
      <span
        aria-hidden="true"
        className={cn(
          'block pointer-events-none absolute inset-0',
          isSpecial ? 'sticker-pasted-foil-gloss' : 'sticker-pasted-gloss'
        )}
      />

      {/* Top sticker micro-header */}
      <span className="relative z-10 flex items-center justify-between gap-1 min-h-[14px]">
        <span
          title={topHeaderLabel}
          className="font-mono text-[8px] font-bold tracking-wider uppercase text-white/80 truncate"
        >
          {topHeaderLabel}
        </span>
        {slotVariant ? (
          <span className="px-1 py-0.5 rounded-xs bg-gold text-black font-mono text-[7.5px] font-black leading-none uppercase">
            VAR.{slotVariant}
          </span>
        ) : (
          <span
            aria-hidden="true"
            className={cn(
              'w-2.5 h-2.5 rounded-full border border-white/50',
              variant === 'duplicate' ? 'bg-gold' : 'bg-emerald-300'
            )}
          />
        )}
      </span>

      {/* Center stylized jersey / crest emblem */}
      <span className="relative z-10 flex-1 flex items-center justify-center my-0.5">
        <svg
          viewBox="0 0 72 72"
          fill="none"
          aria-hidden="true"
          className="w-12 h-12 sm:w-14 sm:h-14 drop-shadow-sm"
        >
          {/* Head */}
          <circle
            cx="36"
            cy="21"
            r="9.5"
            fill="#FDE68A"
            stroke="#064E3B"
            strokeWidth="2"
          />
          {/* Jersey torso */}
          <path
            d="M17 58C17 44.5 24.5 36 36 36C47.5 36 55 44.5 55 58H17Z"
            fill={variant === 'duplicate' ? '#047857' : '#059669'}
            stroke="#FDE68A"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Collar */}
          <path d="M30 36.5L36 42L42 36.5" stroke="#FFC000" strokeWidth="2.2" strokeLinecap="round" />
          {/* Jersey chest number */}
          <text
            x="36"
            y="53"
            textAnchor="middle"
            fill="white"
            fontSize="10.5"
            fontWeight="800"
            fontFamily="var(--font-geist-mono), monospace"
          >
            {chestNum}
          </text>
        </svg>
      </span>

      {/* Bottom sticker number + stamp */}
      <span className="relative z-10 flex items-end justify-between gap-1">
        <span className="font-mono text-[11px] sm:text-xs font-black tracking-tight text-white drop-shadow-xs leading-none truncate">
          {numDisplay}
        </span>
        <span
          className={cn(
            'inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full font-black text-[7.5px] sm:text-[8.5px] uppercase tracking-wide leading-none shrink-0 shadow-xs',
            variant === 'owned'
              ? 'bg-emerald-300 text-emerald-950 border border-emerald-900/20'
              : 'bg-gold text-black border border-black/75'
          )}
        >
          {variant === 'owned' && <Check className="w-2.5 h-2.5 shrink-0" strokeWidth={3.25} />}
          <span>{stampText}</span>
        </span>
      </span>
    </span>
  );
}

export function StickerSlotCard({
  mode,
  slot,
  itemSchema,
  onStatusClick,
  onCountChange,
  updating = false,
  copyId,
  listing,
  listingsLoading = false,
  inMarketplace = false,
  hasUsersWithDupe = false,
  onOpenTradeDrawer,
  onCreateAlert,
  canCreateAlert = false,
  templateId,
  className,
}: StickerSlotCardProps) {
  const tSlot = useTranslations('templates.slotTile');
  const tSpread = useTranslations('templates.albumSpread');

  const isInteractive = mode === 'interactive';
  const effectiveStatus: 'missing' | 'owned' | 'duplicate' = isInteractive
    ? (slot.status ?? 'missing')
    : 'missing';
  const isSpecial = Boolean(slot.is_special);

  const displayCount =
    effectiveStatus === 'owned'
      ? 1
      : effectiveStatus === 'duplicate'
        ? Math.max(2, slot.count ?? 2)
        : 0;
  const spareCount = Math.max(1, displayCount - 1);

  const slotCode = `#${slot.slot_number}${slot.slot_variant || ''}`;
  const displayName = slot.label || tSlot('sticker', { number: slot.slot_number });
  const stickerWord = tSlot('sticker', { number: '' }).replace(/\s*#$/, '').trim();
  const specialWord = tSlot('special');

  const variantBadgeText = slot.slot_variant
    ? tSpread('variantLabel', { variant: slot.slot_variant })
    : null;

  const metadataPills = useMemo(
    () => buildMetadataPills(slot, itemSchema, variantBadgeText),
    [slot, itemSchema, variantBadgeText]
  );

  const primaryAccentPill = useMemo(
    () => metadataPills.find((pill) => pill.priority <= 1) ?? null,
    [metadataPills]
  );

  const hasMetadataPills = metadataPills.length > 0;
  const hasManyMetadataPills = metadataPills.length >= 3;
  const silhouetteSize = hasManyMetadataPills
    ? 'mini'
    : hasMetadataPills
      ? 'compact'
      : 'default';

  const marketplaceHref = useMemo(() => {
    if (!copyId) return '/marketplace';
    const cleanLabel = (slot.label || '').replace(/\s*\(.*?\)\s*/g, '').trim();
    const params = new URLSearchParams();
    params.set('search', cleanLabel);
    params.set('slot_id', String(slot.id));
    params.set('copy_id', copyId);
    if (templateId) params.set('template_id', String(templateId));
    return `/marketplace?${params.toString()}`;
  }, [copyId, slot.id, slot.label, templateId]);

  const watermarkFontSize = hasManyMetadataPills
    ? slotCode.length <= 4
      ? 'text-lg sm:text-xl'
      : slotCode.length <= 6
        ? 'text-sm sm:text-base'
        : 'text-xs sm:text-sm'
    : hasMetadataPills
      ? slotCode.length <= 4
        ? 'text-xl sm:text-[24px]'
        : slotCode.length <= 6
          ? 'text-base sm:text-lg'
          : 'text-sm sm:text-base'
      : slotCode.length <= 4
        ? 'text-2xl sm:text-[26px]'
        : slotCode.length <= 6
          ? 'text-lg sm:text-xl'
          : 'text-base sm:text-lg';

  const cardFrameStyles =
    effectiveStatus === 'owned'
      ? 'border-2 border-emerald-400/85 dark:border-emerald-600/80 bg-emerald-50/45 dark:bg-emerald-950/25 shadow-sm'
      : effectiveStatus === 'duplicate'
        ? 'border-2 border-amber-400/90 dark:border-gold/80 bg-amber-50/50 dark:bg-amber-950/20 shadow-sm'
        : isSpecial
          ? 'border border-purple-200 dark:border-purple-700/75 bg-white dark:bg-slate-900/95 hover:border-purple-400 dark:hover:border-purple-500 shadow-[0_1px_3px_rgba(139,92,246,0.08)]'
          : 'border border-stone-200/95 dark:border-slate-700/90 bg-white dark:bg-slate-900/95 hover:border-stone-400 dark:hover:border-slate-500 shadow-[0_1px_2px_rgba(0,0,0,0.04)]';

  const headerChipStyles =
    effectiveStatus === 'owned'
      ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
      : effectiveStatus === 'duplicate'
        ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-900 dark:text-amber-200 border-amber-300/80 dark:border-amber-700'
        : isSpecial
          ? 'bg-purple-50 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800'
          : 'bg-stone-100 dark:bg-slate-800 text-stone-800 dark:text-stone-100 border-stone-200/90 dark:border-slate-700';

  const emptyWellInner = (
    <>
      {/* 4 Printed Corner Registration / Crop Ticks */}
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute top-1.5 left-1.5 w-2.5 h-2.5 border-t-2 border-l-2',
          isSpecial
            ? 'border-purple-400/80 dark:border-purple-400/70'
            : 'border-[var(--album-well-tick)]/75'
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute top-1.5 right-1.5 w-2.5 h-2.5 border-t-2 border-r-2',
          isSpecial
            ? 'border-purple-400/80 dark:border-purple-400/70'
            : 'border-[var(--album-well-tick)]/75'
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute bottom-1.5 left-1.5 w-2.5 h-2.5 border-b-2 border-l-2',
          isSpecial
            ? 'border-purple-400/80 dark:border-purple-400/70'
            : 'border-[var(--album-well-tick)]/75'
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute bottom-1.5 right-1.5 w-2.5 h-2.5 border-b-2 border-r-2',
          isSpecial
            ? 'border-purple-400/80 dark:border-purple-400/70'
            : 'border-[var(--album-well-tick)]/75'
        )}
      />

      {/* Top Foil Ribbon for Special Stickers */}
      {isSpecial && (
        <span className="relative z-10 shrink-0 pt-0.5 flex items-center justify-center max-w-full">
          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-gradient-to-r from-purple-600 via-violet-600 to-indigo-600 text-white text-[8.5px] sm:text-[9px] font-black uppercase tracking-wider shadow-xs">
            <Sparkles className="w-2.5 h-2.5 shrink-0" />
            <span>{tSlot('special')}</span>
          </span>
        </span>
      )}

      {/* Centered Embossed Silhouette + Watermark Number */}
      <span
        className={cn(
          'relative flex-1 w-full flex items-center justify-center overflow-hidden',
          hasManyMetadataPills
            ? 'min-h-[40px] sm:min-h-[48px]'
            : hasMetadataPills
              ? 'min-h-[48px] sm:min-h-[58px]'
              : 'min-h-[72px] sm:min-h-[84px]'
        )}
      >
        <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <EmptySilhouetteSvg isSpecial={isSpecial} size={silhouetteSize} />
        </span>
        <span
          className={cn(
            'relative z-10 font-mono font-black tracking-tight leading-none text-center px-1 tabular-nums',
            watermarkFontSize,
            isSpecial
              ? 'text-purple-800/60 dark:text-purple-200/70'
              : 'text-[var(--album-well-ink)]/80 dark:text-stone-300/60'
          )}
        >
          {slotCode}
        </span>
      </span>

      {/* Bottom Printed Slot Info Chips (Rareza, special flags, custom attributes) */}
      {hasMetadataPills && (
        <span className="relative z-10 w-full shrink-0 px-1.5 pb-2.5 sm:pb-2 flex flex-wrap items-center justify-center gap-1">
          {metadataPills.map((pill) => (
            <span
              key={pill.key}
              title={pill.label ? `${pill.label}: ${pill.value}` : pill.value}
              className={cn(
                'inline-block max-w-full rounded-md px-1.5 py-0.5 text-[9.5px] sm:text-[10px] leading-tight text-center text-balance break-words [overflow-wrap:anywhere] border shadow-[0_1px_1px_rgba(0,0,0,0.04)]',
                pill.tone === 'gold'
                  ? 'bg-amber-100/95 dark:bg-amber-950/85 border-amber-300/95 dark:border-amber-600/80 text-amber-950 dark:text-amber-100'
                  : pill.tone === 'purple'
                    ? 'bg-purple-100/95 dark:bg-purple-950/85 border-purple-300/95 dark:border-purple-600/80 text-purple-900 dark:text-purple-100'
                    : 'bg-white/85 dark:bg-slate-900/80 border-stone-300/90 dark:border-slate-600/80 text-stone-800 dark:text-slate-100'
              )}
            >
              {pill.isCheckboxTrue && (
                <Sparkles className="inline-block align-[-1px] w-2.5 h-2.5 mr-0.5 text-purple-600 dark:text-purple-300" />
              )}
              {pill.label && (
                <span className="font-semibold opacity-75">{pill.label}: </span>
              )}
              <span className="font-bold">{pill.value}</span>
            </span>
          ))}
        </span>
      )}
    </>
  );

  return (
    <article
      className={cn(
        'group/card relative rounded-xl p-2 sm:p-2.5 flex flex-col h-full transition-all duration-200',
        cardFrameStyles,
        className
      )}
    >
      {/* Card Header Bar */}
      <div className="flex items-center justify-between gap-1 mb-2 min-h-[28px]">
        <div className="flex items-center gap-1 min-w-0 flex-wrap">
          <span
            className={cn(
              'font-mono text-[11px] sm:text-xs font-extrabold px-1.5 py-0.5 rounded-md border leading-none tabular-nums',
              headerChipStyles
            )}
          >
            {slotCode}
          </span>
          {slot.global_number != null && (
            <span className="font-mono text-[10px] font-semibold text-stone-400 dark:text-slate-400 leading-none tabular-nums">
              G#{slot.global_number}
            </span>
          )}
        </div>

        {/* Right Status / Alert Slot (Interactive mode) */}
        {isInteractive && (
          <div className="shrink-0 flex items-center">
            {effectiveStatus === 'missing' && canCreateAlert && onCreateAlert && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCreateAlert();
                }}
                aria-label={tSlot('createAlert')}
                title={tSlot('createAlert')}
                className={cn(
                  'w-7 h-7 flex items-center justify-center rounded-lg border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold',
                  inMarketplace
                    ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 hover:bg-gold hover:text-black hover:border-black'
                    : 'bg-stone-50 dark:bg-slate-800 border-stone-200 dark:border-slate-700 text-stone-500 dark:text-slate-300 hover:bg-gold hover:text-black hover:border-black'
                )}
              >
                <BellPlus className="w-3.5 h-3.5" />
              </button>
            )}

            {effectiveStatus === 'owned' && (
              <span
                aria-label={tSlot('owned')}
                className="w-6 h-6 rounded-full bg-emerald-100 dark:bg-emerald-950 border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 flex items-center justify-center"
              >
                <Check className="w-3.5 h-3.5" strokeWidth={3} />
              </span>
            )}

            {effectiveStatus === 'duplicate' && (
              <span
                aria-label={`${tSlot('duplicate')} ×${displayCount}`}
                className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-gold text-black border border-black/85 font-mono text-[11px] font-black leading-none shadow-2xs tabular-nums"
              >
                ×{displayCount}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Center Portrait 3:4 Sticker Well */}
      {effectiveStatus === 'missing' &&
        (isInteractive && onStatusClick ? (
          <button
            type="button"
            onClick={onStatusClick}
            disabled={updating}
            aria-label={`${displayName} — ${tSlot('missing')}`}
            className={cn(
              'relative aspect-[3/4] w-full min-w-0 rounded-lg p-2 sm:p-2.5 flex flex-col items-center justify-between gap-1 select-none border-[1.5px] border-dashed transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold disabled:opacity-60',
              isSpecial
                ? 'sticker-well-foil border-[var(--album-foil-border)] hover:border-purple-500'
                : 'sticker-well-empty border-[var(--album-well-border)] hover:border-gold'
            )}
          >
            {emptyWellInner}
          </button>
        ) : (
          <div
            className={cn(
              'relative aspect-[3/4] w-full min-w-0 rounded-lg p-2 sm:p-2.5 flex flex-col items-center justify-between gap-1 select-none border-[1.5px] border-dashed',
              isSpecial
                ? 'sticker-well-foil border-[var(--album-foil-border)]'
                : 'sticker-well-empty border-[var(--album-well-border)]'
            )}
          >
            {emptyWellInner}
          </div>
        ))}

      {effectiveStatus === 'owned' && (
        <div className="relative aspect-[3/4] w-full p-1 select-none">
          {/* Printed frame peeking around pasted sticker */}
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-lg border border-dashed border-emerald-300/75 dark:border-emerald-800/75 bg-emerald-50/40 dark:bg-emerald-950/20"
          />
          <button
            type="button"
            onClick={onStatusClick}
            disabled={updating || !onStatusClick}
            aria-label={`${displayName} — ${tSlot('owned')}`}
            className="relative z-10 w-full h-full rounded-[7px] bg-white dark:bg-slate-800 p-[4px] shadow-[0_3px_10px_rgba(16,185,129,0.22),0_1px_2px_rgba(0,0,0,0.12)] ring-1 ring-black/10 dark:ring-white/15 transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold disabled:opacity-60 text-left block"
          >
            <PastedStickerArtwork
              slotNumber={slot.slot_number}
              slotVariant={slot.slot_variant}
              isSpecial={isSpecial}
              stampText={tSpread('ownedStamp')}
              stickerWord={stickerWord}
              specialWord={specialWord}
              accentTag={primaryAccentPill?.value ?? null}
              variant="owned"
            />
          </button>
        </div>
      )}

      {effectiveStatus === 'duplicate' && (
        <div className="relative aspect-[3/4] w-full p-1.5 select-none">
          {/* Fanned Backing Duplicate Card peeking underneath */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-1.5 rounded-[7px] bg-gradient-to-br from-yellow-200 via-gold to-amber-500 p-[3px] shadow-sm ring-1 ring-amber-700/35 rotate-[4.5deg] translate-x-1 -translate-y-0.5 transition-transform duration-200 group-hover/card:rotate-[6deg] group-hover/card:translate-x-1.5"
          >
            <div className="w-full h-full rounded-[4px] bg-gradient-to-br from-amber-200/85 via-gold to-amber-400 border border-white/50" />
          </div>

          {/* Front Pasted Sticker */}
          <button
            type="button"
            onClick={onStatusClick}
            disabled={updating || !onStatusClick}
            aria-label={`${displayName} — ${tSlot('duplicate')} ×${displayCount}`}
            className="relative z-10 w-full h-full rounded-[7px] bg-white dark:bg-slate-800 p-[4px] -rotate-[1.2deg] shadow-[0_4px_12px_rgba(234,179,8,0.26),0_1px_3px_rgba(0,0,0,0.16)] ring-1 ring-black/15 dark:ring-white/15 transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold disabled:opacity-60 text-left block"
          >
            <PastedStickerArtwork
              slotNumber={slot.slot_number}
              slotVariant={slot.slot_variant}
              isSpecial={isSpecial}
              stampText={tSpread('dupesStamp', { count: spareCount })}
              stickerWord={stickerWord}
              specialWord={specialWord}
              accentTag={primaryAccentPill?.value ?? null}
              variant="duplicate"
            />
          </button>
        </div>
      )}

      {/* Printed Caption & Metadata Area */}
      <div className="mt-2 flex-1 flex flex-col">
        <p
          title={displayName}
          className="text-xs sm:text-[13px] font-extrabold text-gray-900 dark:text-white leading-snug line-clamp-2 min-h-[2rem] break-words"
        >
          {displayName}
        </p>

        {/* When pasted (owned/duplicate), the empty well is covered — keep attributes visible below title */}
        {effectiveStatus !== 'missing' && hasMetadataPills && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            {metadataPills.map((pill) => (
              <span
                key={pill.key}
                title={pill.label ? `${pill.label}: ${pill.value}` : pill.value}
                className={cn(
                  'inline-block max-w-full rounded-md px-1.5 py-0.5 text-[10px] leading-tight break-words [overflow-wrap:anywhere] border',
                  pill.tone === 'gold'
                    ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300/80 dark:border-amber-700/70 text-amber-900 dark:text-amber-200'
                    : pill.tone === 'purple'
                      ? 'bg-purple-50 dark:bg-purple-950/60 border-purple-200 dark:border-purple-700/70 text-purple-800 dark:text-purple-200'
                      : 'bg-stone-100 dark:bg-slate-800 border-stone-200/90 dark:border-slate-700 text-stone-700 dark:text-slate-200'
                )}
              >
                {pill.isCheckboxTrue && (
                  <Sparkles className="inline-block align-[-1px] w-2.5 h-2.5 mr-0.5 text-purple-600 dark:text-purple-300" />
                )}
                {pill.label && (
                  <span className="font-medium opacity-75">{pill.label}: </span>
                )}
                <span className="font-semibold">{pill.value}</span>
              </span>
            ))}
          </div>
        )}

        {/* Interactive Footer Actions */}
        {isInteractive && (
          <div className="mt-auto pt-2.5 space-y-1.5">
            {/* MISSING STATE */}
            {effectiveStatus === 'missing' && (
              <>
                {(inMarketplace || hasUsersWithDupe) && (
                  <div className="flex flex-wrap gap-1.5">
                    {inMarketplace && (
                      <Link
                        href={marketplaceHref}
                        className="flex-1 min-w-[74px] inline-flex items-center justify-center gap-1 rounded-lg bg-amber-50 dark:bg-gold/15 border border-amber-300 dark:border-gold/40 px-1.5 py-1 text-[10px] font-bold text-amber-800 dark:text-gold hover:bg-gold/25 transition-colors"
                        title={tSlot('inMarketplace')}
                      >
                        <ShoppingBag className="w-3 h-3 shrink-0" />
                        <span className="truncate">{tSpread('inMarketplaceShort')}</span>
                      </Link>
                    )}
                    {hasUsersWithDupe && (
                      <button
                        type="button"
                        onClick={onOpenTradeDrawer}
                        title={tSlot('usersWithDupe')}
                        className="flex-1 min-w-[74px] inline-flex items-center justify-center gap-1 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/70 px-1.5 py-1 text-[10px] font-bold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors cursor-pointer"
                      >
                        <Users className="w-3 h-3 shrink-0" />
                        <span className="truncate">{tSpread('usersWithDupeShort')}</span>
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={onStatusClick}
                  disabled={updating}
                  className="w-full py-1.5 px-2.5 rounded-lg text-[11px] sm:text-xs font-bold border border-stone-300 dark:border-slate-700 bg-stone-50 dark:bg-slate-800/90 text-stone-600 dark:text-slate-300 hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-300 transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Circle className="w-3 h-3 opacity-60 shrink-0" />
                  <span>{tSlot('missing')}</span>
                </button>
              </>
            )}

            {/* OWNED STATE */}
            {effectiveStatus === 'owned' && (
              <>
                <button
                  type="button"
                  onClick={onStatusClick}
                  disabled={updating}
                  className="w-full py-1.5 px-2.5 rounded-lg text-[11px] sm:text-xs font-extrabold bg-emerald-100 dark:bg-emerald-950/75 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-200/80 dark:hover:bg-emerald-900/75 transition-colors flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.75} />
                  <span>{tSlot('owned')}</span>
                </button>

                <div className="flex items-center justify-between rounded-lg p-0.5 bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => onCountChange?.(-1)}
                    disabled={updating}
                    aria-label="Disminuir cantidad"
                    className="w-7 h-7 flex items-center justify-center rounded-md text-stone-500 hover:text-gray-950 dark:text-slate-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-slate-800 active:scale-90 transition-all cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
                  >
                    <Minus className="w-3.5 h-3.5" strokeWidth={3} />
                  </button>
                  <span className="font-mono text-xs sm:text-sm font-extrabold text-gray-900 dark:text-white px-2 tabular-nums">
                    1
                  </span>
                  <button
                    type="button"
                    onClick={() => onCountChange?.(1)}
                    disabled={updating}
                    aria-label="Aumentar cantidad"
                    className="w-7 h-7 flex items-center justify-center rounded-md text-stone-500 hover:text-gray-950 dark:text-slate-400 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-slate-800 active:scale-90 transition-all cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={3} />
                  </button>
                </div>

                {listing && (
                  <Link
                    href={`/marketplace/${listing.id}`}
                    className="w-full rounded-lg py-1.5 px-2 text-[10px] sm:text-[11px] font-extrabold bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors flex items-center justify-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    <span className="truncate">{tSpread('viewListing')}</span>
                  </Link>
                )}
              </>
            )}

            {/* DUPLICATE STATE */}
            {effectiveStatus === 'duplicate' && (
              <>
                <div className="flex items-center justify-between rounded-lg p-0.5 bg-white dark:bg-slate-900 border border-amber-300/85 dark:border-amber-700/75 shadow-2xs">
                  <button
                    type="button"
                    onClick={() => onCountChange?.(-1)}
                    disabled={updating}
                    aria-label="Disminuir cantidad"
                    className="w-7 h-7 flex items-center justify-center rounded-md text-stone-600 hover:text-gray-950 dark:text-slate-300 dark:hover:text-white hover:bg-amber-50 dark:hover:bg-slate-800 active:scale-90 transition-all cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
                  >
                    <Minus className="w-3.5 h-3.5" strokeWidth={3} />
                  </button>
                  <span className="font-mono text-xs sm:text-sm font-black text-gray-900 dark:text-white px-2 tabular-nums">
                    {displayCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => onCountChange?.(1)}
                    disabled={updating}
                    aria-label="Aumentar cantidad"
                    className="w-7 h-7 flex items-center justify-center rounded-md text-stone-600 hover:text-gray-950 dark:text-slate-300 dark:hover:text-white hover:bg-amber-50 dark:hover:bg-slate-800 active:scale-90 transition-all cursor-pointer disabled:opacity-30 disabled:pointer-events-none"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={3} />
                  </button>
                </div>

                {listing ? (
                  <Link
                    href={`/marketplace/${listing.id}`}
                    className="w-full rounded-lg py-1.5 px-2 text-[10px] sm:text-[11px] font-extrabold bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors flex items-center justify-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    <span className="truncate">{tSpread('viewListing')}</span>
                  </Link>
                ) : listingsLoading ? (
                  <div className="w-full h-8 bg-stone-100 dark:bg-slate-800 animate-pulse rounded-lg" />
                ) : copyId && displayCount >= 2 ? (
                  <Link
                    href={`/mis-plantillas/${copyId}/publicar/${slot.id}`}
                    className="w-full rounded-lg py-1.5 px-2 text-[10px] sm:text-[11px] font-black uppercase tracking-wide bg-gold hover:bg-gold-light text-black border-2 border-black shadow-[0_2px_0_#111827] active:translate-y-[1px] active:shadow-none transition-all flex items-center justify-center gap-1"
                  >
                    <Upload className="w-3 h-3 shrink-0" strokeWidth={2.5} />
                    <span className="truncate">{tSpread('publishDupe')}</span>
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled
                    title={tSlot('createListingTitle')}
                    className="w-full bg-stone-100 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 text-stone-400 dark:text-slate-500 rounded-lg py-1.5 px-2 text-[10px] font-medium flex items-center justify-center gap-1 cursor-not-allowed"
                  >
                    <Upload className="w-3 h-3 shrink-0" />
                    <span className="truncate">{tSpread('publishDupe')}</span>
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Updating Overlay */}
      {updating && (
        <div
          aria-live="polite"
          className="absolute inset-0 rounded-xl bg-white/65 dark:bg-slate-900/70 backdrop-blur-[1px] flex items-center justify-center z-20"
        >
          <div className="animate-spin h-5 w-5 border-2 border-gold border-r-transparent rounded-full" />
        </div>
      )}
    </article>
  );
}
