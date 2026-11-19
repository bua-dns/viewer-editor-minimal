import { beforeEach, describe, expect, test } from 'vitest'
import { useUserConfigStore } from './useUserConfigStore'

// Field config starts empty; the tests add fields the way the Konfiguration tab does.
function initializeWithDataKeys(store, dataKeys) {
  store.initializeUserConfig()
  store.addUserConfigFieldsFromDataKeys(dataKeys)
}

describe('useUserConfigStore autosuggest gui config', () => {
  beforeEach(() => {
    useUserConfigStore().initializeUserConfig()
  })

  test('initializes minimal autosuggest config when switching type', () => {
    const store = useUserConfigStore()
    initializeWithDataKeys(store, ['collector'])

    const updated = store.setFieldType('collector', 'wikidata-autosuggest')

    expect(updated).toBe(true)
    expect(store.userConfigFields.value.collector.type).toBe('wikidata-autosuggest')
    expect(store.userConfigFields.value.collector.autosuggest).toEqual({ minChars: 2, limit: 50 })
  })

  test('preserves unknown autosuggest keys during gui-style updates', () => {
    const store = useUserConfigStore()
    const imported = {
      fields: {
        collector: {
          type: 'wikidata-autosuggest',
          autosuggest: {
            futureOption: {
              foo: 'bar',
            },
            resultLanguage: 'de',
          },
        },
      },
    }

    const applyResult = store.applyImportedConfigPayload(imported)
    expect(applyResult.ok).toBe(true)

    const current = store.userConfigFields.value.collector.autosuggest
    const updated = store.updateFieldAutosuggestConfig('collector', {
      ...current,
      limit: 25,
    })

    expect(updated).toBe(true)

    const payload = store.createUserConfigPayload()
    expect(payload.fields.collector.autosuggest).toEqual({
      futureOption: {
        foo: 'bar',
      },
      resultLanguage: 'de',
      limit: 25,
    })
  })

  test('removes autosuggest when field type changes away', () => {
    const store = useUserConfigStore()
    initializeWithDataKeys(store, ['collector'])
    store.setFieldType('collector', 'wikidata-autosuggest')
    store.updateFieldAutosuggestConfig('collector', { resultLanguage: 'de' })

    const switched = store.setFieldType('collector', 'normal')

    expect(switched).toBe(true)
    expect(store.userConfigFields.value.collector.type).toBe('normal')
    expect(store.userConfigFields.value.collector.autosuggest).toBeUndefined()
    expect(store.userConfigFields.value.collector.readOnly).toBe(false)
  })

  test('drops readOnly when switching to wikidata-autosuggest', () => {
    const store = useUserConfigStore()
    initializeWithDataKeys(store, ['collector'])
    store.userConfigFields.value.collector.readOnly = true

    const switched = store.setFieldType('collector', 'wikidata-autosuggest')

    expect(switched).toBe(true)
    expect(store.userConfigFields.value.collector.readOnly).toBeUndefined()
  })

  test('initializes minimal candidate config when switching type', () => {
    const store = useUserConfigStore()
    initializeWithDataKeys(store, ['title_candidate'])

    const updated = store.setFieldType('title_candidate', 'candidate')

    expect(updated).toBe(true)
    expect(store.userConfigFields.value.title_candidate.type).toBe('candidate')
    expect(store.userConfigFields.value.title_candidate.candidate).toEqual({
      targetField: '',
      inputType: 'normal',
    })
  })

  test('updates candidate config with valid target and input mode', () => {
    const store = useUserConfigStore()
    initializeWithDataKeys(store, ['title', 'title_candidate'])
    store.setFieldType('title_candidate', 'candidate')

    const updated = store.updateFieldCandidateConfig('title_candidate', {
      targetField: 'title',
      inputType: 'text',
    })

    expect(updated).toBe(true)
    expect(store.userConfigFields.value.title_candidate.candidate).toEqual({
      targetField: 'title',
      inputType: 'text',
    })
  })

  test('rejects candidate config when target points to candidate field', () => {
    const store = useUserConfigStore()
    initializeWithDataKeys(store, ['title', 'first_candidate', 'second_candidate'])
    store.setFieldType('first_candidate', 'candidate')
    store.setFieldType('second_candidate', 'candidate')
    store.updateFieldCandidateConfig('first_candidate', {
      targetField: 'title',
      inputType: 'normal',
    })

    const updated = store.updateFieldCandidateConfig('second_candidate', {
      targetField: 'first_candidate',
      inputType: 'normal',
    })

    expect(updated).toBe(false)
  })

  test('persists configured item label field in payload', () => {
    const store = useUserConfigStore()
    initializeWithDataKeys(store, ['inventory_number', 'species'])

    const updated = store.setItemLabelField('species')
    expect(updated).toBe(true)

    store.applyUserConfigToRawItems([{ inventory_number: 'A1', species: 'Oak' }])
    const payload = store.createUserConfigPayload()

    expect(payload.itemLabelField).toBe('species')
  })

  test('clears item label field when configured key is removed', () => {
    const store = useUserConfigStore()
    initializeWithDataKeys(store, ['inventory_number', 'species'])
    store.setItemLabelField('species')

    store.removeUserConfigField('species')

    expect(store.itemLabelField.value).toBe('')
  })

  test('persists markAsEditedBasis in payload', () => {
    const store = useUserConfigStore()
    initializeWithDataKeys(store, ['inventory_number', 'edited_note'])

    const updated = store.setMarkAsEditedBasis('edited_note')
    expect(updated).toBe(true)

    store.applyUserConfigToRawItems([{ inventory_number: 'A1', edited_note: '' }])
    const payload = store.createUserConfigPayload()

    expect(payload.markAsEditedBasis).toBe('edited_note')
  })

  test('clears markAsEditedBasis when configured key is removed', () => {
    const store = useUserConfigStore()
    initializeWithDataKeys(store, ['inventory_number', 'edited_note'])
    store.setMarkAsEditedBasis('edited_note')

    store.removeUserConfigField('edited_note')

    expect(store.markAsEditedBasis.value).toBe('')
  })

  test('persists showOnlyNonEmptyFields in payload', () => {
    const store = useUserConfigStore()
    initializeWithDataKeys(store, ['inventory_number'])

    store.setShowOnlyNonEmptyFields(true)

    const payload = store.createUserConfigPayload()
    expect(payload.showOnlyNonEmptyFields).toBe(true)
  })

  test('persists hierarchy fields and first level static list in payload', () => {
    const store = useUserConfigStore()
    initializeWithDataKeys(store, ['inventory_number'])

    store.addHierarchyField()
    store.updateHierarchyFieldAt(0, ' level_1 ')
    store.addHierarchyField()
    store.updateHierarchyFieldAt(1, 'level_2')
    store.setFirstLevelStaticListFromText('001\n002\n001\n')

    const payload = store.createUserConfigPayload()
    expect(payload.hierarchyFields).toEqual(['level_1', 'level_2'])
    expect(payload.firstLevelStaticList).toEqual(['001', '002'])
  })

  test('imports hierarchy fields and first level static list from config payload', () => {
    const store = useUserConfigStore()
    const imported = {
      fields: {
        label: { type: 'normal' },
      },
      hierarchyFields: [' level_1 ', 'level_2'],
      firstLevelStaticList: ['001', '002', '001', ''],
    }

    const result = store.applyImportedConfigPayload(imported)

    expect(result.ok).toBe(true)
    expect(store.hierarchyFields.value).toEqual(['level_1', 'level_2'])
    expect(store.firstLevelStaticList.value).toEqual(['001', '002'])
  })

  test('keeps hint in payload for normal fields', () => {
    const store = useUserConfigStore()
    initializeWithDataKeys(store, ['species'])
    store.userConfigFields.value.species.hint = 'Use latin species name'
    store.userConfigFields.value.species.fieldWidth = '50%'

    const payload = store.createUserConfigPayload()

    expect(payload.fields.species.hint).toBe('Use latin species name')
    expect(payload.fields.species.fieldWidth).toBe('50%')
  })

  test('keeps hidden in payload, also for wikidata-autosuggest fields', () => {
    const store = useUserConfigStore()
    initializeWithDataKeys(store, ['species', 'subject'])
    store.setFieldType('subject', 'wikidata-autosuggest')
    store.userConfigFields.value.species.hidden = true
    store.userConfigFields.value.subject.hidden = true

    const payload = store.createUserConfigPayload()

    expect(payload.fields.species.hidden).toBe(true)
    expect(payload.fields.subject.hidden).toBe(true)
  })

  test('keeps prefillWith on the field for every type but checkbox', () => {
    const store = useUserConfigStore()
    initializeWithDataKeys(store, ['source', 'title', 'done'])
    store.userConfigFields.value.title.prefillWith = 'source'
    store.userConfigFields.value.done.prefillWith = 'source'
    store.setFieldType('done', 'checkbox')

    const payload = store.createUserConfigPayload()

    expect(payload.fields.title.prefillWith).toBe('source')
    expect(payload.fields.done.prefillWith).toBeUndefined()
  })

  test('moves a legacy autosuggest.prefillWith to the field on import', () => {
    const store = useUserConfigStore()
    store.applyImportedConfigPayload({
      fields: {
        source: { type: 'normal' },
        subject: { type: 'wikidata-autosuggest', autosuggest: { minChars: 2, prefillWith: ' source ' } },
      },
    })

    const payload = store.createUserConfigPayload()

    expect(payload.fields.subject.prefillWith).toBe('source')
    expect(payload.fields.subject.autosuggest).toEqual({ minChars: 2 })
  })

  test('initializes fieldWidth with 100% by default', () => {
    const store = useUserConfigStore()
    initializeWithDataKeys(store, ['species'])

    expect(store.userConfigFields.value.species.fieldWidth).toBe('100%')
  })

  test('starts without fields, whatever keys the data has', () => {
    const store = useUserConfigStore()
    initializeWithDataKeys(store, ['species'])

    store.initializeUserConfig()

    expect(store.userConfigFields.value).toEqual({})
    expect(store.appliedUserConfigFields.value).toEqual({})
    expect(store.hasUnappliedUserConfigChanges.value).toBe(false)
  })

  test('adding data keys skips keys that are already configured', () => {
    const store = useUserConfigStore()
    initializeWithDataKeys(store, ['species'])
    store.userConfigFields.value.species.type = 'text'

    const added = store.addUserConfigFieldsFromDataKeys(['species', 'collector'])

    expect(added).toEqual(['collector'])
    expect(store.userConfigFields.value.species.type).toBe('text')
    expect(store.userConfigFields.value.collector.type).toBe('normal')
    expect(store.userConfigFields.value.collector.order).toBe(1)
    expect(store.hasUnappliedUserConfigChanges.value).toBe(true)
  })

  test('does not include suspendEditing when adding data keys', () => {
    const store = useUserConfigStore()
    initializeWithDataKeys(store, ['inventory_number', 'suspendEditing'])

    expect(Object.keys(store.userConfigFields.value)).toEqual(['inventory_number'])
  })

  test('does not include __onlineMeta when adding data keys', () => {
    const store = useUserConfigStore()
    initializeWithDataKeys(store, ['inventory_number', '__onlineMeta'])

    expect(Object.keys(store.userConfigFields.value)).toEqual(['inventory_number'])
  })

  test('filters suspendEditing from imported config payload', () => {
    const store = useUserConfigStore()
    const imported = {
      fields: {
        inventory_number: { type: 'normal' },
        suspendEditing: { type: 'checkbox' },
      },
      itemLabelField: 'suspendEditing',
    }

    const result = store.applyImportedConfigPayload(imported)

    expect(result.ok).toBe(true)
    expect(Object.keys(store.userConfigFields.value)).toEqual(['inventory_number'])
    expect(store.itemLabelField.value).toBe('')
  })
})

describe('useUserConfigStore: edited items first', () => {
  // Applies `edited_note` as the mark-as-edited basis and switches the list toggle on.
  function storeWithEditedItemsFirst() {
    const store = useUserConfigStore()
    initializeWithDataKeys(store, ['inventory_number', 'edited_note'])
    store.setMarkAsEditedBasis('edited_note')
    store.applyUserConfigToRawItems([])
    store.editedItemsFirst.value = true
    return store
  }

  test('removing the basis field switches it off', () => {
    const store = storeWithEditedItemsFirst()
    store.removeUserConfigField('edited_note')
    expect(store.editedItemsFirst.value).toBe(false)
  })

  test('applying a config without a basis switches it off', () => {
    const store = storeWithEditedItemsFirst()
    store.setMarkAsEditedBasis('')
    store.applyUserConfigToRawItems([])
    expect(store.editedItemsFirst.value).toBe(false)
  })

  test('importing a config without a basis or opening a new data source switches it off', () => {
    const store = storeWithEditedItemsFirst()
    store.applyImportedConfigPayload({ fields: { inventory_number: { type: 'normal' } } })
    expect(store.editedItemsFirst.value).toBe(false)

    const reopened = storeWithEditedItemsFirst()
    reopened.initializeUserConfig()
    expect(reopened.editedItemsFirst.value).toBe(false)
  })

  test('applying a config that keeps a basis leaves it on', () => {
    const store = storeWithEditedItemsFirst()
    store.applyUserConfigToRawItems([])
    store.applyImportedConfigPayload({
      fields: { inventory_number: { type: 'normal' }, edited_note: { type: 'normal' } },
      markAsEditedBasis: 'edited_note',
    })
    expect(store.editedItemsFirst.value).toBe(true)
  })
})
