# Project guide

Documentation version: 1.4.0-development. Neutralized public-source candidate for 1.4.0 (15); not yet published. [Deutsch](../de/guide.md) · [Home](../../README.md).

## Project and features

FHEM Control 2.0 is an independent client for user-operated FHEM servers. It displays rooms, server-bound favorites and SVG charts; it can control compatible on/off devices. The MIT license permits commercial reuse by others. It is not an official FHEM product.

## Requirements and installation

Expo SDK 58 requires Node.js 22.13+ and npm. iOS 16.4+ is the SDK minimum; device compatibility needs device testing. For live data, provide your own reachable FHEM server with rooms, compatible switch devices or SVG charts as needed. Run `npm ci` and `npx expo start` for local development. Further builds need separate authorization; this document does not authorize them.

## Configuration and server connection

On first launch choose a FHEM server or the offline demo. In server mode, add a profile in Settings with a name and full URL, for example `https://example.invalid/fhem`. Select a profile to load its rooms and devices. Local HTTP requires a trusted network and iOS local-network permission; HTTP traffic can be observed or changed on an untrusted LAN. Basic authentication is accepted only with HTTPS and normal iOS certificate validation. The default profile has no server URL; enter your own address.

## Offline demo and mode switch

Choose the demo at first launch or switch to it in Settings; leave it there to return to the previously selected server. The sample home provides fictional heating, solar, energy, water and room readings, generated SVG charts with past days, three locally controlled switches and separate favorites. No FHEM connection, FHEM polling or server command is made while demo is active; the demo also works in airplane mode. Existing server profiles, credentials and production favorites are not changed by demo actions. Demo switches reset to their initial states when you re-enter demo; demo favorites persist only until the app restarts. Charts and values are examples, not live measurements; do not rely on them for automation or safety. Server management and backup import are available after leaving demo.

## SVG charts, favorites and switches

Charts come from FHEM and their labels/content are never translated. View them in rooms or favorites, zoom in full screen, change the displayed period, and choose original or modern styling and a global chart height. Visible charts use individual WebViews without an arbitrary two-view limit; invisible views are deactivated after stabilization. Favorites are stored per server and can be reordered. A switch command requires a user action; the app checks the reading again, obtains a CSRF token, sends one command and verifies the result. The app polls visible switches while in the foreground.

## Backup and restore

Settings provides a versioned JSON backup through the system share sheet and restore via document picker, with preview and explicit confirmation. The file limit is 256 KiB. Dedicated passwords/tokens are not exported, but names and URLs can contain sensitive information. Backups are **not encrypted**; store and share them carefully. Credentials must be re-entered after restore. A crash between SecureStore writes is not atomically rolled back.

## Troubleshooting

If the server is unavailable, check its URL, network reachability, local-network permission and TLS certificate. If authentication fails, use HTTPS and re-enter credentials. If charts or switches do not appear, check the corresponding FHEM definitions/readings and active server. Do not publish raw logs, server addresses, device names or backup files in an issue.

## Security and privacy

Profiles and favorites use on-device SecureStore; FHEM requests go to the user-selected server only in live mode. Backup sharing hands the unencrypted file to a user-selected destination. No blanket claim of zero data collection is made. The project provider is Jochen Wagenblatt; use [fhem-control@wagenblatt.de](mailto:fhem-control@wagenblatt.de) for privacy questions. Read the separately hosted [privacy notice](https://wagi2511.github.io/fhem-control-privacy/) and confirm Apple disclosures independently. Settings has an offline license link and a link to a public privacy page; neither link is a legal approval. Report vulnerabilities confidentially by email as described in [SECURITY.md](../../SECURITY.md); do not include credentials. Consider an HTTPS/VPN path rather than unprotected HTTP.

## Development, build and tests

Use `npm ci`, `npx tsc --noEmit`, `npx expo lint --no-cache`, `node --experimental-transform-types --test tests/*.test.mjs`, `npm run check:i18n`, `npm run check:docs`, `npx expo install --check`, and `npx expo-doctor`. This neutralized export has no connected Expo project or ASC submission target; the signed 1.4.0 (15) from the private build revision was uploaded to TestFlight, not submitted for Apple review. No new build, upload or public release is authorized by this document; see [README.md](../../README.md) for setup.

## Known limitations and licenses

Native iOS language changes may restart the app; the app also checks language when returning to the foreground. TestFlight upload does not prove all device/network behaviour; review all screens and accessibility output manually. FHEM-provided data is never translated; demo labels are translated in the UI. Third-party notices remain incomplete; see [third-party notices](../THIRD_PARTY_NOTICES.md) and the offline license screen. Own source: [MIT](../../LICENSE). The owner intends a free open-source project without commercial marketing; the MIT license still permits reuse by others. After publication, GitHub Issues may serve general support; direct questions use [fhem-control@wagenblatt.de](mailto:fhem-control@wagenblatt.de), security reports remain confidential. Name/trademark and icon rights need review before publication.
