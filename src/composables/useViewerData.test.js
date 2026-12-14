import { describe, expect, test } from 'vitest'
import { ref } from 'vue'
import { isCreatedItem } from './createdItems'
import { __test, useViewerData } from './useViewerData'
import { useReplacementsStore } from '../stores/useReplacementsStore'

describe('useViewerData helpers', () => {
  test('parseJsonPayload validates top-level array', () => {
    expect(__test.parseJsonPayload('{"a":1}').ok).toBe(false)
    expect(__test.parseJsonPayload('[{"a":1}]').ok).toBe(true)
  })

  test('parseJsonPayload accepts embedded data and config', () => {
    const payload = JSON.stringify({
      data: [{ a: 1 }],
      config: { version: 1, fields: { a: { type: 'normal', label: '', order: 0, placeholder: '' } } },
      ignored: true,
    })
    const result = __test.parseJsonPayload(payload)
    expect(result.ok).toBe(true)
    expect(result.data).toHaveLength(1)
    expect(result.hasConfig).toBe(true)
    expect(result.config?.version).toBe(1)
  })

  test('parseJsonPayload rejects non-array data object', () => {
    const result = __test.parseJsonPayload('{"data":{"a":1}}')
    expect(result.ok).toBe(false)
  })

  test('looksLikeImageUrl detects image links', () => {
    expect(__test.looksLikeImageUrl('https://example.com/a.jpg')).toBe(true)
    expect(__test.looksLikeImageUrl('/sample-card-1.jpg')).toBe(true)
    expect(__test.looksLikeImageUrl('https://example.com/a')).toBe(false)
  })

  test('parseCsvText parses CSV rows and preserves scan column', () => {
    const csv = 'inventory_number,scan,species\nA1,https://example.com/a.jpg,Oak\nB2,https://example.com/b.jpg,Pine'
    const result = __test.parseCsvText(csv)
    expect(result.ok).toBe(true)
    expect(result.data).toHaveLength(2)
    expect(result.data[0].scan).toBe('https://example.com/a.jpg')
    expect(result.data[1].species).toBe('Pine')
  })

  test('splitCsvLine handles quoted commas and escaped quotes', () => {
    const values = __test.splitCsvLine('A1,"Oak, Large","He said ""hi"""')
    expect(values).toEqual(['A1', 'Oak, Large', 'He said "hi"'])
  })

  test('parseCsvText keeps empty values and pads missing trailing columns', () => {
    const csv = 'inventory_number,species,notes\nA1,,\nB2,Pine'
    const result = __test.parseCsvText(csv)

    expect(result.ok).toBe(true)
    expect(result.data).toEqual([
      { inventory_number: 'A1', species: '', notes: '' },
      { inventory_number: 'B2', species: 'Pine', notes: '' },
    ])
  })

  test('parseCsvText rejects rows with more columns than header', () => {
    const csv = 'inventory_number,species\nA1,Oak,EXTRA'

    expect(() => __test.parseCsvText(csv)).toThrow('Zeile 2 hat mehr Spalten als der Header.')
  })

  test('CSV parse-export roundtrip preserves significant whitespace in values', () => {
    const csv = [
      'id,plain,quoted',
      '1,  padded  ,"  padded in quotes  "',
      '2,unquoted with trailing spaces   ,"quoted with trailing spaces   "',
    ].join('\n')

    const parsed = __test.parseCsvText(csv)
    expect(parsed.ok).toBe(true)
    expect(parsed.data[0]).toEqual({
      id: '1',
      plain: '  padded  ',
      quoted: '  padded in quotes  ',
    })
    expect(parsed.data[1]).toEqual({
      id: '2',
      plain: 'unquoted with trailing spaces   ',
      quoted: 'quoted with trailing spaces   ',
    })

    const exported = __test.createCsvTextFromItems(parsed.data)
    const reparsed = __test.parseCsvText(exported)

    expect(reparsed.ok).toBe(true)
    expect(reparsed.data).toEqual(parsed.data)
  })

  test('CSV export-import roundtrip keeps multi-line values in their row (review F1)', () => {
    const items = [
      { titel: 'A', notiz: 'Zeile 1\nZeile 2', ort: 'Bonn' },
      { titel: 'B', notiz: 'mit "Zitat", Komma', ort: 'Koeln' },
    ]
    const reparsed = __test.parseCsvText(__test.createCsvTextFromItems(items))
    expect(reparsed).toEqual({ ok: true, data: items })
  })

  test('parseCsvText reports the physical line of a row after a multi-line cell', () => {
    const csv = 'a,b\n"x\ny",1\nz,2,EXTRA'
    expect(() => __test.parseCsvText(csv)).toThrow('Zeile 4 hat mehr Spalten als der Header.')
  })

  test('createCsvTextFromItems creates csv export text', () => {
    const csv = __test.createCsvTextFromItems([
      { a: 'A', b: 'B' },
      { a: 'A2', b: 'B2' },
    ])
    expect(csv).toContain('a,b')
    expect(csv).toContain('A2,B2')
  })
})

describe('useViewerData flow', () => {
  test('import, search, update and reset', () => {
    const model = useViewerData()
    const source = [
      { inventory_number: 'A1', species: 'Oak', scan: 'https://example.com/a.jpg' },
      { inventory_number: 'B2', species: 'Pine', scan: 'https://example.com/b.jpg' },
    ]

    model.initializeFromJsonArray(source, 'sample.json')
    expect(model.rawItems.value).toHaveLength(2)

    model.searchQuery.value = 'pine'
    expect(model.filteredViewItems.value).toHaveLength(1)

    const pineUid = model.filteredViewItems.value[0]._uid
    model.selectItem(pineUid)
    const updated = model.updateField('species', 'Larch')
    expect(updated).toBe(true)
    expect(model.isDirty.value).toBe(true)
    expect(model.rawItems.value[1].species).toBe('Larch')

    model.resetToImportedSnapshot()
    expect(model.rawItems.value[1].species).toBe('Pine')
    expect(model.isDirty.value).toBe(false)
  })

  test('copied derived values are recorded in the selected item, merged, downloaded and reset', () => {
    const model = useViewerData()
    model.initializeFromJsonArray([{ name: 'Anna' }, { name: 'Berta' }], 'ships.json')
    model.selectItem(model.viewItems.value[0]._uid)

    expect(model.recordCopiedValues('Für Wikidata', { label_de: 'Anna (Schiff)' })).toBe(true)
    expect(model.recordCopiedValues('Für Wikidata', { P31: 'Q1' })).toBe(true)
    expect(model.recordCopiedValues('Für Wikidata', { P31: 'Q1' })).toBe(false)
    expect(model.rawItems.value[0]['Für Wikidata']).toEqual({ label_de: 'Anna (Schiff)', P31: 'Q1' })
    expect(model.isDirty.value).toBe(true)
    expect(model.createExportPayload()[0]['Für Wikidata']).toEqual({ label_de: 'Anna (Schiff)', P31: 'Q1' })
    expect(model.createExportPayload()[1]).toEqual({ name: 'Berta' })

    model.resetToImportedSnapshot()
    expect(model.rawItems.value[0]).toEqual({ name: 'Anna' })
  })

  test('a copy can be undone; the key goes when nothing is left', () => {
    const model = useViewerData()
    model.initializeFromJsonArray([{ name: 'Anna' }], 'ships.json')
    model.selectItem(model.viewItems.value[0]._uid)
    model.recordCopiedValues('Für Wikidata', { label_de: 'A', P31: 'Q1' })

    expect(model.forgetCopiedValues('Für Wikidata', ['P31'])).toBe(true)
    expect(model.rawItems.value[0]['Für Wikidata']).toEqual({ label_de: 'A' })
    expect(model.forgetCopiedValues('Für Wikidata', ['P31'])).toBe(false)
    expect(model.forgetCopiedValues('Für Wikidata', ['label_de'])).toBe(true)
    expect(model.rawItems.value[0]).toEqual({ name: 'Anna' })
  })

  // The image-failure marks in App.vue are kept per uid and never cleared: they rely on this.
  test('replacing the items gives every item a new uid', () => {
    const model = useViewerData()
    model.initializeFromJsonArray([{ a: 1 }, { a: 2 }], 'cards.json')
    const firstUids = model.viewItems.value.map((item) => item._uid)

    model.updateField('a', 3)
    model.resetToImportedSnapshot()
    model.importFromJsonText('[{"a":1},{"a":2}]', 'cards.json')

    const lastUids = model.viewItems.value.map((item) => item._uid)
    expect(lastUids).toHaveLength(2)
    expect(lastUids.filter((uid) => firstUids.includes(uid))).toEqual([])
  })

  test('a file with an invalid embedded config is rejected and leaves the loaded data unchanged', () => {
    const replacementsStore = useReplacementsStore()
    const model = useViewerData()
    const loaded = JSON.stringify({
      data: [{ inventory_number: 'A1' }],
      replacements: { allFields: { foo: 'bar' } },
    })
    expect(model.importFromJsonText(loaded, 'first.json')).toBe(true)
    const replacementsBefore = JSON.stringify(replacementsStore.replacements.value)

    const broken = JSON.stringify({
      data: [{ inventory_number: 'B2' }, { inventory_number: 'C3' }],
      config: { fields: 'not an object' },
      replacements: {},
    })
    const ok = model.importFromJsonText(broken, 'broken.json')

    expect(ok).toBe(false)
    expect(model.errorMessage.value).toContain('config.fields')
    expect(model.rawItems.value).toEqual([{ inventory_number: 'A1' }])
    expect(model.importFileName.value).toBe('first.json')
    expect(model.importedConfig.value).toBeNull()
    expect(JSON.stringify(replacementsStore.replacements.value)).toBe(replacementsBefore)
  })

  test('a broken file keeps the replacement rules of the loaded data', () => {
    const replacementsStore = useReplacementsStore()
    const model = useViewerData()
    model.importFromJsonText(JSON.stringify({ data: [{ a: 'x' }], replacements: { allFields: { x: 'y' } } }), 'a.json')
    const replacementsBefore = JSON.stringify(replacementsStore.replacements.value)

    expect(model.importFromJsonText('{ not json', 'b.json')).toBe(false)
    expect(model.importFromCsvText('a,b\n1,2,3', 'c.csv')).toBe(false)

    expect(JSON.stringify(replacementsStore.replacements.value)).toBe(replacementsBefore)
    expect(model.rawItems.value).toEqual([{ a: 'x' }])
  })

  test('parseJsonPayload accepts suspendedItems array', () => {
    const payload = JSON.stringify({
      data: [{ a: 1 }, { a: 2 }],
      suspendedItems: [1],
    })
    const result = __test.parseJsonPayload(payload)

    expect(result.ok).toBe(true)
    expect(result.suspendedItems).toEqual([1])
  })

  test('parseJsonPayload rejects non-array suspendedItems', () => {
    const payload = JSON.stringify({
      data: [{ a: 1 }],
      suspendedItems: { index: 0 },
    })
    const result = __test.parseJsonPayload(payload)

    expect(result.ok).toBe(false)
  })

  test('only filters for search queries longer than two chars', () => {
    const model = useViewerData()
    model.initializeFromJsonArray([
      { inventory_number: 'A1', species: 'Oak' },
      { inventory_number: 'B2', species: 'Pine' },
    ])

    model.searchQuery.value = 'pi'
    expect(model.filteredViewItems.value).toHaveLength(2)

    model.searchQuery.value = 'pin'
    expect(model.filteredViewItems.value).toHaveLength(1)
    expect(model.rawItems.value[model.filteredViewItems.value[0]._index].species).toBe('Pine')
  })

  test('prioritizes label-field matches while searching all fields', () => {
    const itemLabelField = ref('title')
    const model = useViewerData({ itemLabelField })
    model.initializeFromJsonArray([
      { title: 'Unrelated heading', notes: 'needle appears only in notes' },
      { title: 'Needle in title', notes: 'other content' },
    ])

    model.searchQuery.value = 'needle'
    expect(model.filteredViewItems.value).toHaveLength(2)

    const firstMatch = model.rawItems.value[model.filteredViewItems.value[0]._index]
    expect(firstMatch.title).toBe('Needle in title')
  })

  test('pushes items with non-empty edited-basis field to the end', () => {
    const markAsEditedBasis = ref('edited_note')
    const model = useViewerData({ markAsEditedBasis })
    model.initializeFromJsonArray([
      { inventory_number: 'A1', edited_note: '' },
      { inventory_number: 'B2', edited_note: 'done' },
      { inventory_number: 'C3', edited_note: null },
    ])

    const orderedInventoryNumbers = model.filteredViewItems.value.map(
      (item) => model.rawItems.value[item._index].inventory_number,
    )

    expect(orderedInventoryNumbers).toEqual(['A1', 'C3', 'B2'])
  })

  test('keeps edited-basis sorting in filtered results', () => {
    const markAsEditedBasis = ref('edited_note')
    const model = useViewerData({ markAsEditedBasis })
    model.initializeFromJsonArray([
      { inventory_number: 'A1', species: 'Oak', edited_note: '' },
      { inventory_number: 'B2', species: 'Oak', edited_note: 'done' },
    ])

    model.searchQuery.value = 'oak'

    const orderedInventoryNumbers = model.filteredViewItems.value.map(
      (item) => model.rawItems.value[item._index].inventory_number,
    )

    expect(orderedInventoryNumbers).toEqual(['A1', 'B2'])
  })

  test('supports inverted edited-basis sorting (edited items first)', () => {
    const markAsEditedBasis = ref('edited_note')
    const markAsEditedItemsFirst = ref(true)
    const model = useViewerData({ markAsEditedBasis, markAsEditedItemsFirst })
    model.initializeFromJsonArray([
      { inventory_number: 'A1', edited_note: '' },
      { inventory_number: 'B2', edited_note: 'done' },
      { inventory_number: 'C3', edited_note: null },
    ])

    const orderedInventoryNumbers = model.filteredViewItems.value.map(
      (item) => model.rawItems.value[item._index].inventory_number,
    )

    expect(orderedInventoryNumbers).toEqual(['B2', 'A1', 'C3'])
  })

  test('pushes suspendEditing items to the end', () => {
    const model = useViewerData()
    model.initializeFromJsonArray([
      { inventory_number: 'A1' },
      { inventory_number: 'B2' },
      { inventory_number: 'C3' },
    ], 'sample.json', [1])

    const orderedInventoryNumbers = model.filteredViewItems.value.map(
      (item) => model.rawItems.value[item._index].inventory_number,
    )

    expect(orderedInventoryNumbers).toEqual(['A1', 'C3', 'B2'])
  })

  test('keeps suspendEditing items before edited-end items', () => {
    const markAsEditedBasis = ref('edited_note')
    const model = useViewerData({ markAsEditedBasis })
    model.initializeFromJsonArray([
      { inventory_number: 'A1', edited_note: '' },
      { inventory_number: 'B2', edited_note: '' },
      { inventory_number: 'C3', edited_note: 'done' },
      { inventory_number: 'D4', edited_note: 'done' },
    ], 'sample.json', [1, 3])

    const orderedInventoryNumbers = model.filteredViewItems.value.map(
      (item) => model.rawItems.value[item._index].inventory_number,
    )

    expect(orderedInventoryNumbers).toEqual(['A1', 'B2', 'C3', 'D4'])
  })

  test('updates suspendEditing via uid helper and marks model dirty', () => {
    const model = useViewerData()
    model.initializeFromJsonArray([{ inventory_number: 'A1' }])

    const uid = model.viewItems.value[0]._uid
    const updated = model.toggleSuspendEditingByUid(uid, true)

    expect(updated).toBe(true)
    expect(model.suspendedItemIndices.value).toEqual([0])
    expect(model.isDirty.value).toBe(true)
  })

  test('imports and exports suspended item indices separately from data', () => {
    const model = useViewerData()
    const payload = JSON.stringify({
      data: [{ inventory_number: 'A1' }, { inventory_number: 'B2' }],
      suspendedItems: [1],
    })

    const ok = model.importFromJsonText(payload, 'sample.json')

    expect(ok).toBe(true)
    expect(model.suspendedItemIndices.value).toEqual([1])
    expect(model.rawItems.value[1].suspendEditing).toBeUndefined()
    expect(model.createSuspendedItemsPayload()).toEqual([1])
  })

  test('imports csv data', () => {
    const model = useViewerData()
    const csv = 'inventory_number,scan\nA1,https://example.com/a.jpg'
    const ok = model.importFromCsvText(csv, 'sample.csv')

    expect(ok).toBe(true)
    expect(model.rawItems.value).toHaveLength(1)
    expect(model.rawItems.value[0].scan).toBe('https://example.com/a.jpg')
    expect(model.importFileName.value).toBe('sample.csv')
  })

  test('updates wikidata-autosuggest fields as entity arrays', () => {
    const model = useViewerData()
    model.initializeFromJsonArray([
      {
        inventory_number: 'A1',
        subject: null,
      },
    ])

    model.selectItem(model.viewItems.value[0]._uid)

    const updated = model.updateField(
      'subject',
      [{ id: 'Q42', label: 'Douglas Adams', description: 'English writer' }],
      'wikidata-autosuggest',
    )

    expect(updated).toBe(true)
    expect(model.rawItems.value[0].subject).toEqual([
      { id: 'Q42', label: 'Douglas Adams', description: 'English writer' },
    ])
  })

  test('preserves entity metadata across export-import roundtrip', () => {
    const model = useViewerData()
    const source = [
      {
        inventory_number: 'A1',
        subject: [
          {
            id: 'Q42',
            label: 'Douglas Adams',
            description: 'English writer',
            ranking: { score: 10 },
          },
        ],
      },
    ]

    model.initializeFromJsonArray(source)
    const exportPayload = model.createExportPayload()
    const importResult = model.importFromJsonText(JSON.stringify({ data: exportPayload }), 'roundtrip.json')

    expect(importResult).toBe(true)
    expect(model.rawItems.value[0].subject).toEqual([
      {
        id: 'Q42',
        label: 'Douglas Adams',
        description: 'English writer',
        ranking: { score: 10 },
      },
    ])
  })

  test('appendOnlineDraftItem appends a selectable draft with type defaults and online meta', () => {
    const model = useViewerData()
    model.initializeFromJsonArray([{ inventory_number: 'A1', scan: 'https://example.com/a.jpg' }])

    const nextUid = model.appendOnlineDraftItem({
      fieldConfigs: {
        inventory_number: { type: 'normal', order: 0 },
        year: { type: 'integer', order: 1 },
        reviewed: { type: 'checkbox', order: 2 },
        subject: { type: 'wikidata-autosuggest', order: 3 },
      },
      itemsPath: '/api/items?populate=*',
      includeScan: true,
    })

    expect(model.rawItems.value).toHaveLength(2)
    const draft = model.rawItems.value[1]
    expect(draft.inventory_number).toBe('')
    expect(draft.year).toBeNull()
    expect(draft.reviewed).toBe(false)
    expect(draft.subject).toEqual([])
    expect(draft.scan).toBe('')
    expect(draft.__onlineMeta.isDraft).toBe(true)
    expect(draft.__onlineMeta.draftId).toMatch(/^draft-/)
    expect(draft.__onlineMeta.itemsPath).toBe('/api/items')
    expect(model.isDirty.value).toBe(true)

    const draftViewItem = model.viewItems.value[1]
    expect(draftViewItem._uid).toBe(nextUid)
    expect(draftViewItem._index).toBe(1)

    model.selectItem(nextUid)
    expect(model.selectedRawItem.value).toBe(draft)

    const updated = model.updateField('inventory_number', 'NEW-1', 'normal')
    expect(updated).toBe(true)
    expect(draft.inventory_number).toBe('NEW-1')
  })

  test('appendOnlineDraftItem draft is dropped on reset unless synced into the snapshot', () => {
    const model = useViewerData()
    model.initializeFromJsonArray([{ inventory_number: 'A1' }])

    model.appendOnlineDraftItem({
      fieldConfigs: { inventory_number: { type: 'normal', order: 0 } },
      itemsPath: '/api/items',
    })

    expect(model.rawItems.value).toHaveLength(2)
    expect(model.importSnapshot.value).toHaveLength(1)

    model.resetToImportedSnapshot()
    expect(model.rawItems.value).toHaveLength(1)

    model.appendOnlineDraftItem({
      fieldConfigs: { inventory_number: { type: 'normal', order: 0 } },
      itemsPath: '/api/items',
    })
    expect(model.syncSnapshotItemAtIndex(1)).toBe(true)
    expect(model.importSnapshot.value).toHaveLength(2)

    model.resetToImportedSnapshot()
    expect(model.rawItems.value).toHaveLength(2)
  })

  test('appendLocalItem creates an exportable item without online meta, also without loaded data', () => {
    const model = useViewerData()
    model.initializeFromJsonArray([])

    const nextUid = model.appendLocalItem({
      fieldConfigs: {
        note: { type: 'text', order: 1 },
        title: { type: 'normal', order: 0 },
        year: { type: 'integer', order: 2 },
      },
    })
    model.selectItem(nextUid)

    expect(model.hasData.value).toBe(true)
    expect(model.isDirty.value).toBe(true)
    expect(model.selectedRawItem.value).toEqual({ title: '', note: '', year: null })
    expect(Object.keys(model.createExportPayload()[0])).toEqual(['title', 'note', 'year'])
    expect(isCreatedItem(model.rawItems.value[0])).toBe(true)
  })

  test('reset removes items created without loaded data', () => {
    const model = useViewerData()
    model.initializeFromJsonArray([])
    model.appendLocalItem({ fieldConfigs: { title: { type: 'normal', order: 0 } } })

    expect(model.resetToImportedSnapshot()).toBe(true)

    expect(model.rawItems.value).toHaveLength(0)
    expect(model.isDirty.value).toBe(false)
  })

  test('applyReplacementsToLoadedItems rewrites values, search text and dirty state', () => {
    const model = useViewerData()
    model.initializeFromJsonArray([
      { inventory_number: 'A1', place: 'Gruenberg i. Schl.' },
      { inventory_number: 'A2', place: 'Berlin' },
    ])

    const result = model.applyReplacementsToLoadedItems(
      { allFields: { 'i. Schl.': 'in Schlesien' } },
      { inventory_number: { type: 'normal' }, place: { type: 'normal' } },
    )

    expect(result.changedItemCount).toBe(1)
    expect(result.changedFieldCount).toBe(1)
    expect(result.changes).toEqual([{ index: 0, changedFields: { place: 'Gruenberg in Schlesien' } }])
    expect(model.rawItems.value[0].place).toBe('Gruenberg in Schlesien')
    expect(model.rawItems.value[1].place).toBe('Berlin')
    expect(model.viewItems.value[0]._searchText).toContain('gruenberg in schlesien')
    expect(model.isDirty.value).toBe(true)
  })

  test('applyReplacementsToLoadedItems leaves data untouched without matches', () => {
    const model = useViewerData()
    model.initializeFromJsonArray([{ inventory_number: 'A1', place: 'Berlin' }])

    const result = model.applyReplacementsToLoadedItems(
      { place: { Hamburg: 'Altona' } },
      { place: { type: 'normal' } },
    )

    expect(result.changedItemCount).toBe(0)
    expect(model.rawItems.value[0].place).toBe('Berlin')
    expect(model.isDirty.value).toBe(false)
  })

  test('syncSnapshotItemAtIndex rejects invalid indices', () => {
    const model = useViewerData()
    model.initializeFromJsonArray([{ inventory_number: 'A1' }])

    expect(model.syncSnapshotItemAtIndex(-1)).toBe(false)
    expect(model.syncSnapshotItemAtIndex(5)).toBe(false)
    expect(model.syncSnapshotItemAtIndex('1')).toBe(false)
  })
})

describe('useViewerData: selecting a suspended item', () => {
  function modelWithSuspendedSecondItem() {
    const model = useViewerData()
    model.initializeFromJsonArray([{ a: 1 }, { a: 2 }, { a: 3 }], 'cards.json', [1])
    return { model, uids: model.viewItems.value.map((item) => item._uid) }
  }

  test('resumes it at once', () => {
    const { model, uids } = modelWithSuspendedSecondItem()
    model.selectItem(uids[1])
    expect(model.suspendedItemIndices.value).toEqual([])
    expect(model.isDirty.value).toBe(true)
  })

  test('selecting the already selected item does not resume it', () => {
    const { model, uids } = modelWithSuspendedSecondItem()
    model.selectItem(uids[0])
    model.selectItem(uids[1])
    model.toggleSuspendEditingByUid(uids[1], true)
    model.selectItem(uids[1])
    expect(model.suspendedItemIndices.value).toEqual([1])
  })

  test('other items and clearing the selection leave it suspended', () => {
    const { model, uids } = modelWithSuspendedSecondItem()
    model.selectItem(uids[2])
    model.selectItem(null)
    expect(model.suspendedItemIndices.value).toEqual([1])
    expect(model.isDirty.value).toBe(false)
  })
})

// The filter reads view items without per-item tracking; these pin that it still sees in-place edits.
describe('useViewerData list after in-place changes', () => {
  function loadOakAndPine(options) {
    const model = useViewerData(options)
    model.initializeFromJsonArray([
      { inventory_number: 'A1', species: 'Oak', status: '' },
      { inventory_number: 'B2', species: 'Pine', status: '' },
    ])
    return model
  }

  test('a search finds a field value changed after the list was computed', () => {
    const model = loadOakAndPine()
    model.searchQuery.value = 'larch'
    expect(model.filteredViewItems.value).toHaveLength(0)

    model.selectItem(model.viewItems.value[1]._uid)
    model.updateField('species', 'Larch')

    expect(model.filteredViewItems.value.map((item) => item._index)).toEqual([1])
  })

  test('a search finds a value written by the replacement rules', () => {
    const model = loadOakAndPine()
    model.searchQuery.value = 'quercus'
    expect(model.filteredViewItems.value).toHaveLength(0)

    model.applyReplacementsToLoadedItems({ allFields: { Oak: 'Quercus' } }, { species: { type: 'normal' } })

    expect(model.filteredViewItems.value.map((item) => item._index)).toEqual([0])
  })

  test('filling the edited basis field moves the item to the end and counts it as edited', () => {
    const model = loadOakAndPine({ markAsEditedBasis: ref('status') })
    expect(model.filteredViewItems.value.map((item) => item._index)).toEqual([0, 1])
    expect(model.editedItemIndexSet.value.size).toBe(0)

    model.selectItem(model.viewItems.value[0]._uid)
    model.updateField('status', 'done')

    expect(model.filteredViewItems.value.map((item) => item._index)).toEqual([1, 0])
    expect([...model.editedItemIndexSet.value]).toEqual([0])
  })
})
