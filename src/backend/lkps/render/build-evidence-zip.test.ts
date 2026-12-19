import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { StorageAdapter } from '../../storage/storage-adapter.type';
import { buildEvidenceZip } from './build-evidence-zip';

async function readStreamToBuffer(stream: ReadableStream<Uint8Array>): Promise<Buffer> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
  }
  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)));
}

/** Minimal ZIP central-directory parser for test assertions without adding a zip-reader dep. */
function listZipEntries(zipBuffer: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>();
  let offset = 0;

  while (offset < zipBuffer.length - 4) {
    if (zipBuffer.readUInt32LE(offset) !== 0x02014b50) {
      offset += 1;
      continue;
    }
    const compressionMethod = zipBuffer.readUInt16LE(offset + 10);
    const compressedSize = zipBuffer.readUInt32LE(offset + 20);
    const nameLen = zipBuffer.readUInt16LE(offset + 28);
    const extraLen = zipBuffer.readUInt16LE(offset + 30);
    const commentLen = zipBuffer.readUInt16LE(offset + 32);
    const localHeaderOffset = zipBuffer.readUInt32LE(offset + 42);
    const name = zipBuffer.subarray(offset + 46, offset + 46 + nameLen).toString('utf8');

    const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const rawData = zipBuffer.subarray(dataStart, dataStart + compressedSize);
    const content = compressionMethod === 8 ? inflateRawSync(rawData) : Buffer.from(rawData);

    entries.set(name, content);
    offset += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
}

describe('buildEvidenceZip', () => {
  it('streams the workbook, evidence files, lampiran, and records missing blobs in _tidak-ditemukan.txt', async () => {
    const blobs = new Map<string, Buffer>([
      ['k1', Buffer.from('pdf-bytes-1')],
      ['k2', Buffer.from('roadmap-bytes')],
    ]);

    const storage: StorageAdapter = {
      put: async () => {},
      delete: async () => {},
      get: async (key) => {
        const found = blobs.get(key);
        if (!found) throw new Error(`ENOENT: ${key}`);
        return found;
      },
    };

    const stream = buildEvidenceZip({
      workbookFilename: 'LKPS - Sistem Informasi - TS 2025-2026 - Lengkap - 2026-12-11.xlsx',
      workbookBuffer: Buffer.from('xlsx-payload'),
      files: [
        { fileId: 'f1', originalName: 'sk.pdf', storageKey: 'k1', zipPath: 'bukti/3.A.2/1-sk.pdf' },
        { fileId: 'f1', originalName: 'sk.pdf', storageKey: 'k1', zipPath: 'bukti/3.A.2/2-sk.pdf' },
        { fileId: 'f2', originalName: 'roadmap.pdf', storageKey: 'k2', zipPath: 'bukti/lampiran/roadmap.pdf' },
        { fileId: 'f3', originalName: 'hilang.pdf', storageKey: 'missing-key', zipPath: 'bukti/1.B/1-hilang.pdf' },
      ],
      storage,
    });

    const zipBytes = await readStreamToBuffer(stream);
    const entries = listZipEntries(zipBytes);

    expect(entries.get('LKPS - Sistem Informasi - TS 2025-2026 - Lengkap - 2026-12-11.xlsx')?.toString()).toBe('xlsx-payload');
    expect(entries.get('bukti/3.A.2/1-sk.pdf')?.toString()).toBe('pdf-bytes-1');
    expect(entries.get('bukti/3.A.2/2-sk.pdf')?.toString()).toBe('pdf-bytes-1');
    expect(entries.get('bukti/lampiran/roadmap.pdf')?.toString()).toBe('roadmap-bytes');
    expect(entries.has('bukti/1.B/1-hilang.pdf')).toBe(false);

    const missingManifest = entries.get('bukti/_tidak-ditemukan.txt')?.toString('utf8');
    expect(missingManifest).toContain('bukti/1.B/1-hilang.pdf (hilang.pdf)');
  });
});
