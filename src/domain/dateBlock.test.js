import { describe, expect, test } from 'vitest'
import { formatDateBlock, isDateBlockType, looksLikeDateBlock, normalizeDateBlockValue } from './dateBlock'

test('isDateBlockType accepts only "date"', () => {
  expect(isDateBlockType(' date ')).toBe(true)
  expect(isDateBlockType('normal')).toBe(false)
  expect(isDateBlockType(undefined)).toBe(false)
})

describe('normalizeDateBlockValue', () => {
  test('keeps the three parts and drops every other key, including the component id', () => {
    expect(normalizeDateBlockValue({ id: 3, date_display: 'um 1850', date_earliest: '1845', extra: 'x' })).toEqual({
      date_display: 'um 1850',
      date_earliest: '1845',
      date_latest: null,
    })
  })

  test('turns numbers into text and empty strings into null', () => {
    expect(normalizeDateBlockValue({ date_display: '', date_earliest: 1845, date_latest: 1855 })).toEqual({
      date_display: null,
      date_earliest: '1845',
      date_latest: '1855',
    })
  })

  test('keeps blanks inside a part while it is being typed', () => {
    expect(normalizeDateBlockValue({ date_display: 'um ' }).date_display).toBe('um ')
  })

  test('an empty block is null', () => {
    expect(normalizeDateBlockValue({ date_display: '', date_earliest: null })).toBeNull()
    expect(normalizeDateBlockValue(null)).toBeNull()
    expect(normalizeDateBlockValue(undefined)).toBeNull()
    expect(normalizeDateBlockValue('  ')).toBeNull()
    expect(normalizeDateBlockValue([])).toBeNull()
  })

  test('reads the JSON text a CSV export wrote back as the block', () => {
    expect(normalizeDateBlockValue('{"date_display":"um 1850","date_earliest":"1845","date_latest":null}')).toEqual({
      date_display: 'um 1850',
      date_earliest: '1845',
      date_latest: null,
    })
    expect(normalizeDateBlockValue('{kein JSON')).toEqual({ date_display: '{kein JSON', date_earliest: null, date_latest: null })
  })

  test('a plain text or number becomes the display date', () => {
    expect(normalizeDateBlockValue(' 1850 ')).toEqual({ date_display: '1850', date_earliest: null, date_latest: null })
    expect(normalizeDateBlockValue(1850)).toEqual({ date_display: '1850', date_earliest: null, date_latest: null })
  })
})

test('looksLikeDateBlock needs one of the three keys', () => {
  expect(looksLikeDateBlock({ date_latest: null })).toBe(true)
  expect(looksLikeDateBlock({ label: 'x' })).toBe(false)
  expect(looksLikeDateBlock('1850')).toBe(false)
})

describe('formatDateBlock', () => {
  test('prefers the display date', () => {
    expect(formatDateBlock({ date_display: 'um 1850', date_earliest: '1845', date_latest: '1855' })).toBe('um 1850')
  })

  test('falls back to the range, or to the one bound that is given', () => {
    expect(formatDateBlock({ date_display: null, date_earliest: '1845', date_latest: '1855' })).toBe('1845–1855')
    expect(formatDateBlock({ date_earliest: '1850', date_latest: '1850' })).toBe('1850')
    expect(formatDateBlock({ date_latest: '1855' })).toBe('1855')
    expect(formatDateBlock(null)).toBe('')
  })
})
