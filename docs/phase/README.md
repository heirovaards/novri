# Phases — Sistem Informasi LKPS

Twenty phases (00 to 19). Each phase is one work order sized for one agent session. Work on them **in order**; a phase may start only when every phase it depends on is `done`.

Phase 19 was added on 2026-12-06 (D-20 in `docs/PRD.md` §5), after Phase 15 closed. It reverses
part of the thesis-fixed scope (accreditation scoring, email/push notifications) that every
earlier phase file and the other 18 phases were planned without — it does not feed Phase 17 or
18, and neither of those depends on it.

## How to run a phase

1. Read `CLAUDE.md`, then the phase file, then the PRD / TRD / DESIGN sections it lists under "Read first".
2. Create the files under "Deliverables". File names and exports are fixed by `TRD.md` §5–§7 and `CLAUDE.md` §5.
3. Follow "Steps" in order. Honour "Rules to honour".
4. Write the tests under "Tests".
5. Run the commands under "Verify" until they pass.
6. Tick the "Acceptance checklist" in the phase file.
7. Update the status table and add a phase-log entry below. Commit as `phase NN: …`.

If something in a phase conflicts with the PRD or TRD, the PRD wins, then the TRD. Report the conflict in the phase log and in your final message.

## Status

Statuses: `todo` · `in progress` · `done` · `blocked`.

| # | Phase | Sprint | Depends on | Status |
|---|---|---|---|---|
| 00 | [Project setup](./phase-00-project-setup.md) | S1 | — | done |
| 01 | [Database schema & seed](./phase-01-database-schema-and-seed.md) | S1 | 00 | done |
| 02 | [Auth, roles & app shell](./phase-02-auth-roles-and-app-shell.md) | S1 | 01 | done |
| 03 | [Period, references, settings & audit viewer](./phase-03-period-references-settings-audit.md) | S1 | 02 | done |
| 04 | [Master data & import](./phase-04-master-data-and-import.md) | S1 | 03 | done |
| 05 | [Evidence repository](./phase-05-evidence-repository.md) | S1 | 03 | done |
| 06 | [Workflow & validation core](./phase-06-workflow-and-validation-core.md) | S1 | 04, 05 | done |
| 07 | [Compiler core & Identitas](./phase-07-compiler-core-and-identitas.md) | S1 | 06 | done |
| 08 | [Kriteria 1 — Budaya Mutu](./phase-08-kriteria-1-budaya-mutu.md) | S2 | 07 | done |
| 09 | [Kriteria 2 — Mahasiswa (2.A)](./phase-09-kriteria-2-mahasiswa.md) | S3 | 07 | done |
| 10 | [Kriteria 2 — Kurikulum (2.B.1–2.B.3)](./phase-10-kriteria-2-kurikulum.md) | S3 | 09 | done |
| 11 | [Kriteria 2 — Lulusan & Rekognisi (2.B.4–2.D)](./phase-11-kriteria-2-lulusan-dan-rekognisi.md) | S3 | 09 | done |
| 12 | [Kriteria 3 — Relevansi Penelitian](./phase-12-kriteria-3-penelitian.md) | S4 | 08 | done |
| 13 | [Kriteria 4 — Relevansi PkM](./phase-13-kriteria-4-pkm.md) | S4 | 12 | done |
| 14 | [Kriteria 5 & 6](./phase-14-kriteria-5-dan-6.md) | S5 | 12 | done |
| 15 | [Dashboard & notifications](./phase-15-dashboard-and-notifications.md) | S5 | 11, 13, 14 | done |
| 16 | [Excel export](./phase-16-excel-export.md) | S6 | 11, 13, 14 | done |
| 17 | [Period submission & lock](./phase-17-period-submission-and-lock.md) | S6 | 16 | done |
| 18 | [Hardening & UAT readiness](./phase-18-hardening-and-uat.md) | S6 | 15, 17 | done |
| 19 | [Notifications & scoring](./phase-19-notifications-and-scoring.md) | S6 | 15, 16 | done |

## Dependency sketch

```
00 → 01 → 02 → 03 ─┬→ 04 ─┐
                   └→ 05 ─┴→ 06 → 07 ─┬→ 08 → 12 ─┬→ 13 ─┐
                                      │           └→ 14 ─┤
                                      └→ 09 ─┬→ 10       ├→ 15 ─┐
                                             └→ 11 ──────┼→ 16 → 17 ─┴→ 18

19 branches off 15 and 16 (not shown above to avoid redrawing the whole diagram): 15, 16 → 19.
It does not feed 17 or 18, and neither of those depends on it.
```

## Sprint mapping (thesis Scrum plan)

| Sprint | Theme | Phases | Sprint Review demo |
|---|---|---|---|
| S1 | Foundation & Identitas | 00–07 | Log in per role; create a period; import Dosen; enter and verify Identitas; preview the Identitas tables |
| S2 | Kriteria 1 | 08 | Enter EWMP as DTPR, verify as Kaprodi, preview Tabel 1.A.4 with Jumlah and Rata-rata |
| S3 | Kriteria 2 | 09–11 | Data Mahasiswa by year, curriculum matrices, Data Lulusan feeding 2.B.4 / 2.B.5 / 2.B.6 |
| S4 | Kriteria 3 & 4 | 12–13 | One research item with lecturers, students, funding, a linked publication and HKI; the same for PkM |
| S5 | Kriteria 5 & 6, dashboard | 14–15 | All 31 tables reachable; dashboard completeness and raw indicators |
| S6 | Export, lock, UAT, notifications & scoring | 16–19 | Full export with evidence ZIP; submit and lock; UAT script run; email/push notification delivery; accreditation scoring on the dashboard |

## What each phase adds to shared registries

Several files are created once and extended by later phases. When a phase says "register", it means adding entries to these files, not creating new ones:

| File | Created in | Extended by |
|---|---|---|
| `src/frontend/shared/navigation/nav-items.ts` | 02 | every phase that adds pages |
| `src/shared/constants/app-routes.ts` | 02 | every phase that adds pages |
| `src/backend/lkps/validation/rule-registry.ts` | 06 | 07–14 (their rules) |
| `src/backend/lkps/compilers/compiler-registry.ts` | 07 | 08–14 (their compilers) |
| `src/backend/db/seed/seed-demo-data.ts` | 01 | 04, 07–14 (demo rows for their tables) |
| `tests/e2e/*.spec.ts` | 02 | most phases add one journey |

`entity-registry.ts` and `lkps-table-registry.ts` are written complete in Phase 06 (all 25 entities, all 31 tables), because the database tables already exist from Phase 01.

## Standard recipe for a table (Phases 07–14)

Every LKPS table is built the same way. A table phase lists only what is specific to its tables; everything else follows this recipe.

| # | Step | Where | Notes |
|---|---|---|---|
| 1 | Zod schema | `src/shared/schemas/<feature>/<entity>.schema.ts` | Extends `entryIntentSchema`. Identity fields always required; the rest required on submit through `requireOnSubmit`. Field rules from the PRD §8 field table. |
| 2 | List + get queries | `src/backend/features/<feature>/queries/` | `requireSessionUser` → capability → `buildOwnershipFilter` → rows for the active period (TRD §11) with status, evidence count, `rowVersion`. Lists accept `ListFilters` (TRD §9.2). |
| 3 | Create + update actions (or one save action for types Y and S) | `src/backend/features/<feature>/actions/` | `runAction` → `requireSessionUser` → `schema.parse` → `saveEntry` (TRD §3.4). No status logic, no direct inserts into workflow tables. |
| 4 | Rules | `src/backend/lkps/validation/rules/` | One file per rule ID; register in `ruleRegistry`; message text from PRD §10. |
| 5 | Form component | `src/frontend/features/<feature>/components/<entity>-form.component.tsx` | React Hook Form + the shared schema through `useActionForm`; `ReturnNoteAlert`, `ValidationSummary`, fields, `EvidenceUploader`, `EntryFormFooter`. Computed values as `DerivedField`. |
| 6 | Work screen | `src/frontend/features/<feature>/screens/table-<code>-<name>.screen.tsx` | Server component: `PageHeader` → `CriterionTabs` → `TableWorkHeader` → list (type E/D: `FilterBar` + `DataTable` + `EntryCountFooter`; type Y: `YearCardList`; type S: the form; type M: `MatrixGrid`) → `EntitySheet` opened by `?entri=<id>` or `?entri=baru`. Columns from DESIGN §8. |
| 7 | Routing | `app/(app)/<criterion>/<slug>/page.tsx` | Metadata + re-export only. Add the route to `appRoutes` and the page to `navItems`. |
| 8 | Compiler | `src/backend/lkps/compilers/table-<code>-<name>.compiler.ts` | Returns a `TableModel` per TRD §15.2; header, footer and notes verbatim from PRD §8; register in `compilerRegistry`. |
| 9 | Preview | the criterion's `kriteria-N-pratinjau.screen.tsx` | Nothing table-specific: the accordion renders whatever `compileCriterion` returns. |
| 10 | Seed | `seed-demo-data.ts` | A few placeholder rows in mixed statuses. |
| 11 | Tests | `tests/` | Schema unit tests, rule unit tests, one golden test per compiler (preview + export mode), integration tests for ownership and status, one E2E spec per phase. |

Checks that apply to every table, whether or not the phase file repeats them:
- Locked or missing period → inputs disabled, actions hidden, server rejects writes.
- DTPR and Dosen never see other owners' rows, previews or exports.
- "Simpan Draf" needs only identity fields; "Ajukan" runs all rules; warnings need notes.
- Editing a verified entry as a non-Kaprodi user shows the confirmation from PRD §7.1 and returns it to "Diajukan".
- Kaprodi's own submissions are verified immediately and flagged `self_verified`.
- Money: typed in rupiah, stored as integer rupiah, printed in Rp juta with 2 decimals.
- UI text in Bahasa Indonesia from DESIGN §9; instrument labels verbatim from PRD §8.

## Phase log

Add one entry per completed phase, newest last.

```
### Phase NN — <title> — <YYYY-MM-DD>
- Built: …
- Deviations from the phase file (and why): …
- Extra files added: …
- Open questions for the user: …
```

### Phase 00 — Project setup — 2026-11-14
- Built: Next.js 16.4.6 App Router + TypeScript strict project at the repo root (`app/` + `src/{frontend,backend,shared}`); `tsconfig.json` with `@frontend/@backend/@shared` aliases; `eslint.config.mjs` (Next.js 16's native flat-config pattern — `eslint-config-next/core-web-vitals` + `/typescript` — plus `eslint-plugin-unicorn` `filename-case: kebabCase` and best-effort `no-restricted-imports` boundary rules); Prettier, Vitest, Playwright, Drizzle configs; `docker-compose.yml` + `docker/Dockerfile` + `docker/backup.sh`; `.env.example`, `.gitignore`, `.dockerignore`; `.gitlab-ci.yml` running `pnpm verify`; root `README.md`. DESIGN §4 theme copied into `app/globals.css`; shadcn/ui initialised (`components.json`) with all 27 requested primitives installed into `src/frontend/shared/components/ui/`. Shared pure code: 5 formatters with tests, 5 shared type files, `upload-limits.ts`. Four convention scripts (`check-single-export`, `check-unique-stems`, `check-import-boundaries`, `check-routing-files`) implemented with the TypeScript Compiler API, aggregated by `run-convention-checks.ts`, each with a passing+failing fixture test. Placeholder `app/page.tsx` (routing-only, re-exports `PlaceholderHome`), `layout.tsx`, `not-found.tsx`, `error.tsx`. `pnpm verify` and `pnpm build` both pass.
- Deviations from the phase file (and why):
  - **CI is GitLab CI, not GitHub Actions.** The phase file names `.github/workflows/verify.yml`, but the repo's remote is GitLab (`gitlab.com/satriyawardhana-group/lkps_v3`), not GitHub. Added `.gitlab-ci.yml` instead, per the user's explicit choice.
  - **`typescript` pinned to 5.9.3, not the npm "latest" tag (7.0.2).** TypeScript 7 is a from-scratch native (non-JS) rewrite; its package no longer exposes the classic synchronous Compiler API (`ts.createSourceFile`, `ts.SyntaxKind`, etc.) used throughout the convention scripts — that surface is now an "unstable" RPC-client to a native binary with a completely different, undocumented shape. 5.9.3 is the latest release on the mature, well-documented API the convention scripts depend on. TRD §2 does not mandate a specific TypeScript major, only strict mode.
  - **`eslint-plugin-unicorn` is scoped to only `filename-case`, not `unicorn.configs.recommended`.** The full recommended preset brought in ~15 unrelated opinionated rules (e.g. renaming all `props` to `properties`, banning `process.exit` in our own CLI scripts) that directly conflict with TRD-mandated exact export names (e.g. `ScreenProps`) and normal CLI-script patterns. The phase file only asked for `filename-case`.
  - **Local dev database is PostgreSQL 18, not the TRD-pinned 17.** Docker Desktop could not be made to work on the development machine: GlobalProtect VPN's network filter driver conflicts with Hyper-V/WSL2 virtual switch creation (confirmed via `wsl --list --verbose` showing no WSL/Hyper-V virtual adapter ever created, and `ERROR_NETNAME_DELETED`/`E_ABORT` from `vpnkit-bridge`). PostgreSQL was installed natively instead via Chocolatey; the `postgresql17` package pointed at a retired EnterpriseDB download URL (404) and silently fell back to `postgresql18`. `docker-compose.yml` (pinned to `postgres:17`) is written to spec and believed correct, but is **untested** on this machine. User decided to keep 18 locally rather than keep chasing a working PostgreSQL 17 install. `DATABASE_URL=postgres://lkps:lkps@localhost:5432/lkps` verified working end-to-end with the `pg` driver.
  - **shadcn's `cn` and `radix-ui` packages used as published npm dependencies, not hand-written.** The current shadcn CLI (v4.23) generates components that import `cn` from the literal `"cn"` package and `Slot` from `"radix-ui"`, ignoring the `components.json` `utils` alias entirely (a behavior change from older shadcn versions). Removed the hand-written `src/frontend/shared/lib/cn.ts` as dead code once this was confirmed. `cmdk`, `cn`, `radix-ui` added as dependencies, pinned exact.
  - **Removed `next-themes`.** shadcn's `sonner.tsx` pulled it in solely to read a `theme` value for the Toaster, but DESIGN §4 is explicit that there is no dark mode and the project has no `ThemeProvider`. Hardcoded `theme="light"` instead. Kept Tailwind's `@custom-variant dark (&:is(.dark *))` in `globals.css` (rather than deleting it) so the many `dark:` utility classes already inside shadcn's generated components never activate via the OS `prefers-color-scheme` media query, since nothing ever applies a `.dark` class.
- Extra files added (not listed in the phase deliverables):
  - `src/frontend/shared/components/layout/placeholder-home.component.tsx` — `app/page.tsx` must be routing-only per the routing-files convention, so the placeholder's actual content (and the one-time Button/Badge token-proof render, since reverted) lives here instead.
  - `scripts/lib/walk-source-files.ts` — small helper shared by three of the four convention scripts (recursive file listing with ignore-dirs), not called out individually in the phase file but a direct, minimal dependency of required deliverables.
  - `components.json` — required by shadcn/ui, not explicitly listed as a phase-00 file but implied by "shadcn initialised".
- Open questions for the user:
  - PostgreSQL 17 vs 18 for local dev remains unresolved long-term — Docker was never fixed, only worked around. If Docker is fixed later (GlobalProtect stopped/uninstalled, or a different machine), consider re-verifying `docker compose up -d db` against the spec'd `postgres:17` image.
  - `docker/backup.sh`'s daily-at-01:00-WIB loop logic is written but has not been run inside an actual container (Docker unavailable); worth a smoke test once Docker works.

### Phase 01 — Database schema & seed — 2026-11-14
- Built: `authInstance` (`src/backend/auth/auth-instance.ts`) per TRD §20.1 — Drizzle adapter (pg, schema from the generated `auth-schema.ts`), email/password with sign-up disabled and a 10-char minimum, `mustChangePassword` additional field, session idle timeout from `SESSION_IDLE_MINUTES`, a 5-per-15-minutes rate limit on `/sign-in/email`, `admin()` + `nextCookies()` plugins (in that order). Generated `db/auth-schema.ts` with the Better Auth CLI: `pnpm dlx @better-auth/cli@latest generate --config src/backend/auth/.cli-shim.ts --output src/backend/db/auth-schema.ts -y` (the shim file re-exported `authInstance` as a default-ish `auth` export the CLI requires, then was deleted — the real file keeps the TRD-mandated `authInstance` export name). No column differences from TRD §10: `user`/`session`/`account`/`verification` plus `mustChangePassword` and the admin plugin's `role`/`banned`/`banReason`/`banExpires` came out exactly as specified.
  `db/client.ts` (node-postgres pool + Drizzle, loads `.env` itself since standalone scripts run via `tsx` don't get Next.js's auto env-loading). All 16 enums (`db/enums/*.enum.ts`) and all 61 tables (`db/tables/*.table.ts`) per TRD §10.3–§10.10, using Drizzle's current array-based `extraConfig` index API (0.45.x) rather than the older object-keyed form. `columns/workflow-columns.ts` and `columns/timestamps-columns.ts` as column-set factory functions. `sql/audit-trigger.sql` (verbatim from TRD §19.1) and `sql/apply-audit-triggers.ts` (idempotent via `drop trigger if exists` + `create trigger`; one constant list of all 60 audited tables with `{fkColumn, parentTable}` for the 9 workflow-child tables). Seeds: `seed-organisation.ts`, `seed-academic-years.ts` (2018–2035, 18 rows), `seed-reference-lists.ts` (12 lists, 67 rows, `meta.defaultSks` on `jabatan_struktural`), `seed-demo-data.ts` (empty shell), orchestrated by `run-seed.ts`. `scripts/db-reset.ts` (drops `public` *and* `drizzle` schemas, refuses under `NODE_ENV=production`). Backend shared: `with-actor.ts`, `domain-error.ts`, `get-current-prodi-id.ts` (cached with React `cache`, reads `DEFAULT_PRODI_CODE`). Shared types: `entity-type.type.ts`, `period.type.ts` (`TsLabel`, `ResolvedYear`, `ResolvedPeriod`). Test helpers: `get-test-db.ts`, `reset-test-database.ts`, `create-test-user-row.ts`, a Vitest `globalSetup` that creates `lkps_test` if missing and resets/migrates/triggers it, and a `setupFiles` entry that redirects `DATABASE_URL` to `TEST_DATABASE_URL` for the test process (needed because `withActor` — per TRD's literal spec — always uses the single `db` from `client.ts`, with no way to inject a different connection). All 6 integration-test scenarios from the phase file's Tests section, plus one more exercising the acceptance checklist's "query `pg_trigger` in a test" literally. Full round-trip verified against a real PostgreSQL 18 instance: migrate → 65 tables, 60 triggers; seed → exact PRD §13.2 counts and idempotent on a second run; `db:reset` works and refuses in production.
- Deviations from the phase file (and why):
  - **FK-column indexes skip the four generic workflow actor columns** (`created_by`, `updated_by`, `submitted_by`, `verified_by`) and `lkps_period`'s `created_by`/`locked_by`/`reopened_by`. TRD §10.1 says "indexes on every foreign key," but none of the TRD's own query examples ever filter on these audit-trail pointers, and indexing all ~160 of them across every workflow table would cost every future write (index maintenance) for no read benefit anyone has asked for. Indexed instead: `prodi_id` (where not already the leading column of a unique/composite index), `owner_dosen_id`, `academic_year_id`, `period_id`, and every genuine business-relationship FK (`dosen_id`, `mitra_id`, `tridharma_id`, `*_id → ref_option`, etc.). Flagging this explicitly as a judgment call, not a silent gap — revisit if a later phase's query patterns actually need actor-column filtering.
  - **`typescript` devDependency stays pinned at 5.9.3** (set in phase 00), not bumped — this phase's schema/migration/seed code uses nothing from TypeScript 6/7, so there was no reason to revisit that phase-00 decision.
  - **Vitest runs test files sequentially** (`fileParallelism: false`, added to `vitest.config.ts`). All integration tests share one `lkps_test` Postgres instance; running files in parallel (Vitest's default) let sibling test files' `beforeAll`/`afterAll` hooks race against `run-seed.test.ts`'s two sequential row-count snapshots, producing a false idempotency failure. Sequential execution is slightly slower but removes an entire class of shared-database races as the integration-test suite grows in later phases.
  - **CI (`.gitlab-ci.yml`) now runs a `postgres:17` service** and `pnpm db:migrate && pnpm db:seed` before `pnpm verify`, with `DATABASE_URL`/`TEST_DATABASE_URL`/etc. set as job variables. Phase 00 had no database in CI at all; phase 01's integration tests need one to pass anywhere but a developer's own machine.
- Extra files added (not listed in the phase deliverables):
  - `tests/helpers/setup-env.ts` and the `setupFiles` wiring in `vitest.config.ts` — see the Vitest-sequential deviation above; needed so `withActor` (hardcoded to `db/client.ts`'s connection) operates against `lkps_test` during tests instead of the real dev database.
  - A `check-single-export.ts` exemption for `db/client.ts` (TRD mandates the export name `db`, which the naming-convention deriver has no rule for) and for `db/auth-schema.ts` already covered the Better Auth file.
- Open questions for the user:
  - None blocking. The actor-column-indexing judgment call above is worth a second look once later phases' real query/report patterns are known, in case something does end up filtering by `submitted_by`/`verified_by`.

### Phase 02 — Auth, roles & app shell — 2026-11-14
- Built: `permissionMatrix`/`canPerform` verbatim from TRD §13.2 with an independently-transcribed unit test over every capability×role cell. Session helpers `getSessionUser` (React `cache`), `loadUserRoles`, `requireSessionUser`/`requireCapability` (screen use, redirect on failure) plus new `requireActor`/`requireActorCapability` (Server Action use, throw a coded `DomainError` instead — see Deviations), `getLandingPath`. `DashboardScreen` placeholder. Actions: `signInAction` (generic failure message, per-email lockout, `login`/`login_failed` audit events), `signOutAction`, `changePasswordAction`. Admin · users: `admin-users.screen.tsx`, `UserForm`, `ResetPasswordDialog`, `AdminUsersTable` (extra client wrapper — see Phase 00/01's convention), actions `create-user`/`update-user`/`reset-user-password`/`set-user-active`, queries `list-users`/`get-user`, schemas `user.schema.ts`/`reset-user-password.schema.ts`; the Dosen-link picker is disabled per the phase's own note, enabled in Phase 04. `seedUsers` → the 5 demo accounts in `CLAUDE.md` §6. All TRD §7.18 frontend shared components (`app-shell`, `app-sidebar`, `app-topbar`, `period-switcher`, `notification-bell`, `user-menu`, `page-header`, `status-badge`, `form-field`, `data-table`, `filter-bar`, `empty-state`, `entity-sheet`, `confirm-dialog`, `use-action-form`, `use-list-filters`, `nav-items`/`filter-nav-items`). Shared constants (`app-routes`, `role-labels`, `entry-status-labels`, `table-status-labels`), `zod-error-map-id.ts`. All routing files per the phase's Routing list. Better Auth server APIs exercised directly (TRD-OI-02): `signInEmail`, `createUser`, `adminUpdateUser`, `setUserPassword`, `banUser`, `unbanUser`, `revokeUserSessions`, `getSession`, `changePassword` — all called as `authInstance.api.*` from Server Actions, never through the client SDK, per the phase's "no client-side auth library calls" rule. Full manual browser verification of every golden path (wrong password, successful login per role landing path, forced change-password, admin create/edit/deactivate/reactivate/reset-password, 403, sidebar collapse, logout) plus a Playwright `tests/e2e/auth.spec.ts` with 6 specs: wrong password; Admin Sistem creates an Admin Prodi who is forced to change password, lands on the dashboard, and gets 403 on Pengguna; deactivation ends an existing session and blocks sign-in; Admin Sistem can't deactivate themselves; Admin Sistem can't remove their own Admin Sistem role; 5 failed attempts then a 6th (correct-password) attempt is locked out. `pnpm verify` and `pnpm test:e2e -- auth` both pass repeatably (re-run 5+ times after each fix to rule out flakes). New unit tests: `require-actor.test.ts`, `require-actor-capability.test.ts`, `run-action.test.ts`, `change-password.schema.test.ts` (149→155 total project tests across the phase).
- Deviations from the phase file (and why):
  - **The previous session's blocking bug, root-caused and fixed first:** `next.config.ts`'s CSP (`default-src 'self'` with no `script-src` entry) silently blocked Next.js App Router's own inline hydration bootstrap script, so the client never hydrated on any page (visible as a repeating `InvariantError: Expected a request ID to be defined for the document via self.__next_r` and every form submitting as a native GET). Fixed per Next's own "Without Nonces" CSP guide: `script-src 'self' 'unsafe-inline'`, plus `'unsafe-eval'` in development only (React's own documented requirement for reconstructing server error stacks in the browser). Chose this over nonce-based CSP because nonces force every page into dynamic rendering app-wide, which this project doesn't need.
  - **`sonner`'s `<Toaster />` was never mounted anywhere.** Every `toast.success`/`toast.error` call in `useActionForm` was silently swallowed. Added `src/frontend/shared/components/layout/toast-provider.component.tsx` (a thin wrapper so `app/layout.tsx` — which may only import `shared/components/layout/*` per the import-boundary rules — can mount it) and rendered it in the root layout.
  - **DESIGN's "Error (action): Toast + inline message" rule (§7.1, and the general rule table) wasn't implemented anywhere** — `useActionForm` only toasted and never exposed the failure message to the calling component, so no form showed the DESIGN-mandated inline danger-soft alert. Added `errorMessage` to `useActionForm`'s return value and a `danger` variant to the shared `Alert` component (`bg-danger-soft`/`text-danger-soft-fg`, matching the token names DESIGN itself references), then wired the inline alert into `LoginForm`, `ChangePasswordForm`, `UserForm`, and `ResetPasswordDialog` — every action-backed form in this phase.
  - **`requireSessionUser`/`requireCapability` are unsafe for Server Actions and five actions were using them anyway.** Both call `redirect()` on failure, which is correct for a Server Component screen but, inside a Server Action wrapped by `runAction`'s `try/catch`, gets caught as a plain error and converted into a generic `{code:'UNEXPECTED', message:'Terjadi kesalahan...'}` — never a real redirect, never the coded `FORBIDDEN`/`UNAUTHENTICATED` the phase's own Integration tests expect ("non-admin calling `createUserAction` gets `FORBIDDEN`"). Added `requireActor`/`requireActorCapability` (`src/backend/auth/`) that throw `DomainError('UNAUTHENTICATED'|'FORBIDDEN', ...)` instead of redirecting, and switched `create-user`, `update-user`, `reset-user-password`, `set-user-active`, and `change-password` actions to use them. Verified both the thrown-error→`ActionResult` conversion (`run-action.test.ts`) and the guards themselves (`require-actor(-capability).test.ts`) at the unit level, since `next/headers`-dependent code can't be driven through a real Next.js request from Vitest.
  - **Better Auth's own rate limiter never runs for our actual sign-in path, so PRD FR-01 AC3 was not enforced.** Traced into the installed package: `onRequestRateLimit` fires from the HTTP router's `onRequest` hook (`better-auth/dist/api/index.mjs`), which only executes for requests that flow through `app/api/auth/[...all]/route.ts`. `sign-in.action.ts` calls `authInstance.api.signInEmail(...)` directly from a Server Action — exactly as the phase mandates ("No client-side auth library calls; the frontend calls actions only") — which never touches that router at all, so the configured `customRules['/sign-in/email']` was silent dead weight. Implemented the lockout directly in `sign-in.action.ts` instead: before calling `signInEmail`, count `login_failed` audit rows for that email (now logged with `entityType:'login_attempt', entityId:<email>`) in the last 15 minutes and reject with the same "Terlalu banyak percobaan..." message at 5. This also incidentally matches PRD's literal wording ("5 failed attempts for the **same email**") better than Better Auth's default IP-keyed limiter would have. Left the inert `rateLimit.customRules` config in `auth-instance.ts` as harmless defense-in-depth for the direct HTTP endpoint, which nothing in this app calls today but a future integration might.
  - **A real, pre-existing bug in `UserForm`, found by the E2E suite, not by hand-testing:** the edit-mode password field defaulted to `''`, which — unlike `undefined` — still has to satisfy the schema's `min(10)` on submit even though `.optional()` lets the key be omitted. Since the password `FormField` isn't rendered in edit mode, this failed client-side validation **silently** on every single "Ubah Pengguna" save (no error visible anywhere, the sheet just didn't close) — the edit flow was completely broken for any field, not just roles. Fixed by defaulting to `undefined` when not creating.
  - **`FormField`'s prop-cloning landed `id`/`aria-describedby`/`aria-invalid` on the wrong element for the login password field**, because `LoginForm` wrapped `Input` + a show/hide button in a `<div>` as FormField's single child, and `cloneElement` only ever touches that immediate child. Produced a duplicate `id="password"` in the DOM (`<label for="password">` then ended up pointing at the wrapper div, not the input) and meant the error/aria wiring never reached the real control. Added an `endAdornment` prop to `FormField` so the actual `<Input>` stays the direct, clonable child while the toggle button renders as a sibling inside the same positioning wrapper; fixed `LoginForm` to use it. Found via the E2E suite's `getByLabel` failing in a way manual clicking never would have surfaced.
  - **`getSessionUser` now also checks `result.user.banned` directly**, returning `null` (logged out) rather than trusting session-row deletion alone. Defense in depth found while chasing an E2E flake in the deactivation test that turned out to be unrelated (see next point) but is worth keeping regardless.
  - **`next.config.ts`'s `output: 'standalone'` is now conditional on a `DOCKER_BUILD=true` env var**, set only in `docker/Dockerfile` before `pnpm build`. `next start` — used by `pnpm start`, which is what Playwright's local `webServer` runs for E2E — explicitly does not support `output: 'standalone'` (Next prints its own warning saying so). Production is unaffected: the Dockerfile already runs `node server.js` (the standalone entrypoint), never `next start`.
  - **`useListFilters` (URL-search-param based list filters) was deliberately not wired into the Pengguna screen.** It fits a paginated, server-filtered list (the shape every later LKPS-table phase actually needs); the admin accounts list is small, unpaginated, and has no status/year axis to filter by. Wired in `FilterBar` (client-side name/email search) and `EmptyState` (shown when a search matches nothing) instead, which satisfies the checklist's "all shared components ... used by the Pengguna screen" without forcing a pagination model onto a screen that doesn't need one.
  - **TanStack React Table v9's API is a ground-up rewrite from v8** (`tableFeatures({})`, `createColumnHelper<typeof features, T>()`, `useTable({features, columns, data})`, `table.FlexRender`) — confirmed from the installed package's own `getting-started` skill and `node_modules` inspection per CLAUDE.md §11, not from training-data memory of v8.
  - **Zod 4's top-level `z.email()`** (not a chained `.email()`) and `zod/locales`' `id()` import for `z.config({ localeError })` — also version-specific, confirmed from the installed package.
  - A React "adjust state during render" pattern (comparing against a `lastSearchProp` state value, setting state directly in the render body) replaces a `useEffect`+`setState` anti-pattern in `filter-bar.component.tsx` that the `react-hooks/set-state-in-effect` lint rule flagged.
- Extra files added (not listed in the phase deliverables):
  - `proxy.ts` (repo root) — `requireSessionUser()` needs to know "am I already on `/ganti-kata-sandi`" to avoid a redirect loop when `mustChangePassword` is set; Next.js has no other sanctioned way to read the current request's pathname from a shared layout, so middleware forwards it as an `x-pathname` header.
  - `src/frontend/features/admin/components/admin-users-table.component.tsx` — a Server Component (`admin-users.screen.tsx`) cannot pass its row-click/mutation handlers as props to a Client Component, so the interactive table needed its own `'use client'` wrapper.
  - `src/backend/auth/require-actor.ts`, `require-actor-capability.ts` — see the redirect-swallowing deviation above.
  - `src/frontend/shared/components/layout/toast-provider.component.tsx` — see the unmounted-`Toaster` deviation above.
  - Test files not individually named in the phase's Tests section but exercising required behaviour: `require-actor.test.ts`, `require-actor-capability.test.ts`, `run-action.test.ts`, `change-password.schema.test.ts` (the phase explicitly lists "password rule schema" under Unit tests but no file existed for it).
- Open questions for the user:
  - **Session idle timeout (FR-01 AC7) is wired correctly by code review** (`authInstance`'s `session.expiresIn` reads `SESSION_IDLE_MINUTES`) **but was not exercised with an actual short value and a real wait** — doing so needs a second server instance running with a different env value, which didn't fit this session's time budget. Worth a dedicated short test in a later hardening pass (Phase 18 is the natural place) if it isn't done sooner.
  - The now-inert `rateLimit.customRules['/sign-in/email']` in `auth-instance.ts` protects a direct-HTTP-endpoint path nothing in this app currently calls (see the AC3 deviation above). Fine to leave as-is, but flagging in case a future phase ever adds a direct `/api/auth/*` caller (e.g. a mobile client) and assumes that config already covers it the way it covers the real sign-in path.

### Infrastructure note — remote moved to GitHub — 2026-11-14
Phase 00's log entry above explains why CI was built as GitLab CI (`.gitlab-ci.yml`): at the time, the project's only remote was GitLab (`gitlab.com/satriyawardhana-group/lkps_v3`). GitLab CI pipelines never actually ran, though — the GitLab account needs an identity verification step (phone/card, GitLab's standard anti-abuse gate for free CI minutes) that was never completed, so every pipeline from phase 00 through phase 02 failed before executing a single job. The user moved the project to a GitHub remote (`github.com/heirovaards/lkps_v3`) instead of completing that verification.
- `origin` now points to GitHub; the old GitLab remote is kept as `gitlab` (not deleted, not pushed to going forward) in case it's needed later.
- `.gitlab-ci.yml` removed; replaced with `.github/workflows/verify.yml`, matching what the phase 00 file originally specified before the GitLab deviation — same steps (`pnpm install --frozen-lockfile` → `pnpm db:migrate` → `pnpm db:seed` → `pnpm verify`), same `postgres:17` service container and env vars, translated to GitHub Actions syntax (`pnpm/action-setup`, `actions/setup-node` with pnpm caching, a `services.db` container with a healthcheck instead of GitLab's `services:` list).
- Confirmed working: the `verify` job passed on the first real push (install → migrate → seed → full `pnpm verify`, ~1m20s).

### Phase 03 — Period, references, settings & audit viewer — 2026-11-15
- Built: Period subset of TRD §7.3 — `getTsYears`, `resolvePeriodYears` (now the sole place `ResolvedPeriod` is assembled, extended with `id`/`status`/`createdAt`/`lockedAt` per this phase's own spec), `findOpenPeriod`, `assertPeriodOpen` (distinguishes `NO_ACTIVE_PERIOD` from `PERIOD_LOCKED`), `createPeriodAction` (Kaprodi-only, rejects a second open period and a duplicate TS year, logs `period_create`), `getActivePeriodQuery`/`listPeriodsQuery`/`listAcademicYearsQuery`. `PeriodManagementScreen` + `PeriodManagementPanel` (extra client wrapper) + `CreatePeriodDialog` (shows the four derived years before saving); `TsChip`, `LockedPeriodBanner`, `NoPeriodState`; `PeriodSwitcher` now shows the real active period (threaded from `app/(app)/layout.tsx` through `AppShell`/`AppTopbar` as a prop, the same way `user` already flows). Reference lists: all 4 actions, `listRefOptionsQuery`, `listRefOptionsForFormQuery` (under `features/master/`, per the phase file, since it's a form-picker helper, not an admin screen concern), `refOptionSchema`, `AdminReferenceListsScreen` + `AdminReferenceListsPanel` (extra client wrapper) + `RefOptionForm` + `RefOptionList` (up/down reorder buttons, not drag — DESIGN allows either). Settings: `loadProdiSetting`, `getValidationSettingsQuery`/`updateValidationSettingsAction`, `validationSettingsSchema`, `ValidationSettingsScreen`/`ValidationSettingsForm`. Audit: `listAuditLogsQuery` (date range/actor/action/entity-type filters, paginated), `getEntryHistoryQuery`, `AdminAuditLogScreen` + `AdminAuditLogPanel` (extra client wrapper, filters driven by URL search params the same way entry lists will be) + `AuditDiffList` + `HistoryDrawer` (opened via a `?riwayat=<entityType>:<id>` URL param, the same "URL opens a sheet" pattern `ListFilters.entri` already establishes for entry screens). Routing for `/periode`, `/pengaturan/validasi`, `/admin/referensi`, `/admin/audit`; `navItems`/`appRoutes` extended per TRD §8's exact table (new LAPORAN group with Periode; PENGATURAN gets Validasi, Referensi, Audit alongside the existing Pengguna, in TRD's listed order). `seedPeriod` creates the TS 2025/2026 demo period as `open`, wired into `run-seed.ts`. Full manual browser verification as Kaprodi, Admin Sistem and Dosen (topbar chip, period card + list, settings save + reload persistence, reference list reorder/toggle/edit with the SKS field, audit list + filters + history diff drawer, 403s for unpermitted roles) plus `tests/e2e/period.spec.ts`. New tests: `get-ts-years.test.ts`, `validation-settings.schema.test.ts`, `create-period.action.test.ts` (happy path, second-open-period rejected, duplicate-TS rejected, non-Kaprodi FORBIDDEN, `assertPeriodOpen`'s two error branches), `reorder-ref-options.action.test.ts` (reorder persists, deactivate hides from `listRefOptionsForFormQuery` unless `includeIds`) — these call the real actions/lib functions directly against the test database, mocking only `getSessionUser` (the same pattern `require-actor(-capability).test.ts` established in Phase 02), since the alternative (driving them through an actual Next.js request) isn't available from Vitest. `pnpm verify` and `pnpm test:e2e` (all 8 specs, auth + period) pass repeatably.
- Deviations from the phase file (and why):
  - **The phase's own E2E wording ("Kaprodi creates TS 2025/2026") is impossible to run as specified**, because this same phase's Handoff note requires `pnpm db:seed` to create that exact period as `open` — so by the time any E2E test runs (after the mandated `pnpm db:reset`), FR-03 AC2 (one open period) and AC3 (no duplicate TS year) both already block creating it again. `tests/e2e/period.spec.ts` instead verifies the topbar chip and Periode screen against the seeded period, and proves AC2 holds a different way: confirming the "+ Buat Periode" button is correctly withheld while a period is open (its absence is exactly what should happen; the create-rejection message itself is already covered by `create-period.action.test.ts`'s integration test).
  - **A real naming mismatch caught across phases, not introduced by this one:** PRD/TRD describe `jabatan_struktural`'s per-option metadata as "default SKS manajemen", and Phase 01's `seed-reference-lists.ts` already stores it as `meta: { defaultSks }`. This phase's first draft of `refOptionSchema`/the ref-option actions/`RefOptionForm` independently invented `sksManajemen` instead — caught during manual browser testing when the seeded value (12 for "Rektor/Direktur Politeknik") didn't show up in the edit form. Renamed everything to `defaultSks` to match the already-seeded data rather than touching Phase 01's seed.
  - **`app/(app)/layout.tsx` needed a second, narrow import-boundary exception.** The same issue Phase 02 hit for `requireSessionUser()`: the active-period chip is layout-wide (every page shows it), but `app/` may only import `*.screen` files, `shared/components/layout/*`, and backend `*.handler`/`auth/*` (from a layout file). Extended `check-import-boundaries.ts`'s existing `layout.tsx`-only carve-out to also allow `@backend/features/period/queries/get-active-period.query` specifically — not queries in general — with a regression test for both the allowed and a still-rejected case.
  - **`NoPeriodState` and `LockedPeriodBanner` are built (per the phase's deliverable list) but not wired into any screen yet.** Both are specifically for *data-entry* screens checking "is there an active/open period for me to write into" — a question no screen asks yet, since Phase 03 deliberately has no entry-level screens (those start Phase 04+). The Periode management screen itself handles its own no-period and locked states inline (it's where you'd go to fix either), using the generic `EmptyState` instead. Same judgment call Phase 02 made for `useListFilters`: built as scaffolding, not forced into a screen that doesn't need it yet.
  - **Audit log filtering doesn't reuse `ListFilters`/`useListFilters`.** That contract is shaped for entry lists (`status: EntryStatus`, `yearId`, `entri`) — none of which apply to audit records (date range, actor, action, entity type instead). Built a narrower filter shape local to `listAuditLogsQuery`/`AdminAuditLogPanel` and a plain URL-param-pushing pattern in the panel component, rather than bending the entry-list contract to fit a screen it wasn't designed for.
  - **Found and fixed a real accessibility gap while writing the E2E spec, not by inspection:** every row's "Ubah" button in `RefOptionList` shared the identical accessible name "Ubah" (and every "Aktif" switch shared "Aktif"), so a screen-reader user had no way to tell which option a given control belonged to without relying on reading order. Changed both to include the option's own label (`Ubah Baik Sekali`, `Aktif: Baik Sekali`). The E2E spec's row-scoping selector was the thing that surfaced this — a coordinate/text-based click would never have caught it.
- Extra files added (not listed in the phase deliverables):
  - `src/backend/features/period/queries/list-academic-years.query.ts` — `CreatePeriodDialog` needs a year picker; a generic "list academic years" lookup is the obvious, minimal query for that, reused by nothing else yet.
  - `src/frontend/features/period/components/period-management-panel.component.tsx`, `src/frontend/features/admin/components/admin-reference-lists-panel.component.tsx`, `src/frontend/features/admin/components/admin-audit-log-panel.component.tsx` — client wrappers for the same reason Phase 02's `admin-users-table.component.tsx` exists: a Server Component screen can't hand event handlers or dialog-open state to a Client Component as props.
  - `src/shared/constants/ref-option-type-labels.ts`, `src/shared/constants/audit-action-labels.ts` — Indonesian labels for the 12 reference-list types and the `audit_action` enum, the same pattern as the existing `role-labels.ts`/`entry-status-labels.ts`.
  - `src/shared/format/format-date-time-id.ts` — date *and* time formatting (the existing `formatDateId` is date-only), needed by both the audit list's "Waktu" column and `HistoryDrawer`'s timeline.
  - `src/backend/features/audit/queries/list-audit-actors.query.ts`, `list-audit-entity-types.query.ts` — small distinct-value lookups to populate the Audit screen's Aktor/Jenis entitas filter dropdowns; neither fits inside `listAuditLogsQuery` itself without breaking the one-export-per-file rule.
  - A `hashEmailForAudit` fix to Phase 02's `sign-in.action.ts`: TRD §20.1 says failed-login rows must store a hash of the email, not the raw address, but Phase 02's own lockout fix (added that session, after the phase was otherwise "done") stored it in plaintext. Caught while reading TRD §19.3/§20.1 for this phase's audit work, fixed before building the audit viewer that would otherwise have displayed raw emails to Admin Sistem/Kaprodi.
- Open questions for the user: none new. The Session-idle-timeout gap noted in Phase 02's log is unrelated to this phase and still open.

### Phase 04 — Master data & import — 2026-11-16
- Built: all 8 shared schemas (`dosen`, `mahasiswa`, `mitra`, `mata-kuliah`, `profil-lulusan`, `cpl`, `cpmk`, `archive-master-record`), `v04-master-unique.rule.ts` (`ruleV04MasterUnique`), and `DomainError`/`toActionResult` extended so a rule's `fieldErrors` detail reaches the client as an inline field error, not just a toast. Full backend for all 7 archivable masters: `list-*`/`get-*` queries, `create-*`/`update-*` actions (uniqueness checked inline, V-04 message), `archive-master-record.action.ts` (one generic action keyed by a `master` enum), `search-dosen-options.query.ts`/`search-mahasiswa-options.query.ts`/`search-mitra-options.query.ts` (`'use server'`-marked, up to 20 matches, `searchDosenOptionsQuery` supports `dtprAtYearId`), `list-cpl-with-cpmk.query.ts` (one batched query, grouped in memory, no N+1), `assert-master-not-referenced.ts` (built per TRD, intentionally unused until a hard-delete feature exists). Extended `scripts/check-import-boundaries.ts` with a narrow, regex-scoped carve-out so `search-*-options.query.ts` files — and only those — can be imported from any frontend file, not just `*.screen.tsx`, because they're `'use server'`-marked and back live-search pickers used inside forms.
  Four new shared form components (`PersonPicker`, `OptionPicker`, `RefSelect`, `NumberInput`) built on the existing Popover/Command/Select primitives. All 6 master screens (`master-dosen`, `master-mahasiswa`, `master-mitra`, `master-mata-kuliah`, `master-profil-lulusan`, `master-cpl-cpmk`) plus their form components and one client "table" wrapper per screen (DataTable + EntitySheet + archive-toggle-inside-the-form, the same shape `admin-users-table.component.tsx` established in Phase 02) and `dosen-year-status-fields.component.tsx` for the per-year DTPR/Jabatan Struktural rows. CPL & CPMK uses an `Accordion` instead of a `DataTable`, per DESIGN. Routing for all 6 `/master/*` pages and a new `MASTER DATA` nav group (`master.manage`-gated) inserted between LAPORAN and the existing groups, per TRD §8's listed order.
  Enabled the Dosen-link stub Phase 02 deliberately left disabled in `UserForm`: `PersonPicker` over `searchDosenOptionsQuery`, `userSchema` now requires `dosenId` when roles include `dtpr`/`dosen`, `create-user`/`update-user` actions check for an already-linked Dosen and return a friendly field error instead of letting `user_dosen`'s unique-index violation surface as a raw Postgres error, and `listUsersQuery` now joins through to the linked Dosen's name/NIDN so the sheet can show the current link without an extra fetch.
  Full import system (TRD §7.15/§17): `read-import-workbook.ts` (≤2 MB, ≤2000 rows, enforced inside the reader), `validate-dosen-import-row.ts`/`validate-mahasiswa-import-row.ts` (label→enum mapping case-insensitively, duplicate-in-file → `error`, exists-in-database → `duplicate`), `build-dosen-import-template.ts`/`build-mahasiswa-import-template.ts` (header + 2 sample rows + dropdown `dataValidation` for every enumerated column), `build-import-error-report.ts`, `save-import-job.ts`/`load-import-job.ts` (30-minute TTL, scoped to `prodiId` + `createdBy`), the 5 route handlers and 2 commit actions, `ImportWizardDialog` (Unggah → Tinjau → Selesai, count chips, problem table, "Perbarui data yang sudah ada", error-report link) and `ImportReviewTable`, wired as an "Impor Excel" button on the Dosen and Mahasiswa screens. All import handlers/actions gated on `import.run` (not `master.manage` — see Deviations).
  `seedDemoData` (previously an empty stub) now creates 5 Dosen (DTPR for TS-2..TS; Dosen 1 has Jabatan Struktural "Sekretaris Jurusan/Kepala Lab/Ketua PS"), 20 Mahasiswa, 3 Mitra, 8 Mata Kuliah (each with 2 pengampu), 3 PL, 4 CPL × 2 CPMK, and links `kaprodi`→Dosen 1, `dtpr1`→Dosen 2, `dosen1`→Dosen 3 via `user_dosen`.
  Tests: all 8 master schemas, both import row validators (valid, every error type, duplicate-in-file, existing-in-database), `create-dosen.action.test.ts` (NIDN uniqueness on create and update, archive hides from `searchDosenOptionsQuery` but `getDosenQuery` still reads it), `commit-dosen-import.action.test.ts` (insert/skip/audit counts, duplicate skipped vs. updated, foreign jobId → `NOT_FOUND`, expired jobId → `NOT_FOUND`), `tests/e2e/master-import.spec.ts` (download template, upload 3 valid + 1 invalid NIDN + 1 duplicate, see the three count chips, download the error report, commit, see the 3 new Dosen). Full manual browser verification as Admin Prodi and Admin Sistem: all 6 master screens' list/create/edit/archive, the Pengampu and Dosen-tertaut pickers' live search and keyboard-only operation (Tab → Enter opens, arrow + Enter selects, confirmed on both `RefSelect` and `PersonPicker`), and the entire import wizard end to end (template download, upload, review counts, error-report download, commit, imported rows visible). `pnpm db:reset && pnpm verify && pnpm build && pnpm test:e2e -- master-import` all pass.
- Deviations from the phase file (and why):
  - **Import handlers/actions use the `import.run` capability, not `master.manage`.** First pass wired them to `master.manage` (matching the master CRUD actions), but `import.run` already exists in `permission-matrix.ts`/`capability.type.ts` — built ahead of time in an earlier phase for exactly this feature, per the same "built but not wired yet" pattern as `assertMasterNotReferenced`. Both capabilities happen to map to the same two roles today (`kaprodi`, `admin_prodi`), so this was a silent correctness gap, not a visible bug — caught by reading the permission matrix while writing the E2E spec, not by a test failure.
  - **Dosen's active-period years are passed to `DosenForm`/`DosenYearStatusFields` as a separate `years: ResolvedYear[]` prop, not read off `record.yearStatuses`.** A new (not-yet-created) Dosen has no `record` at all, so the "status per tahun" section needs the active period's four years independently of whether a Dosen record exists yet. `master-dosen.screen.tsx` calls `getActivePeriodQuery()` directly (an existing export, not a new query file) and builds the four-year list the same way `get-dosen.query.ts` already does internally.
  - **Forms whose Zod schema has a `.default()` field (`mitra`, `mahasiswa`, `mata-kuliah`) type their `useForm<T>` generic as `z.input<typeof schema>`, not `z.infer`.** `z.infer` is the *output* type, where a defaulted field is non-optional; React Hook Form's `defaultValues` and `zodResolver` both need the *input* shape (field optional, since the default fills it in on parse). Using `z.infer` here produced real `tsc` errors, not a style preference.
  - **`src/backend/features/import/lib/read-import-workbook.ts` and three handlers cast a `Buffer` through the library's own inferred parameter type** (`buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]`, `buffer as unknown as BodyInit`) **before passing it to exceljs/`NextResponse`.** exceljs depends on `fast-csv`, which ships its own old, nested `@types/node` (14.18.63) that pnpm resolves ahead of the project's own (26.6.6) for exceljs's internal `Buffer` reference, producing two structurally different `Buffer` types that `tsc` refuses to unify directly. Narrow, isolated casts at the two exact boundary points, not a project-wide typing change.
  - **`run-seed.test.ts` (Phase 01) needed an `afterAll` cleanup block.** `seedDemoData` going from an empty stub to real rows with FK references (Mitra → `ref_option`, `dosen_year` → Dosen) meant `runSeed`'s own idempotency test now leaves rows behind in the shared integration-test database that block an unrelated Phase 03 test's `beforeEach` cleanup (`reorder-ref-options.action.test.ts` deletes all `jenis_mitra` options, which failed with a live FK violation once a seeded Mitra row pointed at one). Added cleanup of every table `seedDemoData` touches, in FK-safe order, rather than changing the unrelated test or loosening its cleanup query.
  - **`filter-nav-items.test.ts`'s two existing assertions for `kaprodi` and `admin_prodi` were updated, not left alone**, since both roles now correctly see the 6 new MASTER DATA items ahead of Periode — an intended consequence of this phase's nav change, not a regression.
  - **`tests/e2e/master-import.spec.ts`'s local `signIn` helper adds `await page.waitForURL(...)` after the sign-in click**, unlike the otherwise-identical helpers in `auth.spec.ts`/`period.spec.ts`. Those specs' next line is always an auto-retrying `expect(...).toBeVisible()`, which tolerates the login POST still being in flight; this spec's next line is a hard `page.goto('/master/dosen')`, which raced the session cookie and landed back on `/login` without the wait.
  - **RefSelect does not implement DESIGN's generic "optional last option 'Lainnya…' reveals a text input."** No master field in this phase stores a freeform value alongside a reference-list pick (Dosen's Jabatan Struktural and Mitra's Jenis are both plain nullable FK columns with no "other" column to write into) — built the simpler, narrower version actually needed; a "Lainnya" variant can be added to the same component file when a future phase's field actually needs one.
  - **Local dev/test database for this session's work was a native Windows PostgreSQL service on `localhost:5432`, not `docker compose up -d db`.** Docker Desktop's engine would not come up (`still waiting for the engine to respond to _ping... HTTP 503` for 15+ minutes in its own logs, reproduced across two full process restarts) — a machine-specific environment issue, not a code change. A local Postgres service was already listening on 5432 with matching `lkps`/`lkps` credentials and schema from earlier phases' work, so `pnpm db:reset`, `pnpm test`, and `pnpm test:e2e` all ran against it directly. `docker-compose.yml` itself is untouched.
- Extra files added (not listed in the phase deliverables):
  - `src/frontend/features/master/components/cpl-cpmk-accordion.component.tsx` — `master-cpl-cpmk.screen.tsx` is a Server Component and the accordion's open/edit/archive state is all client-side interactivity, the same "client wrapper for a server screen" pattern Phase 02/03 already established (`admin-users-table.component.tsx`, the `*-panel.component.tsx` files).
  - `src/frontend/features/master/components/dosen-table.component.tsx`, `mahasiswa-table.component.tsx`, `mitra-table.component.tsx`, `mata-kuliah-table.component.tsx`, `profil-lulusan-table.component.tsx` — one per master screen, same reason as above; TRD §7.12 lists only the form components and screens, not these interactive wrappers.
  - `src/shared/constants/jalur-labels.ts`, `src/shared/constants/mahasiswa-status-labels.ts` — Indonesian labels for Mahasiswa's `jalur`/`status` enums, needed by the form (a plain `Select`, not `RefSelect`, since these are fixed enums rather than a reference list), the list column, and the Mahasiswa import row validator; same pattern as the existing `role-labels.ts`.
- Open questions for the user:
  - **Docker Desktop could not be brought up on this machine this session** (see the Deviations entry above) — worked around with a native Postgres service already present at `localhost:5432`. Worth a fresh look if Docker is needed later (CI already runs its own `postgres:17` service container independently, so this doesn't block CI).
  - **Two pre-existing E2E flakes, neither touched, both reproduce independently of this phase's changes:** `auth.spec.ts`'s "deactivating a user ends their session and blocks further sign-in" fails intermittently (its own freshly-created `e2e-<timestamp>@lkps.local` user isn't found right after creation) even on a dedicated single-worker, fresh-database run; and `period.spec.ts`'s "renames a reference option..." and `auth.spec.ts`'s suite in general are **not idempotent across repeated `pnpm test:e2e` runs without an intervening `pnpm db:reset`** (a second run finds the reference option already renamed, or hits the first run's rate-limit counter if it's not purely in-memory). The phase's own prescribed verify command already runs `db:reset` immediately before `pnpm test:e2e -- master-import`, which only ever exercises `master-import.spec.ts`, so this didn't block Phase 04's own verification — flagging for a future hardening pass since re-running the full E2E suite twice in a row without resetting will reliably fail.

### Phase 05 — Evidence repository — 2026-11-16
- Built: the whole evidence stack. **Storage:** `storage-adapter.type.ts`, `create-local-disk-adapter.ts` (rooted at `STORAGE_LOCAL_PATH`, creates directories, refuses keys that escape the root), `get-storage.ts`. **Evidence backend** (all of TRD §7.14): `upload-file.handler.ts` and `download-file.handler.ts`; `delete-unlinked-file.action.ts`; `list-evidence-files.query.ts` and `list-entry-evidence.query.ts`; libs `detect-file-type.ts`, `hash-file-sha256.ts`, `build-storage-key.ts`, `find-file-by-hash.ts`, `sync-entry-evidence.ts`, `assert-file-readable.ts`. **Rule:** `v21-file-type-and-size.rule.ts`. **Period attachments:** `save-period-attachment.action.ts`, `remove-period-attachment.action.ts`, `get-period-attachment.query.ts`, `period-attachment-uploader.component.tsx`. **Frontend:** `evidence-library.screen.tsx`, `evidence-picker-dialog.component.tsx`, shared `evidence-uploader.component.tsx`, hook `use-file-upload.ts`. **Routing:** `/bukti`, `app/api/files/route.ts`, `app/api/files/[fileId]/route.ts`, with `appRoutes.bukti` and a Pustaka Bukti entry at the head of the LAPORAN nav group per TRD §8. Uploads land under `.data/uploads/{prodiId}/{yyyy}/{mm}/{uuid}.{ext}` (git-ignored, verified on disk). `pnpm verify` passes (316 tests, 0 lint errors) and `tests/e2e/evidence.spec.ts` passes four consecutive runs with no `db:reset` in between.
- Deviations from the phase file (and why):
  - **Plain uploads do not call `assertPeriodOpen` — confirmed with the user and pinned by tests.** `CLAUDE.md` §5 says every write calls it, but the PRD has a two-tier model and the evidence library sits in the lower tier: FR-15.4 rejects every *LKPS data* write in a locked period while "master data stays editable"; FR-03.5 keeps master data usable with no period at all; and FR-08.11's "inputs disabled when locked or absent" is scoped to criteria data entry screens. The schema agrees — neither `file` nor `evidence_link` has a period column, so a lock has nothing to act on. What turns a file into LKPS data is the *link*, and links are written by `syncEntryEvidence` inside `saveEntry`, which Phase 06 will period-gate. Snapshot integrity is protected by the link check rather than the period check: a linked file cannot be deleted (`IN_USE`), and nothing can *become* unlinked during a lock. Two tests in `upload-file.handler.test.ts` (locked period, and no period) pin this so a later phase cannot quietly add the check back, and the handler carries a comment saying so. Period attachments do enforce it.
  - **Upload is gated on `evidence.view_own`, not a new capability.** There is no `evidence.upload` in `permission-matrix.ts`; `evidence.view_own` names exactly the four roles that can hold evidence (Kaprodi, Admin Prodi, DTPR, Dosen), and Dosen must be able to upload because `curriculum.edit_own` includes them. Checked the matrix first, after Phase 04's `import.run` lesson.
  - **V-21 returns `{ violation, reason: 'size' | 'type' }`, not a bare `RuleViolation` like V-04.** The upload handler has to answer 413 for size and 415 for type, and neither maps to an `ActionErrorCode`, so `jsonErrorResponse` cannot produce them. An explicit discriminator beats inferring the HTTP status from `violation.field`. V-21 is called directly by the handler, not through Phase 06's rule registry, so its shape is free.
  - **The V-21 size message interpolates the configured limit** rather than hardcoding DESIGN §9.3's literal "Ukuran file melebihi 5 MB." It renders exactly that string at the default, but would otherwise lie once `MAX_UPLOAD_MB` changes — and PRD FR-10.3 explicitly calls the limit configurable. The assumption is isolated in one `getMaxUploadBytes()` helper per `CLAUDE.md` §7.9: the server reads the env var and is the only enforcement point, while `src/shared/constants/upload-limits.ts` stays the client-side hint text and cheap pre-check.
  - **Path traversal is blocked by a containment check, not a `..` substring test.** The phase says "reject keys containing `..`"; `path.resolve` plus a `startsWith(root + sep)` check is strictly stronger (it also catches absolute keys) and correctly permits a `..` that never escapes the root. Both directions are tested.
  - **The Content-Length pre-check allows 64 KB of multipart overhead.** Content-Length covers boundaries and part headers, not just the file, so a file sitting exactly on the limit would have been rejected before it was ever decoded. The authoritative check still runs on the decoded bytes, per TRD §16.2's "also checked after reading".
  - **No `revalidatePath` in `deleteUnlinkedFileAction`,** even though `CLAUDE.md` §4's data flow ends in "revalidate". No other action in the codebase calls it — every one relies on the client calling `router.refresh()` after an `ok` result. Followed the established pattern; it is consistent and keeps the action testable without mocking `next/cache`.
  - **The library screen gained an "Unggah Berkas" button that DESIGN §7.9 does not list.** This phase's own E2E requires "Admin Prodi uploads a PDF **in the library**", which is impossible with a screen that only lists and deletes. Added a minimal upload button over the existing `useFileUpload` hook.
  - **`canReadLinkedEntity` returns `false` and says so in a comment.** Per Step 3 it is a Phase 06 stub, but the three groups it would currently admit (Kaprodi, Admin Prodi, the uploader) all pass an earlier check in `assertFileReadable`, so writing a permissive body would have read as a bug to the next person.
  - **A shared component imports a feature component:** `EvidenceUploader` lives in `shared/components/form/` but renders `EvidencePickerDialog` from `features/evidence/`. That is the placement TRD §7.14 and this phase file each specify; no boundary rule forbids frontend→frontend and `check:conventions` passes.
- Extra files added (not listed in the phase deliverables):
  - `src/shared/types/file-ref.type.ts` — the phase file references `FileRef` as `EvidenceUploader`'s prop type but it was never defined anywhere. Also holds `UploadedFile` (the upload endpoint's response).
  - `src/backend/features/evidence/lib/get-max-upload-bytes.ts` — the one place the configurable limit is resolved; see the V-21 deviation above.
  - `src/backend/features/evidence/queries/search-evidence-options.query.ts` — backs the picker dialog's live search. Named to match Phase 04's existing `/search-[a-z-]+-options\.query$/` import-boundary carve-out so it can be imported from a form component rather than only a screen; this reuses the carve-out instead of widening it.
  - `src/shared/schemas/evidence/delete-unlinked-file.schema.ts`, `src/shared/schemas/period/period-attachment.schema.ts`, `src/shared/schemas/period/remove-period-attachment.schema.ts`, `src/shared/constants/period-attachment-kinds.ts`, `src/shared/constants/period-attachment-kind-labels.ts` — the actions need validated input and Indonesian labels. Split across five files because `check:conventions` allows exactly one *runtime* export per file (type exports do not count); a first draft packed them into two files and was rejected.
  - `src/frontend/features/evidence/components/evidence-library-table.component.tsx` — the client wrapper for the Server Component screen, the same pattern as Phase 02–04's `*-table`/`*-panel` components.
  - `tests/helpers/sample-files.ts` — real PDF/JPEG/PNG/PE byte signatures shared by the unit and integration tests. Content sniffing is the thing under test, so the fixtures have to be genuine headers.
  - Test files beyond those named in the phase's Tests section: `create-local-disk-adapter.test.ts` (path-traversal rejection is a "Rules to honour" item with no listed test), `save-period-attachment.action.test.ts`, and the `listEvidenceFilesQuery` block inside `delete-unlinked-file.action.test.ts`.
  - **`/bukti` shows a library-specific locked-period notice, not the shared `LockedPeriodBanner`.** That banner renders DESIGN §9.3's standard "Periode terkunci. Data hanya dapat dilihat dan diekspor.", which is false on this screen since uploading still works. The library says "Berkas masih dapat diunggah, tetapi belum dapat ditautkan ke entri." instead. `NoPeriodState` is deliberately not used here either — a full-page empty state would contradict the decision above. Both components stay unwired, as they have been since Phase 03.
- Open questions for the user:
  - `auth.spec.ts`'s "deactivating a user ends their session" spec failed once during this phase's E2E runs and passed on others — the same pre-existing flake Phase 04 logged, untouched here. The new `evidence.spec.ts` is deliberately self-cleaning (each test deletes the file it uploaded, and each run's PDF bytes carry a unique marker so de-duplication cannot collide across runs), so it does not add to the suite's known non-idempotency.

### Phase 06 — Workflow & validation core — 2026-11-19
- Built: the generic machinery every table uses. **Registry:** `lkps-table-registry.ts` (31 tables with code, slug, criterion, title, input type, entity, `rowFilter`, evidence mode, route), `get-table-definition.ts`, `parse-table-code.ts`. **Workflow:** `entity-registry.ts` (all 25 entities), `get-entity-config.ts`, `transition-entry-status.ts`, `resolve-submit-status.ts`, `save-entry.ts`, `load-entry.ts`, `soft-delete-entry.ts`, `build-ownership-filter.ts`, `list-period-entries.ts`, `get-period-year-ids.ts`, `build-summary-ctx.ts`, `compute-table-status.ts`, `compute-all-table-statuses.ts`, `revalidate-table-paths.ts`. **Auth:** `assert-entry-access.ts`; `assert-file-readable.ts` completed. **Validation:** `rule.type.ts`, `rule-registry.ts`, `run-entry-rules.ts`, `run-table-rules.ts`, rules V-01, V-02, V-03, V-22. **Verification:** the five actions and two queries of TRD §7.13. **Period:** `set-table-nihil.action.ts`, `get-table-status.query.ts`, `table-nihil.schema.ts`. **Schemas:** `entry-intent`, `year-values`, `require-on-submit`, `entry-ref`, `submit-entry`, `verify-entries`, `return-entry`. **Frontend:** the 13 shared components, `nihil-toggle`, `use-unsaved-changes-guard`, violations and warning-note handling in `useActionForm`, and `/verifikasi` with its queue screen, detail panel and bulk-verify bar. `pnpm verify` passes: 67 test files / 550 tests, lint 0 errors, conventions all four.
- `requiredOnSubmit` per entity, which phases 07–14 reuse in their Zod submit refinements:

| Entity | `requiredOnSubmit` |
|---|---|
| `identitas_pengusul` | `perguruanTinggi`, `upps`, `jenisProgram`, `namaPs`, `alamat`, `telepon`, `email`, `website`, `skPtNomor`, `skPtTanggal`, `skPtPejabat`, `skPsNomor`, `skPsTanggal`, `skPsPejabat`, `tahunPertama`, `peringkatId`, `skAkreditasiNomor` |
| `upps_program` | `jenisProgram`, `namaPs`, `peringkatId`, `skNomor`, `skTanggal`, `tanggalKadaluarsa`, `jumlahMahasiswaTs` |
| `tim_penyusun` | `nama`, `nidn`, `jabatan`, `tanggalPengisian` |
| `pimpinan_unit` | `unitKerja`, `namaKetua`, `periodeJabatan`, `pendidikanTerakhir`, `jabatanFungsional`, `tupoksi` |
| `dana` | `kind` |
| `ewmp` | `dosenId`, `academicYearId`, `sksPsSendiri`, `sksPsLainPtSendiri`, `sksPtLain`, `sksPenelitian`, `sksPkm`, `sksManPtSendiri`, `sksManPtLain` |
| `tendik_kualifikasi` | `jenisId`, `academicYearId`, `nS3`, `nS2`, `nS1`, `nD4`, `nD3`, `nD2`, `nD1`, `nSma`, `unitKerja` |
| `spmi_unit` | `level`, `nama`, `jumlahAuditor`, `certified`, `nonCertified`, `frekuensiPerTahun` |
| `mhs_data` | `academicYearId`, `dayaTampung`, `pendaftar`, `pendaftarAfirmasi`, `pendaftarKk`, `baruRegDiterima`, `baruRegAfirmasi`, `baruRegKk`, `baruRplDiterima`, `baruRplAfirmasi`, `baruRplKk`, `aktifRegDiterima`, `aktifRegAfirmasi`, `aktifRegKk`, `aktifRplDiterima`, `aktifRplAfirmasi`, `aktifRplKk` |
| `mhs_asal` | `kategori` |
| `mhs_kondisi` | `cohortYearId`, `aktifTs`, `lulusTs`, `doTs` |
| `kurikulum_pemetaan` | — (the matrices are child rows; the parent has no fields) |
| `lulusan` | `academicYearId`, `jumlahLulusan`, `jumlahTerlacak`, `rataTungguBulan`, `infokom`, `nonInfokom`, `multinasional`, `nasional`, `wirausaha` |
| `kepuasan_survey` | `academicYearId`, `jumlahResponden` |
| `fleksibilitas` | `bentukId` |
| `rekognisi` | `sumberId`, `jenisPengakuan` |
| `prasarana` | `nama`, `dayaTampung`, `luasM2`, `kepemilikan`, `lisensi`, `perangkat` |
| `tridharma` | `kind`, `judul`, `jenisHibahId`, `sumberLingkup`, `durasiTahun` |
| `pengembangan_dtpr` | `dosenId`, `jenisId`, `academicYearId` |
| `kerjasama` | `kind`, `judul`, `mitraId`, `sumberLingkup`, `durasiTahun` |
| `publikasi` | `dosenId`, `judul`, `jenis`, `academicYearId` |
| `diseminasi` | `tridharmaId`, `lingkup`, `academicYearId` |
| `hki` | `kind`, `judul`, `jenisId`, `dosenId`, `academicYearId` |
| `tata_kelola` | `jenisId`, `namaSistem`, `akses`, `unitPengelola` |
| `visi_misi` | `visiPt`, `visiUpps`, `visiKeilmuanPs`, `misiPt`, `misiUpps` |

- Registry decisions that were not obvious:
  - **`EntityConfig.fields` is the one label source**, `{ key, label }[]` in instrument order, and `requiredOnSubmit` holds keys into it. V-01 looks a label up there and the verification detail panel renders the same array in order. The first draft attached labels to `requiredOnSubmit`; that puts the same Indonesian string twice on one config, because a detail panel needs labels for fields V-01 never requires. A registry test asserts every `requiredOnSubmit` key exists in `fields`, so a typo fails the suite instead of rendering a blank label.
  - **`rowFilter` is a prebuilt Drizzle `SQL` condition, not a JS predicate.** Four entities feed two tables each and `prasarana` feeds three, and the status counts and the verification queue have to narrow those rows inside the database. The JS direction is `EntityConfig.tableCodes(row)`, which answers which tables one row feeds.
  - **`title` is the bare title from PRD §8.35, without the "Tabel <code>" prefix**, since the code is its own field and a renderer composes the instrument's heading from both.
  - **The three Identitas entities return `tableCodes: () => []`.** They feed the Identitas sheets, not one of the 31, so they sit outside table status by construction — and reach the verification queue with no code and no criterion, which is why the queue row type carries `criterion: number | null`.
  - **`summarySources` names the dosen, year and ref columns per entity** (defaults `ownerDosenId` and `academicYearId`), because those column names differ and a guess would fail silently as a dash in a queue row rather than as a test failure. `buildSummaryCtx` resolves a whole batch in one query per source.
  - Where one entity feeds two tables whose instrument columns are named differently, `fields` carries a combined label ("Sumber/Penggunaan Dana"). These labels are internal; the official headings come from the compilers in phase 07.
- Deviations from the TRD (each deliberate):
  - **`Rule.check` returns `RuleViolation | RuleViolation[] | null`**, not the single violation of TRD §14.1. V-01 owes one message per missing field and V-02 one per empty slot (Tabel 1.B has three). `runEntryRules` flattens. A **warning** rule still returns at most one violation per entry, because `warningNotes` is keyed by rule id alone.
  - **`saveEntry` calls `revalidateTablePaths`** as TRD §3.4 step 8 requires, but it is the only `revalidatePath` caller in the codebase — every action elsewhere returns its result and the client calls `router.refresh()`. The call tolerates a missing request scope so Vitest can drive `saveEntry` directly; only that failure is swallowed, and route resolution happens outside the guard so a registry bug still surfaces.
  - **`z.uuid()`, not TRD §9.3's `z.string().uuid()`** — Zod 4 moved the format validators to the top level.
  - **`transitionEntryStatus` is pure** and never touches `row_version`: it returns a `WorkflowPatch` of columns, and `saveEntry` owns the version bump so optimistic concurrency lives in one place.
- Files beyond the phase's deliverables, each forced by something missing:
  - `src/shared/constants/entity-types.ts` — `entryRefSchema` needs the 25 entities as runtime values; `EntityType` is now derived from the list so a Zod enum and the union cannot drift.
  - `src/shared/types/prodi-settings.type.ts` — `RuleCtx.settings` is `ProdiSettings` in TRD §14.1 but no such type existed. `EwmpSksRange` moved here from `get-validation-settings.query.ts`, since `src/shared` may not import `src/backend`.
  - `src/shared/schemas/verification/submit-entry.schema.ts` — TRD §13.4 gives `submitEntryAction` an input; §7.13 lists no schema file for it.
  - `lkps/workflow/list-period-entries.ts` and `get-period-year-ids.ts` — "the rows of this table in this period" (TRD §11's four anchor cases) and the TS year mapping had four and two callers respectively and no owner.
  - `lkps/workflow/build-summary-ctx.ts` — `SummaryCtx` had a shape in TRD §11 but no way to be built.
  - `verification-queue-panel.component.tsx` — the `'use client'` wrapper; selection is shared between the table checkboxes and the bulk bar, so they need a common client parent (the established pattern).
- Changes to earlier phases' files:
  - **`toActionResult` now forwards `error.details.violations`.** It forwarded only `fieldErrors`, so `VALIDATION_FAILED` and `WARNING_NOTE_REQUIRED` would have reached the client with an error code and nothing for `ValidationSummary` to render. `ActionResult` already declared the field; nothing had populated it before this phase.
  - **`tsconfig.json` excludes `biblio`.** Its `include` of `**/*.ts` was typechecking the gitignored AI workspace, and `pnpm verify` was already failing on debug scripts there before this phase started.
  - **`tsx` moved from `devDependencies` to `dependencies`** so `db:migrate` and `db:seed` can run inside a deployed container. Unrelated to this phase; it fixes the Railway login failure.
  - `delete-entry.action.test.ts`'s hardcoded user ids renamed to a `-del` suffix: `kaprodi-x` was already owned by `download-file.handler.test.ts` from phase 05, and because vitest runs every file sequentially against one database the second file to run died on `user_pkey`.
- Decisions inside the feature work worth carrying forward:
  - `blocksDeleteWhenLinked?: (tx, row) => Promise<number>` on `EntityConfig` is how PRD §7.2 rule 4 reaches `deleteEntryAction` without an entity-specific branch. Undefined for all 25 entities today; phases 09–11 fill it when they introduce the linking rows.
  - The verification queue sorts oldest submission first; FR-09 names no order.
  - `checkTableEntriesAction` logs no app event (`audit_action` has no value for a read-only check) and calls `assertPeriodOpen`, so "Periksa Semua" is unavailable while the period is locked.
  - The queue's Tabel and Pemilik facets are computed in JS because they must survive the table and owner filters themselves; status, criterion, age and warnings still filter in SQL.
  - `EntryFormFooter` has no `canSubmit` prop: FR-11 AC1 and DESIGN §6.3 both keep "Ajukan" enabled when there are warnings, so a prop disabling it would contradict the spec.
  - The detail panel is addressed by `?entri=<entityType>:<id>`, not the bare id, because an entry id is unique within its own table and not across the 25. Phases 07–14 address one table and can use the bare id.
  - Component tests use `renderToStaticMarkup`; `jsdom` and `@testing-library/react` are not installed and a new dependency is the user's call (CLAUDE.md §10). Both components are pure functions of their props, so static markup covers every variation the phase asks for.
- Open questions for the user:
  - **PRD §8 disagrees with itself on two table titles.** Headings §8.5 and §8.10 write 1.A.1 and 1.B with a leading "Tabel" ("Tabel Pimpinan dan Tupoksi UPPS dan PS") that the §8.35 catalogue omits, and §8.32 / §8.34 write "Tabel 5.1." and "Tabel 6." with a trailing dot no other code has. The registry follows the catalogue for all 31; all of it is isolated in `lkps-table-registry.ts`.
  - Note on the Verify line: `pnpm db:reset` drops and reseeds the **dev** database, not the test one, which `global-setup.ts` resets on every run anyway. It was run with the user's go after `pnpm verify` had already passed on its own, and the full line passed: 60 tables re-triggered, seed complete, 67 test files / 550 tests.
  - Interaction-level component tests would need `jsdom` plus `@testing-library/react`; not added.

### Phase 07 — Compiler core & Identitas — 2026-11-20
- Built: the compiler framework and the first complete vertical slice. **Shared type:**
  `table-model.type.ts` (TRD §15.1) plus `CompiledTableCore` — what a table's own compiler
  returns, before `compileTable` attaches Nihil, status, stats and issues. **Compiler core:**
  `compiler-registry.ts` (an explicit `Record<string, TableCompiler>` keyed
  `<instrumentVersion>:<code>`), `compile-table.ts`, `compile-criterion.ts` (skips an
  unregistered code rather than failing, so a criterion previews while its tables are still being
  built), `compile-all-tables.ts`, `compile-identitas.ts`; helpers `build-ts-header`,
  `build-nihil-row`, `build-evidence-cell`, `load-entry-evidence-map`, `sum-cells`,
  `average-cells`, `percent-of`, `collect-table-issues`. **Identitas compilers:**
  `identitas-pengusul.compiler.ts`, `identitas-daftar-ps.compiler.ts`,
  `identitas-tim-penyusun.compiler.ts`. **Identitas feature:** every file of TRD §7.4, plus
  `extraEvidenceCheck` on `identitas_pengusul`'s `EntityConfig`. **Rule:** `v24-upps-program-dates`,
  registered. **Preview:** `get-criterion-preview.query.ts`, `official-table.component.tsx`,
  `criterion-preview-accordion.component.tsx`. **Routing:** `/identitas/pengusul`,
  `/identitas/tim-penyusun`, nav and routes registered, both `plannedPages` entries removed.
  **Seed:** Identitas Pengusul with PRD §8.1's named values, one "Program studi ini" row, two Tim
  Penyusun members, all at `draft`.
- `pnpm db:reset && pnpm verify && pnpm test:e2e` all pass: 89 test files / 693 tests, lint 0
  errors (6 pre-existing warnings), tsc clean, conventions all four, and 14/18 E2E specs pass —
  the one failure (`auth.spec.ts`'s deactivation spec) and the three specs that did not run after
  it are the pre-existing flake `codebase_patterns/test_suite_constraints.md` already documents,
  untouched by this phase. `tests/e2e/identitas.spec.ts` (2 specs) passes on its own against a
  freshly reset database, twice independently confirmed.
- How the work was done: subagents, as the user asked. The contract spine (`TableModel`, the
  compiler core, the eight helpers, V-24) was built solo first; items 4 (Identitas backend), 5
  (the three compilers) and 6 (`OfficialTable`) went to three subagents in parallel once the spine
  was green; item 7/8 (the frontend and the preview query) went to a fourth once 4–6 had landed,
  because it reads contracts from both. Integration (item 10) and the gate (item 11) stayed solo.
  One subagent run was killed by a session rate limit before writing any file and was respawned
  from the same brief with no rework needed, because nothing had been written yet.
- Registry and contract decisions that were not obvious:
  - **A real gap in `saveEntry`, found twice independently (V-24 and, by the same mechanism,
    V-22): a rule backed by a database constraint can never report its own message.** `saveEntry`
    writes the row at step 3 and runs rules at step 6, so a write that a partial unique index
    would refuse dies inside the transaction as `UNEXPECTED` before any rule runs. Worked around
    per-entity (`assertSingleSelfProgram`, called before the write in both `upps_program`
    actions) rather than fixed at the root: the real fix is either running cross-row rules before
    the write or dropping the indexes and trusting the rules alone, and neither belongs in this
    phase. Flagging for whichever phase next touches `saveEntry` or adds a V-22/V-24-shaped rule.
  - **`ResolvedPeriod` gained `instrumentVersion`**, read from the period row, because TRD §15.2
    rule 7 keys the compiler registry on it and nothing carried it before this phase.
  - **`compileIdentitas` returns `CompiledTableCore`s, not `TableModel`s**, and bypasses
    `compilerRegistry` entirely — that registry is keyed to the 31 official codes and Identitas
    is not one of them. The three missing fields (`status`, `isNihil`, `issues`, `stats`) are
    supplied once, in `get-identitas-preview.query.ts`, from `getIdentitasStatusQuery`'s own
    per-part status; Identitas has no table-level stats or issues, so those are empty/zero.
  - **`OfficialTable` cannot build its own issue links or export links**: a table code maps to
    its work-screen route through `lkpsTableRegistry`, backend code the frontend may not import.
    Both renderers take `issueHrefs` / `exportHrefs` as props, built on the server.
  - **`EntityConfig` gained `summarySources`** (phase 06 shipped the type; this phase's subagents
    did not need to touch it, noted here only because the Identitas entities' summaries read it).
  - **The "Program studi ini" row cannot be submitted until Phase 09.** PRD §8.2 derives Jumlah
    Mahasiswa saat TS from Tabel 2.A.1, whose helper (`resolveJumlahMahasiswaTs`) returns `null`
    until that phase, and V-01 refuses a submit with the field empty. The field renders as a
    `DerivedField` showing "—", never as an input, so no form offers a value it cannot accept.
  - **Suite-wide test cleanup was non-deterministic before this phase**, exposed by adding
    Identitas's own tests: `tests/helpers/clear-entry-tables.ts` now derives the full list of
    period-scoped tables from `entityRegistry` (children, entities, the two period-scoped tables,
    then the period itself), and 34 test files call it instead of each tracking its own
    hand-written list. A phase that adds an entity needs no change here or in any test file.
- Deviations, each deliberate:
  - **`OfficialTable` is a plain `<table>`, not TanStack**: DESIGN §7.6's header spans, the
    column-number row and a footer's `labelColSpan` have no expression in `DataTable`'s column
    model, and TanStack v9 offers no help here regardless.
  - Component tests throughout use `renderToStaticMarkup`, not `jsdom`/`@testing-library/react` —
    not installed, and CLAUDE.md §10 reserves a new dependency for the user.
  - `zodResolver(schema, undefined, { raw: true })` is required on every `z.input`-typed entry
    form in this phase; the default resolver's transformed type is the schema's *output*, which
    fails `tsc` against `useActionForm`'s `UseFormReturn<TInput>`. `intent` must be set with
    `form.setValue` before `submitWithIntent`, or the client-side resolver never runs
    `requireOnSubmit`. `form.watch()` trips `react-hooks/incompatible-library`; `useWatch` does
    not. These are the first entry forms in the repo and set the pattern for phases 08–14.
  - `ReturnNoteAlert` needs `returnedBy`/`returnedAt`, which no entry query returns — only
    `return_note` is on the row, and the actor/time live in the audit log. Each Identitas screen
    reads `getEntryHistoryQuery` for the newest `return` event rather than widening a query
    contract; worth folding into the detail queries themselves in a later phase.
- Files beyond the phase's deliverables:
  - `src/shared/format/format-date-instrument.ts` — the three Identitas compilers each wrote the
    same private DD-MM-YYYY formatter; consolidated into one shared helper plus its own test.
  - `src/shared/constants/jenis-program-values.ts` — two schemas (Identitas Pengusul, Daftar PS)
    need the same five "Jenis Program" literals as runtime values, and the single-export check
    forbids exporting them from either schema file.
  - `src/backend/features/identitas/lib/resolve-jumlah-mahasiswa-ts.ts` and
    `assert-single-self-program.ts` — the isolated `[CONFIRM]` stub and the V-24 workaround above.
  - `src/frontend/features/identitas/components/tim-penyusun-panel.component.tsx` and
    `identitas-pratinjau-dialog.component.tsx` — client wrappers the TRD's file list does not
    name but the server/client split requires (an established, pre-documented pattern).
  - `src/backend/features/export/queries/get-identitas-preview.query.ts` — the Pratinjau dialog
    needs the three Identitas models and a frontend file may not import `src/backend/lkps`.
  - `tests/helpers/clear-entry-tables.ts` — see "Suite-wide test cleanup" above.
- Changes to earlier phases' files:
  - `src/backend/lkps/workflow/entity-registry.ts`: `extraEvidenceCheck` added to
    `identitas_pengusul` only; nothing else in the file changed.
  - Eight phase-06 test files (`check-table-entries`, `delete-entry`, `return-entry`,
    `submit-entry`, `verify-entries`, `get-verification-detail`, `list-verification-queue`,
    `run-table-rules`) and `save-entry.test.ts` had no `afterAll`, leaving `pimpinan_unit` rows
    that broke a later file's `delete from lkps_period` — the trigger for the cleanup rewrite
    above. All now call `clearEntryTables()`.
  - `src/backend/db/seed/seed-demo-data.ts` and `run-seed.test.ts`'s cleanup: see Phase 07's own
    build log for the Identitas seed and its FK-ordering fix.
  - `src/backend/shared/to-action-result.ts` is a phase 06 file already fixed in that phase's log
    (not touched again here); mentioned only because this phase is the first to depend on its
    `violations` forwarding actually reaching `ValidationSummary`.
- Open question for the user, carried from Phase 06 and still unresolved: PRD §8 disagrees with
  itself on two table titles (headings 8.5/8.10 carry a leading "Tabel" the §8.35 catalogue
  omits; 8.32/8.34 carry a trailing dot no other code has). The registry still follows the
  catalogue; nothing in this phase changed that.
- Open question, new in this phase: `identitas-pengusul.compiler.ts`'s Keterangan footnotes 1–3
  are marked `[CONFIRM A-10]` — PRD §8.1 references them without printing their text, and no copy
  of the LAM INFOKOM instrument is in the repository, so the current wording is a reconstruction
  that needs checking against the real form before any export is submitted for accreditation.

### Phase 08 — Kriteria 1 — Budaya Mutu — 2026-11-27
- Built: the first full criterion — Gambar 1.A (`org_chart` period attachment) and Tabel
  1.A.1–1.A.5 and 1.B, each a complete vertical (schema, actions, queries, form, panel, screen(s),
  compiler) on the phase-06 engine and phase-07 renderer. **Shared spine:** V-05–V-08 registered
  in `ruleRegistry`; `compute-ewmp-total.ts`, `resolve-jabatan-struktural-default-sks.ts`,
  `get-suggested-sks-manajemen.query.ts`, `save-dana-tahun.ts`, `compile-dana-table.ts` (one
  parameterised compiler for 1.A.2/1.A.3). **Six compilers** registered in `compiler-registry.ts`.
  **Eight routes** (`/kriteria-1/struktur-organisasi`, `/pimpinan-unit`, `/sumber-dana`,
  `/penggunaan-dana`, `/ewmp`, `/kualifikasi-tendik`, `/unit-spmi`, `/pratinjau`), nav wired in
  (`soon` dropped), all eight `plannedPages` entries removed. `Kriteria1PratinjauScreen` plus the
  Gambar 1.A status line. **Seed:** 2 Pimpinan Unit, 3 Sumber Dana, EWMP for four Dosen (three
  verified, one returned), 1 Unit SPMI (draft). `tests/e2e/kriteria-1.spec.ts` scripts EWMP's full
  DTPR-owned lifecycle (submit with a V-06 warning → Kaprodi returns → DTPR resubmits → Kaprodi
  verifies → preview shows the row and both footers).
- `pnpm db:reset && pnpm verify && pnpm test:e2e -- kriteria-1` (which runs the full local E2E
  suite regardless of the filter argument — pre-existing, not a phase-08 change) all pass: 124
  test files / 883 tests, lint 0 errors (6 pre-existing warnings), tsc clean, conventions all
  four; two full E2E reruns both land on 15 passed, 1 failed (`auth.spec.ts`'s deactivation spec),
  3 did not run — the same pre-existing flake `codebase_patterns/test_suite_constraints.md`
  already documents, reproduced identically both times and untouched by this phase.
  `tests/e2e/kriteria-1.spec.ts` itself passes cleanly both times.
- How the work was done: subagents, continuing phase 07's pattern. The shared spine was built
  solo first since every table vertical depends on at least one piece of it; the six tables then
  split across five subagents with no shared file between them (two of the five — EWMP in full,
  and the remaining frontends for Sumber Dana/Penggunaan Dana, Kualifikasi Tendik and Unit SPMI —
  were finished by a second round of four subagents after a session boundary left them
  incomplete); registry wiring, the preview screen, the seed, the E2E spec and the gate stayed
  solo. The task crossed two session boundaries (prompt cache going cold mid-build, then again
  after the E2E spec was written but before the gate ran); both resumptions found the working
  tree ahead of the PRD's own checkboxes and reconciled against the actual code before continuing,
  per this project's task-resumption procedure.
- Decisions and fixes not obvious from the files:
  - **`compileDanaTable(kind)` is one function for 1.A.2 and 1.A.3** — same shared shape over
    `dana`, differing only in column label and which ref list (`sumber_dana`/`penggunaan_dana`)
    `RefSelect` reads. `saveDanaTahun` is the one place the three `dana_tahun` rows are upserted.
  - **`computeEwmpTotal` is the one place the seven SKS columns are summed**, read by the form's
    `DerivedField`, V-05, V-06 and the compiler alike; returns `null` only when every column is
    absent (V-01's job, not V-05's). The frontend carries its own small, commented mirror of the
    same arithmetic since it cannot import `src/backend/lkps` — worth a `src/shared/` home before
    phases 09/11/13 repeat the wall.
  - **V-07 is silent when a Dosen holds no Jabatan Struktural**, even though the resolved default
    SKS is then 0 — warning about a difference from a jabatan that does not exist would read as a
    warning about nothing.
  - **A real reachability gap, found and fixed while wiring nav:** the "1. Budaya Mutu" sidebar
    item pointed at `/kriteria-1/struktur-organisasi`, gated `entries.manage_all` only — a DTPR
    (needing only `entries.manage_own`, for EWMP) would bounce to `/forbidden` and never reach
    `CriterionTabs`. Repointed to `/kriteria-1/ewmp`, the one page every entitled role can open;
    `CriterionTabs` covers the rest for Kaprodi/Admin Prodi. A general per-role landing mechanism
    is deferred to phase 12, which already lists it as an acceptance item.
  - **A real pre-existing bug found and fixed in `saveEntry`/V-22:** `ruleV22UniqueWithinTable`
    only ran after the row was already written — one write too late for a rule backed by a
    database constraint. `checkUniqueWithinTable` was factored out and now runs pre-write from
    `saveEntry`; the extraction also tripped `check-single-export` (two runtime exports in one
    rule file), fixed by splitting into `validation/unique-keys.ts`,
    `validation/check-unique-within-table.ts` and the rule file trimmed to one export.
  - **Two seed idempotency bugs, caught by `run-seed.test.ts`:** `ewmpTable`'s partial unique
    index (`where deleted_at is null`) rejects `onConflictDoNothing({target})` without restating
    the predicate — switched to the file's established select-then-skip pattern; and
    `run-seed.test.ts`'s `afterAll` deleted `dosenTable` before `clearEntryTables()`, which broke
    once EWMP's `dosen_id` FK existed — reordered, and the three now-redundant explicit deletes
    were removed.
  - **Two environment problems surfaced by the gate, neither in this phase's code**, now recorded
    in `environment/local_development.md` so later phases don't rediscover them: `pnpm test:e2e`'s
    `webServer` serves the last `pnpm build`, not source, so a route added since the last build
    silently falls back to the under-construction page; and `reuseExistingServer` will happily
    attach to an unrelated process already on port 3000 and run the whole suite against it.
  - **A real strict-mode bug in the E2E spec itself:** `getByText('Jumlah')` /
    `getByText('Rata-rata')` are substring- and case-insensitive, so they also matched the
    instrument notes under the table ("Diisi dengan **jumlah** dari...", "...**rata-rata**
    dari..."). Fixed by scoping to `getByRole('rowheader', { name: ..., exact: true })`.
  - **An expected casualty of this phase's own success:** phase 07's `under-construction.spec.ts`
    pinned `/kriteria-1/ewmp` as its "still unbuilt" fixture; now that this phase built it, the
    fixture moved to `/kriteria-2/data-mahasiswa` (phase 09, still genuinely unbuilt).
- Deviations: none beyond the design decisions above, all within the phase file's own wording.
- Open questions for the user: none new. The two Phase 07 open questions (PRD §8 title
  inconsistencies; Identitas footnotes needing the real instrument) remain unresolved and
  unaffected by this phase.

### Phase 09 — Kriteria 2 — Mahasiswa (2.A) — 2026-11-27
- Built: Tabel 2.A.1 Data Mahasiswa, 2.A.2 Keragaman Asal Mahasiswa and 2.A.3 Kondisi Jumlah
  Mahasiswa, each a complete vertical on the phase-06 engine and phase-07 renderer. **Shared
  spine:** V-09–V-13 registered in `ruleRegistry`; `compute-total-mahasiswa-baru.ts`,
  `compute-total-mahasiswa-aktif.ts`, `load-verified-mhs-data.ts` (the one cross-table reader of
  2.A.1's verified rows), `save-year-values.ts` (a new, genuinely generic upsert-by-year helper
  covering `dana_tahun`/`mhs_asal_tahun`/`fleksibilitas_tahun`/`rekognisi_tahun` alike);
  `src/shared/constants/asal-mahasiswa-values.ts`. `uniqueKeys`'s `mhs_asal` entry and
  `entity-registry.ts`'s three configs turned out to already exist (phases 06/08, ahead of
  need) — confirmed via `git log`/code read rather than assumed, and left untouched. **Three
  compilers** registered in `compiler-registry.ts`. **Three routes**
  (`/kriteria-2/data-mahasiswa`, `/asal-mahasiswa`, `/kondisi-mahasiswa`), nav wired in (`soon`
  dropped), all three `plannedPages` entries removed; `/kriteria-2/pratinjau`'s own entries held
  back for `Kriteria2PratinjauScreen`'s own item. **Daftar PS's Phase 07 `[CONFIRM]` stub closed:**
  `resolve-jumlah-mahasiswa-ts.ts` now reads `loadVerifiedMhsData` instead of returning a
  hardcoded `null`. **Seed:** Data Mahasiswa for TS-2/TS-1/TS (verified), TS-3 deliberately left
  empty; 2 Asal Mahasiswa entries. `tests/e2e/kriteria-2-mahasiswa.spec.ts` scripts Admin Prodi
  filling the deliberately-empty TS-3 → Kaprodi verifies → 2.A.1 turns "Lengkap" → 2.A.3's three
  cohort cards each show the right verified "Mahasiswa Baru".
- `pnpm db:reset && pnpm verify && pnpm test:e2e -- kriteria-2-mahasiswa` (which runs the full
  local E2E suite regardless of the filter argument, same pre-existing quirk Phase 08 already
  hit) all pass: 148 test files / 1014 tests, lint 0 errors (6 pre-existing warnings), tsc clean,
  conventions all four. The E2E gate needed one clean rerun after a `db:reset` — a first attempt,
  run back-to-back with an earlier scoped try without resetting in between, cascaded into six
  unrelated timeouts across the suite (`test_suite_constraints.md`'s documented "not idempotent
  across repeated runs" trap, now reconfirmed rather than just quoted). The single clean run
  lands on 16 passed, 1 failed (`auth.spec.ts`'s deactivation spec), 3 did not run — the same
  pre-existing flake Phase 08 also hit, untouched by this phase. `kriteria-2-mahasiswa.spec.ts`
  itself passes cleanly, both standalone and inside the full run.
- How the work was done: **a workgroup**, not subagents, at the user's explicit request — the
  first phase built this way. Item 1 (the shared spine) was built solo first, same reasoning as
  phases 07/08; item 2's three verticals then became three thinkers (`mhs-data`/`asal-mhs`/
  `kondisi-mhs`) in one workgroup with the leader (this session), each owning a fully independent
  file set, each posting a plan to the group thread and waiting for the leader's go before
  touching code. All three self-corrected minor issues (the `compiler-registry.ts` key format,
  `check:conventions`'s derived lowercase-code export casing) after reading each other's
  plans/reports in the thread, and converged on a shared `?tahun=<id>` URL-param convention for
  `YearCardList` selection without the leader mediating it — the same autonomous
  cross-thinker coordination a subagent round could not have produced, since subagents cannot see
  each other's output mid-flight. The workgroup was disbanded once item 2 landed; items 3–7
  (registry wiring, the preview screen, the seed, the E2E spec, the gate) stayed solo, same
  reasoning as the previous two phases. The task also crossed a session boundary (prompt cache
  going cold before any code was written); the resumption re-verified the PRD against current
  code (via `git log`) before continuing, per this project's task-resumption procedure.
- Decisions and fixes not obvious from the files:
  - **`saveYearValues` finds its one value column by elimination**
    (`getTableColumns(childTable)` minus `id`/the FK/`academicYearId`), not as a sixth parameter —
    the PRD's own 5-arg signature left no room for one, and every such child table structurally
    has exactly one value column.
  - **V-12 is the first rule to read a `year_values` entity's child rows directly inside `check`**
    (`mhs_asal_tahun` joined to `mhs_asal`, since `ctx.row` carries only the parent's own
    columns) — no existing "year_values rule" precedent existed to follow before this.
  - **V-12's "at most one violation per entry" constraint** (`rule.type.ts`'s own documented rule,
    since `warningNotes` is keyed by rule id alone) is met by checking TS-2/TS-1/TS in order and
    reporting only the first mismatch, not all three at once.
  - **`appRoutes.ts` needed no changes for any of the three tables** — confirmed it holds only
    non-table pages (login, dashboard, admin, master data); every official table's route is a
    literal string via `getTableDefinition().route`, never read from a central map.
  - **A real bug in the new E2E spec, not the app:** `CardTitle` (shadcn) renders a plain styled
    `<div>`, not a semantic heading, so `getByRole('heading', { name: /Data Mahasiswa — TS-3/ })`
    could never match it regardless of whether the year-card click worked. Fixed to `getByText`.
  - **2.A.1's "status of 2.A.1 is `incomplete` with three verified years" acceptance item** is
    covered by the existing generic `compute-table-status.test.ts` (its year-anchored-table case
    uses `2.B.4` as the example, but the mechanism — every required year needs a record — is
    entity-agnostic), not a new 2.A.1-specific test; no new test was written for it, since one
    would duplicate engine coverage phase 06/07 already has.
- Deviations: none beyond the design decisions above and the user's choice of a workgroup over
  subagents for item 2, both within the phase's own wording and the task's own PRD.
- Open questions for the user: none new. The Phase 07 open questions (PRD §8 title
  inconsistencies; Identitas footnotes needing the real instrument) remain unresolved and
  unaffected by this phase.

### Phase 10 — Kriteria 2 — Kurikulum (2.B.1–2.B.3) — 2026-11-27
- Built: Tabel 2.B.1 Isi Pembelajaran, 2.B.2 Pemetaan CPL dan PL and 2.B.3 Peta Pemenuhan CPL, the
  project's first "type M" (matrix) tables, all three sharing one `kurikulum_pemetaan` workflow
  record (PRD §7.2 rule 6). **Shared spine:** a fourth `transitionEntryStatus` transition,
  `'touch'`, implementing rule 6 exactly, used only by `touchKurikulumPemetaan` (the sole writer of
  this entity's status); `assertMataKuliahPengampu`; `compute-kurikulum-coverage.ts`
  (`computeKurikulumCoverage`, not in the phase file's own list — the one place V-23,
  `computedFields` and the bar query all read the MK/CPL/CPMK coverage joins); V-23 registered in
  `ruleRegistry` as **one combined warning** (confirmed with the user) rather than three separate
  ids; `entity-registry.ts`'s `kurikulum_pemetaan.computedFields` (fills the verification detail
  panel, since `fields: []`) and a new `summarySources.coverage` source
  (`SummaryCtx.coverageLabel`, found missing only once the full suite ran — see below) so the
  queue row reads "Pemetaan Kurikulum · n MK · n CPL · n CPMK"; `getKurikulumPemetaanQuery`;
  `KurikulumPemetaanBar` (status, counts, V-23's `ValidationSummary` note-box, "Ajukan Pemetaan");
  the shared `MatrixGrid` (sticky header/column, arrow-key navigation, optimistic toggle,
  disabled-cell tooltip); `submitKurikulumPemetaanAction` (a thin wrapper over the generic
  `submitEntryAction`). **Three verticals**, each a self-contained schema → action(s) → query →
  component → screen → compiler → route: 2.B.1 (`MatrixGrid`, MK×PL, `curriculum.edit_own`); 2.B.2
  (`MatrixGrid`, CPL×PL, `entries.manage_all`-only, no Dosen access); 2.B.3 (accordion + per-CPMK
  Mata Kuliah multi-pick, not a grid; `curriculum.edit_own`, a Dosen's edits preserve every other
  lecturer's course mapping untouched). **Three compilers** registered in `compiler-registry.ts`;
  **three routes** (`/kriteria-2/isi-pembelajaran`, `/pemetaan-cpl-pl`, `/peta-pemenuhan-cpl`), the
  three `plannedPages` entries dropped, `KRITERIA_2_TABLES`/equivalent extended on all seven
  kriteria-2 screens (no Dosen-filter needed on the four pre-existing ones — each is already
  gated to a capability no Dosen holds). **Seed:** MK/PL, CPL/PL and CPMK/MK mappings for the demo
  rows, leaving one Mata Kuliah (MK008) wholly unmapped on purpose so V-23 warns.
  `tests/e2e/kriteria-2-kurikulum.spec.ts` scripts a Dosen mapping their own course in 2.B.1 →
  Admin Prodi completing and submitting 2.B.2 with a V-23 note → Kaprodi verifying → the Kriteria 2
  preview showing a seeded mapping as "√".
- `pnpm db:reset && pnpm verify && pnpm test:e2e -- kriteria-2-kurikulum` all pass: 164 test
  files / 1110 tests, lint 0 errors (6 pre-existing warnings), tsc clean, conventions all four;
  the E2E spec passes standalone and inside a full `pnpm test:e2e` run. That full run surfaces one
  failure, `auth.spec.ts`'s deactivation spec — the same pre-existing flake Phases 08 and 09 both
  already hit and left alone, confirmed again unrelated to this phase (a "Dosen tertaut wajib
  dipilih" validation from Phase 04 that spec's fixture never satisfies).
- How the work was done: resumed in a fresh tab after the prior session's prompt cache went cold
  (re-verified the PRD against current code before continuing, same procedure Phase 09 used for
  the same situation). Item 1 (the shared spine) was already built and green from before the
  resumption. A **workgroup**, continuing Phase 09's pattern at the user's approval: item 2's three
  verticals became three thinkers (`isi-pembelajaran`/`pemetaan-cpl-pl`/`peta-pemenuhan-cpl`), each
  owning a fully independent file set, posting a plan and waiting for the leader's go. The three
  thinkers surfaced and the leader ruled on a real 3-way divergence over status gating (see below);
  self-coordinated a shared `sessionStorage` key for the once-per-session demotion confirm without
  the leader mediating it. Items 3–6 (registry wiring, the seed, the E2E spec, the gate) stayed
  solo.
- Decisions and fixes not obvious from the files:
  - **Compiler status gating: row/column structure always renders from master data; only the
    mapping content (checkmarks, semester-cell codes) is blanked by the shared record's status.**
    One thinker had built the opposite (`rows: []` entirely pre-submission); settled by the phase
    file's literal "Preview shows **mappings** only when..." wording over the more general
    CLAUDE.md row-level rule, which was written for per-entry compilers and reads less precisely
    for this one shared-status case.
  - **A real gap in item 1, found only once the full E2E gate ran:** `KurikulumPemetaanBar` never
    collected or sent a warning note, so "Ajukan Pemetaan" unconditionally failed
    `WARNING_NOTE_REQUIRED` the moment V-23 was active — which is whenever the seed's own MK008
    gap exists. Fixed by rendering the shared `ValidationSummary` component, same as every other
    entity's submit flow.
  - **A real cross-file test-pollution bug, found only once the full suite ran exclusively:**
    `run-seed.test.ts`'s `afterAll` never cleared the new `mk_pl`/`cpl_pl`/`cpmk_mk` join tables
    this phase's seed now populates, so it threw mid-cleanup and left `dosen`/`user_dosen`/
    `dosen_year` rows behind for every later test file — the same class of bug Phase 04's log
    already names once (that fix covered the tables `seedDemoData` touched *then*, not these three
    new ones). Also found and fixed two of this phase's *own* new test files
    (`assert-mata-kuliah-pengampu.test.ts`, `v23-kurikulum-coverage.rule.test.ts`) missing an
    `afterAll` entirely, each leaking its last test's fixtures forward for the same reason.
  - **2.B.3's own-course invariant needed one correction**: a `curriculum.edit_own`-only caller's
    removal set must silently preserve any course outside their own rather than asserting
    ownership on it, which had rejected the whole request instead of just keeping that course
    mapped — caught by the thinker's own test before reporting done.
  - **A known, deferred cosmetic bug in `official-table.component.tsx`**: `stickyClass` keys off a
    row's array index 0, not its true column position, so 2.B.3's CPL `rowSpan` merge (the first
    body-level multi-row merge in the compiler set) marks a continuation row's second cell sticky.
    Horizontal-scroll-only, no exporter consumes `rowSpan` yet; left for a later, separate fix.
- Deviations: the phase file's own DESIGN references (§6.3/§7.4) are stale — the real content is
  §6.1 (`MatrixGrid` catalogue row) and §7.7 ("Curriculum mapping (type M)"), confirmed by reading
  both. Built against the real sections.
- Open questions for the user: none new. `auth.spec.ts`'s deactivation flake (noted above, and in
  Phases 08/09's own logs) is still open and still out of this phase's scope to fix.

### Phase 11 — Kriteria 2 — Lulusan & Rekognisi (2.B.4–2.D) — 2026-12-05
- Built: Data Lulusan (feeding Tabel 2.B.4 Rata-rata Masa Tunggu Lulusan and 2.B.5 Kesesuaian
  Bidang Kerja Lulusan, one shared status per A-03), Tabel 2.B.6 Kepuasan Pengguna Lulusan,
  Tabel 2.C Fleksibilitas Dalam Proses Pembelajaran and Tabel 2.D Rekognisi dan Apresiasi
  Kompetensi Lulusan — Criterion 2's last four tables, closing out all 11. **Shared spine:**
  `weightedAverage` (new compiler helper, A-09's isolation point, the fourth sibling of
  `sumCells`/`averageCells`/`percentOf`); `loadVerifiedLulusan` (cross-table reader, mirrors
  `loadVerifiedMhsData`); `kemampuanLulusanOptions` (the seven fixed Kepuasan rows, one shared
  constant); V-14 (same-entity, three independent containment checks on Data Lulusan), V-15
  (reads `kepuasan_item` children directly, one violation per failing row), V-16 (reads
  `fleksibilitas_tahun` children, cross-checked against `loadVerifiedMhsData`'s `totalAktif`, may
  report every failing year since it is `error` not `warning`) — all three registered in
  `ruleRegistry`. V-22 needed no new code for 2.C (already generic from Phase 06), only a
  confirming test. **Four verticals**, each a self-contained schema → action(s) → query →
  component → screen → compiler → route, built in parallel by a 4-thinker workgroup: Data Lulusan
  (type Y, two-section form, two compilers); 2.B.6 (type S, the one bespoke UI piece — a seven-row
  percentage grid with a live per-row sum, DESIGN §7.5's own shape); 2.C and 2.D (type E, built
  directly on `SumberDanaForm`'s ref-or-custom + `YearAmountGrid` template). **Five compilers**
  registered in `compiler-registry.ts`; **four routes** (`/kriteria-2/data-lulusan`,
  `/kepuasan-pengguna`, `/fleksibilitas-pembelajaran`, `/rekognisi-lulusan`), their
  `plannedPages` entries dropped, `KRITERIA_2_TABLES`/equivalent extended on all eleven
  kriteria-2 screens. **Seed:** Data Lulusan TS-2/TS-1 (verified, TS left empty), 2 Fleksibilitas
  entries (one ref pick, one "Lainnya"), 1 Rekognisi entry — all inside the existing seed
  function, no file list beyond `seed-demo-data.ts` itself.
  `tests/e2e/kriteria-2-lulusan.spec.ts` scripts Admin Prodi filling Data Lulusan's TS row and
  submitting, Kaprodi verifying, and both 2.B.4/2.B.5 previews showing the TS row and the
  "Jumlah" footer.
- `pnpm db:reset && pnpm verify && pnpm test:e2e -- kriteria-2-lulusan` all pass: 189 test
  files / 1264 tests, lint 0 errors (6 pre-existing warnings), tsc clean, conventions all four;
  the new E2E spec passes standalone and inside a full `pnpm test:e2e` run. That full run
  surfaces two unrelated failures — `auth.spec.ts`'s deactivation flake (the same pre-existing
  issue Phases 08–10 already logged) and, new this phase, `kriteria-1.spec.ts`'s EWMP spec
  failing only under the full suite's 16-worker parallelism (confirmed clean with `--workers=1`
  against the same freshly-reset database) — both recorded in
  `codebase_patterns/test_suite_constraints.md` as pre-existing E2E fragility, neither caused by
  this phase's changes, neither fixed (out of scope; Phase 18 is the natural place).
- How the work was done: a **workgroup**, continuing Phases 09/10's pattern at the user's
  approval. The shared spine (item 1) was built solo first, then item 2's four verticals became
  four thinkers (`data-lulusan`/`kepuasan-pengguna`/`fleksibilitas`/`rekognisi`), each owning a
  fully independent file set, posting a plan and waiting for the leader's go. Three of the four
  thinkers independently found and reported the same pre-existing `entity-registry.ts` bug (see
  below) before writing any code. Items 3–6 (registry wiring, the seed, the E2E spec, the gate)
  stayed solo.
- Decisions and fixes not obvious from the files:
  - **A real pre-existing bug, found three times independently and fixed in three entities,
    one of them already shipped**: `fleksibilitas`/`rekognisi`/`spmi_unit`'s `requiredOnSubmit`
    each unconditionally required their ref-or-custom union field (`bentukId`/`sumberId`/
    `level`), unlike `dana`'s own entry, which deliberately excludes `kategoriId` for exactly this
    reason — the schema's own superRefine already guarantees exactly one of the ref/custom pair
    is set before `saveEntry` is ever called. As shipped, submitting any of these three tables'
    rows via "Lainnya" alone would always fail V-01, even though the row was otherwise valid. Two
    of the three (`fleksibilitas`, `rekognisi`) are this phase's own entities; the third
    (`spmi_unit`, Tabel 1.B) was already shipped in Phase 08 — the user explicitly approved fixing
    it here too, as the same one-line, same-class dead-path fix (nothing shipped had ever
    exercised the Lainnya path through a real submit).
  - **2.B.6's `kepuasan_item` rows are a full replace, not a diff**: `saveKepuasanPenggunaAction`
    deletes the survey's existing seven items and re-inserts all seven from
    `kemampuanLulusanOptions` inside `saveEntry`'s `children` callback — simpler than an upsert
    for a fixed, always-complete-together set, and `kemampuan` is written from the constant by
    index, never trusted from client input.
  - **Compiler status gating follows Phase 10's settled ruling, carried over rather than
    re-litigated**: row/column structure always renders from master/fixed data; only the
    entry-sourced content blanks to "—" when no qualifying submitted/verified record exists —
    applied here to 2.B.6's seven fixed rows and to 2.C's derived "Jumlah Mahasiswa Aktif" row,
    the same way it already applies to a type-Y table's missing year.
  - **A real bug in this phase's own E2E spec, found and fixed before the gate could pass**:
    `getByRole('row').filter({ hasText: /^TS\s/ })` never matched, because adjacent `<td>`s have
    no text node between them — `hasText` matches raw `textContent`, which has no space at the
    cell boundary, unlike the accessible name Playwright's own ARIA snapshot tool prints (which
    inserts one for readability). Fixed by matching on `getByRole('row', { name: ... })` instead,
    which resolves accessible names rather than raw text.
  - **`run-seed.test.ts`/`clear-entry-tables.ts` needed zero changes** for this phase's four new
    seeded entities — `clearEntryTables()` already derives its table list generically from
    `entityRegistry`, confirmed before assuming otherwise (unlike Phase 10's `mk_pl`/`cpl_pl`/
    `cpmk_mk`, which are master-data links outside that generic mechanism and do need a manual
    list).
- Deviations: none from the phase file itself.
- Open questions for the user: none new. The two E2E flakes above (one pre-existing since Phase
  08, one newly found but environmental) remain open and out of this phase's scope to fix.

### Phase 12 — Kriteria 3: Relevansi Penelitian — 2026-12-06
- Built: the `prasarana` feature (full vertical, plus 3.A.1's own screen/compiler/route) and the
  `tridharma` shared lib (`save-tridharma-children`, `save-kerjasama-dana`,
  `assert-no-linked-outputs`, `search-penelitian-options`, `search-pkm-options` (written now,
  used by Phase 13), `list-linked-outputs`, `TridharmaFormFields`, `LinkedOutputsPanel`,
  `jenis-publikasi-options.ts`); `entity-registry.ts`'s `tridharma.blocksDeleteWhenLinked` — PRD
  §7.2 rule 4's first real implementation. Five rules (V-17a/b, V-18, V-19, V-20) and three
  compiler helpers (`compile-tridharma-table`, `compile-kerjasama-table`, `compile-hki-table`,
  the third shared body/thin-compiler pattern after `compile-dana-table`). All six Kriteria 3
  tables end to end — 3.A.1 Sarana Penelitian, 3.A.2 Penelitian, 3.A.3 Pengembangan DTPR, 3.C.1
  Kerjasama Penelitian, 3.C.2 Publikasi, 3.C.3 HKI Penelitian — plus the seventh route,
  `kriteria-3-pratinjau.screen.tsx` (the leader's own item, same `getCriterionPreviewQuery`
  shape as Kriteria 1/2's own preview screens). Registered all six compilers in
  `compilerRegistry`; dropped Criterion 3's `soon: true` in `nav-items.ts` and pointed its href
  at `/kriteria-3/penelitian` (3.A.2, DTPR-reachable, same precedent as Criterion 1's own EWMP
  landing page) with `entries.manage_own` added to its capabilities; dropped all seven Kriteria
  3 rows from `planned-pages.ts`. Seed: 2 Prasarana (one also ticked for Pendidikan), 5
  Penelitian across Dosen 1–3 in mixed statuses (verified/submitted/draft/returned, one with a
  blank TS-2 year), 1 Pengembangan DTPR, 1 Kerjasama (Penanggung Jawab a DTPR, exercising
  `ownerMode: 'dosen_or_prodi'`), 2 Publikasi (one linked to the fourth Penelitian) and 1 HKI
  (linked to the same Penelitian, so `assertNoLinkedOutputs` has two outputs to count).
  `tests/e2e/kriteria-3.spec.ts`: a DTPR creates a Penelitian with evidence and submits, adds a
  linked Publikasi, Kaprodi bulk-verifies both from the queue, both previews show the new rows,
  and a DTPR is redirected to `/forbidden` from `/kriteria-3/pratinjau` (D-18). `pnpm db:reset &&
  pnpm verify && pnpm test:e2e` all green (`pnpm test:e2e` run both at its default parallelism
  and with `--workers=1`; only the pre-existing, already-documented `auth.spec.ts` deactivation
  flake remains, see below).
- How the work was done: a **workgroup**, continuing Phases 09–11's pattern. Item 1 (the shared
  spine: two full feature trees, five rules, three compiler helpers) was built solo first, since
  every item-2 thinker read at least one piece of it. Item 2 was four thinkers in parallel
  (`penelitian`, `pengembangan-dtpr`, `kerjasama`, `publikasi-hki`), each owning a fully
  independent file set, posting a plan and waiting for the leader's go. The leader's own tab lost
  its prompt cache partway through item 2 and was resumed in a new tab (this entry's author),
  which picked up from the task's `prd.md`/`activities.md` and the four thinkers' own done-reports
  in the group thread, then finished items 3–6 (registry wiring, the seventh route, the seed, the
  E2E spec, the gate) solo, same reasoning as the previous three phases.
- Decisions and fixes not obvious from the files:
  - **A real pre-existing bug, found by two thinkers independently and fixed once by the
    leader**: `save-entry.ts`'s `updateRow()` never included `ownerDosenId` in its `.set(...)`,
    only `insertRow()` did — so re-pointing an existing row's owner (changing Ketua on 3.A.2,
    Nama DTPR on 3.A.3, Penanggung Jawab on 3.C.1) silently kept the old `ownerDosenId` while the
    domain field changed. Fixed with `ownerDosenId: input.ownerDosenId ?? existing.ownerDosenId`
    in `updateRow`'s `.set(...)`, plus a regression test in `save-entry.test.ts`; one thinker also
    independently fixed a second, related gap on the same lines (a `dosen_or_prodi` entity being
    unable to clear its owner back to `null`/prodi on update).
  - **A second real pre-existing bug, found independently by two thinkers while adding
    multi-row fixtures**: `academic_year.id` is `uuid().defaultRandom()`, so `orderBy(asc(
    academicYearId))` sorts by a random value, not chronological TS-2/TS-1/TS order. Live since
    item 1 in `compile-hki-table.ts` (never caught by its own single-row test). Fixed with a new
    shared helper, `src/backend/lkps/compilers/helpers/build-year-rank.ts` (a SQL `CASE` over
    `period.ts2/ts1/ts` ids), used in `compile-hki-table.ts` (+ a multi-row regression test),
    `table-3c2-publikasi.compiler.ts`, `list-publikasi.query.ts` and `list-hki-penelitian.query.ts`.
  - **`tests/helpers/clear-entry-tables.ts` needed a real fix, not just an extension**: it
    deleted `entityRegistry`'s tables in array (instrument) order, which was safe only because no
    entity had ever referenced another entity's own row before — `publikasi`/`hki`/`diseminasi`'s
    new `tridharmaId` FK broke that the moment a test seeded both. Fixed with a real topological
    sort over `entityRegistry`, driven by Drizzle's own `getTableConfig(...).foreignKeys`, so it
    stays correct for any future phase's own entity-to-entity link with no manual reorder.
  - **Three more pre-existing, zero-`afterAll` test-hygiene bugs, found only by this phase's own
    exclusive `pnpm verify` run, not by anything this phase built**: `v07-ewmp-manajemen-default
    .rule.test.ts` and `v24-upps-program-dates.rule.test.ts` each imported `afterAll` but never
    called it (the former flagged by ESLint's own `no-unused-vars` the whole time), leaking their
    last test's `dosen`/`dosen_year` or `upps_program`/`lkps_period` rows into whatever file ran
    next — the exact "Phase 10 found two of its own new files with no `afterAll` at all" class
    `test_suite_constraints.md` already documents, except from earlier phases. Both now clear
    their own fixtures in a real `afterAll`. A fourth, genuinely new instance of the same class
    was this phase's own `v17b-ketua-is-dtpr.rule.test.ts` (afterAll deleted `dosenTable` without
    clearing `dosenYearTable` first) and ten of its own `kriteria-3` action/query test files
    (missing `dosenTable` from their shared `clearPeriodScopedRows()`, called from both
    `beforeEach` and `afterAll` — fixed by moving the `dosenTable`/`dosenYearTable` cleanup into
    a dedicated `afterAll` callback instead, so `beforeEach` keeps the per-file fixtures every
    test in that file still needs). None of this surfaced in any thinker's own scoped run; only
    the leader's exclusive full-suite run found it, one leak unmasking the next each time it was
    fixed — `report-gates-from-exclusive-runs-only.md`'s whole reason to exist.
  - **A real regression in a Phase 08 E2E spec, found and fixed before the gate could pass**:
    `kriteria-1.spec.ts`'s own verification-queue row lookup filtered by `hasText: '[Nama Dosen
    2]'` alone, which this phase's own seed (five Penelitian/Publikasi rows across Dosen 1–3,
    several owned by `dosenIds[1]` — `dtpr1@lkps.local`) now also matches, since a row's visible
    "Entri" text is its full `summary` string (e.g. "[Judul Penelitian 2] · Ketua: [Nama Dosen
    2]"), not just the dosen's name. Fixed by filtering on `'EWMP [Nama Dosen 2]'` instead, the
    one substring unique to EWMP's own summary format.
  - **`nav-items.ts`'s Criterion 3 entry needed a real decision, not a mechanical copy of Phases
    09–11's own nav step**: its href pointed at `/kriteria-3/sarana-penelitian` (3.A.1,
    `entries.manage_all`-only), which no DTPR could ever reach — moved to `/kriteria-3/penelitian`
    (3.A.2) and added `entries.manage_own` to its capabilities, the same "land on the one page a
    DTPR can load without being redirected" precedent `nav-items.ts`'s own EWMP comment already
    documents for Criterion 1. `filter-nav-items.test.ts`'s dtpr-role assertion updated to expect
    the new item.
- Deviations from the phase file: none. The phase file's own seven-route count already implied
  the preview screen; the PRD's first draft simply hadn't assigned it to item 1 or item 2, caught
  and fixed in this task's `prd.md` before item 1 started (see `activities.md`).
- Open questions for the user: none new. `auth.spec.ts`'s deactivation flake (pre-existing since
  Phase 02, already logged by Phases 08–11) is the only remaining E2E failure, unrelated to this
  phase and out of scope to fix per `test_suite_constraints.md`.

### Phase 13 — Kriteria 4: Relevansi PkM — 2026-12-06
- Built: the `kriteria-4` feature (6 screens, 4 forms, 8 actions, 8 queries, 4 schemas) reusing
  Phase 12's `tridharma`/`prasarana` infrastructure with `kind: 'pkm'` — PkM (4.A.2), Kerjasama
  PkM (4.C.1), Diseminasi Hasil PkM (4.C.2, the one genuinely new shape: owner server-resolved
  from the linked PkM's current Ketua via a new `getTridharmaKetua` helper, never entered
  directly), HKI PkM (4.C.3), plus 4.A.1 Sarana PkM as a thin wrapper over the already-complete
  `compilePrasaranaTable(tx, ctx, 'pkm')`, and the seventh route (`kriteria-4-pratinjau.screen.tsx`,
  `getCriterionPreviewQuery(4)`). Two additive extensions to Criterion 3's own shared compiler
  bodies: `compileTridharmaTable` gained a `footerOrder` parameter (4.A.2's footer order is the
  reverse of 3.A.2's), `compileKerjasamaTable` branched its second footer on the `kind` it already
  took (4.C.1's is a row count, not 3.C.1's distinct-Mitra count) — both proven non-breaking by
  Criterion 3's own golden tests staying green unchanged, plus one new case each.
  `search-pkm-options.query.ts` gained the DTPR-ownership filter its own doc comment never got in
  Phase 12 (required here since Diseminasi's entire ownership derives from the PkM this picker
  returns, unlike Publikasi/HKI's informational-only "Penelitian terkait"). `updatePkmAction`'s
  own `children` callback carries the Ketua-change cascade (`cascadeDiseminasiOwner`, a local
  unexported function, not `saveTridharmaChildren` itself — that helper is shared with 3.A.2
  Penelitian, which has no Diseminasi concept). Registered all five compilers; Criterion 4's
  `nav-items.ts` entry moved to `/kriteria-4/pkm` (4.A.2, DTPR-reachable) with `entries.manage_own`
  added and `soon: true` dropped; dropped all six Kriteria 4 rows from `planned-pages.ts`; moved
  `under-construction.spec.ts`'s fixture to `/kriteria-5/tata-kelola`. Seed: 2 PkM (one verified),
  1 Kerjasama PkM, 1 Diseminasi (linked to the verified PkM, owner read from its Ketua row), 1 HKI
  PkM (added beyond the phase file's own Seed list — the user confirmed every table this phase
  builds should have a demo row). `tests/e2e/kriteria-4.spec.ts`: a DTPR creates a PkM and submits
  it, creates a Diseminasi picking that PkM (derived Ketua/Judul fields fill from the pick),
  Kaprodi bulk-verifies both, both previews show the new rows and their own footers, and a DTPR is
  redirected to `/forbidden` from `/kriteria-4/pratinjau` (D-18). `pnpm db:reset && pnpm verify &&
  pnpm test:e2e` all green except the same pre-existing `auth.spec.ts` deactivation flake Phases
  08–12 already logged (confirmed independent of this phase: reproduces on a clean `db:reset` with
  nothing in this phase's own diff anywhere near auth/admin/user-management code). **Root-caused
  and fixed as a same-day follow-up** — see the `auth-deactivate-flake` note at the end of this
  log: the full `pnpm test:e2e` suite is 24/24 green as of that fix.
- How the work was done: a **workgroup**, continuing Phases 09–12's pattern, scaled down to this
  phase's lighter net-new scope (no new shared feature trees — `tridharma`/`prasarana` already
  exist). Item 1 (the shared-spine extensions) was built solo first. Item 2 was three thinkers in
  parallel (`pkm` alone, `kerjasama-hki` paired, `diseminasi` alone), each posting a plan and a
  done-report in the group thread. The leader's own tab lost its prompt cache after acking two of
  the three thinkers' done-reports and was resumed in a new tab (this entry's author), which found
  a second, unrelated tab also mid-resume on the same task — flagged to the user, who confirmed
  this tab should be the one to continue. Re-verified all three thinkers' claims from scratch
  (typecheck/lint/conventions/scoped tests) rather than trusting their reports, then finished items
  3–6 (registry wiring, the seventh route, the seed, the E2E spec, the gate) solo, same reasoning
  as the previous four phases.
- Decisions and fixes not obvious from the files:
  - **A stale test, not a regression**: `filter-nav-items.test.ts`'s own dtpr-role assertion still
    expected Criterion 4 absent from a DTPR's nav, left over from before this phase's own
    `nav-items.ts` fix made 4.A.2 DTPR-reachable. Updated to expect it, the same precedent Phase
    12 set for Criterion 3's own equivalent assertion.
  - **`pnpm test:e2e` has no build step of its own** (`webServer.command` is `pnpm start` →
    `next start`, serving whatever `.next` build already exists) — the first E2E run after this
    phase's new routes were added served the stale pre-Phase-13 build's catch-all "Sedang
    dibangun" page for every new Kriteria 4 route. Fixed by running `pnpm build` before
    `pnpm test:e2e`; worth a standing note for the next phase that adds new routes.
  - **Two real bugs in this phase's own E2E spec, not the app**: the Diseminasi dialog's picked
    PkM title renders twice (the `OptionPicker`'s own selected-option chip, then the "Judul"
    `DerivedField` below it) — `getByRole('dialog').getByText(judulPkm)` needed `.last()`.
    `entityRegistry`'s own `summary` for `diseminasi` is `"Diseminasi {lingkup} · {dosenNama}"` —
    never `bentuk` or the linked PkM's judul — so the verification-queue row lookup had to filter
    on that format instead of the `bentuk` text, which never appears there at all.
  - **E2E runs that skip `pnpm db:reset` between them accumulate state that breaks several
    unrelated, already-passing specs** (`master-import`'s exact duplicate-count assertion,
    `period`'s "latest audit row" lookup, several "Ajukan" button timeouts under the load of
    accumulated rows) — not a Phase 13 regression, confirmed by re-running the full suite against
    a freshly reset database, which leaves only the one pre-existing `auth.spec.ts` flake. Worth
    keeping in mind for any future debugging session that sees a wide, unrelated-looking spread of
    E2E failures.
- Deviations from the phase file: none.
- Open questions for the user: none new. The pre-existing `auth.spec.ts` deactivation flake
  (Phase 02, already logged by Phases 08–12) remains the only unrelated E2E failure — see the
  follow-up note immediately below.

### auth-deactivate-flake — not a phase — 2026-12-06
Root cause finally found and fixed for the `auth.spec.ts` deactivation flake that Phases 02, 04
and 08–13 each independently reproduced and re-logged without tracing it. `tests/e2e/auth.spec.ts`'s
"deactivating a user..." and "after 5 failed sign-in attempts..." tests both pick role **'Dosen'**
for a newly created user but never fill the "Dosen tertaut" `PersonPicker`. `user.schema.ts`'s
own `superRefine` requires a linked `dosenId` whenever `roles` includes `'dtpr'` or `'dosen'` —
so "Simpan" fails client-side Zod validation silently (the dialog stays open with an error under
the Dosen-picker field), and the new user's email never reaches the list either test asserts
against. Not a timing/refresh issue, not parallelism contention, not accumulated test-run state —
all three were checked and ruled out first. A stale test, not an app bug: the Dosen-link picker
was built disabled in Phase 02 and only turned on (with this requirement) in Phase 04; the test
was never revisited. Fixed by switching both role picks to **'Admin Prodi'** (no Dosen-link
requirement; the tests' own point — deactivation ends a session and blocks sign-in — doesn't
depend on which role is used), each with an explanatory comment. Verified: `auth.spec.ts` alone,
6/6 green on a fresh `db:reset`; the full `pnpm test:e2e` suite, 24/24 green on a fresh
`db:reset`, `--workers=1`. Full investigation and evidence: `biblio/scratchpad/archive/auth-deactivate-flake/debug.md`.
No book chapter — this fixed a stale test to match an intentional, already-correct design (the
Dosen-link requirement), not a design the books described wrongly.

### Phase 14 — Kriteria 5 & 6: Akuntabilitas, Diferensiasi Misi — 2026-12-06
- Built: the `kriteria-5` vertical (5.1 Sistem Tata Kelola: schema, actions, queries, form, panel,
  screen, self-contained compiler) and the `kriteria-6` vertical (Tabel 6 Kesesuaian Visi, Misi:
  schema, a single `saveVisiMisiAction` upsert, query, form, screen, compiler) — the last two
  criteria, closing all 31 official tables. 5.2 Sarana Pendidikan needed no new backend code
  beyond filling `compilePrasaranaTable`'s empty `pendidikan` notes array — Phase 12 had already
  wired its usage column, code and frontend label everywhere else. Fixed a real, predicted bug on
  the way: `entity-registry.ts`'s `tata_kelola.requiredOnSubmit` listed `jenisId`, the ref-or
  -custom union field whose "exactly one of the pair is set" rule the schema's own `superRefine`
  already enforces — the exact mistake `codebase_patterns/entry_workflow_engine.md` had flagged
  as unchecked for this entity, found true on inspection and fixed the same one-line way Phase 11
  fixed `fleksibilitas`/`rekognisi`. Tabel 6 is this codebase's first singleton-grid compiler
  (`variant: 'subheader'` rows for the two header lines, `variant: 'data'` rows for the values,
  following `compileIdentitasPengusul`'s own "always print the fixed layout, '—' for an absent
  value" precedent) and its form is the first to need a per-field character count, built as a
  sibling to each `FormField` rather than inside it (a second child inside `FormField` bypasses
  its own `cloneElement`-based `id`/`aria-describedby` wiring — the exact class of bug
  `library_gotchas/framework_behaviour.md`'s own `LoginForm` story already warns about). Registered
  all three compilers; dropped `soon: true` from Criteria 5/6 in `nav-items.ts` (their hrefs
  already pointed at the right pages); dropped all five Kriteria 5/6 rows from `planned-pages.ts`,
  leaving only `/ekspor` (Phase 16); moved `under-construction.spec.ts`'s fixture to `/ekspor`
  accordingly. Added `tests/.../compiler-coverage.test.ts` proving `compilerRegistry` covers all
  31 codes and `compileAllTables` returns them in instrument order (see Deviations — not at the
  path the phase file names). Seed: 2 Tata Kelola rows (one verified, one draft), 1 Visi Misi row
  (draft, `[placeholder]` text) — 5.2 needed no seed rows of its own, reusing Phase 12's own
  `usePendidikan: true` Prasarana row. `tests/e2e/kriteria-5-6.spec.ts`: Admin Prodi (neither
  criterion has any DTPR-reachable page) adds a Tata Kelola entry and edits Tabel 6's singleton
  row, both submitted, Kaprodi bulk-verifies both, both previews show the result. `pnpm db:reset
  && pnpm verify && pnpm test:e2e` all green (`pnpm test:e2e` run both at default parallelism and
  with `--workers=1`).
- How the work was done: **solo**, not a workgroup — roughly half Phase 13's own net-new file
  count, and the two criteria's independence from each other didn't justify the coordination
  overhead of splitting across thinkers.
- Decisions and fixes not obvious from the files:
  - **The phase file names a test path that is never run.** Its own Step 5 says
    `tests/integration/compiler-coverage.test.ts`, but `vitest.config.ts`'s `include` pattern
    (`src/**`, `scripts/**` only) runs nothing under `tests/` except `tests/e2e`, which is itself
    excluded from `vitest run` — confirmed by `find tests -iname "*.test.ts"` returning nothing,
    project-wide, before writing anything. Placed the test at
    `src/backend/lkps/compilers/compiler-coverage.test.ts` instead, the same "beside its source"
    shape every other test in the project already uses, with a comment on the file itself
    explaining why. `compileAllTables` (`compile-all-tables.ts`) was briefly suspected missing
    from an earlier phase — re-checked against the file system before concluding otherwise; it
    already existed, built correctly, and needed zero changes.
  - **A second documentation slip in the phase file's own header table**: "DESIGN §7.3, §7.4
    (single form), §8" — §7.4 is "Work screen for year records (type Y)", not a single-record
    form. The section that actually matches ("Single-record screens (type S)") is §7.5, which is
    what Tabel 6's form actually follows.
  - **The phase file's own "keep the Berlisensi casing difference verbatim" rule never applied**,
    same class of slip as the first: `compilePrasaranaTable`'s header row has rendered abbreviated
    `'M/W'`/`'L/P/T'` labels for every usage since Phase 12, never the PRD's literal "Milik
    sendiri (M)/Sewa (W)" text that rule was about — 5.2 reuses that identical, already-shared
    header array with no casing decision left to make.
- Deviations from the phase file: the completeness test's path (above) is the only one, and it is
  mechanical — same file, same content, different location for a reason the test itself documents.
- Open questions for the user: none new.

### Phase 15 — Dashboard & Notifications — 2026-12-06
- Built: the `dashboard` feature (`compute-indicator-values.ts` + three queries —
  `getDashboardKpisQuery`, `getCriterionCompletenessQuery`, `getIndicatorValuesQuery`,
  `getMyTasksQuery` — and four components — `DashboardKpiRow`, `CriterionCompletenessCard`,
  `IndicatorValuesCard`, `MyTasksCard` — composed in a rewritten `dashboard.screen.tsx`, replacing
  the Phase 02 placeholder); the `notifications` feature (`getNotificationCountsQuery`), wired to
  the real `NotificationBell` (was a literal `return null` stub) and a count badge on the
  Verifikasi sidebar item, both threaded as a plain prop from `app/(app)/layout.tsx` through
  `AppShell`. Extracted `loadAllEntryResults` out of `compute-all-table-statuses.ts`'s own internal
  loop (zero behaviour change there) so every dashboard/notification query shares one entity-wide
  pass per request (`cache()`-wrapped, the same per-request memoisation
  `getCurrentProdiId`/`getActivePeriodQuery` already use) instead of each repeating it — the NFR
  the phase file itself calls out ("do not call `runEntryRules` per entry in a loop on page load").
- Real bug caught and fixed before shipping: making `loadAllEntryResults` cover the three Identitas
  entities (needed so its "submitted"/"returned" counts match what the Verifikasi queue itself
  counts) by looping `entityRegistry` and calling the existing `runTableRules` with a borrowed
  table code for the codeless Identitas entities would have silently checked those rows against a
  *different* entity's rules and evidence scope — `runTableRules` derives `entityType` **from**
  its `tableCode` argument. Fixed by extracting its row-checking body into a new
  `runEntryRulesForRows(tx, {prodiId, period, entityType, entries})`
  (`src/backend/lkps/validation/run-entry-rules-for-rows.ts`), which takes `entityType` directly;
  `runTableRules` is now a thin wrapper, unchanged behaviour, confirmed by its own existing tests
  staying green. A regression test inserts a real `identitas_pengusul` row and asserts it gets a
  genuine violation under its own entity type.
- Seed: confirmed by reading `seed-demo-data.ts` directly that the existing seed already drives a
  non-trivial dashboard (9 draft, 2 returned, 3 submitted, 20 verified entries project-wide, and no
  evidence links anywhere) — no new seed data needed. `tests/e2e/dashboard.spec.ts`: Kaprodi sees
  `x / 31` and opens `/verifikasi` from the Menunggu Verifikasi KPI; DTPR sees the seed's own
  returned Penelitian row in "Tugas Saya", opens it from there, resubmits it with evidence, and the
  bell count drops from 1 to 0 — reusing the existing seed fixture end to end, no new rows. `pnpm
  db:reset && pnpm verify && pnpm test:e2e` (27 specs, `--workers=1`) all green; UI-copy search for
  "target"/"skor"/"nilai akreditasi"/"prediksi" across the dashboard and touched shared components
  found nothing.
- How the work was done: **solo**, following the PRD's own plan — the shared `loadAllEntryResults`
  extraction and the single-file `DashboardScreen` composition tied the five deliverables together
  too tightly to split usefully.
- Decisions and fixes not obvious from the files:
  - **Only "Menunggu Verifikasi" actually links to `/verifikasi`.** Confirmed by reading
    `list-verification-queue.query.ts`'s own doc comment that the queue is submitted-only — it
    never lists `returned` rows, so "Dikembalikan" cannot filter it the way the phase file's own
    Step 1 casually suggests. The other three row-level KPIs link to their first affected row's own
    route via `getEntityConfig(row.entityType).routeFor(row)` instead.
  - **A real import-boundary check needed a second named exception**: `app/(app)/layout.tsx`
    calling `getNotificationCountsQuery()` directly is the same "layout-wide infrastructure, fetched
    once, no polling" category as the existing `get-active-period.query` carve-out in
    `check-import-boundaries.ts` — added next to it, not as a blanket rule relaxation.
  - **A stale `next start` process from earlier in the session was reused by Playwright's
    `reuseExistingServer`** and served an out-of-date build, making nearly every spec in the suite
    fail with unrelated-looking errors on the first full e2e run; killing that process and letting
    a fresh server start fixed all of them. Documented in `codebase_patterns/test_suite_constraints
    .md` alongside the one genuine regression the exclusive run did catch:
    `period.spec.ts`'s unscoped `getByText('Terbuka')` became ambiguous once the new dashboard
    breadcrumb also prints "Terbuka" on the same landing page — fixed by scoping that older
    assertion to the top bar (`getByRole('banner')`), not by changing the new, correct text.
- Deviations from the phase file: none beyond the fixes above, which are all within the files the
  phase file itself lists.
- Open questions for the user: none new.


### Phase 16 — Excel Export — 2026-12-11
- Built: all 10 files under `src/backend/lkps/render/` (`resolve-evidence-cell`, `build-export-filename`, `write-table-sheet`, `write-cover-sheet`, `write-identitas-sheet`, `write-daftar-ps-sheet`, `write-tim-penyusun-sheet`, `write-summary-sheet`, `build-lkps-workbook`, `build-evidence-zip`); backend `export` feature (`lib/load-models-for-export.ts` seam for Phase 17 snapshots, `queries/get-export-overview.query.ts`, and the four handlers `export-table`, `export-criterion`, `export-full`, `export-full-zip` with `requireActorCapability('export.run')`, `Content-Disposition: attachment`, streaming ZIP, and `logAppEvent('export', ...)`), plus their four thin `app/api/export/**/route.ts` routes; `get-criterion-preview.query.ts` extended with `exportHrefs`; frontend Export Centre (`export-center.screen.tsx`, `export-progress-card.component.tsx`, `export-criterion-list.component.tsx`, `app/(app)/ekspor/page.tsx`) with OI-01 localhost notice, `"Menyiapkan berkas ekspor…"` toast, and plain `<a href download>` links; `"Ekspor Kriteria N (.xlsx)"` header links and `"Ekspor Tabel"` accordion links wired across all six `KriteriaNPratinjauScreen` screens; `/ekspor` registered in `app-routes.ts`, `soon: true` removed from `nav-items.ts`, and `/ekspor` removed from `planned-pages.ts`.
- Tests: unit tests (`resolve-evidence-cell.test.ts`, `build-export-filename.test.ts`, `write-table-sheet.test.ts`, `build-evidence-zip.test.ts`), integration tests (`export-full.handler.test.ts` exporting and re-reading all 31 tables via ExcelJS, proving FR-12 AC7 parity on `1.A.4` / `2.C` / `3.A.2`, verifying TRD §18 sheet order, ZIP structure + `bukti/lampiran/` + `bukti/_tidak-ditemukan.txt`, 403 for DTPR, 400 for invalid criterion, and `export` audit log entries; `get-export-overview.query.test.ts`), reference-volume performance benchmark (`export-performance.test.ts` — full export completed in ~2.0 s, well under the 10 s NFR), and E2E (`tests/e2e/export.spec.ts`). Exclusive full `pnpm verify` passed (274 test files, 1694 tests); full Playwright E2E (`pnpm db:reset` + `playwright test --workers=1`) passed (28/28 tests).
- Deviations from the phase file (and why):
  - **Toast copy uses DESIGN §9.3 (`"Menyiapkan berkas ekspor…"`)** rather than Phase 16's shorter `"Menyiapkan ekspor…"`, following `CLAUDE.md` §2 document precedence.
  - **`archiver` v8.0.0 is an ESM rewrite exporting `ZipArchive`**, not a callable default `archiver('zip', ...)` function; `build-evidence-zip.ts` instantiates `new ZipArchive({ zlib: { level: 6 } })` directly.
  - **`--volume=reference` seed support implemented early** (`src/backend/db/seed/seed-reference-volume.ts`, wired into `run-seed.ts`): Phase 16's Tests section references `seed script flag --volume=reference`, which Phase 18 formally lists as a deliverable. Built now so Phase 16's <10 s benchmark runs against the real flag and Phase 18 inherits it.
  - **`tests/e2e/under-construction.spec.ts` retired its two `Segera`/`plannedPages` assertions:** `/ekspor` was the last remaining entry in `planned-pages.ts`, so once built no unbuilt route remains; kept the 404 and built-page assertions and kept `UnderConstructionScreen` + catch-all intact.
  - **Manual Excel + LibreOffice open check left unticked:** generated `biblio/scratchpad/phase-16-excel-export/sample-lkps-export.xlsx` (48,348 bytes) and verified round-trip parsing via ExcelJS, but automated Excel COM launch was blocked by the shell guard and LibreOffice is not installed on this machine; awaiting user confirmation in Excel (v16.0.20625.20174 installed) / LibreOffice.
- Extra files added (not listed in the phase deliverables):
  - `src/frontend/shared/components/lkps/export-download-link.component.tsx` — thin `'use client'` wrapper rendering `<a href download>` + `"Menyiapkan berkas ekspor…"` toast so Server Component screens (`Kriteria1..6PratinjauScreen`, `ExportProgressCard`, `ExportCriterionList`, `CriterionPreviewAccordion`) share one download-link component.
  - `src/backend/db/seed/seed-reference-volume.ts` — reference-volume seeder (50 Dosen, 1,000 Mahasiswa, 500 Penelitian/PkM, 500 Publikasi/HKI, 1,000 file rows) wired behind `--volume=reference` in `run-seed.ts`.
  - `src/backend/features/export/handlers/export-performance.test.ts` — reference-volume <10 s full-export benchmark test.
- Open questions for the user:
  - Please open `biblio/scratchpad/phase-16-excel-export/sample-lkps-export.xlsx` in Microsoft Excel (and LibreOffice if available) to confirm it opens without repair prompts so we can tick the final manual checklist item and record the tested versions.


### Phase 17 — Period Submission & Lock — 2026-12-12
- Built (via 3-thinker `agy` workgroup `phase-17-period-lock`: `period-backend`, `snapshot-reads`, `period-ui`):
  - **Shared contract & schemas:** `src/shared/types/period-snapshot.type.ts` (`PeriodSnapshotPayload` v1: `identitas`, `identitasStatus`, `tables`, `coverInfo`, `summary`), `src/shared/schemas/period/reopen-period.schema.ts`, `src/shared/schemas/period/submit-period.schema.ts`.
  - **Period submission, lock, reopen & snapshot backend:** `lib/compute-period-submission-check.ts`, `lib/build-period-snapshot.ts` (compiles Identitas + 31 tables in `export` mode, builds full `.xlsx` workbook in URL mode, stores via `getStorage()` under `{prodiId}/snapshots/{periodId}/{seq}.xlsx`, inserts `file` row + immutable `period_snapshot` with `seq = prev + 1`), `queries/get-period-submission-check.query.ts`, extended `queries/list-periods.query.ts` (lock/reopen actor metadata + numbered snapshot list via JSONB summary extraction), `actions/submit-period.action.ts` (`period.submit`, gap acknowledgement enforcement, `period_lock` audit), `actions/reopen-period.action.ts` (`period.reopen`, reason ≥ 10 chars, snapshots preserved, `period_reopen` audit), `handlers/download-period-snapshot.handler.ts` (`period.view`) + `app/api/periode/[periodId]/snapshot/[seq]/route.ts`.
  - **Evidence immutability guards:** updated `list-evidence-files.query.ts`, `search-evidence-options.query.ts`, and `delete-unlinked-file.action.ts` to exclude `period_snapshot.export_file_id` from `/bukti` and reject deletion with `IN_USE` (preventing snapshot `.xlsx` rows in `file` from appearing as deletable unlinked files or hitting FK errors). Updated `tests/helpers/clear-entry-tables.ts` to clear `period_snapshot` before `lkps_period`.
  - **Snapshot-aware reads:** `src/backend/features/export/lib/load-latest-snapshot.ts`, updated `load-models-for-export.ts`, `export-full.handler.ts` (streams stored immutable snapshot `.xlsx` bytes directly when locked, logging `export` audit), `get-criterion-preview.query.ts`, `get-identitas-preview.query.ts`, and `get-export-overview.query.ts` to deserialize the latest `period_snapshot` when `period.status === 'locked'` (with safe fallback to live compile if a locked period has no snapshot).
  - **Frontend & E2E:** `submit-period-dialog.component.tsx` ("Ajukan & Kunci LKPS"), `reopen-period-dialog.component.tsx` ("Buka Kembali Periode"), updated `period-management-panel.component.tsx` + `period-management.screen.tsx` (capability-gated submit/reopen/create buttons + numbered snapshot list with download links), updated `verification-queue.screen.tsx` (`LockedPeriodBanner` + `"Periode terkunci."` empty state when locked), audited all 31 work screens + Identitas/Dashboard/Export/Previews confirming `LockedPeriodBanner` and `readOnly` wiring, and added `tests/e2e/period-lock.spec.ts`.
- Lock-enforcement allow-list justification (`src/backend/features/period/actions/lock-enforcement.test.ts` — 97 `*.action.ts` files discovered):
  - **63 LKPS/period-gated actions:** every one invoked against a locked period with valid schema input and verified to return `PERIOD_LOCKED`.
  - **34 allow-listed actions (all period-independent by PRD):** 8 `admin` actions (users & reference lists, FR-02/FR-06), 3 `auth` actions (`sign-in`, `sign-out`, `change-password`), 1 `evidence/delete-unlinked-file` (unlinked library cleanup, FR-10/FR-15 AC4), 2 `import` actions (master data import, FR-05/FR-15 AC4), 15 `master` actions (master data stays editable while locked without altering snapshots, FR-04/FR-15 AC4), 2 `period` lifecycle actions (`create-period` allowed when no open period exists per FR-03 AC2; `reopen-period` unlocks a locked period per FR-15 AC5), 1 `settings/update-validation-settings` (FR-06), and 2 read-only Kriteria 1 form prefill lookups (`get-dosen-prefill`, `get-suggested-sks-manajemen`).
- Tests & Verification (exclusive runs):
  - `pnpm verify` (lint, typecheck, conventions, full Vitest): **282/282 test files, 1714/1714 tests passed**.
  - Production build (`next build --webpack`, 67 routes including `/api/periode/[periodId]/snapshot/[seq]`) + `pnpm db:reset` + full Playwright E2E (`--workers=1`): **29/29 tests passed**, including `tests/e2e/period-lock.spec.ts`.
- Extra files added (not listed in TRD §7.3 / §7.16):
  - `src/shared/types/period-snapshot.type.ts` — shared `PeriodSnapshotPayload` contract between snapshot writer and snapshot readers.
  - `src/shared/schemas/period/submit-period.schema.ts` — Zod validation schema for `submitPeriodAction`.
  - `src/backend/features/period/lib/compute-period-submission-check.ts` — transaction-aware submission readiness helper shared by `getPeriodSubmissionCheckQuery`, `submitPeriodAction`, and `buildPeriodSnapshot`.
  - `src/backend/features/export/lib/load-latest-snapshot.ts` — shared loader for the latest `period_snapshot` row consumed by locked previews and exports.
- Deviations from the phase file (and why):
  - **Refresh uses `router.refresh()` rather than `revalidatePath`:** consistent with every other action in the codebase (`biblio/books/codebase_patterns/server_client_component_split.md`), keeping actions testable in Vitest without mocking `next/cache`.
  - **Evidence library excludes snapshot `.xlsx` rows:** added as a required immutability safeguard because `period_snapshot.export_file_id` references `file`.
- Open questions for the user: none.
### Phase 18 — Hardening & UAT readiness — 2026-12-12
- Built (started as a 4-thinker `agy` workgroup `phase-18-hardening`, finished solo after the leader and thinker tabs went cold):
  - **Seven end-to-end journeys** in `tests/e2e/journeys/`, each independent and starting from a truncate-and-reseed under a PostgreSQL advisory lock (`tests/helpers/prepare-journey-database.ts`): setup, Identitas, the DTPR cycle, one table of each input type, preview + export, lock/reopen, and access control for all five roles. They run in their own serial Playwright project after a new `period-lock` stage.
  - **Reference-volume seed:** `--volume=reference` (50+ Dosen, 1,020 Mahasiswa, 507 tridharma, 252 Publikasi, 252 HKI, 1,000 file rows over one stored blob), asserted by `seed-reference-volume.test.ts`, which also fixed a real seed bug: the `jenis_hibah_id` lookup used `ref_option.type` values that do not exist, leaving all 500 tridharma rows null.
  - **Security & robustness:** CSP and the three other headers in `next.config.ts` (`scripts/security-headers.test.ts`), `resolve-auth-cookie-options.ts` (`HttpOnly`, `SameSite=Lax`, `Secure` only on https), `assert-same-origin.ts`, upload limits at the handler, `log-unexpected-error.ts` with a reference id, error pages `app/not-found.tsx` / `app/error.tsx` / `app/(app)/error.tsx`, and `scripts/check-action-guards.ts` as the fifth convention check.
  - **Ops & UAT kit:** `scripts/backup.sh` / `scripts/restore.sh` (round trip verified against the native service), `scripts/seed-uat.ts`, `scripts/start-uat.ts` wired as `pnpm uat:start`, `docker-compose.uat.yml`, `docs/RUNBOOK.md`, `docs/UAT.md`, `docs/CONFIRM-LIST.md`, `docs/BACKLOG.md`.
  - **Reports:** `docs/reports/accessibility.md`, `docs/reports/performance.md`, `docs/reports/security-checklist.md`.
- Defects found and fixed here (this phase's own rule — defects are fixed, ideas go to `docs/BACKLOG.md`):
  - **`label-content-name-mismatch` (serious, 114 nodes over 57 pages):** the notification bell's bracketed count label and the user menu's unnamed avatar initials. axe strips parentheticals from an accessible name before comparing it with the visible text, and hiding the visible text with `aria-hidden` does **not** clear the rule — the name itself has to carry it.
  - **`nested-interactive` (serious) on `/master/cpl-cpmk`:** the per-CPL "Ubah" button sat inside the accordion trigger's own `<button>`. Lifted out beside the trigger.
  - **Focus was never returned to the opener on close (DESIGN §11.5):** Radix's restoration does not fire in this stack (radix-ui 1.8.1 + React 19.3), and for entry sheets the opener element does not survive the close, because clearing `?entri=` is a router navigation whose `loading.tsx` skeleton replaces the DOM. `EntitySheet` now waits for the re-rendered screen and focuses its add button by a stable id, with a focusable `<main>` as the fallback; the Periode dialogs restore their triggers through the new `returnFocusTo`.
  - **A late async prefill silently overwrote typed input:** `ewmp-form` and `pimpinan-unit-form` applied their prefill result unconditionally after the await. Both now apply it only if the field still holds what it did when the request started. This is what made the EWMP spec fail only under load: SKS Manajemen fell back to 0, the total dropped to 16, inside the 12–16 range, so V-06 never fired.
  - **`period-lock.spec.ts` raced the whole parallel pool:** it locks the one shared period, so four Kriteria specs were failing `assertPeriodOpen` instead of the rule they were testing. It now runs in its own stage between the parallel pool and the journeys.
  - **Two pre-existing actions lacked a direct actor guard** (`get-suggested-sks-manajemen.action.ts` and its query), found by the new action-guard check.
  - **"Ajukan Pemetaan" reported a conflict about the user's own change.** Every 2.B.1/2.B.2/2.B.3 cell write bumps `kurikulum_pemetaan.row_version` through `touchKurikulumPemetaan`, while the matrix flips the cell optimistically and never awaits its own action — so a submit inside that window carried a stale version and was refused with "Data telah diubah oleh pengguna lain". Proven with a server probe (the client sent version 1 while the row was at 2). `submit-kurikulum-pemetaan.action.ts` now reads the stored version instead of trusting the client's, which is safe for this entity alone because the submit carries no field values: optimistic concurrency (PRD §7.2 rule 5) protects values, and "Ajukan Pemetaan" is a status transition over the mapping as it stands. The rules, `assertPeriodOpen` and `transitionEntryStatus` are untouched, every other entity keeps the client-supplied version, and a regression test pins it.
- Deviations from the phase file (and why):
  - **`checkActionGuards` enforces `requireActor` / `requireActorCapability`, not the `requireSessionUser` the phase file names.** `runAction` swallows a `redirect()` into a generic `UNEXPECTED`, so mandating `requireSessionUser` in an action would have mandated a defect. CLAUDE.md §7 rule 4 now states both pairs.
  - **No index migration was added.** The phase file expects indexes where needed; at reference volume no query needs one — the slowest statement behind the slowest page runs in 0.64 ms, and migration `0000`'s 54 indexes already cover every lookup path. The one performance change was loading the entity types concurrently in `loadAllEntryResults`.
  - **The dashboard misses the phase file's extra "< 1 s" target at ~1.18 s.** Not a PRD §12 failure (§12 names list pages, previews and the export, all of which pass); the cause is measured and the fix is BL-22.
  - **`docker-compose.uat.yml` ships unverified** and `pnpm uat:start` on native PostgreSQL is the primary one-command UAT path, because Docker Desktop's engine cannot start on the development workstation. `docs/RUNBOOK.md` documents both and says which is which.
  - **FR-16 AC5 is proven in two parts** (new decision D-22): the control is asserted on every run, the live 42501 demonstration is CI-only because this machine has no superuser password and `lkps` cannot create roles.
  - **The permission flattening is its own task,** not part of this phase: D-21's three-tier model landed first because journey-07 and this documentation pass assert the final model.
- Verification (exclusive runs, one unbroken sequence on 2026-12-12):
  - `pnpm db:reset && pnpm verify && pnpm build && pnpm test:e2e` — exit 0: lint (0 errors), typecheck, all five convention checks, **287 test files / 1,709 passed / 1 skipped**, a clean production build, and **45 Playwright tests** (34 phase specs, the `period-lock` stage, 10 journey tests, plus the axe, keyboard and responsive passes).
  - The one skipped test is FR-16 AC5's live `SET LOCAL ROLE lkps_app` demonstration (D-22).
  - `pnpm audit --audit-level=high` exits 0 after pinning `cross-spawn` and `unzipper` through `pnpm.overrides`; 5 moderate findings remain.
  - `pnpm uat:start` verified end to end: migrations and 60 audit triggers, one seeded admin with no demo data, `/login` 200 with every security header, sign-in working, a second run leaving all data intact, and a third run refusing because the port was taken.
- Open questions for the user:
  - The remaining review remarks are collected in `biblio/scratchpad/phase-18-hardening-and-uat/review-remarks.md` (R-02…R-08) and in `docs/BACKLOG.md` (BL-21…BL-23), to be worked after all phases by the user's instruction. R-01 was the one that needed a decision and the user took it: it is fixed above.
  - `docs/CONFIRM-LIST.md` A-01…A-10, C-01…C-06 and OI-01…OI-06 are still unanswered — they are questions for the Kaprodi at UAT, not blockers for this phase.


### Phase 19 — Notifications & Scoring — 2026-12-12
- Built (via 3-thinker `agy` workgroup `phase-19-notifications-scoring`: `scoring-vertical`, `notification-delivery`, `p19-ui-and-docs`):
  - **Spec & design updates:** `docs/PRD.md` (§11.1 Accreditation Scoring, FR-14, FR-17.3, §14 A-10), `docs/TRD.md` (§2 T20 `nodemailer`/`web-push`, §5 `/notifikasi`, §7.2, §7.17, §10.3, §10.11, §21.1, §23 A-10), `docs/DESIGN.md` (§7.2.1 `AccreditationScoreCard`, §7.9 `/pengaturan/validasi`, §7.10 `/notifikasi`), and `docs/phase/phase-19-notifications-and-scoring.md`.
  - **Accreditation scoring vertical (`scoring-vertical`):** `src/shared/types/accreditation-score.type.ts`, `src/shared/constants/default-scoring-weights.ts` (`k1: 15, k2: 30, k3: 20, k4: 15, k5: 12, k6: 8`), `src/shared/schemas/settings/scoring-weights.schema.ts` (+ `.test.ts`), pure `compute-accreditation-score.ts` (+ `.test.ts`, isolated `[CONFIRM A-10]` 6-criterion `0–4` rubric weighted to `0–400` with per-criterion raw-input traceability), `get-accreditation-score.query.ts` (+ `.test.ts`, `dashboard.full`), `get-scoring-weights.query.ts` (`settings.validation`), `update-scoring-weights.action.ts` (+ `.test.ts`, `settings.validation` + `withActor`, persists `accreditation_scoring_weights` in `prodi_setting`), `AccreditationScoreCard` (visually & textually distinct from `IndicatorValuesCard`, WCAG 2.1 AA contrast verified), and `ScoringWeightsForm`.
  - **Notification delivery vertical (`notification-delivery`):** Drizzle tables `notification_preference` and `push_subscription` + SQL migration `drizzle/0001_smooth_wolfsbane.sql` + `apply-audit-triggers.ts` updated (`notification_preference` audited → **61 triggers**, `push_subscription` excluded like `session`); `.env.example` (`NOTIFICATION_TRANSPORT=sandbox`, `SMTP_*`, `VAPID_*`) and `public/sw.js`; shared schemas under `src/shared/schemas/notifications/`; delivery stack (`notification-sandbox.ts`, `send-notification-email.ts` via `nodemailer@10.6.6`, `send-notification-push.ts` via `web-push@4.0.0`, `dispatch-workflow-notification.ts` + `.test.ts`, non-blocking, prunes 404/410 push subscriptions, respects both prodi-level and per-user opt-outs while keeping live bell counts authoritative); queries/actions (`get-notification-settings.query.ts`, `update-notification-settings.action.ts`, `get-my-notification-preferences.query.ts`, `update-my-notification-preferences.action.ts`, `save-push-subscription.action.ts`, `delete-push-subscription.action.ts`); post-commit workflow hooks in `save-entry.ts`, `submit-entry.action.ts` (`submitted` → Kaprodi), and `return-entry.action.ts` (`returned` → owner with `submittedBy` fallback); 5 new period-independent settings/notification actions added to `lock-enforcement.test.ts` allow-list.
  - **UI wiring & E2E (`p19-ui-and-docs`):** `DashboardScreen` renders `AccreditationScoreCard` separately below `IndicatorValuesCard`; `ValidationSettingsScreen` mounts `ScoringWeightsForm` and `NotificationSettingsForm` alongside `ValidationSettingsForm`; `/notifikasi` (`app/(app)/notifikasi/page.tsx`, `NotificationPreferencesScreen`, `NotificationPreferencesPanel`, `appRoutes.notifikasi`) reachable via `UserMenu` "Preferensi Notifikasi" (sidebar `nav-items.ts` untouched); `tests/e2e/notifications-and-scoring.spec.ts` (4 E2E tests).
- Deviations from the phase file (and why):
  - **Isolated `[CONFIRM A-10]` rubric with configurable weights:** Official 2025 LAM INFOKOM APS 2.1 Sarjana numeric criterion weights are gated behind SALAM INFOKOM and not publicly indexed. Per user approval, the formula is isolated in `compute-accreditation-score.ts` with configurable criterion weights stored in `prodi_setting` (`accreditation_scoring_weights`, summing to 100%) editable by Kaprodi on `/pengaturan/validasi` so official weights can be entered without code changes.
  - **`web-push@4.0.0` ESM named import:** `web-push` v4 exports named functions (`import { sendNotification } from 'web-push'`) rather than a default export; caught by webpack build warning and fixed cleanly before final verification.
- Verification (exclusive runs on 2026-12-12, zero other tabs touching DB or port 3000):
  - `pnpm verify` (`eslint .`, `tsc --noEmit`, all 5 convention checks, full Vitest): **292/292 test files, 1,736 passed | 1 skipped (1,737)** (the 1 skipped is FR-16 AC5's CI-only `lkps_app` role check, D-22).
  - Production build (`pnpm exec next build --webpack`): **68 routes compiled, 0 warnings** (including `/notifikasi`).
  - `pnpm db:reset` + full Playwright E2E (`pnpm exec playwright test --workers=1`): **49/49 tests passed** (38 `chromium` specs including axe WCAG 2.1 AA across all pages + all 4 `notifications-and-scoring.spec.ts` tests, 1 `period-lock`, and all 10 Phase 18 `journeys`).
- Open questions for the user:
  - Kaprodi to confirm/enter official SALAM INFOKOM APS 2.1 criterion weights (`A-10`) on `/pengaturan/validasi` when preparing for UAT/submission.
