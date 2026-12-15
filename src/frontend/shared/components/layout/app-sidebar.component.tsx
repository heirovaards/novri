'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from 'cn';
import type { NavGroup } from '../../navigation/nav-items';
import type { NotificationCounts } from '@backend/features/notifications/queries/get-notification-counts.query';

export function AppSidebar({
  groups,
  collapsed,
  notifications,
  onNavigate,
}: {
  groups: NavGroup[];
  collapsed: boolean;
  /** Badges the one nav item whose href matches, never a new NavItem field — today that is only
   * ever the Verifikasi item, since the Tugas Saya notification href carries a `#` fragment that
   * never equals a plain nav href. */
  notifications: NotificationCounts;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <aside
      aria-label="Sidebar navigasi"
      className={cn('flex shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-all', collapsed ? 'w-16' : 'w-[250px]')}
    >
      <div className="flex h-14 items-center gap-2 border-b border-sidebar-border px-4">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-sm font-bold text-primary-foreground">LK</span>
        {collapsed ? null : (
          <div className="flex flex-col leading-tight">
            <span className="text-base font-bold text-sidebar-foreground">LKPS</span>
            <span className="text-xs text-sidebar-muted">Atma Jaya</span>
          </div>
        )}
      </div>
      <nav aria-label="Navigasi utama" className="flex-1 overflow-y-auto py-2">
        {groups.map((group) => (
          <div key={group.label} className="mb-2">
            {collapsed ? null : <p className="px-4 py-1 text-[12px] font-semibold tracking-wide text-sidebar-muted uppercase">{group.label}</p>}
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname?.startsWith(`${item.href}/`);
              const badgeCount = item.href === notifications.href && notifications.count > 0 ? notifications.count : null;
              const tooltipText = item.soon ? `${item.label} — sedang dibangun` : collapsed ? item.label : undefined;
              const ariaLabel = collapsed
                ? badgeCount !== null
                  ? `${item.label} (${badgeCount})`
                  : item.label
                : undefined;

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? 'page' : undefined}
                  aria-label={ariaLabel}
                  title={tooltipText}
                  className={cn(
                    'hover:bg-sidebar-accent focus-visible:outline-sidebar-ring relative flex h-[38px] items-center gap-3 border-l-[3px] pr-3 pl-[13px] text-sm focus-visible:outline-2 focus-visible:outline-offset-[-2px]',
                    active ? 'border-sidebar-primary bg-accent font-semibold text-brand-800' : 'border-transparent text-sidebar-foreground',
                    item.soon && !active && 'text-sidebar-foreground/60',
                  )}
                >
                  <Icon aria-hidden className="size-[18px] shrink-0" />
                  {collapsed ? (
                    badgeCount !== null ? (
                      <span
                        aria-hidden
                        className={cn(
                          'absolute top-1 left-7 rounded-full px-1 text-[10px] font-semibold',
                          active ? 'bg-brand-700 text-white' : 'text-sidebar-muted',
                        )}
                      >
                        {badgeCount > 99 ? '99+' : badgeCount}
                      </span>
                    ) : null
                  ) : (
                    <>
                      <span className="flex-1 truncate">{item.label}</span>
                      {item.soon ? <span className="bg-sidebar-muted/20 text-sidebar-muted shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase">Segera</span> : null}
                      {badgeCount !== null ? (
                        <span
                          className={cn(
                            'shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold',
                            active ? 'bg-brand-700 text-white' : 'text-sidebar-muted',
                          )}
                        >
                          {badgeCount > 99 ? '99+' : badgeCount}
                        </span>
                      ) : null}
                    </>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
    </aside>
  );
}
