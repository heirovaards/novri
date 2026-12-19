const DEFAULT_MIN_SECONDS = 60;
const DEFAULT_MAX_SECONDS = 180;

export type DemoWindow = { minSeconds: number; maxSeconds: number };

function parseSeconds(raw: string | undefined, fallback: number): number {
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}

export function resolveDemoWindow(): DemoWindow {
  let minSeconds = parseSeconds(process.env.DEMO_LOGOUT_MIN_SECONDS, DEFAULT_MIN_SECONDS);
  let maxSeconds = parseSeconds(process.env.DEMO_LOGOUT_MAX_SECONDS, DEFAULT_MAX_SECONDS);

  // An inverted pair is a typo rather than an intent, and clamping one end of it would silently
  // produce a window nobody asked for. Both ends go back to the defaults instead.
  if (minSeconds > maxSeconds) {
    minSeconds = DEFAULT_MIN_SECONDS;
    maxSeconds = DEFAULT_MAX_SECONDS;
  }

  // The window has no upper bound of its own: `authInstance` sets `disableSessionRefresh` in demo
  // mode, so a deadline of any length survives instead of being rolled forward on the next
  // request. A visitor-facing window of an hour is as safe here as a one-minute testing window.
  return { minSeconds, maxSeconds };
}
