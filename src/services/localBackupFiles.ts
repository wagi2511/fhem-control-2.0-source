// Only files created by BackupSettings in the app's own cache root.
export const isOwnedBackupFilename = (name: string): boolean =>
  /^fhem-control-einstellungen-\d+\.json$/.test(name);
