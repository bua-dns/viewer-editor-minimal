# Changelog

## 2026-12 - Review fixes: plugin setup, copy errors, list caption, save progress

- When copying fails (e.g. the window is not in front), the derived values and the export dialog now say
  `Kopieren fehlgeschlagen`, and nothing is marked as copied. Before, nothing happened and the value
  could look copied.
- A plugin whose setup fails part way no longer leaves its formats, derived values or texts behind.
- Without a configured list label, list cards now show the first text field instead of a field called
  `inventory_number` (which only one data set had). The option reads `Standard (erstes Textfeld)`.
- `Änderungen speichern` counts while it saves more than one item (`Speichert... 12 / 340`), so a long
  save after a replacements run shows that it is moving.

## 2026-12 - Review fixes: copied values online, date check, Wikidata check

- Values copied from a plugin's derived values (e.g. `Für Wikidata`) are now saved online like any field
  change. Before, they were never sent; the unsaved-changes warning then stayed, or the copies were lost
  with the next save. The collection needs a JSON field of that name.
- `Datenmodell-Implementierung prüfen` also checks `Datum` fields: a plain text field instead of the date
  component, missing parts or parts that are no text are reported.
- The Wikidata check no longer fails for all items when one identifying value contains a line break or tab.

## 2026-12 - Date block field type

- New field type `Datum` (`date` in the configuration) for every viewer: a date as it is shown
  (`date_display`, e.g. "um 1850") plus the range it stands for (`date_earliest`, `date_latest`). The editor
  shows three inputs; online it reads and writes the Strapi component with these three text fields.
- Lists and the item title show the display date, or the range when there is none.
- The list search now also finds the text of Wikidata items and date blocks (before, such values were not
  searchable).
- A date block written to CSV as JSON text becomes a block again when the configuration is applied; any other
  text in a field switched to `Datum` becomes its display date.

## 2026-12 - Roomier edit tab: layout presets, scan stays in view

- A deployment can choose how the edit tab is split while an item is selected: `"editLayout"` in the basic
  config. `standard` (the default) keeps today's layout. `wide-editor` gives the editor more room
  (list : editor = 1 : 2.5 at every width), shows one larger card in the list instead of two, and puts the
  first-level categories in two columns. The `Einstellungen` tab shows the value under `Grundkonfiguration`.
- The FU Xylothek index cards use `wide-editor`.
- The scan stays in view while you scroll through the fields beside it (in the editing area and in
  `Volle Breite`). Where the scan stands above the fields (narrow windows, phones) it scrolls as before.

## 2026-12 - Plugins for project-specific features

- Features that only one project needs can now come as a plugin from a separate repo
  (`../viewer-editor-plugins/`) instead of growing the editor. A project turns a plugin on in its
  `project.json` (`"plugins": ["wikitable-import"]`); the generic build has none.
- A plugin can add an import format: an extra button next to `JSON hochladen`. It opens the file dialog or,
  for formats that take text (like the wiki table), a dialog to paste the text; a file can still be chosen
  there. Errors stay in the dialog with the text, so it can be fixed and imported again. The imported data
  can be downloaded as JSON at once, or as CSV after switching to `CSV`.
- The download button is active as soon as data is loaded, also without changes. Before, a download with
  timestamp marked the data as saved and disabled the button, so the same data could not be downloaded
  in the second format.
- Plugin settings go into the basic config under `plugins.<plugin-id>`.
- The CSV export writes lists and objects (e.g. Wikidata items) as JSON text instead of `[object Object]`.
- Lists and objects in the editor are shown readably instead of as JSON: Wikidata items as their label with
  the Q-id, linked to Wikidata; links `{ url, label }` and Wikipedia sitelinks as linked labels. The item
  list shows their labels too (before: `[object Object]`). Other shapes stay JSON.
- A plugin can derive values from an item's fields (e.g. a Wikidata label "Juffrouw Anna (Schiff, 1760)"
  from ship name and year). The editing area then has a second column on the right with these values, each
  with a `Kopieren` button, and `Alle kopieren` for all of them (one `key<TAB>value` line each); they update
  as the fields change. Only copied values count: copying records them in the item (e.g. under
  `Für Wikidata`), as a change that `Reset` undoes and that the download (JSON and CSV) carries; the button
  shows `Kopiert` while the copy matches the value; clicking `Kopiert` undoes the copy. The item list marks items with copied values by a badge
  (`Für Wikidata`, or dashed `Für Wikidata (geändert)` when a copy no longer matches, old and new as
  tooltip).
- A plugin can add an export format, e.g. `QuickStatements`: a button after the download opens a dialog with
  the result for all loaded items (what was exported, what was skipped and why) and buttons to copy or
  download it.
- `QuickStatements` exports only items with copied (confirmed) `Für Wikidata` values, and exactly the copied
  values; items without copies are skipped and counted (`übersprungen: nichts kopiert`).
- `QuickStatements` can add a reference to every statement (e.g. the SDL ID as `S14780`) and fixed
  statements to every item (e.g. `P5008` → `Q141694588`), set in the plugin's `quickStatements` setting.
- After a file is opened, the editor checks on Wikidata which items already exist there (for `wikidata-values`
  the setting `wikidataLookup`): items already linked to Wikidata (e.g. `Schiffsname` = `Q142450999`) if that
  item still exists, items with copied values by a copied value that identifies them (e.g. the SDL ID `P14780`). Items found get the list badge `auf Wikidata`, linked to the item (`auf Wikidata (2×)` for
  duplicates); a line under the list heading shows the progress, the count found or why the check failed.
  Items found there no longer show the `Für Wikidata` badge, and `QuickStatements` leaves them out
  (`übersprungen, schon auf Wikidata`, with the Q-ids); it warns when the check is still running or failed.
  Linked items are checked on the Wikidata API, so items created minutes ago count; the copied-value search
  uses the Query Service, which can lag a few minutes.
- Fix: items already on Wikidata were still marked `Für Wikidata` when their values were copied (or the item
  linked) after the file was opened, because only the opened file was checked. New lookups are now checked
  as they appear. `erneut prüfen` after the check's status asks again for all items, e.g. for items created
  with QuickStatements that the Query Service did not list yet.

## 2026-12 - Large files stay usable

- The item list shows 200 items at first and adds 200 more as you scroll (or with `Weitere anzeigen` at the
  end of the list). Before, it drew every item at once, and a file with ~200 000 items froze the browser.
  Search, the hit count, previous/next and the progress counts still cover all loaded items.
- Searching a large file is fast again: each keystroke took up to a second with ~200 000 items, now well
  under 0.1 s. Typing into the field chosen as `Mark-as-edited Basis` still takes about 0.4 s per
  keystroke at that size.

## 2026-12 - Only one spelling of the Wikidata field type

- A field type is recognised as Wikidata only when spelled `wikidata-autosuggest`. The undocumented
  spelling `wikidata_autosuggest` is no longer accepted; the config validator rejected it already, and no
  project uses it.

## 2026-12 - Login bound to its database, data-model check per collection

- The login now belongs to the database (Strapi base URL) it was made for. After saving a profile with
  another base URL you are logged out there, and the access token is never sent to another address,
  also not by `Datenmodell-Implementierung prüfen` with a URL that is only typed into the form. A login
  stored by an earlier version is kept for the profile that is saved.
- `Datenmodell-Implementierung prüfen` works with the collection layout: it checks the primary and every
  secondary collection named in the basic config, instead of failing (or checking the old `settings`).
  The result lists each collection, also when a check finds errors.

## 2026-12 - Progress counts in the header

- Once data is loaded, the header shows how many items are suspended and, when a mark-as-edited basis
  is set, how many of all items are edited (`Bearbeitet 12/240 · Ausgesetzt 3`). The counts cover all
  loaded items, not only the search hits, and stay visible when the header condenses on scroll.

## 2026-11 - No stale field config after leaving online mode

- Offline: a JSON file without a `config` (or a CSV file) opened after logging out or switching from
  online to offline now starts without fields. Before, it took over the field config of the Strapi
  project, which made no sense for unrelated data. A file loaded offline keeps its config as before.

## 2026-11 - Fewer watchers

- Login dialog: the keyboard focus now stays inside the dialog (Tab no longer reaches the page behind
  it), `Escape` closes it, and the focus goes back where it was, as in the other dialogs.
- Configuration: when the online data source is opened again, the collection sub-tab that was open
  before is active again. Before, the tab always went back to the primary collection.

## 2026-11 - Info tab brought up to date

- The Info tab (German and English) now covers categories and the collection-wide search, `Neues Item`,
  `Item speichern`, the conflict check, the discard dialog, `Item ableiten` and the viewer settings. It
  says that `Konfiguration anwenden` online writes to the database for everyone, names the field types as
  the dropdown shows them, and mentions that the browser asks before closing with unsaved changes.

## 2026-11 - App.vue split into tested parts

- Online: before unsaved changes are discarded (logout, switching to offline, `Nur Konfiguration laden`,
  another connection profile, another category, a search), the app now asks in its own dialog instead of
  the browser's `confirm` box. `Escape` or `Abbrechen` keeps everything as it is.
- Online: logging out or switching to offline now empties the list. Before, the last online items, including
  the edits just discarded, stayed visible and marked as changed. A file loaded offline is kept.
- Hierarchy: after `Alle Unterkategorien einklappen`, creating or editing an item no longer opens a group
  again. When a level-2 value is edited so that a group disappears, the group is also dropped from the
  open ones, even if the number of items stays the same.
- Tabs: moving through the tabs with the arrow keys, Home or End now also moves the keyboard focus to the
  newly selected tab.
- Internal: the app smoke test also covers the sidebar (prev/next, full width, lightbox, `Escape`), a
  click on an online hierarchy box, `Configuration only`, switching offline, configuring and creating an
  item without data, and the viewer settings in both modes.
- Internal: the hierarchy view (both modes) lives in `useHierarchyNavigation` (with tests).
- Internal: the online stores take the connection (`profile`, `token`) from their callers instead of
  reading the profile and auth stores.
- Internal: opening, closing and reloading the online data source lives in `useOnlineSession` (with tests).
- Internal: `Konfiguration anwenden` and the viewer settings write-back live in `useConfigApply` (with tests).
- Internal: editing, creating and suspending items lives in `useItemEditing` (with tests).
- Internal: the sticky header measurements live in `useStickyHeaderMetrics` (with tests).
- Internal: tab bar and language switch are components of their own (`AppTabs`, `LanguageSwitch`).
- Internal: the props both list panels share are passed as one object (`listPanelSharedProps`).
- Internal: the editing sidebar is a component of its own (`ItemSidebar`, with tests).

## 2026-11 - The open category stays open

- Downloading with `Dateiname mit Timestamp` no longer closes the open category and its groups.
- Loading a file with the same name as the loaded one now shows the categories again and clears the
  marks of images that failed to load, like any other new file.
- Online: when two categories are clicked quickly and the first answers last, the second stays marked
  and shown. A slow load from a previous connection profile can no longer leave its settings, categories
  or error message behind.
- Internal: image-failure marks reset on every replacement of the items (`datasetRevision`), the
  hierarchy only where a new data source starts; the online stores take `isCurrent` and drop stale
  results themselves.

## 2026-11 - Sturdier connection test

- `Verbindung testen` gives up after 30 s instead of waiting for the browser, and fails when an address
  answers with a web page instead of Strapi's JSON (e.g. a base URL that points to the proxy or another
  app). Error messages say why the server could not be reached.
- Internal: the test uses the same request core as all other Strapi requests.

## 2026-11 - Documentation brought up to date

- The user manual now covers the admin scripts (`project:create`, `settings:backup`, `items:dump`,
  `fields:sync`): what they do, what they write, how to restore a backup, exit codes and common errors.
  The technical documentation keeps only how they are built.
- The JSON and CSV formats with examples live in one place, the conventions; the README links there.
- The manual explains the 500-hit limit of the collection-wide search.
- Technical documentation: stale facts fixed, the per-file test tables replaced by a short chapter on how
  the tests work and what is not tested.

## 2026-11 - New projects from a menu

- `pnpm project:create` creates a project folder in the config repo from a template (offline from
  scratch, offline with your CSV/JSON as sample data, online with one Strapi collection) or as a copy of
  an existing project. An existing project is replaced only after you confirm it (its `.env.local`,
  settings backups, item dumps and `_INTERN/` are kept). It writes nothing to Strapi and checks an online project's
  Strapi read-only at the end. For a new Strapi instance it writes `strapi-setup/<collection>.json` to
  paste into the Strapi admin.
- Internal: `fields:sync` and `project:create` share their menu prompts and terminal handling.

## 2026-11 - Readable headers for linked items

- A linked item whose collection names no label field is titled by its `label` field, and only without
  one by its `documentId`.

## 2026-11 - Lint, CI and a test of the whole app

- Internal: Vitest 4 (the 15 audit advisories of Vitest 2 are gone; 2 moderate dev-only ones remain via
  `@vue/test-utils`), ESLint 9 with the Vue rules (`pnpm lint`), and a GitHub Actions workflow that runs
  lint, tests and build on every push.
- Internal: `src/App.smoke.test.js` mounts the whole app in `jsdom` and checks ten offline and online
  flows; shared test helpers live in `test/helpers/`.

## 2026-11 - Fewer ways to lose work

- `Bearbeitung aussetzen` on the last item of the list (or of a category) now sticks; before, the item
  was resumed again at once because it stayed selected.
- Closing or reloading the page now also asks when only online changes are pending that belong to items
  not shown (for example after a collection-wide replacement run).
- After a save where some items failed, the items that were saved keep their saved values as the new
  starting point; a later `Reset` no longer brings back their old values.

## 2026-11 - User manual

- New `docs/how-to-use-this-tool.md` (German): working offline and online, saving and conflicts,
  categories, configuration, replacements, deriving items, and a table of error messages with what to
  do. Linked from the README; the usage bullets of `conventions.md` moved there.

## 2026-11 - One rule for reading the hierarchy fields

- Online settings and imported config files now read the hierarchy fields by the same rule (before, there
  were three slightly different ones). What changes:
  - Offline, a config file may now use every shape the online settings accept: `config.hierarchy_fields`,
    and fields named `level_1` + `level_2` (or `level1` + `level2`), which switch on the hierarchy by
    themselves when no hierarchy fields are set.
  - An empty `hierarchyFields: []` no longer hides a legacy key such as `hierarchy_fields` next to it.
- `firstLevelStaticList` is also read the same way in both modes (offline it now accepts
  `config.firstLevelStaticList` as well).

## 2026-11 - Import is all or nothing

- A JSON file whose embedded `config` is invalid is now rejected as a whole, with the reason in the
  status area. Before, its data was loaded without a field config.
- A rejected file (broken JSON or CSV, invalid config) no longer touches what is loaded: data, file name,
  config and replacement rules stay as they were. Before, a broken file cleared the replacement rules.

## 2026-11 - Pure logic in `src/domain/`

- Internal: the 11 modules without Vue, stores or network calls (validation, hierarchy, replacement and
  derivation rules, CSV, search rules, conflict check, …) moved from `src/composables/` to `src/domain/`.
  Stores and services now import pure logic from there instead of from `composables/`. The duplicated
  `hasNonEmptyOnlineFieldValue` in `strapiApi.js` was dropped for `domain/valueChecks.js`. No change in
  behaviour.
- Internal: the two modules that make network calls moved on to `src/services/`: `publicConfigUrls.js`
  and the Wikidata client (`useWikidataSearch.js` → `wikidataApi.js`, `createWikidataClient()`).
- Internal: one `isPlainObject` (`domain/objects.js`, 21 copies removed, also used by `build-tools/`) and
  one collection-path rule (`domain/collectionPath.js`). Paths with a `#fragment` or surrounding spaces
  now compare equal everywhere; before, the secondary-collection check did not ignore the fragment.

## 2026-11 - Import errors visible, sturdier storage and admin scripts

- Import errors (broken JSON/CSV, a file that doesn't match the selected mode, sample data that can't be
  loaded) are now shown in the status area under the list; before, the import just failed silently.
- A browser that blocks site storage no longer stops the app's startup; the JSON/CSV mode is then not
  remembered.
- `package.json` declares Node ≥ 20.12. The admin scripts give up after 30 s instead of hanging when Strapi
  doesn't answer; a timed-out write in `fields:sync` says that it may have happened.

## 2026-11 - Derivation rules remember the structure of copied fields

- Saving a derivation rule now stores the structure of each copied component, JSON or blocks field
  (`structure` in `mappings`). Deriving items then works for editors whose Strapi role cannot read the
  content-type schema; before, their derived items silently lacked the component fields.
- Older rules: open them once in the `Konfiguration` tab with schema access and save them again (the
  editor shows them as changed). Until then, deriving such a field stops with a hint instead of
  dropping the value.

## 2026-11 - Admin CLI: sync field config between collections

- `pnpm fields:sync` (menu in a terminal, or `check` / `sync` with arguments) compares one field of two
  collections in a project: the Strapi structure (type, component, repeatable) and the viewer field
  config. `sync` makes the target's config identical to the source's (`order` stays per collection;
  `prefillWith` only if the target has that field). It refuses on a structure mismatch, backs up the
  viewer-setting and asks before writing. The token is read from the project's `.env.local`.

## 2026-11 - Derivation rules: copy component, JSON and blocks fields

- In the derivation rule editor, component, JSON and blocks fields can now be mapped (they were greyed
  out). They are copied whole, only into a field of the same structure (component: same component and
  same single/repeatable setting); other pairs are greyed out, and a stored rule with a mismatch cannot
  be saved. Needs the content-type schema; relation, media and dynamic zone fields stay locked.
- `Item ableiten` populates the copied components and sends them without their database ids and
  without nested media/relations. JSON content inside a component is kept as is.
- On a secondary collection's configuration tab, `Datenmodell neu laden` now also reloads that
  collection's configuration from Strapi, so changes saved elsewhere show without reloading the page.
  Unapplied changes in the tab are only discarded after a question.

## 2026-11 - Editor layout under the scan

- Under the scan, the hierarchy fields (`level_0`, `level_1`, …) come first, compact and two per row,
  then the checkbox fields, one per line. A checkbox sits in front of its label, centred on its line.

## 2026-11 - Unlink or delete linked items

- Each linked item has `Verknüpfung lösen` (removes only the link to the selected item; the item and its
  other links stay) and `Löschen` (deletes it from its collection for good). Both ask first, run at once
  and discard the item's unsaved changes. Deleting needs the `delete` permission on that collection.

## 2026-11 - Collection layout: linked items in the editor

- One `viewer-setting` can now describe several collections, one JSON attribute each
  (`index_cards`, `collection_items`, …): field config, label field, relations and replacements. The
  basic config of a deployment picks the roles: `primaryCollection` (the list) and
  `secondaryCollections`. Two deployments can show the same collections the other way round and share
  one configuration per collection.
- Under the selected item, each secondary collection lists the linked items as collapsibles (closed by
  default), edited with that collection's field config. Each has its own `Item speichern`; the shared
  save includes them. `Item ableiten` opens the new item there.
- The configuration tab has one sub-tab per collection; applying writes only that collection's
  attribute, after reading it fresh.
- In this layout the app title (`appTitle`) and the viewer settings come only from the basic config.
- For deployments: nothing changes without `primaryCollection`. To switch, add one JSON attribute per
  collection in Strapi, copy `settings` (and `replacements`) into the primary one by hand, and set
  `primaryCollection` / `secondaryCollections` in `viewer-editor-app-config.v1.json`. Details: tech doc
  §12.13.

## 2026-11 - Large replacement runs no longer freeze the browser

- Fix: a replacements run over the whole collection copied the full list of pending updates for every
  changed item. With ~10 000 matching index cards this blocked the tab for minutes until the browser
  gave up. The pending lists now change in place (9 716 items: ~0.3 s). The same copy happened per item
  during the save.

## 2026-11 - Replacements reach hidden fields

- Hidden fields (`hidden: true`) of type normal or text are now listed in the replacements field select
  and changed by replacement rules, also when they are read-only (read-only only locks a visible editor
  row). An `alle Felder` rule now reaches them too. Visible read-only fields stay excluded.

## 2026-11 - Dump all items of a collection

- New admin script `pnpm items:dump <project...>` / `--all` (`--collection /api/<name>`, `--page-size n`):
  fetches every item of the project's Strapi collection (default: the viewer-setting's `itemsPath`) and
  writes the raw rows to `<project>/item-dumps/<collection>/<fetch time>/items.json` in the config repo,
  plus `_meta.json` (source, itemsPath, count, fetchedAt).

## 2026-11 - Prefill for all fields, save per item

- `prefillWith` is now a field setting (config column "Prefill") for every type but checkbox; older
  `autosuggest.prefillWith` is read and moved on load.
- An empty field shows the source value as a grey italic suggestion with a check mark (accept) and an x
  (discard). Nothing is saved until the suggestion is accepted or edited. A prefilled Wikidata search
  term gets an x to clear it.
- Online: `Item speichern` in the edit area head saves only the open item's changes.
- Config panel: removing a field is an x icon.

## 2026-11 - Back up the viewer settings

- New admin script `pnpm settings:backup <project...>` / `--all`: saves every attribute of a project's
  Strapi `viewer-setting` (`settings`, `wording`, `mappings`, …) as one file each into
  `<project>/settings-backups/<updatedAt>/` in the config repo, plus `_meta.json` (system fields, source URL).
  A new folder is only written when the setting has changed.
- Background: a settings save had replaced the index-card field config and hierarchy; it could only be
  restored from a copy pasted into a task note.

## 2026-11 - Edit area on small laptop screens

- Scan and fields now size to the width of the edit area (container queries) instead of the viewport.
  The fields column gets more room than the scan (`2fr / 3fr`). In a narrow edit area the scan sits
  above the fields, capped at `40vh`.
- Field widths of 33 % and 50 % fall back to 50 % and 100 % when the fields column is narrow, instead of
  squeezing three inputs into a ~250px column.
- With an item selected, the list takes less width on laptop screens (`minmax(15rem, 1fr)` vs. `2fr` for
  the edit area; `2fr / 3fr` from `1600px`).
- On viewports up to `820px` high, the list header (search, `New item`) no longer sticks; at 1280x640 the
  edit area gains about 170px of height. Topbar and tabs stay sticky.
- The condensed topbar drops the offline hint up to `1440px` width so it fits on one row; tabs shrink
  instead of scrolling horizontally.

## 2026-11 - Derive items into another collection

- New, online only: on the selected item, `Derive item` creates a new item in another Strapi collection,
  pre-filled from the source item, and links the two through a relation. A dialog shows the values first.
- Unsaved changes are saved first (the dialog says so); if saving fails, nothing is created. The result
  names the new item's label and ID.
- The rule is set in the `Configuration` tab under `Derive items`: target collection, relation field of the
  target, button label (de/en), and per target field either a source field (optionally with a prefix, e.g.
  `item_`) or a fixed value. Only plain fields can be mapped; relations, media and components are listed but
  disabled. One rule per source collection; it applies to all users of the Strapi instance.
- **For deployments:** off by default. Switch it on with `"deriveItems": true` in
  `app-config/viewer-editor-app-config.v1.json`. The viewer-settings type needs a JSON prop `mappings`, and
  the target collection a relation to the source collection.

## 2026-11 - Review fixes: CSV line breaks, search limits

- CSV: a value with a line break (e.g. a multi-line `text` field) is exported in quotes and now imported
  back into its own row. Before, the import split it into two rows and shifted the columns, without an
  error. An unclosed quote is now reported with its line.
- Search across the whole collection (online): relations, media, components and JSON fields are no longer
  searched, even if they are configured as `normal` fields; they are named under `Not searched on the
  server`. Before, such a field made every search fail.
- Search across the whole collection (online): more than 500 hits are not loaded; the search asks to be
  refined and names the number of hits.
- `Add all` in the configuration no longer adds structured fields (relations, components, JSON); add them
  one by one from the dropdown if needed.

## 2026-11 - Add fields from the Strapi data model

- `Add field` in the `Configuration` tab is now a dropdown of the fields that are not configured yet.
  Online it lists every field of the collection's Strapi data model, with its Strapi type. Before, fields
  added to the data model in Strapi never showed up, because the loaded items only carry the configured
  fields. Offline it lists the keys of the loaded data.
- `Custom field name ...` at the end of the dropdown opens a text input for free names; `Add all` adds every
  offered field.
- Added fields get a matching type: Strapi `text`/`richtext` → `text`, `integer` → `integer`, `boolean` →
  `checkbox`, everything else `normal`. Relations, media, components and JSON are marked as structured.
- `Reload data model` fetches the model again after a change in Strapi.
- **For deployments:** the full model (with types, relations and components) needs the Strapi permission
  `Content-type-builder → getContentTypes` for the editor role. Without it the fields are taken from one
  sample item; relations the role cannot read and fields of an empty collection are then missing.

## 2026-11 - Search across the whole collection

- With a category hierarchy, the search is no longer limited to the selected level-1 category when you want
  more: without a selected category it searches the whole collection; inside a category it stays local, and
  the new switch `Whole collection` next to the search field overrides that.
- Hits are listed with their category (`level 1 / level 2`) and can be opened, edited and saved as usual.
  `Back to categories` returns to the selected category.
- Online the search runs on the Strapi server (Enter or `Search`), over all text fields and the two
  hierarchy fields; Wikidata fields are not searched. Fields Strapi cannot filter are skipped and named.
  Unsaved changes are confirmed before the hits replace the loaded items, as with a category switch.
- The result counter and prev/next now count only what the list shows (offline they used to include hits
  in other categories).

## 2026-11 - Online robustness (anti-pattern review)

- When the login expires, unsaved online changes are kept. The header shows `Login` and `Logout`; logging in
  again as the same user continues where you left off and saving works again. Another user loads the data
  afresh.
- Logout, switching to offline, the "Configuration only" toggle and a connection profile with another address
  now ask before discarding unsaved online changes.
- Clicking level-1 groups in quick succession can no longer replace the group you are working in; the boxes
  are disabled while a group loads.
- A Wikidata entity picked just before moving to another item is no longer written to the next item.
- If Wikidata data (statements, labels) could not be loaded for a picked entity, the entity says so and offers
  `Reload data`.
- Requests to Strapi time out (30 s reads, 60 s writes), as do Wikidata and config requests (10 s). An answer
  that is not JSON (e.g. a proxy page) is now an error instead of an endless loop of requests.
- New optional setting `createKeyField`: protects new items from being created twice when the answer to a save
  is lost. Without it, the error message warns that the item may already exist.
- List images load lazily. Dependencies updated within their major versions.

## 2026-11 - Project modes

- `pnpm dev --mode <project>` and `pnpm build --mode <project>` build the app for one project. The project
  lives in a separate config repo (by default `../viewer-editor-projects/<project>/`). Its `public/` files
  replace the generic ones with the same path, and its optional `project.json` sets page title, favicon and an optional
  `base`. The app runs under `<server>/<project>/` (dev: `http://localhost:5173/<project>/`). The output goes to
  `dist-projects/<project>/`. Without `--mode`, the build is generic as before.
- Project secrets stay at build time: `VITE_*` values are visible in the bundle, and the build warns
  about names that look like secrets.
- First project: `xylothek` (online only, German only, fixed Strapi profile).

## 2026-11 - Safer online saving

- Switching the level-1 group with unsaved online changes now asks before discarding them.
- Saving checks each changed field against the server first. If someone else changed it since it was
  loaded, the item is not written and the save names the fields; saving again overwrites deliberately.
  Each updated item costs one extra `GET` per save.
- Edits made while a save is running are no longer lost; they stay pending for the next save.
- The "unassigned" level-1 group is filtered on the server (null or empty) instead of loading the
  whole collection; it falls back to the old behaviour if Strapi rejects the filter.
- The footer credit is rendered as text, not HTML. Line breaks in the `footerIdentityCredit` wording
  are written as `\n`; a `<br>` in an older backend override still works.

## 2026-09 - Two config layers: basic config and data source

- Config now has two layers. The **basic config** is one runtime file,
  `public/app-config/viewer-editor-app-config.v1.json`, loaded before the app mounts. Everything that
  belongs to a data set lives with the **data source**: the `config` of the JSON file offline,
  `viewer-setting.settings` online. The data source wins, key by key.
- Removed: `config/app.config.js`, `config/wording.js`, `public/connection-profile/`, the
  `defaultAppConfig` and `defaultConnectionProfile` keys, the `githubRepo` setting and the GitHub link
  in the footer, the localStorage snapshot of the app settings (`viewerEditor.appConfig.v1`) and the
  sessionStorage copy of the field config (`viewerEditor.userConfig.v1`). Both old keys are deleted on
  start.
- `config/wording.json` moved to `public/app-config/wording.json` and is loaded at runtime.
- The basic config holds `connectionMode` (default `switchable`), an optional inline
  `connectionProfile`, and the defaults of the viewer settings `language`, `languageMode` (default
  `multi`), `primaryColor` and `dataInspectionMode`.
  The `Einstellungen` tab shows them read-only and downloads the file for `public/app-config/`
  (optionally with the current connection profile).
- A shipped `connectionProfile` is fixed and shown read-only. Without one, the user enters a profile in
  the `Einstellungen` tab; it is saved to localStorage only after the connection test passes. Choosing
  `Online` without a profile keeps the app offline, opens the tab, and switches once a profile is saved.
- The viewer settings can be overridden by the data source. The `Einstellungen` tab edits them while a
  data source is open: offline they go into the next JSON download, online they are written back to
  `viewer-setting.settings` like `Konfiguration anwenden`.
- Field config has no default any more. A data source without `config` (plain JSON array, CSV) starts
  without fields; the `Konfiguration` tab lists the keys found in the data with `Hinzufügen` and
  `Alle hinzufügen`. `public/sample-data.json` now ships with a `config`.
- Offline, the `Konfiguration` tab is available without data. A config drafted there is kept when the
  first data without a config of its own is loaded, and `Neu beginnen` writes it into the new data set.
- Offline, `Neues Item` is available as soon as a field config is applied, also with no data loaded. The
  new item gets the type defaults of the configured fields and goes into the next download.
- **For deployments:** move the values of `config/app.config.js` and the file in
  `public/connection-profile/` into `public/app-config/viewer-editor-app-config.v1.json` (profile inlined
  as `connectionProfile`). Existing JSON files and Strapi settings stay valid unchanged.

## 2026-09 - Hierarchy view in offline mode

- The hierarchy view (level-1 boxes, collapsible level-2 groups) now works with local JSON files.
  It follows the applied user config: `hierarchyFields` from the imported file's `config`, or as set
  and applied in the `Konfiguration` tab. Before, those settings were read and exported but the Edit
  tab ignored them offline and always showed a flat list. Online mode is unchanged and still takes
  the hierarchy from the Strapi settings.
- Offline, boxes and groups are counted from the loaded items, so there are no bucket requests. With
  `firstLevelStaticList`, its entries come first in list order; values in the data but missing from
  the list are appended, so no item becomes unreachable.
- Previous/next in the sidebar and the auto-advance after `Bearbeitung aussetzen` stay inside the
  selected level-1 category instead of jumping into other categories.
- New `src/composables/hierarchyConfig.js` holds the hierarchy helpers that `App.vue` used to define
  inline, as pure functions with their own test file.

## 2026-09 - Runtime app config from public/app-config

- A JSON app config placed in `public/app-config/` is now loaded at startup and replaces
  `config/app.config.js` as the base layer, so deployment settings no longer have to be baked into
  the build. Produce the file with `App-Einstellungen als JSON herunterladen` in the
  `Einstellungen` tab.
- The filename comes from the new build-only key `defaultAppConfig` in `config/app.config.js`
  (default `viewer-editor-app-config.v1.json`); empty disables the fetch. It is deliberately not
  runtime-editable, because it decides where the config is fetched from and so cannot come from the
  file it addresses.
- Precedence is unchanged where it matters: a config saved in the `Einstellungen` tab
  (`viewerEditor.appConfig.v1`) still wins over the file, and is neither overwritten nor cleared by
  it. `Gespeicherte App-Einstellungen loeschen` now falls back to the deployed file rather than to
  `app.config.js`. The tab shows which base is active and whether localStorage is overriding it.
- If the fetch, the JSON parse or the object check fails, `app.config.js` stays the base and the app
  starts normally; the reason lands in `lastAppConfigLoadError` and a `console.warn`.
- Load order in `onMounted` is now binding: app config, then app mode, then connection profile - the
  file can carry `connectionMode` and `defaultConnectionProfile`, which are read right after.
- New `src/composables/publicConfigUrls.js` holds the runtime path-prefix resolution and the
  first-available fetch that the connection profile loader already used; `useConnectionProfileStore`
  now shares it instead of keeping its own copy.

## 2026-09 - Sticky topbar

- The topbar (title, online panel, transfer controls) is sticky from `769px` upward, so the
  save-changes UI stays reachable without scrolling back to the top of the item list.
- Scrolling past `24px` condenses it: the title is hidden and the vertical padding shrinks, so the
  controls fit on one row and the sticky stack costs less height; it expands again below `8px`
  (hysteresis, because condensing shortens the document). Below `769px` nothing changes.
- `--ve-header-offset` was referenced by the sticky offsets but never set; `App.vue` now measures the
  topbar alongside the tab row and edit header and writes all three onto `.app-shell`.
- Fixed two defects this surfaced: the sticky measurement was wired up *after* the awaited
  `loadConnectionProfileFromDefault` call, so a slow or failing profile request left the offsets
  unset and the sticky layers overlapped; and the `ResizeObserver` watched the default content-box,
  which does not change when only padding changes - it now observes the border-box.

## 2026-09 - Replacements applied to the data, online included

- Replacements are no longer collect-and-export only: adding a rule, or pressing `Ersetzungen anwenden`
  in the replacements tab, now rewrites the data. Matching is literal, substring based and
  case-sensitive; only fields of type `normal` and `text` are touched, read-only and reserved fields
  (`scan`, `suspendEditing`, `__onlineMeta`) are excluded. `allFields` means every configured field
  that qualifies.
- Online a run covers the **whole collection**: loaded items change in place and become regular field
  deltas, all remaining items are fetched, matched and registered as pending updates. Nothing is
  written until `Änderungen speichern` - the run only produces pending changes.
- Online the rules themselves live in a dedicated JSON prop `replacements` of the viewer settings
  singleton (legacy `settings.replacements` is still read). They are written with the same save action,
  so the save button is now also active when only rules changed.
- Rules loaded from Strapi or from a JSON import are never applied automatically; loading a bucket in
  hierarchy mode no longer discards unsaved rules.
- Replacements tab gained a per-rule remove button, an explicit apply button and a result summary;
  the field dropdown now offers only fields a rule can actually touch.
- New modules: `src/composables/replacementRules.js` (pure rule logic) and
  `src/composables/useReplacementsApply.js` (run orchestration).
- No undo and no dry run: a run changes values immediately, `Reset` before saving is the only way back.

## 2026-09 - Configurable scan source field

- Added optional online settings key `scanField` (legacy form `scan_field`, default `scan`) that names the Strapi field holding the image URL.
- `normalizeStrapiItem` now maps the configured source field onto `scan`, so data models that keep the URL under another key (e.g. `scan_url`) render scan previews without further changes; the rest of the UI still reads `item.scan` only.
- Behaviour is unchanged for existing instances: without `scanField` the source stays `scan`.

## 2026-08 - Sidebar suspend toggle and configurable field widths

- Moved the sidebar `suspendEditing` control (`Bearbeitung aussetzen`) into the edit form header, positioned next to the close button.
- Added new field configuration option `fieldWidth` with allowed values `33%`, `50%`, and `100%` to control how many editor fields share one row (3/2/1).
- Updated configuration validation and normalization so unsupported or missing `fieldWidth` values safely fall back to `100%`.
- Updated edit sidebar placement so all fields configured as `checkbox` render below the scan preview and above the `Ersetzen` block.

## 2026-07 - Online hierarchy and loading flow

- Added hierarchical item navigation via optional settings keys like `hierarchyFields` / `hierarchy_fields` (level 1 = category boxes, level 2 = collapsible header bars).
- Updated online loading flow for hierarchy mode: no upfront full-item fetch; first load level-1 buckets, then fetch items only for the selected level-1 value.
- Added robust hierarchy config parsing (legacy and nested shapes) plus fallback auto-detection when fields `level_1` and `level_2` exist.
- Ensured level-1 boxes are rendered immediately in hierarchy mode, even before any item cards are loaded.
- Added optional `firstLevelStaticList` support in online settings: when hierarchy mode is active and this list is present, level-1 boxes are rendered from config and no item or bucket fetch is done on startup; items are loaded only after selecting a level-1 box.
- Added top-header online toggle `Configuration only`: when enabled, startup loads only `response.data.settings` and skips all item requests.
- Extended configuration UI so hierarchy can be edited directly in the viewer (`hierarchyFields` list + `firstLevelStaticList` preset values for level 1).

## 2026-07 - Configuration-only settings hydration fix

- Fixed an online-mode regression where `Configuration only` could end up with an empty configuration UI after startup.
- The app now always keeps fetched Strapi settings (`response.data.settings`) as the active User-Config state in `Configuration only` mode, even when no items are loaded.

These changes are now reflected in `README.md`, `docs/technical-documentation.md`, and `docs/conventions.md`.
