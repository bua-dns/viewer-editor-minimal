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

    item.name = ''
    await nextTick()
    expect(wrapper.find('.derived-value-text').text()).toBe('–')
    expect(wrapper.find('.derived-value-copy').exists()).toBe(false)
    expect(wrapper.find('.derived-value-hint').text()).toBe('fehlt: name')
  })

  test('a failing provider shows its error instead of breaking the editor', () => {
    const broken = { ...provider, derive: () => { throw new Error('boom') } }
    const wrapper = mount(DerivedValuesPanel, { props: { item: {}, providers: [broken] } })
    expect(wrapper.find('[role="alert"]').text()).toContain('boom')
  })
})
