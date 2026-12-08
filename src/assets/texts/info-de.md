# So verwenden Sie das Tool

Diese Anwendung hilft beim Sichten und Bearbeiten von Item-Daten (JSON/CSV), inklusive Scan-Vorschau und konfigurierbarer Felder.

---

## 1) Modus wählen und Daten laden

- Die App kann im **Offline**- oder **Online**-Modus laufen (je nach Konfiguration).
- Im **Offline**-Modus wählen Sie **JSON** oder **CSV** und laden eine passende Datei hoch.
- Solange keine Daten geladen sind, können Sie **Mit Beispieldaten arbeiten** nutzen.
- Im **JSON**-Modus (vor dem Laden von Daten) können Sie mit **Neu beginnen** Datensätze aus Scan-URLs anlegen.
- Ganz ohne Daten: im Tab **Konfiguration** Felder anlegen, **Konfiguration anwenden** und dann im Tab **Editieren** mit **Neues Item** Einträge erzeugen.

---

## 2) Einträge bearbeiten

- Im Tab **Editieren** suchen Sie über alle Felder (ab drei Zeichen).
- Wählen Sie einen Eintrag aus, um ihn rechts zu bearbeiten; **Volle Breite** vergrößert den Bearbeitungsbereich.
- Zeigt `scan` auf ein Bild, sehen Sie Vorschau und Lightbox.
- Mit Vor/Zurück wechseln Sie durch die gefilterte Liste.
- Mit **Bearbeitung aussetzen** können Sie Einträge vorerst zurückstellen.
- Grau angezeigte Vorschläge übernehmen Sie mit dem Haken oder Enter.
- Ist eine **Mark-as-edited Basis** gesetzt, tragen bearbeitete Einträge ein Stift-Symbol.
- Ist eine Hierarchie konfiguriert, zeigt die Liste zuerst **Kategorien**; ein Klick öffnet eine Kategorie, darunter sind die Einträge nach der zweiten Ebene gruppiert. **Ohne Zuordnung** sammelt Einträge ohne Kategorie.

---

## 3) Felder konfigurieren und Ersetzungen pflegen

- Im Tab **Konfiguration** fügen Sie Felder hinzu, entfernen sie, sortieren um und passen Labels/Platzhalter an.
- Feldtypen: **normal**, **Textfeld**, **Zahl**, **Ja/Nein**, **Kandidat** (ein Vorschlag für ein Ziel-Feld), **Wikidata Autosuggest**, **Wikidata-Liste** (zeigt gespeicherte Wikidata-Einträge mit Link an, nicht bearbeitbar).
- Erst **Konfiguration anwenden** wirkt: Die Struktur wird auf alle geladenen Daten angewendet. **Online wird die Konfiguration dabei sofort in die Datenbank geschrieben und gilt für alle**, die mit dieser Collection arbeiten.
- Im Tab **Ersetzungen** definieren Sie Ersetzungsregeln global oder feldspezifisch. Online wirken sie auf die ganze Collection, nicht nur auf die geöffnete Kategorie.

---

## 4) Optional: Datenbank verbinden (Online)

- Im Tab **Einstellungen** pflegen und testen Sie Ihr Strapi-Verbindungsprofil.
- Im **Online**-Modus melden Sie sich an und laden Settings/Items aus Strapi. Kategorien werden erst beim Anklicken geladen; **Gesamter Bestand** durchsucht alle Kategorien auf einmal (höchstens 500 Treffer).
- Lokaler Upload/Download ist im Online-Modus ausgeblendet.
- Mit **Änderungen speichern** senden Sie alle Bearbeitungen (inklusive neuer Entwürfe) an Strapi, mit **Item speichern** nur den geöffneten Eintrag.
- Hat jemand anderes dasselbe Feld inzwischen geändert, wird dieser Eintrag nicht geschrieben; die Meldung nennt das Feld. Prüfen Sie es und speichern Sie erneut.
- Abmelden, der Wechsel nach Offline, eine andere Kategorie oder eine Suche würden ungespeicherte Änderungen verwerfen; die App fragt vorher nach. Nach dem Abmelden ist die Liste leer.
- Wo eingerichtet, legt **Item ableiten** aus einem Eintrag einen neuen, verknüpften Eintrag in einer anderen Collection an.

---

## 5) Sicher speichern

- Im Offline-Modus speichern Sie über **JSON herunterladen** oder **CSV herunterladen**.
- **JSON-Export** enthält Daten, Konfiguration, Ersetzungen, ausgesetzte Einträge und Viewer-Einstellungen.
- **CSV-Export** enthält nur Daten.
- **Reset** stellt nach Rückfrage den letzten Importstand wieder her und verwirft ungespeicherte Änderungen.
- Offline wird nichts automatisch gespeichert: Beim Schließen oder Neuladen fragt der Browser nach, danach ist alles Ungespeicherte verloren.

---

## 6) Darstellung

- Im Tab **Einstellungen** stellen Sie unter **Viewer-Einstellungen** Sprache und Primärfarbe ein. **Auf Datenquelle anwenden** speichert sie offline in der JSON-Datei, online in der Datenbank.
