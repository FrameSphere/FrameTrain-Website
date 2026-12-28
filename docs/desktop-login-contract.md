# Vertrag: Browser-Login der Desktop-App

Website = Server, Desktop-App = Client. Ab App-Version **1.13.0**.
Ältere Apps (Key + Passwort) funktionieren unverändert weiter.

Alle Endpunkte: `POST`, JSON, unter `https://frame-train.com/api`.

## 1. Anmeldung starten — `/desktop/login/start`

Anfrage: `{ deviceId, deviceName, os, appVersion, locale }`
- `deviceId`: 8–100 Zeichen, dieselbe ID wie in `mcp.json`
- `os`: `"mac" | "windows" | "linux"`, `locale`: `"de" | "en"`

Antwort 200:
```json
{ "deviceCode": "ftdc_…", "userCode": "BCDF-GHJK",
  "verificationUrl": "https://frame-train.com/de/connect?code=BCDF-GHJK",
  "expiresIn": 2700, "interval": 3 }
```
`deviceCode` ist geheim: nur im Speicher der App, nie anzeigen, loggen oder in eine URL schreiben.
Fehler: 400 (`invalid_request`), 429 (`rate_limited`, Header `Retry-After`).

Die App zeigt `userCode` groß an und öffnet `verificationUrl` im Standardbrowser.
Vor dem Öffnen prüfen: Origin muss zur eigenen API-Basis passen.

## 2. Auf Bestätigung warten — `/desktop/login/poll`

Anfrage: `{ deviceCode }`, alle `interval` Sekunden. Antwort immer 200 mit `status`:

| status | Bedeutung | App |
|---|---|---|
| `pending` | noch nicht bestätigt | weiter fragen |
| `approved` | dazu `apiKey`, `userId`, `email` | speichern, dann Schritt 3 |
| `denied` | im Browser abgelehnt | Hinweis, neu starten |
| `expired` | abgelaufen, unbekannt oder schon abgeholt | Hinweis, neu starten |

`approved` kommt genau **einmal**. Netzwerkfehler und 5xx: weiter fragen bis `expiresIn`.

## 3. Prüfen und bei jedem Start — `/desktop/validate-credentials`

Wie bisher, aber `password` ist bei einem Geräteschlüssel leer (`""`). `deviceId` muss mitgehen:
ein Geräteschlüssel gilt nur für sein Gerät. Alle anderen Endpunkte nehmen den
Geräteschlüssel als `apiKey` wie bisher.

Eine erfolgreiche Antwort nennt in `freeUntil` das Ende des kostenlosen Zugangs (ISO-Zeit, ab App
1.15.0 genutzt). `null` bei Abo, dauerhaftem Zugang und Business; ältere Server lassen das Feld weg.

Fehler enthalten zusätzlich `code`:

| code | HTTP | App |
|---|---|---|
| `invalid_key` | 401 | Zugang entfernt/getrennt: gespeicherte Daten löschen, Anmeldung zeigen |
| `device_mismatch` | 401 | wie `invalid_key` |
| `access_expired` | 403 (alter Konto-Key nach Ablauf: 401; die App wertet nur `code` aus) | Daten **behalten**. „Testphase/Abo beendet", Knopf `https://frame-train.com/payment`, Knopf „Erneut prüfen". Mit `"seat": true` ist es ein Business-Platz: dann statt Zahlung an den Team-Inhaber verweisen |
| `password_required`, `wrong_password` | 400/401 | nur beim alten Weg |
| `rate_limited` | 429 | Daten behalten, später erneut |

Kein Netz oder 5xx: Daten **behalten**, „Erneut versuchen" anbieten.
Nach einer Zahlung schaltet der Server denselben Geräteschlüssel wieder frei.

## 4. Bestehende Nutzer umstellen

Schickt die App bei `/desktop/validate-credentials` mit altem Key + Passwort zusätzlich
`"issueDeviceKey": true` (plus `deviceId`, `deviceName`, `os`, `appVersion`), enthält eine
erfolgreiche Antwort `"deviceKey": "ft_…"`. Die App speichert dann nur noch diesen Schlüssel
und löscht das Passwort. Fehlt `deviceKey` (alter Server, Business-Platz), bleibt alles wie es ist.

## 5. Abmelden — `/desktop/login/logout`

Anfrage `{ apiKey, deviceId }` → 200 `{ ok: true }`. Löscht nur einen Geräteschlüssel, nie den
Konto-Schlüssel. Nur beim bewussten Abmelden durch den Nutzer, Fehler ignorieren.

## 6. Business-Plätze

Personen auf einem Platz haben kein Website-Konto. Für sie bleibt „Mit Zugangsschlüssel
anmelden" (Key + Passwort, Passwort festlegen, Platz übernehmen) genau wie heute.
Der Team-Inhaber kann den Browser-Login nutzen.

## Geräteschlüssel

Format wie bisher `ft_` + 64 Hex. Pro Konto und Gerät gibt es einen; eine neue Anmeldung ersetzt
den alten. Im Dashboard unter „Verbundene Geräte" trennbar. „API-Key neu erstellen" trennt alle.
