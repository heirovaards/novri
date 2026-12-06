# Entity-Relationship Diagram — Sistem Informasi LKPS

Source of truth: `docs/TRD.md` §10 (Data Model). This diagram is generated from that section —
where the two disagree, `docs/TRD.md` wins (per `CLAUDE.md` §2).

## Legend: shared `workflowColumns` (TRD §10.1)

Every table tagged **[workflow]** below carries these columns in addition to the ones shown, so
they are not repeated on each entity:

```
prodi_id uuid, owner_dosen_id uuid (null = prodi-owned), status entry_status (draft/submitted/
verified/returned), return_note text, warning_notes jsonb, submitted_at timestamptz,
submitted_by text, verified_at timestamptz, verified_by text, self_verified boolean,
created_by text, updated_by text, created_at timestamptz, updated_at timestamptz,
row_version int, deleted_at timestamptz
```

A **[child]** table has no workflow columns of its own — it inherits its parent's workflow state.

## Diagram

```mermaid
erDiagram
    %% ===== 10.3 Core =====
    FAKULTAS {
        uuid id PK
        text kode UK
        text nama
    }
    PRODI {
        uuid id PK
        uuid fakultas_id FK
        text kode UK
        text nama
        text jenjang
    }
    ACADEMIC_YEAR {
        uuid id PK
        int start_year UK
        text label
    }
    LKPS_PERIOD {
        uuid id PK
        uuid prodi_id FK
        uuid ts_year_id FK
        text status
        text instrument_version
        text created_by FK
        text locked_by FK
        text reopened_by FK
        text reopen_reason
    }
    PERIOD_SNAPSHOT {
        uuid id PK
        uuid period_id FK
        int seq
        jsonb compiled
        uuid export_file_id FK
        text created_by FK
    }
    PERIOD_ATTACHMENT {
        uuid id PK
        uuid period_id FK
        text kind
        uuid file_id FK
        text created_by FK
    }
    PERIOD_TABLE_FLAG {
        uuid id PK
        uuid period_id FK
        text table_code
        boolean is_nihil
        text note
        text updated_by FK
    }
    REF_OPTION {
        uuid id PK
        uuid prodi_id FK "nullable: global option"
        text type
        text label
        int sort
        boolean active
        jsonb meta
    }
    PRODI_SETTING {
        uuid id PK
        uuid prodi_id FK
        text key
        jsonb value
        text updated_by FK
    }
    IMPORT_JOB {
        uuid id PK
        uuid prodi_id FK
        text entity
        jsonb payload
        text created_by FK
        timestamptz expires_at
    }

    FAKULTAS ||--o{ PRODI : has
    PRODI ||--o{ LKPS_PERIOD : has
    ACADEMIC_YEAR ||--o{ LKPS_PERIOD : "ts_year"
    LKPS_PERIOD ||--o{ PERIOD_SNAPSHOT : has
    LKPS_PERIOD ||--o{ PERIOD_ATTACHMENT : has
    LKPS_PERIOD ||--o{ PERIOD_TABLE_FLAG : has
    PRODI ||--o{ REF_OPTION : "scopes (nullable)"
    PRODI ||--o{ PRODI_SETTING : has
    PRODI ||--o{ IMPORT_JOB : has

    %% ===== 10.4 Access =====
    USER {
        text id PK
        text email UK
        boolean must_change_password
        text role "better-auth admin plugin"
        boolean banned
    }
    SESSION {
        text id PK
        text user_id FK
    }
    ACCOUNT {
        text id PK
        text user_id FK
    }
    VERIFICATION {
        text id PK
    }
    USER_ROLE {
        uuid id PK
        text user_id FK
        uuid prodi_id FK
        text role "admin_sistem/kaprodi/admin_prodi/dtpr/dosen"
    }
    USER_DOSEN {
        uuid id PK
        text user_id FK UK
        uuid dosen_id FK UK
    }

    USER ||--o{ SESSION : has
    USER ||--o{ ACCOUNT : has
    USER ||--o{ USER_ROLE : has
    PRODI ||--o{ USER_ROLE : scopes
    USER ||--|| USER_DOSEN : links
    PERIOD_SNAPSHOT }o--|| USER : "created_by"

    %% ===== 10.5 Master =====
    DOSEN {
        uuid id PK
        uuid prodi_id FK
        text nidn UK
        text nama
        text pendidikan_terakhir
        text jabatan_fungsional
        timestamptz archived_at
    }
    DOSEN_YEAR {
        uuid id PK
        uuid dosen_id FK
        uuid academic_year_id FK
        boolean is_dtpr
        uuid jabatan_struktural_id FK
    }
    MAHASISWA {
        uuid id PK
        uuid prodi_id FK
        text nim UK
        text nama
        uuid angkatan_year_id FK
        text jalur
        boolean is_afirmasi
        boolean is_kebutuhan_khusus
        text status
        timestamptz archived_at
    }
    MITRA {
        uuid id PK
        uuid prodi_id FK
        text nama UK
        uuid jenis_id FK
        text negara
        timestamptz archived_at
    }
    MATA_KULIAH {
        uuid id PK
        uuid prodi_id FK
        text kode UK
        text nama
        int sks
        int semester
        timestamptz archived_at
    }
    MK_DOSEN {
        uuid id PK
        uuid mata_kuliah_id FK
        uuid dosen_id FK
    }
    PROFIL_LULUSAN {
        uuid id PK
        uuid prodi_id FK
        text kode UK
        text deskripsi
        int sort
        timestamptz archived_at
    }
    CPL {
        uuid id PK
        uuid prodi_id FK
        text kode UK
        text deskripsi
        int sort
        timestamptz archived_at
    }
    CPMK {
        uuid id PK
        uuid cpl_id FK
        text kode UK
        text deskripsi
    }
    MK_PL {
        uuid id PK
        uuid mata_kuliah_id FK
        uuid profil_lulusan_id FK
    }
    CPL_PL {
        uuid id PK
        uuid cpl_id FK
        uuid profil_lulusan_id FK
    }
    CPMK_MK {
        uuid id PK
        uuid cpmk_id FK
        uuid mata_kuliah_id FK
    }

    PRODI ||--o{ DOSEN : has
    DOSEN ||--o{ DOSEN_YEAR : has
    ACADEMIC_YEAR ||--o{ DOSEN_YEAR : scopes
    REF_OPTION |o--o{ DOSEN_YEAR : "jabatan_struktural (optional)"
    PRODI ||--o{ MAHASISWA : has
    ACADEMIC_YEAR ||--o{ MAHASISWA : "angkatan"
    PRODI ||--o{ MITRA : has
    REF_OPTION ||--o{ MITRA : "jenis"
    PRODI ||--o{ MATA_KULIAH : has
    MATA_KULIAH ||--o{ MK_DOSEN : "pengampu"
    DOSEN ||--o{ MK_DOSEN : teaches
    PRODI ||--o{ PROFIL_LULUSAN : has
    PRODI ||--o{ CPL : has
    CPL ||--o{ CPMK : has
    MATA_KULIAH ||--o{ MK_PL : maps
    PROFIL_LULUSAN ||--o{ MK_PL : maps
    CPL ||--o{ CPL_PL : maps
    PROFIL_LULUSAN ||--o{ CPL_PL : maps
    CPMK ||--o{ CPMK_MK : maps
    MATA_KULIAH ||--o{ CPMK_MK : maps

    %% ===== 10.6 Identitas [workflow] =====
    IDENTITAS_PENGUSUL {
        uuid id PK
        uuid period_id FK "[workflow]"
        uuid peringkat_id FK
    }
    UPPS_PROGRAM {
        uuid id PK
        uuid period_id FK "[workflow]"
        uuid peringkat_id FK
        boolean is_self
        int jumlah_mahasiswa_ts
    }
    TIM_PENYUSUN {
        uuid id PK
        uuid period_id FK "[workflow]"
        uuid dosen_id FK "nullable"
    }

    LKPS_PERIOD ||--|| IDENTITAS_PENGUSUL : has
    REF_OPTION ||--o{ IDENTITAS_PENGUSUL : "peringkat"
    LKPS_PERIOD ||--o{ UPPS_PROGRAM : has
    LKPS_PERIOD ||--o{ TIM_PENYUSUN : has
    DOSEN |o--o{ TIM_PENYUSUN : "optional member"

    %% ===== 10.7 Criterion 1 [workflow unless marked child] =====
    PIMPINAN_UNIT {
        uuid id PK
        uuid period_id FK "[workflow]"
        uuid dosen_id FK "nullable"
    }
    DANA {
        uuid id PK
        text kind "[workflow]"
        uuid kategori_id FK "nullable"
        text label_custom
    }
    DANA_TAHUN {
        uuid id PK
        uuid dana_id FK "[child]"
        uuid academic_year_id FK
        bigint amount_rp
    }
    EWMP {
        uuid id PK
        uuid dosen_id FK "[workflow]"
        uuid academic_year_id FK
    }
    TENDIK_KUALIFIKASI {
        uuid id PK
        uuid academic_year_id FK "[workflow]"
        uuid jenis_id FK
    }
    SPMI_UNIT {
        uuid id PK
        uuid period_id FK "[workflow]"
        text level
        text level_custom
    }

    LKPS_PERIOD ||--o{ PIMPINAN_UNIT : has
    DOSEN |o--o{ PIMPINAN_UNIT : "optional head"
    REF_OPTION |o--o{ DANA : kategori
    DANA ||--o{ DANA_TAHUN : "per year"
    ACADEMIC_YEAR ||--o{ DANA_TAHUN : scopes
    DOSEN ||--o{ EWMP : "owner (self)"
    ACADEMIC_YEAR ||--o{ EWMP : scopes
    ACADEMIC_YEAR ||--o{ TENDIK_KUALIFIKASI : scopes
    REF_OPTION ||--o{ TENDIK_KUALIFIKASI : jenis
    LKPS_PERIOD ||--o{ SPMI_UNIT : has

    %% ===== 10.8 Criterion 2 [workflow unless marked child] =====
    MHS_DATA {
        uuid id PK
        uuid academic_year_id FK "[workflow]"
    }
    MHS_ASAL {
        uuid id PK
        text kategori "[workflow]"
        text rincian
    }
    MHS_ASAL_TAHUN {
        uuid id PK
        uuid mhs_asal_id FK "[child]"
        uuid academic_year_id FK
        int jumlah
    }
    MHS_KONDISI {
        uuid id PK
        uuid period_id FK "[workflow]"
        uuid cohort_year_id FK
    }
    KURIKULUM_PEMETAAN {
        uuid id PK
        uuid period_id FK "[workflow, type M, no domain fields]"
    }
    LULUSAN {
        uuid id PK
        uuid academic_year_id FK "[workflow]"
        int jumlah_lulusan
        int jumlah_terlacak
        numeric rata_tunggu_bulan
        int infokom
        int non_infokom
    }
    KEPUASAN_SURVEY {
        uuid id PK
        uuid academic_year_id FK "[workflow]"
        int jumlah_responden
    }
    KEPUASAN_ITEM {
        uuid id PK
        uuid survey_id FK "[child]"
        text kemampuan
        numeric pct_sangat_baik
        numeric pct_baik
        numeric pct_cukup
        numeric pct_kurang
        text rencana_tindak_lanjut
    }
    FLEKSIBILITAS {
        uuid id PK
        uuid bentuk_id FK "nullable [workflow]"
        text label_custom
    }
    FLEKSIBILITAS_TAHUN {
        uuid id PK
        uuid fleksibilitas_id FK "[child]"
        uuid academic_year_id FK
        int jumlah
    }
    REKOGNISI {
        uuid id PK
        uuid sumber_id FK "nullable [workflow]"
        text sumber_custom
        text jenis_pengakuan
    }
    REKOGNISI_TAHUN {
        uuid id PK
        uuid rekognisi_id FK "[child]"
        uuid academic_year_id FK
        int jumlah
    }

    ACADEMIC_YEAR ||--o{ MHS_DATA : scopes
    MHS_ASAL ||--o{ MHS_ASAL_TAHUN : "per year"
    ACADEMIC_YEAR ||--o{ MHS_ASAL_TAHUN : scopes
    LKPS_PERIOD ||--o{ MHS_KONDISI : has
    ACADEMIC_YEAR ||--o{ MHS_KONDISI : "cohort_year"
    LKPS_PERIOD ||--|| KURIKULUM_PEMETAAN : has
    ACADEMIC_YEAR ||--o{ LULUSAN : "graduation year"
    ACADEMIC_YEAR ||--o{ KEPUASAN_SURVEY : "TS"
    KEPUASAN_SURVEY ||--o{ KEPUASAN_ITEM : has
    REF_OPTION |o--o{ FLEKSIBILITAS : bentuk
    FLEKSIBILITAS ||--o{ FLEKSIBILITAS_TAHUN : "per year"
    ACADEMIC_YEAR ||--o{ FLEKSIBILITAS_TAHUN : scopes
    REF_OPTION |o--o{ REKOGNISI : sumber
    REKOGNISI ||--o{ REKOGNISI_TAHUN : "per year"
    ACADEMIC_YEAR ||--o{ REKOGNISI_TAHUN : scopes

    %% ===== 10.9 Criteria 3-6 [workflow unless marked child] =====
    PRASARANA {
        uuid id PK
        text nama "[workflow]"
        int daya_tampung
        numeric luas_m2
        text kepemilikan
        text lisensi
        boolean use_penelitian
        boolean use_pkm
        boolean use_pendidikan
    }
    TRIDHARMA {
        uuid id PK
        text kind "penelitian/pkm [workflow]"
        text judul
        uuid jenis_hibah_id FK
        text sumber_lingkup
        int durasi_tahun
    }
    TRIDHARMA_DOSEN {
        uuid id PK
        uuid tridharma_id FK "[child]"
        uuid dosen_id FK
        text peran "ketua/anggota"
    }
    TRIDHARMA_MAHASISWA {
        uuid id PK
        uuid tridharma_id FK "[child]"
        uuid mahasiswa_id FK
    }
    TRIDHARMA_DANA {
        uuid id PK
        uuid tridharma_id FK "[child]"
        uuid academic_year_id FK
        bigint amount_rp
    }
    PENGEMBANGAN_DTPR {
        uuid id PK
        uuid dosen_id FK "owner (self) [workflow]"
        uuid jenis_id FK
        uuid academic_year_id FK
        text keterangan
    }
    KERJASAMA {
        uuid id PK
        text kind "[workflow]"
        text judul
        uuid mitra_id FK
        text sumber_lingkup
        int durasi_tahun
    }
    KERJASAMA_DANA {
        uuid id PK
        uuid kerjasama_id FK "[child]"
        uuid academic_year_id FK
        bigint amount_rp
    }
    PUBLIKASI {
        uuid id PK
        uuid dosen_id FK "owner (self) [workflow]"
        text judul
        text jenis
        uuid academic_year_id FK
        uuid tridharma_id FK "nullable"
        text url_doi
    }
    DISEMINASI {
        uuid id PK
        uuid tridharma_id FK "[workflow, owner = Ketua of the PkM]"
        text lingkup
        uuid academic_year_id FK
        text bentuk
    }
    HKI {
        uuid id PK
        text kind "[workflow]"
        text judul
        uuid jenis_id FK
        uuid dosen_id FK "owner (self)"
        uuid academic_year_id FK
        uuid tridharma_id FK "nullable"
    }
    TATA_KELOLA {
        uuid id PK
        uuid period_id FK "[workflow]"
        uuid jenis_id FK "nullable"
        text jenis_custom
        text nama_sistem
        text akses
        text unit_pengelola
    }
    VISI_MISI {
        uuid id PK
        uuid period_id FK "[workflow]"
        text visi_pt
        text visi_upps
        text visi_keilmuan_ps
        text misi_pt
        text misi_upps
    }

    PRODI ||--o{ PRASARANA : has
    REF_OPTION ||--o{ TRIDHARMA : jenis_hibah
    TRIDHARMA ||--o{ TRIDHARMA_DOSEN : has
    DOSEN ||--o{ TRIDHARMA_DOSEN : "ketua/anggota"
    TRIDHARMA ||--o{ TRIDHARMA_MAHASISWA : involves
    MAHASISWA ||--o{ TRIDHARMA_MAHASISWA : involves
    TRIDHARMA ||--o{ TRIDHARMA_DANA : "per year"
    ACADEMIC_YEAR ||--o{ TRIDHARMA_DANA : scopes
    DOSEN ||--o{ PENGEMBANGAN_DTPR : "owner (self)"
    REF_OPTION ||--o{ PENGEMBANGAN_DTPR : jenis
    ACADEMIC_YEAR ||--o{ PENGEMBANGAN_DTPR : scopes
    MITRA ||--o{ KERJASAMA : with
    KERJASAMA ||--o{ KERJASAMA_DANA : "per year"
    ACADEMIC_YEAR ||--o{ KERJASAMA_DANA : scopes
    DOSEN ||--o{ PUBLIKASI : "owner (self)"
    ACADEMIC_YEAR ||--o{ PUBLIKASI : scopes
    TRIDHARMA |o--o{ PUBLIKASI : "optional source"
    TRIDHARMA ||--o{ DISEMINASI : "of (kind=pkm)"
    ACADEMIC_YEAR ||--o{ DISEMINASI : scopes
    DOSEN ||--o{ HKI : "owner (self)"
    REF_OPTION ||--o{ HKI : jenis
    ACADEMIC_YEAR ||--o{ HKI : scopes
    TRIDHARMA |o--o{ HKI : "optional source"
    LKPS_PERIOD ||--o{ TATA_KELOLA : has
    REF_OPTION |o--o{ TATA_KELOLA : jenis
    LKPS_PERIOD ||--|| VISI_MISI : has

    %% ===== 10.10 Files and audit =====
    FILE {
        uuid id PK
        uuid prodi_id FK
        text storage_key
        text original_name
        text mime
        int size_bytes
        text sha256
        text uploaded_by FK
    }
    EVIDENCE_LINK {
        uuid id PK
        uuid file_id FK
        text entity_type
        uuid entity_id
        text slot "default: bukti"
        text created_by FK
    }
    AUDIT_LOG {
        bigint id PK
        timestamptz at
        text actor_user_id FK "nullable"
        text action
        text entity_type
        text entity_id
        text parent_entity_type
        text parent_entity_id
        uuid prodi_id "nullable"
        jsonb before
        jsonb after
        jsonb meta
    }

    PRODI ||--o{ FILE : has
    USER ||--o{ FILE : uploads
    FILE ||--o{ EVIDENCE_LINK : "linked to entries (entity_type/entity_id, polymorphic)"
    USER |o--o{ AUDIT_LOG : "actor (nullable for system events)"
```

`VERIFICATION` has no relationship edges on this diagram — TRD §10.4 only says it is "generated by
Better Auth" without documenting its columns or links, unlike every other table here, which all
trace to an explicit TRD line.

Polymorphic links (not drawable as a normal FK): `EVIDENCE_LINK.entity_type` +
`EVIDENCE_LINK.entity_id` point at any workflow entity's row, and `AUDIT_LOG.entity_type` +
`AUDIT_LOG.entity_id` (plus `parent_entity_type`/`parent_entity_id`) do the same for every
business table's writes. These are not foreign keys in the database (TRD §10.1) and are shown in
the legend above rather than as edges.
