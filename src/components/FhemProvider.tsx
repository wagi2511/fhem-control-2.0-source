import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { loadPlotHeight, loadPlotMode, savePlotHeight, savePlotMode } from '../services/config';
import { loadDemoChoice, saveDemoChoice } from '../services/demoChoice';
import { DemoSource, demoConfig, demoProfileId } from '../services/demoSource';
import type { DisplaySource } from '../services/demoSource';
import { liveDisplaySource } from '../services/displaySource';
import { defaultPlotHeight } from '../services/svgSettings';
import { ConnectionManager } from '../services/connectionManager';
import { describeFhemAddress, normalizeFhemUrl, ReadOnlyFhemClient } from '../services/fhem';
import { addServerProfile, findActiveProfile, removeServerProfile, selectServerProfile, updateServerProfile } from '../services/serverProfiles';
import type { ServerStore } from '../services/serverProfiles';
import { backupServerStore } from '../services/settingsBackup';
import type { SettingsBackup } from '../services/settingsBackup';
import { loadServerStore, saveServerStore } from '../services/serverStorage';
import type { PlotMode, Room, ServerConfig, ServerProfile } from '../types/fhem';
import { useLanguage } from '../i18n/LanguageProvider';

type ConnectionState = 'connecting' | 'loading' | 'online' | 'offline' | 'invalid';
type FhemContextValue = {
  config: ServerProfile;
  profiles: ServerProfile[];
  activeProfileId: string;
  ready: boolean;
  status: ConnectionState;
  connectedProfile: ServerProfile | null;
  error: string | null;
  connectionUrl: string | null;
  rooms: Room[];
  isDemo: boolean;
  showWelcome: boolean;
  dataSource: DisplaySource;
  enterDemo: () => Promise<void>;
  exitDemo: () => Promise<void>;
  chooseServerSetup: () => Promise<void>;
  plotMode: PlotMode;
  plotHeight: number;
  svgReady: boolean;
  changePlotMode: (mode: PlotMode) => Promise<void>;
  changePlotHeight: (height: number) => Promise<void>;
  refresh: () => Promise<void>;
  selectServer: (id: string) => Promise<void>;
  addServer: (config: ServerConfig) => Promise<void>;
  updateServer: (id: string, config: ServerConfig) => Promise<void>;
  removeServer: (id: string) => Promise<void>;
  acceptBackup: (backup: SettingsBackup) => void;
};

const FhemContext = createContext<FhemContextValue | null>(null);
// Placeholder shown only until the stored server list has loaded.
const placeholderProfile: ServerProfile = { id: '', name: 'Zuhause', url: '', username: '', password: '' };
const placeholderStore: ServerStore = { profiles: [placeholderProfile], activeId: '' };

function normalizeDraft(draft: ServerConfig): ServerConfig {
  return { ...draft, name: draft.name.trim() || 'Zuhause', url: normalizeFhemUrl(draft.url) };
}

export function FhemProvider({ children }: { children: ReactNode }) {
  const { t } = useLanguage();
  const [store, setStore] = useState<ServerStore>(placeholderStore);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<ConnectionState>('connecting');
  const [connectedProfile, setConnectedProfile] = useState<ServerProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connectionUrl, setConnectionUrl] = useState<string | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [isDemo, setIsDemo] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [plotMode, setPlotMode] = useState<PlotMode>('original');
  const [plotHeight, setPlotHeight] = useState(defaultPlotHeight);
  const [svgReady, setSvgReady] = useState(false);
  const storeRef = useRef(store);
  const manager = useRef(new ConnectionManager());
  const demoSource = useRef<DemoSource | null>(null);
  if (!demoSource.current) demoSource.current = new DemoSource(setRooms);

  // Every call supersedes whatever connection attempt is still running (see
  // ConnectionManager): the old request is aborted and, even if it still
  // resolves afterwards, its CSRF token and result are discarded.
  const connect = useCallback((target: ServerProfile, options?: { resetRooms?: boolean }): Promise<void> => {
    if (options?.resetRooms) {
      // Drop the previous server's rooms, SVGs and device states immediately,
      // instead of leaving them visible until the new connection resolves.
      // A neutral loading state never exposes data from another source.
      setRooms([]);
      setIsDemo(false);
    }
    if (target.username && !target.password) {
      manager.current.dispose();
      setConnectedProfile(null);
      setRooms([]);
      setIsDemo(false);
      setStatus('invalid');
      setError('missingPassword');
      return Promise.resolve();
    }
    setConnectionUrl(describeFhemAddress(target.url));
    return manager.current.connect(target, {
      onConnecting: () => { setConnectedProfile(null); setStatus('connecting'); setError(null); },
      onLoading: () => setStatus('loading'),
      onSuccess: (liveRooms) => { setConnectedProfile(target); setRooms(liveRooms); setIsDemo(false); setStatus('online'); },
      onFailure: (message, invalidConfig) => {
        setConnectedProfile(null);
        setRooms([]);
        setIsDemo(false);
        setError(message);
        setStatus(invalidConfig ? 'invalid' : 'offline');
      },
    });
  }, []);

  useEffect(() => {
    let active = true;
    const connectionManager = manager.current;
    Promise.all([loadServerStore(), loadDemoChoice()]).then(([loaded, choice]) => {
      if (!active) return;
      storeRef.current = loaded;
      setStore(loaded);
      setReady(true);
      const profile = findActiveProfile(loaded);
      if (choice === 'demo') {
        manager.current.dispose();
        setIsDemo(true);
        setRooms(demoSource.current!.getRooms());
        setStatus('online');
        setError(null);
      } else if (profile.url) {
        void connect(profile);
      } else if (choice === 'server') {
        setRooms([]);
        setStatus('invalid');
      } else {
        setRooms([]);
        setStatus('invalid');
        setShowWelcome(true);
      }
    }).catch(() => {
      if (!active) return;
      setReady(true);
      setConnectionUrl(null);
      setError('settingsUnreadable');
      setStatus('offline');
    });
    // Plot preferences must not delay the established FHEM connection path.
    void Promise.all([
      loadPlotMode().catch(() => 'original' as PlotMode),
      loadPlotHeight().catch(() => defaultPlotHeight),
    ]).then(([mode, height]) => {
      if (!active) return;
      setPlotMode(mode);
      setPlotHeight(height);
      setSvgReady(true);
    });
    return () => { active = false; connectionManager.dispose(); };
  }, [connect]);

  const persist = useCallback(async (next: ServerStore) => {
    storeRef.current = next;
    setStore(next);
    await saveServerStore(next);
  }, []);

  const refresh = useCallback(() => isDemo ? Promise.resolve() : connect(findActiveProfile(storeRef.current)), [connect, isDemo]);

  const enterDemo = useCallback(async () => {
    await saveDemoChoice('demo');
    manager.current.dispose();
    demoSource.current!.reset();
    setIsDemo(true);
    setConnectedProfile(null);
    setConnectionUrl(null);
    setError(null);
    setStatus('online');
    setShowWelcome(false);
  }, []);

  const exitDemo = useCallback(async () => {
    await saveDemoChoice('server');
    manager.current.dispose();
    setIsDemo(false);
    setConnectedProfile(null);
    setRooms([]);
    setStatus('invalid');
    const profile = findActiveProfile(storeRef.current);
    if (profile.url) await connect(profile);
  }, [connect]);

  const chooseServerSetup = useCallback(async () => {
    await saveDemoChoice('server');
    setShowWelcome(false);
    setStatus('invalid');
  }, []);

  const selectServer = useCallback(async (id: string) => {
    const current = storeRef.current;
    if (id === current.activeId && !isDemo) return;
    if (id === current.activeId && isDemo) return exitDemo();
    if (isDemo) {
      await saveDemoChoice('server');
      setIsDemo(false);
    }
    const next = selectServerProfile(current, id);
    await persist(next);
    await connect(findActiveProfile(next), { resetRooms: true });
  }, [connect, persist, isDemo, exitDemo]);

  const addServer = useCallback(async (draft: ServerConfig) => {
    const normalized = normalizeDraft(draft);
    new ReadOnlyFhemClient(normalized); // Validates credential/protocol rules before anything is saved.
    await persist(addServerProfile(storeRef.current, normalized));
  }, [persist]);

  const updateServer = useCallback(async (id: string, draft: ServerConfig) => {
    const normalized = normalizeDraft(draft);
    new ReadOnlyFhemClient(normalized);
    const current = storeRef.current;
    const next = updateServerProfile(current, id, normalized);
    await persist(next);
    if (id === current.activeId && !isDemo) await connect(findActiveProfile(next));
  }, [connect, persist, isDemo]);

  const removeServer = useCallback(async (id: string) => {
    const current = storeRef.current;
    const wasActive = current.activeId === id;
    const next = removeServerProfile(current, id);
    await persist(next);
    if (wasActive && !isDemo) await connect(findActiveProfile(next), { resetRooms: true });
  }, [connect, persist, isDemo]);

  const changePlotMode = useCallback(async (mode: PlotMode) => {
    await savePlotMode(mode);
    setPlotMode(mode);
  }, []);
  const changePlotHeight = useCallback(async (height: number) => {
    await savePlotHeight(height);
    setPlotHeight(height);
  }, []);
  const liveConfig = ready ? findActiveProfile(store) : { ...findActiveProfile(store), name: t('placeholderHome') };
  const config = isDemo ? demoConfig : liveConfig;
  const dataSource = useMemo(() => isDemo ? demoSource.current! : liveDisplaySource(liveConfig),
    [isDemo, liveConfig.id, liveConfig.url, liveConfig.username, liveConfig.password]);
  const acceptBackup = useCallback((backup: SettingsBackup) => {
    const next = backupServerStore(backup);
    manager.current.dispose();
    storeRef.current = next;
    setConnectedProfile(null);
    setConnectionUrl(null);
    setRooms([]);
    setIsDemo(false);
    setShowWelcome(false);
    void saveDemoChoice('server').catch(() => {});
    setStore(next);
    setStatus('invalid');
    setError('credentialsAfterRestore');
    setPlotMode(backup.svg.mode);
    setPlotHeight(backup.svg.height);
    setSvgReady(true);
  }, []);

  return <FhemContext.Provider value={{
    config, profiles: store.profiles, activeProfileId: isDemo ? demoProfileId : store.activeId,
    ready, status, connectedProfile, error, connectionUrl, rooms, isDemo, showWelcome, dataSource,
    enterDemo, exitDemo, chooseServerSetup, plotMode, plotHeight, svgReady,
    changePlotMode, changePlotHeight,
    refresh, selectServer, addServer, updateServer, removeServer, acceptBackup,
  }}>{children}</FhemContext.Provider>;
}

export function useFhem() {
  const context = useContext(FhemContext);
  if (!context) throw new Error('FhemProvider fehlt.');
  return context;
}
