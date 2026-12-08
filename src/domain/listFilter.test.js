import { describe, expect, it } from 'vitest'
import { collectEditedIndices, filterViewItems } from './listFilter'

const rawItems = [
  { title: 'Oak table', note: 'pine legs' },
  { title: 'Pine chair', note: '' },
  { title: 'Birch shelf', note: 'oak' },
  { title: 'Pine bench', note: 'done' },
]
const viewItems = rawItems.map((item, index) => ({
  _index: index,
  _searchText: Object.values(item).join(' ').toLowerCase(),
}))
const indices = (items) => items.map((item) => item._index)

describe('filterViewItems', () => {
  it('returns all items in list order when nothing filters or reorders', () => {
    const result = filterViewItems({ viewItems, rawItems })
    expect(indices(result)).toEqual([0, 1, 2, 3])
    expect(result).not.toBe(viewItems)
  })

  it('keeps only items that contain every token', () => {
    expect(indices(filterViewItems({ viewItems, rawItems, tokens: ['pine'] }))).toEqual([0, 1, 3])
    expect(indices(filterViewItems({ viewItems, rawItems, tokens: ['pine', 'bench'] }))).toEqual([3])
    expect(filterViewItems({ viewItems, rawItems, tokens: ['maple'] })).toEqual([])
  })

  it('ranks hits in the label field first and keeps list order among equal hits', () => {
    const result = filterViewItems({ viewItems, rawItems, tokens: ['pine'], itemLabelField: 'title' })
    expect(indices(result)).toEqual([1, 3, 0])
  })

  it('moves suspended items, then edited items to the end', () => {
    const result = filterViewItems({
      viewItems,
      rawItems,
      editedIndexSet: new Set([0]),
      suspendedIndexSet: new Set([1]),
    })
    expect(indices(result)).toEqual([2, 3, 1, 0])
  })

  it('puts edited items first and suspended items last when asked', () => {
    const result = filterViewItems({
      viewItems,
      rawItems,
      editedIndexSet: new Set([2]),
      suspendedIndexSet: new Set([0]),
      editedItemsFirst: true,
    })
    expect(indices(result)).toEqual([2, 1, 3, 0])
  })

  it('ranks by label hits inside each priority group', () => {
    const result = filterViewItems({
      viewItems,
      rawItems,
      tokens: ['pine'],
      itemLabelField: 'title',
      editedIndexSet: new Set([1]),
    })
    expect(indices(result)).toEqual([3, 0, 1])
  })

  it('handles a large list without a full sort', () => {
    const many = Array.from({ length: 200000 }, (_, index) => ({ _index: index, _searchText: `item ${index}` }))
    const result = filterViewItems({ viewItems: many, rawItems: [], suspendedIndexSet: new Set([0]) })
    expect(result).toHaveLength(200000)
    expect(result[0]._index).toBe(1)
    expect(result[199999]._index).toBe(0)
  })
})

describe('collectEditedIndices', () => {
  it('collects items with a non-empty basis value', () => {
    expect([...collectEditedIndices(rawItems, 'note')]).toEqual([0, 2, 3])
  })

  it('is empty without a basis field', () => {
    expect(collectEditedIndices(rawItems, '').size).toBe(0)
  })
})
