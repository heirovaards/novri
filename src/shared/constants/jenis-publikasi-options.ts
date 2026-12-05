/**
 * Tabel 3.C.2's "Jenis Publikasi" (PRD §8.25), fixed by the instrument — `jenisPublikasiEnum`'s
 * seven codes paired with the full labels the form's `<Select>` shows (the compiled table prints
 * the bare code, per PRD §8.25's own "Jenis Publikasi (IB/I/S1,S2,S3,S4,T)" column heading).
 */
export const jenisPublikasiOptions = [
  { value: 'IB', label: 'IB — Internasional Bereputasi' },
  { value: 'I', label: 'I — Internasional tidak Bereputasi' },
  { value: 'S1', label: 'S1 — Jurnal Sinta 1' },
  { value: 'S2', label: 'S2 — Jurnal Sinta 2' },
  { value: 'S3', label: 'S3 — Jurnal Sinta 3' },
  { value: 'S4', label: 'S4 — Jurnal Sinta 4' },
  { value: 'T', label: 'T — Tidak Terakreditasi' },
] as const;
