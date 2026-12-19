'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Guards closing a form or leaving a page that has unsaved edits (FR-08 AC12, Phase 18 Step 4).
 * - `requestClose` is the boolean `EntitySheet.onBeforeClose` expects.
 * - `beforeunload` covers full browser reload / tab close.
 * - Capture-phase link click interception covers in-app Next.js `<Link>` navigation so clicking
 *   sidebar/topbar links while dirty opens the same `ConfirmDialog` before navigating away.
 */
export function useUnsavedChangesGuard({ isDirty, onDiscard }: { isDirty: boolean; onDiscard: () => void }) {
  const router = useRouter();
  const [isPrompting, setIsPrompting] = useState(false);
  const pendingHrefRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isDirty) return;

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
    }

    function handleDocumentClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const target = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!(target instanceof HTMLAnchorElement)) return;
      if (target.target && target.target !== '_self') return;
      if (target.hasAttribute('download')) return;

      let destination: URL;
      try {
        destination = new URL(target.href, window.location.href);
      } catch {
        return;
      }
      if (destination.origin !== window.location.origin) return;
      if (destination.pathname === window.location.pathname && destination.search === window.location.search) return;

      event.preventDefault();
      event.stopPropagation();
      pendingHrefRef.current = `${destination.pathname}${destination.search}${destination.hash}`;
      setIsPrompting(true);
    }

    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('click', handleDocumentClick, true);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('click', handleDocumentClick, true);
    };
  }, [isDirty]);

  /** Returns true when closing is safe; false means "ask first", and the prompt is now open. */
  const requestClose = useCallback(() => {
    if (!isDirty) return true;
    pendingHrefRef.current = null;
    setIsPrompting(true);
    return false;
  }, [isDirty]);

  const discard = useCallback(() => {
    const nextHref = pendingHrefRef.current;
    pendingHrefRef.current = null;
    setIsPrompting(false);
    onDiscard();
    if (nextHref) router.push(nextHref);
  }, [onDiscard, router]);

  const keepEditing = useCallback(() => {
    pendingHrefRef.current = null;
    setIsPrompting(false);
  }, []);

  return { requestClose, isPrompting, discard, keepEditing };
}
