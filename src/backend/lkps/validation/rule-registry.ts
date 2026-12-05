import { ruleV01RequiredFields } from './rules/v01-required-fields.rule';
import { ruleV02EvidenceRequired } from './rules/v02-evidence-required.rule';
import { ruleV03YearInPeriodRange } from './rules/v03-year-in-period-range.rule';
import { ruleV05EwmpTotalPositive } from './rules/v05-ewmp-total-positive.rule';
import { ruleV06EwmpSksRange } from './rules/v06-ewmp-sks-range.rule';
import { ruleV07EwmpManajemenDefault } from './rules/v07-ewmp-manajemen-default.rule';
import { ruleV08SpmiAuditorCount } from './rules/v08-spmi-auditor-count.rule';
import { ruleV09PendaftarSubsets } from './rules/v09-pendaftar-subsets.rule';
import { ruleV10MahasiswaBaruVsPendaftar } from './rules/v10-mahasiswa-baru-vs-pendaftar.rule';
import { ruleV11RegulerVsDayaTampung } from './rules/v11-reguler-vs-daya-tampung.rule';
import { ruleV12AsalVsMahasiswaBaru } from './rules/v12-asal-vs-mahasiswa-baru.rule';
import { ruleV13KondisiVsCohort } from './rules/v13-kondisi-vs-cohort.rule';
import { ruleV14LulusanConsistency } from './rules/v14-lulusan-consistency.rule';
import { ruleV15KepuasanSums100 } from './rules/v15-kepuasan-sums-100.rule';
import { ruleV16FleksibilitasVsAktif } from './rules/v16-fleksibilitas-vs-aktif.rule';
import { ruleV17aTridharmaStructure } from './rules/v17a-tridharma-structure.rule';
import { ruleV17bKetuaIsDtpr } from './rules/v17b-ketua-is-dtpr.rule';
import { ruleV18SingleYearInRange } from './rules/v18-single-year-in-range.rule';
import { ruleV19DuplicateTitle } from './rules/v19-duplicate-title.rule';
import { ruleV20PengembanganNoRepeat } from './rules/v20-pengembangan-no-repeat.rule';
import { ruleV22UniqueWithinTable } from './rules/v22-unique-within-table.rule';
import { ruleV23KurikulumCoverage } from './rules/v23-kurikulum-coverage.rule';
import { ruleV24UppsProgramDates } from './rules/v24-upps-program-dates.rule';
import type { Rule } from './rule.type';

/**
 * Every rule `runEntryRules` runs, in rule-id order, which is also the order violations are
 * reported in. The cross-cutting four are phase 06's; V-09 … V-24 (minus V-21) join as the
 * phases that own their tables build them.
 *
 * V-04 and V-21 are deliberately absent: TRD §14.3 marks both as called directly by the master
 * actions and the upload handler, which validate input rather than a stored entry.
 */
export const ruleRegistry: Rule[] = [
  ruleV01RequiredFields,
  ruleV02EvidenceRequired,
  ruleV03YearInPeriodRange,
  ruleV05EwmpTotalPositive,
  ruleV06EwmpSksRange,
  ruleV07EwmpManajemenDefault,
  ruleV08SpmiAuditorCount,
  ruleV09PendaftarSubsets,
  ruleV10MahasiswaBaruVsPendaftar,
  ruleV11RegulerVsDayaTampung,
  ruleV12AsalVsMahasiswaBaru,
  ruleV13KondisiVsCohort,
  ruleV14LulusanConsistency,
  ruleV15KepuasanSums100,
  ruleV16FleksibilitasVsAktif,
  ruleV17aTridharmaStructure,
  ruleV17bKetuaIsDtpr,
  ruleV18SingleYearInRange,
  ruleV19DuplicateTitle,
  ruleV20PengembanganNoRepeat,
  ruleV22UniqueWithinTable,
  ruleV23KurikulumCoverage,
  ruleV24UppsProgramDates,
];
