import { spawnSync } from 'node:child_process';
import type { NextConfig } from 'next';
import { withSentryConfig } from '@sentry/nextjs';
import withSerwistInit from '@serwist/next';
import createNextIntlPlugin from 'next-intl/plugin';
import withBundleAnalyzer from '@next/bundle-analyzer';

// next-intl plugin — must wrap outermost
const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

// Revision for service worker precache versioning
const revision =
  spawnSync('git', ['rev-parse', 'HEAD'], {
    encoding: 'utf-8',
  }).stdout?.trim() ?? crypto.randomUUID();

const withSerwist = withSerwistInit({
  additionalPrecacheEntries: [{ url: '/~offline', revision }],
  swSrc: 'src/sw.ts',
  swDest: 'public/sw.js',
  disable: process.env.NODE_ENV === 'development',
});

const nextConfig: NextConfig = {
  // Prevent Next.js from streaming metadata into the body.
  // By forcing blocking metadata for all requests (/.*/), all <title>,
  // <meta>, <link rel="canonical"> and hreflang tags are guaranteed to be
  // placed inside the <head> before the HTML shell is sent. This prevents
  // Googlebot from ignoring canonical tags that would otherwise be streamed
  // into the <body>, which caused "Duplicate without user-selected canonical"
  // errors in Google Search Console.
  htmlLimitedBots: /.*/,
  images: {
    // Disable Vercel Image Optimization to stay within free tier.
    // All Supabase images are already pre-optimized (WebP, sized thumbnails).
    // next/image still handles lazy loading, layout, srcset — just skips the
    // /_next/image proxy that counts as billable transformations.
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.supabase.co',
        pathname: '/storage/v1/object/public/sticker-images/**',
      },
      {
        protocol: 'https',
        hostname: '**.supabase.co',
        pathname: '/storage/v1/object/public/avatars/**',
      },
      {
        protocol: 'https',
        hostname: '**.supabase.co',
        pathname: '/storage/v1/object/public/template-images/**',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
    ],
  },
  // Compiler options
  compiler: {
    removeConsole:
      process.env.NODE_ENV === 'production'
        ? {
            exclude: ['error', 'warn'],
          }
        : false,
  },
  // Experimental features for better performance
  experimental: {
    optimizePackageImports: ['lucide-react', '@radix-ui/react-icons'],
  },
  // Redirects: legacy PHP URLs → /es/ root, legacy non-prefixed URLs → /es/ prefixed
  async redirects() {
    return [
      // --- Legacy PHP redirects ---
      {
        source: '/proximamente',
        destination: '/es',
        permanent: true,
      },
      {
        source: '/parking.php',
        destination: '/es',
        permanent: true,
      },
      {
        source: '/search/tsc.php',
        destination: '/es',
        permanent: true,
      },
      {
        source: '/search/cc.php',
        destination: '/es',
        permanent: true,
      },
      // --- Legacy non-prefixed paths redirects ---
      {
        source: '/marketplace',
        destination: '/es/marketplace',
        permanent: true,
      },
      {
        source: '/mis-plantillas',
        destination: '/es/mis-plantillas',
        permanent: true,
      },
      {
        source: '/mi-coleccion',
        destination: '/es/mi-coleccion',
        permanent: true,
      },
      { source: '/templates', destination: '/es/templates', permanent: true },
      { source: '/login', destination: '/es/login', permanent: true },
      { source: '/signup', destination: '/es/signup', permanent: true },
      { source: '/favorites', destination: '/es/favorites', permanent: true },
      { source: '/chats', destination: '/es/chats', permanent: true },
      { source: '/profile', destination: '/es/profile', permanent: true },
      { source: '/admin', destination: '/es/admin', permanent: true },
      { source: '/dashboard', destination: '/es/dashboard', permanent: true },
      {
        source: '/marketplace/:path*',
        destination: '/es/marketplace/:path*',
        permanent: true,
      },
      { source: '/albumes', destination: '/es/albumes', permanent: true },
      // --- Canonical slug redirects (placed before /albumes/:path* for single-hop 308s) ---
      {
        source: '/:locale(es|en|pt)/albumes/liga-2026-27-este',
        destination: '/:locale/albumes/liga-este-2026-27',
        permanent: true,
      },
      {
        source: '/albumes/liga-2026-27-este',
        destination: '/es/albumes/liga-este-2026-27',
        permanent: true,
      },
      {
        source:
          '/:locale(es|en|pt)/albumes/coleccion-liga-2026-27-ediciones-este-completa',
        destination: '/:locale/albumes/liga-este-2026-27',
        permanent: true,
      },
      {
        source: '/albumes/coleccion-liga-2026-27-ediciones-este-completa',
        destination: '/es/albumes/liga-este-2026-27',
        permanent: true,
      },
      {
        source: '/albumes/:path*',
        destination: '/es/albumes/:path*',
        permanent: true,
      },
      {
        source: '/templates/:path*',
        destination: '/es/templates/:path*',
        permanent: true,
      },
    ];
  },
};

const withBundleAnalyzerConfig = withBundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
});

export default withNextIntl(
  withSerwist(
    withSentryConfig(withBundleAnalyzerConfig(nextConfig), {
      // Suppresses source map upload logs during build
      silent: true,
      // Prevent Sentry from wrapping console methods (we handle this via logger.ts)
      disableLogger: true,
    })
  )
);
