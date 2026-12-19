import { PassThrough, Readable } from 'node:stream';
import { ZipArchive } from 'archiver';
import type { StorageAdapter } from '../../storage/storage-adapter.type';

export type ZipEvidenceFile = {
  fileId: string;
  originalName: string;
  storageKey: string;
  zipPath: string;
};

export type BuildEvidenceZipInput = {
  workbookFilename: string;
  workbookBuffer: Buffer;
  files: ZipEvidenceFile[];
  storage: StorageAdapter;
};

/**
 * Streams a ZIP archive containing the compiled workbook at its root and every referenced evidence
 * file / period attachment under `bukti/<code>/<row>-<safe-name>` or `bukti/lampiran/`.
 *
 * Files missing on disk are skipped rather than aborting the export, and recorded in
 * `bukti/_tidak-ditemukan.txt` (Phase 16 step 7). The ZIP is piped straight into a streaming Web
 * `ReadableStream` so the full archive is never buffered in memory.
 */
export function buildEvidenceZip(input: BuildEvidenceZipInput): ReadableStream<Uint8Array> {
  const passThrough = new PassThrough();
  const archive = new ZipArchive({ zlib: { level: 6 } });

  archive.on('error', (error) => {
    passThrough.destroy(error);
  });

  archive.pipe(passThrough);

  void (async () => {
    try {
      archive.append(input.workbookBuffer, { name: input.workbookFilename });

      const seenPaths = new Set<string>([input.workbookFilename]);
      const missingEntries: string[] = [];

      for (const file of input.files) {
        if (seenPaths.has(file.zipPath)) continue;
        seenPaths.add(file.zipPath);

        try {
          const bytes = await input.storage.get(file.storageKey);
          archive.append(bytes, { name: file.zipPath });
        } catch {
          missingEntries.push(`${file.zipPath} (${file.originalName})`);
        }
      }

      if (missingEntries.length > 0) {
        const manifest = [
          'Berkas bukti berikut tidak ditemukan di penyimpanan saat ekspor:',
          '',
          ...missingEntries,
          '',
        ].join('\n');
        archive.append(Buffer.from(manifest, 'utf8'), { name: 'bukti/_tidak-ditemukan.txt' });
      }

      await archive.finalize();
    } catch (error) {
      passThrough.destroy(error instanceof Error ? error : new Error(String(error)));
    }
  })();

  return Readable.toWeb(passThrough) as ReadableStream<Uint8Array>;
}
