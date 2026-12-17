import { siteConfig } from '@/config/site';
import { routing } from '@/i18n/routing';

/**
 * Build self-referencing canonical and reciprocal hreflang alternates
 * for a localized public route (es, en, pt + x-default -> defaultLocale).
 */
export function buildLocalizedAlternates(
  locale: string,
  path: string = ''
): { canonical: string; languages: Record<string, string> } {
  const trimmed = path.trim();
  const normalizedPath =
    !trimmed || trimmed === '/'
      ? ''
      : trimmed.startsWith('/')
        ? trimmed
        : `/${trimmed}`;

  const languages: Record<string, string> = {};
  for (const loc of routing.locales) {
    languages[loc] = `${siteConfig.url}/${loc}${normalizedPath}`;
  }
  languages['x-default'] = `${siteConfig.url}/${routing.defaultLocale}${normalizedPath}`;

  return {
    canonical: `${siteConfig.url}/${locale}${normalizedPath}`,
    languages,
  };
}

/**
 * Map an application locale to its OpenGraph locale identifier.
 */
export function getOgLocale(locale: string): string {
  switch (locale) {
    case 'en':
      return 'en_US';
    case 'pt':
      return 'pt_BR';
    default:
      return 'es_ES';
  }
}
