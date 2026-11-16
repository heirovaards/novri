import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DomainError } from '../shared/domain-error';
import { createLocalDiskAdapter } from './create-local-disk-adapter';

let root: string;

beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'lkps-storage-'));
});

afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('createLocalDiskAdapter', () => {
  it('writes a file, creating its directories', async () => {
    const storage = createLocalDiskAdapter(root);
    await storage.put('prodi/2026/11/berkas.pdf', Buffer.from('isi berkas'), 'application/pdf');
    expect(await readFile(path.join(root, 'prodi/2026/11/berkas.pdf'), 'utf8')).toBe('isi berkas');
  });

  it('reads back exactly what was written', async () => {
    const storage = createLocalDiskAdapter(root);
    const body = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff]);
    await storage.put('prodi/2026/11/bytes.png', body, 'image/png');
    expect(await storage.get('prodi/2026/11/bytes.png')).toEqual(body);
  });

  it('deletes a file', async () => {
    const storage = createLocalDiskAdapter(root);
    await storage.put('prodi/hapus.pdf', Buffer.from('x'), 'application/pdf');
    await storage.delete('prodi/hapus.pdf');
    await expect(storage.get('prodi/hapus.pdf')).rejects.toThrow();
  });

  it('treats deleting an already-missing file as done', async () => {
    const storage = createLocalDiskAdapter(root);
    await expect(storage.delete('prodi/tidak-ada.pdf')).resolves.toBeUndefined();
  });

  it.each([['../escape.pdf'], ['prodi/../../escape.pdf'], ['a/b/../../../escape.pdf']])('refuses the traversing key %s', async (key) => {
    const storage = createLocalDiskAdapter(root);
    await expect(storage.put(key, Buffer.from('x'), 'application/pdf')).rejects.toBeInstanceOf(DomainError);
  });

  it('allows a ".." that stays inside the root', async () => {
    const storage = createLocalDiskAdapter(root);
    await storage.put('prodi/sub/../aman.pdf', Buffer.from('aman'), 'application/pdf');
    expect(await readFile(path.join(root, 'prodi/aman.pdf'), 'utf8')).toBe('aman');
  });
});
