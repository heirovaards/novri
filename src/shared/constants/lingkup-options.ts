/**
 * The instrument's fixed L/N/I scope (PRD §8.22's "Sumber" and §8.30's "Diseminasi Hasil PkM" are
 * the same three codes under two different field labels) — one shared constant instead of the
 * inline options `TridharmaFormFields` originally defined only for itself, now that
 * `DiseminasiPkmForm` (Phase 13) needs the identical list under its own label.
 */
export const lingkupOptions = [
  { value: 'L', label: 'L — Lokal/Wilayah' },
  { value: 'N', label: 'N — Nasional' },
  { value: 'I', label: 'I — Internasional' },
] as const;
