# Performance Report — Phase 18

**Date:** 2026-12-12
**Scope:** PRD §12's performance NFRs plus the dashboard target from `docs/phase/phase-18-hardening-and-uat.md` Step 1.
**Verdict:** every PRD §12 target is met. The phase file's extra "dashboard < 1 s" target is **missed at 1.18 s**, with the cause measured and recorded below. No index was added, because the database is not the bottleneck — every query behind the slowest pages executes in under 0.7 ms.

---

## 1. Method

| | |
|---|---|
| Build | `pnpm build` (production), served by `pnpm start` on `localhost:3000` |
| Database | native PostgreSQL 18 on `localhost:5432` (`biblio/books/environment/local_development.md`), reference volume seeded with `pnpm db:seed -- --volume=reference` |
| Machine | the Windows development workstation, nothing else running against the server |
| Harness | `biblio/toolbox/perf-probe/probe.mjs` — signs in through Better Auth's HTTP route, then one warm-up request and five measured requests per target, reporting min / median / max |
| What is timed | whole-response wall clock from the same machine: Next.js rendering plus every query the page issues. Browser paint is excluded. Loopback transfer is included, which is the only part of this number that is not server work |
| Query plans | `biblio/toolbox/perf-probe/explain.mjs` — `EXPLAIN (ANALYZE, BUFFERS)` against the same seeded database |

Reference volume actually present when measuring (`select count(*)`): **1,020** Mahasiswa · **507** Tridharma (Penelitian + PkM) · **252** Publikasi · **252** HKI · **1,000** `file` rows over one stored blob · **513** `tridharma_dana` rows · 50+ Dosen.

---

## 2. Results

Median of five runs, after one warm-up. "Before" is the tree as Phase 18 found it; "after" includes the one change §4 describes.

| Target | NFR | Before | After | Verdict |
|---|---|---|---|---|
| `/master/dosen` | list page < 1 s | 850 ms | **665 ms** | Pass |
| `/master/mahasiswa` | list page < 1 s | 886 ms | **770 ms** | Pass |
| `/kriteria-3/penelitian` | list page < 1 s | 825 ms | **680 ms** | Pass |
| `/kriteria-3/publikasi` | list page < 1 s | 793 ms | **676 ms** | Pass |
| `/kriteria-4/pkm` | list page < 1 s | 805 ms | **686 ms** | Pass |
| `/bukti` | list page < 1 s | 862 ms | **778 ms** | Pass |
| `/kriteria-1/pratinjau` | criterion preview < 2 s | 726 ms | **627 ms** | Pass |
| `/kriteria-2/pratinjau` | criterion preview < 2 s | 733 ms | **613 ms** | Pass |
| `/kriteria-3/pratinjau` | criterion preview < 2 s | 812 ms | **666 ms** | Pass |
| `/kriteria-4/pratinjau` | criterion preview < 2 s | 761 ms | **633 ms** | Pass |
| `/kriteria-5/pratinjau` | criterion preview < 2 s | 740 ms | **613 ms** | Pass |
| `/kriteria-6/pratinjau` | criterion preview < 2 s | 754 ms | **617 ms** | Pass |
| `/api/export/lengkap` (31-sheet .xlsx) | full export < 10 s | 1,053 ms | **968 ms** | Pass |
| `/api/export/lengkap-zip` (.xlsx + evidence ZIP) | full export < 10 s | 1,618 ms | **1,593 ms** | Pass |
| `/dashboard` | dashboard < 1 s (phase file) | 1,161 ms | **1,175 ms** | **Miss (+175 ms)** |

---

## 3. Why the database is not the bottleneck

`EXPLAIN (ANALYZE, BUFFERS)` on the queries behind the slowest pages, same seeded data:

| Query | Execution time | Plan |
|---|---|---|
| `tridharma` + `tridharma_dana` period load (dashboard, previews, "Periksa Semua") | **0.41 ms** | Seq Scan on both (507 / 513 rows) |
| `publikasi` period load | **0.07 ms** | Seq Scan (252 rows) |
| `hki` period load | **0.07 ms** | Seq Scan (252 rows) |
| `mahasiswa` list page, first 25 by NIM | **0.03 ms** | Index Scan `mahasiswa_prodi_nim_key` |
| `evidence_link ⋈ file` evidence counts | **0.64 ms** | Seq Scan on both (1,000 rows each) |
| `file` evidence library, newest 25 | **0.15 ms** | Seq Scan (1,000 rows) |
| `tridharma_dana` per-year amounts | **0.25 ms** | Seq Scan (513 rows) |

The sequential scans are correct, not a defect: at 250–1,020 rows per table, Postgres reads the whole heap faster than it can walk an index, and the planner says so. **No index was added through a migration**, because there is no query to speed up — the 54 indexes migration `0000` already creates cover every lookup path, and the slowest statement in the set takes 0.64 ms out of a 1,175 ms page.

Triangulating the remaining time, same conditions, three runs each:

| Page | What it computes | Median |
|---|---|---|
| `/periode` | period list only, no entry aggregation | ~790 ms |
| `/verifikasi` | the submitted-entry queue | ~635 ms |
| `/ekspor` | all 31 table statuses | ~836 ms |
| `/dashboard` | all 31 table statuses **plus** KPIs, indicator values and "Tugas Saya" | ~1,200 ms |

So an authenticated page on this machine costs roughly 600–700 ms before it computes anything LKPS-specific (session lookup, React Server Component render, payload serialisation), and the dashboard adds ~400–500 ms of its own aggregation on top. That floor, not query time, is what every list page is measured against — and it is why they sit at 665–780 ms rather than near zero.

---

## 4. The one change made for performance

`src/backend/lkps/workflow/load-all-entry-results.ts` loaded one entity type at a time with `await` inside a `for` loop — about 25 sequential round trips, each a sub-millisecond query, so the request spent its time waiting rather than querying. The entities are independent reads, so they now run together through `Promise.all` on the same pool.

Effect (median): list pages **−85 to −185 ms**, criterion previews **−99 to −146 ms**, full export **−85 ms**. The dashboard did not move, which is itself the evidence that its extra cost is not in this function.

No caching layer was added. The phase file allows one only when a target cannot be met otherwise, and the measurements show the dashboard's gap is aggregation work, not repeated reads inside one request — `loadAllEntryResults` is already memoised per render with React `cache()`.

---

## 5. The dashboard miss, and what would fix it

**Measured:** 1,175 ms median (1,152–1,213 ms) against a < 1 s target. The gap is ~175 ms.

**Cause:** `/dashboard` is the only page that computes four aggregations over the whole period at once — all 31 table statuses (`computeAllTableStatuses`), the KPI counts (`getDashboardKpisQuery`), the indicator values (`getIndicatorValuesQuery`) and "Tugas Saya" (`getMyTasksQuery`). They already run in one `Promise.all` and share one memoised entry load, so the remaining cost is CPU: running every entry rule over ~1,500 workflow rows and then deriving 31 statuses and the indicator set from them, inside one Node process on a development laptop.

**What would close it** (not done here — this is a hardening phase, and the change is a refactor of the dashboard's read path):

1. Derive the KPI counts and the indicator values from the already-loaded `loadAllEntryResults` map instead of re-deriving them, so the row set is walked once per request rather than per consumer.
2. Compute the 31 table statuses from that same map without the per-table `hasRequiredData` round trips.

Both are recorded in `docs/BACKLOG.md`. Until then the dashboard is ~1.2 s on this hardware: noticeably slower than the rest of the app, still well inside what a once-per-session landing page can carry, and the number a UAT reader should expect.

**Not a PRD §12 failure.** PRD §12's performance row names list pages, criterion previews and the full export — all three pass. The "dashboard < 1 s" target appears only in the Phase 18 work order's Step 1, and it is the one target this phase could not meet.

---

## 6. Re-running this

```bash
pnpm db:reset && pnpm db:seed -- --volume=reference   # reference volume
pnpm build && pnpm start                              # production build, in one terminal
node biblio/toolbox/perf-probe/probe.mjs              # measurements, in another
node biblio/toolbox/perf-probe/explain.mjs            # query plans
```

The probe reads `BASE_URL`, `PROBE_EMAIL`, `PROBE_PASSWORD` and `PROBE_RUNS`; its defaults are the local server and the seeded Kaprodi demo account.
