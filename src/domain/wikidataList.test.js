import { describe, expect, test } from 'vitest'
import { getWikidataItemUrl, toWikidataListEntries } from './wikidataList'

const shipwreck = { value: { qid: 'Q852190', label_de: 'Schiffswrack', label_en: 'shipwreck' } }
const reich = { value: { qid: 'Q1206012', label_de: 'Deutsches Reich', label_en: 'German Reich' } }

describe('toWikidataListEntries', () => {
  test('shows each item with the label in the chosen language and a link', () => {
    expect(toWikidataListEntries([shipwreck, reich], 'en')).toEqual([
      { key: '0-Q852190', qid: 'Q852190', label: 'shipwreck', url: 'https://www.wikidata.org/wiki/Q852190' },
      { key: '1-Q1206012', qid: 'Q1206012', label: 'German Reich', url: 'https://www.wikidata.org/wiki/Q1206012' },
    ])
    expect(toWikidataListEntries([reich], 'de')[0].label).toBe('Deutsches Reich')
  })

  test('falls back to another language, then to the QID', () => {
    expect(toWikidataListEntries([{ value: { qid: 'Q1', label_de: '', label_en: 'one' } }], 'de')[0].label).toBe('one')
    expect(toWikidataListEntries([{ value: { qid: 'Q2' } }], 'de')[0].label).toBe('Q2')
  })

  test('reads the other common shapes', () => {
    const entries = toWikidataListEntries(
      [{ qid: 'q3', label_fr: 'trois' }, { id: 'Q4', labels: { de: 'vier', en: 'four' } }, { id: 'Q5', label: 'five' }, 'Q6'],
      'de',
    )
    expect(entries.map(({ qid, label }) => [qid, label])).toEqual([
      ['Q3', 'trois'],
      ['Q4', 'vier'],
      ['Q5', 'five'],
      ['Q6', 'Q6'],
    ])
    expect(toWikidataListEntries(reich, 'en')).toHaveLength(1)
  })

  test('shows an entry without an item id as JSON, without a link', () => {
    expect(toWikidataListEntries([{ foo: 1 }], 'de')).toEqual([{ key: '0-', qid: '', label: '{"foo":1}', url: '' }])
  })

  test('has no entries for an empty value', () => {
    expect(toWikidataListEntries(null)).toEqual([])
    expect(toWikidataListEntries('')).toEqual([])
    expect(toWikidataListEntries([])).toEqual([])
    expect(toWikidataListEntries([null, ''])).toEqual([])
  })
})

describe('getWikidataItemUrl', () => {
  test('has no url without an id', () => {
    expect(getWikidataItemUrl('')).toBe('')
  })
})
