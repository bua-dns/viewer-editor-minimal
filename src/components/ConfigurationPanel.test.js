// @vitest-environment jsdom
import { describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import ConfigurationPanel from './ConfigurationPanel.vue'

const places = { id: 'places', settings: { itemsPath: 'places' } }
const people = { id: 'people', settings: { itemsPath: 'people' } }

function mountPanel(sections) {
  return mount(ConfigurationPanel, {
    props: { hasData: true, linked: { sections } },
    global: { stubs: { UserConfigPanel: true, DerivationRuleEditor: true, SecondaryCollectionConfig: true } },
  })
}

function activeTabText(wrapper) {
  return wrapper.find('[role="tab"][aria-selected="true"]').text()
}

describe('ConfigurationPanel: collection tabs', () => {
  test('a picked secondary tab shows that collection', async () => {
    const wrapper = mountPanel([places, people])
    await wrapper.findAll('[role="tab"]')[2].trigger('click')

    expect(activeTabText(wrapper)).toBe('people')
    expect(wrapper.findComponent({ name: 'SecondaryCollectionConfig' }).props('section')).toEqual(people)
  })

  test('when the active section disappears, the primary collection shows', async () => {
    const wrapper = mountPanel([places, people])
    await wrapper.findAll('[role="tab"]')[2].trigger('click')
    await wrapper.setProps({ linked: { sections: [places] } })

    expect(wrapper.find('[role="tab"][aria-selected="true"]').text()).not.toBe('people')
    expect(wrapper.findAll('[role="tab"]')[0].attributes('aria-selected')).toBe('true')
    expect(wrapper.findComponent({ name: 'SecondaryCollectionConfig' }).exists()).toBe(false)
  })

  test('when the section comes back, its tab is active again', async () => {
    const wrapper = mountPanel([places, people])
    await wrapper.findAll('[role="tab"]')[2].trigger('click')
    await wrapper.setProps({ linked: { sections: [] } })
    await wrapper.setProps({ linked: { sections: [places, people] } })

    expect(activeTabText(wrapper)).toBe('people')
  })
})
