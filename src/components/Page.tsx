import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode, RefObject } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions } from 'react-native';
import type { ScrollViewInstance, ViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { viewportOverlap } from '../services/switchVisibility';
import { pageMaxWidth } from '../services/responsiveLayout';
import { createSvgMeasurement, createSvgVisibility } from '../services/svgSlots';
import { useTheme } from './theme';

type Viewport = {
  subscribe: (listener: () => void) => () => void;
  overlap: (view: ViewInstance, callback: (overlap: number) => void) => void;
};
const ViewportContext = createContext<Viewport | null>(null);
type SvgVisibility = ReturnType<typeof createSvgVisibility>;
const SvgVisibilityContext = createContext<SvgVisibility | null>(null);

export function usePageSvgVisible(ref: RefObject<ViewInstance | null>, active: boolean) {
  const visibility = useContext(SvgVisibilityContext);
  const viewport = useContext(ViewportContext);
  const id = useRef(Symbol('svg'));
  const checkRef = useRef<() => void>(() => {});
  useEffect(() => {
    const viewId = id.current;
    if (!visibility || !viewport || !active) return;
    const measurement = createSvgMeasurement((overlap) => visibility.set(viewId, overlap));
    const check = () => {
      const view = ref.current;
      if (!view) return;
      viewport.overlap(view, measurement.start());
    };
    checkRef.current = check;
    const unsubscribe = viewport.subscribe(check);
    check();
    return () => {
      measurement.dispose();
      checkRef.current = () => {};
      unsubscribe();
      visibility.remove(viewId);
    };
  }, [visibility, viewport, ref, active]);
  const subscribe = useCallback((listener: () => void) => visibility?.subscribe(listener) ?? (() => {}), [visibility]);
  const snapshot = useCallback(() => visibility?.has(id.current) ?? false, [visibility]);
  const visible = useSyncExternalStore(subscribe, snapshot, () => false);
  const check = useCallback(() => checkRef.current(), []);
  return { visible: active && visible, check };
}

// Child views measure against the actual scroll viewport, not the entire
// mounted ScrollView. This avoids polling switches far below the fold.
export function usePageVisible(ref: RefObject<ViewInstance | null>, active: boolean) {
  const viewport = useContext(ViewportContext);
  const [visible, setVisible] = useState(false);
  const check = useCallback(() => {
    if (active && ref.current && viewport) viewport.overlap(ref.current, (overlap) => setVisible(overlap > 0));
  }, [active, ref, viewport]);
  useEffect(() => {
    if (!active || !viewport) return;
    const unsubscribe = viewport.subscribe(check);
    check();
    return unsubscribe;
  }, [active, check, viewport]);
  return { visible: active && visible, check };
}

export function Page({ children, compact = false, scrollEnabled = true }: { children: ReactNode; compact?: boolean; scrollEnabled?: boolean }) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const scroll = useRef<ScrollViewInstance>(null);
  const listeners = useRef(new Set<() => void>());
  const bounds = useRef<{ top: number; height: number } | null>(null);
  const boundsGeneration = useRef(0);
  const svgVisibility = useMemo(() => createSvgVisibility(), []);
  const notify = useCallback(() => {
    if (bounds.current) { listeners.current.forEach((listener) => listener()); return; }
    const current = ++boundsGeneration.current;
    scroll.current?.measureInWindow((_x, top, _width, height) => {
      if (current !== boundsGeneration.current) return;
      bounds.current = { top, height };
      listeners.current.forEach((listener) => listener());
    });
  }, []);
  const viewport = useMemo<Viewport>(() => ({
    subscribe: (listener) => { listeners.current.add(listener); return () => { listeners.current.delete(listener); }; },
    overlap: (view, callback) => {
      const measure = (top: number, height: number) => {
        view.measureInWindow((_vx, viewTop, _vw, viewHeight) => {
          callback(viewportOverlap(viewTop, viewHeight, top, height));
        });
      };
      if (bounds.current) measure(bounds.current.top, bounds.current.height);
      else scroll.current?.measureInWindow((_x, top, _width, height) => measure(top, height));
    },
  }), []);
  return (
    <ViewportContext.Provider value={viewport}><SvgVisibilityContext.Provider value={svgVisibility}>
      <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
        <ScrollView ref={scroll} scrollEnabled={scrollEnabled} scrollEventThrottle={100} onScroll={notify}
          onLayout={() => { boundsGeneration.current++; bounds.current = null; notify(); }}
          onScrollEndDrag={notify} onMomentumScrollEnd={notify} onContentSizeChange={notify}
          contentContainerStyle={[styles.content, { maxWidth: pageMaxWidth(width) }, compact && styles.compactContent]} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </SafeAreaView>
    </SvgVisibilityContext.Provider></ViewportContext.Provider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { width: '100%', alignSelf: 'center', paddingHorizontal: 24, paddingTop: 22, paddingBottom: 44 },
  compactContent: { paddingTop: 8 },
});
