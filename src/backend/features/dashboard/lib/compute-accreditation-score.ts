import type {
  AccreditationScoreInput,
  AccreditationScoreResult,
  CriterionScoreBreakdown,
} from '@shared/types/accreditation-score.type';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function completenessRatio(complete: number, total: number): number {
  if (total <= 0) return 0;
  return clamp(complete / total, 0, 1);
}

function formatDec(value: number, decimals: number): string {
  return value.toLocaleString('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function scoreEwmp(ewmpAvg: number | null, range: { min: number; max: number }): number {
  if (ewmpAvg === null || ewmpAvg <= 0) return 0;
  if (ewmpAvg >= range.min && ewmpAvg <= range.max) return 1;
  if (ewmpAvg >= range.min - 2 && ewmpAvg <= range.max + 2) return 0.5;
  return 0.25;
}

function scoreDtprCount(jumlahDtpr: number): number {
  if (jumlahDtpr >= 12) return 1;
  if (jumlahDtpr >= 6) return 0.75;
  if (jumlahDtpr >= 5) return 0.5;
  if (jumlahDtpr >= 1) return 0.25;
  return 0;
}

function scoreRasioMhsDtpr(rasio: number | null): number {
  if (rasio === null) return 0;
  if (rasio <= 30) return 1;
  if (rasio <= 40) return 0.75;
  if (rasio <= 50) return 0.5;
  return 0.25;
}

function scoreMasaTunggu(bulan: number | null): number {
  if (bulan === null) return 0;
  if (bulan <= 6) return 1;
  if (bulan <= 12) return 0.75;
  if (bulan <= 18) return 0.5;
  return 0.25;
}

function scorePersenInfokom(persen: number | null): number {
  if (persen === null || persen <= 0) return 0;
  if (persen >= 80) return 1;
  if (persen >= 60) return 0.75;
  if (persen >= 40) return 0.5;
  return 0.25;
}

function scorePenelitianPerDtpr(value: number | null): number {
  if (value === null || value <= 0) return 0;
  if (value >= 1) return 1.5;
  if (value >= 0.5) return 1;
  return 0.5;
}

function scorePublikasiPerDtpr(value: number | null): number {
  if (value === null || value <= 0) return 0;
  if (value >= 1.5) return 1.5;
  if (value >= 0.75) return 1;
  return 0.5;
}

function scorePkmPerDtpr(value: number | null): number {
  if (value === null || value <= 0) return 0;
  if (value >= 1) return 2;
  if (value >= 0.5) return 1.5;
  if (value >= 0.25) return 1;
  return 0.5;
}

/**
 * Isolated `[CONFIRM]` 6-criterion 0–4 accreditation scoring rubric (PRD §11 + D-20).
 *
 * Kept strictly separate from `computeIndicatorValues` (which reports raw, uncoloured §11 numbers)
 * so Kaprodi can swap in official LAM INFOKOM APS 2.1 Sarjana weights via `prodi_setting`
 * (`accreditation_scoring_weights`) or refine rubric thresholds in this single module without
 * touching any raw indicator or compiler code. Every criterion returns its raw inputs alongside
 * its score for auditability (PRD §12).
 */
export function computeAccreditationScore(input: AccreditationScoreInput): AccreditationScoreResult {
  const { weights, usingDefaultWeights, ewmpRange, completeness, metrics } = input;
  const {
    jumlahDtpr,
    mahasiswaAktif,
    ewmpAvg,
    penelitianCount,
    publikasiCount,
    pkmCount,
    masaTungguBulan,
    persenInfokom,
    verifiedTataKelolaCount,
    verifiedPrasaranaPendidikanCount,
  } = metrics;

  const rasioMhsDtpr = mahasiswaAktif !== null && jumlahDtpr > 0 ? mahasiswaAktif / jumlahDtpr : null;
  const penelitianPerDtpr = jumlahDtpr > 0 ? penelitianCount / jumlahDtpr : null;
  const publikasiPerDtpr = jumlahDtpr > 0 ? publikasiCount / jumlahDtpr : null;
  const pkmPerDtpr = jumlahDtpr > 0 ? pkmCount / jumlahDtpr : null;

  const c1 = completeness[1];
  const c2 = completeness[2];
  const c3 = completeness[3];
  const c4 = completeness[4];
  const c5 = completeness[5];
  const c6 = completeness[6];

  const rawCriteria: Omit<CriterionScoreBreakdown, 'weightedScore' | 'maxWeightedScore'>[] = [
    {
      criterion: 1,
      weightKey: 'k1',
      label: '1. Budaya Mutu',
      score: round2(
        clamp(
          completenessRatio(c1.complete, c1.total) * 2 +
            scoreEwmp(ewmpAvg, ewmpRange) +
            scoreDtprCount(jumlahDtpr),
          0,
          4,
        ),
      ),
      weight: weights.k1,
      rawInputs: [
        { label: 'Kelengkapan tabel Kriteria 1', value: `${c1.complete}/${c1.total}`, source: 'Tabel 1.A.1–1.B' },
        {
          label: 'Rata-rata EWMP (TS)',
          value: ewmpAvg === null ? '—' : `${formatDec(ewmpAvg, 2)} SKS (rentang ${ewmpRange.min}–${ewmpRange.max})`,
          source: 'Tabel 1.A.4',
        },
        { label: 'Jumlah DTPR (TS)', value: String(jumlahDtpr), source: 'Master Dosen (DTPR)' },
      ],
    },
    {
      criterion: 2,
      weightKey: 'k2',
      label: '2. Relevansi Pendidikan',
      score: round2(
        clamp(
          completenessRatio(c2.complete, c2.total) * 1 +
            scoreRasioMhsDtpr(rasioMhsDtpr) +
            scoreMasaTunggu(masaTungguBulan) +
            scorePersenInfokom(persenInfokom),
          0,
          4,
        ),
      ),
      weight: weights.k2,
      rawInputs: [
        { label: 'Kelengkapan tabel Kriteria 2', value: `${c2.complete}/${c2.total}`, source: 'Tabel 2.A.1–2.D' },
        {
          label: 'Rasio mahasiswa aktif : DTPR (TS)',
          value: rasioMhsDtpr === null ? '—' : `${formatDec(rasioMhsDtpr, 1)} : 1`,
          source: 'Tabel 2.A.1 ÷ DTPR',
        },
        {
          label: 'Rata-rata masa tunggu lulusan',
          value: masaTungguBulan === null ? '—' : `${formatDec(masaTungguBulan, 2)} bulan`,
          source: 'Tabel 2.B.4 (TS-2..TS)',
        },
        {
          label: 'Lulusan bidang Infokom',
          value: persenInfokom === null ? '—' : `${formatDec(persenInfokom, 1)}%`,
          source: 'Tabel 2.B.5 (TS-2..TS)',
        },
      ],
    },
    {
      criterion: 3,
      weightKey: 'k3',
      label: '3. Relevansi Penelitian',
      score: round2(
        clamp(
          completenessRatio(c3.complete, c3.total) * 1 +
            scorePenelitianPerDtpr(penelitianPerDtpr) +
            scorePublikasiPerDtpr(publikasiPerDtpr),
          0,
          4,
        ),
      ),
      weight: weights.k3,
      rawInputs: [
        { label: 'Kelengkapan tabel Kriteria 3', value: `${c3.complete}/${c3.total}`, source: 'Tabel 3.A.1–3.C.3' },
        {
          label: 'Penelitian per DTPR (TS-2..TS)',
          value: penelitianPerDtpr === null ? '—' : `${formatDec(penelitianPerDtpr, 2)} (${penelitianCount} terverifikasi)`,
          source: 'Tabel 3.A.2 ÷ DTPR',
        },
        {
          label: 'Publikasi per DTPR (TS-2..TS)',
          value: publikasiPerDtpr === null ? '—' : `${formatDec(publikasiPerDtpr, 2)} (${publikasiCount} terverifikasi)`,
          source: 'Tabel 3.C.2 ÷ DTPR',
        },
      ],
    },
    {
      criterion: 4,
      weightKey: 'k4',
      label: '4. Relevansi PkM',
      score: round2(
        clamp(completenessRatio(c4.complete, c4.total) * 2 + scorePkmPerDtpr(pkmPerDtpr), 0, 4),
      ),
      weight: weights.k4,
      rawInputs: [
        { label: 'Kelengkapan tabel Kriteria 4', value: `${c4.complete}/${c4.total}`, source: 'Tabel 4.A.1–4.C.3' },
        {
          label: 'PkM per DTPR (TS-2..TS)',
          value: pkmPerDtpr === null ? '—' : `${formatDec(pkmPerDtpr, 2)} (${pkmCount} terverifikasi)`,
          source: 'Tabel 4.A.2 ÷ DTPR',
        },
      ],
    },
    {
      criterion: 5,
      weightKey: 'k5',
      label: '5. Akuntabilitas',
      score: round2(clamp(completenessRatio(c5.complete, c5.total) * 4, 0, 4)),
      weight: weights.k5,
      rawInputs: [
        { label: 'Kelengkapan tabel Kriteria 5', value: `${c5.complete}/${c5.total}`, source: 'Tabel 5.1–5.2' },
        { label: 'Sistem tata kelola terverifikasi', value: String(verifiedTataKelolaCount), source: 'Tabel 5.1' },
        {
          label: 'Sarana & prasarana pendidikan terverifikasi',
          value: String(verifiedPrasaranaPendidikanCount),
          source: 'Tabel 5.2',
        },
      ],
    },
    {
      criterion: 6,
      weightKey: 'k6',
      label: '6. Diferensiasi Misi',
      score: round2(clamp(completenessRatio(c6.complete, c6.total) * 4, 0, 4)),
      weight: weights.k6,
      rawInputs: [
        { label: 'Kelengkapan tabel Kriteria 6', value: `${c6.complete}/${c6.total}`, source: 'Tabel 6 (Kesesuaian Visi, Misi)' },
      ],
    },
  ];

  const criteria: CriterionScoreBreakdown[] = rawCriteria.map((item) => ({
    ...item,
    weightedScore: round2(item.score * item.weight),
    maxWeightedScore: round2(4 * item.weight),
  }));

  const totalScore = round2(criteria.reduce((sum, item) => sum + item.weightedScore, 0));
  const averageScore = round2(totalScore / 100);

  return {
    totalScore,
    maxScore: 400,
    averageScore,
    usingDefaultWeights,
    criteria,
  };
}
