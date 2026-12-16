# Bedienungsanleitung Viewer-Editor

Für Menschen, die mit dem Viewer-Editor **arbeiten**: Daten sichten, bearbeiten, speichern. Wie das
Tool innen gebaut ist, steht in der [technischen Dokumentation](technical-documentation.md); welche
Datenformate und Feldnamen erwartet werden, in den [Konventionen](conventions.md). Für die Betreuung eines
Projekts (Projekte anlegen, Strapi-Konfiguration sichern und angleichen) siehe
[Projekte und Strapi verwalten](#projekte-und-strapi-verwalten-admin-skripte).

## Was das Tool macht

Der Viewer-Editor zeigt eine Liste von Objekten (Items) mit ihrem Digitalisat (Scan) und lässt Sie die
Angaben zu jedem Objekt bearbeiten. Die Daten kommen entweder aus einer Datei auf Ihrem Rechner
(**Offline**) oder aus einer Strapi-Datenbank (**Online**). Offline laden Sie das Ergebnis als Datei
herunter, online speichern Sie direkt in die Datenbank.

Die App hat fünf Tabs:

| Tab | Wofür |
|---|---|
| `Editieren` | Liste durchsuchen, Objekt auswählen, Felder bearbeiten |
| `Konfiguration` | festlegen, welche Felder es gibt und wie sie aussehen |
| `Ersetzungen` | Suchen-und-Ersetzen-Regeln für Feldwerte |
| `Einstellungen` | Datenbankverbindung und Darstellung (Sprache, Farbe) |
| `Info` | Kurzanleitung in der App |

## Offline arbeiten: mit einer Datei

1. Oben `Offline` wählen und den Datenmodus `JSON` oder `CSV` passend zu Ihrer Datei.
2. `JSON hochladen` bzw. `CSV hochladen` und die Datei wählen. Zum Ausprobieren gibt es
   `Mit Beispieldaten arbeiten`.
3. Im Tab `Editieren` ein Objekt in der Liste anklicken und rechts die Felder bearbeiten. Felder mit Listen
   oder Objekten (z. B. verlinkte Wikidata-Einträge oder Links) zeigen ihre Einträge als Kästchen mit Link;
   bearbeiten lassen sie sich dort nicht (außer in den Feldtypen `wikidata-autosuggest` und `Datum`).
4. Am Ende `JSON herunterladen` (oder `CSV herunterladen`). Die Datei heißt wie die geladene, mit dem
   Zusatz `-edited`; mit `Dateiname mit Timestamp` kommen Datum und Uhrzeit dazu.

### Andere Dateiformate (Plugins)

Manche Installationen haben zusätzliche Import-Knöpfe neben `JSON hochladen`, z. B.
`Wiki-Tabelle importieren`. Sie kommen aus Plugins, die nur für dieses Projekt eingebaut sind. Je nach
Plugin öffnet der Knopf die Dateiauswahl oder einen Dialog: Text hineinkopieren (bei einer Wiki-Tabelle den
Quelltext aus `Quelltext bearbeiten` der Wiki-Seite) und `Importieren`; `Oder Datei wählen …` liest statt
dessen eine Datei ein. Eine Fehlermeldung (mit Zeilennummer) bleibt im Dialog stehen, der Text bleibt zum
Korrigieren erhalten. Nach so einem Import ist der Datenmodus `JSON`: `JSON herunterladen` liefert sofort
die JSON-Datei; nach dem Umschalten auf `CSV` liefert `CSV herunterladen` dieselben Daten als CSV.
Was ein Plugin genau liest, steht in seiner README im Plugins-Repo.

Ein Plugin kann auch **abgeleitete Werte** liefern. Dann ist der Editierbereich geteilt: links die Felder wie
gewohnt, rechts die abgeleiteten Werte (bei schmalem Fenster darunter), z. B. unter `Für Wikidata` ein
`label_de` „Juffrouw Anna (Schiff, 1760)“ aus Schiffsname und Baujahr. Die Werte ändern sich sofort mit den
Feldern; `Kopieren` legt einen Wert in die Zwischenablage, `Alle kopieren` alle gefüllten Werte des Items
(je Zeile Name und Wert, durch Tab getrennt; in eine Tabelle eingefügt zwei Spalten). Kopierte Werte
zeigen `Kopiert`. **Nur kopierte Werte zählen:** Kopieren legt den Wert im Item ab (z. B. unter
`Für Wikidata`); das ist eine Änderung (`Reset` nimmt sie zurück) und steht im Download, online wird sie
mit `Änderungen speichern` gespeichert (die Collection braucht dafür ein JSON-Feld dieses Namens). Berechnete, aber
nicht kopierte Werte werden nirgends gespeichert. Ändert sich ein Feld danach, zeigt der Wert wieder
`Kopieren`. Ein Klick auf `Kopiert` nimmt die Markierung zurück (z. B. nach einem versehentlichen
`Alle kopieren`); bei `Alle kopieren` für alle Werte des Items. Lehnt der Browser das Kopieren ab (etwa weil
das Fenster nicht im Vordergrund ist), steht `Kopieren fehlgeschlagen` über den Werten und nichts wird als
kopiert markiert. In der Item-Liste tragen Items mit kopierten Werten ein Badge, z. B. `Für Wikidata`; passt eine
Kopie nicht mehr zum aktuellen Wert, steht `Für Wikidata (geändert)` (gestrichelt), der Tooltip zeigt alt
und neu. Steht dort `–`, sagt der Hinweis darunter warum
(z. B. `fehlt: Baujahr`). Kopierte Werte stehen im Download (`JSON herunterladen`, ebenso CSV) je Item unter
einem eigenen Schlüssel, z. B. `"Für Wikidata": { "label_de": "…" }`. Wie die Werte gebildet werden, steht in
der Grundkonfiguration des Projekts (siehe README des Plugins).

Ein Plugin kann auch ein **Exportformat** liefern, z. B. `QuickStatements` hinter `JSON herunterladen` (es
enthält nur Items mit kopierten Werten, und zwar genau die kopierten Werte). Der
Knopf öffnet einen Dialog mit dem Ergebnis für alle geladenen Items: oben, was exportiert und was
übersprungen wurde (mit Item-Nummer und Grund), darunter der Text. `Kopieren` legt ihn in die
Zwischenablage (für QuickStatements: unter https://quickstatements.toolforge.org/ einfügen),
`Herunterladen` speichert ihn als Datei.

**Schon auf Wikidata?** Mit der Einstellung `wikidataLookup` des Plugins `wikidata-values` fragt der Editor
nach jedem Hochladen oder Importieren einer Datei bei Wikidata nach, welche Items es dort schon gibt: Items,
die schon mit Wikidata verknüpft sind (z. B. `Schiffsname` = `Q142450999`), daraufhin, ob das Item noch
existiert; Items mit kopierten Werten über einen Wert, der sie eindeutig macht (z. B. die SDL-ID `P14780`).
Unter der Überschrift der Liste steht `Prüfe auf Wikidata …`, danach `Auf Wikidata gefunden: 3 / 12`
(gefunden / geprüft) oder warum der Abgleich fehlschlug. Gefundene Items tragen in der Liste das Badge
`auf Wikidata`; ein Klick darauf öffnet das Item auf Wikidata in einem neuen Tab. Das Badge `Für Wikidata`
entfällt bei ihnen, auch wenn Werte kopiert wurden, und `QuickStatements` lässt sie aus (der Dialog nennt
sie unter `übersprungen, schon auf Wikidata` mit Q-ID). Läuft der Abgleich beim Export noch oder ist er
fehlgeschlagen, warnt der Dialog oben: dann können schon vorhandene Items im Text stehen. `auf Wikidata (2×)` heißt:
mehrere Wikidata-Items tragen denselben Wert (Dublette; der Tooltip nennt alle Q-IDs). Werte, die erst während
der Arbeit kopiert werden, und Items, die erst dann verknüpft werden, prüft der Editor sofort mit; die Datei muss
dafür nicht neu hochgeladen werden. Gut für den Schritt nach QuickStatements: die heruntergeladene Datei wieder
hochladen und sehen, welche Items angelegt wurden. Frisch angelegte Items findet die Suche über einen Wert wie
die SDL-ID erst nach einigen Minuten (der Wikidata Query Service hinkt hinterher); stehen sie noch als
`Für Wikidata` da, später auf `erneut prüfen` hinter dem Stand des Abgleichs klicken.
Verknüpfte Items erkennt der Abgleich sofort. Die Suche nach der kopierten SDL-ID nutzt Wikidatas
Abfragedienst, der einige Sekunden bis Minuten hinterherhinkt; fehlt ein gerade angelegtes Item, die Datei
später noch einmal hochladen. Der Abgleich ändert die Daten nicht.

**Wichtig:** Offline wird nichts automatisch gespeichert. Schließen oder Neuladen der Seite verwirft
alles, was Sie nicht heruntergeladen haben (der Browser fragt vorher nach).

Was in der Datei landet:

| Export | Enthält |
|---|---|
| JSON | Daten, Feldkonfiguration, Ersetzungsregeln, ausgesetzte Einträge, Viewer-Einstellungen |
| CSV | nur die Daten; Listen und Objekte (z. B. Wikidata-Einträge) als JSON-Text in der Zelle |

Wenn Sie später weiterarbeiten wollen, nehmen Sie JSON: Die Datei bringt beim nächsten Laden ihre
Konfiguration wieder mit.

### Ohne Daten anfangen

- `Neu beginnen` (im JSON-Modus, solange nichts geladen ist) legt Datensätze aus Scan-URLs an: eine
  einzelne URL oder eine Liste (CSV mit Spalte `scan` oder eine URL pro Zeile).
- Oder Sie legen im Tab `Konfiguration` erst die Felder an, `Konfiguration anwenden`, und erzeugen dann
  im Tab `Editieren` mit `Neues Item` Einträge.

## Online arbeiten: mit der Datenbank

1. Einmalig im Tab `Einstellungen` das Verbindungsprofil eintragen (Base URL der Strapi-Instanz und den
   Pfad zum Konfig-Endpunkt; beides erhalten Sie von der Betreuung des Projekts), `Verbindung testen`,
   dann `Profil speichern`. In manchen Installationen ist die Verbindung fest vorgegeben; dann entfällt
   dieser Schritt.
2. Oben `Online` wählen und mit E-Mail bzw. Username und Passwort `Anmelden`. `Escape` schließt den
   Anmeldedialog ohne Anmeldung.
3. Die App lädt die Konfiguration und die Objekte. Bei großen Beständen erscheinen zuerst Kategorien
   (siehe [Kategorien](#kategorien-hierarchie)).
4. Bearbeiten wie offline. Geänderte Objekte werden gezählt (`Ungespeicherte Online-Änderungen in
   Items`).
5. Speichern:
   - `Änderungen speichern` schreibt alle Änderungen und geänderte Ersetzungsregeln in die Datenbank;
     bei mehr als einem Objekt zählt der Knopf dabei mit (`Speichert... 12 / 340`);
   - `Item speichern` im Kopf des Bearbeitungsbereichs speichert nur das gerade offene Objekt.

Die Anmeldung gilt für die Datenbank, bei der Sie sich angemeldet haben. Speichern Sie ein Profil mit einer
anderen Base URL, sind Sie dort nicht angemeldet und melden sich neu an; Ihr Zugang wird nie an eine andere
Adresse geschickt.

`Nur Konfiguration laden (keine Items)` lädt nach der Anmeldung nur die Konfiguration, ohne Objekte;
gedacht für Arbeiten im Tab `Konfiguration`.

Datei-Upload und -Download sind online ausgeblendet; die Daten liegen in der Datenbank.

### Ungespeicherte Änderungen

Abmelden, der Wechsel nach `Offline`, `Nur Konfiguration laden`, ein geändertes Verbindungsprofil und der
Wechsel in eine andere Kategorie würden ungespeicherte Online-Änderungen verwerfen. Die App fragt deshalb
vorher in einem Dialog `Ungespeicherte Änderungen verwerfen?`. Mit *Abbrechen* (oder `Escape`) bleibt
alles, wie es ist; *Änderungen verwerfen* führt die Aktion aus. Speichern Sie im Zweifel vorher.

Nach dem Abmelden oder dem Wechsel nach `Offline` ist die Liste leer: die Objekte aus der Datenbank
werden nicht offline weitergezeigt. Auch die Feldkonfiguration aus der Datenbank wird verworfen; eine
danach geladene Datei ohne eigene Konfiguration beginnt ohne Felder.

### Wenn jemand anderes gleichzeitig arbeitet

Vor dem Schreiben prüft die App jedes Objekt: Hat jemand anderes **dasselbe Feld** seit Ihrem Laden
geändert, wird dieses Objekt nicht geschrieben und die Meldung nennt die Felder (`… changed on the server
since loading`). Ihre Änderungen bleiben erhalten, und der Wert des anderen ist jetzt der Vergleichswert.
Prüfen Sie das Feld und speichern Sie noch einmal, wenn Ihr Wert gelten soll; dann wird bewusst
überschrieben. Änderungen anderer an *anderen* Feldern stören nicht.

### Neue Objekte

`Neues Item` legt ein leeres Objekt an. Es entsteht in der Datenbank erst beim Speichern.

## Im Tab Editieren

- **Suchen:** Das Suchfeld durchsucht alle Felder, ab drei Zeichen.
- **Große Dateien:** Die Liste zeigt zunächst 200 Objekte und lädt beim Scrollen jeweils 200 nach (oder per
  Klick auf `Weitere anzeigen` am Listenende, mit der Zahl der noch fehlenden). Suche, Trefferzahl,
  Vor/Zurück und `Bearbeitet` gelten trotzdem für alle geladenen Objekte. Eine Datei mit rund 200 000
  kleinen Objekten (27 MB) lädt in wenigen Sekunden; `Konfiguration anwenden` braucht dann ebenfalls ein,
  zwei Sekunden. Spürbar langsamer (knapp eine halbe Sekunde je Tastendruck) ist nur das Tippen in das Feld,
  das als `Mark-as-edited Basis` gewählt ist.
- **Blättern:** Mit Vor/Zurück im Bearbeitungsbereich wechseln Sie durch die (gefilterte) Liste.
- **Scan ansehen:** Klick auf das Bild öffnet die Großansicht, dort gibt es `Vollbild`. Steht der Scan
  neben den Feldern, bleibt er beim Scrollen durch die Felder stehen.
- **Breiter bearbeiten:** `Volle Breite` vergrößert den Bearbeitungsbereich. Eine Installation kann
  den Bearbeitungsbereich auch dauerhaft breiter stellen (Grundkonfiguration `"editLayout": "wide-editor"`):
  Die Liste links zeigt dann eine größere Karte statt zwei und die Kategorien in zwei Spalten.
- **Zurückstellen:** `Bearbeitung aussetzen` markiert ein Objekt, um es später zu bearbeiten; es wandert
  in der Liste nach hinten.
- **Bearbeitet-Markierung:** Ist in der Konfiguration ein Feld als `Mark-as-edited Basis` gewählt, gelten
  Objekte mit einem Wert in diesem Feld als bearbeitet und bekommen ein Stift-Symbol. `Bearbeitete
  zuerst` dreht die Sortierung um.
- **Fortschritt im Blick:** Sobald Daten geladen sind, zeigt die Kopfzeile neben dem Titel, wie viele
  Objekte ausgesetzt sind und – wenn eine `Mark-as-edited Basis` gewählt ist – wie viele von allen
  bearbeitet sind (`Bearbeitet 12/240`). Gezählt werden alle geladenen Objekte, nicht nur die Suchtreffer.
- **Vorschläge übernehmen:** Ein Feld mit Vorschlag (aus einem anderen Feld oder einem Kandidat-Feld)
  zeigt den Wert grau; mit dem Haken oder Enter übernehmen, oder einfach selbst tippen.
- **Wikidata-Felder:** Tippen startet die Suche in Wikidata; einen Treffer auswählen.
- `Escape` schließt die Großansicht und hebt die Auswahl auf.

### Kategorien (Hierarchie)

Ist eine Hierarchie konfiguriert, zeigt die Liste zuerst Kästen für die erste Ebene, mit der Anzahl der
Objekte. Ein Klick öffnet die Kategorie; darunter sind die Objekte nach der zweiten Ebene gruppiert und
einklappbar. `Ohne Zuordnung` sammelt Objekte ohne Wert in der ersten Ebene. Vor/Zurück bleibt innerhalb
der gewählten Kategorie.

Die gewählte Kategorie bleibt offen, wenn Sie herunterladen oder Änderungen mit `Reset` verwerfen. Erst
eine neu geladene Datei (auch eine mit demselben Namen), Beispieldaten oder `Neu beginnen` zeigen wieder
die Kästen der ersten Ebene.

Online wird eine Kategorie erst beim Anklicken geladen. Mit dem Schalter `Gesamter Bestand` und `Suchen`
durchsuchen Sie alle Kategorien auf einmal; `Zurück zu den Kategorien` beendet die Trefferansicht. Felder,
die der Server nicht durchsuchen kann, nennt die Zeile `Auf dem Server nicht durchsucht:`. Mehr als 500
Treffer werden nicht geladen; fassen Sie die Suche dann genauer oder wählen Sie eine Kategorie.

## Felder konfigurieren (Tab Konfiguration)

- `Feld hinzufügen`: aus den Daten, online aus dem Datenmodell der Datenbank, oder mit eigenem Namen.
- Je Feld: Typ, Beschriftung, Eingabehinweis, Hinweis, Feldbreite (33 / 50 / 100 %), Reihenfolge per
  Ziehen, ausblenden, schreibgeschützt.
- Typen: `normal` (einzeilig), `Textfeld` (mehrzeilig), `Zahl`, `Ja/Nein`, `Kandidat` (ein Vorschlag, den
  man in ein Ziel-Feld übernimmt), `Wikidata Autosuggest`, `Datum`.
- `Datum` ist ein Datumsblock mit drei Eingaben: `Datum (Anzeige)` – so, wie das Datum gezeigt wird (z. B.
  „um 1850“) –, `frühestens` und `spätestens` für den Zeitraum, für den es steht. In der Liste erscheint die
  Anzeige, ohne sie der Zeitraum. Online passt der Typ zu einer Strapi-Komponente mit den Textfeldern
  `date_display`, `date_earliest` und `date_latest` (ob das passt, zeigt `Datenmodell-Implementierung
  prüfen` im Tab `Einstellungen`); beim Hinzufügen aus dem Datenmodell den Typ `Datum`
  selbst wählen. Details: [Konventionen](conventions.md#konfiguration-json).
- Für die ganze Liste: welches Feld als Titel erscheint, die `Mark-as-edited Basis`, `Nur nicht-leere
  Felder anzeigen`, die Hierarchie-Felder und eine feste Reihenfolge der Kästen der ersten Ebene.
- **Erst `Konfiguration anwenden` wirkt.** Entfernte Felder verschwinden dann auch aus den geladenen
  Daten, neue werden in allen Objekten leer angelegt.
- Online schreibt `Konfiguration anwenden` die Konfiguration sofort in die Datenbank; sie gilt dann für
  alle, die mit dieser Collection arbeiten.
- `Konfiguration herunterladen` speichert nur die Konfiguration als Datei.

## Ersetzungen (Tab Ersetzungen)

Eine Regel ersetzt einen Text durch einen anderen, wörtlich und mit Groß-/Kleinschreibung, entweder in
allen Feldern oder in einem bestimmten Feld. Ein leerer Ersetzungstext löscht den gesuchten Text.

- Eine neue Regel wird beim Hinzufügen sofort angewendet; `Ersetzungen anwenden` wendet alle Regeln
  erneut an. Die Statuszeile sagt, wie viele Objekte und Felder sich geändert haben.
- Berücksichtigt werden nur Felder vom Typ `normal` und `Textfeld`, keine sichtbaren schreibgeschützten.
- Offline wirken die Regeln auf die geladenen Daten und gehen mit dem JSON-Export in die Datei.
- Online wirken sie auf die **ganze Collection** in der Datenbank, nicht nur auf die geöffnete Kategorie,
  und werden mit `Änderungen speichern` geschrieben. Speichern Sie danach, bevor Sie die Kategorie
  wechseln; sonst fragt die App, ob die Änderungen verworfen werden sollen.

## Items ableiten (nur online, wenn eingerichtet)

Aus einem Objekt ein neues, verknüpftes Objekt in einer anderen Collection anlegen, zum Beispiel einen
Beleg aus einem Holzmuster:

1. Objekt auswählen, im Bearbeitungsbereich den Button zum Ableiten klicken (die Beschriftung legt die
   Regel fest, Standard `Item ableiten`).
2. Die Vorschau zeigt, welche Werte übernommen werden. Gibt es ungespeicherte Änderungen, werden sie
   zuerst gespeichert.
3. `Item anlegen`.

Welche Felder übertragen werden, legt die Regel im Tab `Konfiguration` unter `Items ableiten` fest.
`Regel speichern` schreibt sie sofort für alle Nutzer der Datenbank.

## Darstellung (Tab Einstellungen)

Unter `Viewer-Einstellungen` stellen Sie Sprache, Sprachmodus und Primärfarbe für die geöffnete
Datenquelle ein: `Auf Datenquelle anwenden` speichert sie offline in der JSON-Datei, online in der
Datenbank. `Werte der Grundkonfiguration verwenden` nimmt die Vorgaben der Installation zurück.

## Wenn etwas nicht klappt

| Problem | Was tun |
|---|---|
| `Dateityp passt nicht zum gewählten Modus.` | Den Datenmodus (`JSON` / `CSV`) an die Datei anpassen und neu laden. |
| `Bitte zuerst Text einfügen.` | Im Import-Dialog ist das Textfeld leer: Text einfügen oder `Oder Datei wählen …`. |
| `Dateityp passt nicht zum gewählten Import.` | Der Plugin-Import erwartet eine andere Dateiendung (z. B. `.txt` oder `.wiki`); die Datei umbenennen oder den richtigen Knopf nehmen. |
| Fehlermeldung unter der Liste nach dem Laden einer Datei (z. B. `JSON ist ungueltig`, `JSON-Config ist ungueltig: …`) | Die Datei ist kaputt oder ihre eingebettete Konfiguration ungültig. Nichts wurde geladen, Ihr bisheriger Stand ist unverändert. Die Meldung nennt die Stelle; Datei korrigieren oder eine andere wählen. |
| `Für den Online-Modus wird ein gespeichertes Verbindungsprofil benötigt.` | Im Tab `Einstellungen` ein Profil speichern (siehe [Online arbeiten](#online-arbeiten-mit-der-datenbank)). |
| `Anmeldung fehlgeschlagen.` | Zugangsdaten prüfen; ein Konto für den Viewer-Editor vergibt die Betreuung des Projekts. |
| `Online-Konfiguration konnte nicht geladen werden.` | `Verbindung testen` im Tab `Einstellungen`. Schlägt der Test fehl, stimmt die Base URL nicht (die Meldung `did not answer with JSON` heißt: unter der Adresse antwortet nicht Strapi) oder der Server ist nicht erreichbar. |
| `Online-Änderungen konnten nicht gespeichert werden.` | Die Meldung nennt die Objekte. Nichts geht verloren; `Speichern erneut versuchen`. Bei einem Konflikt siehe [gleichzeitig arbeiten](#wenn-jemand-anderes-gleichzeitig-arbeitet). |
| Meldung, ein neues Objekt sei vielleicht schon angelegt (Verbindung abgebrochen) | Erst in der Liste nachsehen, ob es das Objekt gibt, dann erneut speichern, sonst entsteht es doppelt. |
| `Die Regel kennt die Struktur von … nicht.` beim Ableiten | Jemand mit Zugriff auf das Strapi-Datenmodell öffnet die Regel im Tab `Konfiguration` und speichert sie einmal neu. |
| `Die Feldliste stammt aus einem Beispiel-Eintrag und ist möglicherweise unvollständig.` | Ihre Rolle darf das Datenmodell nicht lesen; Felder ggf. mit eigenem Namen hinzufügen oder die Betreuung um die Berechtigung bitten. |
| `… hits - too many to load (limit 500). Please refine the search.` | Die bestandsweite Suche findet zu viel. Weitere Suchwörter ergänzen (alle müssen vorkommen) oder in einer Kategorie suchen. |
| Eine Änderung ist nach dem Neuladen weg | Offline: vor dem Schließen herunterladen. Online: vor dem Schließen speichern. |

## Projekte und Strapi verwalten (Admin-Skripte)

Für die Betreuung eines Projekts, nicht für die tägliche Arbeit. Die Skripte laufen im Terminal in diesem
Repository (Node.js 20.12+ und pnpm, siehe [README](../README.md#voraussetzungen)). Jedes Projekt ist ein
Ordner im Config-Repo, normalerweise `../viewer-editor-projects/<projekt>/`.

| Befehl | Wofür | Schreibt |
|---|---|---|
| `pnpm project:create` | neues Projekt anlegen oder ein bestehendes ersetzen (Menü) | den Projektordner im Config-Repo |
| `pnpm settings:backup <projekt>` bzw. `--all` | die Online-Konfiguration aus Strapi sichern | `<projekt>/settings-backups/` |
| `pnpm items:dump <projekt>` bzw. `--all` | alle Objekte einer Collection als Datei ablegen | `<projekt>/item-dumps/` |
| `pnpm fields:sync` | die Konfiguration eines Felds zwischen zwei Collections prüfen und angleichen (Menü) | nur bei `sync`: die Strapi-Konfiguration, nach Backup und Rückfrage |

`settings:backup`, `items:dump` und `fields:sync check` lesen Strapi nur. `project:create` schreibt nie nach
Strapi und committet nichts im Config-Repo.

**Einstellungen** stehen in der Datei `.env.local` in diesem Repository (wird nicht eingecheckt):

| Variable | Wofür |
|---|---|
| `VIEWER_EDITOR_PROJECTS_DIR` | anderer Ort des Config-Repos als `../viewer-editor-projects` |
| `VIEWER_SETTING_TOKEN` | Strapi-Token (JWT oder API-Token). Fürs Lesen meist unnötig, weil die Konfiguration öffentlich lesbar ist; `fields:sync sync` braucht eines mit Schreibrecht. `fields:sync` sucht es zuerst in `<projekt>/.env.local` bzw. `.env` im Config-Repo. |

### Neues Projekt anlegen

```bash
pnpm project:create
```

Das Menü fragt Schritt für Schritt; Enter übernimmt den Vorschlag, `b` geht zurück, `q` beendet. Zur Wahl
stehen:

| Start | Ergebnis |
|---|---|
| `offline-empty` (Vorschlag) | Projekt ohne Daten und ohne Datenbank |
| `offline-data` | wie oben, mit einer CSV- oder JSON-Datei als Beispieldaten (`Mit Beispieldaten arbeiten` öffnet sie) |
| `online-strapi` | Projekt mit fester Strapi-Verbindung; gefragt werden Base URL, Konfig-Pfad, Collection und `itemsPath` |
| Kopie | Kopie eines bestehenden Projekts mit neuem Namen und Titel |

Vor dem Schreiben zeigt das Menü die Dateien und fragt `[y/N]`. Danach nennt es den Startbefehl
(`pnpm dev --mode <name>`, im Browser `http://localhost:5173/<name>/`) und bietet an, ihn gleich zu starten.
Ohne `--mode` findet der Dev-Server das Projekt nicht (404).

- **Name schon vergeben:** das Menü fragt `Overwrite it?`. Ersetzt wird der Inhalt des Ordners;
  `.env.local`, `settings-backups/`, `item-dumps/` und `_INTERN/` bleiben erhalten.
- **Online-Projekt:** Die Collection-Einstellungen liegen in Strapi, nicht im Projekt. Das Skript legt
  deshalb `strapi-setup/<collection>.json` an; deren Inhalt im Strapi-Admin in das gleichnamige JSON-Feld des
  `viewer-setting` kopieren, speichern und veröffentlichen. Am Ende prüft das Skript lesend, ob Strapi
  antwortet (`ok`/`!!`-Zeilen); ein `!!` macht das Projekt nicht rückgängig.

### Online-Konfiguration sichern und wiederherstellen

```bash
pnpm settings:backup xylothek-index-cards   # ein oder mehrere Projekte
pnpm settings:backup --all                  # alle Projekte mit Grundkonfiguration
```

Ein Speichern im Tab `Konfiguration` überschreibt die Konfiguration in Strapi ohne Versionsstand. Sichern Sie
deshalb vor größeren Änderungen. Das Skript legt je Stand einen Ordner
`<projekt>/settings-backups/<Zeitpunkt der letzten Änderung>/` an, mit einer Datei je Bereich
(`settings.json`, `wording.json`, `mappings.json`, …). Ist der Stand schon gesichert, meldet es `unchanged`.

**Wiederherstellen:** im Strapi-Admin den `viewer-setting` öffnen, den Inhalt von `<bereich>.json` in das
gleichnamige JSON-Feld kopieren, speichern und veröffentlichen.

### Alle Objekte einer Collection ablegen

```bash
pnpm items:dump xylothek-index-cards                                     # Collection aus der Konfiguration
pnpm items:dump xylothek-index-cards --collection /api/collection-items  # andere Collection
pnpm items:dump --all
```

Schreibt `<projekt>/item-dumps/<collection>/<Abrufzeit>/items.json` (die Objekte, wie Strapi sie liefert) und
`_meta.json` (Quelle, Anzahl, Zeitpunkt). Jeder Lauf legt einen neuen Ordner an. Scheitert eine Seite, wird
für dieses Projekt nichts geschrieben. `--page-size` ändert die Seitengröße (Vorgabe 100). Große Collections
brauchen Zeit und Platz (Karteikarten: ~18 000 Objekte, ~20 MB).

### Feldkonfiguration zwischen Collections angleichen

Wenn Items aus einer Collection in eine andere abgeleitet werden, erscheint ein kopiertes Feld im Ziel nur
richtig, wenn es dort dieselbe Struktur und dieselbe Konfiguration hat.

```bash
pnpm fields:sync                                    # Menü: Projekt → Quelle → Ziel → Feld → check oder sync
pnpm fields:sync check xylothek-index-cards --from index_cards --to collection_items --field collectors
pnpm fields:sync sync  xylothek-index-cards --from index_cards --to collection_items --field collectors
```

- `check` vergleicht die Struktur in Strapi und die Feldkonfiguration und listet die Unterschiede.
- `sync` macht die Konfiguration im Ziel gleich der Quelle (die Position im Formular bleibt je Collection).
  Vorher sichert es die Konfiguration wie `settings:backup`, zeigt die Änderung und fragt `[y/N]`; `--yes`
  überspringt die Frage. Scheitert der Strukturvergleich in Strapi, schreibt es nichts.

### Ergebnis und Fehler

| Exit-Code | Bedeutung |
|---|---|
| `0` | alles gut (`fields:sync check`: gleiche Struktur und identische Konfiguration) |
| `1` | ein Projekt ist fehlgeschlagen (die anderen laufen trotzdem) oder kein Projekt angegeben; `fields:sync`: Unterschiede gefunden bzw. nicht geschrieben |
| `2` | `fields:sync`: Aufruf- oder Verbindungsfehler; `project:create`: nicht in einem Terminal gestartet |

| Meldung / Problem | Was tun |
|---|---|
| Hilfetext und Liste der Projekte statt eines Ergebnisses | Projektnamen angeben oder `--all`; der Name ist der Ordnername im Config-Repo. |
| `failed <projekt>: …` | Die Meldung nennt den Grund. Häufig: das Projekt hat keine Grundkonfiguration mit Verbindungsprofil, oder Strapi antwortet nicht (Abbruch nach 30 s). |
| `schema not readable` bei `fields:sync check` | Das Token darf das Strapi-Datenmodell nicht lesen; ein Token mit dieser Berechtigung in `VIEWER_SETTING_TOKEN` eintragen. |
| `Not in a terminal: add --yes to write without asking.` | `fields:sync sync` lief ohne Terminal; im Terminal starten oder `--yes` anhängen. |
