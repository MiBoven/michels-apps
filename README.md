# Michels Apps

Die zentrale Übersicht über alle "Kleinen Web Apps" von Michel. Diese Seite selbst speichert keine App-Inhalte – sie kennt nur die Liste der Subdomains und lädt bei jedem Besuch die aktuellen Infos (Name, Tagline, Beschreibung, Icon, Version, Tags) direkt von jeder App über deren eigene `meta.json`.

**Live at:** [apps.michels.world](https://apps.michels.world)

## Features

- **Header** im Stil der anderen Apps der Suite: Logo + Titel links, Vollbild / ⋮-Menü (Darkmode, Settings, About) rechts.
- **Suche**: filtert live über Name, Tagline, Beschreibung und Tags.
- **Ansicht umschalten**: Liste ⟷ Kachelliste.
- **Sortieren**: Name, Version (neueste zuerst) oder eigene (manuelle) Sortierung per Drag & Drop.
- **Favoriten**: eigener Bereich oben, genauso sortierbar wie der Rest. Eine App aus den Favoriten herausziehen entfernt den Favoriten-Status, eine App hineinziehen setzt ihn. Gibt es noch keine Favoriten, erscheint beim Ziehen ein Drop-Bereich, in den Apps hineingeschoben werden können.
- **Versteckte Apps**: Strg+Shift drücken (und loslassen) blendet unter allen anderen Apps einen eigenen Bereich mit versteckten Apps ein, nochmal drücken blendet ihn wieder aus. Suche und Sortierung gelten auch dort. Als Favorit markierte versteckte Apps stehen bei den Favoriten, solange der Bereich eingeblendet ist.
- **Status-Badge**: wird aus der gemeldeten Version berechnet – `0.0.x` → Alpha (orange), `0.x.x` → Beta (grau), ab `1.0.0` kein Badge. Die Versionsnummer selbst steht im Info-Popup (ⓘ).
- **Neue Version**: Der Hub merkt sich pro App die zuletzt geöffnete Version (localStorage). Hat sich die Version seitdem geändert, bekommt die App einen blauen Punkt, bis man sie öffnet.
- **Offline-Badge**: erscheint automatisch, wenn eine App gerade nicht erreichbar ist (z. B. `meta.json` antwortet nicht oder fehlende CORS-Freigabe).
- Dark mode per Default, mobile-first Layout, installierbare PWA.

## Wie `meta.json` funktioniert

Jede App liefert unter `https://<subdomain>/meta.json` ihre eigenen Metadaten:

```json
{
  "name": "...",
  "subdomain": "...",
  "tagline": "...",
  "description": "...",
  "icon": "/icons/logo.png",
  "version": "0.0.0",
  "tags": ["..."]
}
```

`icon` ist relativ zur eigenen Domain der App – der Hub baut daraus die vollständige URL (`https://<subdomain><icon>`). Versions-Badge und Offline-Status werden vom Hub selbst berechnet und stehen nicht in der `meta.json`.

**Wichtig – CORS:** Damit der Hub `meta.json` per `fetch()` von einer anderen Domain lesen darf, braucht jede App-Domain eine `_headers`-Datei (Netlify) mit mindestens:

```
/meta.json
  Access-Control-Allow-Origin: *
```

Ohne diesen Header wird die App als "Offline" angezeigt, auch wenn sie eigentlich erreichbar ist.

## Dateien

- `index.html`: Markup
- `style.css`: Styling
- `CHANGELOG.md`: Versionsgeschichte
- `app.js`: Such-/Sortier-/Favoriten-/Drag&Drop-Logik, Live-Fetch der `meta.json` jeder App
- `icons/`, `favicon.ico`, `site.webmanifest`: Icon-Assets (bereits vorhanden)

## Apps in der Liste

First Steps, mememe, Zip-It, Videcutto, GIF it to me Baby, QR Anything, JSON is Coming, Scanager, Say Cheese, Listen, JPG75 is Enough, Room.

Versteckt: UnityZip (`HIDDEN_SUBDOMAINS` in `app.js`).

Pre-Alpha-Apps werden erst hinzugefügt, sobald sie bereit sind – einfach die Subdomain in `APP_SUBDOMAINS` in `app.js` ergänzen.
