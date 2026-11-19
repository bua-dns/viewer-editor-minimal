// @vitest-environment jsdom
import { describe, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import ItemSidebar from './ItemSidebar.vue'

const oak = { title: 'Eiche', scan: 'https://img.example.org/oak.jpg' }
const pine = { title: 'Kiefer', scan: 'https://img.example.org/pine.jpg' }

function baseProps(overrides = {}) {
  return {
    selectedRawItem: oak,
    selectedViewItem: { _uid: 'u-oak', _index: 0 },
    navigableCount: 3,
    selectedIndex: 1,
    canGoPrevious: true,
    canGoNext: true,
    isExtended: false,
    hasScanField: true,
    hierarchyFields: [],
    isSuspended: false,
    candidateAutosuggestPrefills: {},
    isEditableSimpleValue: () => true,
    looksLikeImageUrl: (value) => typeof value === 'string' && value.endsWith('.jpg'),
    secondaryItems: { sections: [] },
    derivation: { canDerive: false },
    canSaveItem: false,
    itemHasPendingChanges: false,
    saveItem: vi.fn(async () => true),
    ...overrides,
  }
}

function mountSidebar(overrides) {
  return mount(ItemSidebar, {
    props: baseProps(overrides),
    global: { stubs: { ItemFieldEditor: true, SecondaryItemsSection: true } },
  })
}

describe('ItemSidebar', () => {
  test('shows the position among the navigable items and one field editor column per kind', () => {
    const wrapper = mountSidebar()
    expect(wrapper.find('.scan-nav-index').text().replace(/\s+/g, ' ')).toBe('Scan 2 / 3')
    expect(wrapper.findAll('item-field-editor-stub')).toHaveLength(2)
    expect(wrapper.find('img.scan-preview').attributes('src')).toBe(oak.scan)
  })

  test('hides the navigation when only one item is navigable', () => {
    const wrapper = mountSidebar({ navigableCount: 1, selectedIndex: 0 })
    expect(wrapper.find('.scan-nav-index').exists()).toBe(false)
  })

  test('each head button emits its event', async () => {
    const wrapper = mountSidebar()
    await wrapper.find('button[aria-label="Vorheriges Item"]').trigger('click')
    await wrapper.find('button[aria-label="Naechstes Item"]').trigger('click')
    await wrapper.find('.sidebar-extend-toggle').trigger('click')
    await wrapper.find('.sidebar-close').trigger('click')
    await wrapper.find('img.scan-preview').trigger('click')

    expect(wrapper.emitted('previous')).toHaveLength(1)
    expect(wrapper.emitted('next')).toHaveLength(1)
    expect(wrapper.emitted('toggle-extended')).toHaveLength(1)
    expect(wrapper.emitted('close')).toHaveLength(1)
    expect(wrapper.emitted('open-lightbox')).toEqual([[oak.scan]])
  })

  test('disabled navigation buttons follow canGoPrevious and canGoNext', () => {
    const wrapper = mountSidebar({ canGoPrevious: false, canGoNext: true })
    expect(wrapper.find('button[aria-label="Vorheriges Item"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('button[aria-label="Naechstes Item"]').attributes('disabled')).toBeUndefined()
  })

  test('the suspend checkbox emits the uid and the new state', async () => {
    const wrapper = mountSidebar({ isSuspended: false })
    const checkbox = wrapper.find('#sidebar-suspend-editing')
    checkbox.element.checked = true
    await checkbox.trigger('change')
    expect(wrapper.emitted('toggle-suspend')).toEqual([[{ uid: 'u-oak', checked: true }]])
  })

  test('field changes and accepted candidates are passed on unchanged', async () => {
    const wrapper = mountSidebar()
    const editor = wrapper.findComponent({ name: 'ItemFieldEditor' })
    editor.vm.$emit('field-change', 'title', 'Stieleiche', 'normal')
    editor.vm.$emit('accept-candidate', { targetField: 'title', candidateValue: 'X' })
    expect(wrapper.emitted('field-change')).toEqual([['title', 'Stieleiche', 'normal']])
    expect(wrapper.emitted('accept-candidate')).toEqual([[{ targetField: 'title', candidateValue: 'X' }]])
  })

  // ItemFieldEditor keeps per-item UI state (the raw-data preview) and relies on this remount.
  test('another selected item mounts new field editors', async () => {
    const wrapper = mountSidebar({ hasScanField: false })
    const before = wrapper.findComponent({ name: 'ItemFieldEditor' }).vm
    await wrapper.setProps({ selectedRawItem: pine, selectedViewItem: { _uid: 'u-pine', _index: 1 } })
    expect(wrapper.findComponent({ name: 'ItemFieldEditor' }).vm).not.toBe(before)
  })

  test('a failed scan image shows the fallback until another item is selected', async () => {
    const wrapper = mountSidebar()
    await wrapper.find('img.scan-preview').trigger('error')
    expect(wrapper.find('img.scan-preview').exists()).toBe(false)
    expect(wrapper.find('.scan-fallback').exists()).toBe(true)

    await wrapper.setProps({ selectedRawItem: pine, selectedViewItem: { _uid: 'u-pine', _index: 1 } })
    expect(wrapper.find('img.scan-preview').attributes('src')).toBe(pine.scan)
  })

  test('a failed scan image resets when the scan of the same item changes', async () => {
    const item = { title: 'Eiche', scan: 'https://img.example.org/broken.jpg' }
    const wrapper = mountSidebar({ selectedRawItem: item })
    await wrapper.find('img.scan-preview').trigger('error')
    expect(wrapper.find('img.scan-preview').exists()).toBe(false)

    await wrapper.setProps({ selectedRawItem: { ...item, scan: 'https://img.example.org/fixed.jpg' } })
    expect(wrapper.find('img.scan-preview').attributes('src')).toBe('https://img.example.org/fixed.jpg')
  })

  test('without a scan field there is no scan column', () => {
    const wrapper = mountSidebar({ hasScanField: false })
    expect(wrapper.find('.scan-column').exists()).toBe(false)
    expect(wrapper.findAll('item-field-editor-stub')).toHaveLength(1)
  })

  test('save item calls saveItem once and is disabled while it runs', async () => {
    let finishSave
    const saveItem = vi.fn(() => new Promise((resolve) => { finishSave = resolve }))
    const wrapper = mountSidebar({ canSaveItem: true, itemHasPendingChanges: true, saveItem })
    const button = () => wrapper.find('.sidebar-head-actions button')

    await button().trigger('click')
    expect(saveItem).toHaveBeenCalledWith(oak)
    expect(button().attributes('disabled')).toBeDefined()
    await button().trigger('click')
    expect(saveItem).toHaveBeenCalledTimes(1)

    finishSave(true)
    await flushPromises()
    expect(button().attributes('disabled')).toBeUndefined()
  })

  test('save item is hidden when saving is not possible and disabled without pending changes', () => {
    expect(mountSidebar({ canSaveItem: false }).text()).not.toContain('Save item')
    const wrapper = mountSidebar({ canSaveItem: true, itemHasPendingChanges: false })
    expect(wrapper.find('.sidebar-head-actions button').attributes('disabled')).toBeDefined()
  })
})
