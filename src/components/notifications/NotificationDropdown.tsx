/**
 * NotificationDropdown Component
 * Sprint 15: Notifications System
 * Mini notification panel for the header
 */

'use client';

import React, { useState } from 'react';
import { useTranslations } from 'next-intl';
import Link from '@/components/ui/link';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { NotificationCard } from './NotificationCard';
import { useNotifications } from '@/hooks/notifications/useNotifications';
import { Bell, BellRing, ExternalLink } from 'lucide-react';

interface NotificationDropdownProps {
  /** Maximum number of notifications to show in dropdown */
  maxItems?: number;
  /** Callback to open rating modal from notification */
  onOpenRatingModal?: (userId: string, nickname: string) => void;
  /** Controlled open state (optional, for coordination with other dropdowns) */
  open?: boolean;
  /** Controlled open change handler (optional, for coordination with other dropdowns) */
  onOpenChange?: (open: boolean) => void;
}

export function NotificationDropdown({ maxItems = 5, onOpenRatingModal, open: controlledOpen, onOpenChange }: NotificationDropdownProps) {
  const { unreadNotifications, unreadCount, markAsRead, loading } = useNotifications();
  const [internalOpen, setInternalOpen] = useState(false);
  const t = useTranslations('notifications');

  // Use controlled state if provided, otherwise use internal state
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setIsOpen = onOpenChange || setInternalOpen;

  const displayNotifications = unreadNotifications.slice(0, maxItems);
  const hasMore = unreadNotifications.length > maxItems;

  const handleMarkAsRead = (id: number) => {
    markAsRead(id);
  };

  const handleOpenRatingModal = (userId: string, nickname: string) => {
    setIsOpen(false); // Close dropdown
    onOpenRatingModal?.(userId, nickname);
  };

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={t('title')}
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <Badge
              variant="destructive"
              className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 text-xs"
            >
              {unreadCount > 99 ? '99+' : unreadCount}
            </Badge>
          )}
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-96 max-w-[calc(100vw-2rem)] z-[101]">
        <DropdownMenuLabel className="flex items-center justify-between">
          <span>{t('title')}</span>
          {unreadCount > 0 && (
            <Badge variant="secondary" className="text-xs">
              {unreadCount} {unreadCount === 1 ? t('new_one') : t('new_other')}
            </Badge>
          )}
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        {/* Loading State */}
        {loading && (
          <div className="p-4 text-center text-sm text-comic-muted">
            {t('loading')}
          </div>
        )}

        {/* Empty State */}
        {!loading && displayNotifications.length === 0 && (
          <div className="p-6 text-center">
            <Bell className="h-12 w-12 mx-auto text-comic-muted mb-2 opacity-50" />
            <p className="text-sm text-comic-muted">
              {t('empty')}
            </p>
          </div>
        )}

        {/* Notifications List */}
        {!loading && displayNotifications.length > 0 && (
          <div className="max-h-96 overflow-y-auto">
            {displayNotifications.map((notification) => (
              <div
                key={notification.id}
                className="border-b last:border-b-0"
              >
                <NotificationCard
                  notification={notification}
                  onMarkAsRead={handleMarkAsRead}
                  onOpenRatingModal={handleOpenRatingModal}
                  onNavigate={() => setIsOpen(false)}
                  compact={false}
                />
              </div>
            ))}
          </div>
        )}

        {/* View All Link - Always visible */}
        {!loading && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link
                href="/profile/notifications"
                className="w-full flex items-center justify-center gap-2 py-2 text-center font-medium text-comic-accent"
                onClick={() => setIsOpen(false)}
              >
                {t('viewAll')}
                <ExternalLink className="h-4 w-4" />
              </Link>
            </DropdownMenuItem>
            {hasMore && (
              <div className="px-2 pb-1.5 text-xs text-center text-comic-muted">
                {t('andMore', { count: unreadNotifications.length - maxItems })}
              </div>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link
                href="/alertas"
                className="w-full flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold text-gray-700 dark:text-gray-300 hover:text-gold dark:hover:text-gold"
                onClick={() => setIsOpen(false)}
              >
                <BellRing className="h-3.5 w-3.5 text-gold" />
                <span>{t('manageAlerts')}</span>
              </Link>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
