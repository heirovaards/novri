import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import type { UploadedFile } from '@shared/types/file-ref.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { samplePdfBytes } from '../../../../../tests/helpers/sample-files';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { fileTable } from '../../../db/tables/file.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { uploadFileHandler } = await import('./upload-file.handler');
const { downloadFileHandler } = await import('./download-file.handler');

const db = getTestDb();
let storageRoot: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId: 'unused', dosenId: null, mustChangePassword: false };
}

async function uploadAs(user: SessionUser, filename = 'bukti.pdf'): Promise<UploadedFile> {
  getSessionUser.mockResolvedValue(user);
  const form = new FormData();
  form.append('file', new File([new Uint8Array(samplePdfBytes())], filename, { type: 'application/pdf' }));
  return (await (await uploadFileHandler(new Request('http://localhost/api/files', { method: 'POST', body: form }))).json()) as UploadedFile;
}

function download(fileId: string): Promise<Response> {
  return downloadFileHandler(new Request(`http://localhost/api/files/${fileId}`), { params: Promise.resolve({ fileId }) });
}

beforeAll(async () => {
  storageRoot = await mkdtemp(path.join(tmpdir(), 'lkps-download-'));
  process.env.STORAGE_LOCAL_PATH = storageRoot;
  await seedOrganisation(db);
  await createTestUserRow({ id: 'dtpr-a', email: 'dtpr-a@test.local', name: 'DTPR A' });
  await createTestUserRow({ id: 'dtpr-b', email: 'dtpr-b@test.local', name: 'DTPR B' });
  await createTestUserRow({ id: 'kaprodi-x', email: 'kaprodi-x@test.local', name: 'Kaprodi X' });
});

afterAll(async () => {
  await rm(storageRoot, { recursive: true, force: true });
});

beforeEach(async () => {
  await db.delete(fileTable);
  await rm(storageRoot, { recursive: true, force: true });
  await mkdir(storageRoot, { recursive: true });
});

describe('downloadFileHandler', () => {
  it('serves the bytes to the uploader with the documented headers', async () => {
    const uploaded = await uploadAs(actor('dtpr-a', ['dtpr']));

    const response = await download(uploaded.id);
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('application/pdf');
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect(response.headers.get('Content-Disposition')).toContain('inline; filename="bukti.pdf"');
    expect(Buffer.from(await response.arrayBuffer())).toEqual(samplePdfBytes());
  });

  it('allows another DTPR under PRD §5 D-21 and refuses a caller with no roles', async () => {
    const uploaded = await uploadAs(actor('dtpr-a', ['dtpr']));

    getSessionUser.mockResolvedValue(actor('dtpr-b', ['dtpr']));
    expect((await download(uploaded.id)).status).toBe(200);

    getSessionUser.mockResolvedValue(actor('dtpr-b', []));
    expect((await download(uploaded.id)).status).toBe(403);
  });

  it('allows Kaprodi any file of the prodi', async () => {
    const uploaded = await uploadAs(actor('dtpr-a', ['dtpr']));

    getSessionUser.mockResolvedValue(actor('kaprodi-x', ['kaprodi']));
    expect((await download(uploaded.id)).status).toBe(200);
  });

  it('refuses a signed-out caller', async () => {
    const uploaded = await uploadAs(actor('dtpr-a', ['dtpr']));

    getSessionUser.mockResolvedValue(null);
    expect((await download(uploaded.id)).status).toBe(401);
  });

  it('answers 404 for an unknown file', async () => {
    getSessionUser.mockResolvedValue(actor('kaprodi-x', ['kaprodi']));
    expect((await download('11111111-2222-3333-4444-555555555555')).status).toBe(404);
  });

  it('encodes a non-ASCII file name in both forms', async () => {
    const uploaded = await uploadAs(actor('dtpr-a', ['dtpr']), 'Surat Keputusan — Pendirian.pdf');

    const disposition = (await download(uploaded.id)).headers.get('Content-Disposition') ?? '';
    expect(disposition).toContain("filename*=UTF-8''");
    expect(disposition).toMatch(/filename="[\x20-\x7e]*"/);
  });
});
