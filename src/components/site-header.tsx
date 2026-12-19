'use client';

import { siteConfig } from '@/config/site';
import { useState, useEffect, useRef, MouseEvent } from 'react';
import { usePathname } from 'next/navigation';
import Link from '@/components/ui/link';
import NavLink from '@/components/nav-link';
import {
  useSupabaseClient,
  useUser,
} from '@/components/providers/SupabaseProvider';
import { cn } from '@/lib/utils';
import { UserAvatarDropdown } from '@/components/profile/UserAvatarDropdown';
import { NotificationDropdown } from '@/components/notifications/NotificationDropdown';
import { useProfileCompletion } from '@/components/providers/ProfileCompletionProvider';
import { useLocale, useTranslations } from 'next-intl';
import { LanguageSelector } from '@/components/i18n/LanguageSelector';
import { useFeatureFlag } from '@/hooks/useFeatureFlag';
import { toast } from 'sonner';
import { GlobalRatingModal } from '@/components/marketplace/GlobalRatingModal';
import { useNotifications } from '@/hooks/notifications/useNotifications';
import { Capacitor } from '@capacitor/core';


import { resolveAvatarUrl, getAvatarFallback } from '@/lib/profile/resolveAvatarUrl';
import Image from 'next/image';
import { Badge } from '@/components/ui/badge';
import { Bell, Crown } from 'lucide-react';
import { ProAvatarRing } from '@/components/ui/ProBadge';
import { CreditsHeaderChip } from '@/components/credits/CreditsHeaderChip';

type NavigationLink = {
  href: string;
  label: string;
  requiresCompletion?: boolean;
};

// Simplified Avatar component for mobile that links directly to profile
function MobileUserAvatar({ userId }: { userId: string }) {
  const { profile } = useProfileCompletion();
  const supabase = useSupabaseClient();

  const avatarUrl = resolveAvatarUrl(profile?.avatar_url, supabase);
  const fallback = getAvatarFallback(profile?.nickname);

  return (
    <Link href={`/users/${userId}`} className="block shrink-0">
      <ProAvatarRing isPro={!!profile?.is_pro} size="sm">
      <div className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-full overflow-hidden border-2 border-black dark:border-white hover:border-gold dark:hover:border-gold transition-colors">
        {avatarUrl ? (
          <Image
            src={avatarUrl}
            alt={profile?.nickname || 'Usuario'}
            fill
            sizes="40px"
            className="object-cover"
          />
        ) : (
          <div
            className={cn(
              'w-full h-full flex items-center justify-center text-black font-black text-lg',
              fallback.gradientClass
            )}
          >
            {fallback.initial}
          </div>
        )}
      </div>
      </ProAvatarRing>
    </Link>
  );
}

// Simplified Notification component for mobile that links directly to notifications page
function MobileNotificationIcon() {
  const { unreadCount } = useNotifications();

  return (
    <Link href="/profile/notifications" className="p-1.5 sm:p-2 text-gray-700 dark:text-gray-300 hover:text-gold dark:hover:text-gold transition-colors shrink-0">
      <div className="relative">
        <Bell className="h-6 w-6" />
        {unreadCount > 0 && (
          <Badge
            variant="destructive"
            className="absolute -top-1 -right-1 h-4 w-4 flex items-center justify-center p-0 text-[10px]"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </Badge>
        )}
      </div>
    </Link>
  );
}

export default function SiteHeader() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { user, loading, wasAuthed } = useUser();
  // isAdmin now comes from ProfileCompletionProvider - eliminates separate query
  const { isComplete, isAdmin, profile, loading: profileLoading } = useProfileCompletion();
  const locale = useLocale();
  const t = useTranslations('header');
  const { enabled: i18nEnabled } = useFeatureFlag('i18n');
  const { handleOpenRatingModal, ratingModalElement } = GlobalRatingModal();

  // Defer client-only values to avoid SSR hydration mismatch (React #418)
  const mounted = useRef(false);
  const [hasMounted, setHasMounted] = useState(false);
  useEffect(() => { mounted.current = true; setHasMounted(true); }, []);

  const [isHidden, setIsHidden] = useState(false);
  const rawPathname = usePathname();

  // Prevent header from hiding on mobile scroll when user is focusing on an input/textarea
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleFocusIn = () => {
      const isInputFocused = document.activeElement && 
        (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA');
      if (isInputFocused) {
        setIsHidden(false);
      }
    };

    document.addEventListener('focusin', handleFocusIn);
    return () => {
      document.removeEventListener('focusin', handleFocusIn);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const pathname = rawPathname.replace(/^\/(es|en|pt)/, '') || '/';
    const isMarketplace = pathname === '/marketplace';
    if (!isMarketplace) {
      setIsHidden(false);
      return;
    }

    let lastScrollY = window.scrollY;

    const handleScroll = () => {
      if (window.innerWidth >= 768 || isMenuOpen) {
        setIsHidden(false);
        return;
      }

      // Do not hide the header if any input/textarea is currently focused
      const isInputFocused = document.activeElement && 
        (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA');
      if (isInputFocused) {
        setIsHidden(false);
        return;
      }

      const currentScrollY = window.scrollY;
      if (Math.abs(currentScrollY - lastScrollY) < 10) {
        return;
      }

      if (currentScrollY > lastScrollY && currentScrollY > 50) {
        setIsHidden(true);
      } else if (currentScrollY < lastScrollY) {
        setIsHidden(false);
      }

      lastScrollY = currentScrollY;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, [rawPathname, isMenuOpen]);

  useEffect(() => {
    if (isMenuOpen) {
      setIsHidden(false);
    }
  }, [isMenuOpen]);

  const closeMenu = () => setIsMenuOpen(false);

  const baseLinks: NavigationLink[] = [
    { href: '/marketplace', label: t('marketplace'), requiresCompletion: true },
    { href: '/templates', label: t('collections'), requiresCompletion: true },
    { href: '/mis-plantillas', label: t('myAlbums'), requiresCompletion: true },
    { href: '/intercambios/buscar', label: t('trades'), requiresCompletion: true },
    { href: '/chats', label: t('chats'), requiresCompletion: true },
    { href: '/blog', label: t('blog') },
  ];

  const unauthenticatedLinks: NavigationLink[] = [
    { href: '/albumes', label: t('albums') },
    { href: '/explorar', label: t('marketplace') },
    { href: '/login', label: t('login') },
    { href: '/signup', label: t('signup') },
    { href: '/blog', label: t('blog') },
  ];

  // While loading + wasAuthed, render authenticated links (CSS hides them via auth-dependent)
  // Once loading resolves, show correct links based on actual auth state
  // Before mount, always render [] to match SSR output and avoid hydration mismatch
  const navigationLinks = !hasMounted
    ? []
    : loading
      ? (wasAuthed ? baseLinks : [])
      : (user ? baseLinks : unauthenticatedLinks);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isMenuOpen) closeMenu();
    };
    if (isMenuOpen) {
      document.addEventListener('keydown', handleEscape);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = '';
    };
  }, [isMenuOpen]);

  const handleProtectedNavigation =
    (requiresCompletion?: boolean) =>
      (event: MouseEvent<HTMLAnchorElement>) => {
        // Block navigation for incomplete profiles and redirect to completion page.
        if (
          requiresCompletion &&
          user &&
          !profileLoading &&
          !isComplete
        ) {
          event.preventDefault();
          closeMenu();
          toast.info(t('completeProfile'));
          // Hard redirect — router.push gets stuck due to Next.js 16 transition bug
          window.location.href = `/${locale}/profile/completar`;
          return;
        }

        closeMenu();
      };



  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia('(min-width: 640px)');
    const update = () => {
      const isSm = mq.matches;
      root.style.setProperty('--header-height', isSm ? '5rem' : '4rem');
    };
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  return (
    <>
      {/* Safe Area Top Background Cover to prevent scrolling content from showing under status bar when header is hidden */}
      <div 
        className="fixed top-0 left-0 right-0 z-[101] bg-white dark:bg-gray-900 transition-colors duration-300 md:hidden"
        style={{ height: 'var(--sat, 0px)' }}
        aria-hidden="true"
      />
      <header className={cn(
        "fixed top-0 left-0 right-0 z-[100] bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 shadow-sm transition-transform duration-300 ease-in-out",
        isHidden ? "-translate-y-full md:translate-y-0" : "translate-y-0"
      )} style={{ paddingTop: 'var(--sat, 0px)' }}>


        <div className="container mx-auto px-3 sm:px-4" style={{ paddingRight: 'max(0.75rem, var(--sar, 0px))', paddingLeft: 'max(0.75rem, var(--sal, 0px))' }}>
          <div className="flex h-16 sm:h-20 items-center justify-between gap-2">
            <NavLink
              href={user ? '/dashboard' : '/'}
              className="flex items-center gap-1.5 sm:gap-2.5 font-black uppercase text-gray-900 dark:text-white hover:text-gold dark:hover:text-gold transition-colors focus:outline-none focus:ring-2 focus:ring-gold focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-gray-900 rounded-md px-1 sm:px-1.5 py-1 shrink-0 whitespace-nowrap"
              onClick={closeMenu}
            >
              <div className="relative w-8 h-8 sm:w-11 sm:h-11 xl:w-12 xl:h-12 shrink-0">
                <Image
                  src="/assets/LogoBlanco.png"
                  alt="Logo"
                  fill
                  priority
                  className="object-contain"
                />
              </div>
              <span className="text-xs sm:text-lg lg:text-xl xl:text-2xl tracking-tight whitespace-nowrap hidden min-[375px]:inline">
                {siteConfig.name}
              </span>
            </NavLink>

            <nav
              role="navigation"
              aria-label="Main navigation"
              className="hidden md:flex md:items-center md:gap-1.5 xl:gap-2 auth-dependent min-w-0"
            >
              <ul className="flex items-center gap-0.5 lg:gap-1 xl:gap-1.5">
                {navigationLinks.map(link => (
                  <li key={link.href} className="relative">
                    <NavLink
                      href={link.href}
                      className={cn(
                        'block px-2 lg:px-2.5 xl:px-3.5 py-2 rounded-md font-bold uppercase text-xs xl:text-sm whitespace-nowrap transition-all duration-200',
                        'focus:outline-none focus:ring-2 focus:ring-gold focus:ring-offset-2 focus:ring-offset-white dark:focus:ring-offset-gray-900',
                        'data-[current=page]:bg-gold data-[current=page]:text-black data-[current=page]:dark:text-black',
                        'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gold dark:hover:text-gold'
                      )}
                      onClick={handleProtectedNavigation(link.requiresCompletion)}
                    >
                      {link.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
              {!loading && user ? (
                <div className="ml-2 xl:ml-3 flex items-center gap-1.5 xl:gap-2 shrink-0">
                  <CreditsHeaderChip variant="desktop" />
                  {!profile?.is_pro && (
                    <Link
                      href="/pro"
                      className="inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-1.5 rounded-full text-xs font-black uppercase tracking-wider text-white transition-all hover:scale-105 hover:shadow-lg whitespace-nowrap"
                      style={{
                        background: 'linear-gradient(135deg, #FFC000, #F59E0B)',
                        boxShadow: '0 2px 8px rgba(255,192,0,0.3)',
                      }}
                    >
                      <Crown className="h-3.5 w-3.5" />
                      PRO
                    </Link>
                  )}
                  <NotificationDropdown onOpenRatingModal={handleOpenRatingModal} />
                  {i18nEnabled && <LanguageSelector />}
                  <UserAvatarDropdown isAdmin={isAdmin} />
                </div>
              ) : (
                i18nEnabled && <LanguageSelector />
              )}
            </nav>

            <div className="flex items-center gap-1.5 sm:gap-2 md:hidden auth-dependent shrink-0">
              {i18nEnabled && <LanguageSelector />}
              {!hasMounted || loading ? (
                /* Invisible spacer — match the actual width of bell + avatar to prevent layout shift */
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <div className="w-9 h-9 sm:w-10 sm:h-10" />
                  <div className="w-9 h-9 sm:w-10 sm:h-10" />
                </div>
              ) : (
                user ? (
                  <>
                    <CreditsHeaderChip variant="mobile" />
                    {!profile?.is_pro && (
                      <Link
                        href="/pro"
                        className="p-1.5 rounded-full transition-all hover:scale-110 shrink-0"
                        style={{
                          background: 'linear-gradient(135deg, #FFC000, #F59E0B)',
                          boxShadow: '0 1px 4px rgba(255,192,0,0.4)',
                        }}
                      >
                        <Crown className="h-4 w-4 text-white" />
                      </Link>
                    )}
                    <MobileNotificationIcon />
                    <MobileUserAvatar userId={user.id} />
                  </>
                ) : (
                  !(hasMounted && Capacitor.isNativePlatform()) && (
                    <Link
                      href="/login"
                      className="text-sm font-bold uppercase text-gray-900 dark:text-white px-3 py-1 border-2 border-black dark:border-white rounded-md hover:bg-gold hover:text-black transition-colors"
                    >
                      {t('enter')}
                    </Link>
                  )
                )
              )}
            </div>
          </div>
        </div>



        {/* Rating Modal */}
        {ratingModalElement}
      </header>
    </>
  );
}
