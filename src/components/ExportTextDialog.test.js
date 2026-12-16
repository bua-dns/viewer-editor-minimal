// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { describe, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import ExportTextDialog from './ExportTextDialog.vue'

vi.mock('../services/clipboard', () => ({ copyText: vi.fn(async () => {}) }))
vi.mock('../services/fileDownload', () => ({ triggerBrowserDownload: vi.fn() }))
const { copyText } = await import('../services/clipboard')
const { triggerBrowserDownload } = await import('../services/fileDownload')

const format = {
  id: 'qs',
  labelKey: '',
  labelFallback: 'QuickStatements',
  fileName: 'quickstatements.txt',
  mimeType: 'text/plain',
  build: (items) => ({ text: items.map((item) => item.name).join('\n'), summary: [`${items.length} Items`] }),
}

describe('ExportTextDialog', () => {
  test('shows summary and text of the export; copies and downloads it', async () => {
    const wrapper = mount(ExportTextDialog, { props: { format, items: [{ name: 'a' }, { name: 'b' }] } })
    expect(wrapper.find('h2').text()).toBe('QuickStatements')
    expect(wrapper.find('.export-text-summary').text()).toBe('2 Items')
    expect(wrapper.find('textarea').element.value).toBe('a\nb')

    const [, copyButton, downloadButton] = wrapper.findAll('.text-dialog-actions button')
    await copyButton.trigger('click')
    expect(copyText).toHaveBeenCalledWith('a\nb')
    await downloadButton.trigger('click')
    expect(triggerBrowserDownload).toHaveBeenCalledWith('a\nb', 'text/plain', 'quickstatements.txt')
  })

  test('a failing export shows its error and disables copy and download', () => {
    const broken = { ...format, build: () => { throw new Error('boom') } }
    const wrapper = mount(ExportTextDialog, { props: { format: broken, items: [] } })
    expect(wrapper.find('[role="alert"]').text()).toContain('boom')
    expect(wrapper.find('textarea').exists()).toBe(false)
    const [, copyButton, downloadButton] = wrapper.findAll('.text-dialog-actions button')
    expect(copyButton.attributes('disabled')).toBeDefined()
    expect(downloadButton.attributes('disabled')).toBeDefined()
  })

  test('a refused copy shows a message instead of "Kopiert"', async () => {
    const wrapper = mount(ExportTextDialog, { props: { format, items: [{ name: 'a' }] } })
    copyText.mockRejectedValueOnce(new Error('Document is not focused.'))

    const copyButton = wrapper.findAll('button').find((button) => button.text() === 'Kopieren')
    await copyButton.trigger('click')
    await nextTick()
    expect(wrapper.find('[role="alert"]').text()).toContain('Kopieren fehlgeschlagen')
    expect(copyButton.text()).toBe('Kopieren')
  })

  test('renders nothing while closed', () => {
    expect(mount(ExportTextDialog, { props: { format: null, items: [] } }).find('[role="dialog"]').exists()).toBe(false)
  })
})
