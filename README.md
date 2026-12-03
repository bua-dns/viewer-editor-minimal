# Viewer-Editor

Vue-3-Webapp zum Sichten und Bearbeiten von Objektlisten mit Scan-Vorschau: offline aus JSON- oder
CSV-Dateien, online direkt in einer Strapi-Datenbank. Ein Build pro Projekt (`--mode <project>`), dazu
Admin-Skripte für Projekte und Strapi-Konfiguration.

> Diese README ist die kurze Einstiegs- und Setup-Beschreibung.
> Die maßgebliche Implementierungs- und Architekturreferenz ist
> [`docs/technical-documentation.md`](docs/technical-documentation.md).

## Dokumentation

- [Bedienungsanleitung](docs/how-to-use-this-tool.md) - für alle, die mit dem Tool arbeiten: offline und online
  bearbeiten, speichern, Konflikte, Ersetzungen, Items ableiten, Fehlermeldungen
- [Technische Dokumentation](docs/technical-documentation.md) - Aufbau, Abläufe, Konfiguration (für Entwickler)
- [Konventionen](docs/conventions.md) - Datenformate, Feldnamen, Aufbau der Konfiguration
- [Changelog](docs/changelog.md)

## Features

- Lokales Bearbeiten von JSON- und CSV-Daten inkl. Validierung, Reset und Export
- Online-Betrieb gegen Strapi: Login (FE-Users), Laden der Konfiguration und Items, feldgenaues Speichern
- Anlegen neuer Items im Online-Modus (lokaler Entwurf, Persistenz beim Speichern)
- Items ableiten (optional, online): aus einem Item ein verknüpftes Item in einer anderen Collection anlegen
- Collection-Layout (online): mehrere Deployments teilen sich eine Strapi-Konfiguration; verknüpfte Items einer
  zweiten Collection erscheinen unter dem gewählten Item und lassen sich dort bearbeiten, lösen oder löschen
- Projekt-Modi: ein Build je Projekt mit eigener Grundkonfiguration, Titel und Favicon
- Hierarchische Navigation (Level-1-Boxen, einklappbare Level-2-Gruppen) mit bedarfsgesteuertem Nachladen
- Konfigurierbare Feldtypen: `normal`, `text`, `integer`, `checkbox`, `candidate`, `wikidata-autosuggest`
- Wikidata-Autosuggest inkl. Priorisierung, Statement-Nachladen und mehrsprachigen Labels
- User-Config-GUI pro Feld (Typ, Beschriftung, Hinweis, Breite, Reihenfolge per Drag-and-Drop)
- Volltextsuche über alle Felder sowie Sortierung nach Bearbeitungsstand und `suspendEditing`
- Ersetzungsregeln je Feld: werden auf Nutzeraktion angewendet (beim Hinzufügen einer Regel bzw. über `Ersetzungen anwenden`), gespeichert und exportiert
- Kartenansicht mit Bildvorschau (`scan`-URL) inkl. Lightbox; ohne `scan` automatische Listenansicht
- Lokalisierung über Wording-Handles (DE/EN), optional aus dem Backend überschreibbar
- Tab `Einstellungen` für das Strapi-Verbindungsprofil und die Viewer-Einstellungen der geöffneten Datenquelle
- Tab-Navigation: `Editieren`, `Konfiguration`, `Ersetzungen`, `Einstellungen`, `Info`
- Responsives Editor-Layout mit sticky Kopfbereich und erweitertem Vollbreiten-Modus

Details zu jedem Punkt stehen in der [Technischen Dokumentation](docs/technical-documentation.md).

## Tech Stack

- Vue 3, Vite, Vitest (+ jsdom, @vue/test-utils), ESLint
- Sass (SCSS)
- `markdown-it` + `highlight.js` (Info-Tab)

## Voraussetzungen

- Node.js 20.12+ (die Admin-Skripte nutzen `process.loadEnvFile` und `util.parseEnv`; empfohlen: aktuelle LTS)
- pnpm (im Repository liegt ausschließlich `pnpm-lock.yaml`)

## Lokale Entwicklung

```bash
pnpm install
pnpm dev
```

Danach im Browser die von Vite ausgegebene URL öffnen (meist `http://localhost:5173`).

## Build und Preview

```bash
pnpm build
pnpm preview
```

Deploy-Hinweis:
- Der generische Build ist auf den Subpfad `/viewer-editor/` konfiguriert (`base` in `vite.config.js`).

Projekt-Builds (Konfiguration aus dem Config-Repo `../viewer-editor-projects/<project>/`):

```bash
pnpm dev --mode xylothek-index-cards  # http://localhost:5173/xylothek-index-cards/
pnpm build --mode xylothek-index-cards  # Ausgabe: dist-projects/xylothek-index-cards/ -> auf dem Server nach <server>/xylothek-index-cards/
```

Details: [technische Dokumentation, Projekt-Modi](docs/technical-documentation.md#projekt-modi---mode-project).

## Tests und Lint

```bash
pnpm test
pnpm lint
```

CI (`.github/workflows/ci.yml`) führt bei jedem Push und Pull Request Lint, Tests und Build aus.

## Admin-Skripte

Lokal ausgeführt, gegen die Strapi-Instanz eines Projekts aus `../viewer-editor-projects/`:

```bash
pnpm settings:backup <project> | --all   # viewer-setting sichern
pnpm items:dump <project> | --all        # alle Items einer Collection ablegen
pnpm fields:sync                         # Feldkonfiguration zwischen Collections prüfen/angleichen (Menü)
pnpm project:create                      # neues Projekt im Config-Repo anlegen (Menü)
```

Bedienung: [Bedienungsanleitung, Admin-Skripte](docs/how-to-use-this-tool.md#projekte-und-strapi-verwalten-admin-skripte); Aufbau: [technische Dokumentation, Kapitel 2](docs/technical-documentation.md#admin-skripte-build-tools).

## Datenformate

Welche JSON- und CSV-Dateien die App liest und schreibt (mit Beispielen), steht in den
[Konventionen](docs/conventions.md#datenformate).

## Projektstruktur (Überblick)

- `src/App.vue` – UI-Composition-Root (Verdrahtung von Komponenten, Stores und Composables)
- `src/components/` – SFCs für Liste, Sidebar-Editor, Konfiguration, Ersetzungen, Einstellungen, Modals
- `src/composables/` – Vue-Composables und Abläufe: Datenmodell, Import/Export, Feld-Mapping, Navigation, Speichern, Wikidata-Suche
- `src/domain/` – reine Logik ohne Vue und Netzwerk: Validierung, Hierarchie, Ersetzungs- und Ableitungsregeln, CSV, Suchregeln
- `src/stores/` – App-Config, User-Config, Datenmodus, Ersetzungen, Auth, Online-Modus/-Settings/-Items/-Updates
- `src/fields/` – zentrale Feldtypen-Registry
- `src/services/` – Strapi-HTTP-Zugriff (`strapiApi.js` als Basis, dazu Suche, Datenmodell, Ableitungsregeln, Collection-Layout)
- `build-tools/` – Projekt-Modi (Vite) und Admin-Skripte (Node)
- `src/assets/` – Styles (Tokens/Base/Layout/Components/Legacy), Info-Texte, Icons, Logos
- `public/app-config/` – Grundkonfiguration (`viewer-editor-app-config.v1.json`) und Wording (`wording.json`), beide zur Laufzeit geladen
- `public/` – Beispieldaten, Beispielscans
- Tests liegen als `*.test.js` neben ihrem jeweiligen Modul

Die vollständige Dateiliste mit Verantwortlichkeiten steht in der
[Technischen Dokumentation, Kapitel 3](docs/technical-documentation.md#3-projektstruktur).

## Styling-Architektur

- Zentral in `src/assets/styles/`: Tokens, Base, Layout, Components und ein Legacy-Layer.
- Das Farbthema basiert auf semantischen Root-Tokens (`--color-*`), die auf die bestehenden `--ve-*` Tokens gemappt werden.
- `--color-primary` wird zur Laufzeit aus `primaryColor` überschrieben (Grundkonfiguration bzw. Datenquelle).
- Komponenten-spezifische Styles gehören in die jeweiligen SFCs (`<style scoped lang="scss">`);
  `components/_index.scss` nur für Ausnahmen mit notwendiger globaler Wirkung.

Details: [Technische Dokumentation, Kapitel 15](docs/technical-documentation.md#15-styling-und-responsiveness).

## Lizenz

MIT License - Copyright (c) 2026 Michael Müller, Digitales Netzwerk Sammlungen.
Siehe `LICENSE`.
