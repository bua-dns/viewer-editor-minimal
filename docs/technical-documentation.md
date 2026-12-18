# Technical Documentation

> Bei Abweichungen zwischen diesem Dokument und dem Code gilt der Code.
> Dieses Dokument ist die maßgebliche Implementierungs-/Architekturreferenz;
> `README.md` ist die kurze Einstiegs- und Setup-Beschreibung; die Bedienung aus Nutzersicht steht in der
> [Bedienungsanleitung](how-to-use-this-tool.md).

## Inhalt

1. [Projektüberblick](#1-projektüberblick)
2. [Tech Stack und lokale Entwicklung](#2-tech-stack-und-lokale-entwicklung)
3. [Projektstruktur](#3-projektstruktur)
4. [Konfiguration und Wording](#4-konfiguration-und-wording)
5. [Browser-Persistenz](#5-browser-persistenz)
6. [Datenmodell, Suche und Sortierung](#6-datenmodell-suche-und-sortierung)
7. [User-Config (Tab `Konfiguration`)](#7-user-config-tab-konfiguration)
8. [Feldtypen-Registry und Bearbeitungslogik](#8-feldtypen-registry-und-bearbeitungslogik)
9. [Import, Validierung und Parsing](#9-import-validierung-und-parsing)
10. [Export und Reset](#10-export-und-reset)
11. [Ersetzungen (Replacements)](#11-ersetzungen-replacements)
12. [Online-Modus und Strapi-Integration](#12-online-modus-und-strapi-integration)
13. [Wikidata-Autosuggest](#13-wikidata-autosuggest)
14. [UI-Architektur (`App.vue`)](#14-ui-architektur-appvue)
15. [Styling und Responsiveness](#15-styling-und-responsiveness)
16. [Testabdeckung](#16-testabdeckung)
17. [Bekannte Grenzen](#17-bekannte-grenzen)
18. [Erweiterungspunkte](#18-erweiterungspunkte)

---

## 1 Projektüberblick

Der Viewer-Editor ist eine Vue-3-Single-Page-App zum Sichten, Filtern und Bearbeiten von Objektlisten mit
Scan-Vorschau. Sie arbeitet wahlweise rein lokal (JSON/CSV-Datei, [Kapitel 9](#9-import-validierung-und-parsing)
und [10](#10-export-und-reset)) oder online gegen eine Strapi-Instanz ([Kapitel 12](#12-online-modus-und-strapi-integration)).
Ein Repo, viele Deployments: die Projekt-Modi bauen je Projekt eine eigene Variante mit eigener
Grundkonfiguration ([Kapitel 2](#projekt-modi---mode-project), [4](#4-konfiguration-und-wording)). Die
Feature-Liste steht im [README](../README.md#features).

```
public/app-config/ (Grundkonfiguration, Wording)
        │  vor dem Mount geladen (main.js)
        ▼
App.vue ── Composables ── Stores ── services/ ──▶ Strapi, Wikidata
   │            │            │
   │            └── domain/ (reine Logik), fields/ (Feldtypen)
   ▼
Komponenten (Liste, Editor, Tabs)            offline: Datei rein, Datei raus
```

---

## 2 Tech Stack und lokale Entwicklung

- Framework: Vue 3 (`script setup`, Composition API), ohne externe State-Bibliothek
  (Stores sind Module mit Modul-globalen `ref`s)
- Build Tool: Vite 6
- Tests: Vitest 4; DOM-Tests mit `jsdom` und `@vue/test-utils` (nur je Datei per
  `// @vitest-environment jsdom`, alle anderen Tests laufen in `node`)
- Lint: ESLint 9 (Flat Config `eslint.config.js`) mit `eslint-plugin-vue` (`flat/recommended`,
  Template-Formatierungsregeln aus)
- CI: `.github/workflows/ci.yml` führt bei jedem Push und Pull Request `pnpm lint`, `pnpm test` und
  `pnpm build` aus
- Styling: Sass (SCSS)
- Info-Tab-Rendering: `markdown-it` + `highlight.js`
- Sprache: JavaScript (ESM)
- Deployment Base Path: generischer Build `/viewer-editor/` (`base` in `vite.config.js`); Projekt-Builds
  setzen ihn selbst (siehe [Projekt-Modi](#projekt-modi---mode-project))

### Paketmanager und Skripte

Im Repository liegt ausschließlich `pnpm-lock.yaml` (kein `package-lock.json`), d. h. der Lockfile-Stand
wird mit **pnpm** gepflegt. Ein `packageManager`-Feld in `package.json` existiert nicht. `engines` verlangt
Node ≥ 20.12 (die Admin-Skripte nutzen `process.loadEnvFile` und `util.parseEnv`). Alle Requests der
Admin-Skripte brechen nach 30 s ab (`REQUEST_TIMEOUT_MS` in `build-tools/settingsBackup.js`).

```bash
pnpm install
pnpm dev        # Vite Dev-Server
pnpm build      # Produktionsbuild
pnpm preview    # Build lokal serven
pnpm test       # vitest run
pnpm lint       # eslint .
pnpm settings:backup <project> | --all   # Strapi viewer-setting lokal sichern
pnpm items:dump <project> | --all        # alle Items der Collection lokal ablegen
pnpm fields:sync                         # Feldkonfiguration zwischen Collections prüfen/angleichen (Menü)
pnpm project:create                      # neues Projekt im Config-Repo anlegen (Menü)
```

Die Skriptnamen sind identisch für `npm run ...`; ein `npm install` erzeugt allerdings ein
konkurrierendes `package-lock.json` und sollte deshalb vermieden werden.

### Projekt-Modi (`--mode <project>`)

```bash
pnpm dev --mode xylothek-index-cards
pnpm build --mode xylothek-index-cards  # Ausgabe: dist-projects/xylothek-index-cards/
pnpm preview --mode xylothek-index-cards
```

Ohne `--mode` (bzw. mit Vites eigenen Modi `development`, `production`, `test`) entsteht der generische
Build: `base` `/viewer-editor/`, Ausgabe `dist/`. Jeder andere Modus ist ein Projektname.

- **Wo die Projekte liegen:** in einem eigenen Config-Repo, per Konvention im Nachbarordner
  `../viewer-editor-projects/<project>/`. Ein anderer Ort wird in der (ungetrackten) `.env.local` dieses
  Repos gesetzt: `VIEWER_EDITOR_PROJECTS_DIR=<pfad>`. Fehlt das Projekt, bricht der Build ab und nennt die
  vorhandenen Projekte.
- **Projektordner:** `project.json` (optional: `base`, siehe unten; `title` für `<title>`; `favicon` als
  Pfad im Projekt-`public/`), `public/` und optional `.env` / `.env.local`.
- **Overlay:** `public/` des Projekts wird über das generische `public/` gelegt; eine Projektdatei ersetzt
  die generische Datei mit demselben Pfad. Das Ergebnis liegt in `.vite/project-public/<project>/` und dient
  als `publicDir`. Im Dev-Server wird es bei Änderungen in einem der beiden Ordner neu erzeugt (Full Reload).
- **Laufzeitdateien bleiben Dateien:** `app-config/*.json` landen unverändert im Build und lassen sich auf dem
  Server ohne Rebuild austauschen.
- **Pfad `<server>/<project>/`:** Ohne `base` in `project.json` laufen Dev-Server und Preview unter
  `/<project>/` (z. B. `http://localhost:5173/xylothek-index-cards/`). Der Build ist relativ (`./`): Den Inhalt von
  `dist-projects/<project>/` in einen Ordner `<project>` auf dem Server legen, dann läuft die App unter
  `<server-url>/<project>/`, egal unter welchem Serverpfad. Die Seiten-URL muss mit `/` enden. Ein `base` in
  `project.json` überschreibt beides.
- **Secrets:** `envDir` ist der Projektordner. `VITE_*`-Werte landen lesbar im Bundle; Secrets gehören ohne
  `VITE_`-Präfix in die `.env.local` des Projekts und sind nur zur Build-Zeit verfügbar. Der Build warnt bei
  `VITE_*`-Namen, die nach Secret aussehen (`TOKEN`, `SECRET`, `PASSWORD`, `PRIVATE`, `API_KEY`).
- Code: `build-tools/projectMode.js` (Auflösen, Overlay, `index.html`-Anpassung, Vite-Plugin), eingebunden
  in `vite.config.js`. Tests: `build-tools/projectMode.test.js`.
- Deployment bleibt manuell (Inhalt von `dist-projects/<project>/` hochladen).

### Plugins

Anforderungen, die nur ein Projekt braucht, kommen nicht in den Kern, sondern als Plugin in ein eigenes
Repo. **Regel:** Ein Plugin wird es, wenn die Funktion nur für einen Datenbestand oder ein Projekt Sinn
ergibt, von einem externen Dienst oder einer schweren Bibliothek abhängt, die andere Projekte nicht
brauchen, oder einen Feldtyp, Tab, ein Importformat oder einen Config-Schlüssel bringt, den die meisten
nie nutzen. In den Kern gehört, was mindestens zwei Projekten allein durch Konfiguration nützt und auf
generischen Datenformen arbeitet. Im Zweifel zuerst Plugin: ein bewährtes Plugin in den Kern zu holen ist
billig, eine Kernfunktion wieder zu entfernen nicht.

- **Wo die Plugins liegen:** im Repo `../viewer-editor-plugins/<id>/index.js` (anderer Ort:
  `VIEWER_EDITOR_PLUGINS_DIR=<pfad>` in der `.env.local` dieses Repos).
- **Einschalten:** pro Projekt in `project.json`: `"plugins": ["wikitable-import"]`. Der generische Build
  hat nie Plugins.
- **Build-Zeit, nicht Laufzeit:** `build-tools/pluginLoader.js` erzeugt das virtuelle Modul
  `virtual:viewer-editor-plugins` (`import … from '<pfad>/index.js'`, `export default [...]`); `main.js`
  importiert es. Eine Plugin-Änderung braucht also einen neuen Build. `resolve.dedupe: ['vue']` hält eine
  Vue-Instanz, `server.fs.allow` lässt den Dev-Server die Dateien außerhalb des Repos ausliefern. Fehlt ein
  Plugin oder ist eine Id ungültig, bricht der Build ab und nennt die vorhandenen Plugins.
- **Start:** `main.js` lädt erst die Grundkonfiguration, dann `installPlugins()`
  (`src/plugins/pluginHost.js`), dann mountet es die App. Danach nehmen die Registries nichts mehr an (`seal()`). Alle Erweiterungspunkte
  teilen `createPluginRegistry()` (`src/plugins/pluginRegistry.js`): Regeltabelle zur Prüfung, eindeutige
  Id, eingefrorene Einträge.
- **Plugin-Vertrag (API-Version 1):** `export default { id, apiVersion: 1, setup(host) }`. Ein Plugin
  sieht nur `host`, nie Stores oder Composables:

  | `host.…` | Zweck |
  |---|---|
  | `importFormats.register({ id, labelKey, labelFallback, extensions, acceptsText?, parse })` | ein Importformat, siehe [9.5](#95-importformate-aus-plugins) |
  | `exportFormats.register({ id, labelKey?, labelFallback, fileName, mimeType?, build(items, context) })` | ein Exportformat, siehe unten |
  | `derivedValues.register({ id, titleKey?, titleFallback, derive, exportKey?, wikidataLookup? })` | abgeleitete Werte rechts neben den Feldeditoren, siehe unten |
  | `wording.add({ 'plugin.<id>.<handle>': { de, en } })` | Standardtexte; nur Schlüssel unter `plugin.<id>.` werden übernommen, `wording.json` des Projekts überschreibt sie |
  | `config.get()` | der Block `plugins.<id>` der Grundkonfiguration, sonst `{}` |

- **Abgeleitete Werte:** `derive(item)` liefert `[{ key, value, hint? }]` für das gewählte Item (z. B. ein
  Wikidata-Label aus Schiffsname und Baujahr). Gibt es mindestens einen Anbieter, teilt `ItemSidebar.vue` die
  Feldspalte: links die Feldeditoren, rechts `DerivedValuesPanel.vue` (ab 40rem Spaltenbreite nebeneinander,
  sonst darunter; Container Query `sidebar-field-column`). Die Werte sind schreibgeschützt, werden bei jeder
  Feldänderung neu berechnet und haben je einen `Kopieren`-Knopf, dazu je Abschnitt `Alle kopieren`
  (gefüllte Werte als `key<TAB>wert`-Zeilen); ein leerer Wert zeigt `–` und den `hint`
  (z. B. „fehlt: Baujahr“). Wirft `derive` oder liefert es keine Liste, zeigt der Abschnitt die Meldung
  `derivedValuesError` statt den Editor zu stören (`deriveValues()` in `src/plugins/derivedValues.js`).
  **Nur kopierte Werte zählen:** Mit `exportKey` meldet `Kopieren`/`Alle kopieren` die kopierten Werte
  (`record-copied` → `recordCopiedValues(key, values)` in `useViewerData.js`); sie werden im Item unter
  `exportKey` abgelegt, mit früheren Kopien zusammengeführt (`"Für Wikidata": { "label_de": "…" }`). Das ist
  eine Änderung wie jede andere (Reset, ungespeichert-Hinweis) und steht so im Download (JSON und CSV);
  online läuft sie über `useItemEditing` (`onRecordCopied`/`onForgetCopied`) in dieselbe Delta-Verfolgung wie
  eine Feldänderung, eine zurückgenommene letzte Kopie wird als `null` gesendet. Die Collection braucht dann
  ein JSON-Feld namens `exportKey`, sonst lehnt Strapi das Speichern ab;
  berechnete, aber nicht kopierte Werte stehen nirgends. Ein Knopf zeigt `Kopiert`, solange die abgelegte
  Kopie dem jetzt abgeleiteten Wert gleicht (`copiedValuesOf()`); ein Klick auf `Kopiert` nimmt die Kopie
  zurück (`forget-copied` → `forgetCopiedValues()`, ohne verbleibende Kopie entfällt der Schlüssel). Ohne `exportKey` merkt sich das Panel
  Kopien nur, solange das Item offen ist. `ItemSidebar.vue` blendet `exportKey` bei den Feldeditoren aus
  (`getDerivedExportKeys()`), die Werte stehen rechts.
  In der Liste zeigt `DerivedValuesBadge.vue` (in `ListItems.vue`, Zeilen und Karten) den Titel des Anbieters
  als Badge, sobald für das Item Werte kopiert wurden; weicht eine Kopie vom jetzt abgeleiteten Wert ab,
  gestrichelt mit `derivedValuesChanged` („geändert“) und alt/neu als Tooltip (`describeCopiedValues()`).
- **Abgleich mit Wikidata:** `wikidataLookup(item)` (optional) sagt, wie das Item auf Wikidata zu finden ist:
  die Aussage, die es eindeutig macht, `{ property: 'P14780', value: '908369.01' }` (beim Plugin
  `wikidata-values` die kopierte SDL-ID), oder das schon verknüpfte Item `{ itemId: 'Q142450999' }`; sonst
  `null`. Nach jedem Öffnen einer Datenquelle (`onDataSourceOpened` in `App.vue`: JSON-/CSV-Upload,
  Beispieldaten, Importformate) startet `checkItemsOnWikidata(rawItems)` (`useWikidataPresenceStore.js`) im
  Hintergrund: Er sammelt die Lookups aller Items (`collectLookups()` in `domain/wikidataPresence.js`) und
  fragt den Wikidata Query Service, welche Items die Aussagen tragen (SPARQL `p:/ps:`, also jeder Rang; je 200
  Werte eine Abfrage), und die Wikidata-API (`action=query&prop=info`, je 50 Items), welche verknüpften Items
  existieren (gelöschte und weitergeleitete zählen nicht; `findOnWikidata()` in `services/wikidataPresenceLookup.js`). Eine neue Datenquelle bricht eine laufende Prüfung ab.
  Lookups, die erst später entstehen (Wert kopiert, Item verknüpft), fragt `checkNewLookups(rawItems)` nach:
  `App.vue` beobachtet `lookupSignature(rawItems)` (die Schlüssel aller Lookups; die Reaktivität verfolgt nur
  die Felder, die `wikidataLookup` liest), und der Store fragt nur Schlüssel, die er für diese Datenquelle noch
  nicht gefragt hat (`withoutKeys()`), und ergänzt die Funde. `recheck()` prüft alle Items der letzten Prüfung neu.
  `WikidataPresenceBadge.vue` (in `ListItems.vue` vor `DerivedValuesBadge`) zeigt bei gefundenen Items
  `wikidataPresent` („auf Wikidata“), verlinkt auf das Item; tragen mehrere Items denselben Wert, mit Anzahl und
  allen Q-IDs im Tooltip. `DerivedValuesBadge` entfällt dann für diesen Anbieter. `WikidataPresenceStatus.vue` unter der Listenüberschrift meldet „Prüfe …“, „gefunden:
  n / m“ (m = geprüfte Werte und Items) oder den Fehler, danach mit dem Knopf „erneut prüfen“ (`recheck()`).
  Der Query Service hinkt Wikidata um Sekunden bis Minuten hinterher: frisch angelegte Items findet die Suche
  nach Aussagen erst bei einer späteren Prüfung; verknüpfte Items prüft deshalb die API, die sofort Bescheid weiß.
- **Exportformate:** je Format ein Knopf hinter dem Download (`DataTransferControls.vue`, aktiv sobald Daten
  geladen sind). Er öffnet `ExportTextDialog.vue`; der ruft beim Öffnen `build(rawItems, context)` auf
  (`buildExport()` in `src/plugins/exportFormats.js`) und zeigt `summary` (Zeilen, z. B. was übersprungen
  wurde) und `text` schreibgeschützt, mit `Kopieren` und `Herunterladen` (`fileName`, `mimeType`, Standard
  `text/plain`). `context` gibt den Abgleich mit Wikidata weiter, `{ wikidataCheckStatus, wikidataIdsOf(item) }`
  (siehe unten), damit ein Format schon vorhandene Items auslassen kann (`QuickStatements` tut das). Wirft `build` oder fehlt `text`, zeigt der Dialog `exportFormatError`. JSON und CSV bleiben
  die Datenmodi und sind keine Exportformate.
- **Fehler:** Ein Plugin mit anderer `apiVersion` oder einem `setup`, das wirft, wird übersprungen und per
  `console.warn` gemeldet; die App startet trotzdem. Was es vor dem Fehler registriert hat, wird wieder
  entfernt (`removePlugin(id)` der Registries), und seine Texte werden erst nach erfolgreichem `setup` übernommen. Plugins laufen mit allen Rechten der Seite (eigener,
  vertrauenswürdiger Code, keine Sandbox).
- **Neue Erweiterungspunkte** (Feldtypen, Tabs, Item-Aktionen, Daten-Hooks) kommen erst, wenn ein Plugin
  sie braucht; `PLUGIN_API_VERSION` steigt bei jeder Änderung, die bestehende Plugins bricht.
- Tests: `src/plugins/pluginHost.test.js` (Vertrag, mit dem Fixture-Plugin
  `test/fixtures/plugins/fixture-format/`), `build-tools/pluginLoader.test.js`.

### Admin-Skripte (`build-tools/`)

Bedienung, Optionen, Exit-Codes und Fehlerbilder stehen in der
[Bedienungsanleitung](how-to-use-this-tool.md#projekte-und-strapi-verwalten-admin-skripte). Hier nur, wie sie
gebaut sind und warum.

| Skript | CLI | Logik | Tests |
| --- | --- | --- | --- |
| `project:create` | `createProject.js` | `projectCreate.js` (Validierung, Plan, Schreiben, Strapi-Check), `projectCreateMenu.js` (Schritte) | `projectCreate.test.js` (Temp-Ordner, Fake-Strapi), `projectCreateMenu.test.js` (geskriptete Sitzungen) |
| `settings:backup` | `backupSettings.js` | `settingsBackup.js` | `settingsBackup.test.js` |
| `items:dump` | `dumpItems.js` | `itemsDump.js` | `itemsDump.test.js` |
| `fields:sync` | `syncFieldConfig.js` | `fieldConfigSync.js` (rein: Collections, Schema-Vergleich, Diff, Zielkonfiguration), `fieldSyncStrapi.js` (Lesen, Backup, Schreiben), `fieldSyncMenu.js` | `fieldConfigSync.test.js`, `fieldSyncStrapi.test.js` (Fake-Strapi), `fieldSyncMenu.test.js` |

Gemeinsam genutzt:

- `cliEnv.js` lädt `.env` und `.env.local` dieses Repos (`process.loadEnvFile`) und liefert den Projektordner
  (`VIEWER_EDITOR_PROJECTS_DIR`, Default `../viewer-editor-projects`).
- `settingsBackup.js` ist die Basis für alle Strapi-Zugriffe der Skripte: Profil aus
  `<project>/public/app-config/viewer-editor-app-config.v1.json` lesen (`readConnectionProfile`), URL
  auflösen, `viewer-setting` holen; `REQUEST_TIMEOUT_MS` (30 s) gilt für jeden Request.
  `VIEWER_SETTING_TOKEN` geht als `Bearer` mit, wenn gesetzt.
- `menuPrompts.js` (`choose`, `askText`, `confirmWith`, `runSteps`) und `menuTerminal.js` (readline auf
  **stderr**, Ctrl+C → Exit 130, Ctrl+D beendet still): die Menüs bekommen alle I/O injiziert und sind
  deshalb ohne Terminal testbar. Menüs starten nur, wenn stdin und stderr ein TTY sind.
- Validierung: Projektnamen wie bei den Projekt-Modi; Verbindungsprofile mit `validateConnectionProfile`
  der App (`src/domain/connectionProfile.js`), Objekte mit `src/domain/objects.js`.

Entscheidungen und Fallstricke:

- **`project:create` ersetzt im Ordner, benennt ihn nie um.** Windows verweigert das Umbenennen, solange ein
  Dev-Server oder Editor den Ordner beobachtet (`EPERM`/`EBUSY`). Ablauf: neue Dateien in
  `.<name>.new-<zeit>` daneben, Sicherung der zu ersetzenden Einträge in `.<name>.old-<zeit>`, diese Einträge
  löschen, neue hineinkopieren, beide Hilfsordner löschen. Erhalten bleibt `KEPT_ON_OVERWRITE`
  (`.env.local`, `settings-backups`, `item-dumps`, `_INTERN`). Scheitert ein Schritt, nennt der Fehler die
  Sicherung und das Menü fragt erneut. Ein neu angelegter Ordner wird bei einem Fehler wieder entfernt.
- **`itemsPath` steht im `viewer-setting`, nicht in der Grundkonfiguration.** Für Online-Projekte schreibt
  `project:create` deshalb `strapi-setup/<attribut>.json` (`{ version, itemsPath, fields: {} }`) zum
  Einfügen im Strapi-Admin, außerhalb von `public/`. Der abschließende Strapi-Check ist nur lesend und ohne
  Token: `configPath`, Attribut im `viewer-setting`, `<itemsPath>?pagination[pageSize]=1`; 401/403 gelten
  als ok, weil die App erst nach dem Login liest.
- **Backups sind nach `updatedAt` des Servers benannt**, eine Datei je Attribut des Single Types
  (unverändert), Strapis Systemfelder und die Quell-URL in `_meta.json`. Existiert der Ordner, wird nichts
  geschrieben: wiederholte Läufe sind billig und erzeugen keine Duplikate.
- **`items:dump`** paginiert mit `populate=*` (eine Ebene) und `sort=id:asc`, beides nur, wenn `itemsPath`
  sie nicht selbst setzt; Collection ist `itemsPath` (Legacy `item_path`) oder `--collection`. Ein
  HTTP-Fehler auf einer Seite bricht das Projekt ab, ein Teil-Dump wird nicht geschrieben.
- **`fields:sync`**: Collections sind die Attribute des `viewer-setting` mit `itemsPath` und `fields`
  (v2-Layout); das v1-Attribut `settings` wird nicht angeboten. Das Schema kommt aus
  `GET /api/content-type-builder/content-types` (Content-Type über den Plural-Namen aus `itemsPath`);
  verglichen werden Typ und bei Komponenten UID und `repeatable`. „Identisch" heißt alle Schlüssel außer
  `order`; `prefillWith` wird nur übernommen, wenn das genannte Feld im Ziel konfiguriert ist. Check und
  Sync nutzen dieselbe Regel, nach einem Sync meldet der Check „identical". Sync: Backup (`backupProject`)
  → Diff → Rückfrage → `viewer-setting` frisch lesen → `PUT <configPath>` mit
  `{ data: { <Ziel-Attribut>: … } }` (nur dieses Attribut, darin nur dieses Feld) → erneut lesen und
  prüfen. Ein neues Feld kommt ans Ende der `order`. Das Token sucht `resolveProjectToken` zuerst in
  `<project>/.env.local` bzw. `.env` des Config-Repos.

---

## 3 Projektstruktur

### Root und Konfiguration

- `index.html` - Einstiegspunkt mit Mount-Node `#app`
- `vite.config.js` - Vite-Konfiguration (Vue-Plugin, `base`, Projekt-Modi)
- `build-tools/projectMode.js` - Projekt-Modi: Projektordner auflösen, `public/`-Overlay, `index.html`-Titel/Favicon
- `build-tools/pluginLoader.js` - Plugins eines Projekts auflösen, virtuelles Modul `virtual:viewer-editor-plugins`
- `build-tools/projectCreate*.js`, `createProject.js` - neues Projekt anlegen (`pnpm project:create`)
- `package.json` / `pnpm-lock.yaml` - Abhängigkeiten und Skripte
- `CLAUDE.md` - Arbeitsregeln für Claude Code, u. a. welche Doku bei welcher Änderung mitzieht
- `docs/` - `technical-documentation.md` (dieses Dokument), `how-to-use-this-tool.md`, `conventions.md`,
  `changelog.md`
- `public/app-config/` - Grundkonfiguration `viewer-editor-app-config.v1.json` und Wording
  `wording.json`, beide zur Laufzeit geladen (siehe [4.2](#42-grundkonfiguration-publicapp-config))

### Einstieg

- `src/main.js` - Bootstrapping: lädt Grundkonfiguration und Wording (`loadBasicConfig`), mountet danach
- `src/App.vue` - Composition-Root: verdrahtet Komponenten, Stores, Composables, Watcher und Lifecycle

### Komponenten (`src/components/`)

- `AppTabs.vue` - Tab-Leiste über eine Tab-Liste aus `App.vue` (`v-model` = aktiver Tab) inkl.
  Tastatursteuerung
- `LanguageSwitch.vue` - Sprachumschalter DE/EN neben den Tabs (liest `showLanguageSwitch` selbst)
- `ListPanel.vue` - Karten-/Listenpanel inkl. trennbarem Kopf-/Body-Rendering, Hierarchie-UI
  (Level-1-Boxen, einklappbare Level-2-Gruppen), Suchfeld mit Bereichsschalter und Trefferansicht
  der bestandsweiten Suche, Create-Button
- `ListItems.vue` - eine Liste von View-Items als Scan-Karten oder Zeilen (Suspend-Checkbox, Edit-Icon,
  optional der Ort eines Treffers); genutzt für flache Liste, Level-2-Gruppen und Suchtreffer. Rendert
  lange Listen in Blöcken (`useIncrementalList`, siehe [6.6](#66-große-dateien)); `resetKey` (die
  Suchanfrage) beginnt wieder beim ersten Block
- `ItemSidebar.vue` - Editierbereich des gewählten Items (die `<aside>`): Vor/Zurück, volle Breite,
  `Item speichern`, `Item ableiten`, Aussetzen-Checkbox, Scan und Feldeditoren; hält nur eigenen UI-State
  (Bildfehler des Scans, Speichern läuft)
- `ExportTextDialog.vue` - Ergebnis eines Plugin-Exportformats: Zusammenfassung, Text, `Kopieren`,
  `Herunterladen` (siehe [Plugins](#plugins)); Dialog-Grundstil `.text-dialog*` in
  `assets/styles/components/` teilt er mit `ImportTextDialog.vue`
- `DerivedValuesPanel.vue` - rechte Spalte des Editierbereichs: abgeleitete Werte aus Plugins mit
  `Kopieren`-Knopf (siehe [Plugins](#plugins))
- `DerivedValuesBadge.vue` - Badge in der Item-Liste: für das Item wurden abgeleitete Werte kopiert
  (`geändert`, wenn eine Kopie nicht mehr zum Wert passt; Tooltip mit alt/neu)
- `WikidataPresenceBadge.vue` - Badge in der Item-Liste: das Item existiert schon auf Wikidata (Link dorthin;
  siehe [Plugins](#plugins))
- `WikidataPresenceStatus.vue` - Zeile unter der Listenüberschrift: Stand des Abgleichs mit Wikidata, „erneut prüfen“
- `ComplexValueView.vue` - Lese-Anzeige für Listen und Objekte in der Sidebar (Labels mit Link statt JSON)
- `ItemFieldEditor.vue` - Sidebar-Feldeditor; rendert Felder über die Registry und optional die
  Raw-Data-Dev-Preview
- `UserConfigPanel.vue` - User-Config-GUI (Feldliste, globale Optionen, Anwenden)
- `ConfigurationPanel.vue` - dünner Wrapper, der `UserConfigPanel` im Tab fest geöffnet rendert
- `config/AutosuggestFieldConfig.vue` - GUI-Editor für autosuggest-spezifische Feldoptionen
- `ViewerWikidataField.vue` - Viewer-Wrapper für den Feldtyp `wikidata-autosuggest`
- `DateBlockField.vue` - Editor des Feldtyps `date`: drei Texteingaben, sendet bei jeder Eingabe den ganzen Block
- `WikidataAutosuggestInput.vue` - generische Autosuggest-Eingabe (Konfiguration als Pass-through)
- `DataTransferControls.vue` - Upload/Download/Reset/Datenmodus/Beispieldaten im Header, Knöpfe der
  Plugin-Importformate
- `ImportTextDialog.vue` - Dialog zum Einfügen von Text für ein Plugin-Importformat mit `acceptsText`
- `DatabaseConnectionPanel.vue` - Tab `Einstellungen`: Verbindungsprofil, Verbindungstest,
  Datenmodell-Prüfung, Viewer-Einstellungen der Datenquelle und Anzeige/Download der Grundkonfiguration
- `OnlineAccessPanel.vue` - Offline/Online-Umschalter, Login/Logout, Status- und Save-Controls; der
  Login-Dialog hält den Fokus (`useModalFocus`, `Escape` über `useModalKeyboard`), daher kann sich während
  er offen ist nichts anderes ändern, und er schließt sich nur selbst
- `ReplacementsPanel.vue` - Tab-Panel mit Ersetzungstabellen je Feld, Entfernen-Button je Regel,
  `Ersetzungen anwenden` und Statuszeile des letzten Laufs
- `ReplacementsUnit.vue` - Inline-Eingabe für neue Ersetzungen (Sidebar und Tab)
- `LightboxModal.vue` - Modal für die Scan-Vollansicht inkl. Fullscreen
- `StartFromScratchModal.vue` - Modal für den "Neu beginnen"-Flow
- `ConfirmDiscardModal.vue` - Rückfrage vor dem Verwerfen ungespeicherter Online-Änderungen; zeigt die
  offene Frage aus `usePendingOnlineChangesGuard`
- `DeriveItemDialog.vue` - Bestätigungsdialog für `Item ableiten`: Vorschau der Werte, Hinweis aufs
  Vorab-Speichern, Ergebnis bzw. Fehler (siehe [12.12](#1212-items-ableiten))
- `DerivationRuleEditor.vue` - Editor der Ableitungsregel im Tab `Konfiguration` (unter der Feldkonfiguration)
- `InfoPanel.vue` - rendert den Info-Tab aus den sprachspezifischen Markdown-Quellen; `App.vue` lädt ihn
  erst beim ersten Öffnen des Tabs (`defineAsyncComponent`), damit `markdown-it` und `highlight.js` nicht im
  Haupt-Chunk liegen
- `footer/Identity.vue` - Footer-Identity mit Credit und Link zu den Berlin University Collections

### Composables (`src/composables/`)

Vue-Composables und Abläufe, die über Stores Zustand lesen oder ändern.

- `useViewerData.js` - Datenmodell, Import/Parsing, Validierung, Suche, Sortierung, Edit-Logik;
  `selectItem` nimmt ein ausgesetztes Item bei der Auswahl wieder auf (nicht beim erneuten Wählen desselben)
- `useDataImportExport.js` - Datei-Import/Export-Flow, Beispieldaten, Start-from-Scratch, Reset
- `useImportFormatImport.js` - Import über ein Format aus einem Plugin, aus Datei oder eingefügtem Text (siehe [9.5](#95-importformate-aus-plugins))
- `useFieldMapping.js` - Label-/Placeholder-/Hint-/Sortier-Mapping und Binding an die Feld-Registry
- `useSelectionNavigation.js` - Auswahlindex, Vor/Zurück-Navigation, Auswahl aufheben
- `useIncrementalList.js` - rendert eine lange Liste blockweise: ein `IntersectionObserver` auf ein
  Sentinel-Element am Listenende fügt den nächsten Block an (siehe [6.6](#66-große-dateien))
- `useItemEditing.js` - Items bearbeiten: Feldänderungen und kopierte abgeleitete Werte (online mit Delta-Tracking), neues Item online und
  offline, Aussetzen mit Weiterschalten, Kandidaten übernehmen; ein Auswahl-Watcher leert die
  übernommenen Kandidaten (Prefills)
- `useModalKeyboard.js` - gemeinsames Escape-Handling für Modals
- `useModalFocus.js` - Fokus in Modals: erstes Element fokussieren, Tab im Dialog halten, Fokus zurückgeben
- `useReplacementsApply.js` - Orchestrierung eines Ersetzungslaufs (lokal bzw. über die ganze Collection)
- `usePendingOnlineChangesGuard.js` - Online-Sitzung, ungespeicherte Online-Änderungen, die Rückfrage vor dem
  Verwerfen und `canWriteOnline` (online, angemeldet, Profil vorhanden: Voraussetzung jedes Schreibens nach Strapi)
- `useCollectionSearch.js` - Suchbereich in der Hierarchie (Kategorie oder gesamter Bestand), Zustand der
  Trefferansicht, navigierbare Items (siehe [6.5](#65-bestandsweite-suche-in-der-hierarchie))
- `useRemoteFieldModel.js` - lädt das Felder-Datenmodell der Online-Collection, sobald der Tab
  `Konfiguration` offen ist oder die bestandsweite Suche es braucht, einmal je Verbindung/Token/Collection
  (siehe [12.11](#1211-datenmodell-der-collection-felder-zum-hinzufügen))
- `useOnlineSave.js` - `Änderungen speichern` online (Items, dann Ersetzungsregeln); liefert `true`, wenn
  alles gespeichert wurde. `saveOnlineItemChanges(item)` ist `Item speichern` im Kopf des Editierbereichs:
  nur das offene Item (Update oder neues Item), alle anderen Änderungen und die Ersetzungsregeln bleiben
  pending. Nach jedem Speichern, das den Server erreicht haben kann (auch teilweise gescheitert), ruft es
  `onSaved`; `App.vue` übergibt dort `useSecondaryItems().syncSavedSnapshots`
- `useItemDerivation.js` - Ablauf von `Item ableiten` (Vorschau, Vorab-Speichern, Anlegen) und die
  Verdrahtung in `App.vue` (Button-Beschriftung, Sichtbarkeit des Regel-Editors)
- `useDerivationRuleDraft.js` - Entwurfszustand des Regel-Editors: Ziel-Collections, Datenmodell des Ziels,
  Fehler, Speichern
- `useSecondaryItems.js` - verknüpfte Items je sekundärer Collection laden, bearbeiten, speichern, lösen,
  löschen; Konfiguration der Collection anwenden bzw. neu laden. Nach einem Speichern übernimmt
  `syncSavedSnapshots` die Werte der Items ohne offene Änderungen als neuen Vergleichsstand (siehe [12.13](#1213-collection-layout-und-verknüpfte-items))
- `useHierarchyNavigation.js` - Hierarchie-Ansicht in beiden Modi: Felder, Level-1-Boxen, gewählte Box,
  aufgeklappte Level-2-Gruppen (siehe [12.5](#125-hierarchie-und-level-1-buckets))
- `useConfigApply.js` - `Konfiguration anwenden` und die Viewer-Einstellungen in die Datenquelle
  zurückschreiben (offline in die Daten, online per `PUT` der Settings) und wann die Tabs `Konfiguration` und
  `Einstellungen` das dürfen (siehe [12.7](#127-settings-write-back-konfiguration-anwenden-im-online-modus))
- `useOnlineSession.js` - Online-Datenquelle öffnen und schließen (Session-Watcher, Settings, dann Items),
  geladene Items durch eine Level-1-Gruppe, Suchtreffer oder nichts ersetzen; alle Abhängigkeiten injiziert
  (siehe [12.3](#123-initialisierungsfluss))
- `useStickyHeaderMetrics.js` - Sticky-Header-Stack: Höhen von Topbar, Tab-Reihe und Edit-Kopfzeile als
  CSS-Variablen, Einklappen der Topbar beim Scrollen (siehe [Kapitel 14](#14-ui-architektur-appvue))

### Domain-Logik (`src/domain/`)

Reine Logik ohne Vue, Stores und Netzwerk. Stores, Services und Composables importieren von hier,
nie umgekehrt; `domain/` nutzt nur `fields/`.

- `collectionPath.js` - `normalizeCollectionPath` / `sameCollectionPath`: Collection-Pfade ohne Query,
  Fragment und abschließende `/` vergleichen (Settings, Ableitungsregeln, sekundäre Collections)
- `connectionProfile.js` - Validator/Normalizer für Verbindungsprofile + URL-Join-Helper
- `dateBlock.js` - Datumsblock (Feldtyp `date`): Normalisierung auf `{ date_display, date_earliest,
  date_latest }` oder `null` (`normalizeDateBlockValue`, auch für Edits, Config-Apply und Strapi in beide
  Richtungen), Anzeigetext `formatDateBlock`
- `csvFormat.js` - CSV lesen (`parseCsvRecords`, quote-aware über Zeilenumbrüche) und schreiben
  (`toCsvCell`); genutzt von Import, Export und Start-from-Scratch (siehe [9.3](#93-csv-import))
- `derivationRules.js` - reine Logik der Ableitungsregeln: Normalisieren, Regel je Quell-Collection,
  Validierung, Zielwerte (Kopie, Präfix, fester Wert) und Relation (`connect`)
- `hierarchyConfig.js` - reine Hierarchie-Helfer: Feldlisten normalisieren, Hierarchie-Felder aus Settings auflösen, Level-1-/Level-2-Optionen aus Items zählen
- `itemCaption.js` - `resolveCaptionFieldKey`: aus welchem Feld die Listenkarten ihre Beschriftung nehmen
  (`itemLabelField`, sonst das erste Textfeld)
- `itemProgress.js` - `countItemProgress`: Zahl der bearbeiteten und ausgesetzten Objekte über alle
  geladenen Objekte (nicht die gefilterte Liste) für die Anzeige in der Kopfzeile; nimmt die schon
  bekannte Menge der bearbeiteten Indizes (`editedItemIndexSet`), statt die Items erneut zu lesen
- `listFilter.js` - `filterViewItems`: Suchtreffer und Reihenfolge von `filteredViewItems` (siehe
  [6.4](#64-sortierung-von-filteredviewitems)); `collectEditedIndices`: Indizes der bearbeiteten Items
- `linkedItems.js` - reine Helfer für verknüpfte Items einer sekundären Collection: Konfigurations-Scope,
  Verknüpfungsziel, Schlüssel, Felder mit Defaults, Kopfzeile, Sprach-Fallback
- `objects.js` - `isPlainObject`, auch von `build-tools/` genutzt
- `renderWindow.js` - Blockgröße (200) und Wachstum der blockweise gerenderten Liste
- `onlineFieldValues.js` - Feldwerte zwischen Viewer und Strapi: nur die Komponenten-Feldtypen
  (`wikidata-autosuggest`, `date`) werden beim Laden (`normalizeOnlineFieldValueFromStrapi`) und Speichern
  (`normalizeOnlineChangedFieldsForStrapi`) umgeformt; `getPopulatedFieldKeysFromSettings` nennt die Felder
  für `populate`
- `onlineSaveConflicts.js` - Konfliktprüfung beim Speichern: welche Felder auf dem Server seit dem
  Laden geändert wurden (leere Werte gleich, Zahl = String-Form, Objektschlüssel-Reihenfolge egal)
- `replacementRules.js` - reine Regel-Logik der Ersetzungen (ersetzbare Felder, Matching, Diff-Berechnung)
- `requestSequence.js` - "neuester Request gewinnt" für Ladevorgänge, die gemeinsamen State schreiben
- `searchQuery.js` - gemeinsame Suchregeln: Tokenisierung, Mindestlänge drei Zeichen
- `strapiQuery.js` - Strapi-Query-Aufbau: Listenpfad mit Pagination/Populate/Fields/Filtern
  (`buildItemsPathWithPopulate`), Query-Parameter an einen Pfad hängen, abgelehnten Query-Schlüssel aus
  einer Strapi-Fehlermeldung lesen (`parseInvalidStrapiQueryKey`)
- `userConfigValidation.js` - zentraler Validator für importierte bzw. geladene JSON-Config
- `valueDisplay.js` - lesbare Form von Listen und Objekten (`describeComplexValue`, `toDisplayText`), siehe
  [8.3](#83-wert-normalisierung-beim-editieren)
- `valueChecks.js` - `hasNonEmptyValue`: Grundlage für "bearbeitet", für die online gesendeten Felder und den
  Konfliktvergleich beim Speichern
- `wikidataEntityMapping.js` - Wikidata-Felder zwischen Viewer (flaches Objekt mit `id`) und Strapi
  (Komponente mit `wikidata_id` und `additional_data`) für ein Entity in beide Richtungen; Typprüfung
  `isWikidataAutosuggestType` und die Schlüssel der Wikidata-Felder (für die Datenmodell-Prüfung)
- `wikidataPrioritize.js` - liest die `autosuggest`-Konfiguration eines Wikidata-Felds: Property-IDs und
  Labels der Priorisierungsregeln (`claimPresence`, `claimValueMatch`) und `alsoGetDataFrom`; genutzt von
  `WikidataAutosuggestInput`, `ViewerWikidataField` und `config/AutosuggestFieldConfig`
- `wikidataPresence.js` - Abgleich mit Wikidata: Lookup eines Items (`lookupOf`: Aussage oder verknüpftes
  Item), Sammeln, SPARQL-Abfragen bauen und ihre Antworten lesen (siehe [Plugins](#plugins))

### Stores (`src/stores/`)

Die Aktionen der Online-Stores (`useOnline*Store.js`) lesen keinen anderen Store: Verbindung (`profile`,
`token`) und was sonst aus anderen Stores kommt (z. B. die Collection-IDs der Grundkonfiguration) übergibt
der Aufrufer. So lassen sie sich ohne den Zustand anderer Stores testen und aufrufen.

- `useAppConfigStore.js` - Grundkonfiguration (Laden, Normalisieren, Download), Viewer-Einstellungen der
  Datenquelle als Überlagerung, Sprache und Wording-Auflösung inkl. Backend-Merge
- `useUserConfigStore.js` - Feldkonfiguration und Aktionen (Add/Remove, Hinzufügen aus Datenschlüsseln,
  Reorder, Apply), dazu der Listen-Umschalter `editedItemsFirst`, der an der angewendeten Basis hängt
- `useDataTransferStore.js` - Datenmodus (JSON/CSV), Session-Persistenz, Dateinamenslogik
- `useWikidataPresenceStore.js` - Abgleich der geöffneten Items mit Wikidata: Stand, gefundene Q-IDs je
  Lookup (`wikidataIdsOf(item)`); eine neue Datenquelle bricht laufende Prüfungen ab, später entstandene
  Lookups prüft `checkNewLookups()` nach, `recheck()` alle neu
- `useReplacementsStore.js` - Ersetzungsregeln inkl. Snapshot, Change-Tracking, Export-Payload und
  Status des letzten Anwendungslaufs
- `useConnectionProfileStore.js` - Verbindungsprofil (fest aus der Grundkonfiguration oder vom Nutzer
  eingegeben und nach bestandenem Verbindungstest gespeichert), Datenmodell-Prüfung, JSON Import/Export
- `useOnlineModeStore.js` - App-Modus (`offline`/`online`, online nur mit Verbindungsprofil) und
  `Configuration only`-Schalter
- `useAuthStore.js` - Strapi-FE-User-Auth (Login/Logout/Session-Restore); das Token gilt nur für die
  Instanz, die es ausgestellt hat (siehe [12.2](#122-login-modal))
- `useOnlineSettingsStore.js` - Laden **und Zurückschreiben** der Online-Settings inkl. Backend-Wording
- `useOnlineItemsStore.js` - Laden der Online-Items: Hierarchie-Erkennung, Level-1-Optionen
  (aus Strapi oder `firstLevelStaticList`), gefiltertes Nachladen je Level-1-Wert, bestandsweite
  Serversuche (`searchOnlineItems`), Sanitizing
- `useDerivationRulesStore.js` - Ableitungsregeln (`viewer-setting.mappings`) der geöffneten Datenquelle
  und Speichern einer Regel
- `useOnlineUpdatesStore.js` - Delta-Tracking für Updates, Draft-Creates und Ersetzungsläufe über die
  gesamte Collection, Save-Orchestrator, Save-Status und Fortschritt (`saveProgress`)

### Feldtypen (`src/fields/`)

- `fieldRegistry.js` - zentrale Registry und Field-Contract (Rendering, Defaults, Value-Mapping)
- `wikidataAutosuggestField.js` - Registry-Eintrag und Wertnormalisierung für `wikidata-autosuggest`

### Plugins (`src/plugins/`)

- `pluginHost.js` - `installPlugins()`, `PLUGIN_API_VERSION`, das `host`-Objekt für Plugins
- `pluginRegistry.js` - `createPluginRegistry()`: gemeinsame Form aller Erweiterungspunkte (prüfen,
  registrieren, versiegeln)
- `importFormats.js` - Registry der Importformate aus Plugins
- `exportFormats.js` - Registry der Exportformate aus Plugins und `buildExport()` (fängt Fehler ab)
- `derivedValues.js` - Registry der Anbieter abgeleiteter Werte und `deriveValues()` (fängt Fehler ab)

### Services (`src/services/`)

- `fileDownload.js` - `triggerBrowserDownload()`: Text als Datei-Download (Daten-Download und Exportformate)
- `clipboard.js` - `copyText()`: Zwischenablage mit Fallback ohne Clipboard-API; lehnt ab, wenn nichts kopiert
  wurde. Abgeleitete Werte und Exportdialog zeigen dann `clipboardCopyFailed` und markieren nichts als kopiert;
  die Rohdaten-Vorschau meldet es nur per `console.warn`
- `strapiApi.js` - Basis des Strapi-HTTP-Zugriffs (`strapiFetchJson` mit Timeout und Fehlerform), Login,
  `/api/users/me`, v1-Settings schreiben, paginiertes Item-Fetching, Item-Create/Update,
  Item-Normalisierung; Query-Aufbau und Abbildung der Komponentenfelder kommen aus `domain/`
  (`strapiQuery.js`, `onlineFieldValues.js`)
- `strapiDataModelCheck.js` - Datenmodell-Prüfung je Collection (siehe [12.10](#1210-datenmodell-prüfung-tab-einstellungen))
- `strapiSearch.js` - bestandsweite Textsuche mit Strapi-Filtern (`$containsi`): durchsuchbare Felder,
  Filteraufbau, Wiederholung ohne abgelehnte Felder, Trefferobergrenze (`MAX_SEARCH_HITS`)
- `strapiDataModel.js` - Felder der Collection hinter `itemsPath`: aus dem Content-Type-Schema oder,
  ohne Leserecht darauf, aus einem Beispiel-Item; Liste der Collection-Types (Ziele der Ableitungsregeln)
- `strapiMappings.js` - Schreiben der Ableitungsregeln (`PUT <configPath>` mit `{ data: { mappings } }`)
- `strapiCollectionConfig.js` - Collection-Layout: Settings-Datensatz roh lesen, ein Collection-Attribut
  frisch lesen und schreiben, verknüpfte Items laden, lösen und löschen
- `viewerSettingsLayout.js` - liest den Settings-Datensatz als v1 oder v2 (Collection-Layout) und führt
  geänderte Settings bzw. Ersetzungen in ein Collection-Attribut zurück
- `wikidataApi.js` - `createWikidataClient()`: Wikidata-Suche inkl. Priorisierung, Claim-/Statement-Nachladen,
  Lokalisierung, jeder Request mit Timeout
- `wikidataPresenceLookup.js` - `findOnWikidata()`: welche Wikidata-Items bestimmte Aussagen tragen und welche
  verknüpften Items existieren (Query Service per SPARQL bzw. Wikidata-API), für den Abgleich nach dem Öffnen einer Datenquelle
- `publicConfigUrls.js` - Kandidaten-URLs und Fetch für Konfigurationsdateien in `public/`

### Assets (`src/assets/`)

- `styles/index.scss` - globaler Styling-Einstieg; Layer `tokens/`, `base/`, `layout/`, `components/`,
  `legacy.scss`
- `styles/components/_index.scss` - Ausnahme-Layer für notwendige globale Sonderfälle
- `texts/info-de.md`, `texts/info-en.md` - Markdown-Quellen für den Info-Tab
- `icons/` - SVG-Icons für Editor-Controls (`arrow-down`, `edit-3`, `eye`, `eye-off`,
  `maximize-2`, `minimize-2`)
- `logos/` - Logo für den Footer (`dns-v1.svg`)

### Statische Dateien (`public/`)

- `sample-data.json` (mit `config`), `sample-data.csv` - Beispieldaten je Datenmodus
- `sample-card-1.jpg` … `sample-card-3.jpg` - Beispielscans für die Kartenansicht
- `app-config/viewer-editor-app-config.v1.json`, `app-config/wording.json` - Grundkonfiguration und Wording

### Tests

Alle Tests liegen neben ihrem Modul (`*.test.js`); Inhalte siehe [Kapitel 16](#16-testabdeckung). Gemeinsame
Test-Helfer liegen in `test/helpers/`: `storageMock.js` (`createLocalStorageMock`) und `domStubs.js`
(`installDomStubs`: `ResizeObserver`, `confirm`, beide Storages; `chooseFile` für Datei-Inputs).

---

## 4 Konfiguration und Wording

### 4.1 Zwei Ebenen

Es gibt genau zwei Konfigurationsebenen:

1. **Grundkonfiguration** - eine JSON-Datei, die neben dem Build in `public/app-config/` liegt und vor
   dem ersten Rendern geladen wird (siehe [4.2](#42-grundkonfiguration-publicapp-config)).
2. **Konfiguration der Datenquelle** - offline das `config`-Objekt der hoch- bzw. heruntergeladenen
   JSON-Datei, online `viewer-setting.settings` in Strapi (siehe [4.3](#43-konfiguration-der-datenquelle)).

Präzedenzregel: **Datenquelle vor Grundkonfiguration, Schlüssel für Schlüssel.** Wird die Datenquelle
geschlossen (Import ohne `config`, CSV-Import, Verlassen des Online-Modus, Logout), gilt wieder die
Grundkonfiguration.

Die Schlüssel sind nach Rolle gruppiert:

| Gruppe | Schlüssel | Ablage |
| --- | --- | --- |
| Bootstrap | `connectionMode`, `connectionProfile` | nur Grundkonfiguration (ein vom Nutzer eingegebenes Profil: siehe [12.1](#121-verbindungsprofil)) |
| Viewer-Einstellungen | `language`, `languageMode`, `primaryColor`, `dataInspectionMode` | Grundkonfiguration als Default, Datenquelle überschreibt |
| Feldkonfiguration | `fields`, `itemLabelField`, `markAsEditedBasis`, `showOnlyNonEmptyFields`, `hierarchyFields`, `firstLevelStaticList` | nur Datenquelle, kein Default (siehe [Kapitel 7](#7-user-config-tab-konfiguration)) |
| Anbindung (online) | `itemsPath`, `scanField`, `createKeyField` | nur `viewer-setting.settings` |
| Wording | Handle → Sprachmap | `public/app-config/wording.json`; online zusätzlich `viewer-setting.wording` |
| Ersetzungen | `replacements` | Datenquelle (siehe [Kapitel 11](#11-ersetzungen-replacements)) |
| Funktionsschalter | `deriveItems` | nur Grundkonfiguration (siehe [12.12](#1212-items-ableiten)) |
| Ableitungsregeln | `mappings` | nur online, eigenes Prop `viewer-setting.mappings` (siehe [12.12](#1212-items-ableiten)) |
| Collection-Layout | `primaryCollection`, `secondaryCollections`, `appTitle` | nur Grundkonfiguration (siehe [12.13](#1213-collection-layout-und-verknüpfte-items)) |

Im **Collection-Layout** (Grundkonfiguration mit `primaryCollection`) teilen sich mehrere Deployments
einen `viewer-setting`. Dort liegen Feldkonfiguration, Anbindung und Ersetzungen je Collection in einem
eigenen JSON-Prop; die Viewer-Einstellungen kommen dann nur aus der Grundkonfiguration.

Konfiguration wird nicht im Browser gespeichert. Einzige Ausnahme ist ein vom Nutzer eingegebenes
Verbindungsprofil (siehe [Kapitel 5](#5-browser-persistenz)).

### 4.2 Grundkonfiguration (`public/app-config/`)

Der Dateiname ist fest: `viewer-editor-app-config.v1.json` (`BASIC_CONFIG_FILE` in
`useAppConfigStore.js`).

```json
{
  "version": 1,
  "connectionMode": "switchable",
  "connectionProfile": null,
  "language": "de",
  "languageMode": "multi",
  "primaryColor": "#0066CC",
  "dataInspectionMode": false,
  "deriveItems": false,
  "editLayout": "standard"
}
```

| Schlüssel | Werte (Default) | Wirkung |
| --- | --- | --- |
| `connectionMode` | `switchable` \| `offline` \| `online` (`switchable`) | `switchable` zeigt den Umschalter `Offline \| Online`; `offline`/`online` fixieren den App-Modus. |
| `connectionProfile` | Objekt `{ label?, baseUrl, configPath }` oder `null` | Fest vorgegebenes Strapi-Profil; im Tab `Einstellungen` nur lesbar. Ein ungültiges Profil wird als `null` behandelt und per `console.warn` gemeldet. |
| `language` | Sprachcode (`de`) | Startsprache |
| `languageMode` | `single` \| `multi` (`multi`) | Nur bei `multi` erscheint der Umschalter `DE \| EN`. |
| `primaryColor` | CSS-Farbe (`#0066CC`) | wird als `--color-primary` gesetzt (siehe [Kapitel 15](#15-styling-und-responsiveness)) |
| `dataInspectionMode` | `true` \| `false` (`false`) | blendet im Sidebar-Editor `show/hide raw data` und `Copy raw data` ein |
| `deriveItems` | `true` \| `false` (`false`) | schaltet `Item ableiten` ein (nur online; nur ein literales `true` gilt), siehe [12.12](#1212-items-ableiten) |
| `editLayout` | `standard` \| `wide-editor` (`standard`) | Aufteilung im Tab `Bearbeiten` bei gewähltem Item: `wide-editor` gibt dem Editierbereich mehr Platz, zeigt eine größere Karte statt zwei und die Kategorien der ersten Ebene in zwei Spalten; unbekannte Werte gelten als `standard`, siehe [Kapitel 15](#15-styling-und-responsiveness) |
| `primaryCollection` | Name eines JSON-Props von `viewer-setting` (`''`) | schaltet das Collection-Layout ein: diese Collection ist die Liste; ohne Wert gilt `viewer-setting.settings`, siehe [12.13](#1213-collection-layout-und-verknüpfte-items) |
| `secondaryCollections` | Liste von Prop-Namen (`[]`) | Collections, deren verknüpfte Items unter dem gewählten Item erscheinen (nur mit `primaryCollection`) |
| `appTitle` | Sprachmap oder `null` | App-Titel des Deployments; schlägt `wording.appTitle` der Datenquelle |
| `plugins` | Objekt `{ <plugin-id>: { … } }` (`{}`) | Einstellungen der eingebauten Plugins, je Plugin ein Block; das Plugin liest ihn mit `host.config.get()`, siehe [Plugins](#plugins) |

- **Laden:** `main.js` ruft `loadBasicConfig()` auf und mountet die App erst danach. Grundkonfiguration
  und `wording.json` werden parallel über `resolvePublicConfigUrls(..., 'app-config')` und
  `fetchFirstAvailableConfigText` (`src/services/publicConfigUrls.js`) geladen: ein Dateiname wird
  unter den Präfixen `location.pathname`, `import.meta.env.BASE_URL` und `/` gesucht.
- **Fehlerfall:** fehlt eine Datei oder ist sie ungültig, gelten die fest eingebauten Defaults der
  Normalizer bzw. die Inline-Fallbacks der `t()`-Aufrufe. Die App startet immer; der Grund steht in
  `lastBasicConfigLoadError` und als `console.warn`.
- **Anzeige und Erzeugen:** Der Bereich `Grundkonfiguration` im Tab `Einstellungen` zeigt die Werte nur an.
  Änderungen an den Viewer-Einstellungen werden im Bereich darüber mit der Datenquelle gespeichert (siehe
  [4.3](#43-konfiguration-der-datenquelle)). `Grundkonfiguration als JSON herunterladen`
  (`exportBasicConfigAsJson(draft)`) erzeugt die Datei für `public/app-config/`; die Option
  `Verbindungsprofil in die Datei übernehmen` fügt das aktuelle Profil als festes `connectionProfile` ein.
- **Altlast:** ein früher gespeicherter localStorage-Eintrag `viewerEditor.appConfig.v1` wird beim Laden
  entfernt und nicht mehr gelesen.

### 4.3 Konfiguration der Datenquelle

| | Offline (JSON-Datei) | Online (`viewer-setting`) |
| --- | --- | --- |
| Viewer-Einstellungen | `config.language`, `config.languageMode`, … | `settings.language`, `settings.languageMode`, … |
| Feldkonfiguration | `config.fields`, … | `settings.fields`, … |
| Wording | - (nur `wording.json`) | `wording` |
| Ersetzungen | `replacements` | `replacements` |
| Ableitungsregeln | - | `mappings` |

- Die Viewer-Einstellungen liegen flach neben den Feldkonfigurations-Schlüsseln. Nur vorhandene, gültige
  Schlüssel überschreiben (`pickViewerSettings`); eine Datenquelle ohne sie nutzt die Grundkonfiguration.
- `useAppConfigStore` hält sie in `dataSourceViewerSettings`; `primaryColor`, `languageMode` und
  `dataInspectionMode` sind computed über Grundkonfiguration plus Datenquelle.
- `language` der Datenquelle setzt die Sprache beim Öffnen. Der Umschalter `DE | EN` ändert sie danach
  nur für die Sitzung. Endet eine Überschreibung der Sprache, gilt wieder die Sprache der
  Grundkonfiguration; ohne Sprach-Überschreibung bleibt die Wahl des Nutzers stehen.
- Gesetzt werden sie beim JSON-Import mit gültiger `config` (`useDataImportExport`) und nach dem Laden der
  Online-Settings (`useOnlineSession`); geleert bei jedem anderen Import und beim Schließen der Online-Datenquelle.
- Der Validator prüft die Typen (`language` nicht-leerer String, `languageMode` `single`/`multi`,
  `primaryColor` nicht-leerer String, `dataInspectionMode` Boolean).

**Bearbeiten im Tab `Einstellungen`:** Der Bereich `Viewer-Einstellungen` ist nur bei geöffneter
Datenquelle aktiv (offline: Daten geladen; online: angemeldet und Settings geladen).
`Auf Datenquelle anwenden` setzt alle vier Werte als Überschreibung, `Werte der Grundkonfiguration
verwenden` entfernt sie.

- Offline: der Stand wird `isDirty`, die Werte gehen mit dem nächsten JSON-Download in `config`; ein
  CSV-Datenmodus schaltet auf JSON um.
- Online: `buildMergedOnlineSettings()` in `useConfigApply` schreibt sie wie `Konfiguration anwenden` per
  `PUT <configPath>` zurück (siehe [12.7](#127-settings-write-back-konfiguration-anwenden-im-online-modus))
  und ändert damit den Viewer für alle Nutzer dieser Instanz.

### 4.4 Wording, Backend-Merge und Sprachen

- `public/app-config/wording.json` enthält pro Handle eine Sprachmap, z. B.
  `{ "tabEdit": { "de": ..., "en": ... } }`. Jeder `t(key, fallback)`-Aufruf in `src/` trägt einen
  Inline-Fallback.
- `t(key, fallback)` löst gegen die aktive Sprache auf; Fallback-Kette:
  aktive Sprache → `de` → `en` → übergebener Fallback.
- Online-Settings können ein eigenes Wording mitliefern (`response.data.wording`). Nach erfolgreichem
  Settings-Load ruft `useOnlineSession` `setOnlineWording(result.wording)` auf; beim Verlassen des Online-Modus
  bzw. bei fehlgeschlagenem Load wird `clearOnlineWording()` aufgerufen. Offline gibt es nur das lokale
  Wording.
- **Merge-Regel** (`mergedWording` in `useAppConfigStore.js`): Basis ist das lokale Wording; Backend-Einträge
  werden **je Handle sprachweise darüber** gemischt (`{ ...localEntry, ...backendEntry }`). Ein Backend-Handle,
  das nur `en` liefert, ersetzt also nur `en` und lässt `de` lokal bestehen. Reine Backend-Handles ohne
  lokale Entsprechung werden übernommen.
- **Geschützte Handles:** `tabDatabaseConnection` und `dbConnectionOpenTab` sind in
  `localWordingOverrideKeys` gelistet und werden vom Backend-Wording **nie** überschrieben, damit die
  Tab-Benennung `Einstellungen` / `Settings` stabil bleibt.

---

## 5 Browser-Persistenz

Alle Schlüssel sind mit `viewerEditor.` präfixiert und versioniert. Zugriffe auf den Storage sind gegen
nicht verfügbaren Storage abgesichert. Konfiguration liegt nicht im Browser; die einzige Ausnahme ist ein
vom Nutzer eingegebenes Verbindungsprofil.

| Schlüssel | Storage | Owner | Inhalt | Restore | Löschen/Ersetzen |
| --- | --- | --- | --- | --- | --- |
| `viewerEditor.connectionProfile.v1` | localStorage | `useConnectionProfileStore` | vom Nutzer eingegebenes Verbindungsprofil (`version`, `label`, `baseUrl`, `configPath`, `updatedAt`) | `initializeConnectionProfile()` beim App-Start, nur wenn die Grundkonfiguration kein Profil mitbringt | `Gespeichertes Profil löschen`; Speichern/Import (nach bestandenem Verbindungstest) ersetzt |
| `viewerEditor.authSession.v2` | localStorage | `useAuthStore` | Strapi-JWT mit der normalisierten `baseUrl` der Instanz, die es ausgestellt hat (`{ token, baseUrl }`) | `restoreSession()` beim App-Start, nur wenn das Profil auf dieselbe Instanz zeigt (holt anschließend `/api/users/me`) | Logout, fehlgeschlagener Restore und ein Token einer anderen Instanz entfernen den Eintrag |
| `viewerEditor.appMode.v1` | localStorage | `useOnlineModeStore` | App-Modus `offline` \| `online` | beim App-Start; ein fixierter `connectionMode` hat Vorrang; `online` ohne Profil wird zu `offline` | Moduswechsel schreibt neu |
| `viewerEditor.onlineConfigOnly.v1` | localStorage | `useOnlineModeStore` | Schalter `Configuration only` | beim App-Start | Toggle im Header schreibt neu |
| `viewerEditor.dataMode.v1` | **sessionStorage** | `useDataTransferStore` | aktiver Datenmodus `json` \| `csv` | beim Start der Session | Moduswechsel schreibt neu |

Ein Token unter dem alten Schlüssel `viewerEditor.authToken.v1` (ohne Instanz) übernimmt `restoreSession()`
einmal für das gerade gespeicherte Profil; danach liegt es unter `authSession.v2`.

Entfernte Altlasten: `viewerEditor.appConfig.v1` (localStorage, App-Settings-Snapshot) und
`viewerEditor.userConfig.v1` (sessionStorage, Kopie der Feldkonfiguration) werden beim Start gelöscht und
nicht mehr gelesen.

Nicht im Browser persistiert werden Items, Feldkonfiguration, Ersetzungsregeln, Auswahl und Dirty-State:
sie leben nur im Speicher und gehen beim Reload verloren. Ihre Ablage ist die Datenquelle - offline die
exportierte JSON-Datei, online Strapi (siehe [11.4](#114-persistenz-der-regeln)).

---

## 6 Datenmodell, Suche und Sortierung

Die zentrale Logik liegt in `useViewerData()` (`src/composables/useViewerData.js`).

### 6.1 Reaktive States

- `rawItems` - aktuell bearbeitete Datensätze
- `viewItems` - abgeleitete Liste mit UI-Metadaten
  - `_uid` - stabile Identifikation in der UI
  - `_index` - Verweis auf den Index in `rawItems`
  - `_searchText` - normalisierter Suchtext je Datensatz
- `importSnapshot` - unveränderte Kopie des letzten gültigen Imports (Basis für Reset und Online-Delta)
- `suspendedItemIndices` - Array mit Item-Indizes (`number[]`), die als `suspendEditing` markiert sind;
  der Status wird bewusst **nicht** in die Item-Objekte geschrieben
- `selectedUid`, `searchQuery`, `isDirty`, `importFileName`
- `importedConfig` - optional eingebettete JSON-Config aus dem letzten JSON-Import
- `errorMessage` - Validierungs- oder Parse-Fehler

`replacements` und `replacementsSnapshot` liegen im `useReplacementsStore`
(siehe [Kapitel 11](#11-ersetzungen-replacements)).

### 6.2 Computed Values

- `hasData` - `rawItems.length > 0`
- `selectedViewItem` / `selectedRawItem` - aktueller UI-Eintrag bzw. das zugehörige Rohobjekt
- `editedItemIndexSet` - Indizes der Items mit Wert in `markAsEditedBasis` (`collectEditedIndices`);
  genutzt von der Sortierung und vom Fortschrittszähler in der Kopfzeile
- `filteredViewItems` - gefilterte **und sortierte** Liste (siehe unten)

### 6.3 Suche

- `toSearchText(item)` kombiniert alle Feldwerte zu einem lowercase String; Listen und Objekte (Wikidata-
  Einträge, Datumsblöcke) mit ihrem lesbaren Text (`toDisplayText`), `__onlineMeta` nicht.
- `tokenizeSearchQuery(query)` (`searchQuery.js`) normalisiert und splittet die Suchanfrage; dieselben
  Regeln gelten für die Serversuche (siehe [6.5](#65-bestandsweite-suche-in-der-hierarchie)).
- **Die Suche greift erst ab drei Zeichen** (`MIN_SEARCH_QUERY_LENGTH`); kürzere Eingaben filtern nicht.
- Ein Datensatz matcht nur, wenn **alle** Tokens in `_searchText` vorkommen (AND-Verknüpfung).
- Beispiel: `"oak berlin"` liefert nur Items, deren `_searchText` sowohl `oak` als auch `berlin` enthält.

### 6.4 Sortierung von `filteredViewItems`

Die Logik liegt in `filterViewItems` (`src/domain/listFilter.js`). Sortiert wird in drei Stufen:

1. **Prioritätsgruppe** aus Bearbeitungsstand und Suspend-Status:
   - Standard (`editedItemsFirst = false`): nicht bearbeitet (0) → `suspendEditing` (1) → bearbeitet (2).
     Bearbeitete Items stehen also am Ende, suspendierte davor.
   - Invertiert (`editedItemsFirst = true`, Toggle im Listenkopf): bearbeitet (0) → nicht bearbeitet (1)
     → `suspendEditing` (2).
2. **Label-Trefferpunktzahl** (absteigend): Wenn ein `itemLabelField` konfiguriert ist, zählt pro
   Suchtoken ein Punkt, wenn das Token im Labelwert vorkommt. Dadurch stehen Labeltreffer vor reinen
   Volltexttreffern, ohne die Suche auf das Label zu beschränken.
3. **Originalreihenfolge** als stabiler Tie-Break.

"Bearbeitet" wird über `markAsEditedBasis` bestimmt (siehe [7.2](#72-globale-optionen)).

Umgesetzt ist das ohne Vergleichssortierung der ganzen Liste: Die Treffer werden in der Reihenfolge der
Liste auf drei Prioritäts-Töpfe verteilt; nur innerhalb eines Topfs wird nach Label-Treffern sortiert, und
nur wenn gesucht wird. Ohne Suche, bearbeitete und ausgesetzte Items bleibt die Liste, wie sie ist.

### 6.5 Bestandsweite Suche in der Hierarchie

Ohne Hierarchie deckt die lokale Suche alle geladenen Items ab. Mit Hierarchie bestimmt
`useCollectionSearch` den **Suchbereich**:

- **Ist eine Level-1-Kategorie gewählt**, sucht die Suche nur in ihr.
- **Ist keine gewählt**, sucht sie im gesamten Bestand.
- Der Schalter **Gesamter Bestand** neben dem Suchfeld erzwingt innerhalb einer Kategorie die
  bestandsweite Suche. Ohne Auswahl ist er angehakt und gesperrt. Er wird nicht gespeichert.

Im bestandsweiten Bereich ersetzt eine **Trefferansicht** den Level-2-Baum: eine flache Liste mit dem
Ort jedes Treffers (`Level-1 / Level-2`, leere Werte als "Ohne Zuordnung") und dem Knopf
`Zurück zu den Kategorien`.

- **Offline** liegen alle Items im Speicher; die Trefferansicht filtert live (ab drei Zeichen). Zurück
  leert die Suchanfrage. Zurück und das Abschalten des Schalters schließen das geöffnete Item, weil es
  außerhalb der wieder gezeigten Kategorie liegen kann.
- **Online** startet die Suche erst mit Enter oder dem Knopf `Suchen` (jede Suche ist ein paginierter
  Server-Durchlauf). `searchOnlineItems` sucht serverseitig (siehe [12.4](#124-query-aufbau)); die Treffer
  ersetzen die geladenen Items über denselben Weg wie ein Kategoriewechsel (`replaceOnlineItems` in
  `useOnlineSession`): Rückfrage bei ungespeicherten Änderungen, Request-Sequenz, Config-Apply. Die Suchanfrage
  bleibt danach als lokaler Filter über den Treffern stehen. Treffer lassen sich bearbeiten und speichern
  wie Items einer Kategorie. Zurück (Knopf, leere Anfrage + Enter, Abschalten des Schalters) lädt die
  gewählte Kategorie neu bzw. leert die Liste ohne Auswahl; ein Klick auf eine Level-1-Box verlässt die
  Treffer ebenfalls. Mehr als 500 Treffer lädt die Suche nicht und bittet um eine genauere Anfrage (siehe
  [12.4](#124-query-aufbau)).

Trefferzähler im Listenkopf und Vor/Zurück folgen dem, was die Liste zeigt (`navigableViewItems`): in einer
Kategorie nur deren Treffer, in der Trefferansicht alle.

### 6.6 Große Dateien

Offline-Dateien mit 100 000+ Items (gemessen: 193 584 Items, 27 MB) bleiben bedienbar. Drei Stellen sorgen
dafür:

- **Blockweises Rendern.** `ListItems.vue` rendert nicht alle Items, sondern 200 (`RENDER_BATCH_SIZE` in
  `renderWindow.js`) und fügt je 200 an, sobald das Sentinel-Element am Listenende 800 px vor dem Viewport
  liegt (`useIncrementalList`); der Knopf `Weitere anzeigen` im Sentinel tut dasselbe per Klick. Neu
  berechnete Listen (Edit, Sortierwechsel) behalten die gerenderte Menge, eine neue Suchanfrage beginnt
  wieder bei einem Block. Das gewählte Item muss nicht gerendert sein: Es steht im Editierbereich, und
  Vor/Zurück arbeitet auf der ganzen Liste. Suche, Zähler und Navigation lesen immer die vollständige
  `filteredViewItems`.
- **Filter ohne Tracking pro Item.** `filteredViewItems` liest die View-Items über `toRaw` statt über den
  reaktiven Proxy; sonst registriert Vue bei jeder Suchanfrage hunderttausende Abhängigkeiten (gemessen
  0,3-1 s je Tastendruck, jetzt 10-90 ms). Weil `_searchText` nur in `useViewerData` geändert wird
  (`refreshSearchText`), zählt dort der Ref `searchTextRevision` hoch; der Filter hängt davon ab und von
  `viewItems.value` selbst (Neuaufbau beim Laden, neues Item).
- **Bearbeitet-Status getrennt vom Filter.** `editedItemIndexSet` liest das Basisfeld aller Items in einem
  eigenen Computed. Eine neue Suchanfrage liest es deshalb nicht erneut; nur eine Änderung am Basisfeld
  rechnet es neu (bei 193 584 Items knapp 0,4 s je Tastendruck in diesem Feld).

Laden (Parsen, zwei Kopien per JSON, Suchtexte) und `Konfiguration anwenden` (Normalisierung jedes Items)
gehen weiterhin über alle Items und dauern bei dieser Größe je zwei bis drei Sekunden.

---

## 7 User-Config (Tab `Konfiguration`)

Die User-Config ist modularisiert: `UserConfigPanel.vue` kapselt die GUI, `useUserConfigStore.js` State
und Aktionen, `useConfigApply.js` das Anwenden und Zurückschreiben (`App.vue` verdrahtet nur). Gerendert wird sie im Tab `Konfiguration`,
dort dauerhaft geöffnet.

**Die Feldkonfiguration hat keinen Default.** Sie kommt immer aus der Datenquelle (`config` der JSON-Datei
bzw. `viewer-setting.settings`, siehe [4.1](#41-zwei-ebenen)). Jeder Import setzt sie zuerst zurück
(`initializeUserConfig()`) und wendet dann eine mitgelieferte `config` an. Eine Datenquelle ohne `config`
(reines JSON-Array, CSV) startet ohne Felder - außer offline beim ersten Laden, siehe unten; es wird nichts
aus den Datenschlüsseln abgeleitet und nichts im Browser zwischengespeichert.

`Feld hinzufügen` ist ein **Dropdown der noch nicht konfigurierten Felder**: online die Felder des
Strapi-Datenmodells mit ihrem Strapi-Typ (`label (string)`, siehe
[12.11](#1211-datenmodell-der-collection-felder-zum-hinzufügen)), danach die Schlüssel der geladenen
Items (`availableFieldKeys`, ohne reservierte Schlüssel). Online ist das Datenmodell nötig, weil die
geladenen Items nur die schon konfigurierten Felder enthalten; neue Strapi-Felder tauchen dort nie auf.
Die letzte Option `Eigener Feldname ...` blendet ein Textfeld für freie Namen ein; gibt es nichts
anzubieten (offline ohne Daten), steht nur das Textfeld da. Daneben `Alle hinzufügen`
(`addUserConfigFieldsFromDataKeys`; lässt strukturierte Felder - Relationen, Medien, Komponenten, JSON -
aus, die das Dropdown einzeln weiter anbietet) und online `Datenmodell neu laden`. Hinzugefügte Felder erhalten
den zum Strapi-Typ passenden Viewer-Typ (`text`/`richtext` → `text`, `integer`/`biginteger` → `integer`,
`boolean` → `checkbox`, sonst `normal`); wirksam werden sie mit `Konfiguration anwenden`. Nicht konfigurierte Schlüssel bleiben in den Daten erhalten: `Konfiguration
anwenden` entfernt nur Felder, die zuvor angewendet und dann aus der Konfiguration gelöscht wurden.

Offline ist der Tab immer nutzbar, auch ohne geladene Daten; dann steht über dem Formular ein Hinweis, dass
die Konfiguration mit den Daten gespeichert wird. Eine so vorbereitete Konfiguration bleibt beim ersten
Laden von Daten ohne eigene `config` erhalten und wird auf die Items angewendet
(`prepareFieldConfigForNewData` in `useDataImportExport`); `Neu beginnen` übernimmt sie in die `config`
des erzeugten Datensatzes. Bringen die Daten eine eigene `config` mit oder waren schon Daten geladen, wird
die Feldkonfiguration ersetzt. Online ist der Tab nutzbar, sobald gültige Online-Settings vorliegen, auch
ohne geladene Items (`Configuration only`).

### 7.1 Optionen pro Feld

Reservierte Schlüssel (`scan`, `suspendEditing`, `__onlineMeta`) erscheinen nicht als konfigurierbare
Datenfelder. Pro konfiguriertem Feld einstellbar:

- `type`: `normal`, `text`, `integer`, `checkbox`, `candidate`, `wikidata-autosuggest`
- `label` - alternative Feldbeschriftung
- `placeholder` - Platzhaltertext im Eingabefeld
- `hint` - Hinweistext unter dem Eingabefeld
- `fieldWidth` - Layoutbreite im Sidebar-Editor (`33%`, `50%`, `100%` für 3/2/1 Felder pro Zeile;
  ungültige Werte fallen auf `100%` zurück)
- `readOnly` (nicht für `wikidata-autosuggest`) - sichtbar, aber nicht editierbar
- `hidden` (alle Typen) - Feld erscheint nicht im Sidebar-Editor, bleibt aber in den Daten und in
  der Konfiguration; so kann es weiter als `prefillWith`-Quelle dienen
- `prefillWith` (alle Typen außer `checkbox`, Spalte "Prefill") - Dropdown auf ein `normal`-Feld.
  Bei `wikidata-autosuggest` wird dessen Wert als Suchtext vorbefüllt (siehe [7.3](#73-zusatzoptionen-für-wikidata-autosuggest)).
  Bei allen anderen Typen zeigt ein leeres Feld den Wert als Vorschlag (graue Kursivschrift auf grauem
  Feld, `components/FieldEditorControl.vue`); gespeichert wird erst mit dem Haken rechts im Feld, mit
  Enter (Strg+Enter im Textfeld) oder beim Bearbeiten. Das x rechts im Feld verwirft den Vorschlag bzw. den vorbefüllten
  Suchbegriff, bis das Item erneut geöffnet wird. Felder mit Vorschlag bleiben auch bei
  `showOnlyNonEmptyFields` sichtbar. Ältere Configs mit `autosuggest.prefillWith` werden beim Laden
  nach `prefillWith` verschoben.
- Reihenfolge per Drag-and-Drop; entfernt wird ein Feld mit dem x am Zeilenende

Zusätzlich können Felder manuell angelegt und wieder entfernt werden.

### 7.2 Globale Optionen

- `itemLabelField` - Feldschlüssel für das Item-Label in Karten-/Listenansicht; ohne Wert das erste
  Textfeld (Typ `normal`) in Feldreihenfolge (`resolveCaptionFieldKey`, Store: `appliedCaptionFieldKey`);
  beeinflusst zusätzlich die Suchsortierung (siehe [6.4](#64-sortierung-von-filteredviewitems)).
- `markAsEditedBasis` - Feldschlüssel, dessen Inhalt den **Bearbeitungsstand** eines Items definiert:
  - Ein Item gilt als "bearbeitet", sobald dieses Feld einen nicht-leeren Wert hat
    (`hasNonEmptyValue`: `''`, `null`, `undefined`, `[]`, `{}` gelten als leer; `false` und `0` als Wert).
  - Bearbeitete Items zeigen in Karten- und Listenansicht ein Edit-Icon **anstelle** der
    `suspendEditing`-Checkbox; die Checkbox ist für bereits bearbeitete Items also nicht sichtbar.
  - Bearbeitete Items werden standardmäßig ans Listenende sortiert. Ist die Option gesetzt, blendet
    der Listenkopf zusätzlich den Umschalter "bearbeitete zuerst" (`editedItemsFirst`) ein, der die
    Prioritätsgruppen invertiert.
  - Leerer Wert = keine Sortierung nach Bearbeitungsstand; `editedItemsFirst` wird dann automatisch
    zurückgesetzt. Beides liegt in `useUserConfigStore`: jede Stelle, die die angewendete Basis setzt
    (Anwenden, Import, Feld entfernen, neue Datenquelle), geht über `setAppliedMarkAsEditedBasis`.
  - Der Validator verlangt einen String, der ein vorhandenes Feld in `config.fields` benennt.
- `showOnlyNonEmptyFields` - blendet in der Sidebar pro Item alle leeren Felder aus. Ausnahme:
  leere `wikidata-autosuggest`-Felder und Felder von Online-Entwürfen bleiben sichtbar, damit sie
  überhaupt befüllt werden können.
- `hierarchyFields` - frei editierbare Liste von Feldschlüsseln für die Hierarchie. Die ersten zwei
  Einträge bilden Level 1 und Level 2; ab zwei Schlüsseln ist die Hierarchie-Ansicht im Edit-Tab aktiv.
  Im Offline-Modus wirkt die **angewendete** Liste direkt (siehe [12.5](#125-hierarchie-und-level-1-buckets)),
  im Online-Modus bestimmen die Strapi-Settings die Hierarchie.
- `firstLevelStaticList` - Preset-Liste für Level-1-Werte (newline-/kommagetrennte Eingabe)

### 7.3 Zusatzoptionen für `wikidata-autosuggest`

GUI-Editierung aller `autosuggest`-Optionen in einem einklappbaren `Optionen`-Bereich:

- Basisoptionen (`searchLanguages`, `resultLanguage`, `minChars`, `limit`)
- `alsoGetDataFrom` - Repeater für Wikidata-Properties als Objekte `{ propertyId, label }`;
  Legacy-Strings bleiben lesbar
- Priorisierungsblöcke `claimPresence` und `claimValueMatch` inkl. `weight`, `defs`,
  `includeInEmitData`, `showInSuggestion`
- `claimPresence.defs` als Repeater `{ propertyId, propertyLabel }` (Legacy-String-Defs bleiben lesbar)
- `claimValueMatch.defs` als Repeater `{ property, value, label }`
- Unbekannte verschachtelte Schlüssel bleiben erhalten, sofern sie nicht explizit über ein
  GUI-Control geändert werden.

### 7.4 Zusatzoptionen für `candidate`

- `candidate.targetField` (Pflicht) - Dropdown auf vorhandene Felder außer sich selbst und außer
  weiteren `candidate`-Feldern
- `candidate.inputType` - `normal` (einzeilig, Default) oder `text` (mehrzeilig)
- Die Candidate-Validierung blockiert `Konfiguration anwenden`, falls ein Candidate-Feld kein
  gültiges Ziel hat.
- In der Sidebar rendert `candidate` ein Inline-Editor+Button-Layout. Der Übernahme-Button ist nur
  aktiv, wenn ein gültiges Ziel gesetzt und der Candidate-Wert nicht leer/whitespace ist.
- Die Übernahme lässt den Candidate-Wert unverändert stehen.
- Zieltyp `wikidata-autosuggest`: Der Wert wird als Prefill gesetzt und die Suche per Force-Token
  sofort gestartet (ohne Auto-Selektion).

### 7.5 `Konfiguration anwenden`

Lokale Wirkung (immer):

- Die aktuelle Konfiguration wird in die Darstellung der Sidebar-Felder übernommen
  (`fields` → `appliedFields`).
- Entfernte Felder werden auch aus den geladenen Datensätzen entfernt.
- Hinzugefügte Felder werden in allen Datensätzen mit dem Registry-Default initialisiert
  (`''`, `null`, `false` oder `[]` je Typ).
- Bestehende Werte werden über `normalizeValueForConfigApply(...)` an den konfigurierten Typ angepasst.
- Geöffnete `Optionen`-Bereiche von `wikidata-autosuggest` werden wieder eingeklappt. Bei bereits
  vorkonfigurierten Feldern startet der Bereich eingeklappt, bei neu angelegten ausgeklappt.
- Steht der Datenmodus auf `CSV`, schaltet die App automatisch auf `JSON` um.
- `isDirty` wird gesetzt, sofern Datensätze geladen sind.

**Zusätzliche Wirkung im Online-Modus:** Ist der App-Modus `online`, ein Nutzer authentifiziert und ein
Verbindungsprofil vorhanden, schreibt `onApplyUserConfig` die Konfiguration anschließend **in die
Strapi-Settings zurück**. Details siehe [12.7](#127-settings-write-back-konfiguration-anwenden-im-online-modus).
Offline bleibt `Konfiguration anwenden` eine rein lokale Operation.

---

## 8 Feldtypen-Registry und Bearbeitungslogik

### 8.1 Registry und Contract

- `src/fields/fieldRegistry.js` ist der **einzige** Registrierungsort für Feldtypen
  (`normal`, `text`, `integer`, `checkbox`, `candidate`, `wikidata-autosuggest`, `date`).
- Jeder Feldtyp implementiert denselben Contract:
  - `createEditorBinding(...)` für UI-Bindings (`component`, Props, Event, Event-Value-Mapping)
  - `createDefaultValue()` für neu hinzugefügte Felder
  - `normalizeValueForConfigApply(...)` für die Konfigurations-Anwendung auf bestehende Daten
  - optional `isStructured: true` für Typen, deren Wert eine Liste oder ein Objekt ist (`wikidata-autosuggest`,
    `date`): nur sie rendern ihren Editor auch für solche Werte (`isStructuredFieldType`)
  - optional `normalizeEdit(rawValue)` für die Edit-Normalisierung strukturierter Typen
  - optional `supportsPrefill: false` (`checkbox`, `date`): kein `prefillWith`
- Unbekannte konfigurierte Typen fallen auf einen aus dem Wert abgeleiteten Editor-Typ zurück.
- `useFieldMapping.js` liefert Label-/Sortier-Mapping und delegiert das Feld-Rendering an die Registry;
  `useItemEditing` reicht die Feld-Update-Events an `useViewerData` weiter und zeichnet online die Deltas auf.

### 8.2 Sidebar-Feldeditor

- `ItemFieldEditor.vue` kapselt das Rendering der Datenfelder in der Sidebar.
- `suspendEditing` wird dort **nicht** als Datenfeld gerendert. Die Checkbox liegt im Sidebar-Header
  (gerendert in `ItemSidebar.vue`, `sidebar-suspend-toggle`, neben dem Close-Button); zusätzlich existiert je
  Item eine Checkbox in der grauen Item-Leiste der Karten-/Listenansicht (`ListItems.vue`).
- `__onlineMeta` erscheint nie als editierbares Feld.
- Nur bei `dataInspectionMode = true` rendert `ItemFieldEditor.vue` am Ende der Feldliste eine
  JSON-Preview des selektierten Rohobjekts (`<pre>`) mit `show/hide raw data` und `Copy raw data`.
- `candidate` rendert je nach `candidate.inputType` als `input` oder `textarea`; die Übernahme läuft
  über denselben `updateField(...)`-Pfad wie manuelle Edits (inkl. Zieltyp-Normalisierung).
- `wikidata-autosuggest` rendert über `ViewerWikidataField.vue` und speichert immer ein Array von
  Entity-Objekten mit stabiler `id`. Der Wrapper reicht `field.autosuggest` unverändert an
  `WikidataAutosuggestInput.vue` weiter; die Viewer-Core-Logik interpretiert keine autosuggest-Schlüssel.
- `date` rendert über `DateBlockField.vue` (drei Texteingaben, `readOnly` möglich). Ein geleerter Block wird
  `null`. Online lädt die App das Feld mit `populate` und verwirft die `id` der Komponente: Strapi legt die
  Komponente bei jedem Speichern neu an, eine behaltene `id` ließe die Konfliktprüfung fremde Änderungen sehen.

### 8.3 Wert-Normalisierung beim Editieren

`updateField(key, nextRawValue, configuredType?)` delegiert an den Registry-Hook
`normalizeUpdatedFieldValue(...)`:

- `integer`: Die Coercion wird durch den **konfigurierten Typ** ausgelöst, nicht durch
  `typeof currentValue`. String-Input wird via `Number(...)` geparst; nicht-ganzzahlige Werte
  (`"1.5"`, `"abc"`, `NaN`, `Infinity`, Booleans) werden mit `ok: false` abgelehnt, der vorige Wert
  bleibt erhalten. Leere Eingaben (`''`, whitespace, `null`, `undefined`) werden auf `null` normalisiert.
- `boolean`: `Boolean(...)`
- `string`: direkte Übernahme
- `wikidata-autosuggest`: Normalisierung auf ein dedupliziertes Entity-Array
- `date`: Normalisierung auf den Block mit genau drei Teilen (leere Teile `null`, leerer Block `null`)
- Legacy-Pfade ohne `configuredType`: `null` (leerer String wird wieder `null`) und
  `number` (String via `Number(...)`, nicht-endliche Werte werden verworfen)

Nach erfolgreicher Änderung wird der Wert in `rawItems` aktualisiert, `_searchText` für das Item neu
berechnet und `isDirty` gesetzt.

**Nicht editierbare Werte** (Listen, Objekte; außer bei `wikidata-autosuggest` und `date`) zeigt `ComplexValueView.vue`
nur lesend, aufbereitet durch `describeComplexValue` (`src/domain/valueDisplay.js`): je Eintrag ein Kästchen mit
Label (`label`, `title` oder `name`), Detail (Wikidata-Id oder `language`) und Link (`url`, sonst die
Wikidata-Seite der Id; nur `http(s)`). Erkannt werden so Wikidata-Einträge `{ id, label }`, Links
`{ url, label }`, Sitelinks `{ language, title, url }` und Datumsblöcke (Label `date_display`, sonst
`date_earliest–date_latest`). Hat ein Eintrag kein lesbares Label, bleibt der ganze
Wert JSON in `<pre>`, damit nichts verschwindet. Die Listenbeschriftung (`itemLabelField`) nutzt
`toDisplayText` und zeigt bei solchen Werten die Labels, durch `, ` getrennt.

**Konfigurations-Anwendung** (`normalizeValueForConfigApply`) ist für `integer` bewusst best-effort
statt strikt: Floats werden via `Math.trunc` abgeschnitten, un-parsebare Strings/Booleans/`NaN`/`Infinity`
fallen auf `null` zurück. Rationale: Bulk-Apply hat keine interaktive Wiederholung, silent recovery ist
besser als Datenverlust über das Unvermeidliche hinaus. Default für neue Integer-Felder ist `null`.

### 8.4 Neuen Feldtyp hinzufügen

1. In `src/fields/fieldRegistry.js` einen neuen Feldtyp mit den Contract-Funktionen ergänzen.
2. Der Feldtyp steht danach automatisch in der Config-Auswahl und in der Config-Validierung zur Verfügung.
3. Optionales feldspezifisches Verhalten für Config-Apply oder Edit-Normalisierung ebenfalls im
   Registry-Eintrag definieren.

---

## 9 Import, Validierung und Parsing

Die Data-Transfer-Funktion ist modularisiert:

- `DataTransferControls.vue` kapselt die Header-Controls für Upload/Download/Reset/Modus.
- `useDataTransferStore.js` kapselt Datenmodus, Session-Persistenz und Dateinamenslogik.
- `useDataImportExport.js` kapselt Dateityp-Prüfung, Importpfad (`csv`/`json`), Beispieldaten,
  Start-from-Scratch, Download und Reset.
- Parsing liegt in `useViewerData` (JSON, CSV-Mapping) und `src/domain/csvFormat.js` (CSV lesen/schreiben),
  die Serialisierung der Konfiguration im User-Config-Store.
- `App.vue` verdrahtet die Handler mit der UI.

### 9.1 Datenmodus im Header

- In der Topbar kann zwischen `JSON` und `CSV` umgeschaltet werden; der Modus wird in `sessionStorage`
  gehalten (siehe [Kapitel 5](#5-browser-persistenz)); blockiert der Browser den Speicher, gilt der Modus
  nur für die laufende Ansicht.
- Upload-Button-Label und `accept`-Filter passen sich dem Modus an; ein Dateityp-Mismatch wird mit
  Fehlermeldung blockiert.
- Solange keine Daten geladen sind, ist zusätzlich ein Button für passende Beispieldaten sichtbar
  (`public/sample-data.json` bzw. `public/sample-data.csv`).
- Im JSON-Modus ohne geladene Daten erscheint außerdem `Neu beginnen`.
- Datenmodus- und Sprachumschalter sind als segmented controls mit aktivem/inaktivem Zustand umgesetzt.
- Download-Dateinamen können optional einen Timestamp enthalten (Checkbox in `DataTransferControls.vue`).
- Im App-Modus `online` werden die lokalen Transfer-Aktionen ausgeblendet, damit kein lokaler
  Import/Export parallel zum Strapi-Datenfluss läuft.

### 9.2 JSON-Import

1. Die Datei wird in `DataTransferControls.vue` per `<input type="file">` gewählt (`file-selected`) und in
   `useDataImportExport` per `file.text()` gelesen.
2. Der Text geht an `importFromJsonText(text, fileName)`.
3. `parseJsonPayload` validiert:
   - gültiges JSON
   - entweder Top-Level-Array oder Objekt mit `data`-Array
   - jedes Datenelement ist ein Plain Object
   - falls vorhanden: `config` ist ein Objekt und besteht `validateImportedConfigPayload`
     (`src/domain/userConfigValidation.js`); eine ungültige `config` lehnt die ganze Datei ab
   - falls vorhanden: `replacements` ist ein Objekt
   - falls vorhanden: `suspendedItems` ist ein Array von Item-Indizes
4. Bei Erfolg initialisiert `initializeFromJsonArray` die Datenstates, übernimmt eine optionale `config`
   in `importedConfig` und übergibt `replacements` an den Replacements-Store. `suspendedItems` wird
   gegen die Itemanzahl normalisiert (nur nicht-negative Integer im gültigen Bereich, dedupliziert, sortiert).
5. `useDataImportExport` setzt die Feldkonfiguration zurück und wendet eine eingebettete `config` an,
   inklusive der Viewer-Einstellungen (siehe [4.3](#43-konfiguration-der-datenquelle)). Weil Schritt 3
   dieselbe Prüfung schon gemacht hat, scheitert das hier für JSON-Dateien nicht mehr; der Fehlerzweig
   (Grundkonfiguration, Meldung) bleibt als Absicherung.
6. Bei Fehler wird `errorMessage` gesetzt und der alte Stand bleibt vollständig erhalten: Daten,
   Dateiname, `config` und Ersetzungsregeln (der Import ist atomar, auch beim CSV-Import). `errorMessage` und die
   Mismatch-Meldung (`modeErrorMessage`) erscheinen im Statusbereich unter der Liste (`role="alert"`).

**Kopierstrategie:** Daten werden via `cloneData` (`JSON.parse(JSON.stringify(...))`) tief kopiert.
Vorteil: einfacher, stabiler Snapshot für Reset/Export. Einschränkung: nicht geeignet für
nicht-JSON-Typen (`Date`, `Map`, Funktionen).

### 9.3 CSV-Import

- CSV-Import nutzt `parseCsvText` in `src/composables/useViewerData.js`, das die Datensätze aus
  `parseCsvRecords` (`src/domain/csvFormat.js`) liest. Der Parser liest die Datei in einem Durchgang:
  ein Zeilenumbruch in einem quoted Wert gehört zum Wert (als `\n`), so dass ein exportierter
  mehrzeiliger Wert (Feldtyp `text`) wieder in seiner Zeile landet. Ein nicht geschlossenes
  Anführungszeichen ist ein Fehler mit Zeilenangabe; leere Zeilen werden übersprungen.
- Der erste Datensatz ist der Header, danach folgt das Mapping der Datensätze auf Objekte. Fehlermeldungen
  nennen die physische Zeile, in der der Datensatz beginnt.
- Header-Validierung: keine leeren und keine doppelten Spaltennamen.
- Zeilen-Validierung: mehr Spalten als im Header führen zu einem Parse-Fehler; fehlende trailing
  Spalten werden mit `''` aufgefüllt.
- Signifikante Leerzeichen bleiben erhalten: kein `trim()` vor dem Parsing; entfernt werden nur ein BOM am
  Dateianfang und das `\r` von CRLF-Zeilenenden (auch innerhalb quoted Werte wird `\r\n` zu `\n`). Gilt
  für quoted und unquoted Werte gleichermaßen.
- Das Feld `scan` wird bei der Header-Normalisierung case-insensitive auf `scan` gesetzt, damit die
  bestehende Scan-UI automatisch greift.

### 9.4 Start-from-Scratch

- Verfügbar nur im JSON-Modus ohne geladene Daten.
- Eingabe entweder einer einzelnen absoluten `http(s)`-Scan-URL oder eines CSV-Textes mit mehreren URLs
  (gelesen mit demselben Parser wie der CSV-Import);
  ungültige URLs werden mit Fehlermeldung im Modal abgewiesen.
- Erzeugt intern das Payload `{ data: [{ scan }], config: <vorbereitete Konfiguration inkl. Viewer-Einstellungen>,
  replacements: { allFields: {} } }`, importiert es über den normalen JSON-Pfad und markiert den Stand
  als dirty.

### 9.5 Importformate aus Plugins

- Ein Plugin registriert ein Format (`host.importFormats.register`); `DataTransferControls.vue` zeigt je Format
  einen Knopf (`t(labelKey, labelFallback)`). Ohne `acceptsText` öffnet er die Dateiauswahl mit
  `accept` = `extensions`; mit `acceptsText: true` den Dialog `ImportTextDialog.vue` (Zustand in `App.vue`):
  ein Textfeld zum Einfügen, `Oder Datei wählen …` liest eine Datei in das Feld. `Importieren` ruft
  `onImportFormatTextSubmitted({ formatId, text, fileName })`; ein Fehler (auch leerer Text) kommt an den
  Dialog zurück und bleibt dort stehen, der Text bleibt zum Korrigieren erhalten. Ohne Datei heißen die
  Daten nach dem Format (`<id>.json`).
- Datei-Weg: `onImportFormatFileSelected(file, formatId)` (`useImportFormatImport.js`) prüft die Endung, ruft
  `parse(text, fileName)` auf und erwartet `{ ok: true, payload: { data, config? } }` oder
  `{ ok: false, error }` (eine geworfene Exception zählt als Fehler). Bei Fehler bleibt der alte Stand
  erhalten und `error` steht unter der Liste.
- Das Payload geht als JSON-Text durch `openDataFromText` aus `useDataImportExport`, denselben Weg wie ein
  JSON-Import (wie Start-from-Scratch): der
  Datenmodus wechselt auf `json`, damit eine mitgelieferte `config` angewendet wird; der Dateiname wird zu
  `<name>.json`. Der Import gilt nicht als Änderung (`Reset` bleibt aus); heruntergeladen werden kann sofort.
- JSON und CSV sind nicht in dieser Registry: sie sind die Datenmodi und bestimmen auch das Exportformat.

---

## 10 Export und Reset

- `createExportPayload()` liefert eine tiefe Kopie von `rawItems`.
- **JSON-Export** schreibt immer das kanonische Format
  `{ data: <items>, config: <user-config>, suspendedItems: <number[]>, replacements: <replacements> }`.
  `config` enthält neben der Feldkonfiguration die Viewer-Einstellungen, die die Datenquelle überschreibt.
- **CSV-Export** schreibt nur Nutzdaten (ohne Config, ohne `replacements`, ohne `suspendedItems`).
  Objekte und Arrays stehen als JSON-Text in der Zelle (`toCsvCell` in `src/domain/csvFormat.js`).
- Vor jedem Download (JSON und CSV) wird eine noch nicht angewendete User-Config automatisch auf
  `rawItems` angewendet, damit Exportdaten und Konfigurationsstand nicht auseinanderlaufen.
- Der Download läuft über die zentrale Helper-Funktion `triggerBrowserDownload` (`Blob` + temporärer Link).
- Dateiname: `<importName>-edited.<json|csv>` bzw. `data-edited.<json|csv>`; mit aktiviertem Timestamp
  `<importName>-edited-YYYY-MM-DD_hh-mm-ss.<json|csv>`. Nur im Timestamp-Fall wird der Stand zusätzlich
  als gespeichert markiert (`markAsSaved`).
- Der Download-Button ist aktiv, sobald Daten geladen sind, auch ohne Änderung: so lässt sich eine Datei
  nacheinander als JSON und als CSV herunterladen (ein Download mit Timestamp markiert den Stand als
  gespeichert).
- **Reset** fragt per `confirm(...)` nach, stellt danach `rawItems`, `suspendedItemIndices` und
  `replacements` aus dem Import-Snapshot wieder her und meldet zurück, ob er tatsächlich ausgeführt
  wurde. Nur dann räumt `App.vue` ausstehende Online-Updates und Entwürfe ab
  (`discardPendingChanges({ reason: 'reset' })`, ohne zweite Rückfrage).

---

## 11 Ersetzungen (Replacements)

Ersetzungen sind Regeln der Form `replacements[fieldKey][suchtext] = ersetzungstext`, die der Viewer
**auf ausdrückliche Nutzeraktion hin auf die Daten anwendet**. Der Schlüssel `allFields` steht dabei
für "alle Felder"; er ist ein regulärer Objektschlüssel im selben Namensraum wie echte Feldnamen.

### 11.1 Matching-Semantik

- **literal** (kein Regex), **Teilzeichenkette**, **Groß-/Kleinschreibung beachtend**
- Ersetzt werden **alle** Vorkommen im Feldwert; ein leerer Ersetzungstext löscht den Suchtext.
- Betroffen sind nur Felder der konfigurierten Typen `normal` und `text`, deren aktueller Wert ein
  String ist. Sichtbare Read-only-Felder sowie `scan`, `suspendEditing` und `__onlineMeta` bleiben
  ausgenommen. Ausgeblendete Felder (`hidden: true`) sind enthalten, auch wenn sie read-only sind:
  Read-only sperrt nur die Editorzeile, und ein ausgeblendetes Feld hat keine.
- `allFields` meint **jedes konfigurierte Feld** (User-Config bzw. Online-Settings), das nach diesen
  Regeln ersetzbar ist - Felder, die aus der Konfiguration entfernt wurden, sind nicht dabei.
- Reihenfolge je Feld: zuerst die `allFields`-Regeln, danach die feldspezifischen, jeweils in
  Einfügereihenfolge. Regeln wirken also nacheinander auf denselben Wert.
- Die Regel-Logik liegt ohne Vue-Abhängigkeit in `src/domain/replacementRules.js`
  (`collectReplaceableFieldKeys`, `collectRulesForField`, `computeReplacementChanges`).

### 11.2 Auslöser eines Laufs

Angewendet wird ausschließlich auf Nutzeraktion, ohne Dry-Run und ohne Bestätigungsdialog:

- beim Hinzufügen einer Regel (`ReplacementsUnit.vue`, Sidebar und Tab)
- über `Ersetzungen anwenden` im Tab `Ersetzungen`

Das bloße **Laden** von Regeln (JSON-Import, Online-Settings) wendet **nichts** an. Das Entfernen
einer Regel wirkt nur auf künftige Läufe - bereits ersetzte Werte bleiben ersetzt. Ein Undo gibt es
nicht; der Rückweg ist `Reset` bzw. der noch nicht gespeicherte Stand.

### 11.3 Wirkungsbereich eines Laufs

Orchestriert wird der Lauf in `src/composables/useReplacementsApply.js`:

- **Offline:** betroffen sind die geladenen Datensätze (`applyReplacementsToLoadedItems` in
  `useViewerData`). Die Änderungen sind sofort sichtbar, `_searchText` wird neu berechnet und
  `isDirty` gesetzt.
- **Online:** betroffen ist die **gesamte Collection**, nicht nur der geladene Ausschnitt:
  1. Geladene Items werden in place geändert (sofort sichtbar) und über `trackOnlineFieldChange(...)`
     als normale Feld-Deltas registriert.
  2. `trackOnlineReplacementUpdatesForRemainingItems(...)` (`useOnlineUpdatesStore`) lädt anschließend
     die Collection paginiert nach, überspringt die bereits geladenen Items anhand `__onlineMeta.id`
     und registriert für jeden weiteren Treffer ebenfalls ein Delta.
  - Der Lauf **schreibt nichts** direkt nach Strapi. Er erzeugt nur Pending-Updates, die der normale
    `Änderungen speichern`-Flow per `PUT` schreibt (siehe [12.8](#128-update-flow-bestehende-items)).
  - Im Hierarchie-Modus sind Änderungen an nicht geladenen Items daher erst nach dem Speichern und
    erneutem Laden des jeweiligen Level-1-Buckets sichtbar; die Zusammenfassung nennt beide Zahlen.
  - Vor einem Bucket-Wechsel muss gespeichert werden: der Wechsel ersetzt die geladenen Items und
    verwirft dabei alle Pending-Updates, auch die des Laufs für nicht geladene Items. Stehen welche an,
    fragt die App vorher nach (siehe [12.5](#125-hierarchie-und-level-1-buckets)).
  - `Configuration only` verhindert den Collection-Durchlauf **nicht**: der Schalter steuert das
    Startverhalten, ein ausgelöster Ersetzungslauf greift bewusst auf die Collection zu.
- Status und Ergebnis des letzten Laufs (`applyStatus`, `lastApplySummary`, `lastApplyError`) liegen im
  `useReplacementsStore` und werden im Tab `Ersetzungen` als Zusammenfassung angezeigt.

### 11.4 Persistenz der Regeln

| Modus | Quelle beim Laden | Ziel beim Speichern |
| --- | --- | --- |
| Offline | `replacements` aus dem JSON-Import | JSON-Export (`{ data, config, suspendedItems, replacements }`) |
| Online | `data.replacements` des Settings-Singletons (Legacy-Fallback `data.settings.replacements`) | `PUT <configPath>` mit `{ data: { replacements } }` |

- Die Regeln liegen online in einem **eigenen JSON-Prop** `replacements` des Viewer-Settings-Typs,
  nicht im `settings`-Objekt. `Konfiguration anwenden`
  (siehe [12.7](#127-settings-write-back-konfiguration-anwenden-im-online-modus)) fasst sie damit
  nicht an, und umgekehrt.
- Geschrieben werden sie zusammen mit den Item-Änderungen über `Änderungen speichern`
  (`persistOnlineReplacements` → `updateViewerReplacementsInStrapi`). Der Save-Button ist im
  Online-Modus deshalb auch dann aktiv, wenn **nur** Regeln geändert wurden.
- Im Collection-Layout ([12.13](#1213-collection-layout-und-verknüpfte-items)) liegen die Regeln im
  Prop der primären Collection (`<collection>.replacements`), weil beide Collections gleichnamige
  Felder haben können. Geschrieben wird nur dieses Prop, nach erneutem Lesen.
- Fehlt das Prop in der Strapi-Instanz, schlägt das Speichern mit einer expliziten Meldung fehl
  (Anzeige über `settingsStatus`/`lastSettingsError` im `OnlineAccessPanel.vue`).
- Die Regeln sind zentral: Wer sie speichert, ändert sie für alle Nutzer dieser Strapi-Instanz.
- `initializeReplacements(payload)` setzt Wert und Snapshot (JSON-Import, Online-Settings-Load);
  `hasReplacementsChanges` vergleicht serialisiert gegen den Snapshot und beeinflusst Dirty-/Download-
  Zustand sowie den Online-Save-Button; `resetReplacements()` stellt den Snapshot wieder her;
  `clearReplacements()` leert beides (CSV-Import); `markReplacementsAsSaved()` synchronisiert den
  Snapshot nach erfolgreichem Schreiben.
- Ein Wechsel des Level-1-Buckets lässt die Regeln unangetastet.
- Der Validator prüft weiterhin nur, dass `replacements` ein Objekt ist; die innere Struktur wird
  nicht validiert.

### 11.5 UI

- **Eingabe:** `ReplacementsUnit.vue` (Sidebar und Tab) mit Dropdown `Feld`, das `alle Felder` sowie
  **nur die ersetzbaren** Feldschlüssel anbietet, dazu `Ersetze`/`mit` und den Button
  `zur Ersetzungsliste hinzufügen`. Nach dem Hinzufügen startet der Lauf.
- **Anzeige:** `ReplacementsPanel.vue` im Tab `Ersetzungen` gruppiert die Regeln je Feld, bietet je
  Regel einen Entfernen-Button, den Button `Ersetzungen anwenden` sowie die Statuszeile des letzten
  Laufs.

---

## 12 Online-Modus und Strapi-Integration

- Der App-Modus wird in `useOnlineModeStore.js` verwaltet (`offline`/`online`) und in `localStorage`
  persistiert. `connectionMode` aus der App-Config kann ihn fixieren; dann wird kein Umschalter angeboten.
  `appMode` ist abgeleitet (`computed`): der fixierte Modus, sonst die Wahl des Nutzers (`chosenAppMode`).
  Er gilt damit auch, wenn die Grundkonfiguration erst nach dem Import des Stores geladen ist (`main.js`).
- Login/Logout für Strapi-FE-Users laufen über `useAuthStore.js` + `strapiApi.js` (JWT +
  Session-Restore beim App-Start).
- Strapi-Requests laufen über `strapiFetchJson(...)` in `src/services/strapiApi.js`; die übrigen
  `services/strapi*.js` bauen darauf auf. Der Verbindungstest nutzt `probeStrapiEndpoint(...)`, das denselben
  Request-Kern (`sendRequest`: Header, Timeout, Transportfehler) teilt, aber den HTTP-Status zurückgibt statt
  bei 4xx zu werfen. `strapiFetchJson(...)` setzt
  `Accept`, bei Body `Content-Type` und bei vorhandenem Token `Authorization: Bearer ...`; Fehlerobjekte
  tragen `status` und `payload`, die Fehlermeldung stammt bevorzugt aus `payload.error.message`.
  - **Timeout:** jeder Request endet nach `READ_TIMEOUT_MS` (30 s, `GET`) bzw. `WRITE_TIMEOUT_MS`
    (60 s, sonst); ein optionales `signal` wird damit kombiniert. Timeout und Netzwerkfehler werden zu
    einem Fehler mit `status: 0` und `outcomeUnknown: true` - bei einem Schreibzugriff ist dann offen,
    ob der Server ihn ausgeführt hat (siehe [12.9](#129-create-flow-neues-item)).
  - **2xx ohne JSON** (z. B. eine Proxy- oder SPA-Fallback-Seite) ist ein Fehler; nur `204` liefert
    `null`. Sonst liefe die populate-Wiederholung in `fetchAllCollectionItemsFromStrapi` auf einer
    solchen Seite endlos.
  - **401 mit Token** meldet der Request an den per `setUnauthorizedHandler(...)` registrierten Handler
    (`useAuthStore.handleUnauthorized`, siehe [12.2](#122-login-modal)).
  - Wikidata-Requests (10 s) und die Config-Dateien aus `public/app-config/` (10 s) haben eigene Timeouts.

### 12.1 Verbindungsprofil

- Ein Profil besteht aus `version`, `label`, `baseUrl`, `configPath` und `updatedAt`
  (Validierung/Normalisierung in `src/domain/connectionProfile.js`: `baseUrl` ohne trailing Slash,
  `configPath` immer mit führendem Slash, nur `http`/`https`).
- **Die Auth-Endpunkte sind nicht Teil des Profils**, sondern fest verdrahtet: `/api/auth/local` für
  den Login und `/api/users/me` für den Nutzerabruf. Konfigurierbar ist nur `configPath` (Settings-Singleton).
- Die GUI liegt in `DatabaseConnectionPanel.vue` (Speichern, Verbindungstest, Datenmodell-Prüfung,
  JSON Import/Export). Persistenz siehe [Kapitel 5](#5-browser-persistenz).
- **Quelle:** `initializeConnectionProfile()` läuft in `onMounted` vor dem Wiederherstellen des App-Modus.
  - Bringt die Grundkonfiguration ein `connectionProfile` mit, ist es fest (`isProfileFixed`): das Formular
    ist nur lesbar, Speichern, Import und Löschen entfallen. Ein im localStorage gespeichertes Profil wird
    dann ignoriert, aber nicht gelöscht.
  - Sonst gilt das vom Nutzer eingegebene Profil aus localStorage.
- **Speichern** (`saveConnectionProfile`, auch beim JSON-Import) ist asynchron: das Profil wird validiert,
  dann läuft `testConnection`; nur bei bestandenem Test wird es gespeichert. `testConnection` ruft den
  Settings-Endpunkt ohne Token per `GET` und `POST /api/auth/local` mit Probe-Credentials auf
  (`probeStrapiEndpoint`, je 30 s Timeout). Jede Antwort außer `404` zeigt, dass der Endpunkt existiert
  (401/403/400 sind normal). Der Test schlägt fehl bei Netzwerkfehler oder Timeout, bei `404` und bei einer
  Antwort, die kein JSON ist: Strapi antwortet auch bei Fehlern mit JSON, eine HTML-Seite heißt, dass die
  Base URL auf einen Proxy oder eine andere App zeigt.
- **Online ohne Profil:** Im Modus `switchable` bleibt die App bei `Online` ohne Profil offline
  (`isOnlineSwitchPending`) und öffnet den Tab `Einstellungen`; sobald ein Profil gespeichert ist,
  wechselt sie auf `online`, danach folgt der Login. Wird das Profil gelöscht, fällt ein
  `switchable`-Modus auf `offline` zurück. Bei fixiertem `connectionMode: online` ohne Profil startet die
  App im Tab `Einstellungen`; der Online-Fluss wartet auf ein gespeichertes Profil.

### 12.2 Login-Modal

- Im Online-Modus startet der Login über ein Modal, das per `Anmelden` geöffnet wird.
- `Identifier` und `Passwort` nutzen denselben globalen Input-Basissatz; die Passwortsichtbarkeit wird
  über Icon-Buttons (Eye/Eye-off SVG) umgeschaltet.
- Das Modal schließt nur selbst: nach erfolgreicher Anmeldung, mit `Abbrechen`, `Escape` oder einem Klick
  auf den Hintergrund. Es hält den Fokus (`useModalFocus`), die Seite dahinter ist nicht erreichbar.
- Authentifiziert zeigt der Header nur den Button `Abmelden` (kein zusätzliches User-Label).
- **Abgelaufene Sitzung:** Antwortet Strapi während einer Sitzung mit 401, setzt `handleUnauthorized`
  `authStatus: 'expired'` und `sessionExpired: true`, verwirft nur das Token und behält `user`.
  `hasOnlineSession` bleibt `true`: geladene Daten und ungespeicherte Änderungen bleiben stehen,
  der Header zeigt `Anmelden` und `Abmelden`, Speichern ist bis zum neuen Login gesperrt. Ein erneuter
  Login als **derselbe** Nutzer setzt die Sitzung fort (kein Neuladen); ein **anderer** Nutzer
  (`sessionUserId` ändert sich) lädt die Datenquelle neu. Ein fehlgeschlagener Neu-Login lässt die
  Sitzung offen. 401 beim Login selbst und beim Wiederherstellen eines gespeicherten Tokens zählen nicht
  als Ablauf.
- **Token und Instanz:** Das Token gehört zu der Strapi-Instanz, die es ausgestellt hat (`sessionBaseUrl`,
  normalisierte `baseUrl` beim Login). `token` liefert es nur, solange das Verbindungsprofil auf diese
  Instanz zeigt; ein Profil mit anderer `baseUrl` bekommt `''`, `isAuthenticated` und `hasOnlineSession`
  werden `false`, die Datenquelle schließt. Zeigt das Profil wieder auf die alte Instanz, gilt die Anmeldung
  wieder. Anfragen an eine nur im Formular eingetragene URL (Datenmodell-Prüfung) bekommen das Token über
  `tokenForBaseUrl(baseUrl)`, also nur für dieselbe Instanz.
- **Logout** verwirft nur die Kopie im Browser; das JWT bleibt bei Strapi bis zu seinem Ablauf gültig
  (users-permissions, Default 30 Tage, `jwt.expiresIn` in der Strapi-Konfiguration).
- **Rückfrage vor dem Verwerfen:** Logout, Wechsel auf `Offline`, der Toggle `Configuration only` und
  ein Verbindungsprofil mit anderer `baseUrl`/anderem `configPath` (Speichern, Import, Löschen) laden
  die Online-Daten neu. Stehen ungespeicherte Item-Änderungen oder geänderte Ersetzungsregeln an, fragt
  `usePendingOnlineChangesGuard` vorher: `requestDiscard(reason)` liefert ein
  `Promise<boolean>` und öffnet dafür `ConfirmDiscardModal.vue` (in `App.vue` einmal eingebunden; Escape
  und Klick neben den Dialog brechen ab). `reason` ist `mode-switch`, `config-only`, `logout`,
  `profile-change`, `bucket-switch` oder `search`; die letzten beiden behalten die Ersetzungsregeln und
  fragen deshalb nur bei ungespeicherten Item-Änderungen. Eine neue Frage bricht eine offene ab.
  Verworfen werden die Änderungen danach nur über `discardPendingChanges({ reason })` desselben Composables
  (`bucket-switch`, `search`, `teardown`, `reinit`, `reset`); niemand sonst ruft `clearOnlineUpdates` auf.
  `Reset` fragt mit seiner eigenen Rückfrage (siehe [Kapitel 10](#10-export-und-reset)).

### 12.3 Initialisierungsfluss

Der Watcher in `src/composables/useOnlineSession.js` ist die einzige Stelle, die die Online-Datenquelle
öffnet oder schließt. Er reagiert auf App-Modus, Online-Sitzung (`hasOnlineSession`), Sitzungsnutzer
(`sessionUserId`), `Configuration only` sowie `baseUrl`/`configPath` des Profils. Ist der Modus nicht
`online` oder keine Sitzung offen, werden Online-Wording, Settings, Items und Updates geleert
(`closeOnlineDataSource`). Stammt die geladene Liste aus der Datenbank (`importFileName` beginnt mit
`online:`), wird auch sie geleert, samt der gerade verworfenen Änderungen, und mit ihr die
Feldkonfiguration aus Strapi (`initializeUserConfig`). Sonst würde der nächste Import ohne `config` sie
übernehmen, denn bei leerer Liste bleibt eine vorhandene Feldkonfiguration für die neuen Daten stehen
(`prepareFieldConfigForNewData`). Eine offline geladene Datei bleibt samt ihrer Konfiguration stehen (ein
geändertes Profil schließt die Datenquelle auch im Offline-Modus). Andernfalls läuft `loadOnlineDataSource` strikt sequenziell.

**Nur der neueste Lauf schreibt:** Datenquellen-Ladevorgänge und Level-1-Ladevorgänge
([12.5](#125-hierarchie-und-level-1-buckets)) teilen eine Request-Sequenz
(`src/domain/requestSequence.js`). Nach jedem `await` prüft ein Lauf `isCurrent()`; ist inzwischen
ein neuerer gestartet (Logout, Moduswechsel, Gruppenklick, …), bricht er ab, ohne zu schreiben. Dieselbe
Prüfung reicht `useOnlineSession` an die Store-Aktionen weiter (`fetchOnlineSettings({ isCurrent })`,
`fetchOnlineItems`, `fetchOnlineItemsForHierarchyLevel1`, `searchOnlineItems`): sie schreiben Daten,
Status und Fehler nur, solange ihr Lauf aktuell ist, und geben sonst `{ ok: false, stale: true }` zurück.
Ein langsamer älterer Gruppenklick überschreibt so weder die Items noch die markierte Level-1-Box, ein
Lauf mit dem alten Profil nicht die Settings. Ist die Sitzung beim Abbruch schon geschlossen, leert
`discardStaleOnlineLoad` die Online-Stores noch einmal.

1. **Settings laden** (`fetchOnlineSettings` → `GET <configPath>`, erwartet ein Objekt unter
   `data.settings`; optionales `data.wording`, `data.replacements` und `data.mappings` werden mitgenommen;
   die Ableitungsregeln gehen in `useDerivationRulesStore`). Die
   geladenen Ersetzungsregeln gehen per `initializeReplacements(...)` in den Replacements-Store und
   bilden dort zugleich den Snapshot; **angewendet werden sie dabei nicht**
   (siehe [Kapitel 11](#11-ersetzungen-replacements)).
2. **Backend-Wording setzen** (`setOnlineWording`, siehe [4.4](#44-wording-backend-merge-und-sprachen)).
3. `itemsPath` aus den Settings lesen (`itemsPath`, Legacy-Fallback `item_path`) und das Datenmodell
   mit einer leeren Liste initialisieren (`online:<itemsPath>` als Anzeigename). Die Scan-Quelle wird
   analog aus `scanField` aufgelöst (siehe [12.6](#126-item-normalisierung-und-wikidata-mapping)).
4. **Settings-Config anwenden** (`applyImportedConfigPayload`) und die Viewer-Einstellungen aus
   `data.settings` übernehmen (`setDataSourceViewerSettings`, siehe [4.3](#43-konfiguration-der-datenquelle)).
   Ist `data.settings` nicht als gültige Config interpretierbar, geht die UI in einen expliziten
   Fehlerzustand (`markOnlineSettingsInvalid`) - kein stilles Weiterlaufen mit inkonsistentem Stand.
5. Bei aktivem **`Configuration only`** endet der Fluss hier: Item-Requests werden vollständig
   übersprungen, die Settings-Config bleibt aber verbindlich im User-Config-State und ist im Tab
   `Konfiguration` sichtbar.
6. **Items laden** (`fetchOnlineItems`, Strategie siehe [12.5](#125-hierarchie-und-level-1-buckets)),
   danach Items sanitizen, als Viewer-Daten initialisieren und die Config erneut auf den Datenbestand anwenden.

Der Toggle `Configuration only` liegt im Header und wird persistiert.

### 12.4 Query-Aufbau

Alle Item-Requests werden über `buildItemsPathWithPopulate(itemsPath, options)` gebaut. Bereits im
`itemsPath` enthaltene Query-Parameter bleiben erhalten, ein Fragment (`#...`) wird abgeschnitten.

| Option | Erzeugte Parameter | Zweck |
| --- | --- | --- |
| `page`, `pageSize` | `pagination[page]`, `pagination[pageSize]` | Paginierung (Default `pageSize: 100`, bei Feldwert-Abfragen 250) |
| `populateFields` | `populate[0]`, `populate[1]`, … | Nachladen komplexer Felder. Befüllt aus `getPopulatedFieldKeysFromSettings(settings)`, also allen Feldern mit Typ `wikidata-autosuggest` oder `date`. |
| `fieldKeys` | `fields[0]`, `fields[1]`, … | Projektion auf einzelne Felder (genutzt für Level-1-Werte, um keine Voll-Items zu laden) |
| `filtersEq` | `filters[<key>][$eq]=<value>` | Serverseitige Filterung, genutzt für das Nachladen eines Level-1-Wertes |
| `filterEmptyField` | `filters[$or][0][<key>][$null]=true`, `filters[$or][1][<key>][$eq]=` | Items ohne Wert im Feld (null oder leer), genutzt für den `isUnassigned`-Bucket |
| `extraFilterEntries` | beliebige fertige Paare, z. B. `filters[$and][t][$or][f][<key>][$containsi]=<token>` | Bestandsweite Suche (`strapiSearch.js`) |

**Bestandsweite Suche** (`searchCollectionItemsInStrapi`): Jedes Token muss in mindestens einem
durchsuchbaren Feld vorkommen (UND über Tokens, ODER über Felder, Groß-/Kleinschreibung egal) - dieselbe
Semantik wie die lokale Suche. Durchsucht werden die Felder aus `settings.fields` mit Typ `normal`, `text`,
`candidate` oder ohne Typ sowie die beiden Hierarchie-Felder; nicht durchsucht werden `checkbox`, `integer`
und `wikidata-autosuggest` (Relationen/Komponenten). Ebenfalls ausgelassen werden Felder, die im
Strapi-Datenmodell strukturiert sind (`isStructured`: Relation, Medien, Komponente, JSON, Blocks; siehe
[12.11](#1211-datenmodell-der-collection-felder-zum-hinzufügen)), auch wenn sie als `normal` konfiguriert
sind - einen Textfilter (`$containsi`) darauf wertet Strapi nicht aus, und der Fehler lässt sich nicht sicher einem Feld zuordnen. Das Modell
lädt `searchOnlineItems` über `loadExcludedFieldKeys` erst für eine gültige Anfrage; ist es nicht ladbar,
wird ohne Ausschluss gesucht. Lehnt Strapi ein Feld als `invalid key` ab, wird es entfernt und die Suche
wiederholt (höchstens einmal je Feld); die Trefferansicht nennt ausgelassene und entfernte Felder unter
`Auf dem Server nicht durchsucht`. Bleibt kein Feld übrig, schlägt die Suche mit einer Meldung fehl.

**Trefferobergrenze:** Mehr als `MAX_SEARCH_HITS` (500) Treffer werden nicht geladen.
`fetchAllCollectionItemsFromStrapi` mit `maxItems` bricht nach der ersten Seite ab, wenn
`meta.pagination.total` darüber liegt (ohne `total`: sobald die gesammelten Zeilen darüber liegen), und
wirft einen Fehler mit `code: 'TOO_MANY_ITEMS'`. Die Suche meldet dann `<n> hits - too many to load (limit
500). Please refine the search.`; die geladene Kategorie bleibt sichtbar.

Einzelne Items lädt `fetchCollectionItemFromStrapi(...)` (`GET <itemsPath>/<id>` mit optionalem
`populate[n]`); der Update-Flow nutzt das für die Konfliktprüfung (siehe [12.8](#128-update-flow-bestehende-items)).

`fetchAllCollectionItemsFromStrapi(...)` paginiert bis `meta.pagination.pageCount` und sammelt alle
Zeilen ein. Meldet Strapi einen ungültigen Query-Key (`invalid key <name>`) und ist dieser Name ein
aktuell gesetzter `populate`-Key, wird der Key entfernt und der Request wiederholt; andere Fehler werden
durchgereicht. Die Wiederholung steckt in `fetchDroppingInvalidPopulateKeys` (auch von der
Datenmodell-Prüfung genutzt) und ist begrenzt: jeder Versuch entfernt einen Key, also höchstens
`populateFields.length + 1` Requests. Damit funktioniert die App auch gegen Datenmodelle, in denen ein konfiguriertes
Wikidata-Feld nicht als populierbare Relation/Komponente existiert.

### 12.5 Hierarchie und Level-1-Buckets

`useOnlineItemsStore.js` bestimmt die Ladestrategie aus den Settings:

- **Hierarchie-Erkennung** (`resolveHierarchyFieldsFromSettings` in `src/domain/hierarchyConfig.js`) ist
  bewusst tolerant und gilt gleich für Strapi-Settings (online), die `config` einer importierten Datei
  und `useHierarchyNavigation`, damit dieselbe Form in beiden Modi dieselbe Hierarchie ergibt:
  1. die erste Liste mit mindestens zwei Einträgen aus `hierarchyFields`, `hierarchy_fields`,
     `hierarchicalFields`, `hierarchy.fields`, `config.hierarchyFields`, `config.hierarchy_fields`
     (Array oder kommaseparierter String; eine leere Liste verdeckt keinen späteren Schlüssel);
  2. ein Objekt `hierarchy: { level1, level2 }` (auch `level_1`/`level_2`);
  3. Feld-Auto-Erkennung: Felder `level_1` + `level_2`, sonst `level1` + `level2`;
  4. sonst die erste nicht-leere Liste, auch mit nur einem Eintrag (eine halb fertige Hierarchie aus dem
     Tab `Konfiguration` übersteht so Export und Import).

  Hierarchie ist aktiv ab zwei Feldschlüsseln. `firstLevelStaticList` liest
  `resolveFirstLevelStaticList`: das erste Array aus `firstLevelStaticList`, `first_level_static_list`,
  `hierarchy.firstLevelStaticList`, `config.firstLevelStaticList`.
- **Ohne Hierarchie:** Items werden paginiert vollständig geladen und normalisiert.
- **Mit Hierarchie und `firstLevelStaticList`:** Die Level-1-Boxen werden direkt aus der Liste gerendert
  (getrimmt, leere Einträge entfernt, dedupliziert, Reihenfolge bleibt erhalten). Beim Start erfolgt
  **kein** Item- oder Bucket-Request; `count` bleibt `null`.
- **Mit Hierarchie ohne `firstLevelStaticList`:** Es werden nur die Werte des Level-1-Feldes geladen
  (`fetchCollectionFieldValuesFromStrapi` mit `fields[0]=<level1Feld>`), daraus werden Optionen mit
  Trefferzahl gebaut, alphabetisch sortiert; Items ohne Level-1-Wert landen in einem
  `isUnassigned`-Bucket am Ende.
- **Nachladen je Level-1-Wert** (`fetchOnlineItemsForHierarchyLevel1`): Request mit
  `filters[<level1Feld>][$eq]=<Wert>`; zusätzlich wird clientseitig nachgefiltert. Der
  `isUnassigned`-Bucket (leerer Wert) filtert serverseitig über `filterEmptyField` (null oder leerer
  String). Lehnt Strapi diesen Filter mit HTTP 400 ab (z. B. bei einem Nicht-Text-Feld), wird die
  Collection ungefiltert geladen; clientseitig bleiben in beiden Fällen nur Items ohne Level-1-Wert
  (auch reine Leerzeichen zählen als leer).
- **Wechsel des Level-1-Buckets** lädt die Items neu und verwirft dabei ausstehende Online-Änderungen
  (`clearOnlineUpdates`). Gibt es welche, fragt die App vorher nach (Dialog, siehe [12.2](#122-login-modal));
  bei Abbruch bleibt der aktuelle Bucket samt Änderungen stehen. Während ein Bucket lädt, sind die
  Level-1-Boxen gesperrt (`hierarchyLoading`); kommt trotzdem ein älteres Ergebnis nach einem neueren an,
  wird es verworfen (Request-Sequenz, siehe [12.3](#123-initialisierungsfluss)).
- Die Level-1-Boxen werden im Hierarchie-Modus sofort gerendert, auch wenn noch keine Item-Karten geladen sind.

**Offline-Modus (lokale JSON-Datei).** Die Hierarchie kommt aus der angewendeten User-Config
(`appliedHierarchyFields`, also aus der `config` der importierten Datei oder aus `Konfiguration anwenden`).
Da alle Items im Speicher liegen, gibt es keine Nachlade-Requests; die reinen Funktionen in
`src/domain/hierarchyConfig.js` zählen Boxen und Gruppen direkt aus `rawItems`:

- Ohne `firstLevelStaticList`: alle gefundenen Level-1-Werte alphabetisch mit Trefferzahl, der
  `isUnassigned`-Bucket am Ende.
- Mit `firstLevelStaticList`: zuerst die Listeneinträge in Listenreihenfolge (Trefferzahl `0`, wenn kein
  Item den Wert trägt), danach alphabetisch die Werte aus den Daten, die in der Liste fehlen - damit
  bleibt kein Item unerreichbar -, der `isUnassigned`-Bucket zuletzt.
- Vor/Zurück in der Sidebar und das automatische Weiterschalten beim Aussetzen bleiben innerhalb der
  gewählten Level-1-Kategorie (`navigableViewItems` in `useCollectionSearch`). Online ist das ohne Wirkung, weil dort
  nur der geladene Bucket im Speicher liegt.

**Zustand und Ablauf** liegen in `src/composables/useHierarchyNavigation.js` (beide Modi): Hierarchie-Felder,
Level-1-Boxen, gewählte Box, aufgeklappte Level-2-Gruppen; `selectLevel1` lädt online den Bucket über den
injizierten `loadBucket` und ändert bei Fehlschlag oder Abbruch nichts.

**Wann die Auswahl zurückgesetzt wird.** `resetSelection()` läuft, wo eine neue Datenquelle
beginnt: offline über `onDataSourceOpened` aus `useDataImportExport` (Datei-Import, Beispieldaten,
Start-from-Scratch; nur nach erfolgreichem Parsen und vor dem Anwenden der neuen Config), online in
`loadOnlineDataSource` und `closeOnlineDataSource`. Außerdem, wenn die Hierarchie abgeschaltet wird
(beide Modi) und offline, wenn die gewählte Box nicht mehr unter den Boxen ist (`isOfflineSelectionValid`,
z. B. nach `Reset` oder einer Bearbeitung des Level-1-Feldes; die leere Box `Ohne Zuordnung` ist gültig).
Der Download (auch unter neuem Dateinamen) lässt die Auswahl stehen. Online ersetzen Gruppenklick und
Suchtreffer die Items ebenfalls, ohne die Auswahl anzutasten.

**Aufgeklappte Level-2-Gruppen.** Die erste Gruppe öffnet sich nur beim Öffnen einer Box (`selectLevel1`)
und bei `Zurück zu den Kategorien` (`expandInitial`). Ändern sich danach die Gruppen der Box (Bearbeitung
eines Level-2-Wertes, neues oder entferntes Item), werden nur verschwundene Gruppen aus den aufgeklappten
entfernt; neue Gruppen bleiben zu, und nach `Alle Unterkategorien einklappen` öffnet sich nichts von selbst.

### 12.6 Item-Normalisierung und Wikidata-Mapping

- `normalizeStrapiItem(row, settingsFields, itemsPath, scanFieldKey)` unterstützt beide Zeilenformen: flach
  (Strapi v5) und `{ id, attributes }`.
- **Scan-Quelle:** `resolveScanFieldFromSettings(settings)` liest den Settings-Schlüssel `scanField`
  (Legacy-Fallback `scan_field`, Default `scan`). `normalizeStrapiItem` kopiert den Wert dieses Feldes
  nach `scan`; die restliche UI liest weiterhin ausschließlich `item.scan`. Damit lassen sich
  Datenmodelle anbinden, in denen die Bild-URL unter einem anderen Schlüssel liegt (z. B. `scan_url`,
  während `scan` eine Laufnummer trägt). Fehlt das Quellfeld in der Zeile, erhält das Item **kein**
  `scan` und die App fällt in den No-Scans-Modus.
- **Stabile Identifikation** nutzt primär `documentId`, mit Fallback auf `id`. Fehlt beides, ist das
  ein harter Fehler beim Ingest.
- Interne Metadaten liegen pro Item unter `__onlineMeta` (u. a. `id`, `idKind`, `itemsPath`,
  bei Entwürfen `isDraft`/`draftId`) und sind aus Editor-, Mapping- und Config-Oberflächen ausgeblendet.
- **Wikidata-Komponenten-Mapping:** Felder vom Typ `wikidata-autosuggest` werden zwischen Strapi- und
  Viewer-Form übersetzt:
  - beim Laden: `wikidata_id` → `id`, `additional_data` wird in das Entity-Objekt hineingemischt,
    beide Strapi-Schlüssel entfallen
  - beim Speichern: `id` → `wikidata_id`, `label`/`description` bleiben top-level, alle übrigen
    Schlüssel wandern nach `additional_data`
  - Entities ohne verwertbare ID bleiben unverändert.

### 12.7 Settings-Write-Back (`Konfiguration anwenden` im Online-Modus)

Wird `Konfiguration anwenden` bei App-Modus `online`, authentifiziertem Nutzer und vorhandenem
Verbindungsprofil ausgelöst, folgt auf die lokale Anwendung ein **Schreibzugriff auf Strapi**:

1. `buildMergedOnlineSettings()` in `src/composables/useConfigApply.js` baut `{ ...bisherigeOnlineSettings, ...createUserConfigPayload() }`,
   entfernt daraus die vier Viewer-Einstellungen und fügt die aktuellen Überschreibungen der Datenquelle
   (`dataSourceViewerSettings`) wieder ein. Nicht vom Viewer bearbeitete Schlüssel (`itemsPath`,
   `scanField`, …) bleiben erhalten; Feldkonfiguration und Viewer-Einstellungen werden ersetzt. Derselbe
   Schreibweg dient dem Bereich `Viewer-Einstellungen` im Tab `Einstellungen`.
2. `useOnlineSettingsStore.persistOnlineSettings(mergedSettings, { profile, token })` ruft
   `updateViewerSettingsInStrapi(...)` auf: `PUT <configPath>` mit `{ data: { settings } }`.
3. Die Antwort muss erneut ein Objekt unter `data.settings` liefern, sonst Fehler. Bei Erfolg werden
   `settings` (und ggf. `wording`) aus der Antwort übernommen und `settingsStatus` auf `ready` gesetzt.
4. Bei Fehler bleibt der lokale Stand erhalten, `settingsStatus` wird `error` und `lastSettingsError`
   trägt die Meldung.

Im Collection-Layout schreibt `Konfiguration anwenden` statt `settings` das Prop der primären Collection:
`GET <configPath>`, Prop zusammenführen (gespeicherte `replacements` und `relations` bleiben, die
Viewer-Einstellungen fallen weg), `PUT <configPath>` mit `{ data: { <collection>: … } }`. Andere Props
werden nicht gesendet; so überschreiben sich zwei Deployments nicht gegenseitig.

Konsequenz für die Bedienung: `Konfiguration anwenden` ist im Online-Modus **kein rein lokaler
Vorgang**, sondern verändert die zentral gespeicherte Viewer-Konfiguration für alle Nutzer dieser
Strapi-Instanz.

### 12.8 Update-Flow (bestehende Items)

- Änderungen werden als Feld-Deltas gegen den Snapshot verfolgt (`useOnlineUpdatesStore`); ein
  Rücksetzen auf den Ursprungswert entfernt das Delta wieder.
- Gespeichert wird sequenziell (`saveProgress` = `{ done, total }` zählt gespeicherte und gescheiterte
  Einträge mit; `OnlineAccessPanel` zeigt ab zwei Einträgen `onlineSaveProgress`) über
  `updateCollectionItemInStrapi(...)`:
  `PUT <itemsPath>/<documentId>` mit `{ data: <changedFields> }`, gebaut über
  `buildStrapiUpdatePayload(...)`; Wikidata- und Datumsfelder werden dabei über
  `normalizeOnlineChangedFieldsForStrapi(...)` in die Strapi-Komponentenform gebracht.
- **Konfliktprüfung:** Je geändertem Feld merkt sich der Eintrag den beim Laden gesehenen
  Serverwert (`baselineFields`). Vor jedem `PUT` lädt der Save das Item neu
  (`fetchCollectionItemFromStrapi`) und vergleicht feldweise (`src/domain/onlineSaveConflicts.js`):
  Hat sich ein Feld auf dem Server geändert und entspricht weder dem geladenen noch dem zu sendenden
  Wert, wird das Item nicht geschrieben und der Save meldet die Felder. Die Serverwerte werden dabei zur
  neuen Baseline - ein zweites Speichern überschreibt also bewusst. Der Vergleich ist feldweise statt
  über `updatedAt`, weil bei Draft & Publish der gelesene und der geschriebene Stand verschiedene
  Zeitstempel tragen; Änderungen anderer an *anderen* Feldern sind kein Konflikt (es wird nur das Delta
  gesendet). Leere Werte (`null`, `''`, `[]`) gelten als gleich, Zahlen gleich ihrer String-Form.
- **Item speichern:** `saveOnlineItem({ item })` speichert nur den Pending-Eintrag des einen Items
  (Schlüssel aus `__onlineMeta`: `id` bzw. bei Entwürfen `draftId`), mit derselben Konfliktprüfung.
  Danach wird nur der Snapshot dieses Items aktualisiert; ist nichts mehr pending, gilt der Stand als
  gespeichert. Der Button ist online sichtbar und nur aktiv, wenn das Item Änderungen hat.
- **Änderungen während des Speicherns:** Nach dem `PUT` werden nur die Felder aus dem Pending-Stand
  entfernt, die noch den gesendeten Wert haben. Ein währenddessen erneut geändertes oder zurückgesetztes
  Feld bleibt pending (mit dem gesendeten Wert als Baseline). Für Entwürfe gilt dasselbe: Änderungen
  während des `POST` werden zu einem regulären Update des neu angelegten Items.
- Bei Vollerfolg synchronisiert `markAsSaved(...)` die Baseline; bei Teilfehlern bleibt ein
  konsistenter, retry-fähiger Pending-Stand erhalten. Die Items, deren Create oder Update durchging,
  meldet der Save als `createdItems` / `updatedItems`; `useOnlineSave` übernimmt für sie per
  `syncSnapshotItemAtIndex` den gespeicherten Stand als Snapshot, damit ein späteres `Reset` keine Werte
  zurückholt, die der Server nicht mehr hat.
- Im selben Speichervorgang werden geänderte **Ersetzungsregeln** nach Strapi geschrieben
  (siehe [11.4](#114-persistenz-der-regeln)). Der Save-Button ist deshalb auch dann aktiv, wenn nur
  Regeln geändert wurden und kein Item-Delta ansteht.
- Save-Status: `idle | saving | success | error`, inkl. Unsaved-Counter und Retry-Aktion im
  `OnlineAccessPanel.vue`. Erfolgs-Feedback blendet sich nach kurzem Timeout aus; alle Texte der
  Save-UX liegen als Wording-Handles vor.

### 12.9 Create-Flow (neues Item)

**Offline** zeigt der Listenkopf `Neues Item`, sobald eine Feldkonfiguration angewendet ist - auch ohne
geladene Daten. `appendLocalItem` (`useViewerData`) hängt ein Item mit den Registry-Defaults der
angewendeten Felder an (plus `scan: ''`, wenn die Daten eine `scan`-Spalte haben), leert die Suche,
selektiert es und setzt `isDirty`; es geht mit dem nächsten Download in die Daten. `Reset` entfernt
Items, die seit dem letzten Import bzw. Speichern angelegt wurden, auch wenn vorher keine Daten geladen
waren. In dieser Sitzung angelegte Items (offline wie online) merkt sich `src/composables/createdItems.js`
in einer `WeakSet` außerhalb der Item-Objekte: ihre leeren Felder bleiben bei `showOnlyNonEmptyFields`
sichtbar, und ohne eigenen Titel zeigt die Liste `Neues Objekt`.

**Online:**

- Im Online-Modus zeigt der Listenkopf für authentifizierte Nutzer mit bekanntem `itemsPath` einen
  Button `Neues Item` / `New item`.
- Ein Klick legt einen lokalen Entwurf an (`appendOnlineDraftItem`): gleiche Feldschlüssel wie die
  geladenen Items, initialisiert mit den Registry-Defaults je konfiguriertem Feldtyp
  (`''`, `null`, `false`, `[]`), optional `scan: ''`, plus
  `__onlineMeta: { isDraft: true, draftId, itemsPath }`.
- Der Entwurf wird sofort selektiert, zählt ab Anlage im Unsaved-Counter mit und nutzt die allgemeine
  Listen-Sortierlogik; ohne eigenen Titel erscheint das Fallback-Label `Neues Objekt` / `New item`.
- `suspendEditing` funktioniert wie bei regulären Items; `showOnlyNonEmptyFields` blendet leere
  Entwurfsfelder nicht aus.
- Feldänderungen am Entwurf werden in `pendingCreatesById` getrackt.
- Beim Speichern laufen Creates **vor** den Updates: `POST <itemsPath>` mit
  `{ data: <nur nicht-leere Felder> }` (`createCollectionItemInStrapi`, Nicht-leer-Regel wie
  `hasNonEmptyOnlineFieldValue`; `false` gilt als Wert).
- Bei Erfolg erhält das Item die vom Server gelieferte `documentId` (Fallback `id`) in `__onlineMeta`;
  spätere Edits laufen als reguläres PUT-Delta. Bei Vollerfolg übernimmt `markAsSaved` den
  Baseline-Sync, bei Teilfehlern synchronisiert `syncSnapshotItemAtIndex` gezielt die bereits erstellten Items.
- Bei Fehlern bleibt der Entwurf als pending Create bestehen (retry-fähig); die Meldung erscheint im
  Save-Status (`error`).
- **Unklarer Ausgang (Timeout, Verbindungsabbruch):** Der `POST` kann gespeichert worden sein, ohne
  dass die Antwort ankam; ein erneutes Speichern würde das Item doppelt anlegen. Optional nennt der
  Settings-Schlüssel `createKeyField` ein Textfeld der Collection (am besten `unique`). Dann trägt jeder
  Create einen erzeugten Schlüssel (`crypto.randomUUID()`, sonst Zeit+Zufall) in diesem Feld, und nach
  einem unklaren Ausgang sucht das nächste Speichern das Item zuerst per
  `filters[<createKeyField>][$eq]=<Schlüssel>` (`findCollectionItemByFieldValue`). Gefunden: Das Item
  übernimmt die Identität, kein zweiter `POST`. Nicht gefunden: erneuter `POST` mit demselben Schlüssel.
  Ohne `createKeyField` sagt die Fehlermeldung, dass das Item vielleicht schon existiert.
- Ein Reset vor dem Speichern verwirft nicht gespeicherte Entwürfe samt Pending-Einträgen.

### 12.10 Datenmodell-Prüfung (Tab `Einstellungen`)

`checkDataModelImplementationInStrapi(...)` (`services/strapiDataModelCheck.js`) prüft, ob Strapi die
Komponentenfelder (`wikidata-autosuggest`, `date`) jeder Collection in der vom Viewer erwarteten Form liefert.
Ablauf:

1. Den Settings-Datensatz roh lesen und mit `readViewerSettingsLayout` im Layout der Grundkonfiguration
   auflösen ([12.13](#1213-collection-layout-und-verknüpfte-items)): v1 prüft die eine `settings`
   (`collectionId` `''`), v2 die primäre und jede sekundäre Collection. Fehlt das Attribut der primären
   Collection (bzw. v1 `settings`), bricht die Prüfung mit Fehler ab.
2. Je Collection: `itemsPath` auflösen, alle `wikidata-autosuggest`- und `date`-Feldschlüssel ermitteln und
   eine Probe-Anfrage mit `pageSize=1` und `populate[]` für genau diese Felder stellen. Fehlt das Attribut
   einer sekundären Collection oder ihr `itemsPath`, ist das ein Fehler dieser Collection.
3. Lehnt Strapi einen `populate`-Key ab (`invalid key <name>`), wird dieser Key entfernt und die Probe
   wiederholt; die entfernten Keys stehen in `droppedPopulateKeys`.
4. Für jedes Wikidata-Feld der ersten Zeile wird ein Status ermittelt:
   - `error`: Feld fehlt im Payload, ist kein Array, enthält keine Objekte, oder die Entities haben
     weder `id`+`label` noch eine erkennbare Form
   - `error` mit expliziter Meldung, wenn die Entities `wikidata_id` statt `id`+`label` verwenden
   - `warning`: Feld ist ein leeres Array (Form nicht verifizierbar)
   - `ok`: Entities haben `id` und `label`

   Für jedes `date`-Feld:
   - `error`: Feld fehlt, ist ein einfacher Wert statt einer Komponente (typisch: ein Textattribut, dessen
     `populate`-Key Strapi abgelehnt hat), einer der Teile `date_display`, `date_earliest`, `date_latest`
     fehlt, oder ein Teil ist kein Text
   - `warning`: Feld ist `null` (leere Komponente, Form nicht verifizierbar)
   - `ok`: Komponente mit den drei Teilen, jeder Text oder `null`
5. Rückgabe: `{ ok, status, collections }`; je Collection `{ collectionId, status, itemsPath, probePath,
   droppedPopulateKeys, wikidataFieldKeys, dateFieldKeys, checks, rowCount }`. Der Status ist jeweils der schlechteste
   (`error` vor `warning` vor `ok`); verworfene populate-Keys ergeben `warning`.

`DatabaseConnectionPanel.vue` ruft die Prüfung über `useConnectionProfileStore.checkDataModelImplementation(...)`
auf (die Collections kommen aus der Grundkonfiguration, das Token per `tokenForBaseUrl` nur für die
Instanz, die es ausgestellt hat), sperrt den Button während des Laufs und zeigt je Collection die Probe
und die Meldungen (`formatDataModelCheckStatus`), auch wenn die Prüfung Fehler findet.

### 12.11 Datenmodell der Collection (Felder zum Hinzufügen)

`fetchCollectionFieldModelFromStrapi({ profile, token, itemsPath })` in `services/strapiDataModel.js`
liefert `{ source: 'schema' | 'sample', fields: [{ key, strapiType, suggestedType, isStructured }] }`
(Komponenten aus dem Schema zusätzlich mit `component` (UID) und `repeatable`):

1. **Schema:** `GET /api/content-type-builder/content-types`, davon der Content-Type, dessen
   `schema.pluralName` dem letzten Segment von `itemsPath` entspricht (`/api/index-cards` →
   `index-cards`). Liefert alle Attribute mit Typ, auch Relationen, Medien und Komponenten. Braucht für
   die Rolle des Editors die Strapi-Berechtigung **Content-type-builder → `getContentTypes`**.
2. **Beispiel-Item (Fallback):** Ist das Schema nicht lesbar (z. B. 403) oder kein Content-Type passt,
   wird ein Item mit `pagination[pageSize]=1&populate=*` gelesen (bei Fehler ohne `populate`). Strapi
   liefert skalare Felder auch mit `null`; Typen werden aus den Werten geraten, `null` bleibt ohne Typ.
   Relationen ohne Leserecht und Felder einer leeren Collection fehlen. Die UI zeigt dann den kurzen
   Hinweis `remoteFieldModelSampleNote`; die fehlende Berechtigung nennt erst dessen Tooltip
   (`remoteFieldModelSampleHint`), da sie nur Admins etwas angeht.

Ausgelassen werden die Strapi-Systemfelder (`id`, `documentId`, `createdAt`, `updatedAt`,
`publishedAt`, `createdBy`, `updatedBy`, `locale`, `localizations`). `isStructured` markiert
`relation`, `media`, `component`, `dynamiczone`, `json` und `blocks` (Tooltip am Dropdown), da
der Viewer solche Werte nur teilweise bearbeitet. Ein 403 meldet nicht ab (nur 401 tut das).

`useRemoteFieldModel` lädt das Modell erst, wenn der Tab `Konfiguration` offen ist (oder die bestandsweite
Suche über `loadStructuredFieldKeys()` die strukturierten Felder braucht) und eine angemeldete
Online-Sitzung mit `itemsPath` besteht, und behält es, bis sich Basis-URL, Token oder `itemsPath` ändern
oder `Datenmodell neu laden` geklickt wird. Ein veralteter Ladevorgang schreibt nicht
(`requestSequence`).

### 12.12 Items ableiten

Aus dem gewählten Item legt `Item ableiten` ein neues Item in einer **anderen** Collection an, füllt es nach
einer Regel vor und verknüpft beide über eine Relation. Nur online, nur ein Item je Klick.

**Einschalten:** `deriveItems: true` in der Grundkonfiguration (je Deployment, Default aus). Ohne Schalter
gibt es weder Button noch Regel-Editor, auch wenn Regeln in Strapi stehen.

**Regeln** liegen im eigenen JSON-Prop `mappings` des Viewer-Settings-Typs (wie `replacements` nicht im
`settings`-Objekt; `Konfiguration anwenden` fasst sie nicht an). Eine Liste, höchstens eine Regel je
Quell-Collection; der Viewer nimmt die Regel, deren `source` dem `itemsPath` der Settings entspricht
(Pfade ohne Query, Fragment und trailing Slash verglichen). `null` (Prop noch leer) heißt: keine Regeln.

```json
[
  {
    "source": "/api/index-cards",
    "target": "/api/collection-items",
    "label": { "de": "Als Sammlungsobjekt anlegen", "en": "Create collection item" },
    "relationField": "index_cards",
    "fields": [
      { "target": "label", "from": "label", "prefix": "item_" },
      { "target": "name", "from": "ai_scientific_name" },
      { "target": "status", "value": "draft" },
      { "target": "collectors", "from": "collectors",
        "structure": { "type": "component", "component": "metadata-forms.wikidata-reference", "repeatable": true } }
    ]
  }
]
```

| Schlüssel | Bedeutung |
| --- | --- |
| `source` / `target` | Collection-Pfade (`/api/<pluralName>`); das Ziel muss eine andere Collection sein |
| `label` | Button- und Dialogtitel je Sprache; ohne Eintrag `Item ableiten` / `Derive item` |
| `relationField` | Relationsattribut **der Ziel-Collection**, das auf die Quelle zeigt (bei many-to-many genügt eine Seite) |
| `fields[]` mit `from` | kopiert den Wert des Quellfelds; `prefix` wird davor gesetzt. Leere Quellwerte (`null`, leerer bzw. reiner Leerzeichen-String) werden ausgelassen, `0` und `false` übernommen |
| `fields[]` mit `from`, strukturiert | Komponente, JSON oder Blocks werden als Ganzes kopiert, nur in ein Feld gleicher Struktur (Komponente: gleiche UID und gleiches `repeatable`). Komponenten-Einträge verlieren ihre Datenbank-`id` und verschachtelte Medien/Relationen; verschachtelte Komponenten ebenso. JSON-Inhalte bleiben unverändert (auch `id`-Schlüssel darin). `prefix` gilt nur für Text und Zahlen |
| `structure` (bei Kopien) | Struktur des Quellfelds (`type`: `component` mit `component` und `repeatable`, `json` oder `blocks`). Der Regel-Editor schreibt sie beim Speichern aus dem Schema-Datenmodell der Quelle; ohne Schema bleibt eine gespeicherte erhalten. Damit kann auch eine Rolle ohne Leserecht aufs Schema Komponenten populieren und bereinigen |
| `fields[]` mit `value` | fester Wert (ein vorhandener Schlüssel `value` macht die Zeile zur Konstante, auch bei `""`) |

Unvollständige Regeln bzw. Zeilen werden beim Laden verworfen (`normalizeDerivationRules`).

**Ablauf** (`useItemDerivation`):

```
Klick ─▶ nur für Kopien ohne `structure`: Datenmodell der Quelle (nur ein Schema-Modell zählt)
      ─▶ nur wenn Komponenten kopiert werden: GET /api/content-type-builder/components
      ─▶ GET <source>/<documentId>?populate[n]=<kopierte Komponente>  (bei einem Entwurf übersprungen)
      ─▶ Vorschau = Serverwerte + lokale ungespeicherte Werte ─▶ Dialog
OK    ─▶ ungespeicherte Änderungen? ─ ja ─▶ useOnlineSave (alles) ─ Fehler ─▶ Abbruch, nichts angelegt
      ─▶ GET <source>/<documentId>?populate…  (gespeicherter Stand, auch Felder außerhalb der Feldkonfiguration)
      ─▶ Komponenten bereinigen (cleanComponentValue)
      ─▶ POST <target> { data: { …Zielwerte, <relationField>: { connect: [{ documentId }] } } }
      ─▶ Dialog: "Item angelegt: <label> (ID <documentId>)"
```

- Ein gerade angelegter Entwurf wird beim Vorab-Speichern erstellt und danach über seine neue
  `documentId` verknüpft. Ohne `documentId` (Strapi v4) wird über `{ id }` verknüpft.
- Welche Kopie eine Komponente ist, sagt `structure` der Regel; bei älteren Regeln ohne `structure` das
  Schema-Datenmodell der Quelle. Ein aus einem Beispiel-Item geratenes Modell zählt nicht (es hält
  Komponenten für JSON). Hält das Item für eine Kopie ohne bekannte Struktur ein Objekt oder eine Liste,
  bricht der Dialog mit `deriveRuleNeedsResave` ab, statt den Wert stillschweigend wegzulassen; die Regel
  muss dann einmal mit Schema-Zugriff gespeichert werden (Regel-Editor zeigt sie als geändert).
- Ohne lesbare Komponenten-Schemas fällt nur die `id` der Einträge weg, verschachtelte Medien/Relationen
  bleiben. Verschachtelte Komponenten werden nicht eigens populiert (nur eine Ebene).
- Die Vorschau zeigt Komponenten unbereinigt, mit lokalen Änderungen in Viewer-Form (bei
  Wikidata-Feldern ist `id` dort die QID); angelegt wird aus dem gespeicherten Strapi-Stand.
- Die Bezeichnung im Ergebnis ist `label` der Antwort, sonst der erste abgeleitete Textwert.
- Ein zweites Ableiten desselben Items ist erlaubt und legt ein weiteres Ziel-Item an (kein Hinweis).
- **Unklarer Ausgang** (Timeout, Abbruch, `outcomeUnknown`): der Dialog sagt, dass das Item vielleicht
  schon existiert. Anders als beim Create-Flow ([12.9](#129-create-flow-neues-item)) gibt es hier keinen
  `createKeyField`-Abgleich.
- Während des Anlegens lässt sich der Dialog nicht schließen.

**Regel-Editor** (`DerivationRuleEditor.vue` im Tab `Konfiguration`): sichtbar mit Schalter, angemeldet und
schreibbaren Settings. Quelle ist fest die geladene Collection. Die Ziel-Collection kommt aus den
Collection-Types des Schemas (`fetchCollectionTypesFromStrapi`, nur `api::`-Collection-Types ohne die
Quelle; ohne Leserecht ein Textfeld). Die Dropdowns kommen aus den Datenmodellen
([12.11](#1211-datenmodell-der-collection-felder-zum-hinzufügen)): Quelle aus `useRemoteFieldModel`, Ziel
per `fetchCollectionFieldModelFromStrapi` auf `target`. Komponente, JSON und Blocks sind wählbar, wenn das
jeweilige Modell aus dem Schema kommt (`isMappableField`); im Quell-Dropdown sind dann nur Felder gleicher
Struktur frei (`areFieldsCompatible`), Präfix und fester Wert entfallen für solche Ziele. Eine gespeicherte
Regel mit unpassendem Paar meldet `deriveRuleIncompatibleField` und lässt sich nicht speichern.
Relation, Medien und Dynamic Zones bleiben gesperrt. Das Relationsfeld bietet die `relation`-Attribute
des Ziels an (bei geratenem Modell die strukturierten Felder). Das Eingabefeld für einen festen Wert richtet
sich nach dem Zieltyp (Checkbox, Zahl, Text). `Regel speichern` schreibt die ganze Liste
(`PUT <configPath>` mit `{ data: { mappings } }`), ersetzt dabei nur die Regel der eigenen Quelle und
übernimmt die Antwort; fehlt das Prop in Strapi, nennt die Meldung `mappings`.

### 12.13 Collection-Layout und verknüpfte Items

Mehrere Deployments teilen sich einen `viewer-setting`; jede Collection wird **einmal** konfiguriert,
das Deployment legt nur die Rollen fest. Beispiel Xylothek, beide auf `/api/viewer-setting`:

| Deployment | `primaryCollection` | `secondaryCollections` |
| --- | --- | --- |
| Karteikarten | `index_cards` | `["collection_items"]` |
| Sammlungsobjekte | `collection_items` | `["index_cards"]` |

**Strapi:** je Collection ein JSON-Prop am Viewer-Settings-Typ, der Prop-Name ist die Collection-ID:

```json
"collection_items": {
  "itemsPath": "/api/collection-items",
  "label": { "de": "Sammlungsobjekte", "en": "Collection items" },
  "itemLabelField": "label",
  "fields": { "label": { "type": "normal", "order": 0 } },
  "relations": { "index_cards": "index_cards" },
  "replacements": {}
}
```

| Schlüssel | Bedeutung |
| --- | --- |
| `itemsPath`, `scanField`, `createKeyField`, `hierarchyFields`, … | wie in `settings` (v1); Hierarchie und `markAsEditedBasis` wirken nur, wenn die Collection primär ist |
| `label` | Name der Collection: Abschnittstitel unter dem Item, Unter-Tab der Konfiguration |
| `itemLabelField` | in der Liste das Label; als sekundäre Collection der Titel der Klappbox (ohne Wert: das Feld `label` des Items, sonst seine `documentId`) |
| `relations` | optional: `{ "<andere Collection-ID>": "<Relationsattribut dieser Collection>" }`; ohne Eintrag sucht der Viewer im Schema das Relationsattribut, dessen `target` die andere Collection ist (Content-Type-Builder-Leserecht nötig) |
| `replacements` | Ersetzungsregeln dieser Collection (nur als primäre Collection angewendet) |

**Lesen** (`services/viewerSettingsLayout.js`): Ohne `primaryCollection` wird `settings` gelesen wie
bisher (v1). Mit `primaryCollection` wird das Prop der primären Collection ohne `replacements` und ohne
Viewer-Einstellungen als `settings` weitergereicht; der Rest der App sieht keinen Unterschied. Fehlt das
Prop, schlägt das Laden mit dem Prop-Namen in der Meldung fehl; ein fehlendes sekundäres Prop zeigt nur
im Abschnitt einen Fehler. `useOnlineSettingsStore` hält dazu `isCollectionLayout`,
`primaryCollectionId` und `secondaryCollections` (`[{ id, config, error }]`).

**Viewer-Einstellungen und Titel** kommen im Collection-Layout nur aus der Grundkonfiguration; der
Bereich `Viewer-Einstellungen` im Tab `Einstellungen` ist gesperrt und sagt das. `appTitle` der
Grundkonfiguration schlägt `wording.appTitle`; alle anderen Wording-Handles kommen weiter aus dem
gemeinsamen `wording`.

**Verknüpfte Items** (`composables/useSecondaryItems.js`, `components/SecondaryItemsSection.vue`):

```
Item gewählt (gespeichert, kein Entwurf)
  -> je sekundärer Collection: Relationsattribut (relations bzw. Schema, je Collection gecacht)
  -> GET <itemsPath>?filters[<attr>][documentId][$eq]=<documentId>&pagination[pageSize]=100
  -> normalizeStrapiItem + Defaults der Feldkonfiguration -> Klappboxen (alle zu)
```

- Je sekundärer Collection ein eigener Konfigurationszustand: `useUserConfigStore('secondary:<id>')`;
  `useFieldMapping(scope)` und `ItemFieldEditor` (`configScope`, `fieldIdPrefix`) rendern damit.
- Änderungen sind reguläre Pending-Updates (`itemsPath::id`), zählen im Unsaved-Counter und werden vom
  gemeinsamen Speichern mitgeschrieben. Jede Klappbox hat zusätzlich `Item speichern` für nur dieses
  Item. Beim Speichern nimmt `buildSaveContext` Feldkonfiguration, Scan-, Wikidata- und
  Create-Key-Felder der Collection des Eintrags (`settingsForItemsPath`), mit derselben Konfliktprüfung
  wie in [12.8](#128-update-flow-bestehende-items).
- Ungespeicherte Änderungen bleiben beim Wechsel des Items erhalten: lädt das Item später erneut, wird
  das bearbeitete Objekt des Pending-Eintrags gezeigt.
- Nach `Item ableiten` wird der Abschnitt neu geladen und das neue Item geöffnet.
- **Verknüpfung lösen** (`unlinkItem`): nach Rückfrage `PUT <itemsPath>/<documentId>` mit
  `{ data: { <attr>: { disconnect: [{ documentId: <gewähltes Item> }] } } }`. Nur die Verknüpfung zum
  gewählten Item fällt weg; das Objekt und seine anderen Verknüpfungen bleiben.
- **Löschen** (`deleteItem`): nach Rückfrage `DELETE <itemsPath>/<documentId>`, endgültig (bei Draft &
  Publish alle Fassungen). Braucht die Berechtigung `delete` auf der sekundären Collection.
- Beide wirken sofort (wie `Item ableiten`), verwerfen ungespeicherte Änderungen des Objekts (die
  Rückfrage sagt das) und nehmen es aus der Liste. Ein Fehler bleibt als Meldung im Abschnitt stehen,
  das Objekt bleibt in der Liste.
- Höchstens 100 verknüpfte Items je Collection und Item (`LINKED_ITEMS_PAGE_SIZE`).

**Konfiguration:** Im Tab `Konfiguration` gibt es dann je Collection einen Unter-Tab. Fehlt die gewählte
Collection (Datenquelle geschlossen), zeigt das Panel die primäre; kommt sie zurück, ist ihr Unter-Tab wieder
aktiv. Die primäre zeigt
das bisherige Panel samt Ableitungsregel-Editor; eine sekundäre (`SecondaryCollectionConfig.vue`) zeigt
die Feldkonfiguration ohne Hierarchie und Bearbeitungsstand-Sortierung, mit dem Datenmodell ihrer
Collection. `Konfiguration anwenden` schreibt nur das Prop dieser Collection (Lesen, Zusammenführen,
`PUT`) und gilt damit in jedem Deployment, das die Collection zeigt. `Datenmodell neu laden` lädt dort
außer dem Datenmodell auch die Konfiguration der Collection frisch aus Strapi
(`reloadCollectionConfig` → `reloadSecondaryCollectionSettings`), sodass eine anderswo gespeicherte
Änderung ohne Seiten-Reload erscheint; nicht angewendete Änderungen im Tab werden nur nach Rückfrage
verworfen. (Die primäre Collection lädt ihre Konfiguration weiterhin nur beim Laden der Settings.)

**Nicht enthalten:** verknüpfte Items anlegen (außer per `Item ableiten`) oder vorhandene Items neu
verknüpfen; Ersetzungen und Suche über sekundäre Items; offline gibt es kein Collection-Layout.

**Umstellung einer Instanz:** JSON-Props je Collection in Strapi anlegen, `settings` (und
`replacements`) von Hand in das Prop der Collection kopieren, `primaryCollection` und
`secondaryCollections` in die Grundkonfiguration der Deployments eintragen. `settings` bleibt für
Deployments ohne `primaryCollection` lesbar.

---

## 13 Wikidata-Autosuggest

- **Suchbasis:** `wbsearchentities` je Sprache aus `autosuggest.searchLanguages`.
- **Request-Strategie:** Multilanguage-Calls nutzen `Promise.allSettled` statt `Promise.all`;
  erfolgreiche Teilantworten werden zusammengeführt. Fällt nur eine Sprache aus, liefert die Suche
  weiterhin Treffer aus den verbleibenden Sprachen; Rejections werden nur in DEV geloggt.
- **Deduplizierung:** Merge nach Entity-`id`.
- **Claim-Nachladen:** Ist `autosuggest.prioritize` konfiguriert, werden benötigte Claims per
  `wbgetentities` nachgeladen - ebenfalls teilrobust (`Promise.allSettled` über Chunk-Requests).
- **Regelblöcke:**
  - `claimPresence`: Match, wenn mindestens eine Property aus `defs` vorhanden ist
    (`defs` unterstützt Legacy-Strings und Objekte mit `propertyId`).
  - `claimValueMatch`: Match, wenn mindestens ein `{ property, value }`-Paar aus `defs` zutrifft
    (`label` ist rein darstellungsbezogen).
- **Scoring/Sortierung:** Summe der Block-`weight`-Werte (je Block maximal einmal pro Entity);
  Sortierung nach `score` absteigend, Tie-Break ist die originale Wikidata-Reihenfolge.
- `showInSuggestion` zeigt priorisierungsbezogene Metadaten in der Trefferliste. Sind Def-Labels
  gesetzt, erscheinen sie als `Label (PropertyId): ...` statt nur `PropertyId: ...`.
- `includeInEmitData` behält `ranking` und `prioritizationValues` im selektierten Entity-Payload;
  bei aktivem `showInSuggestion` bleiben die angezeigten Werte ebenfalls erhalten, damit z. B. GeoNames
  auch im Raw-Data-Export sichtbar sind.
- Ist `prioritizationValues.P1566` vorhanden, wird zusätzlich `geoNames` als String-Array in die
  selektierte Entity geschrieben.
- Selektierte Entities enthalten lokalisierte Begriffe unter `labels` und `descriptions` als Sprachmaps
  (mindestens `de` und `en`). Quelle ist der sprachspezifische Merge aus `wbsearchentities`; beim
  Auswählen wird zusätzlich `wbgetentities` mit `props=labels|descriptions` und `languages=de|en`
  aufgerufen, damit die Werte stabil im Export-Payload landen.
- `prefillWith` (Feld-Ebene, siehe 7.1): Beim Wechsel auf ein Item wird der Wert des referenzierten
  `normal`-Felds in die Autosuggest-Eingabe übernommen; die Suche startet automatisch nur, wenn noch
  keine Entity im Feld selektiert ist. Solange der Suchtext der vorbefüllte ist, zeigt das Feld rechts
  ein x zum Löschen.
- `alsoGetDataFrom`: Beim Hinzufügen einer Entity werden die rohen Statements je konfigurierter
  Property nachgeladen und unter `statementData[PROPERTY_ID]` gespeichert. Ist `statementData`
  vorhanden, zeigt die selektierte Entity-Liste einen Toggle (`Show/Hide statement data`) und rendert
  die Daten als formatierten JSON-Block.
- Bereits ausgewählte Entities werden aus der Suggestion-Liste gefiltert; die Liste ist auf `6rem`
  Höhe begrenzt und scrollt vertikal.
- **Stale-Protection:** `WikidataAutosuggestInput.vue` hält pro Query einen `AbortController`; bei
  neuer Eingabe oder Unmount werden laufende Requests abgebrochen. Abgebrochene Requests erzeugen weder
  Fehleranzeige noch Error-Logging.
- **Auswahl gehört zum Item:** Nach dem Auswählen laufen noch Label- und Statement-Requests, erst dann
  wird die Entity geschrieben. `ItemFieldEditor` ist in `ItemSidebar.vue` per `:key` an das selektierte Item
  gebunden; wechselt der Nutzer vorher das Item, wird der Editor ausgehängt und die laufende Auswahl
  abgebrochen (`abortPendingSelection`) - sie landet also nie im nächsten Item.
- **Fehlende Daten:** Schlägt ein Statement- oder Label-Request fehl (auch Timeout), wird die Entity
  trotzdem übernommen, trägt aber `missingData: { statements: [<PropertyIds>], labels: <bool> }`. Das
  Feld zeigt dazu einen Hinweis und `Reload data`; der Button wiederholt die Requests
  (`completeEntity`, per `defineExpose`) und ersetzt die Entity. Online wandert `missingData` wie alle
  Zusatzschlüssel nach `additional_data` und bleibt damit nach dem Neuladen sichtbar.

---

## 14 UI-Architektur (`App.vue`)

Aufbau der Seite:

- **Topbar** (Titel, Online-Panel, Transfer-Controls) oberhalb der Tabs. Ab `769px` ist sie sticky
  (`top: 0`, `z-index: 37`) und damit unabhaengig von der Scrollposition sichtbar - insbesondere die
  Save-Changes-UI aus `OnlineAccessPanel`. Beim Scrollen ueber `24px` erhaelt sie die Klasse
  `topbar-condensed`: der Titel wird ausgeblendet und das vertikale Padding reduziert, damit die
  Controls einzeilig passen und der Sticky-Stack weniger Hoehe kostet; unter `8px` Scrollposition
  klappt sie wieder auf (Hysterese gegen Flackern, weil das Einklappen die Dokumenthoehe verringert).
  Unterhalb von `769px` bleibt die Topbar im normalen Fluss. Die Header-Controls sind so
  ausgerichtet, dass sie bei ausreichend Platz in einem horizontalen Fluss stehen.
- **Tab-Leiste** (sticky) mit fünf Bereichen: `Editieren`, `Konfiguration`, `Ersetzungen`,
  `Einstellungen`, `Info`. Interner Tab-Key des Settings-Tabs ist weiterhin `database-connection`.
  Tastatursteuerung: Left/Right (zyklisch), Home/End, Enter/Space; mit den Pfeil-, Home- und End-Tasten
  wandert der Fokus auf den neu gewählten Tab.
- **Edit-Tab:** sticky Header-Stack mit Listenkopf (`Digitalisate` + Suche); bei konfigurierter
  Hierarchie (online aus den Strapi-Settings, offline aus der angewendeten User-Config) zuerst die
  Level-1-Boxen, danach einklappbare Level-2-Gruppen mit eigener Item-Liste.
- **Liste:** Kartenansicht der gefilterten Items inkl. Scan-Vorschau; ohne `scan`-Spalte automatische
  Umschaltung auf die textbasierte Listenansicht.
- **Sidebar:** Felder des selektierten Items und größere Scan-Vorschau (Desktop sticky mit internem
  Scroll). Ein Expand/Collapse-Button schaltet auf volle Inhaltsbreite um. Mit `deriveItems` und einer
  Regel für die geladene Collection steht im Kopf der Button `Item ableiten` (siehe [12.12](#1212-items-ableiten)).
- **Statusbereich:** Datei-/Fehlerstatus, darunter der Footer mit Identity-Links.
- **Replacements-Tab:** gruppierte Tabellen je Feld, nur Felder mit Einträgen.

Zusatzfunktionen:

- Lightbox für das `scan`-Bild mit Fullscreen-Umschaltung; Fallback-UI bei Bildladefehlern
  (Liste, Sidebar, Lightbox). Die Fehlermarken der Liste gelten pro Item-UID und werden nie gelöscht:
  Jedes Ersetzen der Items (Import, Reset, Online-Ladevorgang) vergibt neue UIDs (`crypto.randomUUID`),
  alte Marken treffen also kein Item mehr. Die Marke der Lightbox setzt `openLightbox` bei jedem Öffnen
  zurück. Die Marke der Sidebar hält `ItemSidebar.vue` selbst und setzt sie zurück, sobald ein anderes
  Item oder ein anderer Scan angezeigt wird.
- `beforeunload`-Warnung bei `isDirty`, geänderten Ersetzungsregeln, nicht angewendeten User-Config-Änderungen
  und ungespeicherten Online-Änderungen (`hasPendingOnlineChanges`, auch für nicht geladene Items nach einem
  bestandsweiten Ersetzungslauf).
- `Escape` schließt Start-From-Scratch-Modal und Lightbox; bei offener Sidebar hebt `Escape` die
  aktuelle Auswahl auf.
- Upload/Download-Buttons behalten feste Breiten je Aktionstyp, damit beim Moduswechsel kein
  Layout-Springen entsteht.

Interne Aufteilung:

**Regel (Composition-Root).** `App.vue` verdrahtet nur: Stores, Composables, Komponenten, die Watcher, die
keinem Composable gehören, und die Lifecycle-Events. Neue Logik, die zwei oder mehr Stores koordiniert,
kommt in ein `use*`-Composable mit injizierten Abhängigkeiten und eigenem Test (Muster:
`useReplacementsApply.js`); ein neuer Markup-Block mit eigenem UI-State wird eine Komponente.

Was wo liegt:

| Verantwortung | Modul |
| --- | --- |
| Sticky-Header-Stack (Höhen als CSS-Variablen, Einklappen der Topbar) | `useStickyHeaderMetrics.js` |
| Tab-Leiste und Tastatursteuerung; Sprachumschalter | `AppTabs.vue`, `LanguageSwitch.vue` |
| Editierbereich des gewählten Items | `ItemSidebar.vue` |
| Hierarchie-Ansicht (beide Modi) | `useHierarchyNavigation.js` |
| Suchbereich, Trefferansicht, navigierbare Items | `useCollectionSearch.js` |
| Online-Datenquelle öffnen/schließen, Items ersetzen (Gruppe, Suche) | `useOnlineSession.js` |
| `Konfiguration anwenden` und Viewer-Einstellungen zurückschreiben | `useConfigApply.js` |
| Feldänderungen, neues Item, Aussetzen, Kandidaten | `useItemEditing.js` |
| Rückfrage vor dem Verwerfen und das Verwerfen selbst | `usePendingOnlineChangesGuard.js`, `ConfirmDiscardModal.vue` |
| Speichern online | `useOnlineSave.js` |
| Auswahl, Vor/Zurück, Auswahl aufheben (gegen die **aktuelle** gefilterte Reihenfolge) | `useSelectionNavigation.js` |
| Import, Export, Beispieldaten, Start-from-Scratch, Reset | `useDataImportExport.js` |

In `App.vue` bleiben: die Tab-Liste (Key, Wording-Handle, Fallback; die Panels liegen dort), `activeTab`,
Lightbox, Start-from-Scratch-Modal, `isExtendedEditMode` (Grid-Klasse und Liste hängen daran), die
gemeinsamen `ListPanel`-Props (`listPanelSharedProps`), die Watcher auf `primaryColor`,
`selectedRawItem`, `beforeunload`/`Escape` und die Startsequenz in
`onMounted`.

**Reihenfolge ist verbindlich.** Watcher, die im selben Tick auslösen, laufen in Erzeugungsreihenfolge.
`useHierarchyNavigation` kommt vor `useCollectionSearch`, das ihren Zustand liest; `useOnlineSession`
wird zuletzt erzeugt, sodass der Session-Watcher zuletzt läuft. Der Auswahl-Watcher von `useItemEditing`
leert nur dessen Prefills; seine Stelle ist gleichgültig. Rückrufe in später erzeugte Composables
(`clearSelection`, `clearSearchResults`, `loadBucket`, `runOnlineSearch`, `returnToCategories`) sind spät
gebundene Pfeilfunktionen; kein Composable importiert ein anderes.

**Sticky-Metriken.** `useStickyHeaderMetrics` misst Topbar, Tab-Reihe und Edit-Header per
`ResizeObserver` und setzt `--ve-header-offset`, `--ve-tabs-row-height` und
`--ve-edit-sticky-stack-height` auf `.app-shell`. Beobachtet wird die **Border-Box**, weil das
Ein-/Ausklappen der Topbar nur das Padding ändert und die Content-Box (Default des `ResizeObserver`) dabei
unverändert bleibt. `App.vue` ruft `attach()` als Erstes in `onMounted` auf und `detach()` in
`onBeforeUnmount`.

**Start.** `onMounted` wartet auf keine Anfrage: Grundkonfiguration und Wording sind vor dem Mount geladen
(`main.js`), das Verbindungsprofil wird synchron initialisiert, und zwar vor dem gespeicherten App-Modus.

---

## 15 Styling und Responsiveness

Die Styles sind in Layer aufgeteilt (`src/assets/styles/index.scss`):

- `tokens/_index.scss` - zentrale Farb-/Spacing-/Typo-Tokens
- `base/_index.scss` - Basiselemente, Fokuszustand, globaler Hintergrund
- `layout/_index.scss` - Grid-Layout und Responsive-Regeln
- `components/_index.scss` - Ausnahme-Layer für notwendige globale Sonderfälle
- `legacy.scss` - temporärer Migrations-Layer für globale Alt-Styles

Komponentenspezifische Styles gehören in die jeweilige SFC (`<style scoped lang="scss">`).

**Farbschema:** semantische Root-Tokens (`--color-*`, Werte in `tokens/_index.scss`) mit Mapping auf die
bestehenden `--ve-*` Variablen, damit Komponenten-Regeln unverändert bleiben.

> **Achtung:** `--color-primary` ist zur Laufzeit überschrieben. `App.vue` setzt beim Start und bei
> jeder Änderung `document.documentElement.style.setProperty('--color-primary', primaryColor)` aus der
> Grundkonfiguration bzw. der Datenquelle. Der Token-Wert ist damit nur der Fallback, nicht die effektive
> Farbe. `--color-primary-hover` wird nicht mitgesetzt.

Layoutverhalten:

- Grid-Layout für Desktop (`list/sidebar/status`) plus sticky Header-Stack im Edit-Tab. Der Stack ist
  dreistufig: Topbar (`z-index: 37`), Tab-Reihe (`36`), Edit-Kopfzeile (`35`); jede Ebene setzt ihr
  `top` aus der Summe der Höhen darüber. `--ve-sticky-top-offset` fällt auf `58px` zurück, falls die
  gemessene Topbar-Höhe (noch) nicht vorliegt.
- Responsive Umschaltung auf einspaltiges Layout bei `max-width: 768px`
- Mit gewähltem Item: Liste `minmax(15rem, 1fr)`, Editierbereich `2fr`; ab `1600px` Viewport-Breite
  `2fr / 3fr`. Alle Spuren mit `minmax(0, …)` bzw. fester Untergrenze, damit breite Inhalte die
  Spalten nicht aufblähen. Die Karten der Liste stehen dann in zwei Spalten.
- Layout-Presets (`editLayout` der Grundkonfiguration): `App.vue` setzt die Klasse `layout-<preset>` am
  `content-grid`; die Regeln stehen in `assets/styles/layout/_index.scss`. `standard` ist das Layout oben.
  `wide-editor` gilt ab `769px` bei gewähltem Item (nicht im erweiterten Modus): Liste
  `minmax(15rem, 1fr)`, Editierbereich `2.5fr` bei jeder Breite, die Karten der Liste einspaltig,
  die Kästen der ersten Hierarchieebene (`.hierarchy-level1-grid`) in zwei Spalten. Ein neues Preset
  braucht einen Eintrag in `EDIT_LAYOUTS` (`useAppConfigStore.js`) und einen Regelblock.
- Niedrige Viewports (`min-width: 769px` und `max-height: 820px`): Die Edit-Kopfzeile (Suche,
  `Neues Item`) ist nicht sticky und scrollt mit; nur Topbar und Tab-Reihe bleiben stehen. Die
  Sidebar rechnet ihr `top`/`max-height` dann ohne `--ve-edit-sticky-stack-height`.
- Gescrollte Topbar bis `1440px` Breite: Der reine Offline-Hinweis (`.auth-note-inline`) entfällt,
  damit die Controls einzeilig passen.
- Tabs schrumpfen (`flex: 0 1 14rem`, mindestens `7rem`, Text mit Ellipse) statt horizontal zu scrollen.
- Scan und Felder im Editierbereich richten sich per Container Query nach dessen Breite
  (`container: sidebar-content`), nicht nach dem Viewport: unter `32rem` steht der Scan über den
  Feldern (max. `40vh` hoch), ab `32rem` nebeneinander im Verhältnis Scan `2fr` / Felder `3fr`, ab
  `64rem` (z. B. erweiterter Modus auf breiten Bildschirmen) `1fr / 1fr`.
- Sticky Scan: Stehen Scan und Felder nebeneinander (ab `769px` Viewport und `32rem` Containerbreite),
  ist `.scan-column` sticky und bleibt beim Scrollen der Felder stehen: in der Sidebar oben an ihr
  (`top: 0`, die Sidebar ist der Scroll-Container), im erweiterten Modus unter dem Sticky-Stack
  (`--ve-sidebar-top`). Die Spalte ist höchstens so hoch wie der sichtbare Bereich
  (`--ve-sidebar-height`, sonst scrollt sie selbst), das Bild lässt `10rem` für die Hierarchie- und
  Checkbox-Felder darunter frei. Gestapelt (schmal, mobil) scrollt der Scan wie bisher mit.
  `--ve-sidebar-top` und `--ve-sidebar-height` stehen auf `.app-shell` und gelten auch für die Sidebar
  selbst; bei niedrigen Viewports ohne die Höhe der Edit-Kopfzeile.
- Feldbreiten (`ItemFieldEditor`, `container: field-grid`): Unter `36rem` Feldspaltenbreite werden
  33-%-Felder zu 50 %, unter `24rem` sind alle Felder volle Breite.
- Im erweiterten Modus wird die Sidebar nicht sticky gerendert und nutzt die volle Inhaltsbreite
- Kartenlayout `auto-fill, minmax(300px, 1fr)`; die Mindestbreite ist bewusst auf `300px` reduziert,
  um horizontalen Druck in kleinen Viewports zu verringern
- Lightbox mit dunklem Overlay

Weitere Konventionen:

- Wichtige interaktive Controls übersteuern `button:hover` lokal (Tabs, Datenmodus-Switch,
  Transfer-Buttons, Listenkarten), damit Hover-Farben konsistent mit Primary/Secondary bleiben.
- Placeholder in Inputs/Textareas werden global heller gerendert.
- Das globale Input-Basestyling umfasst explizit auch `input[type='password']`.

---

## 16 Testabdeckung

```bash
pnpm test        # vitest run
```

- Jeder Test liegt als `*.test.js` neben seinem Modul (`src/`, `build-tools/`); was er prüft, sagen die
  Testnamen. Standard-Umgebung ist `node`, DOM-Tests schalten je Datei per `// @vitest-environment jsdom` um.
- Gemeinsame Helfer in `test/helpers/` (siehe [Kapitel 3](#tests)); `src/domain/fixtures/` enthält einen
  echten `viewer-setting` als Beispiel für die Hierarchie-Auflösung.
- Strapi wird nie echt angesprochen: Services und Stores bekommen einen `fetch`-Stub, die Admin-Skripte
  einen Fake-Strapi bzw. Temp-Ordner, die Menüs geskriptete Sitzungen mit injizierter I/O.

**App-Smoke-Test** (`src/App.smoke.test.js`): montiert die ganze App in `jsdom`. Jeder Test startet mit
frischem Modulgraph (`vi.resetModules()`), weil die Stores modulglobalen Zustand halten; `fetch` ist ein
Strapi-Stub, der jeden Request mitschreibt. Geprüft wird über Requests, gerenderten Text und
Formularzustand, nicht über Layout-Klassen:

| Szenario | Geprüftes Verhalten |
| --- | --- |
| Offline-Start | Kein Request, keine Items |
| Hierarchie aus Datei | `config.hierarchyFields` mit zwei Feldern ergibt Level-1-Boxen mit Zahlen; Klick öffnet die erste Level-2-Gruppe |
| Ungültige `config` | Fehlermeldung, die geladenen Items bleiben |
| Letztes Item aussetzen | bleibt ausgesetzt |
| Ausgesetztes Item wählen | wird wieder aufgenommen |
| `beforeunload` | fragt nur bei ungespeicherten Änderungen |
| Sidebar | Vor/Zurück ändert den Zähler, volle Breite blendet die Liste aus, Klick auf den Scan öffnet die Lightbox, `Escape` schließt die Sidebar |
| Ohne Daten konfigurieren | zwei Felder anlegen, anwenden, `Neues Item`, Download enthält Item und `config.fields` |
| Viewer-Einstellungen offline | machen die Daten „geändert“ und stehen im Download unter `config` |
| Info-Tab | lädt nachträglich und rendert den Text |
| Online-Start | Settings vor Items, Items erscheinen |
| Online-Hierarchie | Mit Hierarchie laden nur die Boxen; ein Klick lädt die Items der Box mit `filters[<Feld>][$eq]` und öffnet die erste Level-2-Gruppe |
| `Configuration only` | lädt Settings, keine Items; Abschalten lädt die Items |
| Wechsel auf Offline | fragt im Dialog; danach ist das Backend-Wording weg, erneutes Online lädt den Serverstand ohne offene Änderungen |
| Viewer-Einstellungen online | genau ein `PUT` auf den Settings-Datensatz, `itemsPath` bleibt erhalten |
| Online speichern | genau ein `PUT` mit nur dem geänderten Feld |
| Abmelden mit Änderungen | fragt im Dialog; Abbrechen behält Änderung und Sitzung, `beforeunload` warnt weiter |

**Composables und Komponenten aus `App.vue`.** Jedes herausgelöste Composable hat einen eigenen Test in
`node` mit injizierten Abhängigkeiten (`useHierarchyNavigation`, `useOnlineSession`, `useConfigApply`,
`useItemEditing`; `useStickyHeaderMetrics` in `jsdom`). Komponenten werden in `jsdom` montiert, wo es neben
ihnen eine `*.test.js` gibt (u. a. `AppTabs`, `ItemSidebar`, `ConfigurationPanel`, `OnlineAccessPanel`,
`DerivedValuesPanel`, `DateBlockField`; `ListPanel` nur die Übergabe an `ListItems` je Listenansicht);
`ConfirmDiscardModal` über `usePendingOnlineChangesGuard.test.js`.

**Nicht getestet:** Komponenten ohne eigene `*.test.js`, darunter `DatabaseConnectionPanel`,
`WikidataAutosuggestInput`, `ListItems` und `UserConfigPanel` (dazu die Hierarchie-Bedienung in `ListPanel`); damit u. a. der Auswahlabbruch und
`missingData` im Wikidata-Feld ([Kapitel 13](#13-wikidata-autosuggest)), Drag-and-Drop im Tab
`Konfiguration` und das Layout (Sticky-Stack, Container Queries), die Plugin-Importknöpfe in
`DataTransferControls.vue` (der Importweg dahinter ist in `useImportFormatImport.test.js`, der Einfüge-Dialog in
`ImportTextDialog.test.js` getestet).

---

## 17 Bekannte Grenzen

- Import akzeptiert Top-Level-Array oder `data`-Array; `data` als Objekt ist ungültig.
- Der CSV-Parser ist bewusst minimal; exotische CSV-Formate werden nicht vollständig abgedeckt.
- Editierbar sind nur Registry-unterstützte Feldtypen; unbekannte komplexe Strukturen bleiben als
  Rohdaten sichtbar und werden nicht semantisch aufbereitet.
- Deep Clone via JSON-Serialisierung unterstützt keine Spezialtypen (`Date`, `Map`, Funktionen).
- Die Bildvorschau basiert auf URL-Pattern und prüft die Erreichbarkeit nicht vor dem Laden.
- Ersetzungen kennen kein Undo und keinen Dry-Run: ein Lauf ändert die Werte sofort
  (siehe [Kapitel 11](#11-ersetzungen-replacements)). Rückweg ist nur `Reset` vor dem Speichern.
- Ein Online-Ersetzungslauf lädt die gesamte Collection einmal paginiert nach; bei großen Collections
  ist das entsprechend teuer.
- Ersetzungen greifen nur auf String-Werte in Feldern der Typen `normal` und `text`.
- Items, Auswahl, Dirty-State und Ersetzungen überleben keinen Reload.
- Die Liste rendert blockweise (siehe [6.6](#66-große-dateien)); wer bis weit nach unten scrollt, hat
  entsprechend viele Zeilen bzw. Karten im DOM. Gemessen ist nur die Zeilenansicht ohne Scans; Bilder laden
  lazy (`loading="lazy"`).
- Logout widerruft das JWT nicht serverseitig (siehe [12.2](#122-login-modal)).
- Im Online-Modus ohne Hierarchie werden alle Items paginiert vollständig geladen (gerendert wird
  blockweise wie offline).
- Die bestandsweite Online-Suche nutzt `$containsi` über alle durchsuchbaren Felder; die Datenbank prüft
  dafür jede Zeile. Bei sehr großen Collections ist sie entsprechend langsam (nicht gemessen). Über 500
  Treffer lädt sie nicht und bittet um eine genauere Suche. Wikidata- und andere strukturierte Felder
  werden nicht durchsucht.

---

## 18 Erweiterungspunkte

- Weitere Plugin-Erweiterungspunkte (siehe [Plugins](#plugins)): Feldtypen aus Plugins brauchen zuerst,
  dass die typspezifische Logik außerhalb von `fieldRegistry.js` hinter den Contract wandert
- Schema-basierte Feldvalidierung (z. B. pro Key-Regeln)
- Undo/Redo statt nur globalem Reset
- Virtuelles Scrolling/Pagination für große Datensätze in der Liste
- Dry-Run/Vorschau und Undo für Ersetzungsläufe (heute wird direkt angewendet)
- Regex- oder Wortgrenzen-Modus für Ersetzungen (heute nur literale Teilzeichenketten)
- Feinere i18n/Locale-Unterstützung über DE/EN hinaus
- Konfigurierbare Auth-Endpunkte im Verbindungsprofil (heute fest `/api/auth/local` und `/api/users/me`)
