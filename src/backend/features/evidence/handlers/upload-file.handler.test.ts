import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import type { UploadedFile } from '@shared/types/file-ref.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { samplePdfBytes, samplePngBytes, sampleTextBytes } from '../../../../../tests/helpers/sample-files';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { prodiTable } from '../../../db/tables/prodi.table';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { fileTable } from '../../../db/tables/file.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { uploadFileHandler } = await import('./upload-file.handler');

const db = getTestDb();
let storageRoot: string;

function actor(id: string, roles: SessionUser['roles'] = ['admin_prodi']): SessionUser {
  return { id, name: 'Test Uploader', email: `${id}@test.local`, roles, prodiId: 'unused', dosenId: null, mustChangePassword: false };
}

function uploadRequest(bytes: Buffer, filename: string, type: string): Request {
  const form = new FormData();
  form.append('file', new File([new Uint8Array(bytes)], filename, { type }));
  return new Request('http://localhost/api/files', { method: 'POST', body: form });
}

async function storedFileCount(): Promise<number> {
  const entries = await readdir(storageRoot, { recursive: true, withFileTypes: true });
  return entries.filter((entry) => entry.isFile()).length;
}

beforeAll(async () => {
  storageRoot = await mkdtemp(path.join(tmpdir(), 'lkps-upload-'));
  process.env.STORAGE_LOCAL_PATH = storageRoot;
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await createTestUserRow({ id: 'uploader-1', email: 'uploader-1@test.local', name: 'Uploader Satu' });
});

afterAll(async () => {
  await rm(storageRoot, { recursive: true, force: true });
});

beforeEach(async () => {
  await clearEntryTables();
  await db.delete(fileTable);
  await rm(storageRoot, { recursive: true, force: true });
  await mkdir(storageRoot, { recursive: true });
  getSessionUser.mockResolvedValue(actor('uploader-1'));
});

describe('uploadFileHandler', () => {
  it('stores a PDF: one row and one file on disk', async () => {
    const response = await uploadFileHandler(uploadRequest(samplePdfBytes(), 'bukti.pdf', 'application/pdf'));
    expect(response.status).toBe(201);

    const body = (await response.json()) as UploadedFile;
    expect(body).toMatchObject({ name: 'bukti.pdf', mime: 'application/pdf', reused: false });

    const [row] = await db.select().from(fileTable).where(eq(fileTable.id, body.id));
    expect(row).toMatchObject({ originalName: 'bukti.pdf', mime: 'application/pdf', uploadedBy: 'uploader-1' });
    expect(await storedFileCount()).toBe(1);
  });

  it('reuses the stored file when the same bytes arrive again', async () => {
    const first = (await (await uploadFileHandler(uploadRequest(samplePdfBytes(), 'bukti.pdf', 'application/pdf'))).json()) as UploadedFile;

    const response = await uploadFileHandler(uploadRequest(samplePdfBytes(), 'nama-lain.pdf', 'application/pdf'));
    const second = (await response.json()) as UploadedFile;

    expect(second.reused).toBe(true);
    expect(second.id).toBe(first.id);
    expect(await db.select().from(fileTable)).toHaveLength(1);
    expect(await storedFileCount()).toBe(1);
  });

  it('stores different bytes separately', async () => {
    await uploadFileHandler(uploadRequest(samplePdfBytes(), 'satu.pdf', 'application/pdf'));
    const response = await uploadFileHandler(uploadRequest(samplePngBytes(), 'dua.png', 'image/png'));

    expect(((await response.json()) as UploadedFile).reused).toBe(false);
    expect(await db.select().from(fileTable)).toHaveLength(2);
    expect(await storedFileCount()).toBe(2);
  });

  it('rejects a file over the size limit with 413', async () => {
    const oversize = Buffer.concat([samplePdfBytes(), Buffer.alloc(6 * 1024 * 1024)]);
    const response = await uploadFileHandler(uploadRequest(oversize, 'besar.pdf', 'application/pdf'));

    expect(response.status).toBe(413);
    expect((await response.json()).message).toBe('Ukuran file melebihi 5 MB.');
    expect(await db.select().from(fileTable)).toHaveLength(0);
  });

  it('rejects a text file renamed .pdf with 415', async () => {
    const response = await uploadFileHandler(uploadRequest(sampleTextBytes(), 'menyamar.pdf', 'application/pdf'));

    expect(response.status).toBe(415);
    expect((await response.json()).message).toBe('Jenis file tidak didukung.');
    expect(await db.select().from(fileTable)).toHaveLength(0);
    expect(await storedFileCount()).toBe(0);
  });

  it('never trusts the declared MIME type', async () => {
    const response = await uploadFileHandler(uploadRequest(samplePngBytes(), 'gambar.pdf', 'application/pdf'));
    expect(((await response.json()) as UploadedFile).mime).toBe('image/png');
  });

  it('strips path separators from the client-supplied name', async () => {
    const response = await uploadFileHandler(uploadRequest(samplePdfBytes(), '../../etc/passwd.pdf', 'application/pdf'));
    expect(((await response.json()) as UploadedFile).name).toBe('passwd.pdf');
  });

  it('refuses a signed-out caller', async () => {
    getSessionUser.mockResolvedValue(null);
    const response = await uploadFileHandler(uploadRequest(samplePdfBytes(), 'bukti.pdf', 'application/pdf'));
    expect(response.status).toBe(401);
  });

  it('rejects a cross-origin POST with 403', async () => {
    const form = new FormData();
    form.append('file', new File([new Uint8Array(samplePdfBytes())], 'bukti.pdf', { type: 'application/pdf' }));
    const request = new Request('http://localhost:3000/api/files', {
      method: 'POST',
      headers: { origin: 'https://evil.example' },
      body: form,
    });
    const response = await uploadFileHandler(request);
    expect(response.status).toBe(403);
  });

  // The evidence library is deliberately period-independent: PRD FR-15.4 exempts non-LKPS data
  // from the lock and FR-03.5 keeps it usable with no period at all. These two pin that, so a
  // later phase cannot quietly add assertPeriodOpen here. See the Objective note in
  // biblio/books/evidence_storage/upload_and_authorisation.md.
  it('still accepts an upload while the period is locked', async () => {
    const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
    const years = await db.select({ id: academicYearTable.id }).from(academicYearTable).orderBy(academicYearTable.label).limit(5);
    await db.insert(lkpsPeriodTable).values({ prodiId: prodi!.id, tsYearId: years[4]!.id, status: 'locked', lockedBy: 'uploader-1', lockedAt: new Date(), createdBy: 'uploader-1' });

    const response = await uploadFileHandler(uploadRequest(samplePdfBytes(), 'bukti.pdf', 'application/pdf'));
    expect(response.status).toBe(201);
    expect(await db.select().from(fileTable)).toHaveLength(1);
  });

  it('still accepts an upload when no period exists at all', async () => {
    expect(await db.select().from(lkpsPeriodTable)).toHaveLength(0);

    const response = await uploadFileHandler(uploadRequest(samplePdfBytes(), 'bukti.pdf', 'application/pdf'));
    expect(response.status).toBe(201);
    expect(await db.select().from(fileTable)).toHaveLength(1);
  });

  it('scopes de-duplication to the prodi', async () => {
    const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
    const first = (await (await uploadFileHandler(uploadRequest(samplePdfBytes(), 'bukti.pdf', 'application/pdf'))).json()) as UploadedFile;

    // Re-home the stored row so the next upload of the same bytes finds no match for this prodi.
    await db.update(fileTable).set({ sha256: 'other-prodi-placeholder' }).where(eq(fileTable.id, first.id));

    const second = (await (await uploadFileHandler(uploadRequest(samplePdfBytes(), 'bukti.pdf', 'application/pdf'))).json()) as UploadedFile;
    expect(second.reused).toBe(false);
    expect(second.id).not.toBe(first.id);
    expect(prodi).toBeDefined();
  });
});
