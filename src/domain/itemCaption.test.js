import { describe, expect, test } from 'vitest'
import { resolveCaptionFieldKey } from './itemCaption'

describe('resolveCaptionFieldKey', () => {
  const fields = {
    scan: { type: 'image', order: 0 },
    species: { type: 'normal', order: 2 },
    number: { type: 'normal', order: 1 },
  }

  test('the configured itemLabelField wins', () => {
    expect(resolveCaptionFieldKey(fields, 'species')).toBe('species')
  })

  test('without one, the first text field in field order', () => {
    expect(resolveCaptionFieldKey(fields, '')).toBe('number')
  })

  test('no text field, no caption field', () => {
    expect(resolveCaptionFieldKey({ scan: { type: 'image' } }, '')).toBe('')
    expect(resolveCaptionFieldKey(null)).toBe('')
  })
})
