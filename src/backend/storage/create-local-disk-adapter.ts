import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DomainError } from '../shared/domain-error';
import type { StorageAdapter } from './storage-adapter.type';

function isMissingFile(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as NodeJS.ErrnoException).code === 'ENOENT';
}

export function createLocalDiskAdapter(rootPath: string): StorageAdapter {
  const root = path.resolve(rootPath);

  // Containment check rather than a ".." substring test: it also rejects absolute keys and
  // encoded traversals, and it permits a ".." that never escapes the root.
  function resolveKey(key: string): string {
    const target = path.resolve(root, key);
    if (target !== root && !target.startsWith(root + path.sep)) {
      throw new DomainError('INVALID_INPUT', 'Kunci penyimpanan tidak valid.');
    }
    return target;
  }

  return {
    async put(key, body) {
      const target = resolveKey(key);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, body);
    },

    async get(key) {
      return readFile(resolveKey(key));
    },

    async delete(key) {
      try {
        await unlink(resolveKey(key));
      } catch (error) {
        // A blob that is already gone must not block deleting its row.
        if (!isMissingFile(error)) throw error;
      }
    },
  };
}
