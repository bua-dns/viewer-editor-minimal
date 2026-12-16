import { describe, expect, test } from 'vitest'
import { describeComplexValue, toDisplayText } from './valueDisplay'

describe('describeComplexValue', () => {
  test('a date block shows its display date, else its range', () => {
    expect(describeComplexValue({ date_display: 'um 1850', date_earliest: '1845', date_latest: '1855' })).toEqual([
      { label: 'um 1850', detail: '', href: '' },
    ])
    expect(toDisplayText({ date_display: null, date_earliest: '1845', date_latest: '1855' })).toBe('1845–1855')
  })

  test('Wikidata items link to Wikidata and show their id', () => {
    expect(describeComplexValue([{ id: 'q1055', label: 'Hamburg' }])).toEqual([
      { label: 'Hamburg', detail: 'Q1055', href: 'https://www.wikidata.org/wiki/Q1055' },
    ])
  })

  test('a link object links to its url', () => {
    expect(describeComplexValue({ url: 'https://sdl.dsm.museum/ship.php?shipId=1', label: '902295.01' })).toEqual([
      { label: '902295.01', detail: '', href: 'https://sdl.dsm.museum/ship.php?shipId=1' },
    ])
  })

  test('Wikipedia sitelinks show title and language', () => {
    expect(describeComplexValue([{ language: 'de', title: 'Hamburg', url: 'https://de.wikipedia.org/wiki/Hamburg' }])).toEqual([
      { label: 'Hamburg', detail: 'de', href: 'https://de.wikipedia.org/wiki/Hamburg' },
    ])
  })

  test('falls back to the id or url as label, and to plain text for primitives', () => {
    expect(describeComplexValue([{ id: 'Q64' }, 'Berlin', 3])).toEqual([
      { label: 'Q64', detail: 'Q64', href: 'https://www.wikidata.org/wiki/Q64' },
      { label: 'Berlin', detail: '', href: '' },
      { label: '3', detail: '', href: '' },
    ])
  })

  test('does not link a non-http url', () => {
    expect(describeComplexValue({ url: 'javascript:alert(1)', label: 'x' })[0].href).toBe('')
  })

  test('an entry without a readable label keeps the whole value as JSON (null)', () => {
    expect(describeComplexValue([{ id: 'Q1', label: 'A' }, { foo: 1 }])).toBeNull()
    expect(describeComplexValue([[1]])).toBeNull()
  })

  test('an empty list has no entries', () => {
    expect(describeComplexValue([])).toEqual([])
  })
})

describe('toDisplayText', () => {
  test('joins labels, keeps primitives, JSON as last resort', () => {
    expect(toDisplayText([{ id: 'Q1', label: 'Die drei Geschwister' }])).toBe('Die drei Geschwister')
    expect(toDisplayText([{ id: 'Q64', label: 'Berlin' }, { id: 'Q1055', label: 'Hamburg' }])).toBe('Berlin, Hamburg')
    expect(toDisplayText('ANNA THEODORE')).toBe('ANNA THEODORE')
    expect(toDisplayText(null)).toBe('')
    expect(toDisplayText({ foo: 1 })).toBe('{"foo":1}')
  })
})
