// @vitest-environment jsdom
import { describe, expect, test } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import ImportTextDialog from './ImportTextDialog.vue'

const format = { id: 'wikitable', labelKey: 'x', labelFallback: 'Wiki-Tabelle importieren', extensions: ['.txt', '.wiki'] }

function mountDialog(props = {}) {
  return mount(ImportTextDialog, { props: { format, ...props }, attachTo: document.body })
}

describe('ImportTextDialog', () => {
  test('is closed without a format', () => {
    expect(mountDialog({ format: null }).find('[role="dialog"]').exists()).toBe(false)
  })

  test('submits the pasted text with the format id', async () => {
    const wrapper = mountDialog()
    expect(wrapper.find('h2').text()).toBe('Wiki-Tabelle importieren')
    await wrapper.find('textarea').setValue('{|\n! A\n|}')
    await wrapper.findAll('button').find((button) => button.text() === 'Importieren').trigger('click')
    expect(wrapper.emitted('submit')[0][0]).toEqual({ formatId: 'wikitable', text: '{|\n! A\n|}', fileName: '' })
  })

  test('a chosen file fills the text field and names the import', async () => {
    const wrapper = mountDialog()
    const input = wrapper.find('input[type="file"]')
    expect(input.attributes('accept')).toBe('.txt,.wiki')
    Object.defineProperty(input.element, 'files', { value: [{ name: 'ships.wiki', text: async () => '! A' }] })
    await input.trigger('change')
    await flushPromises()
    expect(wrapper.find('textarea').element.value).toBe('! A')
    expect(wrapper.text()).toContain('ships.wiki')
  })

  test('shows the error and closes with Abbrechen', async () => {
    const wrapper = mountDialog({ errorMessage: 'Zeile 3: Vorlagen ({{…}}) werden nicht unterstützt.' })
    expect(wrapper.find('[role="alert"]').text()).toContain('Zeile 3')
    await wrapper.findAll('button').find((button) => button.text() === 'Abbrechen').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
