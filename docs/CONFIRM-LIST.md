# Kaprodi Confirmation List (`[CONFIRM]` & Assumptions)

**Purpose:** Collect every unconfirmed domain assumption (`A-01`…`A-10`), open design/instrument question recorded in the Phase 00–17 logs, and open project item (`OI-01`…`OI-06`) in one place for review with the **Kaprodi Prodi Sistem Informasi** and **Novriani** before final accreditation use.
**Sources:** `docs/PRD.md` §14–§15, `docs/TRD.md` §23–§24, `docs/DESIGN.md` §2 & §14, `docs/phase/README.md` (Phases 00–17 logs), `docs/phase/phase-19-notifications-and-scoring.md`.

Each item states:
1. **Current behaviour** built into the application.
2. **Question for the Kaprodi** (phrased for direct use in the UAT / Sprint Review meeting).
3. **Where the answer changes in code** (isolated per PRD D-13 and TRD §23).

---

## 1. Domain Assumptions (`A-01` – `A-10`)

### A-01 — Counting Afirmasi and Kebutuhan Khusus in Tables 2.A.1 and 2.A.2
- **Status:** Open (`[CONFIRM]`)
- **Current behaviour:**
  - In **Tabel 2.A.1 (Data Mahasiswa)**, *Afirmasi* and *Kebutuhan Khusus* are treated as **separate counts** from *Diterima*, so **Total Mahasiswa Baru** = sum of all 6 Baru columns (Reguler Diterima + Reguler Afirmasi + Reguler KK + RPL Diterima + RPL Afirmasi + RPL KK), and **Total Mahasiswa Aktif** = sum of all 6 Aktif columns.
  - In **Tabel 2.A.2 (Keragaman Asal Mahasiswa)**, the **Jumlah** footer sums all rows including *Afirmasi* and *Berkebutuhan Khusus*.
- **Question for Kaprodi:**
  > Pada Tabel 2.A.1, apakah jumlah mahasiswa **Afirmasi** dan **Berkebutuhan Khusus** dihitung **terpisah** dari kolom *Diterima* (sehingga Total = jumlah 6 kolom), atau sudah **termasuk di dalam** kolom *Diterima* (subset)? Demikian juga pada baris **Jumlah** Tabel 2.A.2, apakah baris Afirmasi dan Berkebutuhan Khusus ikut dijumlahkan atau tidak?
- **Where it changes in code:**
  - `src/backend/features/kriteria-2/lib/compute-total-mahasiswa-baru.ts`
  - `src/backend/features/kriteria-2/lib/compute-total-mahasiswa-aktif.ts`
  - `src/backend/lkps/compilers/table-2a2-asal-mahasiswa.compiler.ts` (footer calculation block)
  - Note: Rule V-10 (`src/backend/lkps/validation/rules/v10-mahasiswa-baru-vs-pendaftar.rule.ts`) and Tabel 2.A.3/2.C/Daftar PS automatically inherit changes to those two total functions.

### A-02 — Reasonable EWMP Total SKS Range (Tabel 1.A.4, Rule V-06)
- **Status:** Open (`[CONFIRM]`) — configurable at runtime without code change
- **Current behaviour:** Submitting an EWMP entry whose Total SKS falls outside **12–16 SKS** raises a warning (`V-06`) that requires an explanation note before submission.
- **Question for Kaprodi:**
  > Apakah rentang wajar beban EWMP DTPR per semester di Prodi SI adalah **12–16 SKS**, atau menggunakan batas minimum/maksimum lain?
- **Where it changes in code / app:**
  - **At runtime (no deployment needed):** Kaprodi edits **Pengaturan → Validasi** (`/pengaturan/validasi`), persisted in `prodi_setting` (`key = 'ewmp_sks_range'`).
  - **Default seed & fallback constants (if default itself should change):**
    - `src/backend/db/seed/seed-organisation.ts` (`ewmp_sks_range: { min: 12, max: 16 }`)
    - `src/backend/features/settings/queries/get-validation-settings.query.ts`
    - `src/backend/lkps/validation/run-entry-rules.ts` and `src/backend/lkps/validation/run-entry-rules-for-rows.ts`

### A-03 — Shared Graduation Counts Between Tables 2.B.4 and 2.B.5
- **Status:** Open (`[CONFIRM]`)
- **Current behaviour:** **Tabel 2.B.4 (Rata-rata Masa Tunggu Lulusan)** and **Tabel 2.B.5 (Kesesuaian Bidang Kerja Lulusan)** are entered together in a single **Data Lulusan** form per graduation year (`TS-2`, `TS-1`, `TS`), sharing one `Jumlah Lulusan`, one `Jumlah Terlacak`, and one verification status.
- **Question for Kaprodi:**
  > Apakah **Jumlah Lulusan** dan **Jumlah Lulusan yang Terlacak** per tahun lulus selalu **sama** antara Tabel 2.B.4 (Masa Tunggu) dan Tabel 2.B.5 (Kesesuaian Bidang Kerja), atau perlu dicatat secara terpisah?
- **Where it changes in code:**
  - `src/backend/db/tables/lulusan.table.ts` (schema migration if split)
  - `src/shared/schemas/kriteria-2/data-lulusan.schema.ts`
  - `src/frontend/features/kriteria-2/components/data-lulusan-form.component.tsx`
  - `src/backend/lkps/compilers/table-2b4-masa-tunggu-lulusan.compiler.ts` and `table-2b5-bidang-kerja-lulusan.compiler.ts`

### A-04 — One DTPR Owner per Publication / HKI (No Co-Author Links)
- **Status:** Open (`[CONFIRM]`)
- **Current behaviour:** Each **Publikasi (3.C.2)** and **HKI (3.C.3 / 4.C.3)** entry links to **one** DTPR (`dosen_id`). A co-authored publication or HKI involving multiple DTPR from Prodi SI is recorded once under one lead DTPR.
- **Question for Kaprodi:**
  > Jika satu publikasi atau HKI ditulis bersama oleh lebih dari satu DTPR Prodi SI, apakah cukup dicatat **satu kali atas nama satu DTPR**, atau apakah instrumen LAM INFOKOM mengharuskan pencatatan seluruh DTPR penulis (multi-penulis)?
- **Where it changes in code:**
  - `src/backend/db/tables/publikasi.table.ts` (`dosen_id`) and `src/backend/db/tables/hki.table.ts` (`dosen_id`) — would require join tables (`publikasi_dosen`, `hki_dosen`) plus updates to their schemas, forms, and compilers.

### A-05 — Default Reference Lists & Jabatan Struktural SKS Values
- **Status:** Open (`[CONFIRM]`) — editable at runtime without code change
- **Current behaviour:** 12 reference lists (67 options total, listed in `docs/PRD.md` §13.2), including default SKS manajemen for `jabatan_struktural`:
  - Rektor/Direktur Politeknik (`12`), Wakil Rektor/Dekan/Ketua Sekolah Tinggi/Direktur Akademi (`10`), Ketua Lembaga/Kepala UPT (`8`), Wakil Dekan/Ketua Jurusan/Kepala Pusat/Ketua Senat (`6`), Sekretaris Jurusan/Kepala Lab/Ketua PS (`4`), Sekretaris PS (`3`).
- **Question for Kaprodi:**
  > Mohon tinjau daftar pilihan referensi pada menu **Pengaturan → Daftar Referensi** (Sumber Dana, Penggunaan Dana, Jenis Tendik, Bentuk Pembelajaran, Sumber Rekognisi, Jenis Hibah, Jenis HKI, Jenis Pengembangan DTPR, Jenis Tata Kelola, Jenis Mitra, Peringkat Akreditasi, dan **default SKS Jabatan Struktural**). Apakah ada pilihan yang perlu ditambah, diubah labelnya, atau dinonaktifkan sesuai kebijakan FBTI / Unika Atma Jaya?
- **Where it changes in code / app:**
  - **At runtime (no deployment needed):** **Pengaturan → Daftar Referensi** (`/admin/referensi`).
  - **Default seed (for fresh installations):** `src/backend/db/seed/seed-reference-lists.ts`.

### A-06 — Application UI Language (Bahasa Indonesia)
- **Status:** Confirmed (baseline assumption)
- **Current behaviour:** All user-facing screens, validation messages, official table headers, and exports are in Bahasa Indonesia.
- **Question for Kaprodi:**
  > Apakah seluruh antarmuka dan pesan aplikasi tetap menggunakan Bahasa Indonesia (dengan istilah instrumen LAM INFOKOM apa adanya)?
- **Where it changes in code:** N/A (only confirmed for completeness; UI strings live across `src/shared/constants/*-labels.ts`, Zod schemas, rule messages, and frontend components).

### A-07 — Excel Export Format vs Official LAM INFOKOM Template
- **Status:** Open (`[CONFIRM]`)
- **Current behaviour:** Because no official LAM INFOKOM `.xlsx` template file was provided in the repository, the exporter builds a structured `.xlsx` workbook from scratch mirroring every table's printed layout, merged headers, column numbers, footers, and notes from the LAM INFOKOM APS 2.1 guide (Lampiran 4).
- **Question for Kaprodi:**
  > Apakah LAM INFOKOM menyediakan file template `.xlsx` resmi dengan struktur sel/sheet tetap yang wajib digunakan saat unggah, atau apakah file `.xlsx` hasil ekspor aplikasi ini (mengikuti tata letak Lampiran 4) sudah dapat digunakan langsung untuk penyusunan/salin-tempel LKPS?
- **Where it changes in code:**
  - `src/backend/lkps/render/build-lkps-workbook.ts`
  - `src/backend/lkps/render/write-table-sheet.ts`
  - (If a fixed official template `.xlsx` must be populated cell-by-cell, a template-based writer would be added under `src/backend/lkps/render/`.)

### A-08 — Table 2.A.1 Year Range (TS-3 to TS vs "5 Tahun Terakhir")
- **Status:** Open (`[CONFIRM]`)
- **Current behaviour:** **Tabel 2.A.1 (Data Mahasiswa)** covers **4 years (`TS-3`, `TS-2`, `TS-1`, `TS`)**, matching the columns printed in the instrument's table rather than the narrative mention of "5 tahun terakhir" (which would include `TS-4`).
- **Question for Kaprodi:**
  > Pada Tabel 2.A.1 (Data Mahasiswa), apakah rentang tahun yang diisi mengikuti **4 tahun sesuai kolom tabel cetak (`TS-3` s.d. `TS`)**, atau **5 tahun (`TS-4` s.d. `TS`)** sesuai narasi "5 tahun terakhir"?
- **Where it changes in code:**
  - `src/backend/features/period/lib/get-ts-years.ts` (add `TS-4` to `getTsYears` and `TsLabel` in `src/shared/types/period.type.ts`)
  - `src/backend/lkps/workflow/entity-registry.ts` (`mhs_data` `yearRange`) and `src/backend/lkps/compilers/table-2a1-data-mahasiswa.compiler.ts`

### A-09 — Table 2.B.4 Waiting-Time Footer Calculation (Weighted Average)
- **Status:** Open (`[CONFIRM]`)
- **Current behaviour:** The **Jumlah** footer for *Rata-rata Waktu Tunggu (Bulan)* in **Tabel 2.B.4** (and the matching dashboard indicator) computes the **weighted average by `Jumlah Lulusan yang Terlacak`**: `Σ(rataTunggu × terlacak) ÷ Σ(terlacak)` (2 decimals).
- **Question for Kaprodi:**
  > Pada baris **Jumlah** Tabel 2.B.4 kolom *Rata-rata Waktu Tunggu Lulusan (Bulan)*, apakah nilainya dihitung sebagai **rata-rata tertimbang berdasarkan Jumlah Terlacak**, atau rata-rata sederhana dari 3 tahun (`TS-2`, `TS-1`, `TS`), atau dibiarkan kosong?
- **Where it changes in code:**
  - `src/backend/lkps/compilers/helpers/weighted-average.ts`
  - `src/backend/lkps/compilers/table-2b4-masa-tunggu-lulusan.compiler.ts` (footer call)
  - `src/backend/features/dashboard/lib/compute-indicator-values.ts` (if dashboard formula should match)

### A-10 — Identitas Pengusul Footnotes 1–3 Wording *(from Phase 07 log)*
- **Status:** Open (`[CONFIRM A-10]`)
- **Current behaviour:** `identitas-pengusul.compiler.ts` prints reconstructed footnotes 1–3 (`Lampirkan salinan Surat Keputusan Pendirian Perguruan Tinggi / Pembukaan Program Studi / Akreditasi Program Studi terbaru`) because `docs/PRD.md` §8.1 referenced the instrument's Keterangan footnotes without quoting them verbatim.
- **Question for Kaprodi:**
  > Mohon cocokkan teks **Keterangan 1–3** di bagian bawah pratinjau/ekspor **Identitas Pengusul** dengan formulir resmi LAM INFOKOM APS 2.1. Apakah redaksinya sudah sesuai atau perlu disesuaikan kata per kata?
- **Where it changes in code:**
  - `src/backend/lkps/compilers/identitas-pengusul.compiler.ts` (`KETERANGAN_NOTES` array, lines 35–40)

---

## 2. Additional `[CONFIRM]` & Open Items from Phase Logs & Specs

### C-01 — Minor Table Title Punctuation Differences in PRD §8 *(from Phase 06 & 07 logs)*
- **Status:** Open
- **Current behaviour:** `lkps-table-registry.ts` uses the clean catalogue titles from `docs/PRD.md` §8.35 for all 31 tables (omitting the duplicated leading `"Tabel "` on §8.5/§8.10 and the trailing dot on `"Tabel 5.1."` / `"Tabel 6."` from headings §8.32/§8.34).
- **Question for Kaprodi:**
  > Saat meninjau pratinjau dan ekspor Excel, apakah judul 31 tabel (khususnya Tabel 1.A.1, 1.B, 5.1, dan 6) sudah sesuai dengan format judul resmi LAM INFOKOM?
- **Where it changes in code:**
  - `src/backend/lkps/registry/lkps-table-registry.ts` (single authoritative list of codes and titles)

### C-02 — Unika Atma Jaya Logo Usage Rules & Typeface *(from DESIGN §2, §14 DS-OI-01/DS-OI-02, PRD OI-05/OI-06)*
- **Status:** Open (`[CONFIRM]`) — palette is settled (canvas navy, DESIGN §13)
- **Current behaviour:** The app displays the trimmed Unika Atma Jaya wordmark (`public/logo-uaj.png` on light surfaces, `public/logo-uaj-on-dark.png` on the navy login panel), keeps the `"LK"` monogram in the sidebar rail, and uses `Source Sans 3` + `Source Code Pro`.
- **Question for Kaprodi:**
  > Apakah penggunaan logo Universitas Katolik Indonesia Atma Jaya (pada halaman login, header atas, dan halaman galat) serta jenis huruf saat ini sudah mendapatkan izin dan sesuai pedoman identitas visual FBTI/UAJ?
- **Where it changes in code:**
  - Logo assets & component: `public/logo-uaj.png`, `public/logo-uaj-on-dark.png`, `src/frontend/shared/components/layout/app-logo.component.tsx`, `src/frontend/shared/components/layout/app-sidebar.component.tsx`
  - Typeface: `app/layout.tsx` (`next/font` declarations) and `app/globals.css` (theme tokens)

### C-03 — Production Hosting & Evidence Access Strategy *(from PRD OI-01, TRD-OI-01, Phase 16 log)*
- **Status:** Open (High priority)
- **Current behaviour:** Running on `localhost:3000` with local disk storage (`STORAGE_DRIVER=local`, `./.data/uploads`). Because `localhost` URLs in a plain `.xlsx` export are unreachable for external assessors, the Export Centre (`/ekspor`) shows an informational notice recommending **Ekspor Lengkap + Bukti (.zip)** while running locally.
- **Question for Kaprodi / IT Fakultas:**
  > Di mana aplikasi ini akan di-hosting setelah UAT (server kampus / VM / cloud)? Jika di-hosting pada domain HTTPS kampus, apakah berkas bukti cukup disimpan di disk server dengan backup harian atau memerlukan object storage (S3/MinIO)?
- **Where it changes in code / config:**
  - Hosting URL: `.env` (`PUBLIC_BASE_URL`, `BETTER_AUTH_URL`) — automatically switches `Link Bukti` hyperlinks and enables `Secure` cookies when `https://`.
  - Optional S3 storage: add `src/backend/storage/create-s3-adapter.ts` and one branch in `src/backend/storage/get-storage.ts` (zero changes in feature code).

### C-04 — Manual Export Verification in Microsoft Excel & LibreOffice *(from Phase 16 log)*
- **Status:** Open (manual verification step)
- **Current behaviour:** Automated tests verify that ExcelJS generates and parses the full 36-sheet workbook and ZIP archive cleanly (`export-full.handler.test.ts`), but opening the exported `.xlsx` directly in Microsoft Excel and LibreOffice Calc could not be automated inside the agent environment.
- **Question for Kaprodi & Novriani (during UAT):**
  > Saat membuka berkas `.xlsx` hasil **Ekspor Lengkap** dan **Ekspor Lengkap + Bukti (.zip)** di Microsoft Excel (dan LibreOffice Calc bila tersedia), apakah seluruh sheet terbuka tanpa peringatan *repair*, header gabungan rapi, angka terbaca sebagai angka (bukan teks), dan tautan bukti dapat diklik?
- **Where it changes in code:**
  - `src/backend/lkps/render/write-table-sheet.ts` and `src/backend/lkps/render/build-lkps-workbook.ts`

### C-05 — Phase 19 Accreditation Scoring Weights *(from Phase 19 `[CONFIRM]`, PRD D-20)*
- **Status:** Open (blocks Phase 19 only — not required for Phase 18 UAT)
- **Current behaviour:** The dashboard shows only raw, uncoloured indicator values (PRD §11). Accreditation scoring is deferred to Phase 19.
- **Question for Kaprodi:**
  > Untuk fitur simulasi skor akreditasi di Phase 19, dokumen/matriks bobot penilaian APS 2.1 LAM INFOKOM versi mana yang menjadi acuan resmi untuk setiap kriteria/sub-kriteria?
- **Where it changes in code:**
  - New PRD section + new `compute-accreditation-score.ts` helper and dashboard card in Phase 19 (`docs/phase/phase-19-notifications-and-scoring.md`).

### C-06 — Phase 19 Email / Push Notification Delivery Channel *(from Phase 19 `[CONFIRM]`, PRD D-20)*
- **Status:** Open (blocks Phase 19 only — not required for Phase 18 UAT)
- **Current behaviour:** Notifications currently appear as live counts on the top-bar bell and sidebar badge (FR-17 AC1–AC2). Email and push delivery are deferred to Phase 19.
- **Question for Kaprodi / IT:**
  > Untuk pengiriman notifikasi otomatis di Phase 19 (saat entri diajukan ke Kaprodi atau dikembalikan ke pengisi data), saluran mana yang diinginkan: email SMTP kampus (Microsoft 365 / relay UAJ), layanan email eksternal, atau notifikasi push browser?
- **Where it changes in code:**
  - `docs/TRD.md` §2 (dependency), `.env.example`, and `src/backend/features/notifications/` in Phase 19.

---

## 3. Resolved `[CONFIRM]` Items (Traceability)

| Item | Origin | Resolution |
|---|---|---|
| `resolveJumlahMahasiswaTs` stub for Daftar PS ("Program studi ini") | Phase 07 log | **Resolved in Phase 09** — `src/backend/features/identitas/lib/resolve-jumlah-mahasiswa-ts.ts` now reads verified Tabel 2.A.1 `totalAktif` via `loadVerifiedMhsData`. |
| Brand primary palette (`[CONFIRM]` orange vs canvas navy) | DESIGN §13 (2026-11-17) | **Resolved** — canvas navy palette is authoritative (`app/globals.css`). |

---

## 4. Open Items Tracker (`OI-01` – `OI-06`, PRD §15)

| ID | Summary | Priority | Owner | Current State |
|---|---|---|---|---|
| OI-01 | Production hosting & URL vs ZIP evidence mode | High | Satriya / Kaprodi | Open — both plain `.xlsx` and `.zip` exports are shipped; ZIP is recommended while running locally (see `C-03`). |
| OI-02 | Thesis sprint timeline vs sidang schedule | High | Novriani / Dospem | Managed externally in Jira (D-15); Phases 00–17 complete, Phase 18 UAT kit ready. |
| OI-03 | Confirm assumptions `A-01`–`A-05`, `A-09` (and `A-07`, `A-08`, `A-10`) with Kaprodi | Medium | Novriani | Open — captured in §1 above for the UAT review meeting. |
| OI-04 | Map Novriani's Jira backlog & 2026-09-11 MVP PRD to this PRD's FR IDs | Medium | Novriani | Open — external Jira administrative task; FR IDs are mapped in `docs/UAT.md` and `docs/PRD.md` §16. |
| OI-05 | Official MyAtma colours, logo & font | Low | Satriya | Partially resolved (canvas navy palette settled; logo & font remain `C-02`). |
| OI-06 | Formal permission to use Unika Atma Jaya logo | Low | Kaprodi | Open — captured in `C-02` above. |

---

## 5. Kaprodi Decision Record (Fill During Review)

| ID | Kaprodi Decision / Answer | Follow-up Action Needed? | Date | Initials |
|---|---|---|---|---|
| A-01 | | ☐ Keep as built · ☐ Change | | |
| A-02 | | ☐ Keep 12–16 · ☐ Edit in `/pengaturan/validasi` | | |
| A-03 | | ☐ Keep shared · ☐ Split forms | | |
| A-04 | | ☐ Keep 1 DTPR · ☐ Add co-authors | | |
| A-05 | | ☐ Keep seeds · ☐ Edit in `/admin/referensi` | | |
| A-07 | | ☐ Export layout OK · ☐ Official template provided | | |
| A-08 | | ☐ Keep TS-3..TS · ☐ Extend to TS-4..TS | | |
| A-09 | | ☐ Keep weighted avg · ☐ Change formula | | |
| A-10 | | ☐ Footnotes OK · ☐ Text revision attached | | |
| C-01 | | ☐ Titles OK · ☐ Revise | | |
| C-02 | | ☐ Logo/font approved · ☐ Replace assets | | |
| C-03 | | ☐ Target host decided · ☐ Stay ZIP/local for now | | |
| C-04 | | ☐ Opens cleanly in Excel/Calc · ☐ Issue logged | | |
| C-05 | | ☐ Weights provided for Phase 19 · ☐ Deferred | | |
| C-06 | | ☐ Channel decided for Phase 19 · ☐ Deferred | | |
