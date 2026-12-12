# Product & Engineering Backlog — Sistem Informasi LKPS

**Purpose:** Capture ideas, enhancements, and non-blocking technical improvements deferred during Phase 18 hardening and earlier phases (per Phase 18's rule: *defects found are fixed; ideas go to `docs/BACKLOG.md`*).
**Last updated:** 2026-12-12

---

## 1. Planned Next Phase (Decision-Blocked)

| ID | Item | Source | Blocking Decision / Notes |
|---|---|---|---|
| BL-01 | **Accreditation scoring section on Dashboard** (Phase 19, PRD D-20) | `docs/phase/phase-19-notifications-and-scoring.md` | Blocked on official LAM INFOKOM APS 2.1 scoring weights per criterion/sub-criterion (`docs/CONFIRM-LIST.md` C-05). Must render separately from raw §11 indicators with raw-input traceability. |
| BL-02 | **Email / browser push notification delivery** (Phase 19, FR-17.3, PRD D-20) | `docs/phase/phase-19-notifications-and-scoring.md` | Blocked on SMTP / push provider choice (`docs/CONFIRM-LIST.md` C-06). Live bell counts remain the single source of truth; email/push is a delivery channel only. |

---

## 2. Deployment & Infrastructure (Post-UAT)

| ID | Item | Source | Notes |
|---|---|---|---|
| BL-03 | **Production hosting & HTTPS domain setup** (PRD OI-01) | `docs/PRD.md` §15, `docs/TRD.md` §24 | Enables clickable `Link Bukti` URLs in plain `.xlsx` exports and activates `Secure` auth cookies via `PUBLIC_BASE_URL=https://...`. |
| BL-04 | **S3-compatible evidence storage adapter** | `docs/TRD.md` §16.1, `docs/PRD.md` §12 | Add `src/backend/storage/create-s3-adapter.ts` and one branch in `src/backend/storage/get-storage.ts` if hosted deployment prefers object storage over local disk. |
| BL-05 | **Verify `docker-compose.uat.yml` and `docker/backup.sh` on a Docker-capable host** | Phase 00 & Phase 18 | Authored to spec but unverified on the Windows dev workstation due to GlobalProtect blocking Hyper-V/WSL2. Smoke-test `docker compose -f docker-compose.uat.yml up -d --build` on a Linux host before production cutover. |
| BL-06 | **Hosted PostgreSQL split-role provisioning (`lkps_owner` vs `lkps_app`)** | `docs/TRD.md` §19.4, Phase 18 | Document and script DBA-level role creation (`CREATEROLE` required once on hosted PG) so the runtime app connects with `SELECT`/`INSERT`-only grants on `audit_log` while migrations/backups run under the owner role. |

---

## 3. Usability & Codebase Refinements (Deferred During Build / Hardening)

| ID | Item | Source | Notes |
|---|---|---|---|
| BL-07 | **Point Criteria 1, 3, and 4 sidebar links to their first table in instrument order** | Phase 18 (`perm-matrix` discussion) | Currently `/kriteria-1/ewmp`, `/kriteria-3/penelitian`, `/kriteria-4/pkm` (a remnant of the old DTPR-only reachability rule). Under the 3-tier model every role can open Gambar 1.A, 3.A.1, and 4.A.1; deferred as out-of-scope polish. |
| BL-08 | **Fix sticky first-column highlight on `rowSpan` continuation rows in `OfficialTable`** | Phase 10 log | Cosmetic horizontal-scroll quirk on Tabel 2.B.3 (Peta Pemenuhan CPL): `stickyClass` checks cell array index `0` rather than true column index when a `rowSpan` spans continuation rows. |
| BL-09 | **Automated E2E test for session idle timeout (FR-01 AC7)** | Phase 02 log | `session.expiresIn` is wired to `SESSION_IDLE_MINUTES` and verified by code review, but automated wait testing needs a dedicated short-TTL server run. |
| BL-10 | **Make full E2E suite safe under multi-worker parallelism** | Phase 11 log (`test_suite_constraints.md`) | `kriteria-1.spec.ts` EWMP can collide under high worker counts against a shared DB; currently passes reliably with `--workers=1`. |
| BL-11 | **Return `returnedBy`/`returnedAt` directly from entry detail queries** | Phase 07 log | Identitas screens currently fetch the newest `return` audit event via `getEntryHistoryQuery` to populate `ReturnNoteAlert`; folding into detail queries removes an extra query. |
| BL-12 | **Generic `"Lainnya…"` inline input variant on `RefSelect`** | Phase 04 log | Add when a master or future table field stores a freeform value alongside a reference-list pick. |
| BL-13 | **Interaction-level React component testing (`jsdom` + `@testing-library/react`)** | Phase 06 & 07 logs | Current component tests use `renderToStaticMarkup` plus Playwright E2E for interaction coverage. |
| BL-14 | **Official LAM INFOKOM `.xlsx` template writer (if required by Kaprodi)** | `docs/CONFIRM-LIST.md` A-07 | Only needed if Kaprodi provides a locked official Excel template rather than using the generated Lampiran-4-compliant workbook. |
| BL-21 | **Remove the dead `canPickDosen = false` branch from every owner form** | Phase 18 log (D-21) | `canPickDosen` is `canPerform(user, 'entries.manage_all')`, which every role now holds, so the fixed-to-self label, `fixedDosen`, `getOwnDosenQuery` and `EwmpPanel`'s `canAddMore` narrowing are unreachable. Left in place during Phase 18 because removing them touches ~10 forms and their screens. |
| BL-22 | **Derive dashboard KPIs and indicator values from the already-loaded entry map** | `docs/reports/performance.md` §5 | The only missed target (dashboard 1.18 s against < 1 s) is CPU spent walking the same rows per consumer; folding `getDashboardKpisQuery` and `getIndicatorValuesQuery` onto `loadAllEntryResults`'s map would close it. |
| BL-23 | **Generic focus return for every Radix dialog** | Phase 18 log / `docs/reports/accessibility.md` §2.3 | Radix's own focus restoration does not fire in this stack (radix-ui 1.8.1 + React 19.3): closing any dialog leaves focus on `<body>`. Phase 18 fixed the entry sheet and the Periode dialogs explicitly; a shared fix in `ui/dialog.tsx` / `ui/sheet.tsx` (or an upstream fix) would cover `ConfirmDialog`, the history drawer and the rest. |
| BL-24 | **False conflict on "Ajukan Pemetaan" right after a cell toggle** | Phase 18 log (journey-04) | Every 2.B.1/2.B.2/2.B.3 cell write bumps `kurikulum_pemetaan.row_version`, but the matrix flips optimistically and refreshes in the background, so submitting within a few hundred milliseconds sends the pre-toggle version and the user is told their own change was made "oleh pengguna lain". Fix needs a Phase 10 behaviour decision — see the Phase 18 task file's Out of scope. |

---

## 4. Future Scope Beyond Thesis MVP (`docs/PRD.md` §2)

| ID | Item | Notes |
|---|---|---|
| BL-15 | **External academic system integrations** | PDDikti lookup by NIM/NIDN, Sekata research/PkM import, Google Scholar publication lookup. |
| BL-16 | **University Single Sign-On (Microsoft 365 / Entra ID)** | Replaces or supplements email+password login for campus users. |
| BL-17 | **Multi-prodi & multi-fakultas onboarding UI** | Schema already carries `prodi_id` on every business table; requires prodi switcher and super-admin onboarding screens. |
| BL-18 | **Carry-forward wizard between LKPS periods** | Copy period-scoped records (e.g., Identitas, Pimpinan Unit, Tata Kelola, Visi Misi) into a newly opened period. |
| BL-19 | **Curriculum versioning** | Track multiple curriculum editions (e.g., Kurikulum 2020 vs 2025) across periods. |
| BL-20 | **Dark mode theme** | Excluded from MVP per DESIGN §4; requires full WCAG AA contrast pass on dark tokens. |
