/**
 * Pages that TRD §5 specifies but that are not built yet, keyed by URL.
 *
 * The catch-all route uses this to tell "planned, not built yet" apart from a genuine 404.
 * Delete a page's entry in the phase that builds it — its real `page.tsx` takes precedence over
 * the catch-all either way, so a stale entry is invisible rather than harmful, but leaving one
 * behind makes this list lie about what is finished.
 */
export type PlannedPage = { title: string; group: string; phase: number; sprint: string };

export const plannedPages: Record<string, PlannedPage> = {
  '/kriteria-4/sarana-pkm': { title: 'Tabel 4.A.1 Sarana PkM', group: '4. Relevansi PkM', phase: 13, sprint: 'S4' },
  '/kriteria-4/pkm': { title: 'Tabel 4.A.2 PkM', group: '4. Relevansi PkM', phase: 13, sprint: 'S4' },
  '/kriteria-4/kerjasama-pkm': { title: 'Tabel 4.C.1 Kerjasama PkM', group: '4. Relevansi PkM', phase: 13, sprint: 'S4' },
  '/kriteria-4/diseminasi-pkm': { title: 'Tabel 4.C.2 Diseminasi PkM', group: '4. Relevansi PkM', phase: 13, sprint: 'S4' },
  '/kriteria-4/hki-pkm': { title: 'Tabel 4.C.3 HKI PkM', group: '4. Relevansi PkM', phase: 13, sprint: 'S4' },
  '/kriteria-4/pratinjau': { title: 'Pratinjau Kriteria 4', group: '4. Relevansi PkM', phase: 13, sprint: 'S4' },

  '/kriteria-5/tata-kelola': { title: 'Tabel 5.1 Tata Kelola', group: '5. Akuntabilitas', phase: 14, sprint: 'S5' },
  '/kriteria-5/sarana-pendidikan': { title: 'Tabel 5.2 Sarana Pendidikan', group: '5. Akuntabilitas', phase: 14, sprint: 'S5' },
  '/kriteria-5/pratinjau': { title: 'Pratinjau Kriteria 5', group: '5. Akuntabilitas', phase: 14, sprint: 'S5' },

  '/kriteria-6/visi-misi': { title: 'Tabel 6 Visi Misi', group: '6. Diferensiasi Misi', phase: 14, sprint: 'S5' },
  '/kriteria-6/pratinjau': { title: 'Pratinjau Kriteria 6', group: '6. Diferensiasi Misi', phase: 14, sprint: 'S5' },

  '/ekspor': { title: 'Pratinjau & Ekspor LKPS', group: 'Laporan', phase: 16, sprint: 'S6' },
};
