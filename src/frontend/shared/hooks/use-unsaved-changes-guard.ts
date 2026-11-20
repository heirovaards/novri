'use client';

import { useCallback, useEffect, useState } from 'react';

/**
 * Guards closing a form that has unsaved edits (FR-08 AC12). It does not close anything itself:
 * `requestClose` is the boolean `EntitySheet.onBeforeClose` expects, and when it blocks, the
 * caller renders `ConfirmDialog` from `isPrompting` so the question uses the project's own dialog
 * rather than a native `confirm`. The `beforeunload` listener covers a real page unload, where
 * only the browser's own dialog is possible.
 */
export function useUnsavedChangesGuard({ isDirty, onDiscard }: { isDirty: boolean; onDiscard: () => void }) {
  const [isPrompting, setIsPrompting] = useState(false);

  useEffect(() => {
    if (!isDirty) return;

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
    }

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  /** Returns true when closing is safe; false means "ask first", and the prompt is now open. */
  const requestClose = useCallback(() => {
    if (!isDirty) return true;
    setIsPrompting(true);
    return false;
  }, [isDirty]);

  const discard = useCallback(() => {
    setIsPrompting(false);
    onDiscard();
  }, [onDiscard]);

  const keepEditing = useCallback(() => setIsPrompting(false), []);

  return { requestClose, isPrompting, discard, keepEditing };
}
