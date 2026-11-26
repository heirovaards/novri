/**
 * Tabel 1.B's "Unit SPMI" field (PRD §8.10): "select(PT, UPPS, PS, Lainnya + text)". The four
 * options are literal, not a `ref_option` list, so `UnitSpmiForm`'s `RefSelect` reads this
 * constant directly rather than a reference-list query — the same shape as `jenisProgramValues`
 * for Identitas.
 */
export const spmiUnitLevelValues = ['PT', 'UPPS', 'PS', 'Lainnya'] as const;

export type SpmiUnitLevel = (typeof spmiUnitLevelValues)[number];
