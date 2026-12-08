# FHEM Control 2.0

[English](README.md) · [Produktwebseite](https://wagi2511.github.io/fhem-control-website/) · [Installation und Build](docs/BUILD.md) · [Drittanbieterhinweise](docs/THIRD_PARTY_NOTICES.md) · [Roadmap](ROADMAP.md)

[![Laden im App Store](assets/app-store-badge-de.svg)](https://apps.apple.com/app/fhem-control-2-0/id6823746114)

App Store: https://apps.apple.com/app/fhem-control-2-0/id6823746114

Die offizielle Apple-Badge-Grafik unterliegt den Apple-Nutzungsrichtlinien und gehört nicht zum MIT-lizenzierten Projektcode.

**Quellcode-Release v1.4.0, iOS-Build 17.** Der App-Quellcode beruht auf der eingereichten Revision `a2f410d611d30af4423ea4cf8ee3040a489fb9b8`. Dieser eigenständige Export verwendet neutrale Expo-/Apple-Kennungen und entfernt private Nachweisverweise aus generierten **Metadaten** (nicht aus Lizenztexten); die Konfiguration entspricht daher nicht bytegenau dem signierten Projekt.

Ein unabhängiger iPhone-/iPad-Client für eigene FHEM-Server: Räume, servergebundene Favoriten, Ein/Aus-Schalter, SVG-Diagramme, Einstellungs-Backup und ein vollständig offline nutzbarer Demomodus mit erfundenen Daten. FHEM Control 2.0 ist keine offizielle FHEM-App; der FHEM-Verein betreibt die App nicht und übernimmt keine Verantwortung. Die Namensverwendung wurde dem Projektinhaber gestattet; daraus folgt keine Freigabe fremder Logos oder Grafiken.

### Screenshots

| iPhone (App-Store-Aufnahme) | iPad (App-Aufnahme) |
| --- | --- |
| ![Einstellungen und Serverprofile auf dem iPhone](screenshots/iphone/fhem1.png) | ![Demo-Favoriten auf dem iPad](screenshots/ipad/01_Favoriten.png) |

Alle [sechs iPhone-Aufnahmen](screenshots/iphone/README.md) und [fünf iPad-Aufnahmen](screenshots/ipad/README.md) sind verlinkt. Die öffentliche Verwendung der sichtbaren Messwerte ist freigegeben. Lokale Serveradressen im iPhone-Einstellungsbild sind in diesem Quellcode-Export unkenntlich gemacht.

Unterstützte Plattform: **iOS (iPhone und iPad)**. Der Web-Export gehört für diese Version **nicht zu den unterstützten Plattformen**; `react-native-web` fehlt im unveränderten Lockfile.

## Einstieg

Node.js 22.13+ und npm installieren; dann die [eigenständige Installations-/Build-Anleitung](docs/BUILD.md) nutzen. `npm ci` verwendet die vorhandene Sperrdatei ohne Paketupdate; mit `npm start` startet Expo. Beim ersten Start **Demomodus ausprobieren** oder die URL eines selbst betriebenen FHEM-Servers eingeben. Die Demo kontaktiert FHEM nicht. HTTPS oder ein vertrauenswürdiges VPN bevorzugen; Basic Auth funktioniert nur über HTTPS. Backups sind unverschlüsselt und können Geräte- und Serverangaben enthalten: keine echten Backups oder ungeprüften Screenshots weitergeben.

## Lizenzen und Mitwirkung

Eigener Code steht unter [MIT](LICENSE); für Fremdwerke gelten deren eigene Lizenzen. Sämtliche Originaltexte zu den 187 abgeglichenen Einträgen bleiben offline unter **Einstellungen → Lizenzen** und in den [generierten Daten](src/data/thirdPartyLicenses.build17.candidate.generated.json) verfügbar. Siehe [Drittanbieterhinweise](docs/THIRD_PARTY_NOTICES.md) und die [öffentliche Laufzeit-SBOM](sbom/fhem-control-1.4.0-build17-runtime.cdx.json). Eine zusätzliche externe Lizenz-HTML-Seite wird weder benötigt noch verlinkt. Dies ist kein erneuter allgemeiner Lizenzaudit.

Weitere Informationen: [Änderungsprotokoll](CHANGELOG.md), [Mitwirkung](CONTRIBUTING.md), [Sicherheitsmeldungen](SECURITY.md) und [deutsches](docs/de/guide.md) / [englisches](docs/en/guide.md) Handbuch. Die separat gehostete [Datenschutzerklärung](https://wagi2511.github.io/fhem-control-privacy/) wird durch diesen Export nicht geändert.
