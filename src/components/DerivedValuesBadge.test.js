// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { describe, expect, test } from 'vitest'
import { nextTick, reactive } from 'vue'
import DerivedValuesBadge from './DerivedValuesBadge.vue'

const provider = {
  id: 'labels',
  titleKey: '',
  titleFallback: 'Für Wikidata',
  exportKey: 'Für Wikidata',
  derive: (item) => [{ key: 'label_de', value: item.name }],
}

describe('DerivedValuesBadge', () => {
  test('only copied values count: no badge for values that were only derived', () => {
    const wrapper = mount(DerivedValuesBadge, { props: { item: { name: 'Anna' }, providers: [provider] } })
    expect(wrapper.find('.derived-values-badge').exists()).toBe(false)
  })

  test('a badge once values were copied; "geändert" when the copy no longer matches', async () => {
    const item = reactive({ name: 'Anna', 'Für Wikidata': { label_de: 'Anna' } })
    const wrapper = mount(DerivedValuesBadge, { props: { item, providers: [provider] } })
    expect(wrapper.find('.derived-values-badge').text()).toBe('Für Wikidata')
    expect(wrapper.find('.derived-values-badge-changed').exists()).toBe(false)

    item.name = 'Berta'
    await nextTick()
    const badge = wrapper.find('.derived-values-badge-changed')
    expect(badge.text()).toBe('Für Wikidata (geändert)')
    expect(badge.attributes('title')).toBe('label_de: kopiert „Anna“, jetzt „Berta“')
  })

  test('nothing without providers or without an item', () => {
    expect(mount(DerivedValuesBadge, { props: { item: { name: 'A' }, providers: [] } }).text()).toBe('')
    expect(mount(DerivedValuesBadge, { props: { item: null, providers: [provider] } }).text()).toBe('')
  })
})
