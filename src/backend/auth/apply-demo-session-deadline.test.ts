import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { getTestDb } from '../../../tests/helpers/get-test-db';
import { createTestUserRow } from '../../../tests/helpers/create-test-user-row';
import { session } from '../db/auth-schema';
import { applyDemoSessionDeadline } from './apply-demo-session-deadline';

const db = getTestDb();
const originalDemo = process.env.demo;
const FAR_FUTURE = new Date(Date.now() + 60 * 60 * 1000);

afterEach(() => {
  if (originalDemo === undefined) delete process.env.demo;
  else process.env.demo = originalDemo;
});

async function createSessionRow(): Promise<string> {
  const userId = await createTestUserRow();
  const token = randomUUID();
  await db.insert(session).values({ id: randomUUID(), token, userId, expiresAt: FAR_FUTURE, updatedAt: new Date() });
  return token;
}

async function readExpiresAt(token: string): Promise<Date> {
  const [row] = await db.select({ expiresAt: session.expiresAt }).from(session).where(eq(session.token, token)).limit(1);
  return row!.expiresAt;
}

describe('applyDemoSessionDeadline', () => {
  it('shortens the session to a deadline inside the window when demo mode is on', async () => {
    delete process.env.demo;
    const token = await createSessionRow();
    const before = Date.now();

    const returned = await applyDemoSessionDeadline(token);

    expect(returned).not.toBeNull();
    const stored = await readExpiresAt(token);
    expect(stored.getTime()).toBe(returned!.getTime());

    const lifetimeSeconds = (stored.getTime() - before) / 1000;
    expect(lifetimeSeconds).toBeGreaterThanOrEqual(60);
    expect(lifetimeSeconds).toBeLessThanOrEqual(180);
  });

  it('leaves the row untouched and returns null when demo mode is off', async () => {
    process.env.demo = '1';
    const token = await createSessionRow();

    await expect(applyDemoSessionDeadline(token)).resolves.toBeNull();

    const stored = await readExpiresAt(token);
    expect(stored.getTime()).toBe(FAR_FUTURE.getTime());
  });

  it('draws a different deadline per sign-in rather than one value per process', async () => {
    delete process.env.demo;
    const deadlines = new Set<number>();
    for (let i = 0; i < 25; i += 1) {
      const token = await createSessionRow();
      const deadline = await applyDemoSessionDeadline(token);
      deadlines.add(Math.round(deadline!.getTime() / 1000));
    }
    // 25 draws over a 121-second window: a single fixed lifetime would collapse to one or two
    // distinct values, which is exactly the module-singleton bug this function exists to avoid.
    expect(deadlines.size).toBeGreaterThan(5);
  });
});
