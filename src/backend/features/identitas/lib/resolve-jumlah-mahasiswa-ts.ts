/**
 * "Jumlah Mahasiswa saat TS" for the Daftar PS row flagged "Program studi ini".
 *
 * PRD §8.2 derives it from Tabel 2.A.1 — the total Mahasiswa Aktif at TS — and marks it read-only
 * on the form, so the server computes it rather than trusting whatever the client sent. The
 * assumption is isolated here (CLAUDE.md §7.9): Tabel 2.A.1 does not exist before Phase 09, and
 * this is the one function that phase edits. Until then the derived value is genuinely unknown,
 * so it is `null` — the form shows "—" with the hint "Diisi otomatis dari Tabel 2.A.1", and V-01
 * refuses to let the flagged row be submitted while the number is missing.
 */
export function resolveJumlahMahasiswaTs(): Promise<number | null> {
  return Promise.resolve(null);
}
