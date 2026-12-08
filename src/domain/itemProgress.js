import { collectEditedIndices } from './listFilter.js'

// Progress counts over all loaded items (not the filtered list), shown in the header.
// `edited` is null when no mark-as-edited basis field is configured: without it there is no edited state.
// Pass `editedIndexSet` when it is already known (useViewerData keeps one), so a large file is not
// scanned twice per change.
export function countItemProgress(rawItems, editedBasisField, suspendedIndices, editedIndexSet = null) {
  const items = Array.isArray(rawItems) ? rawItems : []
  const basisField = String(editedBasisField || '').trim()
  const edited = basisField
    ? (editedIndexSet ?? collectEditedIndices(items, basisField)).size
    : null
  const suspended = new Set(suspendedIndices || []).size
  return { total: items.length, edited, suspended }
}
