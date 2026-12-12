import Link from 'next/link';
import { Bell } from 'lucide-react';
import type { NotificationCounts } from '@backend/features/notifications/queries/get-notification-counts.query';
import { Button } from '../ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/tooltip';

/**
 * Topbar bell (DESIGN §6.1, PRD FR-17): links to the verification queue for a Kaprodi, or to the
 * caller's own "Tugas Saya" section otherwise (`getNotificationCountsQuery` picks the href).
 * Server-rendered count, no polling (phase file §6).
 *
 * The count sits in the label as `Notifikasi: 4`, never `Notifikasi (4)`: axe's
 * `label-content-name-mismatch` strips parentheticals from the accessible name before comparing it
 * with the visible badge text, so the bracketed form reads as a serious violation. The badge stays
 * `aria-hidden` on top of that so a screen reader announces the count once, from the label, rather
 * than twice.
 */
export function NotificationBell({ notifications }: { notifications: NotificationCounts }) {
  const label = notifications.count > 0 ? `Notifikasi: ${notifications.count}` : 'Notifikasi';
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" className="relative" aria-label={label} asChild>
            <Link href={notifications.href}>
              <Bell className="size-4" />
              {notifications.count > 0 ? (
                <span
                  aria-hidden
                  className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white"
                >
                  {notifications.count > 99 ? '99+' : notifications.count}
                </span>
              ) : null}
            </Link>
          </Button>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
