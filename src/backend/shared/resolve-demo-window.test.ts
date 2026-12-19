import { afterEach, describe, expect, it } from 'vitest';
import { resolveDemoWindow } from './resolve-demo-window';

const keys = ['DEMO_LOGOUT_MIN_SECONDS', 'DEMO_LOGOUT_MAX_SECONDS'] as const;
const original = Object.fromEntries(keys.map((key) => [key, process.env[key]]));

afterEach(() => {
  for (const key of keys) {
    const value = original[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

function setWindow(min: string | undefined, max: string | undefined): void {
  if (min === undefined) delete process.env.DEMO_LOGOUT_MIN_SECONDS;
  else process.env.DEMO_LOGOUT_MIN_SECONDS = min;
  if (max === undefined) delete process.env.DEMO_LOGOUT_MAX_SECONDS;
  else process.env.DEMO_LOGOUT_MAX_SECONDS = max;
}

describe('resolveDemoWindow', () => {
  it('defaults to 60-180 seconds when neither dial is set', () => {
    setWindow(undefined, undefined);
    expect(resolveDemoWindow()).toEqual({ minSeconds: 60, maxSeconds: 180 });
  });

  it('uses a custom pair', () => {
    setWindow('5', '9');
    expect(resolveDemoWindow()).toEqual({ minSeconds: 5, maxSeconds: 9 });
  });

  it('falls back to both defaults when the pair is inverted', () => {
    setWindow('200', '10');
    expect(resolveDemoWindow()).toEqual({ minSeconds: 60, maxSeconds: 180 });
  });

  it('falls back per dial when a value is non-numeric, empty or not positive', () => {
    setWindow('abc', '');
    expect(resolveDemoWindow()).toEqual({ minSeconds: 60, maxSeconds: 180 });

    setWindow('0', '-4');
    expect(resolveDemoWindow()).toEqual({ minSeconds: 60, maxSeconds: 180 });
  });

  it('applies a long visitor-facing window unchanged, since demo mode disables session refresh', () => {
    setWindow('600', '1800');
    expect(resolveDemoWindow()).toEqual({ minSeconds: 600, maxSeconds: 1800 });
  });
});
