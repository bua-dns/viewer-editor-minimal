# Konventionen bei der Nutzung des Viewer-Editors

## Angabe der Medien

- Quelle ist das Feld "scan" im Daten-JSON
- Dort muss eine URL zu einem Digitalisat hinterlegt sein
- Im Online-Modus kann die Quelle über den Settings-Schlüssel `scanField` auf ein anderes Strapi-Feld gelegt werden (z. B. `scan_url`); dessen Wert wird beim Laden nach `scan` gemappt. Ohne `scanField` gilt weiterhin `scan`.
- Wenn kein `scan`-Feld vorhanden ist, arbeitet die App automatisch im No-Scans-Modus mit textbasierter Item-Liste.

## Datenformate

- Der Datenmodus (JSON/CSV) muss zum hochgeladenen Dateityp passen.
- Wenn noch keine Datei geladen ist, können alternativ passende Beispieldaten je Modus geladen werden.
- Ein Import ist atomar: Ist die Datei ungültig, bleibt der bisherige Stand vollständig erhalten.

### JSON

Zwei Formen werden gelesen. Ein Top-Level-Array von Objekten:

```json
[
  {
    "inventory_number": "A.51-98-6-778",
    "species": "Cedrus atlantica",
    "collector": "Georg August Schweinfurth",
    "location": "Tugurt bei Batna",
    "date": "3.6.1898",
    "scan": "https://example.org/card-1.jpg"
  }
]
```

Oder ein Objekt mit Daten und eingebetteter Konfiguration (so schreibt die App auch den Export):

```json
{
  "data": [
    { "inventory_number": "A.51-98-6-778", "species": "Cedrus atlantica", "scan": "https://example.org/card-1.jpg" }
  ],
  "config": {
    "version": 1,
    "fields": {
      "species": { "type": "normal", "label": "", "order": 0, "placeholder": "" }
    }
  },
  "suspendedItems": [],
  "replacements": {
    "allFields": { "Berl.": "Berlin" }
  }
}
```

- Jedes Element in `data` (bzw. im Array) muss ein Objekt sein; ist `data` vorhanden, muss es ein Array sein.
- `config` ist optional; wenn vorhanden, ein gültiges Objekt mit `fields` (Aufbau siehe
  [Konfiguration](#konfiguration-json)). Ohne `config` (reines Array, CSV) startet die Datenquelle ohne
  Felder; der Tab `Konfiguration` bietet die Schlüssel aus den Daten zum Hinzufügen an.
- `suspendedItems` ist optional, ein Array von Item-Indizes.
- `replacements` ist optional, ein Objekt (siehe [Replacements](#replacements)).

### CSV

```csv
inventory_number,species,collector,scan
A.51-98-6-778,Cedrus atlantica,Georg August Schweinfurth,https://example.org/card-1.jpg
```

- Die erste Zeile ist der Header, danach folgen die Datensätze.
- Spaltennamen müssen eindeutig sein und dürfen nicht leer sein.
- Signifikante Leerzeichen in Feldwerten bleiben erhalten; entfernt werden nur Zeilenumbrüche (auch CRLF)
  und ein BOM am Dateianfang.
- Werte mit Komma, Anführungszeichen oder Zeilenumbruch stehen in Anführungszeichen (`""` für ein `"`);
  ein Zeilenumbruch in Anführungszeichen gehört zum Wert.
- Eine Spalte `scan` (Groß-/Kleinschreibung egal) wird als Digitalisat-URL gelesen.
- Der CSV-Export enthält nur die Daten, keine Konfiguration und keine Ersetzungsregeln.
- Listen und Objekte (z. B. `[{"id":"Q1792","label":"Gdańsk"}]`) schreibt der CSV-Export als JSON-Text in
  die Zelle. Ein CSV-Import liest sie als Text zurück, nicht als Liste.

## Feldkonventionen

- Das Feld `scan` ist für die Bildvorschau reserviert.
- Für die automatische Vorschau sollte `scan` auf eine direkt ladbare Bild-URL zeigen (`.png`, `.jpg`, `.jpeg`, `.webp`, `.gif`, `.avif`).
- Das über `scanField` benannte Quellfeld ist damit ebenfalls reserviert und sollte nicht zusätzlich in `config.fields` konfiguriert werden.
- Alle übrigen Felder können über die Konfiguration als `normal`, `text`, `integer`, `checkbox`, `candidate`, `wikidata-autosuggest` oder `date` typisiert werden.
- Das globale Config-Feld `itemLabelField` kann auf einen vorhandenen Feldschlüssel zeigen und steuert dann die Item-Beschriftung in Karten-/Listenansicht. Ohne Wert gilt das erste Textfeld (Typ `normal`) in Feldreihenfolge.

## Konfiguration (JSON)

- Beim JSON-Export wird immer das kanonische Format `{ data, config, suspendedItems, replacements }` geschrieben; `config` enthält auch die Viewer-Einstellungen der Datenquelle (`language`, `languageMode`, `primaryColor`, `dataInspectionMode`).
- Im Online-Modus liegen `config` und `replacements` in getrennten Props der Viewer-Settings: `Konfiguration anwenden` schreibt nur `settings`, `Änderungen speichern` nur `replacements`.
- Optional kann `suspendedItems` bereits beim JSON-Import mitgegeben werden (Array von Item-Indizes).
- `config.fields` muss ein Objekt sein, dessen Schlüssel den Feldnamen entsprechen.
- Pro Feld sind folgende Eigenschaften vorgesehen: `type`, `label`, `order`, `placeholder`, `hint`.
- Optional pro Feld: `fieldWidth` mit `33%`, `50%` oder `100%` (Layout im Sidebar-Editor: 3/2/1 Felder pro Zeile).
- Für Nicht-`wikidata-autosuggest`-Felder ist zusätzlich `readOnly` (Boolean) erlaubt.
- Für alle Feldtypen ist optional `hidden` (Boolean) erlaubt: das Feld wird im Editor nicht angezeigt, bleibt aber in Daten und Config (z. B. als `prefillWith`-Quelle).
- Für alle Feldtypen außer `checkbox` und `date` ist optional `prefillWith` (String) erlaubt:
  - muss auf ein vorhandenes Feld in `config.fields` vom Typ `normal` verweisen
  - `wikidata-autosuggest`: der Wert wird beim Öffnen eines Items in die Suche übernommen; die automatische Suche startet nur, wenn im Feld noch keine Entity ausgewählt ist
  - alle anderen Typen: ist das Feld leer, zeigt es den Wert grau und kursiv als Vorschlag; gespeichert wird erst, wenn der Vorschlag mit dem Haken rechts im Feld (oder Enter, im Textfeld Strg+Enter) übernommen oder bearbeitet wird
  - das x rechts im Feld verwirft einen Vorschlag bzw. einen vorbefüllten Wikidata-Suchbegriff (bis zum nächsten Öffnen des Items)
  - ältere Configs mit `autosuggest.prefillWith` werden weiter gelesen und beim Laden nach `prefillWith` verschoben
- Für `wikidata-autosuggest` ist `readOnly` nicht erlaubt; stattdessen ist optional `autosuggest` als pass-through Objekt vorgesehen.
- `date` (Datumsblock) speichert ein Objekt mit drei Texten, genau die Form der gleichnamigen Strapi-Komponente:
  - `{ "date_display": "um 1850", "date_earliest": "1845", "date_latest": "1855" }` – das Datum, wie es angezeigt wird, und der Zeitraum, für den es steht
  - nicht gesetzte Teile sind `null`; ein ganz leerer Block ist `null` (online wird die Komponente damit entfernt)
  - in Strapi müssen die drei Attribute der Komponente Textfelder sein und genau so heißen; das Feld der Collection ist eine nicht wiederholbare Komponente
  - in Listen und als Titel erscheint `date_display`, ohne diesen Wert `date_earliest–date_latest`
  - im CSV steht der Block als JSON-Text; beim Anwenden der Konfiguration wird dieser Text wieder zum Block, jeder andere Text wird zu `date_display`
- Für `candidate` ist zusätzlich ein Objekt `candidate` erforderlich:
  - `candidate.targetField` (Pflicht, String): muss auf ein vorhandenes Feld zeigen, darf nicht auf sich selbst und nicht auf ein weiteres `candidate`-Feld zeigen.
  - erlaubte Zieltypen: `normal`, `text`, `integer`, `checkbox`, `wikidata-autosuggest` (nicht `date`).
  - `candidate.inputType` (optional): `normal` (Default) oder `text`.
  - der Candidate-Wert selbst bleibt ein String-Feld und wird beim Übernehmen in den Zieltyp normalisiert.
  - bei Zieltyp `wikidata-autosuggest` wird der Wert als Such-Query vorbefüllt und die Suche sofort gestartet (ohne Auto-Selektion).
- Optional kann `config.itemLabelField` gesetzt werden (String, muss ein vorhandener Schlüssel in `config.fields` sein).
- Optional kann `config.markAsEditedBasis` gesetzt werden (String, muss ein vorhandener Schlüssel in `config.fields` sein): Items mit nicht-leerem Wert in diesem Feld gelten als bearbeitet, erhalten in der Liste ein Edit-Icon statt der `suspendEditing`-Checkbox und werden ans Listenende sortiert (umschaltbar im Listenkopf).
- Optional kann `config.showOnlyNonEmptyFields` gesetzt werden (Boolean): blendet leere Felder im Sidebar-Editor aus.
- Optional kann `config.hierarchyFields` gesetzt werden (Liste von Feldschlüsseln für hierarchische Navigation, Legacy-Formen bleiben kompatibel). Wirkt online wie offline: eine importierte JSON-Datei mit mindestens zwei Hierarchie-Feldern öffnet direkt in der Hierarchie-Ansicht.
- Optional kann `config.firstLevelStaticList` gesetzt werden (Liste fixer Level-1-Werte, nur relevant zusammen mit `hierarchyFields`). Offline bestimmt sie Reihenfolge und Mindestumfang der Level-1-Boxen; Werte aus den Daten, die nicht in der Liste stehen, werden danach angehängt.
- Optional kann `scanField` in den Online-Settings gesetzt werden (String, Legacy-Form `scan_field`): Feldschlüssel der Strapi-Collection, dessen Wert beim Laden nach `scan` gemappt wird. Default ist `scan`.
- Optional kann `createKeyField` in den Online-Settings gesetzt werden (String): ein Textfeld der Strapi-Collection (am besten `unique`), in das jedes neu angelegte Item einen erzeugten Schlüssel bekommt. Bricht beim Speichern eines neuen Items die Verbindung ab, prüft das nächste Speichern über diesen Schlüssel, ob das Item schon angelegt wurde, statt es doppelt anzulegen. Ohne `createKeyField` meldet die App in diesem Fall nur, dass das Item vielleicht schon existiert.
- Für `wikidata-autosuggest.prioritize` gelten folgende `defs`-Formen:
  - `claimPresence.defs`: Liste aus Objekten `{ propertyId, propertyLabel }` (Legacy-Stringeinträge bleiben kompatibel)
  - `claimValueMatch.defs`: Liste aus Objekten `{ property, value, label }` (`label` dient der Anzeige)
- Optional kann `autosuggest.alsoGetDataFrom` gesetzt werden (Legacy-String `P...` oder Repeater-Liste):
  - als Repeater-Liste: Objekte `{ propertyId, label }` (alternativ kompatibel: `{ property, propertyLabel }`)
  - alle gesetzten Property-IDs müssen gültige Wikidata-Property-IDs sein (z. B. `P31`)
  - beim Auswählen einer Suggestion werden rohe Statement-Daten für jede konfigurierte Property nachgeladen
  - die Daten werden im selektierten Entity-Objekt unter `statementData[PROPERTY_ID]` gespeichert
  - falls `statementData` vorhanden ist, kann es im UI pro selektierter Entity auf- und zugeklappt als JSON angezeigt werden
- Beim Auswählen einer Wikidata-Entity werden Label/Description zweisprachig mitgeführt und gespeichert:
  - `labels: { de: string, en: string }`
  - `descriptions: { de: string, en: string }`
  - die bisherigen Top-Level-Felder `label` und `description` bleiben aus Kompatibilitätsgründen weiterhin erhalten

## Replacements

- Struktur: `replacements[feldschlüssel][suchtext] = ersetzungstext`. Der Schlüssel `allFields` steht für "alle Felder".
- `replacements` muss ein Objekt sein. Die Struktur innerhalb wird derzeit nicht weiter validiert.

### Ablage der Regeln

- **Offline:** Die Regeln kommen aus der importierten JSON-Datei und werden beim JSON-Export wieder geschrieben.
- **Online:** Die Regeln liegen in einem eigenen JSON-Prop `replacements` der Viewer-Settings in Strapi (nicht im `settings`-Objekt; Legacy-Form `settings.replacements` wird beim Lesen noch akzeptiert). Geschrieben werden sie zusammen mit den Item-Änderungen über `Änderungen speichern`. Damit gelten sie zentral für alle Nutzer dieser Strapi-Instanz.
- Beim CSV-Import wird `replacements` geleert, beim Daten-Reset auf den zuletzt geladenen Stand zurückgesetzt.

### Anwendung

- Gesucht wird **literal** (kein Regex), als **Teilzeichenkette** und **case-sensitiv**; ersetzt werden alle
  Vorkommen. Ein leerer Ersetzungstext löscht den Suchtext. Je Feld wirken erst die `allFields`-Regeln, dann
  die feldspezifischen, jeweils in Einfügereihenfolge.
- Betroffen sind nur Felder der Typen `normal` und `text` mit String-Wert, keine sichtbaren Read-only-Felder
  und nicht `scan`, `suspendEditing`, `__onlineMeta`.
- Wann Regeln angewendet werden (nur beim Hinzufügen und mit `Ersetzungen anwenden`, online auf die ganze
  Collection, kein Undo), beschreibt die [Bedienungsanleitung](how-to-use-this-tool.md#ersetzungen-tab-ersetzungen).

## Speichern und Dateinamen

- Exportdateien erhalten den Suffix `-edited`.
- Optional kann ein Timestamp im Dateinamen aktiviert werden (`-edited-YYYY-MM-DD_hh-mm-ss`).

## Bedienung

Die Bedienung (Tabs, Suche, Speichern, Tastatur, `Nur Konfiguration laden`) beschreibt die
[Bedienungsanleitung](how-to-use-this-tool.md).

## Items ableiten (`mappings`)

- Nur online und nur, wenn die Grundkonfiguration `"deriveItems": true` enthält.
- Die Regeln liegen in einem eigenen JSON-Prop `mappings` der Viewer-Settings in Strapi (nicht im `settings`-Objekt): eine Liste mit höchstens einer Regel je Quell-Collection, Aufbau siehe [technische Dokumentation, 12.12](technical-documentation.md#1212-items-ableiten).
- Die Ziel-Collection braucht ein Relationsfeld zur Quell-Collection (`relationField`); beim Anlegen wird es auf das Quell-Item gesetzt.
- Übertragen wird je Zeile die Kopie eines Quellfelds (Text und Zahlen optional mit `prefix`) oder ein fester Wert (`value`); leere Quellwerte werden ausgelassen.
- Komponenten-, JSON- und Blocks-Felder werden als Ganzes kopiert, nur in ein Zielfeld gleicher Struktur (Komponente: dieselbe Komponente, beide wiederholbar oder beide nicht). Bilder und Verknüpfungen innerhalb einer Komponente werden nicht mitkopiert. Details: [technische Dokumentation, 12.12](technical-documentation.md#1212-items-ableiten).
- Bearbeitet werden die Regeln im Tab `Konfiguration` unter `Items ableiten`; `Regel speichern` schreibt sie sofort für alle Nutzer dieser Strapi-Instanz.
