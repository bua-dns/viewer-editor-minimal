// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { describe, expect, test } from 'vitest'
import DateBlockField from './DateBlockField.vue'

const BLOCK = { date_display: 'um 1850', date_earliest: '1845', date_latest: null }

describe('DateBlockField', () => {
  test('shows the three parts; the first input carries the field id', () => {
    const wrapper = mount(DateBlockField, { props: { fieldId: 'field-date', modelValue: BLOCK } })
    const inputs = wrapper.findAll('input')

    expect(inputs.map((input) => input.element.value)).toEqual(['um 1850', '1845', ''])
    expect(inputs[0].attributes('id')).toBe('field-date')
    expect(inputs[2].attributes('id')).toBe('field-date-date_latest')
  })

  test('emits the whole block with the changed part', async () => {
    const wrapper = mount(DateBlockField, { props: { fieldId: 'field-date', modelValue: BLOCK } })
    await wrapper.findAll('input')[2].setValue('1855')

    expect(wrapper.emitted('update:modelValue').at(-1)).toEqual([{ ...BLOCK, date_latest: '1855' }])
  })

  test('starts from an empty block and honours readOnly', async () => {
    const wrapper = mount(DateBlockField, { props: { fieldId: 'field-date', modelValue: null, readOnly: true } })
    const inputs = wrapper.findAll('input')

    expect(inputs.every((input) => input.attributes('readonly') !== undefined)).toBe(true)
    await inputs[0].setValue('1850')
    expect(wrapper.emitted('update:modelValue').at(-1)).toEqual([{ date_display: '1850' }])
  })
})
