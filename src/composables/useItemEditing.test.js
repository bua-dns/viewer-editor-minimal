import { describe, expect, test, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { useItemEditing } from './useItemEditing'
import { useViewerData } from './useViewerData'

const woods = [
  { title: 'Eiche', scan: '' },
  { title: 'Kiefer', scan: '' },
  { title: 'Linde', scan: '' },
]

function createHarness({ online = false, items = woods, fieldConfigs = { title: { type: 'normal' } }, activeItemsPath = '/api/items' } = {}) {
  const model = useViewerData()
  model.initializeFromJsonArray(items, 'woods.json')
  const deps = {
    rawItems: model.rawItems,
    importSnapshot: model.importSnapshot,
    selectedViewItem: model.selectedViewItem,
    suspendedItemIndices: model.suspendedItemIndices,
    searchQuery: model.searchQuery,
    updateField: model.updateField,
    recordCopiedValues: model.recordCopiedValues,
    forgetCopiedValues: model.forgetCopiedValues,
    selectItem: model.selectItem,
    toggleSuspendEditingByUid: model.toggleSuspendEditingByUid,
    appendOnlineDraftItem: model.appendOnlineDraftItem,
    appendLocalItem: model.appendLocalItem,
    navigableViewItems: model.filteredViewItems,
    isOnlineSession: ref(online),
    appMode: ref(online ? 'online' : 'offline'),
    activeItemsPath: ref(activeItemsPath),
    appliedUserConfigFields: ref(fieldConfigs),
    trackOnlineFieldChange: vi.fn(),
    trackOnlineDraftCreate: vi.fn(),
  }
  return { model, deps, editing: useItemEditing(deps) }
}

function uidOf(model, title) {
  return model.filteredViewItems.value.find((item) => model.rawItems.value[item._index].title === title)._uid
}

function selectedTitle(model) {
  return model.selectedRawItem.value?.title ?? null
}

// Selects `selected`, then suspends `suspended` the way the sidebar or a card checkbox does.
async function selectThenSuspend(selected, suspended) {
  const harness = createHarness()
  const { model, editing } = harness
  model.selectItem(uidOf(model, selected))
  await nextTick()
  editing.onSuspendEditingToggle({ uid: uidOf(model, suspended), checked: true })
  await nextTick()
  return harness
}

describe('useItemEditing: suspending (DEBT-08)', () => {
  test('suspending the selected item moves on to the next navigable one', async () => {
    const { model } = await selectThenSuspend('Eiche', 'Eiche')

    expect(selectedTitle(model)).toBe('Kiefer')
    expect(model.suspendedItemIndices.value).toEqual([0])
  })

  test('suspending the last navigable item keeps it selected and suspended', async () => {
    const { model, editing } = await selectThenSuspend('Linde', 'Linde')

    expect(selectedTitle(model)).toBe('Linde')
    expect(editing.isSelectedItemSuspended.value).toBe(true)
  })

  test('suspending another item than the selected one does not move the selection', async () => {
    const { model } = await selectThenSuspend('Eiche', 'Linde')

    expect(selectedTitle(model)).toBe('Eiche')
    expect(model.suspendedItemIndices.value).toEqual([2])
  })

  test('selecting a suspended item resumes it', async () => {
    const { model, editing } = createHarness()
    editing.onSuspendEditingToggle({ uid: uidOf(model, 'Kiefer'), checked: true })
    await nextTick()

    model.selectItem(uidOf(model, 'Kiefer'))
    await nextTick()

    expect(model.suspendedItemIndices.value).toEqual([])
    expect(editing.isSelectedItemSuspended.value).toBe(false)
  })
})

describe('useItemEditing: field changes', () => {
  test('offline a change is written but not tracked as an online delta', async () => {
    const { model, deps, editing } = createHarness()
    model.selectItem(uidOf(model, 'Kiefer'))
    editing.onFieldChange('title', 'Waldkiefer', 'normal')

    expect(model.rawItems.value[1].title).toBe('Waldkiefer')
    expect(deps.trackOnlineFieldChange).not.toHaveBeenCalled()
  })

  test('online a change is tracked against the loaded state', async () => {
    const { model, deps, editing } = createHarness({ online: true })
    model.selectItem(uidOf(model, 'Kiefer'))
    editing.onFieldChange('title', 'Waldkiefer', 'normal')

    expect(deps.trackOnlineFieldChange).toHaveBeenCalledWith({
      item: model.rawItems.value[1],
      snapshotItem: model.importSnapshot.value[1],
      key: 'title',
      nextValue: 'Waldkiefer',
    })
  })

  test('without a selected item nothing is written or tracked', async () => {
    const { model, deps, editing } = createHarness({ online: true })
    editing.onFieldChange('title', 'Waldkiefer', 'normal')
    expect(model.rawItems.value.map((item) => item.title)).toEqual(['Eiche', 'Kiefer', 'Linde'])
    expect(deps.trackOnlineFieldChange).not.toHaveBeenCalled()
  })

  test('online a draft is tracked against an empty snapshot', async () => {
    const { model, deps, editing } = createHarness({ online: true })
    editing.onCreateItem()
    editing.onFieldChange('title', 'Ulme', 'normal')

    const draft = model.rawItems.value[model.rawItems.value.length - 1]
    expect(deps.trackOnlineFieldChange).toHaveBeenCalledWith(
      expect.objectContaining({ item: draft, snapshotItem: {}, key: 'title', nextValue: 'Ulme' }),
    )
  })
})

describe('useItemEditing: copied derived values (review F1)', () => {
  const EXPORT_KEY = 'Für Wikidata'

  test('offline a copy is recorded in the item but not tracked', () => {
    const { model, deps, editing } = createHarness()
    model.selectItem(uidOf(model, 'Kiefer'))
    editing.onRecordCopied(EXPORT_KEY, { label_de: 'Kiefer' })

    expect(model.rawItems.value[1][EXPORT_KEY]).toEqual({ label_de: 'Kiefer' })
    expect(deps.trackOnlineFieldChange).not.toHaveBeenCalled()
  })

  test('online a copy is tracked like a field change, so the save sends it', () => {
    const { model, deps, editing } = createHarness({ online: true })
    model.selectItem(uidOf(model, 'Kiefer'))
    editing.onRecordCopied(EXPORT_KEY, { label_de: 'Kiefer' })

    expect(deps.trackOnlineFieldChange).toHaveBeenCalledWith({
      item: model.rawItems.value[1],
      snapshotItem: model.importSnapshot.value[1],
      key: EXPORT_KEY,
      nextValue: { label_de: 'Kiefer' },
    })
  })

  test('forgetting the last copy sends null when the server has copies, nothing new otherwise', () => {
    const items = [{ title: 'Eiche', scan: '', [EXPORT_KEY]: { label_de: 'Eiche' } }, { title: 'Kiefer', scan: '' }]
    const { model, deps, editing } = createHarness({ online: true, items })

    model.selectItem(uidOf(model, 'Eiche'))
    editing.onForgetCopied(EXPORT_KEY, ['label_de'])
    expect(deps.trackOnlineFieldChange).toHaveBeenLastCalledWith(expect.objectContaining({ key: EXPORT_KEY, nextValue: null }))

    model.selectItem(uidOf(model, 'Kiefer'))
    editing.onRecordCopied(EXPORT_KEY, { label_de: 'Kiefer' })
    editing.onForgetCopied(EXPORT_KEY, ['label_de'])
    expect(deps.trackOnlineFieldChange).toHaveBeenLastCalledWith(expect.objectContaining({ key: EXPORT_KEY, nextValue: undefined }))
  })

  test('a copy that changes nothing is not tracked', () => {
    const items = [{ title: 'Eiche', scan: '', [EXPORT_KEY]: { label_de: 'Eiche' } }]
    const { model, deps, editing } = createHarness({ online: true, items })
    model.selectItem(uidOf(model, 'Eiche'))
    editing.onRecordCopied(EXPORT_KEY, { label_de: 'Eiche' })

    expect(deps.trackOnlineFieldChange).not.toHaveBeenCalled()
  })
})

describe('useItemEditing: creating items', () => {
  test('offline it needs an applied field config and works without loaded data', async () => {
    const { model, deps, editing } = createHarness({ items: [] })
    expect(editing.canCreateItem.value).toBe(true)
    model.searchQuery.value = 'zzz'

    editing.onCreateItem()

    expect(model.rawItems.value).toHaveLength(1)
    expect(model.rawItems.value[0]).toHaveProperty('title')
    expect(model.searchQuery.value).toBe('')
    expect(model.selectedRawItem.value).toBe(model.rawItems.value[0])
    expect(deps.trackOnlineDraftCreate).not.toHaveBeenCalled()
  })

  test('offline without an applied field config nothing is created', () => {
    const { model, editing } = createHarness({ items: [], fieldConfigs: {} })
    expect(editing.canCreateItem.value).toBe(false)
    editing.onCreateItem()
    expect(model.rawItems.value).toHaveLength(0)
  })

  test('online it creates a draft with the applied field config only and tracks it', () => {
    const { model, deps, editing } = createHarness({ online: true, items: [{ title: 'Eiche', extra: 'x' }] })
    editing.onCreateItem()

    const draft = model.rawItems.value[1]
    expect(draft.__onlineMeta).toMatchObject({ isDraft: true, itemsPath: '/api/items' })
    expect(draft).toHaveProperty('title')
    expect(draft).not.toHaveProperty('extra')
    expect(deps.trackOnlineDraftCreate).toHaveBeenCalledWith({ item: draft })
    expect(model.selectedRawItem.value).toBe(draft)
  })

  test('online without an items path nothing is created', () => {
    const { model, editing } = createHarness({ online: true, activeItemsPath: '' })
    expect(editing.canCreateItem.value).toBe(false)
    editing.onCreateItem()
    expect(model.rawItems.value).toHaveLength(3)
  })
})

describe('useItemEditing: candidates and field keys', () => {
  test('an autosuggest target is prefilled instead of written; a new selection clears the prefills', async () => {
    const { model, editing } = createHarness()
    model.selectItem(uidOf(model, 'Eiche'))
    await nextTick()

    editing.onAcceptCandidate({ targetField: ' place ', candidateValue: ' Berlin ', targetConfiguredType: 'wikidata-autosuggest' })

    expect(editing.candidateAutosuggestPrefills.value).toEqual({ place: { value: 'Berlin', token: 1 } })
    expect(model.rawItems.value[0]).not.toHaveProperty('place')

    model.selectItem(uidOf(model, 'Kiefer'))
    await nextTick()
    expect(editing.candidateAutosuggestPrefills.value).toEqual({})
  })

  test('a normal target is written like a field change', async () => {
    const { model, editing } = createHarness()
    model.selectItem(uidOf(model, 'Eiche'))
    editing.onAcceptCandidate({ targetField: 'title', candidateValue: 'Stieleiche', targetConfiguredType: 'normal' })
    expect(model.rawItems.value[0].title).toBe('Stieleiche')
  })

  test('a candidate without a target field is ignored', () => {
    const { model, editing } = createHarness()
    model.selectItem(uidOf(model, 'Eiche'))
    editing.onAcceptCandidate({ targetField: '  ', candidateValue: 'x' })
    expect(model.rawItems.value[0].title).toBe('Eiche')
  })

  test('the data field keys skip scan, suspendEditing and the online metadata', () => {
    const { editing } = createHarness({
      items: [{ title: 'Eiche', scan: '', suspendEditing: true, __onlineMeta: {} }, { note: 'x' }],
    })
    expect(editing.availableFieldKeys.value).toEqual(['title', 'note'])
    expect(editing.hasScanField.value).toBe(true)
  })
})
