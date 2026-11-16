import { createLocalDiskAdapter } from './create-local-disk-adapter';
import type { StorageAdapter } from './storage-adapter.type';

export function getStorage(): StorageAdapter {
  return createLocalDiskAdapter(process.env.STORAGE_LOCAL_PATH ?? './.data/uploads');
}
