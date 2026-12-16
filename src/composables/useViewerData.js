import { computed, ref, toRaw, unref } from 'vue'
import { useReplacementsStore } from '../stores/useReplacementsStore'
import { computeReplacementChanges, countChangedFields } from '../domain/replacementRules'
import { createDefaultValueForFieldType, isStructuredFieldType, normalizeUpdatedFieldValue } from '../fields/fieldRegistry'
import { markItemAsCreated } from './createdItems'
import { collectEditedIndices, filterViewItems } from '../domain/listFilter'
import { tokenizeSearchQuery } from '../domain/searchQuery'
import { parseCsvRecords, splitCsvLine, toCsvCell } from '../domain/csvFormat'
import { isPlainObject } from '../domain/objects'
import { toDisplayText } from '../domain/valueDisplay'
import { validateImportedConfigPayload } from '../domain/userConfigValidation'

function uid() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID()
  }
  return `uid-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function cloneData(data) {
  return JSON.parse(JSON.stringify(data))
}

// Objects and lists (Wikidata items, date blocks) are searched by their readable text; the online
// bookkeeping (`__onlineMeta`) is not content.
function toSearchText(item) {
  return Object.entries(item)
    .filter(([key]) => key !== '__onlineMeta')
    .map(([, value]) => toDisplayText(value).toLowerCase())
    .join(' ')
}

function isEditableSimpleValue(value) {
  return (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    value === null
  )
}

function hasOwn(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key)
}

// An invalid embedded config rejects the whole file, so the import never half-succeeds.
function checkEmbeddedConfig(value) {
  if (!isPlainObject(value)) return 'JSON-Feld "config" muss ein Objekt sein.'
  const validation = validateImportedConfigPayload(value)
  return validation.ok ? '' : validation.error
}

// Optional parts next to `data` in an object payload, checked in this order. `check` returns an
// error text, or '' when the value is fine.
const OPTIONAL_PAYLOAD_PARTS = [
  { key: 'config', check: checkEmbeddedConfig },
  {
    key: 'replacements',
    check: (value) => (isPlainObject(value) ? '' : 'JSON-Feld "replacements" muss ein Objekt sein.'),
  },
  {
    key: 'suspendedItems',
    check: (value) => (Array.isArray(value) ? '' : 'JSON-Feld "suspendedItems" muss ein Array sein.'),
  },
]

function checkDataArray(rawData, hasDataObject) {
  if (!Array.isArray(rawData)) {
    return hasDataObject ? 'JSON-Feld "data" muss ein Array sein.' : 'Top-Level muss ein JSON-Array sein.'
  }
  const invalidIndex = rawData.findIndex((item) => !isPlainObject(item))
  return invalidIndex === -1 ? '' : `Element ${invalidIndex + 1} ist kein Objekt.`
}

/** The optional parts present in `parsed`, or the first error. */
function readOptionalPayloadParts(parsed) {
  const parts = {}
  for (const { key, check } of OPTIONAL_PAYLOAD_PARTS) {
    if (!hasOwn(parsed, key)) continue
    const error = check(parsed[key])
    if (error) return { error }
    parts[key] = parsed[key]
  }
  return { parts }
}

function parseJsonPayload(text) {
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, error: 'JSON ist ungueltig (Parse-Fehler).' }
  }

  const hasDataObject = isPlainObject(parsed) && hasOwn(parsed, 'data')
  const rawData = hasDataObject ? parsed.data : parsed
  const dataError = checkDataArray(rawData, hasDataObject)
  if (dataError) return { ok: false, error: dataError }

  const { parts, error } = hasDataObject ? readOptionalPayloadParts(parsed) : { parts: {} }
  if (error) return { ok: false, error }

  return {
    ok: true,
    data: rawData,
    hasConfig: hasOwn(parts, 'config'),
    config: parts.config ?? null,
    hasReplacements: hasOwn(parts, 'replacements'),
    replacements: parts.replacements ?? null,
    hasSuspendedItems: hasOwn(parts, 'suspendedItems'),
    suspendedItems: parts.suspendedItems ?? [],
  }
}

function parseCsvText(text) {
  const records = parseCsvRecords(text)
  if (!records.length) {
    return { ok: false, error: 'CSV ist leer.' }
  }

  const headers = records[0].cells.map((header) => {
    const trimmed = String(header || '').trim()
    if (trimmed.toLowerCase() === 'scan') return 'scan'
    return trimmed
  })

  if (headers.some((header) => !header)) {
    return { ok: false, error: 'CSV enthaelt leere Spaltennamen.' }
  }

  const duplicateHeader = headers.find((header, index) => headers.indexOf(header) !== index)
  if (duplicateHeader) {
    return { ok: false, error: `CSV-Spaltenname doppelt: ${duplicateHeader}` }
  }

  const data = records.slice(1).map(({ cells, lineNumber }) => {
    if (cells.length > headers.length) {
      throw new Error(`Zeile ${lineNumber} hat mehr Spalten als der Header.`)
    }

    const item = {}
    headers.forEach((header, index) => {
      item[header] = cells[index] ?? ''
    })
    return item
  })

  return { ok: true, data }
}

function looksLikeImageUrl(value) {
  if (typeof value !== 'string') return false
  return /^(?:https?:\/\/|\/).+\.(png|jpe?g|webp|gif|avif)(\?.*)?$/i.test(value.trim())
}

function createCsvTextFromItems(items) {
  if (!Array.isArray(items) || items.length === 0) return ''
  const headers = []
  const seen = new Set()
  items.forEach((item) => {
    Object.keys(item || {}).forEach((key) => {
      if (!seen.has(key)) {
        headers.push(key)
        seen.add(key)
      }
    })
  })

  if (!headers.length) return ''

  const lines = []
  lines.push(headers.map((header) => toCsvCell(header)).join(','))
  items.forEach((item) => {
    lines.push(headers.map((header) => toCsvCell(item?.[header])).join(','))
  })

  return lines.join('\n')
}

function normalizeSuspendedItemIndices(indices, itemCount) {
  if (!Array.isArray(indices)) return []
  const unique = new Set()
  indices.forEach((value) => {
    if (!Number.isInteger(value)) return
    if (value < 0) return
    if (value >= itemCount) return
    unique.add(value)
  })
  return Array.from(unique).sort((a, b) => a - b)
}

export function useViewerData(options = {}) {
  const rawItems = ref([])
  const viewItems = ref([])
  const importSnapshot = ref([])
  const suspendedItemIndices = ref([])
  const suspendedItemIndicesSnapshot = ref([])
  const itemLabelFieldRef = options.itemLabelField
  const markAsEditedBasisRef = options.markAsEditedBasis
  const markAsEditedItemsFirstRef = options.markAsEditedItemsFirst

  const selectedUid = ref(null)
  const searchQuery = ref('')
  const isDirty = ref(false)
  const importFileName = ref('')
  const importedConfig = ref(null)

  const { initializeReplacements, clearReplacements } = useReplacementsStore()

  const errorMessage = ref('')

  const hasData = computed(() => rawItems.value.length > 0)
  const suspendedItemIndexSet = computed(() => new Set(suspendedItemIndices.value))

  const selectedViewItem = computed(() =>
    viewItems.value.find((item) => item._uid === selectedUid.value) || null,
  )

  const selectedRawItem = computed(() => {
    if (!selectedViewItem.value) return null
    return rawItems.value[selectedViewItem.value._index] || null
  })

  // Bumped whenever a view item's `_searchText` changes in place. The filter reads the view items
  // without per-item tracking (cheap for 100 000+ items) and depends on this instead.
  const searchTextRevision = ref(0)

  function refreshSearchText(viewItem, item) {
    viewItem._searchText = toSearchText(item)
    searchTextRevision.value += 1
  }

  // Separate from the filter so a new search query does not read the basis field of every item.
  const editedItemIndexSet = computed(() =>
    collectEditedIndices(rawItems.value, String(unref(markAsEditedBasisRef) || '').trim()),
  )

  const filteredViewItems = computed(() => {
    void searchTextRevision.value
    return filterViewItems({
      viewItems: toRaw(viewItems.value),
      rawItems: rawItems.value,
      tokens: tokenizeSearchQuery(searchQuery.value),
      itemLabelField: String(unref(itemLabelFieldRef) || '').trim(),
      editedIndexSet: editedItemIndexSet.value,
      editedItemsFirst: Boolean(unref(markAsEditedItemsFirstRef)),
      suspendedIndexSet: suspendedItemIndexSet.value,
    })
  })

  function initializeFromJsonArray(items, fileName = '', nextSuspendedItemIndices = []) {
    rawItems.value = cloneData(items)
    importSnapshot.value = cloneData(items)
    suspendedItemIndices.value = normalizeSuspendedItemIndices(nextSuspendedItemIndices, rawItems.value.length)
    suspendedItemIndicesSnapshot.value = cloneData(suspendedItemIndices.value)
    viewItems.value = rawItems.value.map((item, index) => ({
      _uid: uid(),
      _index: index,
      _searchText: toSearchText(item),
    }))

    selectedUid.value = null
    searchQuery.value = ''
    isDirty.value = false
    errorMessage.value = ''
    importFileName.value = fileName
    importedConfig.value = null
  }

  // A rejected file changes nothing but the error message: the loaded data, its config and its
  // replacement rules stay as they were.
  function importFromJsonText(text, fileName = '') {
    const result = parseJsonPayload(text)
    if (!result.ok) {
      errorMessage.value = result.error
      return false
    }
    initializeFromJsonArray(result.data, fileName, result.suspendedItems)
    importedConfig.value = result.hasConfig ? cloneData(result.config) : null
    initializeReplacements(result.replacements)
    return true
  }

  function importFromCsvText(text, fileName = '') {
    let result
    try {
      result = parseCsvText(text)
    } catch (error) {
      errorMessage.value = error.message || 'CSV ist ungueltig.'
      return false
    }

    if (!result.ok) {
      errorMessage.value = result.error
      return false
    }

    initializeFromJsonArray(result.data, fileName)
    importedConfig.value = null
    clearReplacements()
    return true
  }

  // Selecting a suspended item resumes it. Only a new selection counts: the item stays selected
  // after being suspended, so re-selecting it must not resume it.
  function selectItem(uidValue) {
    if (uidValue === selectedUid.value) return
    selectedUid.value = uidValue
    resumeSelectedItemIfSuspended()
  }

  function resumeSelectedItemIfSuspended() {
    const selected = selectedViewItem.value
    if (!selected || !suspendedItemIndices.value.includes(selected._index)) return
    toggleSuspendEditingByUid(selected._uid, false)
  }

  function updateField(key, nextRawValue, configuredType = null) {
    if (!selectedViewItem.value) return false

    const itemIndex = selectedViewItem.value._index
    const item = rawItems.value[itemIndex]
    if (!item || !Object.prototype.hasOwnProperty.call(item, key)) return false

    if (!isStructuredFieldType(configuredType) && !isEditableSimpleValue(item[key])) return false

    const normalization = normalizeUpdatedFieldValue(item[key], nextRawValue, configuredType)
    if (!normalization.ok) return false

    item[key] = normalization.value
    refreshSearchText(selectedViewItem.value, item)
    isDirty.value = true
    return true
  }

  /**
   * Applies the replacement rules to every loaded item. Returns the applied
   * changes so callers can forward them to the online delta pipeline.
   */
  function applyReplacementsToLoadedItems(replacements, fieldConfigs) {
    const changes = computeReplacementChanges(rawItems.value, replacements, fieldConfigs)
    if (!changes.length) {
      return { changes: [], changedItemCount: 0, changedFieldCount: 0 }
    }

    const viewItemsByIndex = new Map(viewItems.value.map((viewItem) => [viewItem._index, viewItem]))

    changes.forEach(({ index, changedFields }) => {
      const item = rawItems.value[index]
      if (!item) return
      Object.entries(changedFields).forEach(([key, value]) => {
        item[key] = value
      })
      const viewItem = viewItemsByIndex.get(index)
      if (viewItem) refreshSearchText(viewItem, item)
    })

    isDirty.value = true
    return {
      changes,
      changedItemCount: changes.length,
      changedFieldCount: countChangedFields(changes),
    }
  }

  function toggleSuspendEditingByUid(uidValue, checked) {
    const targetViewItem = viewItems.value.find((item) => item._uid === uidValue)
    if (!targetViewItem) return false

    const itemIndex = targetViewItem._index
    const normalizedChecked = Boolean(checked)
    const nextSet = new Set(suspendedItemIndices.value)
    if (normalizedChecked) {
      nextSet.add(itemIndex)
    } else {
      nextSet.delete(itemIndex)
    }

    suspendedItemIndices.value = Array.from(nextSet).sort((a, b) => a - b)
    isDirty.value = true
    return true
  }

  function resetToImportedSnapshot() {
    // An empty snapshot is valid when all items were created in this session.
    if (!importSnapshot.value.length && !rawItems.value.length) return false
    const fileName = importFileName.value
    initializeFromJsonArray(cloneData(importSnapshot.value), fileName, cloneData(suspendedItemIndicesSnapshot.value))
    return true
  }

  function createExportPayload() {
    return cloneData(rawItems.value)
  }

  function createCsvExportText() {
    return createCsvTextFromItems(rawItems.value)
  }

  // Values copied in the derived values column (plugins/derivedValues.js) are recorded in the selected
  // item under `key`, merged with those copied before; a change like any other (Reset, download).
  function recordCopiedValues(key, values) {
    const item = selectedViewItem.value ? rawItems.value[selectedViewItem.value._index] : null
    if (!item) return false
    const current = isPlainObject(item[key]) ? item[key] : {}
    const isNew = Object.entries(values).some(([valueKey, value]) => current[valueKey] !== value)
    if (!isNew) return false
    item[key] = { ...current, ...values }
    refreshSearchText(selectedViewItem.value, item)
    isDirty.value = true
    return true
  }

  // Undoes copies on the selected item: drops `valueKeys` from item[key], and the key when it is empty.
  function forgetCopiedValues(key, valueKeys) {
    const item = selectedViewItem.value ? rawItems.value[selectedViewItem.value._index] : null
    if (!item || !isPlainObject(item[key])) return false
    const remaining = Object.fromEntries(Object.entries(item[key]).filter(([valueKey]) => !valueKeys.includes(valueKey)))
    if (Object.keys(remaining).length === Object.keys(item[key]).length) return false
    if (Object.keys(remaining).length) item[key] = remaining
    else delete item[key]
    refreshSearchText(selectedViewItem.value, item)
    isDirty.value = true
    return true
  }

  function createSuspendedItemsPayload() {
    return cloneData(suspendedItemIndices.value)
  }

  function markAsSaved(nextFileName = '') {
    importSnapshot.value = cloneData(rawItems.value)
    suspendedItemIndicesSnapshot.value = cloneData(suspendedItemIndices.value)
    importFileName.value = nextFileName || importFileName.value
    isDirty.value = false
    return true
  }

  // Appends an item with the type defaults of the configured fields and returns its UID.
  function appendNewItem({ fieldConfigs = {}, includeScan = false, onlineMeta = null } = {}) {
    const draftItem = {}
    Object.entries(fieldConfigs)
      .sort((a, b) => (a[1]?.order ?? 0) - (b[1]?.order ?? 0))
      .forEach(([key, config]) => {
        draftItem[key] = createDefaultValueForFieldType(config?.type)
      })

    if (includeScan && !Object.prototype.hasOwnProperty.call(draftItem, 'scan')) {
      draftItem.scan = ''
    }

    if (onlineMeta) {
      draftItem.__onlineMeta = onlineMeta
    }

    rawItems.value = [...rawItems.value, draftItem]
    markItemAsCreated(rawItems.value[rawItems.value.length - 1])
    const nextUid = uid()
    viewItems.value = [
      ...viewItems.value,
      {
        _uid: nextUid,
        _index: rawItems.value.length - 1,
        _searchText: toSearchText(draftItem),
      },
    ]
    isDirty.value = true
    return nextUid
  }

  function appendOnlineDraftItem({ fieldConfigs = {}, itemsPath = '', includeScan = false } = {}) {
    return appendNewItem({
      fieldConfigs,
      includeScan,
      onlineMeta: {
        isDraft: true,
        draftId: `draft-${uid()}`,
        itemsPath: String(itemsPath || '').split('#')[0].split('?')[0],
      },
    })
  }

  // Offline "Neues Item": becomes part of the data and of the next download.
  function appendLocalItem({ fieldConfigs = {}, includeScan = false } = {}) {
    return appendNewItem({ fieldConfigs, includeScan })
  }

  function syncSnapshotItemAtIndex(index) {
    if (!Number.isInteger(index)) return false
    if (index < 0 || index >= rawItems.value.length) return false
    importSnapshot.value[index] = cloneData(rawItems.value[index])
    return true
  }

  return {
    rawItems,
    viewItems,
    importSnapshot,
    suspendedItemIndices,
    selectedUid,
    searchQuery,
    isDirty,
    importFileName,
    importedConfig,
    errorMessage,
    hasData,
    selectedViewItem,
    selectedRawItem,
    filteredViewItems,
    editedItemIndexSet,
    initializeFromJsonArray,
    importFromJsonText,
    importFromCsvText,
    selectItem,
    updateField,
    recordCopiedValues,
    forgetCopiedValues,
    applyReplacementsToLoadedItems,
    toggleSuspendEditingByUid,
    resetToImportedSnapshot,
    createExportPayload,
    createCsvExportText,
    createSuspendedItemsPayload,
    markAsSaved,
    appendOnlineDraftItem,
    appendLocalItem,
    syncSnapshotItemAtIndex,
    isEditableSimpleValue,
    looksLikeImageUrl,
  }
}

export const __test = {
  parseJsonPayload,
  parseCsvText,
  createCsvTextFromItems,
  normalizeSuspendedItemIndices,
  splitCsvLine,
  toSearchText,
  isEditableSimpleValue,
  looksLikeImageUrl,
}
