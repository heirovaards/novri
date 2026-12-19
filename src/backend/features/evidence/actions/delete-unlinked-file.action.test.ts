import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import type { UploadedFile } from '@shared/types/file-ref.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { samplePdfBytes, samplePngBytes } from '../../../../../tests/helpers/sample-files';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { prodiTable } from '../../../db/tables/prodi.table';
import { fileTable } from '../../../db/tables/file.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { periodAttachmentTable } from '../../../db/tables/period-attachment.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { academicYearTable } from '../../../db/tables/academic-year.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { uploadFileHandler } = await import('../handlers/upload-file.handler');
const { deleteUnlinkedFileAction } = await import('./delete-unlinked-file.action');
const { listEvidenceFilesQuery } = await import('../queries/list-evidence-files.query');

const db = getTestDb();
let storageRoot: string;
let prodiId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId: 'unused', dosenId: null, mustChangePassword: false };
}

async function uploadAs(user: SessionUser, bytes: Buffer, filename: string, type: string): Promise<UploadedFile> {
  getSessionUser.mockResolvedValue(user);
  const form = new FormData();
  form.append('file', new File([new Uint8Array(bytes)], filename, { type }));
  return (await (await uploadFileHandler(new Request('http://localhost/api/files', { method: 'POST', body: form }))).json()) as UploadedFile;
}

beforeAll(async () => {
  storageRoot = await mkdtemp(path.join(tmpdir(), 'lkps-delete-'));
  process.env.STORAGE_LOCAL_PATH = storageRoot;
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: 'owner-1', email: 'owner-1@test.local', name: 'Pemilik' });
  await createTestUserRow({ id: 'other-1', email: 'other-1@test.local', name: 'Orang Lain' });
  await createTestUserRow({ id: 'kaprodi-1', email: 'kaprodi-1@test.local', name: 'Kaprodi' });
});

afterAll(async () => {
  await rm(storageRoot, { recursive: true, force: true });
});

beforeEach(async () => {
  await db.delete(periodAttachmentTable);
  await db.delete(evidenceLinkTable);
  await clearEntryTables();
  await db.delete(fileTable);
  await rm(storageRoot, { recursive: true, force: true });
  await mkdir(storageRoot, { recursive: true });
});

describe('deleteUnlinkedFileAction', () => {
  it('deletes an unlinked file for its uploader', async () => {
    const uploaded = await uploadAs(actor('owner-1', ['dtpr']), samplePdfBytes(), 'bukti.pdf', 'application/pdf');

    const result = await deleteUnlinkedFileAction({ fileId: uploaded.id });
    expect(result.ok).toBe(true);
    expect(await db.select().from(fileTable)).toHaveLength(0);
  });

  it('refuses while an entry links it', async () => {
    const uploaded = await uploadAs(actor('owner-1', ['dtpr']), samplePdfBytes(), 'bukti.pdf', 'application/pdf');
    await db.insert(evidenceLinkTable).values({ fileId: uploaded.id, entityType: 'tridharma', entityId: randomUUID(), slot: 'bukti', createdBy: 'owner-1' });

    const result = await deleteUnlinkedFileAction({ fileId: uploaded.id });
    expect(result).toMatchObject({ ok: false, code: 'IN_USE' });
    expect(await db.select().from(fileTable)).toHaveLength(1);
  });

  it('refuses while a period attaches it', async () => {
    const uploaded = await uploadAs(actor('owner-1', ['dtpr']), samplePdfBytes(), 'bukti.pdf', 'application/pdf');
    const [year] = await db.select({ id: academicYearTable.id }).from(academicYearTable).limit(1);
    const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: year!.id, status: 'open', createdBy: 'kaprodi-1' }).returning({ id: lkpsPeriodTable.id });
    await db.insert(periodAttachmentTable).values({ periodId: period!.id, kind: 'org_chart', fileId: uploaded.id, createdBy: 'kaprodi-1' });

    const result = await deleteUnlinkedFileAction({ fileId: uploaded.id });
    expect(result).toMatchObject({ ok: false, code: 'IN_USE' });
  });

  it('lets another DTPR delete an unlinked file and refuses a caller with no roles', async () => {
    const uploaded = await uploadAs(actor('owner-1', ['dtpr']), samplePdfBytes(), 'bukti.pdf', 'application/pdf');

    getSessionUser.mockResolvedValue(actor('other-1', []));
    expect(await deleteUnlinkedFileAction({ fileId: uploaded.id })).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    getSessionUser.mockResolvedValue(actor('other-1', ['dtpr']));
    expect((await deleteUnlinkedFileAction({ fileId: uploaded.id })).ok).toBe(true);
  });

  it('lets Kaprodi delete someone else’s unlinked file', async () => {
    const uploaded = await uploadAs(actor('owner-1', ['dtpr']), samplePdfBytes(), 'bukti.pdf', 'application/pdf');

    getSessionUser.mockResolvedValue(actor('kaprodi-1', ['kaprodi']));
    expect((await deleteUnlinkedFileAction({ fileId: uploaded.id })).ok).toBe(true);
  });
});

describe('listEvidenceFilesQuery', () => {
  it('counts entry links and period attachments together', async () => {
    const linked = await uploadAs(actor('owner-1', ['dtpr']), samplePdfBytes(), 'tertaut.pdf', 'application/pdf');
    const loose = await uploadAs(actor('owner-1', ['dtpr']), samplePngBytes(), 'lepas.png', 'image/png');
    await db.insert(evidenceLinkTable).values({ fileId: linked.id, entityType: 'tridharma', entityId: randomUUID(), slot: 'bukti', createdBy: 'owner-1' });

    getSessionUser.mockResolvedValue(actor('kaprodi-1', ['kaprodi']));
    const rows = await listEvidenceFilesQuery();

    expect(rows.find((row) => row.id === linked.id)?.linkCount).toBe(1);
    expect(rows.find((row) => row.id === loose.id)?.linkCount).toBe(0);
  });

  it('filters to unlinked files only', async () => {
    const linked = await uploadAs(actor('owner-1', ['dtpr']), samplePdfBytes(), 'tertaut.pdf', 'application/pdf');
    const loose = await uploadAs(actor('owner-1', ['dtpr']), samplePngBytes(), 'lepas.png', 'image/png');
    await db.insert(evidenceLinkTable).values({ fileId: linked.id, entityType: 'tridharma', entityId: randomUUID(), slot: 'bukti', createdBy: 'owner-1' });

    getSessionUser.mockResolvedValue(actor('kaprodi-1', ['kaprodi']));
    const rows = await listEvidenceFilesQuery({ unlinkedOnly: true });

    expect(rows.map((row) => row.id)).toEqual([loose.id]);
  });

  it('shows every prodi upload to DTPR under PRD §5 D-21', async () => {
    const others = await uploadAs(actor('owner-1', ['dtpr']), samplePdfBytes(), 'milik-owner.pdf', 'application/pdf');
    const mine = await uploadAs(actor('other-1', ['dtpr']), samplePngBytes(), 'milik-saya.png', 'image/png');

    getSessionUser.mockResolvedValue(actor('other-1', ['dtpr']));
    const rows = await listEvidenceFilesQuery();

    expect(rows.map((row) => row.id).sort()).toEqual([mine.id, others.id].sort());
  });

  it('marks a linked file as not deletable', async () => {
    const linked = await uploadAs(actor('owner-1', ['dtpr']), samplePdfBytes(), 'tertaut.pdf', 'application/pdf');
    await db.insert(evidenceLinkTable).values({ fileId: linked.id, entityType: 'tridharma', entityId: randomUUID(), slot: 'bukti', createdBy: 'owner-1' });

    getSessionUser.mockResolvedValue(actor('kaprodi-1', ['kaprodi']));
    const [row] = await listEvidenceFilesQuery();

    expect(row).toMatchObject({ canDelete: false, uploadedByName: 'Pemilik' });
  });

  it('allows Admin Sistem and refuses a caller with no roles', async () => {
    getSessionUser.mockResolvedValue(actor('other-1', ['admin_sistem']));
    expect(await listEvidenceFilesQuery()).toEqual([]);

    getSessionUser.mockResolvedValue(actor('other-1', []));
    await expect(listEvidenceFilesQuery()).rejects.toThrow();
  });
});
