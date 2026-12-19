import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkActionGuards } from './check-action-guards';

let root: string;

function makeAction(relPath: string, content: string): void {
  const fullPath = join(root, relPath);
  mkdirSync(join(fullPath, '..'), { recursive: true });
  writeFileSync(fullPath, content);
}

afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true });
});

describe('checkActionGuards', () => {
  it('passes an action guarded with requireActorCapability', () => {
    root = mkdtempSync(join(tmpdir(), 'lkps-action-guards-pass-cap-'));
    makeAction(
      'src/backend/features/demo/actions/create-demo.action.ts',
      `
      'use server';
      export async function createDemoAction() {
        return runAction(async () => {
          await requireActorCapability('entries.manage_all');
          return true;
        });
      }
      `,
    );

    expect(checkActionGuards(root)).toEqual([]);
  });

  it('passes an action guarded with requireActor plus canPerform or ownership assertion', () => {
    root = mkdtempSync(join(tmpdir(), 'lkps-action-guards-pass-actor-'));
    makeAction(
      'src/backend/features/demo/actions/delete-demo.action.ts',
      `
      'use server';
      export async function deleteDemoAction() {
        return runAction(async () => {
          const actor = await requireActor();
          if (!canPerform(actor, 'entries.manage_all')) throw new Error('FORBIDDEN');
        });
      }
      `,
    );

    expect(checkActionGuards(root)).toEqual([]);
  });

  it('passes a thin action that purely delegates to another guarded action', () => {
    root = mkdtempSync(join(tmpdir(), 'lkps-action-guards-pass-delegate-'));
    makeAction(
      'src/backend/features/demo/actions/submit-demo.action.ts',
      `
      'use server';
      import { submitEntryAction } from '../../verification/actions/submit-entry.action';
      export async function submitDemoAction(input: unknown) {
        return submitEntryAction(input);
      }
      `,
    );

    expect(checkActionGuards(root)).toEqual([]);
  });

  it('passes allowlisted auth lifecycle actions and self-scoped change-password', () => {
    root = mkdtempSync(join(tmpdir(), 'lkps-action-guards-pass-auth-'));
    makeAction(
      'src/backend/features/auth/actions/sign-in.action.ts',
      `'use server'; export async function signInAction() { return null; }`,
    );
    makeAction(
      'src/backend/features/auth/actions/sign-out.action.ts',
      `'use server'; export async function signOutAction() { return null; }`,
    );
    makeAction(
      'src/backend/features/auth/actions/change-password.action.ts',
      `'use server'; export async function changePasswordAction() { await requireActor(); }`,
    );

    expect(checkActionGuards(root)).toEqual([]);
  });

  it('fails an action with no auth guard at all', () => {
    root = mkdtempSync(join(tmpdir(), 'lkps-action-guards-fail-none-'));
    makeAction(
      'src/backend/features/demo/actions/unsafe-demo.action.ts',
      `
      'use server';
      export async function unsafeDemoAction() {
        return runAction(async () => true);
      }
      `,
    );

    const violations = checkActionGuards(root);
    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain('missing server-side auth guard');
  });

  it('fails an action with requireActor only and no capability or ownership check', () => {
    root = mkdtempSync(join(tmpdir(), 'lkps-action-guards-fail-actor-only-'));
    makeAction(
      'src/backend/features/demo/actions/weak-demo.action.ts',
      `
      'use server';
      export async function weakDemoAction() {
        return runAction(async () => {
          await requireActor();
          return true;
        });
      }
      `,
    );

    const violations = checkActionGuards(root);
    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain('without a capability or ownership check');
  });

  it('fails an action that calls redirect-based requireSessionUser or requireCapability', () => {
    root = mkdtempSync(join(tmpdir(), 'lkps-action-guards-fail-redirect-'));
    makeAction(
      'src/backend/features/demo/actions/redirect-demo.action.ts',
      `
      'use server';
      export async function redirectDemoAction() {
        return runAction(async () => {
          await requireSessionUser();
          return true;
        });
      }
      `,
    );

    const violations = checkActionGuards(root);
    expect(violations.some((v) => v.includes('requireSessionUser'))).toBe(true);
  });

  it('fails an action that delegates to another action while also touching db directly', () => {
    root = mkdtempSync(join(tmpdir(), 'lkps-action-guards-fail-hybrid-'));
    makeAction(
      'src/backend/features/demo/actions/hybrid-demo.action.ts',
      `
      'use server';
      import { db } from '../../../db/client';
      import { submitEntryAction } from '../../verification/actions/submit-entry.action';
      export async function hybridDemoAction(input: unknown) {
        void db;
        return submitEntryAction(input);
      }
      `,
    );

    const violations = checkActionGuards(root);
    expect(violations).toHaveLength(1);
    expect(violations[0]).toContain('missing server-side auth guard');
  });
});
