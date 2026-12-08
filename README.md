# FHEM Control 2.0

[Deutsch](README.de.md) · [Product website](https://wagi2511.github.io/fhem-control-website/) · [Install and build](docs/BUILD.md) · [Third-party notices](docs/THIRD_PARTY_NOTICES.md) · [Roadmap](ROADMAP.md)

[![Download on the App Store](assets/app-store-badge-en.svg)](https://apps.apple.com/app/fhem-control-2-0/id6823746114)

App Store: https://apps.apple.com/app/fhem-control-2-0/id6823746114

The official Apple badge artwork remains subject to Apple's usage guidelines and is not MIT-licensed project code.

**Source release v1.4.0, iOS build 17.** Application source is based on the submitted revision `a2f410d611d30af4423ea4cf8ee3040a489fb9b8`. This independent source export deliberately substitutes neutral Expo/Apple identifiers and removes private license-evidence references from generated **metadata** (not from license texts); it is not a byte-identical signed-project configuration.

An independent iPhone/iPad client for your own FHEM server: rooms, server-specific favorites, on/off controls, SVG plots, settings backup, and a fully offline demo using synthetic data. FHEM Control 2.0 is not an official FHEM app; the FHEM association does not operate it or assume responsibility for it. The name was used with the project owner's documented permission; no FHEM logo or other artwork permission is implied.

### Screenshots

| iPhone (App Store capture) | iPad (app screenshot) |
| --- | --- |
| ![Settings and server profiles on iPhone](screenshots/iphone/fhem1.png) | ![Demo favorites on iPad](screenshots/ipad/01_Favoriten.png) |

See all [six iPhone screenshots](screenshots/iphone/README.md) and [five iPad screenshots](screenshots/ipad/README.md). The owner has approved public use of the visible readings. Local server addresses in the iPhone settings screenshot have been obscured in this source export.

Supported platform: **iOS (iPhone and iPad)**. Web export is **not a supported platform** for this release; `react-native-web` is not present in the unchanged dependency lockfile.

## Get started

Install Node.js 22.13+ and npm. Follow the [independent install/build guide](docs/BUILD.md). `npm ci` uses the committed lockfile; no package update is needed. Run `npm start` for Expo. On first launch choose **Try demo mode**, or enter the URL of a FHEM server you administer. Demo mode never contacts FHEM. Prefer HTTPS or a trusted VPN; Basic Auth is only accepted over HTTPS. Backups are unencrypted and may contain device and server details: never share real backups or unredacted screenshots.

## Licenses and contributions

Our own code is [MIT licensed](LICENSE); third-party works retain their respective licenses. The complete bundled offline license texts for the 187 reconciled third-party entries remain available in **Settings → Licenses** and in the [generated data](src/data/thirdPartyLicenses.build17.candidate.generated.json). See [third-party information](docs/THIRD_PARTY_NOTICES.md) and the [public runtime SBOM](sbom/fhem-control-1.4.0-build17-runtime.cdx.json). No external license HTML page is required or linked. These statements concern the identified build-17 works, not a new general license audit.

See [changelog](CHANGELOG.md), [contribution guidance](CONTRIBUTING.md), [security reporting](SECURITY.md), and the [English](docs/en/guide.md) / [German](docs/de/guide.md) user guides. For privacy information use the separately hosted [privacy notice](https://wagi2511.github.io/fhem-control-privacy/); this export does not alter that site.
