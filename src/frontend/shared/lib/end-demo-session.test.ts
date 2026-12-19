import { describe, expect, it, vi } from 'vitest';
import { endDemoSession } from './end-demo-session';

function deps(overrides: Partial<Parameters<typeof endDemoSession>[0]> = {}) {
  return {
    signOut: vi.fn(async () => undefined),
    clearStorage: vi.fn(),
    redirect: vi.fn(),
    ...overrides,
  };
}

describe('endDemoSession', () => {
  it('signs out, clears storage, then redirects', async () => {
    const d = deps();
    await endDemoSession(d);

    expect(d.signOut).toHaveBeenCalledOnce();
    expect(d.clearStorage).toHaveBeenCalledOnce();
    expect(d.redirect).toHaveBeenCalledOnce();
  });

  it('redirects last, so the navigation cannot cancel the steps before it', async () => {
    const order: string[] = [];
    await endDemoSession({
      signOut: async () => void order.push('signOut'),
      clearStorage: () => void order.push('clearStorage'),
      redirect: () => void order.push('redirect'),
    });

    expect(order).toEqual(['signOut', 'clearStorage', 'redirect']);
  });

  it('still clears storage and redirects when the sign-out call fails', async () => {
    const d = deps({ signOut: vi.fn(async () => { throw new Error('network down'); }) });
    await expect(endDemoSession(d)).resolves.toBeUndefined();

    expect(d.clearStorage).toHaveBeenCalledOnce();
    expect(d.redirect).toHaveBeenCalledOnce();
  });

  it('still redirects when the storage API throws, as it does with site data blocked', async () => {
    const d = deps({ clearStorage: vi.fn(() => { throw new DOMException('denied', 'SecurityError'); }) });
    await expect(endDemoSession(d)).resolves.toBeUndefined();

    expect(d.redirect).toHaveBeenCalledOnce();
  });
});
