// @vitest-environment jsdom
import { afterEach, describe, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import WikidataListField from './WikidataListField.vue'
import { useAppConfigStore } from '../stores/useAppConfigStore'

const country = [{ value: { qid: 'Q1206012', label_de: 'Deutsches Reich', label_en: 'German Reich' } }]

describe('WikidataListField', () => {
  const { language, setLanguage } = useAppConfigStore()
  const initialLanguage = language.value

  afterEach(() => setLanguage(initialLanguage))

  test('shows the label in the UI language and links the QID', async () => {
    setLanguage('de')
    const wrapper = mount(WikidataListField, { props: { fieldId: 'field-country', modelValue: country } })

    expect(wrapper.find('.wikidata-list-label').text()).toBe('Deutsches Reich')
    const link = wrapper.find('a.wikidata-list-qid')
    expect(link.text()).toBe('Q1206012')
    expect(link.attributes('href')).toBe('https://www.wikidata.org/wiki/Q1206012')

    setLanguage('en')
    await nextTick()
    expect(wrapper.find('.wikidata-list-label').text()).toBe('German Reich')
  })

  test('shows a dash for an empty list', () => {
    const wrapper = mount(WikidataListField, { props: { modelValue: [] } })
    expect(wrapper.find('.wikidata-list').exists()).toBe(false)
    expect(wrapper.find('.wikidata-list-empty').text()).toBe('–')
  })
})
