import { safeStorage } from '@/lib/safeStorage';

const SAFE_ORIGIN = 'https://cambiocromos.com';
const MAX_REDIRECT_LENGTH = 500;
const SUPPORTED_LOCALE_REGEX = /^(es|en|pt)$/;
const LOCALE_PREFIX_REGEX = /^\/(es|en|pt)(?=\/|$|\?|#)/;
const LOCALE_PATH_STRIP_REGEX = /^\/(es|en|pt)(?=\/|$)/i;
const DEFAULT_LOCALE = 'es';

const REDIRECT_PARAM_KEYS = [
  'redirect',
  'redirectTo',
  'next',
  'returnUrl',
] as const;

const DENIED_ROUTE_PREFIXES = [
  '/login',
  '/signup',
  '/register',
  '/forgot-password',
  '/auth',
  '/profile/completar',
] as const;

const PASSWORD_RESET_ROUTE = '/profile/reset-password';
const MARKETPLACE_ROUTE = '/marketplace';

const PENDING_AUTH_REDIRECT_KEY = 'auth_pending_redirect';
const PENDING_AUTH_REDIRECT_TTL_MS = 30 * 60 * 1000;

export interface SanitizeRedirectOptions {
  allowResetPassword?: boolean;
  rejectMarketplace?: boolean;
}

interface PendingAuthRedirectPayload {
  path: string;
  expiresAt: number;
}

function hasAsciiControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

function matchesRoutePrefix(normalizedRoute: string, base: string): boolean {
  return normalizedRoute === base || normalizedRoute.startsWith(`${base}/`);
}

function normalizeUnprefixedRoute(pathname: string): string {
  const stripped = pathname.replace(LOCALE_PATH_STRIP_REGEX, '') || '/';
  return stripped.length > 1 ? stripped.replace(/\/+$/, '').toLowerCase() : '/';
}

/**
 * Validate and sanitize a post-auth redirect target to prevent open redirects
 * and auth redirect loops. Returns a safe relative path (pathname + search + hash)
 * or null if invalid/disallowed.
 */
export function sanitizeRedirectPath(
  raw: string | null | undefined,
  options?: SanitizeRedirectOptions
): string | null {
  if (!raw) return null;

  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_REDIRECT_LENGTH) {
    return null;
  }

  if (hasAsciiControlChar(trimmed)) {
    return null;
  }

  if (
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\')
  ) {
    return null;
  }

  const rawPathname = trimmed.split(/[?#]/)[0] ?? '';
  if (rawPathname.includes('\\')) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed, SAFE_ORIGIN);
  } catch {
    return null;
  }

  if (
    parsed.origin !== SAFE_ORIGIN ||
    !parsed.pathname.startsWith('/') ||
    parsed.pathname.startsWith('//') ||
    parsed.pathname.includes('\\')
  ) {
    return null;
  }

  let decodedPathname: string;
  try {
    decodedPathname = decodeURIComponent(parsed.pathname);
  } catch {
    return null;
  }

  if (
    hasAsciiControlChar(decodedPathname) ||
    !decodedPathname.startsWith('/') ||
    decodedPathname.startsWith('//') ||
    decodedPathname.startsWith('/\\') ||
    decodedPathname.includes('\\')
  ) {
    return null;
  }

  const normalizedRoute = normalizeUnprefixedRoute(decodedPathname);

  if (normalizedRoute === '/') {
    return null;
  }

  for (const deniedPrefix of DENIED_ROUTE_PREFIXES) {
    if (matchesRoutePrefix(normalizedRoute, deniedPrefix)) {
      return null;
    }
  }

  if (
    !options?.allowResetPassword &&
    matchesRoutePrefix(normalizedRoute, PASSWORD_RESET_ROUTE)
  ) {
    return null;
  }

  if (options?.rejectMarketplace && normalizedRoute === MARKETPLACE_ROUTE) {
    return null;
  }

  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

/**
 * Read the first valid sanitized redirect param in priority order:
 * redirect -> redirectTo -> next -> returnUrl.
 */
export function readSafeRedirectParam(
  params: Pick<URLSearchParams, 'get'> | null | undefined,
  options?: SanitizeRedirectOptions
): string | null {
  if (!params) return null;

  for (const key of REDIRECT_PARAM_KEYS) {
    const candidate = sanitizeRedirectPath(params.get(key), options);
    if (candidate) {
      return candidate;
    }
  }

  return null;
}

/**
 * Check whether a path targets the password reset route (with or without locale prefix).
 */
export function isPasswordResetPath(path: string | null | undefined): boolean {
  if (!path) return false;
  const pathname = path.split(/[?#]/)[0] ?? '';
  let decodedPathname = pathname;
  try {
    decodedPathname = decodeURIComponent(pathname);
  } catch {
    return false;
  }
  const normalizedRoute = normalizeUnprefixedRoute(decodedPathname);
  return matchesRoutePrefix(normalizedRoute, PASSWORD_RESET_ROUTE);
}

/**
 * Prefix a relative path with a locale segment without double-prefixing.
 */
export function withLocalePrefix(path: string, locale: string): string {
  const safeLocale = SUPPORTED_LOCALE_REGEX.test(locale)
    ? locale
    : DEFAULT_LOCALE;
  if (LOCALE_PREFIX_REGEX.test(path)) {
    return path;
  }
  return `/${safeLocale}${path.startsWith('/') ? '' : '/'}${path}`;
}

/**
 * Build the /auth/callback URL for web origins (https://...) or native schemes
 * (com.cambiocromos.app://auth/callback), appending an encoded safe ?next= param
 * when provided.
 */
export function buildAuthCallbackUrl(
  originOrBase: string,
  nextPath: string | null | undefined
): string {
  const trimmed = originOrBase.trim();
  const callbackBase = trimmed.endsWith('://')
    ? `${trimmed}auth/callback`
    : (() => {
        const withoutTrailingSlash = trimmed.replace(/\/+$/, '');
        return withoutTrailingSlash.endsWith('/auth/callback')
          ? withoutTrailingSlash
          : `${withoutTrailingSlash}/auth/callback`;
      })();

  const safeNext = sanitizeRedirectPath(nextPath, { allowResetPassword: true });
  if (!safeNext) {
    return callbackBase;
  }

  const separator = callbackBase.includes('?') ? '&' : '?';
  return `${callbackBase}${separator}next=${encodeURIComponent(safeNext)}`;
}

/**
 * Clear any stored fallback auth redirect path.
 */
export function clearPendingAuthRedirect(): void {
  safeStorage.removeItem(PENDING_AUTH_REDIRECT_KEY);
}

/**
 * Persist a short-TTL (30 min) fallback auth redirect path in safeStorage.
 * Used only when an OAuth provider or native deep link strips ?next= on /auth/callback.
 * Passing null/invalid clears any stale pending redirect.
 */
export function savePendingAuthRedirect(path: string | null | undefined): void {
  const safePath = sanitizeRedirectPath(path);
  if (!safePath) {
    clearPendingAuthRedirect();
    return;
  }

  const payload: PendingAuthRedirectPayload = {
    path: safePath,
    expiresAt: Date.now() + PENDING_AUTH_REDIRECT_TTL_MS,
  };
  safeStorage.setItem(PENDING_AUTH_REDIRECT_KEY, JSON.stringify(payload));
}

/**
 * Read, validate, and clear any non-expired fallback auth redirect path.
 */
export function consumePendingAuthRedirect(
  options?: SanitizeRedirectOptions
): string | null {
  const raw = safeStorage.getItem(PENDING_AUTH_REDIRECT_KEY);
  clearPendingAuthRedirect();

  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw) as Partial<PendingAuthRedirectPayload>;
    if (
      !parsed ||
      typeof parsed.path !== 'string' ||
      typeof parsed.expiresAt !== 'number'
    ) {
      return null;
    }

    if (Date.now() > parsed.expiresAt) {
      return null;
    }

    return sanitizeRedirectPath(parsed.path, options);
  } catch {
    return null;
  }
}
