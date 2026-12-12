import { execFileSync } from 'node:child_process';
import { createConnection } from 'node:net';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Client } from 'pg';

try {
  process.loadEnvFile();
} catch {
  // no .env file present; rely on process.env from the environment (e.g. a UAT host)
}

const DEFAULT_UAT_DATABASE_URL = 'postgres://lkps:lkps@localhost:5432/lkps_uat';
const DEFAULT_UAT_STORAGE_PATH = './.data/uat-uploads';
const DEFAULT_PORT = 3000;

/**
 * Env the UAT instance runs under. Child processes inherit it, and Node's `process.loadEnvFile()`
 * (used by `drizzle.config.ts`, `db/client.ts` and the seeds) never overwrites a variable that is
 * already set in the environment, so these values win over the developer `.env` in every child.
 */
type UatEnv = NodeJS.ProcessEnv;

type UatRun = { env: UatEnv; databaseUrl: string; port: number; storagePath: string };

function resolveUatEnv(): UatRun {
  const databaseUrl = process.env.UAT_DATABASE_URL?.trim() || DEFAULT_UAT_DATABASE_URL;
  const devDatabaseUrl = process.env.DATABASE_URL?.trim();

  if (devDatabaseUrl && new URL(devDatabaseUrl).pathname === new URL(databaseUrl).pathname) {
    throw new Error(
      `uat:start refuses to run: UAT_DATABASE_URL points at the same database as DATABASE_URL (${new URL(databaseUrl).pathname.slice(1)}). ` +
        'UAT data must not mix with development data — give UAT its own database, e.g. ' +
        `UAT_DATABASE_URL=${DEFAULT_UAT_DATABASE_URL}`,
    );
  }

  if (!process.env.BETTER_AUTH_SECRET?.trim()) {
    throw new Error('uat:start refuses to run: BETTER_AUTH_SECRET is not set. Generate one (openssl rand -base64 32) and put it in .env.');
  }

  const port = Number(process.env.UAT_PORT ?? DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`uat:start refuses to run: UAT_PORT="${process.env.UAT_PORT}" is not a valid port number.`);
  }

  const baseUrl = process.env.UAT_BASE_URL?.trim() || `http://localhost:${port}`;
  const storagePath = process.env.UAT_STORAGE_LOCAL_PATH?.trim() || DEFAULT_UAT_STORAGE_PATH;

  return {
    databaseUrl,
    port,
    storagePath,
    env: {
      ...process.env,
      DATABASE_URL: databaseUrl,
      STORAGE_LOCAL_PATH: storagePath,
      PUBLIC_BASE_URL: baseUrl,
      BETTER_AUTH_URL: baseUrl,
      PORT: String(port),
    },
  };
}

/**
 * Detects an occupied port by *connecting*, not by binding. Binding is not a reliable test on
 * Windows: libuv sets SO_REUSEADDR on listening sockets there, so a second `listen()` on a port
 * another process is already serving succeeds instead of raising EADDRINUSE — the stale
 * `next start` this check exists to catch would slip straight through.
 */
async function assertPortFree(port: number): Promise<void> {
  const occupied = await new Promise<boolean>((resolve) => {
    const probe = createConnection({ host: '127.0.0.1', port });
    const settle = (value: boolean) => {
      probe.destroy();
      resolve(value);
    };
    probe.setTimeout(2_000);
    probe.once('connect', () => settle(true));
    probe.once('timeout', () => settle(false));
    probe.once('error', () => settle(false));
  });

  if (occupied) {
    throw new Error(
      `uat:start refuses to run: something is already serving port ${port}. A stale "next start" or "next dev" there would be served instead of this UAT build. ` +
        `Find the owner with "netstat -ano | findstr :${port}" (Windows) or "lsof -i :${port}" (macOS/Linux), stop it, then run pnpm uat:start again.`,
    );
  }
}

/**
 * Creates the UAT database when it is absent. The `lkps` application user holds CREATEDB (proven
 * by the Phase 18 backup round trip, which created and dropped `lkps_backup_test` as `lkps`), so
 * this needs no superuser. It never drops anything: an existing UAT database is left as it is,
 * which is what makes `pnpm uat:start` safe to re-run between UAT sessions.
 */
async function ensureUatDatabase(databaseUrl: string): Promise<void> {
  const target = new URL(databaseUrl);
  const databaseName = decodeURIComponent(target.pathname.replace(/^\//, ''));

  if (!databaseName) {
    throw new Error(`uat:start refuses to run: UAT_DATABASE_URL has no database name (${databaseUrl}).`);
  }

  const maintenance = new URL(databaseUrl);
  maintenance.pathname = '/postgres';
  const client = new Client({ connectionString: maintenance.toString() });

  await client.connect();
  try {
    const existing = await client.query('select 1 from pg_database where datname = $1', [databaseName]);
    if (existing.rowCount === 0) {
      // CREATE DATABASE takes no parameters, and the name comes from our own env, not a request.
      await client.query(`create database "${databaseName.replace(/"/g, '""')}"`);
      console.log(`[uat:start] created database "${databaseName}".`);
    } else {
      console.log(`[uat:start] database "${databaseName}" already exists; keeping its data.`);
    }
  } finally {
    await client.end();
  }
}

function run(command: string, args: string[], env: UatEnv, step: string): void {
  console.log(`\n[uat:start] ${step}: ${command} ${args.join(' ')}`);
  execFileSync(command, args, { stdio: 'inherit', env, shell: true });
}

/**
 * Brings up a UAT instance on native PostgreSQL in one command: database, migrations, audit
 * triggers, UAT seed, production build, server. Every step is idempotent and nothing is dropped,
 * so a UAT operator can stop and restart across sessions without losing their work — which is why
 * this never calls `db:reset`.
 */
export async function startUat(): Promise<void> {
  const { env, databaseUrl, port, storagePath } = resolveUatEnv();

  console.log('[uat:start] UAT instance');
  console.log(`[uat:start]   database: ${databaseUrl.replace(/:[^:@/]*@/, ':***@')}`);
  console.log(`[uat:start]   uploads:  ${storagePath}`);
  console.log(`[uat:start]   url:      ${env.PUBLIC_BASE_URL}`);

  await assertPortFree(port);
  await ensureUatDatabase(databaseUrl);
  mkdirSync(storagePath, { recursive: true });

  run('pnpm', ['db:migrate'], env, 'migrations and audit triggers');
  run('pnpm', ['exec', 'tsx', 'scripts/seed-uat.ts'], env, 'UAT seed');
  run('pnpm', ['build'], env, 'production build');

  console.log(`\n[uat:start] starting the server on ${env.PUBLIC_BASE_URL} — press Ctrl+C to stop.`);
  run('pnpm', ['start'], env, 'server');
}

async function runDirectly(): Promise<void> {
  try {
    await startUat();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  void runDirectly();
}
