import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RuleViolation } from '@shared/types/action-result.type';
import { getTestDb } from '../../../../tests/helpers/get-test-db';
import { createTestUserRow } from '../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../db/seed/seed-organisation';
import { evidenceLinkTable } from '../../db/tables/evidence-link.table';
import { fileTable } from '../../db/tables/file.table';
import { prodiSettingTable } from '../../db/tables/prodi-setting.table';
import { prodiTable } from '../../db/tables/prodi.table';
import type { Rule, RuleCtx } from './rule.type';

// The registry is replaced so this covers the engine — which rules run, in which order, and what
// it hands them — rather than the four rules, which have their own tests.
const registry: Rule[] = [];
vi.mock('./rule-registry', () => ({
  get ruleRegistry() {
    return registry;
  },
}));

const { runEntryRules } = await import('./run-entry-rules');

const db = getTestDb();
let prodiId: string;
const seen: RuleCtx[] = [];

function fakeRule(id: string, options: Partial<Rule> = {}): Rule {
  return {
    id,
    severity: 'error',
    appliesTo: ['ewmp'],
    check: (ctx) => {
      seen.push(ctx);
      return Promise.resolve({ ruleId: id, severity: 'error', message: `${id} gagal.` });
    },
    ...options,
  };
}

function input(row: Record<string, unknown>, extra: Partial<RuleCtx> = {}) {
  return {
    tx: db as unknown as RuleCtx['tx'],
    prodiId,
    period: undefined as unknown as RuleCtx['period'],
    entityType: 'ewmp' as const,
    row,
    ...extra,
  };
}

beforeAll(async () => {
  await seedOrganisation(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: 'rules-user', email: 'rules-user@test.local', name: 'Rules User' });
});

beforeEach(async () => {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  registry.length = 0;
  seen.length = 0;
});

describe('runEntryRules', () => {
  it('runs only the rules that apply to the entity type', async () => {
    registry.push(fakeRule('V-AA'), fakeRule('V-BB', { appliesTo: ['dana'] }));

    const violations = await runEntryRules(input({ id: randomUUID() }));

    expect(violations.map((violation) => violation.ruleId)).toEqual(['V-AA']);
  });

  it('skips a rule whose `when` says no', async () => {
    registry.push(fakeRule('V-AA', { when: () => false }), fakeRule('V-BB'));

    const violations = await runEntryRules(input({ id: randomUUID() }));

    expect(violations.map((violation) => violation.ruleId)).toEqual(['V-BB']);
  });

  it('flattens several violations from one rule and keeps registry order', async () => {
    const two: RuleViolation[] = [
      { ruleId: 'V-AA', severity: 'error', message: 'satu' },
      { ruleId: 'V-AA', severity: 'error', message: 'dua' },
    ];
    registry.push(fakeRule('V-AA', { check: () => Promise.resolve(two) }), fakeRule('V-BB'));

    const violations = await runEntryRules(input({ id: randomUUID() }));

    expect(violations.map((violation) => violation.message)).toEqual(['satu', 'dua', 'V-BB gagal.']);
  });

  it('returns nothing when every rule passes', async () => {
    registry.push(fakeRule('V-AA', { check: () => Promise.resolve(null) }));

    expect(await runEntryRules(input({ id: randomUUID() }))).toEqual([]);
  });

  it('loads the entry evidence by slot when the caller does not supply it', async () => {
    const entryId = randomUUID();
    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: `${prodiId}/bukti.pdf`, originalName: 'bukti.pdf', mime: 'application/pdf', sizeBytes: 10, sha256: randomUUID(), uploadedBy: 'rules-user' })
      .returning({ id: fileTable.id });
    await db.insert(evidenceLinkTable).values({ fileId: file!.id, entityType: 'ewmp', entityId: entryId, slot: 'bukti' });
    registry.push(fakeRule('V-AA'));

    await runEntryRules(input({ id: entryId }));

    expect(seen[0]?.evidence).toEqual({ bukti: [file!.id] });
  });

  it('uses the evidence it is given without reading the table', async () => {
    registry.push(fakeRule('V-AA'));

    await runEntryRules(input({ id: randomUUID() }, { evidence: { bukti: ['dari-pemanggil'] } }));

    expect(seen[0]?.evidence).toEqual({ bukti: ['dari-pemanggil'] });
  });

  it('hands every rule an empty evidence map for a row that is not stored yet', async () => {
    registry.push(fakeRule('V-AA'));

    await runEntryRules(input({}));

    expect(seen[0]?.evidence).toEqual({});
  });

  it('loads the prodi validation settings once', async () => {
    registry.push(fakeRule('V-AA'), fakeRule('V-BB'));

    await runEntryRules(input({ id: randomUUID() }));

    expect(seen).toHaveLength(2);
    expect(seen[0]?.settings).toEqual({ ewmpSksRange: { min: 12, max: 16 } });
    expect(seen[1]?.settings).toBe(seen[0]?.settings);
  });

  it('falls back to the documented default when the prodi has no setting row', async () => {
    await db.delete(prodiSettingTable).where(and(eq(prodiSettingTable.prodiId, prodiId), eq(prodiSettingTable.key, 'ewmp_sks_range')));
    registry.push(fakeRule('V-AA'));

    await runEntryRules(input({ id: randomUUID() }));

    // The same numbers the seed writes, so this only proves the fallback because the row is gone.
    expect(seen[0]?.settings.ewmpSksRange).toEqual({ min: 12, max: 16 });
    await seedOrganisation(db);
  });
});
