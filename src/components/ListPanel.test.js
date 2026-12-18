// @vitest-environment jsdom
import { shallowMount } from '@vue/test-utils'
import { describe, expect, test } from 'vitest'
import ListPanel from './ListPanel.vue'
import ListItems from './ListItems.vue'

const rawItems = [
  { box: 'A', drawer: '1', name: 'Anna' },
  { box: 'A', drawer: '2', name: 'Berta' },
]
const viewItems = [
  { _index: 0, _uid: 'u0' },
  { _index: 1, _uid: 'u1' },
]
const looksLikeImageUrl = () => false
const hasListImageFailed = () => false

const baseProps = {
  itemLabel: 'Items',
  resultCountLabel: '2',
  searchLabel: 'Suche',
  searchPlaceholder: '…',
  searchQuery: 'ann',
  hasData: true,
  filteredViewItems: viewItems,
  selectedViewItem: viewItems[1],
  rawItems,
  suspendedItemIndices: [1],
  itemCaptionFieldKey: 'name',
  markAsEditedBasisField: 'edited',
  editedItemIconLabel: 'bearbeitet',
  suspendEditingLabel: 'zurückstellen',
  hasScanField: false,
  scanPreviewAlt: 'Scan',
  scanUnavailableLabel: 'kein Scan',
  listEmptyAfterUploadLabel: 'leer',
  noSearchResultsLabel: 'keine Treffer',
  newItemFallbackLabel: 'Neues Item',
  looksLikeImageUrl,
  hasListImageFailed,
  hierarchyUnassignedLabel: 'ohne',
}

// The props every list view passes on unchanged.
const sharedListProps = {
  rawItems,
  asCards: false,
  selectedViewItem: viewItems[1],
  hasData: true,
  suspendedItemIndices: [1],
  itemCaptionFieldKey: 'name',
  markAsEditedBasisField: 'edited',
  editedItemIconLabel: 'bearbeitet',
  suspendEditingLabel: 'zurückstellen',
  scanPreviewAlt: 'Scan',
  scanUnavailableLabel: 'kein Scan',
  newItemFallbackLabel: 'Neues Item',
  looksLikeImageUrl,
  hasListImageFailed,
}

const hierarchyProps = {
  hierarchyFields: ['box', 'drawer'],
  hierarchyLevel1Options: [{ value: 'A', count: 2 }],
  selectedHierarchyLevel1: 'A',
  hasSelectedHierarchyLevel1: true,
}

function mountPanel(props) {
  return shallowMount(ListPanel, { props: { ...baseProps, ...props } })
}

// Every list re-emits the item events of ListItems unchanged.
function expectEventsForwarded(wrapper, list) {
  list.vm.$emit('select-item', 'u0')
  list.vm.$emit('list-image-failed', 'u1')
  list.vm.$emit('toggle-suspend-editing', { uid: 'u0', checked: true })
  expect(wrapper.emitted('select-item')).toEqual([['u0']])
  expect(wrapper.emitted('list-image-failed')).toEqual([['u1']])
  expect(wrapper.emitted('toggle-suspend-editing')).toEqual([[{ uid: 'u0', checked: true }]])
}

describe('ListPanel list views', () => {
  test('flat list: all items, the shared props, reset on a new query', () => {
    const wrapper = mountPanel()
    const lists = wrapper.findAllComponents(ListItems)
    expect(lists).toHaveLength(1)
    expect(lists[0].props()).toMatchObject({
      ...sharedListProps,
      items: viewItems,
      resetKey: 'ann',
      listClass: '',
      resolveItemLocation: null,
    })
    expectEventsForwarded(wrapper, lists[0])
  })

  test('hierarchy group: the group items, the shared props, its own list class', () => {
    const wrapper = mountPanel({ ...hierarchyProps, expandedHierarchyLevel2Values: ['1'] })
    const lists = wrapper.findAllComponents(ListItems)
    expect(lists).toHaveLength(1)
    expect(lists[0].props()).toMatchObject({
      ...sharedListProps,
      items: [viewItems[0]],
      listClass: 'hierarchy-group-items',
      resetKey: '',
      resolveItemLocation: null,
    })
    expectEventsForwarded(wrapper, lists[0])
  })

  test('search results in a hierarchy: all hits with their location', () => {
    const wrapper = mountPanel({ ...hierarchyProps, search: { showResults: true } })
    const lists = wrapper.findAllComponents(ListItems)
    expect(lists).toHaveLength(1)
    const listProps = lists[0].props()
    expect(listProps).toMatchObject({ ...sharedListProps, items: viewItems, resetKey: 'ann', listClass: '' })
    expect(listProps.resolveItemLocation(rawItems[1])).toBe('A / 2')
    expectEventsForwarded(wrapper, lists[0])
  })
})
