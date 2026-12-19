'use client';
/* eslint-disable @next/next/no-html-link-for-pages -- Intentional hard navigation via window.location.href workaround for Next.js 16 authenticated transitions */

import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Store, Library, LayoutGrid, Compass, MessageCircle, ArrowLeftRight, Heart, Menu, Package, Settings, LogOut, Shield, BookOpen, BellPlus, Coffee, ScanLine } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useState, useEffect } from 'react';
import { useSupabaseClient, useUser } from '@/components/providers/SupabaseProvider';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { useHaptic } from '@/hooks/useHaptic';
import { useProfileCompletion } from '@/components/providers/ProfileCompletionProvider';
import { useInterstitialAd } from '@/components/ads/InterstitialAdProvider';
import { isAdBannerHidden } from '@/components/ads/AdBanner';
import { isNative } from '@/lib/platform';
import { useGlobalUnreadBadge } from '@/hooks/trades/useGlobalUnreadBadge';
import { QRScannerModal } from '@/components/qr/QRScannerModal';
import { CreditsHeaderChip } from '@/components/credits/CreditsHeaderChip';
import { safeStorage } from '@/lib/safeStorage';

/** Strip the locale prefix from a pathname for active-state matching. */
function stripLocale(path: string): string {
  return path.replace(/^\/(es|en|pt)/, '') || '/';
}

/** Extract the top-level section from a path (e.g. '/marketplace/foo' → 'marketplace'). */
function getSection(path: string): string {
  const stripped = stripLocale(path);
  const segment = stripped.split('/').filter(Boolean)[0] || '';
  return segment;
}

export function MobileBottomNav() {
  const rawPathname = usePathname();
  const pathname = stripLocale(rawPathname);
  const locale = useLocale();
  const t = useTranslations('navigation');
  const tu = useTranslations('userMenu');
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const supabase = useSupabaseClient();

  /** Prefix a path with the current locale */
  const lp = (path: string) => `/${locale}${path}`;

  /* Existing hook calls... */
  const { user, wasAuthed } = useUser(); // Ensure useUser is imported from SupabaseProvider

  // Defer client-only checks to avoid SSR hydration mismatch (React #418)
  const [hasMounted, setHasMounted] = useState(false);
  const [isNativeApp, setIsNativeApp] = useState(false);
  useEffect(() => {
    setHasMounted(true);
    setIsNativeApp(isNative());
  }, []);

  // Hide on desktop
  // We'll use a CSS class to hide it on md+ screens

  // Chat pages live under /marketplace/[id]/chat — treat as "chats"
  const isChatPage = pathname?.endsWith('/chat');
  const isActive = (path: string) => {
    if (path === '/chats') return pathname === '/chats' || pathname?.startsWith('/chats/') || !!isChatPage;
    if (path === '/marketplace') return (pathname === '/marketplace' || pathname?.startsWith('/marketplace/')) && !isChatPage;
    if (path === '/templates') {
      return (
        pathname === '/templates' ||
        pathname?.startsWith('/templates/') ||
        pathname === '/mis-plantillas' ||
        pathname?.startsWith('/mis-plantillas/')
      );
    }
    return pathname === path || pathname?.startsWith(path + '/');
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    window.location.href = lp('/login');
    setIsMenuOpen(false);
  };

  const { hapticImpact } = useHaptic();
  const { isAdmin, profile } = useProfileCompletion();
  const { maybeShowInterstitial } = useInterstitialAd();
  const { totalUnread } = useGlobalUnreadBadge();

  const handleNavClick = async (href: string) => {
    hapticImpact();
    // Show interstitial on section change (e.g. marketplace → mis-plantillas)
    const currentSection = getSection(pathname || '');
    const targetSection = getSection(href);
    if (currentSection !== targetSection) {
      await maybeShowInterstitial('nav');
    }
    // Hard navigation workaround — Next.js 16 client-side transitions
    // silently hang for authenticated users, so bypass via window.location.href
    window.location.href = lp(href);
  };

  const handleMenuClick = () => {
    hapticImpact();
    setIsMenuOpen(true);
  };

  // Check if the ad banner is hidden on this page
  const isBannerHidden = isAdBannerHidden(rawPathname);

  const isPro = Boolean(profile?.is_pro || safeStorage.getItem('cc_is_pro') === 'true');

  // If user is not logged in (and wasn't previously authed), do not show the bottom nav
  // Before mount, always return null to match SSR output and avoid hydration mismatch
  if (!hasMounted || (!user && !wasAuthed)) {
    return null;
  }

  return (
    <>
      <nav
        className="md:hidden fixed left-0 right-0 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 z-[var(--z-nav)]"
        style={{
          // Native: sit at bottom:0 and extend paddingBottom to fill the area under
          // the AdMob overlay (--ad-band-height) + device safe-area. The nav's
          // background covers the whole zone; the AdMob native layer renders on top.
          // Nav icons stay above the padding so they remain fully tappable.
          //
          // PRO users & Web/PWA: flush at bottom:0 with safe-area padding only (no ads).
          // Hidden pages: flush at bottom:0 with safe-area padding only.
          bottom: (isNativeApp || isBannerHidden || isPro) ? '0px' : 'calc(var(--ad-band-height, 0px) + env(safe-area-inset-bottom, 0px))',
          paddingBottom: (isNativeApp && !isPro)
            ? 'calc(var(--ad-band-height, 0px) + env(safe-area-inset-bottom, 0px))'
            : (isBannerHidden || isPro || isNativeApp)
              ? 'env(safe-area-inset-bottom, 0px)'
              : undefined,
        }}
      >
        <div className="flex justify-around items-center h-16">
          <a
            href="/marketplace"
            onClick={(e) => { e.preventDefault(); handleNavClick('/marketplace'); }}
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 w-full h-full px-1 transition-colors",
              isActive('/marketplace') ? "text-gold" : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
            )}
            aria-label={t('marketShort')}
          >
            <Store className="h-5 w-5 shrink-0" />
            <span className="text-[10px] font-semibold leading-none truncate max-w-full">
              {t('marketShort')}
            </span>
          </a>

          <a
            href="/templates"
            onClick={(e) => { e.preventDefault(); handleNavClick('/templates'); }}
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 w-full h-full px-1 transition-colors",
              isActive('/templates') ? "text-gold" : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
            )}
            aria-label={t('collections')}
          >
            <LayoutGrid className="h-5 w-5 shrink-0" />
            <span className="text-[10px] font-semibold leading-none truncate max-w-full">
              {t('collections')}
            </span>
          </a>

          <a
            href="/chats"
            onClick={(e) => { e.preventDefault(); handleNavClick('/chats'); }}
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 w-full h-full px-1 transition-colors",
              isActive('/chats') ? "text-gold" : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
            )}
            aria-label={t('chats')}
          >
            <div className="relative">
              <MessageCircle className="h-5 w-5 shrink-0" />
              {totalUnread > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] flex items-center justify-center rounded-full bg-red-500 text-white text-[9px] font-bold px-1 leading-none">
                  {totalUnread > 9 ? '9+' : totalUnread}
                </span>
              )}
            </div>
            <span className="text-[10px] font-semibold leading-none truncate max-w-full">
              {t('chats')}
            </span>
          </a>

          <a
            href="/intercambios/buscar"
            onClick={(e) => { e.preventDefault(); handleNavClick('/intercambios/buscar'); }}
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 w-full h-full px-1 transition-colors",
              isActive('/intercambios') ? "text-gold" : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
            )}
            aria-label={t('matches')}
          >
            <ArrowLeftRight className="h-5 w-5 shrink-0" />
            <span className="text-[10px] font-semibold leading-none truncate max-w-full">
              {t('matches')}
            </span>
          </a>

          <button
            type="button"
            onClick={handleMenuClick}
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 w-full h-full px-1 transition-colors",
              isMenuOpen ? "text-gold" : "text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
            )}
            aria-label={t('menu')}
          >
            <Menu className="h-5 w-5 shrink-0" />
            <span className="text-[10px] font-semibold leading-none truncate max-w-full">
              {t('menu')}
            </span>
          </button>
        </div>
      </nav>

      {/* More Menu Drawer */}
      <Drawer open={isMenuOpen} onOpenChange={setIsMenuOpen}>
        <DrawerContent className="bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 text-black dark:text-white max-h-[85dvh] flex flex-col overflow-hidden z-[var(--z-modal)]">
          <DrawerHeader className="border-b border-gray-100 dark:border-gray-800 mb-0 shrink-0">
            <DrawerTitle className="text-center font-bold text-lg">{t('menu')}</DrawerTitle>
          </DrawerHeader>
          <div className="p-4 space-y-2 flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)]">
            <CreditsHeaderChip
              variant="drawer"
              onBeforeOpen={() => {
                hapticImpact();
              }}
            />

            <a
              href="/marketplace/my-listings"
              onClick={async (e) => {
                e.preventDefault();
                hapticImpact();
                setIsMenuOpen(false);
                await maybeShowInterstitial('nav');
                window.location.href = lp('/marketplace/my-listings');
              }}
              className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
            >
              <Package className="h-5 w-5 text-gold" />
              <span className="font-medium">{t('myListings')}</span>
            </a>

            <a
              href="/mis-plantillas"
              onClick={async (e) => {
                e.preventDefault();
                hapticImpact();
                setIsMenuOpen(false);
                await maybeShowInterstitial('nav');
                window.location.href = lp('/mis-plantillas');
              }}
              className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
            >
              <Library className="h-5 w-5 text-gold" />
              <span className="font-medium">{t('myAlbums')}</span>
            </a>

            <a
              href="/elegir-mundo"
              onClick={(e) => {
                e.preventDefault();
                hapticImpact();
                setIsMenuOpen(false);
                window.location.href = lp('/elegir-mundo');
              }}
              className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
            >
              <Compass className="h-5 w-5 text-gold" />
              <span className="font-medium">{t('chooseWorld')}</span>
            </a>

            <a
              href="/alertas"
              onClick={async (e) => {
                e.preventDefault();
                hapticImpact();
                setIsMenuOpen(false);
                await maybeShowInterstitial('nav');
                window.location.href = lp('/alertas');
              }}
              className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
            >
              <BellPlus className="h-5 w-5 text-gold" />
              <span className="font-medium">{t('alerts')}</span>
            </a>

            <a
              href="/blog"
              onClick={(e) => {
                e.preventDefault();
                hapticImpact();
                setIsMenuOpen(false);
                window.location.href = lp('/blog');
              }}
              className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
            >
              <BookOpen className="h-5 w-5 text-gold" />
              <span className="font-medium">{t('blog')}</span>
            </a>

            {/* QR Scanner — opens inline, no navigation */}
            <button
              type="button"
              onClick={() => {
                hapticImpact();
                setIsMenuOpen(false);
                setScannerOpen(true);
              }}
              className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors w-full text-left"
            >
              <ScanLine className="h-5 w-5 text-gold" />
              <span className="font-medium">{t('scanQr')}</span>
            </button>

            <a
              href="/favorites"
              onClick={async (e) => {
                e.preventDefault();
                hapticImpact();
                setIsMenuOpen(false);
                await maybeShowInterstitial('nav');
                window.location.href = lp('/favorites');
              }}
              className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
            >
              <Heart className="h-5 w-5 text-gold" />
              <span className="font-medium">{t('favorites')}</span>
            </a>

            <a
              href="/ajustes"
              onClick={async (e) => {
                e.preventDefault();
                hapticImpact();
                setIsMenuOpen(false);
                await maybeShowInterstitial('nav');
                window.location.href = lp('/ajustes');
              }}
              className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
            >
              <Settings className="h-5 w-5 text-gold" />
              <span className="font-medium">{t('settings')}</span>
            </a>

            {!profile?.is_patron && (
              <a
                href="https://buymeacoffee.com/cambiocromos"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  hapticImpact();
                  setIsMenuOpen(false);
                }}
                className="flex items-center gap-3 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/20 text-amber-600 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/30 transition-colors font-semibold"
              >
                <Coffee className="h-5 w-5" />
                <span className="font-medium">{tu('support')}</span>
              </a>
            )}

            {isAdmin && (
              <a
                href="/admin/dashboard"
                onClick={(e) => {
                  e.preventDefault();
                  hapticImpact();
                  setIsMenuOpen(false);
                  window.location.href = lp('/admin/dashboard');
                }}
                className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
              >
                <Shield className="h-5 w-5 text-red-500" />
                <span className="font-medium">Admin Panel</span>
              </a>
            )}

            <div className="h-px bg-gray-200 dark:bg-gray-800 my-2" />

            <button
              onClick={() => {
                hapticImpact();
                handleSignOut();
              }}
              className="flex items-center gap-3 p-3 rounded-lg hover:bg-red-50 dark:hover:bg-red-950 text-red-600 dark:text-red-400 w-full transition-colors"
            >
              <LogOut className="h-5 w-5" />
              <span className="font-medium">{t('logout')}</span>
            </button>

            {/* Legal links — footer is hidden on mobile, these are the mobile equivalent */}
            <div className="h-px bg-gray-200 dark:bg-gray-800 my-2" />
            <div className="flex flex-wrap items-center justify-center gap-3 px-3 py-2 text-xs text-gray-400 dark:text-gray-500">
              <a
                href="/legal/terms"
                onClick={(e) => { e.preventDefault(); hapticImpact(); setIsMenuOpen(false); window.location.href = lp('/legal/terms'); }}
                className="hover:text-gold transition-colors"
              >
                {t('terms')}
              </a>
              <span>·</span>
              <a
                href="/legal/privacy"
                onClick={(e) => { e.preventDefault(); hapticImpact(); setIsMenuOpen(false); window.location.href = lp('/legal/privacy'); }}
                className="hover:text-gold transition-colors"
              >
                {t('privacy')}
              </a>
              <span>·</span>
              <a
                href="/legal/cookies"
                onClick={(e) => { e.preventDefault(); hapticImpact(); setIsMenuOpen(false); window.location.href = lp('/legal/cookies'); }}
                className="hover:text-gold transition-colors"
              >
                {t('cookies')}
              </a>
              <span>·</span>
              <a
                href="/legal/faq"
                onClick={(e) => { e.preventDefault(); hapticImpact(); setIsMenuOpen(false); window.location.href = lp('/legal/faq'); }}
                className="hover:text-gold transition-colors"
              >
                {t('faq')}
              </a>
              <span>·</span>
              <a
                href="/legal/contact"
                onClick={(e) => { e.preventDefault(); hapticImpact(); setIsMenuOpen(false); window.location.href = lp('/legal/contact'); }}
                className="hover:text-gold transition-colors"
              >
                {t('contact')}
              </a>
              <span>·</span>
              <a
                href="/legal/about"
                onClick={(e) => { e.preventDefault(); hapticImpact(); setIsMenuOpen(false); window.location.href = lp('/legal/about'); }}
                className="hover:text-gold transition-colors"
              >
                {t('about')}
              </a>
              <span>·</span>
              <a
                href="/advertise"
                onClick={(e) => { e.preventDefault(); hapticImpact(); setIsMenuOpen(false); window.location.href = lp('/advertise'); }}
                className="hover:text-gold transition-colors"
              >
                {t('advertise')}
              </a>
            </div>
            <p className="text-center text-[10px] text-gray-300 dark:text-gray-600 pb-1">v1.0 Beta</p>
          </div>
        </DrawerContent>
      </Drawer>

      {/* QR Scanner — triggered from hamburger menu */}
      <QRScannerModal open={scannerOpen} onOpenChange={setScannerOpen} />
    </>
  );
}
