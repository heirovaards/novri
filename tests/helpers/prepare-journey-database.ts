import { execSync } from 'node:child_process';
import { Client } from 'pg';

try {
  process.loadEnvFile();
} catch {
  // no .env file present (e.g. CI sets environment variables directly)
}

/**
 * Advisory lock key shared by all Phase 18 E2E journeys. Playwright's `workers` setting is global,
 * so even with `fullyParallel: false` on the `journeys` project multiple journey files can be
 * scheduled across workers; holding a session-level PostgreSQL advisory lock guarantees only one
 * journey resets and drives the live `lkps` database at a time.
 */
const JOURNEY_LOCK_KEY = 180_018;

export type PrepareJourneyOptions = {
  /** Seeds org, academic years, reference lists and demo accounts without a period or demo rows. */
  baseOnly?: boolean;
};

/**
 * Acquires the exclusive journey lock, truncates every table in the `public` schema while keeping
 * migrations and audit triggers intact, and reseeds the live database via `pnpm db:seed` (invoked
 * through `tsx` because Playwright's CJS loader cannot evaluate `run-seed.ts`'s `import.meta.url`).
 * Call the returned release callback in `afterAll` so the next journey can proceed.
 */
export async function prepareJourneyDatabase(options: PrepareJourneyOptions = {}): Promise<() => Promise<void>> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('prepareJourneyDatabase refuses to run when NODE_ENV=production.');
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('prepareJourneyDatabase: DATABASE_URL is not set.');
  }

  const client = new Client({ connectionString });
  await client.connect();

  try {
    await client.query('select pg_advisory_lock($1)', [JOURNEY_LOCK_KEY]);

    const tablesResult = await client.query<{ tablename: string }>(
      `select tablename from pg_tables where schemaname = 'public' order by tablename`,
    );

    if (tablesResult.rows.length > 0) {
      const quoted = tablesResult.rows.map((row) => `"public"."${row.tablename.replace(/"/g, '""')}"`).join(', ');
      await client.query(`truncate table ${quoted} restart identity cascade`);
    }

    const seedCmd = options.baseOnly ? 'pnpm db:seed -- --base-only' : 'pnpm db:seed';
    execSync(seedCmd, { stdio: 'inherit' });
  } catch (error) {
    await client.query('select pg_advisory_unlock($1)', [JOURNEY_LOCK_KEY]).catch(() => undefined);
    await client.end().catch(() => undefined);
    throw error;
  }

  return async () => {
    try {
      await client.query('select pg_advisory_unlock($1)', [JOURNEY_LOCK_KEY]);
    } finally {
      await client.end();
    }
  };
}
