import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { favoriteKey, moveFavorite, toggleFavorite } from '../services/favorites';
import type { Favorite } from '../services/favorites';
import { demoFavorites } from '../services/demoSource';
import { loadFavorites, saveFavorites } from '../services/favoritesStorage';
import { useFhem } from './FhemProvider';

type FavoritesContext = {
  items: Favorite[];
  ready: boolean;
  busy: boolean;
  error: string | null;
  toggle: (item: Favorite) => Promise<void>;
  move: (item: Favorite, direction: -1 | 1) => Promise<void>;
  contains: (item: Favorite) => boolean;
  acceptBackup: (items: Favorite[]) => void;
};

const Context = createContext<FavoritesContext | null>(null);

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const { isDemo } = useFhem();
  const [items, setItems] = useState<Favorite[]>([]);
  const [demoItems, setDemoItems] = useState<Favorite[]>(demoFavorites);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current = useRef<Favorite[]>([]);
  const pending = useRef(false);

  useEffect(() => {
    let active = true;
    void loadFavorites().then((loaded) => {
      if (active) { current.current = loaded; setItems(loaded); }
    }).catch(() => { if (active) setError('favoritesUnreadable'); })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);

  const update = useCallback(async (change: (items: Favorite[]) => Favorite[]) => {
    if (!ready || error || pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      const next = change(current.current);
      if (next === current.current) return;
      await saveFavorites(next);
      current.current = next;
      setItems(next);
    } catch {
      setError('favoritesUnwritable');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }, [ready, error]);

  const toggle = useCallback(async (item: Favorite) => {
    if (isDemo) setDemoItems((list) => toggleFavorite(list, item));
    else await update((list) => toggleFavorite(list, item));
  }, [isDemo, update]);
  const move = useCallback(async (item: Favorite, direction: -1 | 1) => {
    if (isDemo) setDemoItems((list) => moveFavorite(list, item, direction));
    else await update((list) => moveFavorite(list, item, direction));
  }, [isDemo, update]);
  const visibleItems = isDemo ? demoItems : items;
  const contains = useCallback((item: Favorite) => visibleItems.some((entry) => favoriteKey(entry) === favoriteKey(item)), [visibleItems]);
  const acceptBackup = useCallback((next: Favorite[]) => { current.current = next; setItems(next); setError(null); }, []);
  return <Context.Provider value={{ items: visibleItems, ready: isDemo || ready, busy: isDemo ? false : busy,
    error: isDemo ? null : error, toggle, move, contains, acceptBackup }}>{children}</Context.Provider>;
}

export function useFavorites() {
  const value = useContext(Context);
  if (!value) throw new Error('FavoritesProvider fehlt.');
  return value;
}
