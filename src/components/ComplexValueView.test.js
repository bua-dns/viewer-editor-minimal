// @vitest-environment jsdom
import { describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import ComplexValueView from './ComplexValueView.vue'

describe('ComplexValueView', () => {
  test('shows Wikidata items and links as linked labels, not JSON', () => {
    const wrapper = mount(ComplexValueView, {
      props: { value: [{ id: 'Q142450999', label: 'Die drei Geschwister (ship, 1760)' }] },
    })
    const link = wrapper.find('a')
    expect(link.text()).toBe('Die drei Geschwister (ship, 1760)')
    expect(link.attributes('href')).toBe('https://www.wikidata.org/wiki/Q142450999')
    expect(link.attributes('rel')).toContain('noopener')
    expect(wrapper.text()).toContain('Q142450999')
    expect(wrapper.find('pre').exists()).toBe(false)
  })

  test('a link object links its label to the url', () => {
    const wrapper = mount(ComplexValueView, {
      props: { value: { url: 'https://sdl.dsm.museum/ship.php?shipId=902295.01', label: '902295.01' } },
    })
    expect(wrapper.find('a').attributes('href')).toBe('https://sdl.dsm.museum/ship.php?shipId=902295.01')
    expect(wrapper.find('a').text()).toBe('902295.01')
  })

  test('an unknown shape stays JSON, an empty list shows a dash', () => {
    expect(mount(ComplexValueView, { props: { value: { foo: 1 } } }).find('pre').text()).toBe('{"foo":1}')
    expect(mount(ComplexValueView, { props: { value: [] } }).text()).toBe('–')
  })
})
