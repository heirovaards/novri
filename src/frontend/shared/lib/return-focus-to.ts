/** How long to wait for a closing dialog to let go of focus before giving up. */
const focusReleaseTimeoutMs = 600;

/**
 * Puts focus back on `element` after a dialog closes (DESIGN §11.5).
 *
 * Needed because Radix's own restoration does not fire in this stack (`radix-ui` 1.8.1 with React
 * 19.3): closing a dialog or sheet leaves focus on `<body>`, verified by probing `activeElement`
 * after an Escape on both a mouse-opened and a keyboard-opened dialog. Callers that own both the
 * trigger and the open state therefore restore focus themselves.
 *
 * Waits for focus to come loose first, rather than acting on the next frame: the dialog animates
 * out over ~200 ms and its content keeps focus while it does, so a single frame later the focus is
 * still inside the dialog and moving it then would be undone. Once focus is loose — on `<body>`,
 * nowhere, or on a detached node — the element gets it. If something else holds focus for the whole
 * window the user has moved on, and nothing is taken from them.
 */
export function returnFocusTo(element: HTMLElement | null): void {
  if (!element) return;
  const deadline = Date.now() + focusReleaseTimeoutMs;

  function attempt() {
    const active = document.activeElement;
    if (!active || active === document.body || !active.isConnected) {
      if (element?.isConnected) element.focus();
      return;
    }
    if (Date.now() < deadline) requestAnimationFrame(attempt);
  }

  requestAnimationFrame(attempt);
}
