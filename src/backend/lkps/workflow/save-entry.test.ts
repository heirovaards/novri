import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../db/seed/seed-academic-years';
import { prodiTable } from '../../db/tables/prodi.table';
import { academicYearTable } from '../../db/tables/academic-year.table';
import { lkpsPeriodTable } from '../../db/tables/lkps-period.table';
import { periodTableFlagTable } from '../../db/tables/period-table-flag.table';
import { dosenTable } from '../../db/tables/dosen.table';
import { danaTable } from '../../db/tables/dana.table';
import { ewmpTable } from '../../db/tables/ewmp.table';
import { pimpinanUnitTable } from '../../db/tables/pimpinan-unit.table';
import { auditLogTable } from '../../db/tables/audit-log.table';
import type { Rule } from '../validation/rule.type';

// A warning rule exists in the registry only from phase 08 onwards, but `saveEntry` has to
// refuse a submit that leaves one unanswered today. The phase file calls for exactly this: a
// test-only warning rule, injected in place of the real registry.
const warningRule: Rule = {
  id: 'V-TEST',
  severity: 'warning',
  appliesTo: ['pimpinan_unit'],
  check: async () => ({ ruleId: 'V-TEST', severity: 'warning', message: 'Peringatan uji.' }),
};

const { registryRules } = vi.hoisted(() => ({ registryRules: { current: [] as Rule[] } }));
vi.mock('../validation/rule-registry', async (importOriginal) => {
  const original = await importOriginal<{ ruleRegistry: Rule[] }>();
  return {
    get ruleRegistry() {
      return [...original.ruleRegistry, ...registryRules.current];
    },
  };
});

const { saveEntry } = await import('./save-entry');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;
let ownDosenId: string;
let otherDosenId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

/** Every field PRD §8.5 marks required, so V-01 passes and the entry is submittable. */
const completePimpinan = {
  unitKerja: 'Program Studi',
  namaKetua: 'Dr. Ketua',
  periodeJabatan: '2023–2027',
  pendidikanTerakhir: 'S3',
  jabatanFungsional: 'Lektor',
  tupoksi: 'Memimpin program studi.',
};

const completeSks = {
  sksPsSendiri: '6.00',
  sksPsLainPtSendiri: '2.00',
  sksPtLain: '0.00',
  sksPenelitian: '3.00',
  sksPkm: '2.00',
  sksManPtSendiri: '1.00',
  sksManPtLain: '0.00',
};

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  // The period must sit on a year with at least three earlier ones, or `resolvePeriodYears`
  // fails every write with an opaque UNEXPECTED.
  const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
  tsYearId = years[4]!.id;

  await createTestUserRow({ id: 'kaprodi-se', email: 'kaprodi-se@test.local', name: 'Kaprodi SE' });
  await createTestUserRow({ id: 'adminprodi-se', email: 'adminprodi-se@test.local', name: 'Admin Prodi SE' });
  await createTestUserRow({ id: 'dtpr-se', email: 'dtpr-se@test.local', name: 'DTPR SE' });
});

beforeEach(async () => {
  registryRules.current = [];
  await db.delete(auditLogTable);
  await db.delete(ewmpTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(danaTable);
  await db.delete(periodTableFlagTable);
  await db.delete(dosenTable);
  await clearEntryTables();

  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-se' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;
  const [own] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019020', nama: 'Dr. Own' }).returning({ id: dosenTable.id });
  const [other] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019021', nama: 'Dr. Other' }).returning({ id: dosenTable.id });
  ownDosenId = own!.id;
  otherDosenId = other!.id;
});

// Every row this file writes references `lkps_period`, so leaving them behind makes the next
// file's `delete from lkps_period` die on a live FK — in files this one never touched. FK-safe
// order, children before parents.
afterAll(async () => {
  await db.delete(auditLogTable);
  await db.delete(ewmpTable);
  await db.delete(pimpinanUnitTable);
  await db.delete(danaTable);
  await db.delete(periodTableFlagTable);
  await db.delete(dosenTable);
  await clearEntryTables();
});

describe('saveEntry — the create, update and submit path', () => {
  it('creates a draft, updates it, then submits it', async () => {
    const adminProdi = actor('adminprodi-se', ['admin_prodi']);

    const created = await saveEntry({ user: adminProdi, entityType: 'pimpinan_unit', intent: 'draft', values: { periodId, unitKerja: 'Fakultas' } });
    expect(created.status).toBe('draft');

    const updated = await saveEntry({
      user: adminProdi,
      entityType: 'pimpinan_unit',
      intent: 'draft',
      id: created.id,
      rowVersion: created.rowVersion,
      values: { periodId, ...completePimpinan },
    });
    expect(updated.status).toBe('draft');
    expect(updated.rowVersion).toBe(created.rowVersion + 1);

    const submitted = await saveEntry({
      user: adminProdi,
      entityType: 'pimpinan_unit',
      intent: 'submit',
      id: created.id,
      rowVersion: updated.rowVersion,
      values: { periodId, ...completePimpinan },
    });
    expect(submitted.status).toBe('submitted');

    const [row] = await db.select().from(pimpinanUnitTable).where(eq(pimpinanUnitTable.id, created.id));
    expect(row).toMatchObject({ status: 'submitted', submittedBy: 'adminprodi-se', selfVerified: false });
  });

  it('refuses a submit with a missing required field and saves nothing', async () => {
    const adminProdi = actor('adminprodi-se', ['admin_prodi']);

    await expect(saveEntry({ user: adminProdi, entityType: 'pimpinan_unit', intent: 'submit', values: { periodId, unitKerja: 'Fakultas' } })).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
    });

    expect(await db.select().from(pimpinanUnitTable)).toHaveLength(0);
  });

  it('refuses a submit on an evidence-required entity with no file (V-02)', async () => {
    const adminProdi = actor('adminprodi-se', ['admin_prodi']);

    const attempt = saveEntry({ user: adminProdi, entityType: 'dana', intent: 'submit', values: { kind: 'sumber', labelCustom: 'Yayasan' } });

    await expect(attempt).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    await expect(attempt).rejects.toMatchObject({ details: { violations: expect.arrayContaining([expect.objectContaining({ ruleId: 'V-02' })]) } });
    expect(await db.select().from(danaTable)).toHaveLength(0);
  });

  it('refuses a submit that leaves a warning unanswered, and accepts it with a note', async () => {
    registryRules.current = [warningRule];
    const adminProdi = actor('adminprodi-se', ['admin_prodi']);

    await expect(saveEntry({ user: adminProdi, entityType: 'pimpinan_unit', intent: 'submit', values: { periodId, ...completePimpinan } })).rejects.toMatchObject({
      code: 'WARNING_NOTE_REQUIRED',
    });
    expect(await db.select().from(pimpinanUnitTable)).toHaveLength(0);

    const accepted = await saveEntry({
      user: adminProdi,
      entityType: 'pimpinan_unit',
      intent: 'submit',
      values: { periodId, ...completePimpinan },
      warningNotes: { 'V-TEST': 'Sudah dikonfirmasi ke UPPS.' },
    });
    expect(accepted.status).toBe('submitted');
  });

  it('returns violations without blocking when the intent is draft', async () => {
    const adminProdi = actor('adminprodi-se', ['admin_prodi']);

    const result = await saveEntry({ user: adminProdi, entityType: 'pimpinan_unit', intent: 'draft', values: { periodId, unitKerja: 'Fakultas' } });

    expect(result.status).toBe('draft');
    expect(result.violations.some((violation) => violation.ruleId === 'V-01')).toBe(true);
  });
});

describe('saveEntry — concurrency, ownership and status', () => {
  it('rejects an update carrying a stale rowVersion', async () => {
    const adminProdi = actor('adminprodi-se', ['admin_prodi']);
    const created = await saveEntry({ user: adminProdi, entityType: 'pimpinan_unit', intent: 'draft', values: { periodId, unitKerja: 'Fakultas' } });
    await saveEntry({ user: adminProdi, entityType: 'pimpinan_unit', intent: 'draft', id: created.id, rowVersion: created.rowVersion, values: { periodId, unitKerja: 'Fakultas B' } });

    await expect(
      saveEntry({ user: adminProdi, entityType: 'pimpinan_unit', intent: 'draft', id: created.id, rowVersion: created.rowVersion, values: { periodId, unitKerja: 'Fakultas C' } }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('lets a DTPR create an entry owned by another Dosen and refuses a roleless caller (PRD §5 D-21)', async () => {
    const dtpr = actor('dtpr-se', ['dtpr'], ownDosenId);
    const created = await saveEntry({ user: dtpr, entityType: 'ewmp', intent: 'draft', ownerDosenId: otherDosenId, values: { dosenId: otherDosenId, academicYearId: tsYearId, ...completeSks } });
    expect(created.status).toBe('draft');

    const roleless = actor('dtpr-se', [], ownDosenId);
    await expect(
      saveEntry({ user: roleless, entityType: 'ewmp', intent: 'draft', ownerDosenId: ownDosenId, values: { dosenId: ownDosenId, academicYearId: tsYearId, ...completeSks } }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('lets a DTPR create their own entry', async () => {
    const dtpr = actor('dtpr-se', ['dtpr'], ownDosenId);

    const created = await saveEntry({ user: dtpr, entityType: 'ewmp', intent: 'draft', ownerDosenId: ownDosenId, values: { dosenId: ownDosenId, academicYearId: tsYearId, ...completeSks } });

    expect(created.status).toBe('draft');
  });

  it('persists a re-pointed owner on update, not only on create', async () => {
    const adminProdi = actor('adminprodi-se', ['admin_prodi']);
    const created = await saveEntry({ user: adminProdi, entityType: 'ewmp', intent: 'draft', ownerDosenId: ownDosenId, values: { dosenId: ownDosenId, academicYearId: tsYearId, ...completeSks } });

    const updated = await saveEntry({
      user: adminProdi,
      entityType: 'ewmp',
      intent: 'draft',
      id: created.id,
      rowVersion: created.rowVersion,
      ownerDosenId: otherDosenId,
      values: { dosenId: otherDosenId, academicYearId: tsYearId, ...completeSks },
    });

    expect(updated.status).toBe('draft');
    const [row] = await db.select().from(ewmpTable).where(eq(ewmpTable.id, created.id));
    expect(row).toMatchObject({ dosenId: otherDosenId, ownerDosenId: otherDosenId });
  });

  it('lands a Kaprodi submit on verified and marks it self-verified (D-12)', async () => {
    const kaprodi = actor('kaprodi-se', ['kaprodi']);

    const result = await saveEntry({ user: kaprodi, entityType: 'pimpinan_unit', intent: 'submit', values: { periodId, ...completePimpinan } });

    expect(result.status).toBe('verified');
    const [row] = await db.select().from(pimpinanUnitTable).where(eq(pimpinanUnitTable.id, result.id));
    expect(row).toMatchObject({ status: 'verified', selfVerified: true, verifiedBy: 'kaprodi-se' });
  });

  it('sends a verified entry back to submitted when Admin Prodi edits it (D-11)', async () => {
    const kaprodi = actor('kaprodi-se', ['kaprodi']);
    const adminProdi = actor('adminprodi-se', ['admin_prodi']);

    const verified = await saveEntry({ user: kaprodi, entityType: 'pimpinan_unit', intent: 'submit', values: { periodId, ...completePimpinan } });
    const edited = await saveEntry({
      user: adminProdi,
      entityType: 'pimpinan_unit',
      intent: 'submit',
      id: verified.id,
      rowVersion: verified.rowVersion,
      values: { periodId, ...completePimpinan, namaKetua: 'Dr. Ketua Baru' },
    });

    expect(edited.status).toBe('submitted');
    const [row] = await db.select().from(pimpinanUnitTable).where(eq(pimpinanUnitTable.id, verified.id));
    expect(row).toMatchObject({ status: 'submitted', verifiedAt: null, verifiedBy: null, selfVerified: false });
  });

  it('refuses "Simpan Draf" on a submitted entry (§7.2 rule 1)', async () => {
    const adminProdi = actor('adminprodi-se', ['admin_prodi']);
    const submitted = await saveEntry({ user: adminProdi, entityType: 'pimpinan_unit', intent: 'submit', values: { periodId, ...completePimpinan } });

    await expect(
      saveEntry({ user: adminProdi, entityType: 'pimpinan_unit', intent: 'draft', id: submitted.id, rowVersion: submitted.rowVersion, values: { periodId, ...completePimpinan } }),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  });
});

describe('saveEntry — the period gate and Nihil', () => {
  it('clears a Nihil flag when an entry joins the table, and logs why', async () => {
    const adminProdi = actor('adminprodi-se', ['admin_prodi']);
    await db.insert(periodTableFlagTable).values({ periodId, tableCode: '1.A.1', isNihil: true, note: 'Tidak ada data.', updatedBy: 'kaprodi-se' });

    await saveEntry({ user: adminProdi, entityType: 'pimpinan_unit', intent: 'draft', values: { periodId, unitKerja: 'Fakultas' } });

    const [flag] = await db.select().from(periodTableFlagTable).where(eq(periodTableFlagTable.tableCode, '1.A.1'));
    expect(flag?.isNihil).toBe(false);
    const events = await db.select().from(auditLogTable).where(eq(auditLogTable.action, 'nihil_clear'));
    expect(events).toHaveLength(1);
    expect(events[0]?.meta).toMatchObject({ reason: 'entry_added' });
  });

  it('refuses every write while the period is locked', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    const adminProdi = actor('adminprodi-se', ['admin_prodi']);

    await expect(saveEntry({ user: adminProdi, entityType: 'pimpinan_unit', intent: 'draft', values: { periodId, unitKerja: 'Fakultas' } })).rejects.toMatchObject({
      code: 'PERIOD_LOCKED',
    });
  });

  it('refuses every write when there is no period at all', async () => {
    await clearEntryTables();
    const adminProdi = actor('adminprodi-se', ['admin_prodi']);

    await expect(saveEntry({ user: adminProdi, entityType: 'pimpinan_unit', intent: 'draft', values: { unitKerja: 'Fakultas' } })).rejects.toMatchObject({
      code: 'NO_ACTIVE_PERIOD',
    });
  });
});
