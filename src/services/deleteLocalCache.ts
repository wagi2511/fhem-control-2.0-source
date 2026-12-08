import { File, Paths } from 'expo-file-system';
import { isOwnedBackupFilename } from './localBackupFiles';

export function deleteLocalBackupFiles(): void {
  let failures = 0;
  for (const entry of Paths.cache.list()) {
    if (entry instanceof File && isOwnedBackupFilename(entry.name)) {
      try { entry.delete(); } catch { failures++; }
    }
  }
  if (failures) throw new Error('Some temporary backup files could not be removed.');
}
