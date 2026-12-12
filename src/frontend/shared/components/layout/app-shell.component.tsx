'use client';

import { useEffect, useState } from 'react';
import type { SessionUser } from '@shared/types/session-user.type';
import type { ResolvedPeriod } from '@shared/types/period.type';
import type { NotificationCounts } from '@backend/features/notifications/queries/get-notification-counts.query';
import { navItems } from '../../navigation/nav-items';
import { filterNavItems } from '../../navigation/filter-nav-items';
import { AppSidebar } from './app-sidebar.component';
import { AppTopbar } from './app-topbar.component';

type ViewportBand = 'desktop' | 'compact' | 'overlay';

function detectViewportBand(): ViewportBand {
  if (typeof window === 'undefined') return 'desktop';
  if (window.matchMedia('(min-width: 1280px)').matches) return 'desktop';
  if (window.matchMedia('(min-width: 1024px)').matches) return 'compact';
  return 'overlay';
}

export function AppShell({
  user,
  activePeriod,
  notifications,
  initialCollapsed,
  children,
}: {
  user: SessionUser;
  activePeriod: ResolvedPeriod | null;
  notifications: NotificationCounts;
  initialCollapsed: boolean;
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [viewportBand, setViewportBand] = useState<ViewportBand>('desktop');
  const [compactOverride, setCompactOverride] = useState<boolean | null>(null);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const navGroups = filterNavItems(navItems, user);

  // Responsive sidebar per DESIGN §12: >=1280 full (cookie-remembered), 1024-1279 auto-collapsed
  // to icon rail, <1024 overlay drawer closed by default.
  useEffect(() => {
    const mqDesktop = window.matchMedia('(min-width: 1280px)');
    const mqCompact = window.matchMedia('(min-width: 1024px)');

    function syncBand() {
      const next = detectViewportBand();
      setViewportBand(next);
      if (next !== 'overlay') setOverlayOpen(false);
      if (next !== 'compact') setCompactOverride(null);
    }

    syncBand();
    mqDesktop.addEventListener('change', syncBand);
    mqCompact.addEventListener('change', syncBand);
    return () => {
      mqDesktop.removeEventListener('change', syncBand);
      mqCompact.removeEventListener('change', syncBand);
    };
  }, []);

  useEffect(() => {
    if (!overlayOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOverlayOpen(false);
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [overlayOpen]);

  const effectiveCollapsed = viewportBand === 'compact' ? (compactOverride ?? true) : collapsed;

  function toggleSidebar() {
    if (viewportBand === 'overlay') {
      setOverlayOpen((prev) => !prev);
      return;
    }
    if (viewportBand === 'compact') {
      setCompactOverride((prev) => !(prev ?? true));
      return;
    }
    const next = !collapsed;
    setCollapsed(next);
    const secureFlag = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `sidebar-collapsed=${next}; path=/; max-age=31536000; SameSite=Lax${secureFlag}`;
  }

  return (
    <div className="flex min-h-screen bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:outline-2 focus:outline-offset-2 focus:outline-ring"
      >
        Langsung ke konten utama
      </a>

      {viewportBand === 'overlay' ? (
        overlayOpen ? (
          <>
            <button
              type="button"
              aria-label="Tutup menu navigasi"
              onClick={() => setOverlayOpen(false)}
              className="fixed inset-0 z-40 bg-black/50"
            />
            <div className="fixed inset-y-0 left-0 z-50 flex shadow-xl">
              <AppSidebar
                groups={navGroups}
                collapsed={false}
                notifications={notifications}
                onNavigate={() => setOverlayOpen(false)}
              />
            </div>
          </>
        ) : null
      ) : (
        <AppSidebar groups={navGroups} collapsed={effectiveCollapsed} notifications={notifications} />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <AppTopbar
          user={user}
          activePeriod={activePeriod}
          notifications={notifications}
          sidebarExpanded={viewportBand === 'overlay' ? overlayOpen : !effectiveCollapsed}
          onToggleSidebar={toggleSidebar}
        />
        {/* `tabIndex={-1}`: the skip link and `EntitySheet`'s focus return both call `.focus()` on
            this element, which a bare <main> ignores. */}
        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 px-4 py-4 outline-none lg:px-6 lg:py-6">
          {children}
        </main>
        <footer className="border-t border-border px-4 py-3 text-xs text-muted-foreground lg:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>© 2026 Program Studi Sistem Informasi · Universitas Katolik Indonesia Atma Jaya</span>
            <span>v0.1.0</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
