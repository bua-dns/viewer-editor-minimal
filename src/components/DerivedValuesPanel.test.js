// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { describe, expect, test, vi } from 'vitest'
import { reactive, nextTick } from 'vue'
import DerivedValuesPanel from './DerivedValuesPanel.vue'

vi.mock('../services/clipboard', () => ({ copyText: vi.fn(async () => {}) }))
const { copyText } = await import('../services/clipboard')

const provider = {
  id: 'labels',
  titleKey: '',
  titleFallback: 'Für Wikidata',
  derive: (item) => [
    { key: 'label_de', value: item.name ? `${item.name} (Schiff)` : '', hint: item.name ? '' : 'fehlt: name' },
  ],
}

describe('DerivedValuesPanel', () => {
  test('shows the derived values, follows field changes and copies a value', async () => {
    const item = reactive({ name: 'Anna' })
    const wrapper = mount(DerivedValuesPanel, { props: { item, providers: [provider] } })

    expect(wrapper.find('.derived-values-title').text()).toBe('Für Wikidata')
    expect(wrapper.find('.derived-value-text').text()).toBe('Anna (Schiff)')

    await wrapper.find('.derived-value-copy').trigger('click')
    expect(copyText).toHaveBeenCalledWith('Anna (Schiff)')
    await nextTick()
    expect(wrapper.find('.derived-value-copy').text()).toBe('Kopiert')

    // "Kopiert" stays while the value is unchanged …
    await new Promise((resolve) => setTimeout(resolve, 1700))
    expect(wrapper.find('.derived-value-copy').text()).toBe('Kopiert')
    // … and goes when it changes.
    item.name = 'Berta'
    await nextTick()
    expect(wrapper.find('.derived-value-copy').text()).toBe('Kopieren')

    item.name = ''
    await nextTick()
    expect(wrapper.find('.derived-value-text').text()).toBe('–')
    expect(wrapper.find('.derived-value-copy').exists()).toBe(false)
    expect(wrapper.find('.derived-value-hint').text()).toBe('fehlt: name')
  })

  test('"Alle kopieren" copies the filled values as key<TAB>value lines', async () => {
    const twoValues = {
      ...provider,
      derive: () => [{ key: 'label_de', value: 'Anna (Schiff)' }, { key: 'P31', value: '' }, { key: 'P14780', value: '908369.01' }],
    }
    const wrapper = mount(DerivedValuesPanel, { props: { item: {}, providers: [twoValues] } })
    await wrapper.find('.derived-values-copy-all').trigger('click')
    expect(copyText).toHaveBeenLastCalledWith('label_de\tAnna (Schiff)\nP14780\t908369.01')
    await nextTick()
    expect(wrapper.find('.derived-values-copy-all').text()).toBe('Kopiert')
    // Every copied value shows it too; the empty one has no button.
    expect(wrapper.findAll('.derived-value-copy').map((button) => button.text())).toEqual(['Kopiert', 'Kopiert'])
  })

  test('another item starts without "Kopiert"', async () => {
    const wrapper = mount(DerivedValuesPanel, { props: { item: { name: 'Anna' }, providers: [provider] } })
    await wrapper.find('.derived-value-copy').trigger('click')
    await nextTick()
    expect(wrapper.find('.derived-value-copy').text()).toBe('Kopiert')
    await wrapper.setProps({ item: { name: 'Anna' } })
    expect(wrapper.find('.derived-value-copy').text()).toBe('Kopieren')
  })

  test('"Alle kopieren" is disabled when no value is filled', () => {
    const wrapper = mount(DerivedValuesPanel, { props: { item: {}, providers: [provider] } })
    expect(wrapper.find('.derived-values-copy-all').attributes('disabled')).toBeDefined()
  })

  test('a failing provider shows its error instead of breaking the editor', () => {
    const broken = { ...provider, derive: () => { throw new Error('boom') } }
    const wrapper = mount(DerivedValuesPanel, { props: { item: {}, providers: [broken] } })
    expect(wrapper.find('[role="alert"]').text()).toContain('boom')
  })

  test('with exportKey a copy is recorded in the item, and "Kopiert" follows that record', async () => {
    const recorded = { ...provider, exportKey: 'Für Wikidata' }
    const item = reactive({ name: 'Anna' })
    const wrapper = mount(DerivedValuesPanel, { props: { item, providers: [recorded] } })

    await wrapper.find('.derived-values-copy-all').trigger('click')
    expect(wrapper.emitted('record-copied')).toEqual([[{ key: 'Für Wikidata', values: { label_de: 'Anna (Schiff)' } }]])
    expect(wrapper.find('.derived-value-copy').text()).toBe('Kopieren')

    // The app records it in the item; then the button shows it.
    item['Für Wikidata'] = { label_de: 'Anna (Schiff)' }
    await nextTick()
    expect(wrapper.find('.derived-value-copy').text()).toBe('Kopiert')
    expect(wrapper.find('.derived-values-copy-all').text()).toBe('Kopiert')
  })

  test('a click on "Kopiert" undoes the copy instead of copying again', async () => {
    const recorded = { ...provider, exportKey: 'Für Wikidata' }
    const item = reactive({ name: 'Anna', 'Für Wikidata': { label_de: 'Anna (Schiff)' } })
    const wrapper = mount(DerivedValuesPanel, { props: { item, providers: [recorded] } })
    copyText.mockClear()

    await wrapper.find('.derived-value-copy').trigger('click')
    expect(wrapper.emitted('forget-copied')).toEqual([[{ key: 'Für Wikidata', valueKeys: ['label_de'] }]])
    expect(wrapper.emitted('record-copied')).toBeUndefined()
    expect(copyText).not.toHaveBeenCalled()
  })

  test('a refused copy is not recorded and the section says so until the next copy works', async () => {
    const recorded = { ...provider, exportKey: 'Für Wikidata' }
    const wrapper = mount(DerivedValuesPanel, { props: { item: reactive({ name: 'Anna' }), providers: [recorded] } })
    copyText.mockRejectedValueOnce(new Error('Document is not focused.'))

    await wrapper.find('.derived-value-copy').trigger('click')
    await nextTick()
    expect(wrapper.emitted('record-copied')).toBeUndefined()
    expect(wrapper.find('[role="alert"]').text()).toContain('Kopieren fehlgeschlagen')

    await wrapper.find('.derived-value-copy').trigger('click')
    await nextTick()
    expect(wrapper.emitted('record-copied')).toHaveLength(1)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  })
})

