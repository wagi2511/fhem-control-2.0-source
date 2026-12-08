# Roadmap / Planung

Plans are tentative, not release commitments. / Die Planung ist unverbindlich.

## 1.4.1

- Configurable **live measurement cards**: choose readings from the user's FHEM server, labels and ordering; clarify refresh rate, unit formatting and offline behavior before implementation. This is planned, **not available in 1.4.0**.
- Improve accessibility and compact/large-screen presentation based on feedback.
- Resolve four pre-existing React Hooks lint errors from the submitted 1.4.0 source without changing 1.4.0: three `react-hooks/refs` reports in `src/components/FhemProvider.tsx` (around lines 75, 240 and 260) and one `react-hooks/set-state-in-effect` report in `src/components/SwitchDevicesSection.tsx` (around line 45). Recheck the additional `react-hooks/exhaustive-deps` warning in `FhemProvider.tsx` during that work. These are technical debt, not fixes included in 1.4.0.

- Konfigurierbare **Live-Messwertkarten**: Messwerte des eigenen FHEM-Servers, Beschriftung und Reihenfolge auswählen; Aktualisierung, Einheiten und Offline-Verhalten vor der Umsetzung festlegen. **Noch nicht in 1.4.0 enthalten.**
- Barrierefreiheit und Darstellung auf kleinen/großen Bildschirmen anhand von Rückmeldungen verbessern.
- Vier bestehende React-Hooks-Lint-Fehler des eingereichten 1.4.0-Quellstands in 1.4.1 bearbeiten: dreimal `react-hooks/refs` in `src/components/FhemProvider.tsx` (etwa Zeilen 75, 240, 260) und einmal `react-hooks/set-state-in-effect` in `src/components/SwitchDevicesSection.tsx` (etwa Zeile 45). Die zusätzliche Warnung `react-hooks/exhaustive-deps` in `FhemProvider.tsx` dabei prüfen. Keine Behebung in 1.4.0.

## Later / Später

- Consider additional supported device types and chart options after user feedback; no timeline promised.
- Weitere Gerätetypen und Diagrammoptionen nach Rückmeldungen prüfen; kein zugesagter Termin.
