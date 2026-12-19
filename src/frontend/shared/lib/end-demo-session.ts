export type DemoSessionTeardown = {
  signOut: () => Promise<unknown>;
  clearStorage: () => void;
  redirect: () => void;
};

/**
 * The teardown a demo session runs when its deadline passes, with its collaborators injected so
 * the ordering and the failure handling can be tested outside a browser.
 *
 * Every step is isolated from the next. The session is already dead server-side by the time this
 * runs, so a sign-out that fails or a storage API that throws (a browser with site data blocked)
 * must not keep the user on a page they are no longer authorised to see — the redirect runs
 * either way, and runs last so nothing it unloads can cancel the two steps before it.
 */
export async function endDemoSession({ signOut, clearStorage, redirect }: DemoSessionTeardown): Promise<void> {
  try {
    await signOut();
  } catch {
    // already expired server-side; leaving the page is what matters
  }

  try {
    clearStorage();
  } catch {
    // site data blocked; the hard navigation still discards the in-memory router cache
  }

  redirect();
}
