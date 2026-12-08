# Projekthandbuch

Dokumentationsversion: 1.4.0-development. Neutralisierter Quellcode-Kandidat für 1.4.0 (15); noch nicht veröffentlicht. [English](../en/guide.md) · [Start](../../README.de.md).

## Projekt und Funktionen

FHEM Control 2.0 ist ein unabhängiger Client für selbst betriebene FHEM-Server. Er zeigt Räume, servergebundene Favoriten und SVG-Diagramme und kann kompatible Ein/Aus-Geräte steuern. MIT erlaubt auch anderen kommerzielle Nachnutzung. Es handelt sich nicht um ein offizielles FHEM-Produkt.

## Voraussetzungen und Installation

Expo SDK 58 benötigt Node.js 22.13+ und npm. iOS 16.4+ ist das SDK-Minimum; die Gerätekompatibilität benötigt Gerätetests. Für Live-Daten einen eigenen erreichbaren FHEM-Server mit Räumen und gegebenenfalls kompatiblen Schaltern oder SVG-Diagrammen bereitstellen. Zur lokalen Entwicklung `npm ci` und `npx expo start` ausführen. Weitere Builds bedürfen einer gesonderten Freigabe; dieses Dokument genehmigt sie nicht.

## Konfiguration und Serververbindung

Beim Erststart FHEM-Server oder Offline-Demo wählen. Im Servermodus unter Einstellungen ein Profil mit Name und vollständiger URL anlegen, z. B. `https://example.invalid/fhem`. Beim Profilwechsel lädt die App dessen Räume und Geräte. Lokales HTTP benötigt ein vertrauenswürdiges Netz und die lokale iOS-Netzwerkberechtigung; HTTP kann in unsicheren Netzen mitgelesen oder verändert werden. Basic Auth ist nur mit HTTPS und regulärer iOS-Zertifikatsprüfung zulässig. Das Standardprofil enthält keine Server-URL; eigene Adresse eingeben.

## Offline-Demo und Moduswechsel

Die Demo beim Erststart auswählen oder in Einstellungen einschalten; dort zum zuvor gewählten Serverbetrieb zurückkehren. Das Beispielhaus zeigt erfundene Heizungs-, Solar-, Energie-, Wasser- und Raumwerte, erzeugte SVG-Verläufe früherer Tage, drei lokal schaltbare Geräte und getrennte Favoriten. Während der Demo gibt es keine FHEM-Verbindung, kein FHEM-Polling und keinen Serverbefehl; sie funktioniert auch im Flugmodus. Demo-Aktionen verändern weder vorhandene Serverprofile und Zugangsdaten noch produktive Favoriten. Demo-Schalter erhalten beim Wiedereinschalten der Demo ihre Startwerte; Demo-Favoriten bleiben nur bis zum App-Neustart erhalten. Diagramme und Werte sind Beispiele, keine Live-Messungen und nicht für Automatisierungs- oder Sicherheitsentscheidungen geeignet. Serververwaltung und Backup-Import sind nach Verlassen der Demo verfügbar.

## SVG-Diagramme, Favoriten und Schalter

Diagramme stammen von FHEM; ihre Beschriftungen und Inhalte werden niemals übersetzt. Sie erscheinen in Räumen oder Favoriten, lassen sich im Vollbild zoomen und zeitlich navigieren; Original/Modern und eine globale Diagrammhöhe sind einstellbar. Sichtbare Diagramme verwenden einzelne WebViews ohne künstliche Zwei-View-Grenze; unsichtbare Views werden nach Stabilisierung deaktiviert. Favoriten sind servergebunden und sortierbar. Schalten erfordert eine Benutzeraktion: Die App liest den Zustand erneut, holt ein CSRF-Token, sendet einen Befehl und prüft das Ergebnis. Sichtbare Schalter werden bei aktiver App abgefragt.

## Sicherung und Wiederherstellung

Einstellungen bietet eine versionierte JSON-Sicherung über das Teilen-Menü und Wiederherstellung über die Dateiauswahl mit Vorschau und ausdrücklicher Bestätigung. Maximal 256 KiB. Gesonderte Passwörter/Tokens werden nicht exportiert, aber Namen und URLs können sensible Daten enthalten. Backups sind **nicht verschlüsselt**; vorsichtig speichern und teilen. Nach dem Import Zugangsdaten neu eingeben. Ein Absturz zwischen SecureStore-Schreibvorgängen ist nicht atomar rücknehmbar.

## Fehlerbehebung

Bei fehlender Verbindung URL, Erreichbarkeit, lokale Netzwerkberechtigung und TLS-Zertifikat prüfen. Bei Authentifizierungsfehlern HTTPS verwenden und Zugangsdaten neu eingeben. Fehlen Diagramme oder Schalter, entsprechende FHEM-Definitionen/Readings und den aktiven Server prüfen. Niemals rohe Logs, Serveradressen, Gerätenamen oder Backups in öffentlichen Issues veröffentlichen.

## Sicherheit und Datenschutz

Profile und Favoriten liegen im SecureStore auf dem Gerät; FHEM-Anfragen gehen nur im Live-Modus an den vom Nutzer gewählten Server. Die Backup-Freigabe übergibt die unverschlüsselte Datei an ein selbst gewähltes Ziel. Es wird keine pauschale Behauptung „keine Datenerhebung“ aufgestellt. Projektanbieter ist Jochen Wagenblatt; Datenschutzanfragen an [fhem-control@wagenblatt.de](mailto:fhem-control@wagenblatt.de). Siehe separat gehostete [Datenschutzerklärung](https://wagi2511.github.io/fhem-control-privacy/); Apple-Angaben sind eigenständig zu prüfen. Unter Einstellungen gibt es einen Offline-Lizenzlink und einen Link zur öffentlichen Datenschutzseite; kein Link ersetzt die rechtliche Prüfung. Sicherheitslücken vertraulich per E-Mail gemäß [SECURITY.md](../../SECURITY.md) melden, ohne Zugangsdaten. HTTPS/VPN statt ungeschütztem HTTP bevorzugen.

## Entwicklung, Build und Tests

Ausführen: `npm ci`, `npx tsc --noEmit`, `npx expo lint --no-cache`, `node --experimental-transform-types --test tests/*.test.mjs`, `npm run check:i18n`, `npm run check:docs`, `npx expo install --check` und `npx expo-doctor`. Dieser neutralisierte Export hat weder ein verbundenes Expo-Projekt noch ein ASC-Einreichungsziel; die signierte 1.4.0 (15) aus der privaten Build-Revision wurde zu TestFlight hochgeladen, aber nicht zur Apple-Prüfung eingereicht. Dieses Dokument genehmigt keinen weiteren Build, Upload oder öffentlichen Release; siehe [README.md](../../README.md) zur Einrichtung.

## Bekannte Einschränkungen und Lizenzen

Native iOS-Sprachänderungen können die App neu starten; die App prüft zusätzlich beim Wechsel in den Vordergrund. Ein TestFlight-Upload belegt nicht jedes Geräte-/Netzwerkverhalten; alle Ansichten und Accessibility-Ausgaben manuell prüfen. FHEM-Daten werden nie übersetzt; Demo-Bezeichnungen sind in der Oberfläche lokalisiert. Drittanbieter-Nachweise sind unvollständig; siehe [Drittanbieterhinweise](../THIRD_PARTY_NOTICES.md) und die Offline-Lizenzansicht. Eigener Code: [MIT](../../LICENSE). Der Inhaber plant ein kostenloses Open-Source-Projekt ohne eigene kommerzielle Vermarktung; MIT erlaubt Dritten dennoch die Nachnutzung. Nach Veröffentlichung können GitHub Issues allgemeinen Support aufnehmen; direkte Anfragen an [fhem-control@wagenblatt.de](mailto:fhem-control@wagenblatt.de), Sicherheitsmeldungen bleiben vertraulich. Rechte an Name/Marke und Bildmaterial vor Veröffentlichung prüfen.
