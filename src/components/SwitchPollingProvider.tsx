import { createContext, useContext, useEffect, useMemo } from 'react';
import type { ReactNode } from 'react';
import { ReadOnlyFhemClient } from '../services/fhem';
import { canPollSwitches, createSwitchPolling } from '../services/switchPolling';
import { useAppForeground } from './useAppForeground';
import { useFhem } from './FhemProvider';

type Polling = ReturnType<typeof createSwitchPolling>;
const Context = createContext<Polling | null>(null);

export function SwitchPollingProvider({ children }: { children: ReactNode }) {
  const { config, activeProfileId, connectedProfile, status, isDemo } = useFhem();
  const foreground = useAppForeground();
  const polling = useMemo(() => {
    if (!config.url) return createSwitchPolling(async () => []);
    let client: ReadOnlyFhemClient;
    try {
      client = new ReadOnlyFhemClient(config);
    } catch {
      // The connection manager displays invalid stored profiles. The poller
      // must not crash the navigator before that error can be shown.
      return createSwitchPolling(async () => []);
    }
    return createSwitchPolling((names, signal) => client.getSwitchDevices(names, signal));
    // Replace the entire scheduler when the server or its credentials change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProfileId, config.url, config.username, config.password]);

  // React Strict Mode may replay effect cleanup/setup in development; the
  // scheduler must be usable again after the replay, not left disposed.
  useEffect(() => {
    polling.resume();
    return () => polling.dispose();
  }, [polling]);
  useEffect(() => {
    // A new profile can be published while SecureStore persists it, before
    // connect() runs. Never poll its devices until *that exact* profile is online.
    polling.setForeground(canPollSwitches(config, connectedProfile, status, foreground, isDemo));
    return () => polling.setForeground(false);
  }, [polling, foreground, status, isDemo, connectedProfile, config]);

  return <Context.Provider value={polling}>{children}</Context.Provider>;
}

export function useSwitchPolling() {
  const polling = useContext(Context);
  if (!polling) throw new Error('SwitchPollingProvider fehlt.');
  return polling;
}
