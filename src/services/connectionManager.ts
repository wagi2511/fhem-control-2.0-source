import { describeFhemError, FhemError, ReadOnlyFhemClient } from './fhem';
import type { Room, ServerConfig } from '../types/fhem';

export type ConnectionCallbacks = {
  onConnecting: () => void;
  onLoading: () => void;
  onSuccess: (rooms: Room[]) => void;
  onFailure: (message: string, invalidConfig: boolean) => void;
};

// Orchestrates FHEM connection attempts so only the most recent one can ever
// update the UI or be treated as "active". Reused for both the initial
// connection and every later server switch:
// - starting a new attempt aborts the previous attempt's in-flight request,
// - a late result from a superseded attempt is always discarded, even if it
//   resolves successfully after a newer attempt has already finished,
// - each attempt creates its own ReadOnlyFhemClient, so a CSRF token read
//   from one server is never attached to a request for another.
export class ConnectionManager {
  private sequence = 0;
  private abortController: AbortController | null = null;

  // Aborts any attempt still in flight without starting a new one. Used on
  // unmount.
  dispose(): void {
    this.abortController?.abort();
    this.sequence++;
  }

  async connect(config: ServerConfig, callbacks: ConnectionCallbacks): Promise<void> {
    this.abortController?.abort();
    const controller = new AbortController();
    this.abortController = controller;
    const token = ++this.sequence;
    const isCurrent = () => token === this.sequence;

    callbacks.onConnecting();
    try {
      const client = new ReadOnlyFhemClient(config);
      const rooms = await client.getRooms(() => { if (isCurrent()) callbacks.onLoading(); }, controller.signal);
      if (!isCurrent()) return;
      callbacks.onSuccess(rooms);
    } catch (cause) {
      if (!isCurrent()) return;
      callbacks.onFailure(describeFhemError(cause), cause instanceof FhemError && cause.code === 'invalid');
    }
  }
}
