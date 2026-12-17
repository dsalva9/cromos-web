'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Link from '@/components/ui/link';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LayoutDashboard, AlertTriangle, Users, FileText, ShoppingCart, BookTemplate, FlaskConical, Flag, Mail, Settings, BarChart3, Megaphone, Crown, Sparkles } from 'lucide-react';
import AdminGuard from '@/components/AdminGuard';
import { safeStorage } from '@/lib/safeStorage';

export default function AdminLayoutClient({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  useEffect(() => {
    // Force dark mode for admin, override user preference
    const root = document.documentElement;
    root.classList.add('dark');

    // Cleanup: restore user preference when leaving admin
    return () => {
      // Re-apply user's theme preference
      const userTheme = safeStorage.getItem('theme') || 'light';
      if (userTheme === 'light') {
        root.classList.remove('dark');
      } else if (userTheme === 'system') {
        const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        if (!systemPrefersDark) {
          root.classList.remove('dark');
        }
      }
    };
  }, []);

  const getActiveTab = () => {
    if (pathname.includes('/admin/statistics')) return 'statistics';
    if (pathname.includes('/admin/affiliates')) return 'affiliates';
    if (pathname.includes('/admin/promotions')) return 'promotions';
    if (pathname.includes('/admin/reports')) return 'reports';
    if (pathname.includes('/admin/users')) return 'users';
    if (pathname.includes('/admin/audit')) return 'audit';
    if (pathname.includes('/admin/marketplace')) return 'marketplace';
    if (pathname.includes('/admin/templates')) return 'templates';
    if (pathname.includes('/admin/testing-tools')) return 'testing-tools';
    if (pathname.includes('/admin/feature-flags')) return 'feature-flags';
    if (pathname.includes('/admin/newsletter')) return 'newsletter';
    if (pathname.includes('/admin/pro')) return 'pro';
    if (pathname.includes('/admin/settings')) return 'settings';
    return 'dashboard';
  };

  return (
    <AdminGuard>
      <div className="dark min-h-screen bg-[#1F2937]">
        {/* Admin Header */}
        <div className="border-b-2 border-black bg-[#111827]">
          <div className="container mx-auto px-4 py-4">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h1 className="text-2xl font-black uppercase text-white">
                  Admin Panel
                </h1>
                <p className="text-gray-400 text-sm">
                  Platform management and moderation
                </p>
              </div>
            </div>

            {/* Navigation Tabs */}
            <Tabs value={getActiveTab()} className="w-full">
              <TabsList className="flex flex-nowrap md:flex-wrap h-auto w-full items-center justify-start gap-1 overflow-x-auto md:overflow-visible bg-[#1F2937] border border-zinc-800 p-1.5 scrollbar-hide">
                <Link href="/admin/dashboard" className="shrink-0">
                  <TabsTrigger
                    value="dashboard"
                    className="shrink-0 px-2.5 py-1.5 text-xs sm:text-sm data-[state=active]:bg-gold data-[state=active]:text-black"
                  >
                    <LayoutDashboard className="h-4 w-4 mr-1.5" />
                    Dashboard
                  </TabsTrigger>
                </Link>

                <Link href="/admin/statistics" className="shrink-0">
                  <TabsTrigger
                    value="statistics"
                    className="shrink-0 px-2.5 py-1.5 text-xs sm:text-sm data-[state=active]:bg-gold data-[state=active]:text-black"
                  >
                    <BarChart3 className="h-4 w-4 mr-1.5" />
                    Statistics
                  </TabsTrigger>
                </Link>

                <Link href="/admin/affiliates" className="shrink-0">
                  <TabsTrigger
                    value="affiliates"
                    className="shrink-0 px-2.5 py-1.5 text-xs sm:text-sm data-[state=active]:bg-gold data-[state=active]:text-black"
                  >
                    <Megaphone className="h-4 w-4 mr-1.5" />
                    Affiliates
                  </TabsTrigger>
                </Link>

                <Link href="/admin/promotions" className="shrink-0">
                  <TabsTrigger
                    value="promotions"
                    className="shrink-0 px-2.5 py-1.5 text-xs sm:text-sm data-[state=active]:bg-gold data-[state=active]:text-black"
                  >
                    <Sparkles className="h-4 w-4 mr-1.5" />
                    Promotions
                  </TabsTrigger>
                </Link>

                <Link href="/admin/reports" className="shrink-0">
                  <TabsTrigger
                    value="reports"
                    className="shrink-0 px-2.5 py-1.5 text-xs sm:text-sm data-[state=active]:bg-gold data-[state=active]:text-black"
                  >
                    <AlertTriangle className="h-4 w-4 mr-1.5" />
                    Reports
                  </TabsTrigger>
                </Link>

                <Link href="/admin/users" className="shrink-0">
                  <TabsTrigger
                    value="users"
                    className="shrink-0 px-2.5 py-1.5 text-xs sm:text-sm data-[state=active]:bg-gold data-[state=active]:text-black"
                  >
                    <Users className="h-4 w-4 mr-1.5" />
                    Users
                  </TabsTrigger>
                </Link>

                <Link href="/admin/pro" className="shrink-0">
                  <TabsTrigger
                    value="pro"
                    className="shrink-0 px-2.5 py-1.5 text-xs sm:text-sm data-[state=active]:bg-gold data-[state=active]:text-black"
                  >
                    <Crown className="h-4 w-4 mr-1.5" />
                    PRO
                  </TabsTrigger>
                </Link>

                <Link href="/admin/marketplace" className="shrink-0">
                  <TabsTrigger
                    value="marketplace"
                    className="shrink-0 px-2.5 py-1.5 text-xs sm:text-sm data-[state=active]:bg-gold data-[state=active]:text-black"
                  >
                    <ShoppingCart className="h-4 w-4 mr-1.5" />
                    Marketplace
                  </TabsTrigger>
                </Link>

                <Link href="/admin/templates" className="shrink-0">
                  <TabsTrigger
                    value="templates"
                    className="shrink-0 px-2.5 py-1.5 text-xs sm:text-sm data-[state=active]:bg-gold data-[state=active]:text-black"
                  >
                    <BookTemplate className="h-4 w-4 mr-1.5" />
                    Plantillas
                  </TabsTrigger>
                </Link>

                <Link href="/admin/audit" className="shrink-0">
                  <TabsTrigger
                    value="audit"
                    className="shrink-0 px-2.5 py-1.5 text-xs sm:text-sm data-[state=active]:bg-gold data-[state=active]:text-black"
                  >
                    <FileText className="h-4 w-4 mr-1.5" />
                    Audit Log
                  </TabsTrigger>
                </Link>

                <Link href="/admin/testing-tools" className="shrink-0">
                  <TabsTrigger
                    value="testing-tools"
                    className="shrink-0 px-2.5 py-1.5 text-xs sm:text-sm data-[state=active]:bg-gold data-[state=active]:text-black"
                  >
                    <FlaskConical className="h-4 w-4 mr-1.5" />
                    Testing Tools
                  </TabsTrigger>
                </Link>

                <Link href="/admin/feature-flags" className="shrink-0">
                  <TabsTrigger
                    value="feature-flags"
                    className="shrink-0 px-2.5 py-1.5 text-xs sm:text-sm data-[state=active]:bg-gold data-[state=active]:text-black"
                  >
                    <Flag className="h-4 w-4 mr-1.5" />
                    Flags
                  </TabsTrigger>
                </Link>

                <Link href="/admin/newsletter" className="shrink-0">
                  <TabsTrigger
                    value="newsletter"
                    className="shrink-0 px-2.5 py-1.5 text-xs sm:text-sm data-[state=active]:bg-gold data-[state=active]:text-black"
                  >
                    <Mail className="h-4 w-4 mr-1.5" />
                    Newsletter
                  </TabsTrigger>
                </Link>

                <Link href="/admin/settings" className="shrink-0">
                  <TabsTrigger
                    value="settings"
                    className="shrink-0 px-2.5 py-1.5 text-xs sm:text-sm data-[state=active]:bg-gold data-[state=active]:text-black"
                  >
                    <Settings className="h-4 w-4 mr-1.5" />
                    Settings
                  </TabsTrigger>
                </Link>
              </TabsList>
            </Tabs>
          </div>
        </div>

        {/* Content */}
        {children}
      </div>
    </AdminGuard>
  );
}
