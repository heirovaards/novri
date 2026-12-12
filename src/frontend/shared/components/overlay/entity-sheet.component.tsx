'use client';

import { useEffect } from 'react';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '../ui/sheet';
import { StatusBadge } from '../lkps/status-badge.component';
import type { StatusKey } from '../lkps/status-badge.component';
import { workScreenAddButtonId } from '../../lib/work-screen-add-button-id';

/** How long to wait for the reopened work screen to render its add button again. */
const focusReturnTimeoutMs = 1_000;

/**
 * DESIGN §11.5 wants focus back on the opener when a sheet closes, and Radix does that by holding a
 * reference to the element that was focused when the sheet opened. That reference is dead here: the
 * sheet is addressed by the `?entri=` search param, so closing it is a router navigation, the
 * route's `loading.tsx` skeleton replaces the page's DOM, and the captured node is detached by the
 * time Radix focuses it — which silently leaves focus on `<body>`.
 *
 * So focus is placed deliberately once the new DOM arrives: on the work screen's add button, which
 * is the opener in the common case and a sensible landing point when the opener was a table row the
 * same navigation replaced. It yields immediately if anything else has taken focus meanwhile, and
 * falls back to the main region if the screen has no add button (a read-only or locked period).
 */
function returnFocusAfterClose() {
  const deadline = Date.now() + focusReturnTimeoutMs;

  function attempt() {
    if (document.activeElement && document.activeElement !== document.body) return;
    const addButton = document.getElementById(workScreenAddButtonId);
    if (addButton) {
      addButton.focus();
      return;
    }
    if (Date.now() < deadline) {
      requestAnimationFrame(attempt);
      return;
    }
    document.getElementById('main-content')?.focus();
  }

  requestAnimationFrame(attempt);
}

export function EntitySheet({
  open,
  onOpenChange,
  title,
  status,
  width = 640,
  children,
  footer,
  onBeforeClose,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  status?: StatusKey;
  width?: number;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Return false to block closing. Wired to the real unsaved-changes guard in Phase 06. */
  onBeforeClose?: () => boolean;
}) {
  function handleOpenChange(next: boolean) {
    if (!next && onBeforeClose && !onBeforeClose()) return;
    onOpenChange(next);
  }

  // The work panels drop this component entirely when the search param clears, so the close is an
  // unmount rather than an `open` flip — hence the cleanup rather than an effect on `open`.
  useEffect(() => returnFocusAfterClose, []);

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        aria-describedby={undefined}
        style={{ '--sheet-max-w': `${width}px` } as React.CSSProperties}
        className="flex w-full max-w-none flex-col gap-0 p-0 sm:max-w-none lg:max-w-(--sheet-max-w)"
      >
        <SheetHeader className="flex-row items-center gap-2 border-b border-border px-6 py-4">
          <SheetTitle>{title}</SheetTitle>
          {status ? <StatusBadge status={status} /> : null}
        </SheetHeader>
        <div className="flex-1 overflow-y-auto px-6 py-4">{children}</div>
        {footer ? <div className="sticky bottom-0 border-t border-border bg-card px-6 py-3">{footer}</div> : null}
      </SheetContent>
    </Sheet>
  );
}
