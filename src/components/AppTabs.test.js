// @vitest-environment jsdom
import { describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import AppTabs from './AppTabs.vue'

const tabs = [
  { key: 'edit', labelHandle: 'tabEdit', fallback: 'Edit' },
  { key: 'configuration', labelHandle: 'tabConfig', fallback: 'Configuration' },
  { key: 'info', labelHandle: 'tabInfo', fallback: 'Info' },
]

function mountTabs(modelValue = 'configuration') {
  return mount(AppTabs, { props: { modelValue, tabs }, attachTo: document.body })
}

function lastEmitted(wrapper) {
  return wrapper.emitted('update:modelValue')?.at(-1)?.[0]
}

describe('AppTabs', () => {
  test('renders one tab per entry and marks only the active one', () => {
    const wrapper = mountTabs('configuration')
    const buttons = wrapper.findAll('[role="tab"]')

    expect(buttons.map((button) => button.attributes('id'))).toEqual(['tab-edit', 'tab-configuration', 'tab-info'])
    expect(buttons.map((button) => button.attributes('aria-controls'))).toEqual([
      'panel-edit',
      'panel-configuration',
      'panel-info',
    ])
    expect(buttons.map((button) => button.attributes('aria-selected'))).toEqual(['false', 'true', 'false'])
    expect(buttons.map((button) => button.attributes('tabindex'))).toEqual(['-1', '0', '-1'])
    expect(buttons.map((button) => button.text())).toEqual(['Edit', 'Configuration', 'Info'])
    wrapper.unmount()
  })

  test('a click selects its tab', async () => {
    const wrapper = mountTabs('edit')
    await wrapper.find('#tab-info').trigger('click')
    expect(lastEmitted(wrapper)).toBe('info')
    wrapper.unmount()
  })

  test.each([
    ['ArrowRight', 'configuration', 'info'],
    ['ArrowRight', 'info', 'edit'],
    ['ArrowLeft', 'configuration', 'edit'],
    ['ArrowLeft', 'edit', 'info'],
    ['Home', 'info', 'edit'],
    ['End', 'edit', 'info'],
    ['Enter', 'configuration', 'configuration'],
    [' ', 'configuration', 'configuration'],
  ])('%s on %s selects %s', async (key, from, expected) => {
    const wrapper = mountTabs(from)
    await wrapper.find(`#tab-${from}`).trigger('keydown', { key })
    expect(lastEmitted(wrapper)).toBe(expected)
    wrapper.unmount()
  })

  test('arrow keys move the focus to the newly selected tab', async () => {
    const wrapper = mountTabs('edit')
    wrapper.find('#tab-edit').element.focus()
    await wrapper.find('#tab-edit').trigger('keydown', { key: 'ArrowRight' })
    await wrapper.setProps({ modelValue: lastEmitted(wrapper) })

    expect(document.activeElement?.id).toBe('tab-configuration')
    wrapper.unmount()
  })

  test('other keys select nothing', async () => {
    const wrapper = mountTabs('edit')
    await wrapper.find('#tab-edit').trigger('keydown', { key: 'a' })
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
    wrapper.unmount()
  })
})
