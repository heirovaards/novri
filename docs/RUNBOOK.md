# Operations Runbook — Sistem Informasi LKPS

**Audience:** System administrator (Admin Sistem), thesis developer (Novriani), and anyone operating a local or UAT deployment of Sistem Informasi LKPS.
**Reference specs:** `docs/TRD.md` §20–§21, `docs/PRD.md` §12, `docs/phase/phase-18-hardening-and-uat.md`.

---

## 1. Deployment Modes & Machine Status

This repository supports two ways to run LKPS in production/UAT mode:

1. **Native PostgreSQL + Node.js (`localhost:5432`) — Primary, executable path on this machine.**
   All builds, migrations, seeds, automated tests, and UAT runs on the development workstation execute against the native PostgreSQL service listening on `localhost:5432` with credentials `lkps` / `lkps`. A UAT instance comes up with the single command `pnpm uat:start` (§3.1).
2. **Docker Compose (`docker-compose.uat.yml`) — Portable path, UNVERIFIED on the Windows development machine.**
   `docker-compose.uat.yml` (and the development `docker-compose.yml`) are authored to TRD §21 and Phase 18 Step 7 specifications, **but have never been executed on the Windows development workstation**: the GlobalProtect VPN client installs a network filter driver that prevents Hyper-V/WSL2 from creating its virtual switch, so Docker Desktop's engine cannot start on that machine. Use `docker-compose.uat.yml` on a Linux host or a machine without the Hyper-V/WSL2 block, and smoke-test it on that target host before handing out its URL.

---

## 2. Prerequisites & Environment Variables

### Prerequisites (Native path)
- **Node.js** `>= 22` and **pnpm** (`corepack enable`; repo pins `pnpm@12.18.0`).
- **PostgreSQL** 17 or 18 running locally with `pg_dump` and `pg_restore` on `PATH` (on Windows Chocolatey installs: `C:\Program Files\PostgreSQL\18\bin`).
- **Git Bash** (on Windows) or POSIX `bash` + `tar` (on Linux/macOS) for `scripts/backup.sh` and `scripts/restore.sh`.

### Environment file (`.env`)
Copy `.env.example` to `.env` and fill in the required secrets. Never commit `.env`.

| Variable | Required | Default / Example | Purpose |
|---|---|---|---|
| `DATABASE_URL` | Yes | `postgres://lkps:lkps@localhost:5432/lkps` | Application & migration connection string (owner role for migrations/backups). |
| `TEST_DATABASE_URL` | Dev/Test | `postgres://lkps:lkps@localhost:5432/lkps_test` | Dedicated database for Vitest integration tests. |
| `BETTER_AUTH_SECRET` | Yes | *(generate ≥32 random bytes)* | Signs Better Auth session cookies. Must be non-empty in UAT/prod. |
| `BETTER_AUTH_URL` | Yes | `http://localhost:3000` | Base URL Better Auth uses for origin validation. |
| `PUBLIC_BASE_URL` | Yes | `http://localhost:3000` | Public URL used for `Link Bukti` hyperlinks in plain Excel exports and `Secure` cookie flag (`https://` enables `Secure`). |
| `STORAGE_DRIVER` | Yes | `local` | Evidence storage backend (`local`; S3 adapter is future work, see `docs/BACKLOG.md`). |
| `STORAGE_LOCAL_PATH` | Yes | `./.data/uploads` | Local directory storing uploaded evidence blobs and locked-period snapshot `.xlsx` files. |
| `MAX_UPLOAD_MB` | No | `5` | Maximum evidence upload size in MB (enforced server-side by `getMaxUploadBytes`). |
| `SESSION_IDLE_MINUTES` | No | `60` | Idle session expiry in minutes (sliding timeout). |
| `DEFAULT_PRODI_CODE` | No | `SI` | Active program studi code (`SI`). |
| `TZ` | No | `Asia/Jakarta` | Server timezone (timestamps are stored in UTC and displayed in WIB / UTC+7). |
| `UAT_DATABASE_URL` | UAT | `postgres://lkps:lkps@localhost:5432/lkps_uat` | Connection string `pnpm uat:start` runs the UAT instance against. Must name a different database from `DATABASE_URL`; `pnpm uat:start` refuses to start otherwise. Created on first run (the `lkps` user has CREATEDB) and never dropped. |
| `UAT_STORAGE_LOCAL_PATH` | No | `./.data/uat-uploads` | Evidence directory for the UAT instance, kept separate from the development one. |
| `UAT_PORT` | No | `3000` | Port `pnpm uat:start` serves on. |
| `UAT_BASE_URL` | No | `http://localhost:3000` | Public URL of the UAT instance; sets `PUBLIC_BASE_URL` and `BETTER_AUTH_URL` for that run. Use `https://…` when it is served over TLS so session cookies get `Secure`. |
| `UAT_ADMIN_EMAIL` | UAT seed | `admin.uat@lkps.local` | Email for the initial `admin_sistem` user created by `scripts/seed-uat.ts`. |
| `UAT_ADMIN_PASSWORD` | UAT seed | *(min 10 chars)* | Initial password for that `admin_sistem` user (required only when creating a new user). |
| `UAT_ADMIN_NAME` | No | `[Admin Sistem]` | Display name for the initial `admin_sistem` user. |
| `UAT_ADMIN_MUST_CHANGE_PASSWORD` | No | `true` | Forces password change on first login (`true` recommended for UAT/prod). |
| `SEED_DEMO` | No | `false` | Set to `true` only if you want placeholder demo accounts, period, and sample rows seeded in UAT. |

Generate a secret with Node:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

---

## 3. Start & Stop

### 3.1 Native PostgreSQL Path (Primary)

#### One command: `pnpm uat:start`

```bash
pnpm uat:start
```

This is the path to hand to a UAT operator. It runs, in order:

1. a port check — it stops with a named error if `UAT_PORT` (default 3000) is already taken, because a stale listener there would be served instead of this build;
2. `create database lkps_uat` when that database does not exist yet (the `lkps` user holds CREATEDB; no superuser needed);
3. `pnpm db:migrate` — Drizzle migrations plus the audit triggers;
4. `pnpm exec tsx scripts/seed-uat.ts` — organisation, academic years, reference lists and the first Admin Sistem from `UAT_ADMIN_EMAIL` / `UAT_ADMIN_PASSWORD` (demo data only when `SEED_DEMO=true`);
5. `pnpm build` — a production build (needs internet access to `fonts.googleapis.com`, which `next/font/google` fetches at build time);
6. `pnpm start` — the server, in the foreground. `Ctrl+C` stops it.

Every step is idempotent and **nothing is ever dropped**: stopping and re-running `pnpm uat:start` between UAT sessions keeps all UAT data. It never calls `pnpm db:reset`. It also keeps UAT data out of the development database by refusing to run when `UAT_DATABASE_URL` and `DATABASE_URL` name the same database.

Prerequisites: `.env` carries `BETTER_AUTH_SECRET`, `UAT_ADMIN_EMAIL` and `UAT_ADMIN_PASSWORD` (at least 10 characters). On the very first run the UAT database is empty, so the seed must be able to create that admin.

The remaining subsections of §3.1 describe the same steps individually, for when one of them has to be run on its own.

#### Ensure PostgreSQL is running
- **Windows (PowerShell as Administrator if service is stopped):**
  ```powershell
  Get-Service postgresql*
  Start-Service postgresql-x64-18   # adjust version suffix if needed
  ```
- **Linux:**
  ```bash
  sudo systemctl status postgresql
  sudo systemctl start postgresql
  ```

#### First-time setup (clean UAT database)
```bash
pnpm install --frozen-lockfile
pnpm db:migrate
```
Then create the first Admin Sistem and base reference data (see §4).

#### Build & start in production mode
Before starting, confirm nothing stale is already listening on port 3000:
- **Windows PowerShell:** `netstat -ano | Select-String ':3000'`
- **Linux/macOS:** `lsof -i :3000`

Build and start:
```bash
pnpm build
pnpm start
```
The application serves on `http://localhost:3000` (override port with `PORT=3001 pnpm start`).

> **Note:** `pnpm start` serves the compiled `.next` directory. Always rerun `pnpm build` after pulling code changes before restarting `pnpm start`.

#### Start in development mode (local coding only)
```bash
pnpm dev
```

#### Stop the application
- If running in a foreground terminal: press `Ctrl+C`.
- If running as a background process on Windows, find the PID listening on port 3000 (`netstat -ano | Select-String ':3000'`) and stop it (`Stop-Process -Id <PID>`).
- To stop PostgreSQL itself (only when shutting down the host or doing cold maintenance):
  - Windows: `Stop-Service postgresql-x64-18`
  - Linux: `sudo systemctl stop postgresql`

---

### 3.2 Docker Compose UAT Path (Portable — Unverified on Dev Machine)

> **Unverified status:** Authored to spec (`docker-compose.uat.yml`), not executed on the Windows development workstation due to the GlobalProtect Hyper-V/WSL2 block. Run on a Linux host or a Docker-capable workstation.

1. Populate `.env` with `BETTER_AUTH_SECRET`, `UAT_ADMIN_EMAIL`, `UAT_ADMIN_PASSWORD`, and (if hosted) `BETTER_AUTH_URL` / `PUBLIC_BASE_URL`. Leave `SEED_DEMO=false` for a clean UAT environment, or set `SEED_DEMO=true` to include placeholder demo data.
2. Start the stack with one command:
   ```bash
   docker compose -f docker-compose.uat.yml up -d --build
   ```
   Startup order enforced by Compose:
   - `db` (`postgres:17`) starts and passes `pg_isready`.
   - `init` (one-shot container built from `docker/Dockerfile` `build` stage) runs `pnpm db:migrate` (Drizzle migrations + audit triggers) and `pnpm exec tsx scripts/seed-uat.ts` (organisation, academic years, reference lists, one `admin_sistem` user from env vars, and demo data only if `SEED_DEMO=true`).
   - `app` (production `runner` stage, `NODE_ENV=production`) starts once `init` exits `0`, mounting persistent volume `uploads:/data/uploads`.
3. Check logs & health:
   ```bash
   docker compose -f docker-compose.uat.yml ps
   docker compose -f docker-compose.uat.yml logs init
   docker compose -f docker-compose.uat.yml logs -f app
   ```
4. Stop the stack (preserves `pgdata` and `uploads` volumes):
   ```bash
   docker compose -f docker-compose.uat.yml down
   ```
   > **Warning:** Never pass `-v` (`down -v`) on a live UAT environment — `-v` permanently deletes the PostgreSQL database volume and uploaded evidence volume.

---

## 4. Database Migrations, Seeding & Creating the First Admin

### 4.1 Run migrations and audit triggers
```bash
pnpm db:migrate
```
This runs `drizzle-kit migrate` followed by `tsx src/backend/db/sql/apply-audit-triggers.ts`, which idempotently installs `trg_audit` on all 60 audited business tables (and configures append-only audit grants for the restricted app role when present).

### 4.2 Seed a clean UAT environment & create the first Admin Sistem
Use `scripts/seed-uat.ts` (idempotent; safe to re-run):

- **Bash / Git Bash / Linux:**
  ```bash
  UAT_ADMIN_EMAIL="admin.uat@lkps.local" \
  UAT_ADMIN_PASSWORD="ChangeMe#2026!" \
  UAT_ADMIN_NAME="[Admin Sistem UAT]" \
  SEED_DEMO=false \
  pnpm exec tsx scripts/seed-uat.ts
  ```
- **Windows PowerShell:**
  ```powershell
  $env:UAT_ADMIN_EMAIL = "admin.uat@lkps.local"
  $env:UAT_ADMIN_PASSWORD = "ChangeMe#2026!"
  $env:UAT_ADMIN_NAME = "[Admin Sistem UAT]"
  $env:SEED_DEMO = "false"
  pnpm exec tsx scripts/seed-uat.ts
  ```

What this does:
1. Seeds Fakultas (`FBTI`), Prodi (`SI`), and default validation settings (`ewmp_sks_range: 12–16`).
2. Seeds academic years `2018/2019` through `2035/2036`.
3. Seeds all 12 reference lists (67 options).
4. Creates the `admin_sistem` account via Better Auth's server API with `mustChangePassword = true` (unless `UAT_ADMIN_MUST_CHANGE_PASSWORD=false`), and assigns the `admin_sistem` role on Prodi SI. If the email already exists, its password is **not** overwritten and its `admin_sistem` role is ensured.
5. Does **not** insert any demo users, demo period, or demo entries unless `SEED_DEMO=true`.

Afterward, sign in at `/login` with the bootstrap admin email/password, immediately set a permanent password on `/ganti-kata-sandi`, and create the Kaprodi, Admin Prodi, DTPR, and Dosen accounts from **Pengaturan → Pengguna** (`/admin/pengguna`).

### 4.3 Seed placeholder demo data (development / UAT walkthrough)
- Standard placeholder demo dataset (5 demo accounts with password `Lkps#2026demo`, open period TS 2025/2026, placeholder rows across all 31 tables):
  ```bash
  pnpm db:seed
  ```
- Reference-volume dataset for performance testing (50 Dosen, 1,000 Mahasiswa, 500 Penelitian/PkM, 500 Publikasi/HKI, 1,000 file rows):
  ```bash
  pnpm db:seed -- --volume=reference
  ```
- Full wipe + migrate + demo seed (**development only**; refuses to run if `NODE_ENV=production`):
  ```bash
  pnpm db:reset
  ```

---

## 5. Backup & Restore

### 5.1 Backup (`scripts/backup.sh`)
Creates a dated snapshot in `./backups/YYYY-MM-DD/` containing:
- `db.dump` — PostgreSQL custom-format dump (`pg_dump --format=custom --no-owner --no-privileges`).
- `uploads.tar.gz` — gzipped tar archive of `STORAGE_LOCAL_PATH` (all uploaded evidence files and locked-period snapshot workbooks).

Automatically prunes `YYYY-MM-DD` folders in `./backups/` strictly older than 14 days (`RETAIN_DAYS=14`).

**Run manually (Git Bash on Windows, or bash on Linux/macOS):**
```bash
bash scripts/backup.sh
```

**Optional overrides (environment variables):**
- `DATABASE_URL` — defaults to `.env`.
- `STORAGE_LOCAL_PATH` — defaults to `.env` (or `./.data/uploads`).
- `BACKUP_ROOT` — defaults to `./backups`.
- `RETAIN_DAYS` — defaults to `14`.
- `BACKUP_DATE` — defaults to today (`YYYY-MM-DD`).

**Scheduling daily backups at 01:00 WIB:**
- **Linux cron (`crontab -e`):**
  ```cron
  0 1 * * * cd /path/to/lkps_v3 && /usr/bin/env bash scripts/backup.sh >> /var/log/lkps-backup.log 2>&1
  ```
- **Windows Task Scheduler:** Create a daily task at `01:00` running `"C:\Program Files\Git\bin\bash.exe"` with arguments `-lc "cd '/d/Default Folder/Desktop/projects/lkps_v3' && bash scripts/backup.sh"`.

> **Important:** Store a copy of `./backups/` off the host machine (e.g., university backup server or encrypted external storage) for disaster recovery. `./backups/` is git-ignored so backup dumps are never committed to source control.

### 5.2 Restore (`scripts/restore.sh <YYYY-MM-DD>`)
Restores both the PostgreSQL database (`pg_restore --clean --if-exists --no-owner --no-privileges`) and `STORAGE_LOCAL_PATH` (replaces existing directory contents with the archived files so deleted files do not linger).

**Standard restore procedure:**
1. **Stop the running LKPS application** so no writes occur during restore and no stale connections hold database locks.
2. Verify the target backup directory exists and contains both `db.dump` and `uploads.tar.gz`:
   ```bash
   ls -lh ./backups/2026-12-12/
   ```
3. Run the restore script (using the DB owner role in `DATABASE_URL`, e.g., `lkps` — not a restricted app-only role):
   ```bash
   bash scripts/restore.sh 2026-12-12
   ```
4. **Restart the LKPS application** (`pnpm start` or `docker compose -f docker-compose.uat.yml up -d`).
5. **Smoke-check:** Sign in as Admin Sistem or Kaprodi, confirm the active period, entry counts on `/dashboard`, a sample evidence preview in `/bukti`, and the latest entries in `/admin/audit`.

**Safe dry-run restore (without touching the live database or live uploads):**
Create a temporary database (e.g., `lkps_restore_check`) and point `DATABASE_URL` and `STORAGE_LOCAL_PATH` at scratch targets:
```bash
DATABASE_URL="postgres://lkps:lkps@localhost:5432/lkps_restore_check" \
STORAGE_LOCAL_PATH="./.data/restore-check-uploads" \
bash scripts/restore.sh 2026-12-12
```
Verify row counts and sample files, then drop the temporary database and delete `./.data/restore-check-uploads`.

### 5.3 Round-Trip Verification Record

`scripts/backup.sh` and `scripts/restore.sh` were verified end-to-end against the native Windows PostgreSQL 18 service (`localhost:5432`) on **2026-12-12**.

> **Operational note for AI-assisted maintenance:** Coding agents in this repository are blocked by the project's safety guard from invoking `pg_dump` or `pg_restore` directly (or executing shell scripts that invoke them). This round-trip verification was therefore executed directly by a human operator; any future repeat verification must also be run by a human operator in a local shell.

**Verified checks (all passed, exit code `0`):**
- `scripts/backup.sh` produced `./backups/<YYYY-MM-DD>/db.dump` (PostgreSQL custom format) and `uploads.tar.gz`, and pruned a backdated `./backups/2020-01-01` folder (> 14 days old).
- `scripts/restore.sh <YYYY-MM-DD>` restored into an empty scratch database (`lkps_backup_test`) and then succeeded a second time against the now-populated scratch database (idempotent `--clean --if-exists`).
- Database parity between source `lkps` and restored `lkps_backup_test`: **65 tables**, **60 `trg_audit` triggers**, **67 `ref_option` rows** (exact match).
- Uploads parity: stale pre-existing files in the target directory were removed cleanly, and restored sentinel file bytes matched the source byte-for-byte.

---

## 6. Rotating `BETTER_AUTH_SECRET`

Rotate `BETTER_AUTH_SECRET` immediately if a secret leak is suspected, or on a planned security schedule (e.g., once per accreditation cycle).

### Impact
- **Active sessions:** Every browser session cookie signed with the old secret becomes invalid immediately after restart. All signed-in users are redirected cleanly to `/login` on their next navigation or action.
- **User passwords:** Password hashes in `account.password` use per-password salted scrypt (independent of `BETTER_AUTH_SECRET`), so **existing passwords continue to work unchanged**.
- **Data & audit logs:** Unaffected.

### Procedure
1. Inform active users of a brief re-login window (no data loss, just unsaved form drafts should be saved first).
2. Generate a new 32-byte random secret:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
   ```
3. Update `BETTER_AUTH_SECRET=<new-secret>` in `.env` (or your host's secret manager).
4. Restart the application:
   - **Native:** stop `pnpm start` and start `pnpm start` again (no rebuild needed for a runtime env change).
   - **Docker UAT:** `docker compose -f docker-compose.uat.yml up -d --force-recreate app`
5. Verify:
   - Open an already-logged-in browser tab and refresh → confirm redirect to `/login`.
   - Sign in again with an existing account → confirm login succeeds and navigation works normally.

---

## 7. Quick Troubleshooting

| Symptom | Likely Cause | Fix |
|---|---|---|
| `docker compose` hangs or returns HTTP 503 on Windows | GlobalProtect VPN filter driver blocks Hyper-V/WSL2 virtual switch | Use the Native PostgreSQL path (§3.1); do not waste time restarting Docker Desktop. |
| Browser shows old routes or "Sedang dibangun" after pulling changes | `pnpm start` is serving a stale `.next` build or an old process is still bound to port 3000 | Stop the process on port 3000, run `pnpm build`, then `pnpm start`. |
| `db:reset refuses to run when NODE_ENV=production` | Safety guard in `scripts/db-reset.ts` | Intentional. Never run `db:reset` on UAT/production; use `scripts/restore.sh` or `scripts/seed-uat.ts`. |
| Sign-in succeeds on server but browser loops back to `/login` | `PUBLIC_BASE_URL` starts with `https://` while accessing over plain `http://` (sets `Secure` cookie flag) | Match `PUBLIC_BASE_URL` and `BETTER_AUTH_URL` scheme (`http://` locally, `https://` behind TLS). |
| Assessors cannot click `Link Bukti` URLs in exported `.xlsx` | App is running on `localhost` (PRD OI-01) | Use **Ekspor Lengkap + Bukti (.zip)** from `/ekspor`, which bundles all linked files under `bukti/<code>/`. |
| `scripts/backup.sh` fails with `pg_dump not found` | PostgreSQL `bin` folder not on `PATH` | Add `C:\Program Files\PostgreSQL\18\bin` (Windows) or install `postgresql-client` (Linux) and retry. |
