# FHEM Control 2.0 — v1.4.0

FHEM Control 2.0 is an independent iPhone/iPad client for self-hosted FHEM servers. This source release is based on the submitted iOS 1.4.0 build-17 source revision `a2f410d611d30af4423ea4cf8ee3040a489fb9b8`. The public export neutralizes Expo/Apple identifiers and internal license-evidence metadata; it is not a signed App Store binary.

[App Store](https://apps.apple.com/app/fhem-control-2-0/id6823746114) · [Product website](https://wagi2511.github.io/fhem-control-website/)

## Highlights

- Offline demo with synthetic rooms, readings, switches, favorites and SVG chart history, separate from live server profiles.
- iPhone/iPad layout, chart and polling improvements, and settings backup.
- MIT-licensed project source, 187 third-party works with full offline license texts and a scoped public CycloneDX runtime SBOM.
- German/English documentation, contribution/security guidance and approved iPhone/iPad app screenshots. Local server addresses in the iPhone settings image are obscured in this source export.

## Requirements and known limitations

- iOS (iPhone/iPad) is supported; web export is not a supported platform.
- A local iOS JavaScript bundle exports successfully; native iOS builds require your own Apple signing identity, macOS/Xcode and a distinct bundle identifier. See [the build guide](BUILD.md).
- Four pre-existing React Hooks lint errors (and an additional warning) are documented for 1.4.1 in the [roadmap](../ROADMAP.md); they are not fixed in 1.4.0.
- The owner approved publication of the visible readings in the iPhone and iPad screenshots. The iPhone settings image in this source export has its local server addresses obscured.

## Deutsche Kurzfassung

FHEM Control 2.0 ist ein unabhängiger iPhone-/iPad-Client für eigene FHEM-Server. Version 1.4.0 bietet eine Offline-Demo mit Beispieldaten, Favoriten, Schaltern und SVG-Verläufen sowie Verbesserungen an Layout, Diagrammen, Polling und Einstellungs-Backup. Eigener Quellcode steht unter MIT; für 187 zugeordnete Fremdwerke sind die Originaltexte offline enthalten. **Unterstützt wird iOS, nicht Web.** Vier bestehende Lint-Fehler sind für 1.4.1 dokumentiert. Die sichtbaren Messwerte der iPhone- und iPad-Bilder sind freigegeben; lokale Serveradressen im iPhone-Einstellungsbild wurden unkenntlich gemacht. Ein signierter Build ist nicht Bestandteil dieses Quellcode-Releases.
