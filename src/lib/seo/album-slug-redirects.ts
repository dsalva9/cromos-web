export interface AlbumSlugRedirect {
  readonly from: string;
  readonly to: string;
}

export interface NextAlbumSlugRedirectRule {
  source: string;
  destination: string;
  permanent: true;
}

/**
 * Legacy or renamed album slugs that permanently redirect (HTTP 308) to their
 * canonical official collection slug across all supported locales (`es`, `en`, `pt`)
 * as well as unprefixed `/albumes/<from>` -> `/es/albumes/<to>` in a single hop.
 */
export const ALBUM_SLUG_REDIRECTS: readonly AlbumSlugRedirect[] = [
  // Liga Este 2026-27 (reclaimed canonical slug & retired community duplicate)
  {
    from: 'liga-2026-27-este',
    to: 'liga-este-2026-27',
  },
  {
    from: 'coleccion-liga-2026-27-ediciones-este-completa',
    to: 'liga-este-2026-27',
  },
  // Brawl Stars (legacy indexed slug -> official Panini collection)
  {
    from: 'brawl-stars-2025-26',
    to: 'panini-brawl-stars-trading-cards',
  },
  // One Piece (legacy indexed slug -> official Panini collection)
  {
    from: 'one-piece-card-game-the-great-age-of-piracy',
    to: 'panini-one-piece-the-great-age-of-pirates',
  },
] as const;

/**
 * Builds Next.js `redirects()` entries (HTTP 308 via `permanent: true`).
 * Must be placed BEFORE the wildcard `/albumes/:path*` rule so unprefixed
 * legacy URLs resolve in a single 308 hop.
 */
export function buildAlbumSlugNextRedirects(): NextAlbumSlugRedirectRule[] {
  return ALBUM_SLUG_REDIRECTS.flatMap(({ from, to }) => [
    {
      source: `/:locale(es|en|pt)/albumes/${from}`,
      destination: `/:locale/albumes/${to}`,
      permanent: true as const,
    },
    {
      source: `/albumes/${from}`,
      destination: `/es/albumes/${to}`,
      permanent: true as const,
    },
  ]);
}
