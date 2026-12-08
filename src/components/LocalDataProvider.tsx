import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { deleteLocalBackupFiles } from '../services/deleteLocalCache';
import { localDataStorage } from '../services/localDataStorage';

type Phase = 'idle' | 'deleting' | 'failed' | 'deleted';
type LocalDataContextValue = {
  phase: Phase;
  failedKeys: string[];
  cacheFailed: boolean;
  revision: number;
  deleteAll: () => Promise<void>;
};

const Context = createContext<LocalDataContextValue | null>(null);

export function LocalDataProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [failedKeys, setFailedKeys] = useState<string[]>([]);
  const [cacheFailed, setCacheFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const pending = useRef(false);

  const deleteAll = useCallback(async () => {
    if (pending.current || phase === 'deleted') return;
    pending.current = true;
    setPhase('deleting');
    setFailedKeys([]);
    setCacheFailed(false);
    // Lock Keychain writes synchronously before a pending provider can save.
    const deletion = localDataStorage.deleteAll();
    setRevision((value) => value + 1); // Unmount old providers and discard their in-memory secrets.
    try {
      const failed = await deletion;
      let fileError = false;
      try { deleteLocalBackupFiles(); } catch { fileError = true; }
      setFailedKeys(failed);
      setCacheFailed(fileError);
      setPhase(failed.length || fileError ? 'failed' : 'deleted');
    } catch {
      setFailedKeys(['unknown']);
      setPhase('failed');
    } finally {
      pending.current = false;
    }
  }, [phase]);

  return <Context.Provider value={{ phase, failedKeys, cacheFailed, revision, deleteAll }}>{children}</Context.Provider>;
}

export function useLocalData() {
  const value = useContext(Context);
  if (!value) throw new Error('LocalDataProvider is missing.');
  return value;
}
