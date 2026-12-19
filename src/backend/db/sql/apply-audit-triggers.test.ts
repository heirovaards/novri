import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getTestDb } from '../../../../tests/helpers/get-test-db';
import { createTestUserRow } from '../../../../tests/helpers/create-test-user-row';
import { withActor } from '../../shared/with-actor';
import { applyAuditTriggers } from './apply-audit-triggers';
import { fakultasTable } from '../tables/fakultas.table';
import { prodiTable } from '../tables/prodi.table';
import { dosenTable } from '../tables/dosen.table';
import { danaTable } from '../tables/dana.table';
import { danaTahunTable } from '../tables/dana-tahun.table';
import { academicYearTable } from '../tables/academic-year.table';
import { auditLogTable } from '../tables/audit-log.table';

const db = getTestDb();

let prodiId: string;
let userId: string;
let academicYearId: string;

beforeAll(async () => {
  const [fakultas] = await db.insert(fakultasTable).values({ kode: 'AUDIT-TEST', nama: 'Audit Test Fakultas' }).returning({ id: fakultasTable.id });
  const [prodi] = await db
    .insert(prodiTable)
    .values({ fakultasId: fakultas!.id, kode: 'AUDIT-TEST', nama: 'Audit Test Prodi', jenjang: 'S1' })
    .returning({ id: prodiTable.id });
  prodiId = prodi!.id;
  userId = await createTestUserRow();

  const [year] = await db.insert(academicYearTable).values({ startYear: 2099, label: '2099/2100' }).returning({ id: academicYearTable.id });
  academicYearId = year!.id;
});

afterAll(async () => {
  await db.delete(academicYearTable).where(eq(academicYearTable.startYear, 2099));
  await db.delete(prodiTable).where(eq(prodiTable.kode, 'AUDIT-TEST'));
  await db.delete(fakultasTable).where(eq(fakultasTable.kode, 'AUDIT-TEST'));
});

describe('applyAuditTriggers', () => {
  it('is idempotent: running it twice does not duplicate triggers', async () => {
    await applyAuditTriggers(db);
    await applyAuditTriggers(db);

    const { rows } = await db.execute(sql`select count(*)::int as count from pg_trigger where tgname = 'trg_audit' and tgrelid = 'dosen'::regclass`);
    expect((rows[0] as { count: number }).count).toBe(1);
  });

  it('exists on every business table, and on none of the tables excluded by TRD §19.1', async () => {
    const { rows } = await db.execute(sql`select count(*)::int as count from pg_trigger where tgname = 'trg_audit'`);
    expect((rows[0] as { count: number }).count).toBe(61);

    for (const excluded of ['audit_log', 'session', 'verification', 'import_job', 'period_snapshot', 'push_subscription']) {
      const { rows: excludedRows } = await db.execute(
        sql`select count(*)::int as count from pg_trigger where tgname = 'trg_audit' and tgrelid = ${sql.raw(`'${excluded}'`)}::regclass`,
      );
      expect((excludedRows[0] as { count: number }).count).toBe(0);
    }
  });

  it('records insert, update and delete with actor, before/after JSON and prodi_id when run inside withActor', async () => {
    const dosenId = await withActor(userId, async (tx) => {
      const [dosen] = await tx.insert(dosenTable).values({ prodiId, nidn: '000AUDIT', nama: 'Dosen Audit' }).returning({ id: dosenTable.id });
      return dosen!.id;
    });

    await withActor(userId, async (tx) => {
      await tx.update(dosenTable).set({ nama: 'Dosen Audit Updated' }).where(eq(dosenTable.id, dosenId));
    });

    await withActor(userId, async (tx) => {
      await tx.delete(dosenTable).where(eq(dosenTable.id, dosenId));
    });

    const rows = await db
      .select()
      .from(auditLogTable)
      .where(eq(auditLogTable.entityId, dosenId))
      .orderBy(auditLogTable.at);

    expect(rows).toHaveLength(3);
    expect(rows[0]!.action).toBe('insert');
    expect(rows[0]!.actorUserId).toBe(userId);
    expect(rows[0]!.prodiId).toBe(prodiId);
    expect(rows[0]!.before).toBeNull();
    expect((rows[0]!.after as { nama: string }).nama).toBe('Dosen Audit');

    expect(rows[1]!.action).toBe('update');
    expect((rows[1]!.before as { nama: string }).nama).toBe('Dosen Audit');
    expect((rows[1]!.after as { nama: string }).nama).toBe('Dosen Audit Updated');

    expect(rows[2]!.action).toBe('delete');
    expect(rows[2]!.after).toBeNull();
  });

  it('records parent_entity_type and parent_entity_id for a child-table write', async () => {
    const danaId = await withActor(userId, async (tx) => {
      const [dana] = await tx.insert(danaTable).values({ prodiId, kind: 'sumber', labelCustom: 'Audit Test Dana' }).returning({ id: danaTable.id });
      return dana!.id;
    });

    await withActor(userId, async (tx) => {
      await tx.insert(danaTahunTable).values({ danaId, academicYearId, amountRp: 1000 });
    });

    const [row] = await db.select().from(auditLogTable).where(eq(auditLogTable.parentEntityId, danaId));

    expect(row!.entityType).toBe('dana_tahun');
    expect(row!.parentEntityType).toBe('dana');
    expect(row!.parentEntityId).toBe(danaId);

    await db.delete(danaTahunTable).where(eq(danaTahunTable.danaId, danaId));
    await db.delete(danaTable).where(eq(danaTable.id, danaId));
  });

  it('records a null actor for a write outside withActor', async () => {
    const [fakultas] = await db.insert(fakultasTable).values({ kode: 'AUDIT-NOACTOR', nama: 'No Actor Test' }).returning({ id: fakultasTable.id });

    const [row] = await db.select().from(auditLogTable).where(eq(auditLogTable.entityId, fakultas!.id));

    expect(row!.actorUserId).toBeNull();

    await db.delete(fakultasTable).where(eq(fakultasTable.id, fakultas!.id));
  });

  it('revokes UPDATE, DELETE and TRUNCATE on audit_log from PUBLIC and has no non-owner mutation grants (FR-16 AC5)', async () => {
    await applyAuditTriggers(db);

    const { rows: publicRows } = await db.execute(sql`
      select
        has_table_privilege('public', 'audit_log', 'UPDATE') as can_update,
        has_table_privilege('public', 'audit_log', 'DELETE') as can_delete,
        has_table_privilege('public', 'audit_log', 'TRUNCATE') as can_truncate
    `);
    expect(publicRows[0]).toEqual({
      can_update: false,
      can_delete: false,
      can_truncate: false,
    });

    const { rows: nonOwnerGrants } = await db.execute(sql`
      select g.grantee, g.privilege_type
      from information_schema.role_table_grants g
      join pg_tables t on t.schemaname = g.table_schema and t.tablename = g.table_name
      where g.table_schema = 'public'
        and g.table_name = 'audit_log'
        and g.grantee <> t.tableowner
        and g.privilege_type in ('UPDATE', 'DELETE', 'TRUNCATE')
    `);
    expect(nonOwnerGrants).toEqual([]);
  });

  it('grants lkps_app SELECT and INSERT on audit_log and rejects UPDATE/DELETE with 42501 (FR-16 AC5)', async (ctx) => {
    await applyAuditTriggers(db);

    const { rows: roleCheck } = await db.execute(sql`
      select exists (select 1 from pg_roles where rolname = 'lkps_app') as has_role
    `);
    const hasAppRole = Boolean((roleCheck[0] as { has_role?: boolean } | undefined)?.has_role);
    if (!hasAppRole) {
      console.warn(
        '[SKIPPED FR-16 AC5 lkps_app] Role "lkps_app" is absent and current DB user lacks CREATEROLE (no superuser access on this machine); proven in CI postgres:17 superuser container.',
      );
      ctx.skip();
      return;
    }

    const { rows } = await db.execute(sql`
      select
        has_table_privilege('lkps_app', 'audit_log', 'SELECT') as can_select,
        has_table_privilege('lkps_app', 'audit_log', 'INSERT') as can_insert,
        has_table_privilege('lkps_app', 'audit_log', 'UPDATE') as can_update,
        has_table_privilege('lkps_app', 'audit_log', 'DELETE') as can_delete,
        has_table_privilege('lkps_app', 'audit_log', 'TRUNCATE') as can_truncate
    `);
    expect(rows[0]).toEqual({
      can_select: true,
      can_insert: true,
      can_update: false,
      can_delete: false,
      can_truncate: false,
    });

    const { rows: canSetRole } = await db.execute(sql`
      select pg_has_role(current_user, 'lkps_app', 'MEMBER') as can_assume
    `);
    if (!Boolean((canSetRole[0] as { can_assume?: boolean } | undefined)?.can_assume)) {
      console.warn(
        '[SKIPPED FR-16 AC5 SET LOCAL ROLE] Current DB user is not a member of "lkps_app"; catalogue privilege assertions above passed, live 42501 proof runs in CI superuser container.',
      );
      return;
    }

    const insertedId = await db.transaction(async (tx) => {
      await tx.execute(sql`set local role lkps_app`);
      const [inserted] = await tx
        .insert(auditLogTable)
        .values({ action: 'login', actorUserId: null, entityType: 'audit_immutability_test' })
        .returning({ id: auditLogTable.id });
      const readBack = await tx.select({ id: auditLogTable.id }).from(auditLogTable).where(eq(auditLogTable.id, inserted!.id));
      expect(readBack).toHaveLength(1);
      return inserted!.id;
    });

    const pgCode = (err: unknown): string | undefined => {
      if (!err || typeof err !== 'object') return undefined;
      if ('code' in err && typeof err.code === 'string') return err.code;
      if ('cause' in err) return pgCode(err.cause);
      return undefined;
    };

    let updateCode: string | undefined;
    try {
      await db.transaction(async (tx) => {
        await tx.execute(sql`set local role lkps_app`);
        await tx.update(auditLogTable).set({ action: 'logout' }).where(eq(auditLogTable.id, insertedId));
      });
    } catch (error) {
      updateCode = pgCode(error);
    }
    expect(updateCode).toBe('42501');

    let deleteCode: string | undefined;
    try {
      await db.transaction(async (tx) => {
        await tx.execute(sql`set local role lkps_app`);
        await tx.delete(auditLogTable).where(eq(auditLogTable.id, insertedId));
      });
    } catch (error) {
      deleteCode = pgCode(error);
    }
    expect(deleteCode).toBe('42501');

    await db.delete(auditLogTable).where(eq(auditLogTable.id, insertedId));
  });
});
