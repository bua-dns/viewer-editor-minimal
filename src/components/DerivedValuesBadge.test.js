// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { describe, expect, test } from 'vitest'
import { nextTick, reactive } from 'vue'
import DerivedValuesBadge from './DerivedValuesBadge.vue'

const provider = {
  id: 'labels',
  titleKey: '',
  titleFallback: 'Für Wikidata',
  derive: (item) => [
    { key: 'label_de', value: item.linked ? '' : item.name },
    { key: 'P571', value: item.year || '', hint: item.year ? '' : 'fehlt: Baujahr' },
  ],
}

describe('DerivedValuesBadge', () => {
  test('shows the provider title while the item has filled values, and follows changes', async () => {
    const item = reactive({ name: 'Anna', linked: false, year: '1760' })
    const wrapper = mount(DerivedValuesBadge, { props: { item, providers: [provider] } })
    expect(wrapper.find('.derived-values-badge').text()).toBe('Für Wikidata')
    expect(wrapper.find('.derived-values-badge-partial').exists()).toBe(false)

    item.year = ''
    await nextTick()
    const badge = wrapper.find('.derived-values-badge-partial')
    expect(badge.text()).toBe('Für Wikidata (unvollständig)')
    expect(badge.attributes('title')).toBe('P571: fehlt: Baujahr')

    item.linked = true
    await nextTick()
    expect(wrapper.find('.derived-values-badge').exists()).toBe(false)
  })

  test('nothing without providers or without an item', () => {
    expect(mount(DerivedValuesBadge, { props: { item: { name: 'A' }, providers: [] } }).text()).toBe('')
    expect(mount(DerivedValuesBadge, { props: { item: null, providers: [provider] } }).text()).toBe('')
  })
})
