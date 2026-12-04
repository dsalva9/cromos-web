/**
 * Centralized query key factory for React Query.
 *
 * All query keys used by `useQuery` / `useInfiniteQuery` across the app
 * should be defined here so that invalidation, prefetching, and cache
 * management are consistent.
 *
 * Convention: each domain has a root key (e.g. `['listings']`) and
 * factory functions that append filter parameters.
 */
export const QUERY_KEYS = {
    /* ─── marketplace ─── */
    listings: (
        search: string,
        sortByDistance: boolean,
        viewerPostcode: string | null,
        collectionIdsKey: string,
        limit: number = 20,
        countryCode?: string,
        listingTypeFilter?: string,
        slotId?: number | null,
        maxAgeDays?: number | null,
    ) =>
        ['listings', { search, sortByDistance, viewerPostcode, collectionIdsKey, limit, countryCode, listingTypeFilter, slotId, maxAgeDays }] as const,

    listingsAll: () => ['listings'] as const,

    /* ─── templates ─── */
    templates: (
        search: string,
        sortBy: string,
        countryCode?: string | null,
        originFilter?: string,
        category?: string | null
    ) =>
        [
            'templates',
            {
                search,
                sortBy,
                countryCode: countryCode ?? undefined,
                originFilter,
                category: category ?? undefined,
            },
        ] as const,
    templateCounts: (
        search: string,
        countryCode?: string | null,
        category?: string | null
    ) =>
        [
            'templates',
            'counts',
            {
                search,
                countryCode: countryCode ?? undefined,
                category: category ?? undefined,
            },
        ] as const,
    templatesAll: () => ['templates'] as const,

    /* ─── user collections ─── */
    userCollections: () => ['userCollections'] as const,

    /* ─── proposals ─── */
    proposals: (box: string, view: string) =>
        ['proposals', { box, view }] as const,
    proposalsAll: () => ['proposals'] as const,

    /* ─── notifications ─── */
    notifications: () => ['notifications'] as const,
    notificationCount: () => ['notifications', 'count'] as const,
    notificationPreferences: () => ['notificationPreferences'] as const,

    /* ─── trade chat ─── */
    tradeChat: (tradeId: number | null) => ['tradeChat', tradeId] as const,

    /* ─── marketplace availability (album ↔ marketplace bridge) ─── */
    marketplaceAvailability: () => ['marketplaceAvailability'] as const,
    marketplaceAvailabilitySlots: (copyId: number) =>
        ['marketplaceAvailability', 'slots', copyId] as const,

    /* ─── duplicate sticker holders (album ↔ trade bridge) ─── */
    usersWithDuplicateSlot: (slotId: number | null, copyId: number) =>
        ['usersWithDuplicateSlot', { slotId, copyId }] as const,

    /* ─── search → missing slot match ─── */
    missingSlotBySearch: (search: string) =>
        ['missingSlotBySearch', search] as const,

    /* ─── marketplace alerts ─── */
    alerts: () => ['alerts'] as const,

    /* ─── listing quota (daily limit) ─── */
    listingQuota: () => ['listingQuota'] as const,
} as const;
