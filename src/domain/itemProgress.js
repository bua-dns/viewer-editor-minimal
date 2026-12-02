import { hasNonEmptyValue } from './valueChecks.js'

// Progress counts over all loaded items (not the filtered list), shown in the header.
// `edited` is null when no mark-as-edited basis field is configured: without it there is no edited state.
export function countItemProgress(rawItems, editedBasisField, suspendedIndices) {
  const items = Array.isArray(rawItems) ? rawItems : []
  const basisField = String(editedBasisField || '').trim()
  const edited = basisField
    ? items.filter((item) => hasNonEmptyValue(item?.[basisField])).length
    : null
  const suspended = new Set(suspendedIndices || []).size
  return { total: items.length, edited, suspended }
}
