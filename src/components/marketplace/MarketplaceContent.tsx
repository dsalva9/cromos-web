'use client';

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { useListings } from '@/hooks/marketplace/useListings';
import { useMissingSlotBySearch } from '@/hooks/marketplace/useMissingSlotBySearch';
import { ListingCard } from '@/components/marketplace/ListingCard';
import { SearchBar } from '@/components/marketplace/SearchBar';
import { CollectionFilter } from '@/components/marketplace/CollectionFilter';
import { TemplateFilterChip } from '@/components/marketplace/TemplateFilterChip';
import { Button } from '@/components/ui/button';
import { Plus, List, MapPin, Clock, Filter, Package, Lightbulb, Bell, BellPlus, ChevronRight, Users, Search, CalendarDays } from 'lucide-react';
import { SlotTradeDrawer } from '@/components/templates/SlotTradeDrawer';
import { cn } from '@/lib/utils';
import Link from '@/components/ui/link';
import { ContextualTip } from '@/components/ui/ContextualTip';
import { useUser } from '@/components/providers/SupabaseProvider';
import { ListingCardSkeleton } from '@/components/skeletons/ListingCardSkeleton';
import { EmptyState } from '@/components/ui/empty-state';
import { Listing } from '@/types/v1.6.0';
import { AnimatedList } from '@/components/ui/AnimatedList';
import { SponsoredCard } from '@/components/marketplace/SponsoredCard';
import type { AffiliateLink } from '@/types/affiliates';
import { fetchMarketplaceAffiliates } from '@/lib/marketplace/affiliates';
import { InstallAppBanner } from '@/components/pwa/InstallAppBanner';
import { AndroidInstallFullscreenModal } from '@/components/pwa/AndroidInstallFullscreenModal';
import { useTranslations } from 'next-intl';
import { useInterstitialAd } from '@/components/ads/InterstitialAdProvider';
import { logger } from '@/lib/logger';

interface MarketplaceContentProps {
    initialListings: Listing[];
    initialUserPostcode: string | null;
}

export function MarketplaceContent({ initialListings, initialUserPostcode }: MarketplaceContentProps) {
    const t = useTranslations('marketplace.index');
    const ts = useTranslations('marketplace.sponsored');
    const { user } = useUser();
    const { maybeShowInterstitial } = useInterstitialAd();
    const searchParams = useSearchParams();

    const [searchQuery, setSearchQuery] = useState(() => searchParams.get('search') || '');
    const [sortByDistance, setSortByDistance] = useState(false);
    const [selectedCollectionIds, setSelectedCollectionIds] = useState<number[]>(() => {
        const cp = searchParams.get('collection');
        if (cp) {
            const parsed = parseInt(cp, 10);
            return !isNaN(parsed) ? [parsed] : [];
        }
        return [];
    });
    const [selectedSlotId, setSelectedSlotId] = useState<number | null>(() => {
        const sp = searchParams.get('slot_id');
        if (sp) {
            const parsed = parseInt(sp, 10);
            return !isNaN(parsed) ? parsed : null;
        }
        return null;
    });
    const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(() => {
        // When slot_id is present (coming from a missing album slot), keep template_id as drawer context only
        if (searchParams.get('slot_id')) return null;
        const tp = searchParams.get('template_id');
        if (tp) {
            const parsed = parseInt(tp, 10);
            return !isNaN(parsed) && parsed > 0 ? parsed : null;
        }
        return null;
    });
    const [activeTemplateTitle, setActiveTemplateTitle] = useState<string | null>(null);
    const [showFilters, setShowFilters] = useState(() => Boolean(searchParams.get('collection')));
    const [slotTradeDrawerOpen, setSlotTradeDrawerOpen] = useState(false);
    const [searchBarExpanded, setSearchBarExpanded] = useState(false);
    const controlsBarRef = useRef<HTMLDivElement>(null);
    const [listingTypeFilter, setListingTypeFilter] = useState<'all' | 'cromo' | 'pack'>('all');
    const [maxAgeDays, setMaxAgeDays] = useState<number | null>(null);
    const [isHeaderHidden, setIsHeaderHidden] = useState(false);
    const isFirstUrlSync = useRef(true);

    const [bannerAffiliate, setBannerAffiliate] = useState<AffiliateLink | null>(null);
    const [card1Affiliate, setCard1Affiliate] = useState<AffiliateLink | null>(null);
    const [card2Affiliate, setCard2Affiliate] = useState<AffiliateLink | null>(null);

    useEffect(() => {
        const loadAffiliates = async () => {
            const result = await fetchMarketplaceAffiliates();
            setBannerAffiliate(result.banner);
            setCard1Affiliate(result.card_1);
            setCard2Affiliate(result.card_2);
        };
        loadAffiliates();
    }, []);

    const [hasRestored, setHasRestored] = useState(false);
    const scrollRestoredRef = useRef(false);
    const [restoredLimit, setRestoredLimit] = useState(18);

    // 1. Restore state on mount
    useEffect(() => {
        if (typeof window === 'undefined') return;

        const referrer = document.referrer;
        let isComingFromSubpage = false;
        try {
            if (referrer) {
                const referrerUrl = new URL(referrer);
                const pathSegments = referrerUrl.pathname.split('/').filter(Boolean);
                const marketplaceIdx = pathSegments.indexOf('marketplace');
                if (marketplaceIdx !== -1 && pathSegments.length > marketplaceIdx + 1) {
                    isComingFromSubpage = true;
                }
            }
        } catch (e) {
            logger.error('Error parsing referrer:', e);
        }

        const navigationEntries = performance.getEntriesByType('navigation');
        const isBackForward = navigationEntries.length > 0 && 
            (navigationEntries[0] as PerformanceNavigationTiming).type === 'back_forward';

        const initialUrlParams = new URLSearchParams(window.location.search);
        const hasUrlParams = Boolean(
            initialUrlParams.get('search') ||
            initialUrlParams.get('collection') ||
            initialUrlParams.get('slot_id') ||
            initialUrlParams.get('template_id')
        );

        if ((isComingFromSubpage || isBackForward) && !hasUrlParams) {
            // Restore filters from sessionStorage
            const savedSearch = sessionStorage.getItem('marketplace_searchQuery');
            if (savedSearch !== null) setSearchQuery(savedSearch);

            const savedSort = sessionStorage.getItem('marketplace_sortByDistance');
            if (savedSort !== null) setSortByDistance(savedSort === 'true');

            const savedCollections = sessionStorage.getItem('marketplace_selectedCollectionIds');
            if (savedCollections) {
                try {
                    setSelectedCollectionIds(JSON.parse(savedCollections));
                } catch (e) {
                    logger.error('Error parsing saved collections:', e);
                }
            }

            const savedShowFilters = sessionStorage.getItem('marketplace_showFilters');
            if (savedShowFilters !== null) setShowFilters(savedShowFilters === 'true');

            const savedTypeFilter = sessionStorage.getItem('marketplace_listingTypeFilter');
            if (savedTypeFilter === 'all' || savedTypeFilter === 'cromo' || savedTypeFilter === 'pack') {
                setListingTypeFilter(savedTypeFilter);
            }

            const savedMaxAge = sessionStorage.getItem('marketplace_maxAgeDays');
            if (savedMaxAge !== null) setMaxAgeDays(savedMaxAge === 'null' ? null : parseInt(savedMaxAge, 10));

            // Restore pagination limit to fetch all loaded items at once
            const savedCount = sessionStorage.getItem('marketplace_loaded_count');
            if (savedCount) {
                const count = parseInt(savedCount, 10);
                if (count > 18) {
                    setRestoredLimit(count);
                }
            }
        } else if (!hasUrlParams) {
            // Fresh visit: clear saved state to start clean
            sessionStorage.removeItem('marketplace_searchQuery');
            sessionStorage.removeItem('marketplace_sortByDistance');
            sessionStorage.removeItem('marketplace_selectedCollectionIds');
            sessionStorage.removeItem('marketplace_showFilters');
            sessionStorage.removeItem('marketplace_listingTypeFilter');
            sessionStorage.removeItem('marketplace_maxAgeDays');
            sessionStorage.removeItem('marketplace_scroll_position');
            sessionStorage.removeItem('marketplace_loaded_count');
        }

        setHasRestored(true);
    }, []);

    // 2. Persist state changes
    useEffect(() => {
        if (typeof window === 'undefined' || !hasRestored) return;

        sessionStorage.setItem('marketplace_searchQuery', searchQuery);
        sessionStorage.setItem('marketplace_sortByDistance', String(sortByDistance));
        sessionStorage.setItem('marketplace_selectedCollectionIds', JSON.stringify(selectedCollectionIds));
        sessionStorage.setItem('marketplace_showFilters', String(showFilters));
        sessionStorage.setItem('marketplace_listingTypeFilter', listingTypeFilter);
        sessionStorage.setItem('marketplace_maxAgeDays', String(maxAgeDays));
    }, [searchQuery, sortByDistance, selectedCollectionIds, showFilters, listingTypeFilter, maxAgeDays, hasRestored]);

    // Auto-apply filters on dynamic URL changes after mount
    useEffect(() => {
        if (isFirstUrlSync.current) {
            isFirstUrlSync.current = false;
            return;
        }
        const collectionParam = searchParams.get('collection');
        if (collectionParam) {
            const collectionId = parseInt(collectionParam);
            if (!isNaN(collectionId)) {
                setSelectedCollectionIds([collectionId]);
                setShowFilters(true);
            }
        }
        const searchParam = searchParams.get('search');
        if (searchParam !== null) {
            setSearchQuery(searchParam);
        }
        const slotIdParam = searchParams.get('slot_id');
        if (slotIdParam) {
            const slotId = parseInt(slotIdParam);
            if (!isNaN(slotId)) {
                setSelectedSlotId(slotId);
            }
            setSelectedTemplateId(null);
        } else {
            setSelectedSlotId(null);
            const templateIdParam = searchParams.get('template_id');
            if (templateIdParam) {
                const parsedTemplateId = parseInt(templateIdParam, 10);
                setSelectedTemplateId(!isNaN(parsedTemplateId) && parsedTemplateId > 0 ? parsedTemplateId : null);
            } else {
                setSelectedTemplateId(null);
                setActiveTemplateTitle(null);
            }
        }
    }, [searchParams]);

    // Close mobile search bar expansion when tapping outside the controls bar
    useEffect(() => {
        if (!searchBarExpanded) return;
        const handleClickOutside = (e: MouseEvent | TouchEvent) => {
            if (controlsBarRef.current && !controlsBarRef.current.contains(e.target as Node)) {
                setSearchBarExpanded(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('touchstart', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('touchstart', handleClickOutside);
        };
    }, [searchBarExpanded]);

    const handleSearchFocus = useCallback(() => {
        setSearchBarExpanded(true);
        setIsHeaderHidden(false); // Force show header on focus
    }, []);

    const handleSearchBlur = useCallback(() => {
        // Delay to allow button clicks to register before collapsing
        setTimeout(() => {
            if (controlsBarRef.current?.contains(document.activeElement)) return;
            setSearchBarExpanded(false);
        }, 150);
    }, []);

    // We use initialUserPostcode from server rendering to avoid a client-side fetch
    const hasPostcode = Boolean(initialUserPostcode);

    const templateIds = useMemo(
        () => (selectedTemplateId ? [selectedTemplateId] : []),
        [selectedTemplateId]
    );

    const handleClearTemplateFilter = useCallback(() => {
        setSelectedTemplateId(null);
        setActiveTemplateTitle(null);
        if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.delete('template_id');
            window.history.replaceState(
                window.history.state,
                '',
                `${url.pathname}${url.search}${url.hash}`
            );
        }
    }, []);

    // Pass server data as initialData - hook will skip initial fetch if filters are at defaults
    const { listings: fetchedListings, loading, error, hasMore, loadMore } = useListings({
        search: searchQuery,
        limit: restoredLimit, // Use our restored dynamic limit!
        sortByDistance: sortByDistance && hasPostcode,
        viewerPostcode: initialUserPostcode,
        collectionIds: selectedCollectionIds,
        templateIds,
        initialData: initialListings,
        listingTypeFilter: listingTypeFilter,
        maxAgeDays: sortByDistance ? maxAgeDays : null,
    });

    // Read slot context from URL — only used for the banner/drawer, NOT for filtering listings
    const urlCopyId = searchParams.get('copy_id') ? parseInt(searchParams.get('copy_id')!, 10) : undefined;
    const urlTemplateId = searchParams.get('template_id') ? parseInt(searchParams.get('template_id')!, 10) : undefined;

    // For direct marketplace searches: look up if the search text matches a missing slot
    const { match: searchSlotMatch } = useMissingSlotBySearch(
        !selectedSlotId && searchQuery ? searchQuery : ''
    );

    // Effective values for banner/drawer — URL params take priority, fallback to search match
    const effectiveSlotId = selectedSlotId || searchSlotMatch?.slot_id || null;
    const effectiveCopyId = urlCopyId || searchSlotMatch?.copy_id || undefined;
    const effectiveTemplateId = urlTemplateId || searchSlotMatch?.template_id || undefined;

    // Simple handlers - hook manages state now
    const handleSearchChange = (value: string) => {
        setSearchQuery(value);
        if (selectedSlotId) setSelectedSlotId(null);
    };

    const handleSortChange = () => {
        if (hasPostcode) {
            setSortByDistance(!sortByDistance);
        }
    };

    const handleCollectionFilterChange = (ids: number[]) => {
        setSelectedCollectionIds(ids);
        if (selectedSlotId) setSelectedSlotId(null);
    };

    const handleTypeFilterChange = (type: 'all' | 'cromo' | 'pack') => {
        setListingTypeFilter(type);
    };

    // Hook now initializes with server data, so just use fetchedListings directly
    const listings = fetchedListings;

    // 2.5. Persist the number of loaded listings
    useEffect(() => {
        if (typeof window === 'undefined' || !hasRestored || listings.length === 0) return;
        sessionStorage.setItem('marketplace_loaded_count', String(listings.length));
    }, [listings.length, hasRestored]);

    // 3. Track scroll position in real-time
    useEffect(() => {
        if (typeof window === 'undefined') return;

        const handleScroll = () => {
            // ONLY track and update scroll position once we have successfully finished restoring it!
            // This prevents initial layout height changes and browser clamping from wiping out the saved position with 0.
            if (hasRestored && scrollRestoredRef.current) {
                sessionStorage.setItem('marketplace_scroll_position', String(window.scrollY));
            }
        };

        window.addEventListener('scroll', handleScroll, { passive: true });
        return () => {
            window.removeEventListener('scroll', handleScroll);
        };
    }, [hasRestored]);

    // 3.5. Smart hide header & search bar on mobile scroll
    useEffect(() => {
        if (typeof window === 'undefined') return;

        let lastScrollY = window.scrollY;

        const handleScroll = () => {
            if (window.innerWidth >= 768) {
                setIsHeaderHidden(false);
                return;
            }

            // Do not hide the header if the search bar is expanded (focused) or if any input/textarea is currently focused
            const isInputFocused = document.activeElement && 
                (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA');
            if (searchBarExpanded || isInputFocused) {
                setIsHeaderHidden(false);
                return;
            }

            const currentScrollY = window.scrollY;
            if (Math.abs(currentScrollY - lastScrollY) < 10) {
                return;
            }

            if (currentScrollY > lastScrollY && currentScrollY > 50) {
                setIsHeaderHidden(true);
            } else if (currentScrollY < lastScrollY) {
                setIsHeaderHidden(false);
            }

            lastScrollY = currentScrollY;
        };

        window.addEventListener('scroll', handleScroll, { passive: true });
        return () => {
            window.removeEventListener('scroll', handleScroll);
        };
    }, [searchBarExpanded]);

    // 4. Restore scroll position once listings are rendered
    useEffect(() => {
        if (typeof window === 'undefined' || !hasRestored || scrollRestoredRef.current) return;

        if (listings.length > 0 || !loading) {
            const savedPosition = sessionStorage.getItem('marketplace_scroll_position');
            if (savedPosition) {
                const targetScrollY = parseInt(savedPosition, 10);
                if (targetScrollY > 0 && listings.length > 0) {
                    let attempts = 0;
                    const maxAttempts = 10; // Try 10 times over 500ms (every 50ms) to ensure layout shifts are settled
                    
                    const restoreInterval = setInterval(() => {
                        window.scrollTo({
                            top: targetScrollY,
                            behavior: 'instant' as ScrollBehavior,
                        });
                        attempts++;
                        
                        if (attempts >= maxAttempts) {
                            clearInterval(restoreInterval);
                            // Enable scroll tracking only after restoration settles down fully
                            scrollRestoredRef.current = true;
                        }
                    }, 50);
                } else {
                    scrollRestoredRef.current = true;
                }
            } else {
                scrollRestoredRef.current = true;
            }
        }
    }, [listings.length, loading, hasRestored]);

    // Loading state logic - show skeletons only when we have no data
    const showSkeletons = !hasRestored || (loading && listings.length === 0);

    const showMobileFilters = searchBarExpanded || searchQuery.trim() !== '' || sortByDistance || showFilters || selectedCollectionIds.length > 0;

    return (
        <div className="text-gray-900 dark:text-white">
            <AndroidInstallFullscreenModal />
            {/* Hero Section */}
            <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
                <div className="container mx-auto px-4 pt-3 pb-1 md:pt-4 md:pb-2 md:py-8">
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                        <div className="flex-1 w-full">
                            <div className="flex items-center justify-between w-full mb-1 md:mb-3">
                                <h1 className="text-3xl md:text-5xl font-black uppercase tracking-tight">
                                    <span className="text-black dark:text-white">
                                        {t('title')}
                                    </span>
                                </h1>
                                {/* Mobile: Mis Anuncios aligned to right at the same level as the title */}
                                {user && (
                                    <Link href="/marketplace/my-listings" className="md:hidden shrink-0">
                                        <div className="h-9 w-9 rounded-md bg-white dark:bg-gray-700 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-600 flex items-center justify-center transition-colors cursor-pointer">
                                            <List className="h-5 w-5" />
                                        </div>
                                    </Link>
                                )}
                            </div>

                            {/* Mobile web install prompt */}
                            <InstallAppBanner />
                            {/* Horizontal Sponsored Book Banner */}
                            {bannerAffiliate && (
                                <div className="mt-2 md:mt-3 max-w-2xl w-full">
                                    <a
                                        href={bannerAffiliate.destination_url}
                                        target="_blank"
                                        rel="noopener sponsored nofollow"
                                        className="flex items-center gap-3 bg-gradient-to-r from-amber-50 to-orange-50/70 dark:from-amber-950/15 dark:to-orange-950/10 border border-amber-200/80 dark:border-amber-900/40 rounded-xl p-2.5 sm:p-3 shadow-sm hover:border-amber-300 dark:hover:border-amber-800 transition-all duration-300 cursor-pointer group"
                                    >
                                        <div className="relative w-10 h-14 sm:w-12 sm:h-16 shrink-0 rounded-md overflow-hidden border border-gray-200/40 dark:border-gray-800 shadow-[2px_2px_0px_0px_rgba(245,158,11,0.15)] bg-white dark:bg-gray-800 flex items-center justify-center p-0.5">
                                            <Image
                                                src={bannerAffiliate.image_url}
                                                alt={bannerAffiliate.title}
                                                fill
                                                className="object-contain p-0.5 transition-transform duration-300 group-hover:scale-105"
                                                sizes="(max-width: 640px) 40px, 48px"
                                            />
                                        </div>
                                        <div className="flex-1 min-w-0 text-left">
                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[8px] font-black bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200/30 uppercase tracking-wider">
                                                    {ts('badge')}
                                                </span>
                                                <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold">
                                                    {'⭐'.repeat(Math.floor(bannerAffiliate.rating))} ({bannerAffiliate.rating})
                                                </span>
                                            </div>
                                            <h4 className="text-xs md:text-sm font-black text-amber-950 dark:text-amber-200 mt-1 truncate">
                                                {bannerAffiliate.title}
                                            </h4>
                                            <p className="text-[10px] md:text-xs text-amber-800/80 dark:text-amber-400/80 mt-0.5 truncate">
                                                {bannerAffiliate.subtitle}
                                            </p>
                                        </div>
                                        <div className="shrink-0 flex items-center justify-center text-[10px] sm:text-xs font-black uppercase text-amber-600 dark:text-amber-400 gap-0.5 bg-amber-100/50 dark:bg-amber-900/30 px-2 py-1 sm:px-3 sm:py-1.5 rounded-lg border border-amber-200/40 dark:border-amber-800/40 group-hover:bg-amber-500 group-hover:text-white group-hover:border-amber-500 transition-all duration-200">
                                            <span className="hidden sm:inline">{bannerAffiliate.cta_text || ts('ctaBook')}</span>
                                            <span className="sm:hidden">{bannerAffiliate.cta_text || 'Amazon'}</span>
                                            <ChevronRight className="w-3.5 h-3.5" />
                                        </div>
                                    </a>
                                </div>
                            )}
                        </div>

                        {user && (
                            <div className="flex gap-2 md:gap-3 w-full md:w-auto shrink-0">
                                {/* Desktop: Mis Anuncios button */}
                                <Link href="/marketplace/my-listings" className="hidden md:block md:flex-none">
                                    <Button
                                        variant="outline"
                                        className="bg-white dark:bg-gray-700 border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-600 h-10 md:h-12 px-3 md:px-6 text-sm"
                                    >
                                        <List className="h-4 w-4 md:mr-2" />
                                        <span className="hidden md:inline">{t('buttons.myListings')}</span>
                                    </Button>
                                </Link>
                                <Link href="/marketplace/create" className="hidden md:flex md:flex-none">
                                    <Button className="w-full bg-gold text-black hover:bg-gold-light font-bold h-10 md:h-12 px-4 md:px-6 shadow-md hover:shadow-lg transition-all text-sm">
                                        <Plus className="mr-1 md:mr-2 h-4 w-4" />
                                        {t('buttons.publish')}
                                    </Button>
                                </Link>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <div className="container mx-auto px-4 pt-3 pb-6 md:py-6">
                {/* Controls Bar with background cover to prevent content peeking through */}
                <div
                    className={cn(
                        "sticky z-30 mb-6 transition-transform duration-300 ease-in-out",
                        isHeaderHidden ? "transform -translate-y-[calc(100%+6rem)] md:translate-y-0" : "transform translate-y-0"
                    )}
                    style={{ top: 'calc(var(--header-height, 4rem) + var(--sat, 0px) + 0.5rem)' }}
                >
                    {/* Background cover that extends behind the sticky bar to hide scrolling content */}
                    <div
                        className="absolute -top-4 left-0 right-0 h-4 bg-gray-50 dark:bg-gray-900 -mx-4"
                        style={{ width: 'calc(100% + 2rem)' }}
                        aria-hidden="true"
                    />
                    <div ref={controlsBarRef} className="relative bg-white dark:bg-gray-800 backdrop-blur-md border border-gray-200 dark:border-gray-700 rounded-xl p-3 shadow-lg">
                        <div className="flex flex-col md:flex-row md:flex-wrap md:items-center gap-3">
                            <div className="flex-1 min-w-[220px] flex gap-2">
                                <div className="flex-1">
                                <SearchBar
                                    value={searchQuery}
                                    onChange={handleSearchChange}
                                    placeholder={t('search.placeholder')}
                                    className="bg-gray-50 dark:bg-gray-700 border-gray-200 dark:border-gray-600 text-black dark:text-white placeholder:text-gray-500 dark:placeholder:text-gray-400 focus:border-gold focus:ring-gold/20"
                                    onFocus={handleSearchFocus}
                                    onBlur={handleSearchBlur}
                                />
                                </div>
                                {user && (
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => {
                                            const params = new URLSearchParams();
                                            if (searchQuery.trim()) params.set('search', searchQuery.trim());
                                            if (selectedCollectionIds.length === 1) params.set('collection', String(selectedCollectionIds[0]));
                                            if (selectedTemplateId) {
                                                params.set('template', String(selectedTemplateId));
                                                if (activeTemplateTitle) params.set('templateName', activeTemplateTitle);
                                            }
                                            window.location.href = `/${document.documentElement.lang || 'es'}/alertas${params.toString() ? '?' + params.toString() : ''}`;
                                        }}
                                        className={cn(
                                            'flex-shrink-0 h-10 w-10 rounded-lg transition-all',
                                            searchQuery.trim() || selectedTemplateId
                                                ? 'text-gold hover:bg-gold/10 hover:text-gold'
                                                : 'text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 hover:text-gray-600 dark:hover:text-gray-300'
                                        )}
                                        title={t('createAlert')}
                                    >
                                        <BellPlus className="w-5 h-5" />
                                    </Button>
                                )}
                            </div>

                            {/* Mobile Filter Controls — animated expansion with dedicated rows for narrow screens */}
                            <div
                                className={cn(
                                    "md:hidden flex flex-col gap-2 transition-all duration-200 ease-in-out overflow-hidden",
                                    showMobileFilters
                                        ? "max-h-48 opacity-100 mt-1"
                                        : "max-h-0 opacity-0"
                                )}
                            >
                                {/* Row 1: Filters toggle + Sort toggle */}
                                <div className="flex gap-2 w-full">
                                    <Button
                                        onClick={() => setShowFilters(!showFilters)}
                                        variant="outline"
                                        className={cn(
                                            "flex-1 h-9 text-xs font-semibold",
                                            showFilters 
                                                ? "bg-gold/10 text-black dark:text-white border-gold/50" 
                                                : "bg-white dark:bg-gray-700 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-600"
                                        )}
                                    >
                                        <Filter className="mr-1.5 h-3.5 w-3.5" />
                                        {t('buttons.filters')}
                                    </Button>
                                    
                                    {/* Recent | Near toggle */}
                                    <div className="flex-1 bg-gray-100 dark:bg-gray-700 rounded-lg p-0.5 flex border border-gray-200 dark:border-gray-600 h-9">
                                        <button
                                            type="button"
                                            onClick={() => setSortByDistance(false)}
                                            className={cn(
                                                "flex-1 py-1 rounded-md text-xs font-semibold transition-all flex items-center justify-center gap-1",
                                                !sortByDistance
                                                    ? "bg-white dark:bg-gray-800 text-black dark:text-white shadow-sm ring-1 ring-black/5 dark:ring-white/10"
                                                    : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100"
                                            )}
                                        >
                                            <Clock className="h-3.5 w-3.5" />
                                            {t('buttons.recent')}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (hasPostcode) setSortByDistance(true);
                                            }}
                                            disabled={!hasPostcode}
                                            className={cn(
                                                "flex-1 py-1 rounded-md text-xs font-semibold transition-all flex items-center justify-center gap-1",
                                                sortByDistance
                                                    ? "bg-white dark:bg-gray-800 text-black dark:text-white shadow-sm ring-1 ring-black/5 dark:ring-white/10"
                                                    : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 disabled:opacity-40 disabled:cursor-not-allowed"
                                            )}
                                            title={!hasPostcode ? t('errors.distanceDisabled') : undefined}
                                        >
                                            <MapPin className="h-3.5 w-3.5" />
                                            {t('buttons.near')}
                                        </button>
                                    </div>
                                </div>

                                {/* Row 2: Secondary Age Filter — appears cleanly when sorting by distance on mobile */}
                                {sortByDistance && hasPostcode && (
                                    <div className="flex items-center gap-2 bg-gray-50 dark:bg-gray-700/60 rounded-lg border border-gray-200 dark:border-gray-600 px-2.5 py-1.5 w-full">
                                        <CalendarDays className="h-4 w-4 text-gold shrink-0" />
                                        <span className="text-xs font-semibold text-gray-700 dark:text-gray-200 shrink-0">
                                            {t('ageFilter.label')}:
                                        </span>
                                        <div className="relative flex-1 min-w-0">
                                            <select
                                                value={maxAgeDays ?? ''}
                                                onChange={(e) => setMaxAgeDays(e.target.value ? parseInt(e.target.value, 10) : null)}
                                                className="w-full bg-white dark:bg-gray-800 text-xs font-semibold text-gray-900 dark:text-white rounded-md pl-2.5 pr-7 py-1.5 border border-gray-200 dark:border-gray-600 shadow-sm focus:border-gold focus:ring-1 focus:ring-gold outline-none cursor-pointer appearance-none truncate"
                                            >
                                                <option value="">{t('ageFilter.all')}</option>
                                                <option value="7">{t('ageFilter.week')}</option>
                                                <option value="30">{t('ageFilter.month')}</option>
                                                <option value="90">{t('ageFilter.quarter')}</option>
                                            </select>
                                            <ChevronRight className="w-3.5 h-3.5 text-gray-400 rotate-90 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Desktop Filters */}
                            <div className={`flex-col md:flex-row md:flex-wrap md:items-center gap-2.5 md:flex ${showFilters ? 'flex' : 'hidden'}`}>
                                {/* Listing Type Filter */}
                                <div className="bg-gray-100 dark:bg-gray-700 rounded-lg p-1 flex">
                                    <button
                                        onClick={() => handleTypeFilterChange('all')}
                                        className={`px-3 md:px-4 py-2 rounded-md text-xs md:text-sm font-medium transition-all ${listingTypeFilter === 'all'
                                            ? 'bg-white dark:bg-gray-800 text-black dark:text-white shadow-sm ring-1 ring-black/5 dark:ring-white/10'
                                            : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100'
                                            }`}
                                    >
                                        {t('typeFilter.all')}
                                    </button>
                                    <button
                                        onClick={() => handleTypeFilterChange('cromo')}
                                        className={`px-3 md:px-4 py-2 rounded-md text-xs md:text-sm font-medium transition-all ${listingTypeFilter === 'cromo'
                                            ? 'bg-white dark:bg-gray-800 text-black dark:text-white shadow-sm ring-1 ring-black/5 dark:ring-white/10'
                                            : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100'
                                            }`}
                                    >
                                        {t('typeFilter.cromo')}
                                    </button>
                                    <button
                                        onClick={() => handleTypeFilterChange('pack')}
                                        className={`px-3 md:px-4 py-2 rounded-md text-xs md:text-sm font-medium transition-all ${listingTypeFilter === 'pack'
                                            ? 'bg-white dark:bg-gray-800 text-black dark:text-white shadow-sm ring-1 ring-black/5 dark:ring-white/10'
                                            : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100'
                                            }`}
                                    >
                                        {t('typeFilter.pack')}
                                    </button>
                                </div>

                                {user && (
                                    <div className="w-full md:w-auto">
                                        <CollectionFilter
                                            selectedCollectionIds={selectedCollectionIds}
                                            onSelectionChange={handleCollectionFilterChange}
                                        />
                                    </div>
                                )}

                                <div className="hidden md:flex bg-gray-100 dark:bg-gray-700 rounded-lg p-1">
                                    <button
                                        onClick={() => {
                                            setSortByDistance(false);
                                        }}
                                        className={`px-4 py-2 rounded-md text-sm font-medium transition-all whitespace-nowrap ${!sortByDistance
                                            ? 'bg-white dark:bg-gray-800 text-black dark:text-white shadow-sm ring-1 ring-black/5 dark:ring-white/10'
                                            : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100'
                                            }`}
                                    >
                                        {t('buttons.recent')}
                                    </button>
                                    <button
                                        onClick={handleSortChange}
                                        disabled={!hasPostcode}
                                        className={`px-4 py-2 rounded-md text-sm font-medium transition-all whitespace-nowrap ${sortByDistance
                                            ? 'bg-white dark:bg-gray-800 text-black dark:text-white shadow-sm ring-1 ring-black/5 dark:ring-white/10'
                                            : 'text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 disabled:opacity-50 disabled:cursor-not-allowed'
                                            }`}
                                        title={!hasPostcode ? t('errors.distanceDisabled') : undefined}
                                    >
                                        {t('buttons.distance')}
                                    </button>
                                </div>

                                {/* Age Filter — desktop / tablet, only visible when sorting by distance */}
                                {sortByDistance && hasPostcode && (
                                    <div className="hidden md:flex items-center gap-1.5 bg-gray-100 dark:bg-gray-700 rounded-lg p-1 h-10 px-2.5">
                                        <CalendarDays className="h-4 w-4 text-gold shrink-0" />
                                        <span className="text-xs font-semibold text-gray-600 dark:text-gray-300 shrink-0">
                                            {t('ageFilter.label')}:
                                        </span>
                                        <div className="relative">
                                            <select
                                                value={maxAgeDays ?? ''}
                                                onChange={(e) => setMaxAgeDays(e.target.value ? parseInt(e.target.value, 10) : null)}
                                                className="bg-white dark:bg-gray-800 text-xs font-semibold text-gray-900 dark:text-white rounded-md pl-2 pr-6 py-1 border border-gray-200 dark:border-gray-600 shadow-sm focus:border-gold focus:ring-1 focus:ring-gold outline-none cursor-pointer appearance-none"
                                            >
                                                <option value="">{t('ageFilter.all')}</option>
                                                <option value="7">{t('ageFilter.week')}</option>
                                                <option value="30">{t('ageFilter.month')}</option>
                                                <option value="90">{t('ageFilter.quarter')}</option>
                                            </select>
                                            <ChevronRight className="w-3.5 h-3.5 text-gray-400 rotate-90 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        </div>
                                    </div>
                                )}

                                {/* Desktop compact Mis alertas link */}
                                {user && (
                                    <Link
                                        href="/alertas"
                                        className="hidden md:inline-flex items-center gap-1.5 h-10 px-3 rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:border-gold hover:text-black dark:hover:text-gold text-xs font-bold whitespace-nowrap transition-colors shrink-0"
                                    >
                                        <Bell className="h-3.5 w-3.5 text-gold shrink-0" />
                                        <span>{t('buttons.myAlerts')}</span>
                                    </Link>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Active Collection (?template_id=) Filter Chip */}
                {selectedTemplateId && (
                    <TemplateFilterChip
                        templateId={selectedTemplateId}
                        onClear={handleClearTemplateFilter}
                        onTitleResolved={setActiveTemplateTitle}
                    />
                )}

                {/* Contextual Tip */}
                <ContextualTip
                    tipId="tip-marketplace"
                    icon={Lightbulb}
                    title={t('tip.title')}
                    description={t('tip.description')}
                    className="mb-6"
                />

                {/* Contextual Sticker Banner when slot match found (URL params or search) */}
                {effectiveSlotId && effectiveCopyId && (
                    <div className="mb-6 bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/60 rounded-xl p-3.5 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4 shadow-sm">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-lg bg-blue-100 dark:bg-blue-900/50 flex items-center justify-center shrink-0 text-blue-600 dark:text-blue-400">
                                <Search className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-sm font-bold text-blue-900 dark:text-blue-100">
                                    {t('slotFilter.title')}
                                </p>
                                <p className="text-xs text-blue-700 dark:text-blue-300">
                                    {t('slotFilter.description')}
                                </p>
                            </div>
                        </div>
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setSlotTradeDrawerOpen(true)}
                            className="w-full sm:w-auto shrink-0 bg-white dark:bg-gray-800 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-900/40 font-semibold"
                        >
                            <Users className="w-3.5 h-3.5 mr-1.5" />
                            {t('slotFilter.usersWithDupe')}
                        </Button>
                    </div>
                )}

                {/* Listings Grid */}
                {error && (
                    <div className="bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-800 p-6 rounded-xl mb-8 text-center">
                        <p className="font-bold text-lg mb-1">{t('errors.loadFailed')}</p>
                        <p className="text-sm opacity-80">{error}</p>
                    </div>
                )}

                {showSkeletons ? (
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 md:gap-6">
                        {Array.from({ length: 10 }).map((_, i) => (
                            <ListingCardSkeleton key={i} />
                        ))}
                    </div>
                ) : (
                    <AnimatedList className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 md:gap-6">
                        {listings.length > 0 && !searchQuery.trim() && !selectedTemplateId && card1Affiliate && (
                            <SponsoredCard key="sponsored-card-1" affiliate={card1Affiliate} />
                        )}
                        {listings.flatMap((listing: Listing, index: number) => {
                            const card = <ListingCard key={listing.id} listing={listing} />;
                            if (index === 17 && !searchQuery.trim() && !selectedTemplateId && card2Affiliate) {
                                return [
                                    card,
                                    <SponsoredCard key="sponsored-card-2" affiliate={card2Affiliate} />
                                ];
                            }
                            return [card];
                        })}
                    </AnimatedList>
                )}

                {/* Load More */}
                {hasMore && !loading && listings.length > 0 && (
                    <div className="flex justify-center mt-12">
                        <Button
                            onClick={async () => {
                                await maybeShowInterstitial('loadMore');
                                loadMore();
                            }}
                            variant="outline"
                            className="bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-gray-700 px-8 py-6 text-lg h-auto rounded-xl shadow-sm"
                        >
                            {t('buttons.loadMore')}
                        </Button>
                    </div>
                )}

                {/* Loading Spinner for Load More */}
                {loading && listings.length > 0 && (
                    <div className="flex justify-center py-12">
                        <div className="animate-spin h-8 w-8 border-4 border-gold border-r-transparent rounded-full" />
                    </div>
                )}

                {/* Empty State */}
                {!loading && listings.length === 0 && (
                    <div className="mt-12 bg-white dark:bg-gray-800 rounded-2xl shadow-sm p-8 border border-gray-100 dark:border-gray-700">
                        <EmptyState
                            icon={Package}
                            title={
                                searchQuery || selectedTemplateId ? t('empty.searchTitle') : t('empty.quietTitle')
                            }
                            description={
                                searchQuery || selectedTemplateId
                                    ? t('empty.searchDescription')
                                    : user
                                        ? t('empty.quietDescriptionAuth')
                                        : t('empty.quietDescriptionNoAuth')
                            }
                            actionLabel={user ? t('empty.publishFirst') : t('empty.login')}
                            actionHref={user ? '/marketplace/create' : '/login'}
                        />
                    </div>
                )}
            </div>

            {/* Slot Trade Drawer for contextual matching */}
            {effectiveSlotId && effectiveCopyId && (
                <SlotTradeDrawer
                    open={slotTradeDrawerOpen}
                    onOpenChange={setSlotTradeDrawerOpen}
                    slot={{
                        slot_id: effectiveSlotId,
                        label: searchQuery || searchSlotMatch?.label || null,
                        is_special: false,
                        status: 'missing',
                        count: 0,
                    }}
                    copyId={String(effectiveCopyId)}
                    templateId={effectiveTemplateId}
                />
            )}
        </div>
    );
}
