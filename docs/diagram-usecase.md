# Use Case Diagram — Sistem Informasi LKPS

Source of truth: `docs/PRD.md` §3 (Users & Roles, including §3.2 permission matrix) and §6
(Functional Requirements, FR-01–FR-17). Mermaid has no native use-case diagram type, so this uses
its flowchart syntax as the standard workaround: one subgraph per actor, rounded nodes for use
cases, solid edges for direct association, dashed edges labelled `<<include>>`/`<<extend>>` for
the dependencies PRD's own prose already states.

Two use cases (marked **Phase 19**) are in scope per D-20 (`docs/PRD.md` §5) but not yet built —
see `docs/phase/phase-19-notifications-and-scoring.md`. Every other use case here is built
(Phases 00–15 done; Phases 16–18 todo but already specified in PRD §6, same as the rest of this
diagram covers specified behaviour regardless of build order).

## Diagram

```mermaid
flowchart LR
    AdminSistem(["Admin Sistem"])
    Kaprodi(["Kaprodi"])
    AdminProdi(["Admin Prodi"])
    DTPR(["DTPR"])
    Dosen(["Dosen"])

    subgraph UC_AUTH ["Autentikasi & Akun (FR-01, FR-02)"]
        Login(("Login"))
        GantiSandi(("Ganti Kata Sandi"))
        KelolaAkun(("Kelola Akun Pengguna"))
    end

    subgraph UC_PERIOD ["Periode (FR-03)"]
        BuatPeriode(("Buat Periode LKPS"))
        LihatPeriode(("Lihat Daftar Periode"))
    end

    subgraph UC_MASTER ["Data Master & Impor (FR-04, FR-05)"]
        KelolaMaster(("Kelola Data Master"))
        ImporData(("Impor Data Dosen/Mahasiswa"))
    end

    subgraph UC_REF ["Referensi & Pengaturan (FR-06)"]
        KelolaReferensi(("Kelola Daftar Referensi"))
        AturValidasi(("Atur Pengaturan Validasi"))
    end

    subgraph UC_ENTRY ["Identitas & Entri Data (FR-07, FR-08)"]
        EntriSemua(("Entri Data - Semua Tabel"))
        EntriDTPR(("Entri Data Tabel DTPR Milik Sendiri"))
        EditKurikulum(("Edit Pemetaan Kurikulum Mata Kuliah Sendiri"))
        TandaiNihil(("Tandai Tabel Nihil"))
        AjukanEntri(("Ajukan Entri"))
        SimpanDraf(("Simpan Draf"))
    end

    subgraph UC_VALIDATE ["Validasi (FR-11)"]
        ValidasiEntri(("Validasi Entri"))
        PeriksaSemua(("Periksa Semua Validasi"))
    end

    subgraph UC_EVIDENCE ["Bukti (FR-10)"]
        UnggahBukti(("Unggah Berkas Bukti"))
        LihatPustaka(("Lihat Pustaka Bukti"))
    end

    subgraph UC_VERIFY ["Verifikasi (FR-09)"]
        TinjauEntri(("Tinjau Entri Diajukan"))
        VerifikasiEntri(("Verifikasi Entri"))
        KembalikanEntri(("Kembalikan Entri dengan Catatan"))
    end

    subgraph UC_PREVIEW ["Pratinjau & Ekspor (FR-12, FR-13)"]
        LihatPratinjau(("Lihat Pratinjau Tabel Resmi"))
        EksporLKPS(("Ekspor LKPS ke Excel"))
    end

    subgraph UC_DASH ["Dashboard & Notifikasi (FR-14, FR-17)"]
        LihatDashboardLengkap(("Lihat Dashboard Lengkap"))
        LihatTugasSaya(("Lihat Tugas Saya"))
        LihatNotifikasi(("Lihat Notifikasi Lonceng"))
        TerimaEmailPush(("Terima Notifikasi Email/Push")):::phase19
    end

    subgraph UC_SUBMIT ["Pengajuan & Penguncian (FR-15)"]
        AjukanKunci(("Ajukan & Kunci LKPS"))
        BukaKembali(("Buka Kembali Periode Terkunci"))
    end

    subgraph UC_AUDIT ["Audit (FR-16)"]
        LihatAudit(("Lihat Log Audit"))
        LihatRiwayat(("Lihat Riwayat Entri"))
    end

    subgraph UC_SCORE ["Skor Akreditasi (FR-11 §11, D-20)"]
        LihatSkor(("Lihat Skor Akreditasi Dashboard")):::phase19
    end

    %% Admin Sistem
    AdminSistem --- Login
    AdminSistem --- GantiSandi
    AdminSistem --- KelolaAkun
    AdminSistem --- KelolaReferensi
    AdminSistem --- BukaKembali
    AdminSistem --- LihatAudit

    %% Kaprodi
    Kaprodi --- Login
    Kaprodi --- GantiSandi
    Kaprodi --- BuatPeriode
    Kaprodi --- LihatPeriode
    Kaprodi --- KelolaMaster
    Kaprodi --- ImporData
    Kaprodi --- KelolaReferensi
    Kaprodi --- AturValidasi
    Kaprodi --- EntriSemua
    Kaprodi --- EntriDTPR
    Kaprodi --- EditKurikulum
    Kaprodi --- TandaiNihil
    Kaprodi --- TinjauEntri
    Kaprodi --- VerifikasiEntri
    Kaprodi --- KembalikanEntri
    Kaprodi --- LihatPratinjau
    Kaprodi --- EksporLKPS
    Kaprodi --- LihatDashboardLengkap
    Kaprodi --- LihatTugasSaya
    Kaprodi --- AjukanKunci
    Kaprodi --- LihatAudit
    Kaprodi --- LihatSkor
    Kaprodi --- PeriksaSemua
    Kaprodi --- LihatRiwayat

    %% Admin Prodi
    AdminProdi --- Login
    AdminProdi --- GantiSandi
    AdminProdi --- LihatPeriode
    AdminProdi --- KelolaMaster
    AdminProdi --- ImporData
    AdminProdi --- EntriSemua
    AdminProdi --- EntriDTPR
    AdminProdi --- EditKurikulum
    AdminProdi --- TandaiNihil
    AdminProdi --- LihatPratinjau
    AdminProdi --- EksporLKPS
    AdminProdi --- LihatDashboardLengkap
    AdminProdi --- LihatTugasSaya
    AdminProdi --- LihatSkor
    AdminProdi --- PeriksaSemua
    AdminProdi --- LihatRiwayat

    %% DTPR
    DTPR --- Login
    DTPR --- GantiSandi
    DTPR --- EntriDTPR
    DTPR --- LihatTugasSaya
    DTPR --- LihatNotifikasi
    DTPR --- PeriksaSemua
    DTPR --- LihatRiwayat
    DTPR --- LihatPustaka

    %% Dosen
    Dosen --- Login
    Dosen --- GantiSandi
    Dosen --- EditKurikulum
    Dosen --- LihatTugasSaya
    Dosen --- LihatNotifikasi
    Dosen --- PeriksaSemua
    Dosen --- LihatRiwayat
    Dosen --- LihatPustaka

    %% Shared evidence/validation association (whoever can enter data)
    Kaprodi --- LihatPustaka
    AdminProdi --- LihatPustaka
    EntriSemua --- SimpanDraf
    EntriDTPR --- SimpanDraf
    EntriSemua --- AjukanEntri
    EntriDTPR --- AjukanEntri
    EditKurikulum -.->|"<<extend>>: cell toggle, FR-08.6"| AjukanEntri

    %% include/extend relationships from PRD prose
    AjukanEntri -.->|"<<include>>: FR-08.7"| ValidasiEntri
    PeriksaSemua -.->|"<<include>>: FR-11.4"| ValidasiEntri
    AjukanEntri -.->|"<<extend>>: evidence-required table, FR-10.1"| UnggahBukti
    TinjauEntri -.->|"<<include>>: FR-09.2 detail panel"| LihatRiwayat
    VerifikasiEntri -.->|"<<extend>>: Kaprodi self-submit, FR-09/D-12"| AjukanEntri
    AjukanKunci -.->|"<<include>>: FR-15.3 compiles all tables"| LihatPratinjau
    EksporLKPS -.->|"<<include>>: FR-13.7 same compiled model"| LihatPratinjau
    LihatDashboardLengkap -.->|"<<include>>: FR-14.1"| LihatNotifikasi
    LihatTugasSaya -.->|"<<include>>: FR-14.2"| LihatNotifikasi
    LihatNotifikasi -.->|"<<extend>>: Phase 19, D-20"| TerimaEmailPush
    LihatDashboardLengkap -.->|"<<extend>>: Phase 19, D-20"| LihatSkor

    classDef phase19 stroke-dasharray: 5 5
```

## Notes not drawable as edges

- **Ownership scoping is gone** (PRD §5 D-21): "Entri Data Tabel DTPR Milik Sendiri" is the same use
  case for every role, and every role sees every row and may pick any Dosen as the owner
  (FR-09.6). `owner_dosen_id` still records who owns a row; it no longer restricts who may read or
  write it.
- **Admin Sistem reaches LKPS data too** under PRD §5 D-21, which granted the universal input,
  preview, export and dashboard capabilities to all five roles; the `UC_ENTRY`/`UC_PREVIEW`/`UC_DASH`
  subgraphs draw the roles that use them in practice, not an access boundary.
- **"Lihat Dashboard Lengkap" and "Lihat Tugas Saya"** are no longer mutually exclusive: D-21 left
  only `dashboard.full`, so every role gets the full dashboard, and anyone linked to a Dosen also
  gets their own task list on the same page (FR-14.2) — shown here as both associations existing,
  not as a third combined use case.
- **"Lihat Pustaka Bukti" is not scoped by role** since D-21 left only `evidence.view_all`: every
  role sees every file of the prodi. One use case for every actor.
- **"Unggah Berkas Bukti" has no direct actor association** — it is only reachable as an
  `<<extend>>` of "Ajukan Entri" (FR-10.1: required only for evidence-required tables), the same
  UML convention "Validasi Entri" already follows as an `<<include>>`.
