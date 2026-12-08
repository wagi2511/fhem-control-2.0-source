# Install and build / Installation und Build

## English

Prerequisites: Node.js 22.13+ with npm; Expo SDK 58 dependencies come from `package-lock.json`. For an **iOS native build** you also need macOS, Xcode, CocoaPods and your own Apple signing identity; for EAS you additionally need your own Expo account/project. This export provides none of those credentials or private project IDs. A local iOS JavaScript bundle is not a signed iOS binary.

```sh
npm ci
npm run check:i18n
npm run check:docs
npm run check:comments
npx tsc --noEmit
npx expo lint --no-cache
node --experimental-transform-types --test tests/*.test.mjs
npx expo export --platform ios --output-dir dist
```

Run `npm start` to open Expo and select a supported iOS simulator/device. For native iOS builds, use your own unique bundle identifier in `app.json`, configure your own signing and project credentials, then follow the official Expo/Xcode procedures on macOS. The neutral `org.example.fhemcontrol` bundle ID and unconnected `eas.json` are intentional; do **not** submit the sample configuration. This guide does not initiate a new EAS build or authorize Apple submission. Expo Go may not support all native modules; use a development build where required. **Supported platform: iOS (iPhone/iPad); web export is outside the supported platform scope.** `react-native-web` is absent from the unchanged lockfile. Lint currently reports four existing React Hooks rule errors in the unchanged build-17 app source; it is not a passing release gate. The four reports are recorded as [technical debt for 1.4.1](../ROADMAP.md).

## Deutsch

Voraussetzungen: Node.js 22.13+ mit npm; die Expo-SDK-58-Abhängigkeiten stehen in `package-lock.json`. Für einen **nativen iOS-Build** zusätzlich macOS, Xcode, CocoaPods und eine eigene Apple-Signaturidentität; für EAS auch ein eigenes Expo-Konto/Projekt. Zugangsdaten und private Projektkennungen sind nicht enthalten. Ein lokales Web-Bundle ist kein iOS-Binary.

Die oben gezeigten Befehle installieren, prüfen und erzeugen ein **iOS-JavaScript-Bundle**, kein signiertes iOS-Binary. Mit `npm start` Expo für iOS-Simulator/Gerät starten. Für native iOS-Builds eine eigene Bundle-ID in `app.json` und eigene Signatur-/Projektkonfiguration verwenden und den offiziellen Expo-/Xcode-Anleitungen unter macOS folgen. `org.example.fhemcontrol` und die unverbundene `eas.json` sind Platzhalter; damit keine App einreichen. Diese Anleitung startet keinen EAS-Build und genehmigt keinen Apple-Upload. Für einige native Module kann statt Expo Go ein Development Build erforderlich sein. **Unterstützt wird iOS (iPhone/iPad), nicht der Web-Export.** `react-native-web` fehlt im unveränderten Lockfile. Lint meldet derzeit vier React-Hooks-Regelfehler im unveränderten Build-17-App-Code; diese Prüfung ist noch nicht erfolgreich. Die vier Befunde stehen als [technische Altlasten für 1.4.1](../ROADMAP.md).
