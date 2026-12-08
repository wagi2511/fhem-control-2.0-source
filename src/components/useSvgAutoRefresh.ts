import { useEffect } from 'react';
import { createSvgAutoRefresh } from '../services/svgAutoRefresh';

export function useSvgAutoRefresh(active: boolean, refresh: () => Promise<void>) {
  useEffect(() => {
    if (!active) return;
    const scheduler = createSvgAutoRefresh(refresh);
    scheduler.start();
    return () => scheduler.stop();
  }, [active, refresh]);
}
