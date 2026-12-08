// Which view items the list shows, and in which order: the search hits (every token in the item's
// search text), with suspended and edited items moved to the end (or edited items to the front),
// and hits in the item label before others. Written for 100 000+ items: no comparison sort over
// the whole list, and no per-item work when nothing filters or reorders.
import { hasNonEmptyValue } from './valueChecks'

const PRIORITY_COUNT = 3

/**
 * @param {object} options
 * @param {Array<{_index: number, _searchText: string}>} options.viewItems
 * @param {Array<object>} [options.rawItems]           the data items, by `_index` (for the label score)
 * @param {string[]} [options.tokens]                   lowercased search tokens; empty = no filter
 * @param {string} [options.itemLabelField]             hits in this field rank first
 * @param {Set<number>} [options.editedIndexSet]        indices of edited items (see `collectEditedIndices`)
 * @param {boolean} [options.editedItemsFirst]
 * @param {Set<number>} [options.suspendedIndexSet]
 * @returns {Array} the matching view items, sorted
 */
export function filterViewItems({
  viewItems,
  rawItems = [],
  tokens = [],
  itemLabelField = '',
  editedIndexSet = new Set(),
  editedItemsFirst = false,
  suspendedIndexSet = new Set(),
}) {
  if (keepsListOrder({ tokens, editedIndexSet, suspendedIndexSet })) return viewItems.slice()

  const priorityOf = (item) => sortPriority({
    isEdited: editedIndexSet.has(item._index),
    isSuspended: suspendedIndexSet.has(item._index),
    editedItemsFirst,
  })
  const buckets = Array.from({ length: PRIORITY_COUNT }, () => [])
  viewItems.forEach((item) => {
    if (matchesAllTokens(item._searchText, tokens)) buckets[priorityOf(item)].push(item)
  })

  if (tokens.length && itemLabelField) {
    const scoreOf = (item) => labelMatchScore(rawItems[item._index], itemLabelField, tokens)
    buckets.forEach((bucket, priority) => { buckets[priority] = sortByLabelScore(bucket, scoreOf) })
  }
  return buckets.flat()
}

/** Indices of the items with a non-empty value in `editedBasisField`. */
export function collectEditedIndices(rawItems, editedBasisField) {
  const indices = new Set()
  if (!editedBasisField) return indices
  rawItems.forEach((item, index) => {
    if (hasNonEmptyValue(item?.[editedBasisField])) indices.add(index)
  })
  return indices
}

// Nothing filters and nothing moves: the list can be returned as it is, without per-item work.
function keepsListOrder({ tokens, editedIndexSet, suspendedIndexSet }) {
  const reorders = editedIndexSet.size > 0 || suspendedIndexSet.size > 0
  return tokens.length === 0 && !reorders
}

function matchesAllTokens(searchText, tokens) {
  return tokens.every((token) => searchText.includes(token))
}

function sortPriority({ isEdited, isSuspended, editedItemsFirst }) {
  if (editedItemsFirst) {
    if (isSuspended) return 2
    return isEdited ? 0 : 1
  }
  if (isEdited) return 2
  return isSuspended ? 1 : 0
}

function labelMatchScore(rawItem, itemLabelField, tokens) {
  const labelText = String(rawItem?.[itemLabelField] ?? '').toLowerCase()
  return tokens.reduce((score, token) => (labelText.includes(token) ? score + 1 : score), 0)
}

// Higher score first; equal scores keep their list order (Array.prototype.sort is stable).
function sortByLabelScore(items, scoreOf) {
  return items
    .map((item) => ({ item, score: scoreOf(item) }))
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item)
}
