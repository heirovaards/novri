# Activity Diagram — Siklus Hidup Entri (Entry Workflow)

Source of truth: `docs/PRD.md` §7.1 (state machine table) and §7.2 (surrounding rules), plus
FR-08.7, FR-08.9, FR-09, FR-11.1–FR-11.2 for the actions around each transition. This is drawn as
an actual UML-style activity diagram (actions and decisions, swimlaned by actor), not a restatement
of the state table — Mermaid has no native swimlane-activity notation, so one `subgraph` per actor
is used as the standard workaround, same reasoning as the use-case diagram.

Covers one entry's full lifecycle for the common input types (E/D/Y/S). The Type M curriculum
mapping's own variant (PRD §7.2.6) is called out as a side note below, not folded into the main
flow, since it has no `saveEntry` step at all (TRD's `entry_workflow_engine` chapter: a mapping
cell toggle is an insert/delete of a join row, not a save).

## Diagram

```mermaid
flowchart TD
    Start(["Mulai"])

    subgraph LANE_OWNER ["Pemilik Entri (DTPR / Dosen / siapa pun yang membuat entri)"]
        IsiData["Isi Data Entri"]
        DecSimpanApa{"Simpan sebagai apa?"}
        SimpanDraf["Simpan Draf"]
        StatusDraf(["Status: Draf"])
        LihatCatatanKembali["Lihat Catatan Pengembalian"]
        PerbaikiData["Perbaiki Data"]
    end

    subgraph LANE_ADMINPRODI ["Admin Prodi (saat entri atas nama DTPR, FR-09.6)"]
        PilihPemilik["Pilih Dosen Pemilik (DTPR)"]
    end

    subgraph LANE_SYSTEM ["Sistem (otomatis)"]
        JalankanValidasi["Jalankan Validasi (FR-08.7, FR-11)"]
        DecAdaGalat{"Ada galat atau\nbukti wajib kosong?"}
        DecAdaPeringatan{"Ada peringatan\ntanpa catatan?"}
        DecRoleKaprodi{"Aktor berperan Kaprodi?"}
        SetSubmitted(["Status: Diajukan"])
        SetVerifiedSelf(["Status: Terverifikasi (self_verified, D-12)"])
        TampilkanGalat["Tampilkan Galat, Blokir Ajukan"]
    end

    subgraph LANE_OWNER2 ["Pemilik Entri / Admin Prodi"]
        IsiCatatanPeringatan["Isi Catatan Peringatan (≥5 karakter, FR-11.1)"]
    end

    subgraph LANE_KAPRODI ["Kaprodi"]
        EntriMasukAntrian["Entri Masuk /verifikasi (FR-09.1)"]
        TinjauEntri["Tinjau Entri: Lihat Field, Bukti, Riwayat (FR-09.2)"]
        DecSetuju{"Setuju?"}
        Verifikasi["Verifikasi (FR-09.3)"]
        TulisCatatanKembali["Tulis Catatan Pengembalian\n(≥10 karakter, FR-09.3)"]
        SetVerified(["Status: Terverifikasi"])
        SetReturned(["Status: Dikembalikan"])
    end

    EndVerified(["Selesai: masuk tabel resmi & ekspor"])
    EndDraft(["Selesai: tersimpan, belum diajukan"])

    Start --> DecActor{"Siapa aktornya?"}
    DecActor -->|"Admin Prodi mengisi\natas nama DTPR"| PilihPemilik
    DecActor -->|"Pemilik sendiri\n/ Kaprodi"| IsiData
    PilihPemilik --> IsiData

    IsiData --> DecSimpanApa
    DecSimpanApa -->|"Simpan Draf"| SimpanDraf
    SimpanDraf --> StatusDraf --> EndDraft

    DecSimpanApa -->|"Ajukan"| JalankanValidasi
    JalankanValidasi --> DecAdaGalat
    DecAdaGalat -->|"Ya"| TampilkanGalat --> IsiData
    DecAdaGalat -->|"Tidak"| DecAdaPeringatan
    DecAdaPeringatan -->|"Ya"| IsiCatatanPeringatan --> JalankanValidasi
    DecAdaPeringatan -->|"Tidak"| DecRoleKaprodi
    DecRoleKaprodi -->|"Ya (D-12)"| SetVerifiedSelf --> EndVerified
    DecRoleKaprodi -->|"Tidak"| SetSubmitted --> EntriMasukAntrian

    EntriMasukAntrian --> TinjauEntri --> DecSetuju
    DecSetuju -->|"Ya"| Verifikasi --> SetVerified --> EndVerified
    DecSetuju -->|"Tidak"| TulisCatatanKembali --> SetReturned --> LihatCatatanKembali
    LihatCatatanKembali --> PerbaikiData --> IsiData
```

## Rules not drawn as flow

PRD §7.2's remaining rules, shown as prose rather than forced into the diagram above, the same
way the ERD's own polymorphic-link note sits below its diagram instead of inside it:

1. **Editing a verified entry** (D-11): any edit on a `verified` entry sets it back to
   `submitted` and it leaves exports/previews until re-verified — a loop back into
   `JalankanValidasi` from `EndVerified`, triggered by a new "Isi Data Entri" action on an
   already-verified row, with the confirmation text PRD §7.1 specifies.
2. **Delete** (`draft`/`returned`: owner, Admin Prodi, Kaprodi; `submitted`/`verified`: Admin
   Prodi, Kaprodi only) is a parallel terminal action from any status, not shown as a lane step —
   it is a soft delete (PRD §7.2.3) and blocked while another entry links to this one
   (PRD §7.2.4).
3. **Concurrency** (PRD §7.2.5): any `SimpanDraf`/`Verifikasi`/`TulisCatatanKembali` step can fail
   with "Data telah diubah oleh pengguna lain" if the row's `row_version` moved since it was
   opened — a cross-cutting guard on every write step, not its own node.
4. **Type M (curriculum mapping) variant** (PRD §7.2.6): a mapping cell toggle has no "Isi Data
   Entri" / "Simpan Draf" step at all — it is a direct insert-or-delete of a join row. Its own
   status rule: toggling sets `returned`→`draft`, keeps `draft`, and sets `submitted`/`verified`
   back to `submitted` (or keeps `verified` only when the actor is Kaprodi) — the same
   `DecRoleKaprodi` idea as the main flow, applied per toggle instead of per "Ajukan".
