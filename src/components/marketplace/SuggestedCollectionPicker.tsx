'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Library,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useSupabaseClient } from '@/components/providers/SupabaseProvider';
import { useProfileCompletion } from '@/components/providers/ProfileCompletionProvider';
import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import { cn } from '@/lib/utils';
import { isTemplateCategory, type TemplateCategory } from '@/types/v1.6.0';

export interface SelectedCollectionOption {
  template_id: number;
  copy_id?: number;
  title: string;
  image_url?: string | null;
  category?: TemplateCategory | null;
  is_featured?: boolean;
}

export interface UserAlbumCopyOption {
  copy_id: number;
  template_id: number;
  title: string;
  image_url?: string | null;
}

interface PublicTemplateSuggestion {
  id: number;
  title: string;
  image_url: string | null;
  category?: string | null;
  is_featured?: boolean | null;
}

interface SuggestedCollectionPickerProps {
  id?: string;
  value: string;
  selectedTemplate: SelectedCollectionOption | null;
  userCopies: UserAlbumCopyOption[];
  onValueChange: (value: string) => void;
  onSelectCollection: (option: SelectedCollectionOption) => void;
  onClearSelection: () => void;
  placeholder?: string;
}

const WORLD_BADGE_CLASSES: Record<TemplateCategory, string> = {
  football: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  pokemon: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  kiosco: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
  tcg: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800',
  sports: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800',
};

function CoverThumb({ imageUrl, title }: { imageUrl?: string | null; title: string }) {
  const [failed, setFailed] = useState(false);

  if (!imageUrl || failed) {
    return (
      <div className="w-8 h-10 rounded-md border border-gray-200 dark:border-gray-700 bg-gradient-to-br from-amber-50 to-orange-50 dark:from-gray-800 dark:to-gray-900 flex items-center justify-center shrink-0">
        <Library className="h-4 w-4 text-amber-500/80" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="w-8 h-10 rounded-md overflow-hidden border border-gray-200 dark:border-gray-700 bg-gradient-to-br from-amber-50 to-orange-50 dark:from-gray-800 dark:to-gray-900 flex items-center justify-center shrink-0">
      {/* Plain img safely handles Supabase Storage URLs and legacy data URIs */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={imageUrl}
        alt={title}
        loading="lazy"
        onError={() => setFailed(true)}
        className="w-full h-full object-contain"
      />
    </div>
  );
}

/**
 * Optional searchable suggestion picker for `/marketplace/create`.
 *
 * - Suggests user's own album copies first, then matching official/popular public templates
 *   from `list_public_templates`, each showing cover thumbnail + title + world badge.
 * - Never blocks free-text input: typing an unlisted/niche collection name and skipping
 *   selection submits cleanly with `template_id = null`.
 */
export function SuggestedCollectionPicker({
  id = 'collection_name',
  value,
  selectedTemplate,
  userCopies,
  onValueChange,
  onSelectCollection,
  onClearSelection,
  placeholder,
}: SuggestedCollectionPickerProps) {
  const supabase = useSupabaseClient();
  const { profile } = useProfileCompletion();
  const { enabled: multiCountryEnabled } = useFeatureFlag('multi_country');
  const countryCode = multiCountryEnabled ? (profile?.country_code ?? 'ES') : null;

  const tCreate = useTranslations('createListing');
  const tCategories = useTranslations('templates.categories');

  const [open, setOpen] = useState(false);
  const [debouncedQuery, setDebouncedQuery] = useState(value);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(value);
    }, 200);
    return () => clearTimeout(timer);
  }, [value]);

  // Close dropdown on click/touch outside or Escape key
  useEffect(() => {
    if (!open) return;

    const handleOutside = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const normalizedSearch = debouncedQuery.trim();

  const { data: publicTemplates = [], isFetching: loadingPublic } = useQuery<PublicTemplateSuggestion[]>({
    queryKey: ['suggestedCollections', normalizedSearch.toLowerCase(), countryCode ?? 'all'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('list_public_templates', {
        p_limit: 20,
        p_offset: 0,
        p_search: normalizedSearch || undefined,
        p_sort_by: 'popular',
        p_country_code: countryCode ?? undefined,
        p_is_featured: undefined,
      });

      if (error) throw error;
      return (data || []) as PublicTemplateSuggestion[];
    },
    enabled: open,
    staleTime: 60 * 1000,
    placeholderData: (prev) => prev,
  });

  // Index public templates by id to enrich user's own copies with category/is_featured/cover
  const publicById = useMemo(() => {
    const map = new Map<number, PublicTemplateSuggestion>();
    for (const tpl of publicTemplates) {
      map.set(tpl.id, tpl);
    }
    return map;
  }, [publicTemplates]);

  const queryLower = value.trim().toLowerCase();

  // Group 1: User's own album copies matching the current input
  const matchingUserCopies = useMemo<SelectedCollectionOption[]>(() => {
    const filtered = queryLower
      ? userCopies.filter((c) => c.title.toLowerCase().includes(queryLower))
      : userCopies;

    return filtered.map((copy) => {
      const pub = publicById.get(copy.template_id);
      const cat = pub?.category && isTemplateCategory(pub.category) ? pub.category : null;
      return {
        template_id: copy.template_id,
        copy_id: copy.copy_id,
        title: copy.title,
        image_url: copy.image_url || pub?.image_url || null,
        category: cat,
        is_featured: Boolean(pub?.is_featured),
      };
    });
  }, [userCopies, queryLower, publicById]);

  const userCopyTemplateIds = useMemo(
    () => new Set(userCopies.map((c) => c.template_id)),
    [userCopies]
  );

  // Group 2: Public catalog suggestions (excluding templates already in user's own copies),
  // prioritizing official/featured templates first, then popularity order from RPC.
  const matchingCatalogTemplates = useMemo<SelectedCollectionOption[]>(() => {
    const deduped = publicTemplates.filter((tpl) => !userCopyTemplateIds.has(tpl.id));
    const sorted = [...deduped].sort((a, b) => {
      const aFeatured = a.is_featured ? 1 : 0;
      const bFeatured = b.is_featured ? 1 : 0;
      return bFeatured - aFeatured;
    });

    return sorted.map((tpl) => ({
      template_id: tpl.id,
      title: tpl.title,
      image_url: tpl.image_url,
      category: tpl.category && isTemplateCategory(tpl.category) ? tpl.category : null,
      is_featured: Boolean(tpl.is_featured),
    }));
  }, [publicTemplates, userCopyTemplateIds]);

  const hasExactMatch = useMemo(() => {
    if (!queryLower) return false;
    return (
      matchingUserCopies.some((c) => c.title.trim().toLowerCase() === queryLower) ||
      matchingCatalogTemplates.some((c) => c.title.trim().toLowerCase() === queryLower)
    );
  }, [queryLower, matchingUserCopies, matchingCatalogTemplates]);

  const handleInputChange = (nextValue: string) => {
    onValueChange(nextValue);
    setOpen(true);

    // Never leave a stale template_id linked if the user modifies the text to something else
    if (
      selectedTemplate &&
      nextValue.trim().toLowerCase() !== selectedTemplate.title.trim().toLowerCase()
    ) {
      onClearSelection();
    }
  };

  const handlePick = (option: SelectedCollectionOption) => {
    onSelectCollection(option);
    setOpen(false);
  };

  const handleClearInput = () => {
    onValueChange('');
    if (selectedTemplate) {
      onClearSelection();
    }
    inputRef.current?.focus();
  };

  const renderSuggestionItem = (option: SelectedCollectionOption, isOwned: boolean) => {
    const isSelected = selectedTemplate?.template_id === option.template_id;

    return (
      <button
        key={`${isOwned ? 'copy' : 'pub'}-${option.template_id}`}
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => handlePick(option)}
        className={cn(
          'w-full flex items-center gap-3 px-3 py-2 text-left transition-colors cursor-pointer',
          isSelected
            ? 'bg-gold/15 dark:bg-gold/15'
            : 'hover:bg-gray-50 dark:hover:bg-gray-800/80'
        )}
      >
        <CoverThumb imageUrl={option.image_url} title={option.title} />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">
            {option.title}
          </p>
          <div className="flex items-center flex-wrap gap-1.5 mt-0.5">
            {isOwned && (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800">
                {tCreate('collectionPicker.inYourAlbum')}
              </span>
            )}
            {option.is_featured && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-gold/25 text-black dark:text-gold border border-gold/60">
                <ShieldCheck className="h-2.5 w-2.5" aria-hidden="true" />
                {tCreate('collectionPicker.official')}
              </span>
            )}
            {option.category && (
              <span
                className={cn(
                  'inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border',
                  WORLD_BADGE_CLASSES[option.category]
                )}
              >
                {tCategories(option.category)}
              </span>
            )}
          </div>
        </div>
        {isSelected && (
          <Check className="h-4 w-4 text-black dark:text-gold shrink-0" aria-hidden="true" />
        )}
      </button>
    );
  };

  return (
    <div ref={containerRef} className="relative space-y-2">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Input
            ref={inputRef}
            id={id}
            value={value}
            autoComplete="off"
            onFocus={() => setOpen(true)}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder={placeholder || tCreate('collectionPlaceholder')}
            className={cn(
              'bg-white border-2 border-black text-gray-900 w-full',
              value ? 'pr-9' : ''
            )}
            aria-expanded={open}
            aria-autocomplete="list"
          />
          {value && (
            <button
              type="button"
              onClick={handleClearInput}
              aria-label={tCreate('collectionPicker.clearInput')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 p-0.5 rounded cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <Button
          type="button"
          onClick={() => {
            const next = !open;
            setOpen(next);
            if (next) inputRef.current?.focus();
          }}
          className={cn(
            'bg-white hover:bg-gray-100 text-gray-900 border-2 border-black shrink-0 px-3 gap-1',
            open && 'bg-gold/15'
          )}
          title={tCreate('collectionPicker.browseTooltip')}
          aria-label={tCreate('collectionPicker.browseTooltip')}
        >
          <Library className="h-4 w-4" />
          <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-180')} />
        </Button>
      </div>

      {/* Linked collection pill (when user selected a catalog collection) */}
      {selectedTemplate && (
        <div className="flex items-center justify-between gap-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            <span className="text-emerald-900 dark:text-emerald-100 truncate">
              {tCreate('collectionPicker.linkedLabel')}: <strong>{selectedTemplate.title}</strong>
            </span>
            {selectedTemplate.category && (
              <span
                className={cn(
                  'hidden sm:inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border shrink-0',
                  WORLD_BADGE_CLASSES[selectedTemplate.category]
                )}
              >
                {tCategories(selectedTemplate.category)}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClearSelection}
            className="text-emerald-700 dark:text-emerald-300 hover:text-red-600 dark:hover:text-red-400 font-semibold shrink-0 cursor-pointer"
          >
            {tCreate('unlink')}
          </button>
        </div>
      )}

      {/* Searchable suggestions popover */}
      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 top-[calc(2.5rem+0.35rem)] z-40 bg-white dark:bg-gray-900 border-2 border-black dark:border-gray-700 rounded-xl shadow-xl overflow-hidden"
        >
          <div className="max-h-72 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800">
            {/* Group 1: User's own albums */}
            {matchingUserCopies.length > 0 && (
              <div>
                <div className="px-3 py-1.5 bg-gray-50 dark:bg-gray-800/70 text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  {tCreate('collectionPicker.myAlbumsGroup')}
                </div>
                <div className="divide-y divide-gray-100 dark:divide-gray-800">
                  {matchingUserCopies.map((opt) => renderSuggestionItem(opt, true))}
                </div>
              </div>
            )}

            {/* Group 2: Public catalog suggestions */}
            <div>
              <div className="px-3 py-1.5 bg-gray-50 dark:bg-gray-800/70 text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 flex items-center justify-between">
                <span>{tCreate('collectionPicker.catalogGroup')}</span>
                {loadingPublic && <Loader2 className="h-3 w-3 animate-spin text-gold" />}
              </div>
              {matchingCatalogTemplates.length > 0 ? (
                <div className="divide-y divide-gray-100 dark:divide-gray-800">
                  {matchingCatalogTemplates.map((opt) => renderSuggestionItem(opt, false))}
                </div>
              ) : !loadingPublic && matchingUserCopies.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-gray-500 dark:text-gray-400">
                  {value.trim()
                    ? tCreate('collectionPicker.noCatalogMatch', { query: value.trim() })
                    : tCreate('collectionPicker.emptyCatalog')}
                </div>
              ) : null}
            </div>
          </div>

          {/* Free-text escape hatch — picking a catalog collection is strictly optional */}
          <div className="border-t border-gray-200 dark:border-gray-700 bg-gray-50/90 dark:bg-gray-800/90 px-3 py-2 flex items-center justify-between gap-2">
            {value.trim() && !hasExactMatch ? (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  if (selectedTemplate) onClearSelection();
                  setOpen(false);
                }}
                className="flex-1 flex items-center gap-1.5 text-left text-xs font-semibold text-gray-800 dark:text-gray-200 hover:text-black dark:hover:text-gold truncate cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-gold shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {tCreate('collectionPicker.useFreeText', { query: value.trim() })}
                </span>
              </button>
            ) : (
              <span className="text-[11px] text-gray-500 dark:text-gray-400">
                {tCreate('collectionPicker.freeTextHint')}
              </span>
            )}
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setOpen(false)}
              className="text-xs font-semibold text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-white shrink-0 cursor-pointer"
            >
              {tCreate('termsClose')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
