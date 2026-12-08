import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { ViewInstance } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { inlineSvgHeight, svgDocument } from '../services/svgPresentation';
import { svgInlineSourceKey } from '../services/svgInlineLoad';
import { canOpenFavoriteSvg } from '../services/favorites';
import type { PlotMode, SvgGraphic, SvgPlot } from '../types/fhem';
import { useTheme } from './theme';
import { usePageSvgVisible } from './Page';
import { SvgInlineWebView } from './SvgInlineWebView';
import { useLanguage } from '../i18n/LanguageProvider';
import { localizeDiagnostic } from '../i18n/diagnostics';

export function FhemSvg({ plot, title, graphic, error, loading, queued, onReload, onZoomChange, mode, preview = false, active = true, favorite, onToggleFavorite }: {
  plot: SvgPlot; title: string; graphic?: SvgGraphic; error?: string; loading: boolean; queued: boolean;
  onReload: () => void; onZoomChange: (deviceName: string, zoomed: boolean) => void; mode: PlotMode;
  preview?: boolean; active?: boolean; favorite?: boolean; onToggleFavorite?: () => void;
}) {
  const { colors, isDark } = useTheme();
  const { t } = useLanguage();
  const { width: windowWidth } = useWindowDimensions();
  const [width, setWidth] = useState(Math.min(windowWidth, 640));
  const [fullscreen, setFullscreen] = useState(false);
  const card = useRef<ViewInstance>(null);
  const [renderProblem, setRenderProblem] = useState<{ source: string; message: string } | null>(null);
  const [fullscreenError, setFullscreenError] = useState<string | null>(null);
  const [fullscreenLayout, setFullscreenLayout] = useState<'fit' | 'native'>('fit');
  const [fullscreenSize, setFullscreenSize] = useState<{ width: number; height: number } | null>(null);
  const [inlineZoomed, setInlineZoomed] = useState(false);
  const inlineZoomedRef = useRef(false);
  const modernDark = mode === 'modern' && isDark;
  const document = useMemo(() => graphic ? svgDocument(graphic, mode, 'fit', undefined, modernDark) : null, [graphic, mode, modernDark]);
  const inlineSource = useMemo(() => document ? { html: document.html } : null, [document]);
  const sourceKey = useMemo(() => svgInlineSourceKey(inlineSource?.html ?? ''), [inlineSource]);
  const renderError = renderProblem?.source === sourceKey ? renderProblem.message : null;
  const displayError = error ?? (renderError ? t('chartRenderFailed') : null);
  const { visible, check } = usePageSvgVisible(card, !!graphic && !fullscreen && active && !loading && !displayError);
  const fullscreenDocument = useMemo(() => graphic && fullscreen && fullscreenSize
    ? svgDocument(graphic, mode, fullscreenLayout, fullscreenSize, modernDark) : null,
    [graphic, mode, fullscreen, fullscreenLayout, fullscreenSize, modernDark]);
  const inlineBackground = document?.modernApplied && modernDark ? colors.card : '#FFFFFF';
  const fullscreenBackground = fullscreenDocument?.modernApplied && modernDark ? colors.card : '#FFFFFF';

  useEffect(() => () => { onZoomChange(plot.deviceName, false); }, [onZoomChange, plot.deviceName]);

  const onInlineZoom = useCallback((zoomed: boolean) => {
    if (zoomed === inlineZoomedRef.current) return;
    inlineZoomedRef.current = zoomed;
    setInlineZoomed(zoomed);
    onZoomChange(plot.deviceName, zoomed);
  }, [onZoomChange, plot.deviceName]);

  const releaseInlineZoom = () => {
    if (!inlineZoomedRef.current) return;
    onInlineZoom(false);
  };

  const reload = () => {
    releaseInlineZoom();
    setRenderProblem(null);
    setFullscreenError(null);
    onReload();
  };

  return (
    <View ref={card} collapsable={false} style={[styles.card, { backgroundColor: colors.card }]} onLayout={(event) => { setWidth(event.nativeEvent.layout.width); check(); }}>
      <View style={styles.heading}>
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>{title}</Text>
         {onToggleFavorite && <Pressable accessibilityRole="button" accessibilityLabel={t(favorite ? 'removeFavorite' : 'addFavorite', { name: title })}
          onPress={onToggleFavorite} style={styles.iconButton}>
          <Ionicons name={favorite ? 'star' : 'star-outline'} size={21} color={colors.accent} />
        </Pressable>}
         {!preview && <Pressable accessibilityRole="button" accessibilityLabel={t('refreshNamed', { name: title })} disabled={loading || queued || !plot.url} onPress={reload} style={styles.iconButton}>
          <Ionicons name="refresh-outline" size={21} color={colors.accent} />
        </Pressable>}
         {graphic && !preview && <Pressable accessibilityRole="button" accessibilityLabel={t('openFullscreen', { name: title })} onPress={() => { releaseInlineZoom(); setFullscreenError(null); setFullscreenLayout('fit'); setFullscreen(true); }} style={styles.iconButton}>
          <Ionicons name="expand-outline" size={21} color={colors.accent} />
        </Pressable>}
      </View>
       {graphic && mode === 'modern' && !document?.modernApplied && <Text style={[styles.group, { color: colors.secondary }]}>{t('displayOriginal')}</Text>}
       {queued && <Text style={[styles.error, { color: colors.secondary }]}>{t('waitingLoad')}</Text>}
       {loading && <View style={styles.message}><ActivityIndicator color={colors.accent} /><Text style={{ color: colors.secondary }}>{t('chartLoading')}</Text></View>}
       {displayError && <Text style={[styles.error, { color: colors.secondary }]}>{localizeDiagnostic(displayError)}</Text>}
       {renderError && !error && graphic && <Pressable accessibilityRole="button" accessibilityLabel={t('renderWithoutRequest', { name: title })}
        onPress={() => setRenderProblem(null)} style={styles.retry}>
         <Text style={{ color: colors.accent }}>{t('retryRender')}</Text>
      </Pressable>}
      {graphic && !loading && !displayError && !fullscreen && <View style={{ height: inlineSvgHeight(graphic, width) }}>
        {visible && <SvgInlineWebView key={`${plot.deviceName}:${sourceKey}`} html={inlineSource!.html} width={width}
          height={inlineSvgHeight(graphic, width)} background={inlineBackground} preview={preview} zoomed={inlineZoomed}
           onZoomChange={onInlineZoom} onFailure={() => { releaseInlineZoom(); setRenderProblem({ source: sourceKey, message: 'chartRenderFailed' }); }}
          accent={colors.accent} secondary={colors.secondary} />}
        {preview && canOpenFavoriteSvg(graphic, displayError ?? undefined) &&
           <Pressable accessibilityRole="button" accessibilityLabel={t('openFullscreen', { name: title })} onPress={() => { setFullscreenError(null); setFullscreen(true); }} style={StyleSheet.absoluteFill} />}
      </View>}
      <Modal visible={fullscreen} animationType="slide" presentationStyle="fullScreen" supportedOrientations={Platform.OS === 'ios' && Platform.isPad ? ['portrait', 'landscape'] : ['portrait']}
        statusBarTranslucent={false} onRequestClose={() => setFullscreen(false)}>
        <SafeAreaProvider style={styles.fullscreen}>
          <SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={[styles.fullscreen, { backgroundColor: colors.background }]}>
            <View style={styles.fullHeader}>
              <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>{title}</Text>
               <Pressable accessibilityRole="button" accessibilityLabel={t('refreshFullscreen')} onPress={reload} style={styles.iconButton}>
                <Ionicons name="refresh-outline" size={23} color={colors.accent} />
              </Pressable>
               <Pressable accessibilityRole="button" accessibilityLabel={t('closeFullscreen')} onPress={() => setFullscreen(false)} style={styles.iconButton}>
                <Ionicons name="close" size={27} color={colors.accent} />
              </Pressable>
            </View>
            <View style={[styles.modeRow, { backgroundColor: colors.card }]}>
              <Pressable accessibilityRole="button" accessibilityState={{ selected: fullscreenLayout === 'fit' }} onPress={() => setFullscreenLayout('fit')}
                style={[styles.modeButton, fullscreenLayout === 'fit' && { backgroundColor: colors.accentSoft }]}>
                 <Text style={{ color: fullscreenLayout === 'fit' ? colors.accent : colors.secondary }}>{t('fit')}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityState={{ selected: fullscreenLayout === 'native' }} onPress={() => setFullscreenLayout('native')}
                style={[styles.modeButton, fullscreenLayout === 'native' && { backgroundColor: colors.accentSoft }]}>
                 <Text style={{ color: fullscreenLayout === 'native' ? colors.accent : colors.secondary }}>{t('originalSize')}</Text>
              </Pressable>
            </View>
             {loading && <View style={styles.message}><ActivityIndicator color={colors.accent} /><Text style={{ color: colors.secondary }}>{t('chartLoading')}</Text></View>}
            <View style={styles.fullWebView} onLayout={(event) => {
              const { width: availableWidth, height: availableHeight } = event.nativeEvent.layout;
              if (availableWidth > 0 && availableHeight > 0) {
                setFullscreenSize((current) => current?.width === availableWidth && current.height === availableHeight
                  ? current : { width: availableWidth, height: availableHeight });
              }
            }}>
              {fullscreenDocument && !fullscreenError && !error && <WebView
                style={[styles.fullWebView, { backgroundColor: fullscreenBackground }]} source={{ html: fullscreenDocument.html }} originWhitelist={['*']}
                javaScriptEnabled={false} scrollEnabled nestedScrollEnabled setBuiltInZoomControls
                directionalLockEnabled={false} bounces={false} overScrollMode="never"
                automaticallyAdjustContentInsets={false} contentInsetAdjustmentBehavior="never"
                 onError={() => setFullscreenError('fullscreenFailed')}
                onShouldStartLoadWithRequest={(request) => !/^https?:/i.test(request.url)}
              />}
            </View>
             {(error || fullscreenError) && <Text style={[styles.error, { color: colors.secondary }]}>{error ? localizeDiagnostic(error) : t('fullscreenFailed')}</Text>}
             <Text style={[styles.fullHint, { color: colors.secondary }]}>{t('zoomHint')}</Text>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, marginBottom: 8, overflow: 'hidden' },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingTop: 2 },
  title: { fontSize: 15, fontWeight: '700', lineHeight: 20, flex: 1 },
  group: { fontSize: 12, marginBottom: 8, paddingHorizontal: 12 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  message: { minHeight: 90, alignItems: 'center', justifyContent: 'center', gap: 10 },
  error: { fontSize: 13, lineHeight: 19, padding: 16 },
  retry: { minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' },
  fullscreen: { flex: 1 }, fullHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, paddingVertical: 8 },
  fullWebView: { flex: 1, backgroundColor: 'transparent' },
  modeRow: { flexDirection: 'row', borderRadius: 14, padding: 4, marginHorizontal: 24, marginBottom: 10 },
  modeButton: { flex: 1, minHeight: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  fullHint: { fontSize: 12, textAlign: 'center', paddingHorizontal: 16, paddingVertical: 10 },
});
