import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { WebView } from 'react-native-webview';
import { createSvgInlineLoad } from '../services/svgInlineLoad';
import { svgPanActive } from '../services/svgPresentation';
import { useLanguage } from '../i18n/LanguageProvider';

const loadTimeoutMs = 12_000;

export function SvgInlineWebView({ html, width, height, background, preview, zoomed, onZoomChange, onFailure, accent, secondary }: {
  html: string; width: number; height: number; background: string; preview: boolean; zoomed: boolean;
  onZoomChange: (zoomed: boolean) => void; onFailure: () => void; accent: string; secondary: string;
}) {
  const { t } = useLanguage();
  const [attempt, setAttempt] = useState(0);
  const [rendered, setRendered] = useState(false);
  const source = useMemo(() => ({ html }), [html]);
  const cycle = useRef(createSvgInlineLoad());
  const active = useRef<{ attempt: number; token: number } | null>(null);
  const failRef = useRef<() => void>(() => {});
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onFailureRef = useRef(onFailure);
  useEffect(() => { onFailureRef.current = onFailure; }, [onFailure]);
  useEffect(() => () => onZoomChange(false), [onZoomChange]);

  useLayoutEffect(() => {
    const currentCycle = cycle.current;
    const token = currentCycle.start();
    active.current = { attempt, token };
    const fail = () => {
      const outcome = currentCycle.failed(token);
      if (outcome === 'ignored') return;
      active.current = null;
      if (outcome === 'retry') { setRendered(false); setAttempt(attempt + 1); }
      else onFailureRef.current();
    };
    failRef.current = fail;
    const timer = setTimeout(fail, loadTimeoutMs);
    timerRef.current = timer;
    return () => {
      clearTimeout(timer);
      if (timerRef.current === timer) timerRef.current = null;
      if (active.current?.token === token) { currentCycle.abort(); active.current = null; }
      if (failRef.current === fail) failRef.current = () => {};
    };
  }, [attempt]);

  return <View style={{ width, height }}>
    <WebView key={attempt} pointerEvents={preview ? 'none' : 'auto'}
      style={{ width, height, flex: 0, backgroundColor: background }} source={source} originWhitelist={['*']} javaScriptEnabled={false}
      scrollEnabled nestedScrollEnabled={zoomed} setBuiltInZoomControls
      directionalLockEnabled={false} bounces={false} overScrollMode="never"
      automaticallyAdjustContentInsets={false} contentInsetAdjustmentBehavior="never"
      onLoadStart={() => { if (active.current?.attempt === attempt && cycle.current.phase() === 'loading') setRendered(false); }}
      onLoad={() => {
        const request = active.current;
        if (request?.attempt !== attempt || !cycle.current.loaded(request.token)) return;
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = null;
        setRendered(true);
      }}
      onScroll={(event: NativeSyntheticEvent<NativeScrollEvent>) => onZoomChange(svgPanActive(event.nativeEvent))}
      onError={() => { if (active.current?.attempt === attempt) failRef.current(); }}
      onShouldStartLoadWithRequest={(request) => !/^https?:/i.test(request.url)}
    />
    {!rendered && <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.loading, { backgroundColor: background }]}>
       <ActivityIndicator size="small" color={accent} /><Text style={{ color: secondary }}>{t('chartRendering')}</Text>
    </View>}
  </View>;
}

const styles = StyleSheet.create({ loading: { alignItems: 'center', justifyContent: 'center', gap: 8 } });
