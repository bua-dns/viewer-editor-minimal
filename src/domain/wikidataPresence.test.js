import { describe, expect, test } from 'vitest'
import {
  buildStatementQuery,
  collectLookups,
  lookupKey,
  lookupKeysOf,
  lookupOf,
  parseExistingItemsResult,
  parseStatementQueryResult,
  withoutKeys,
} from './wikidataPresence'

// Linked items by their Q-id, the others by their copied SDL ID.
const provider = {
  wikidataLookup: (item) => {
    if (item.linked) return { itemId: item.linked }
    return item.copied?.P14780 ? { property: 'P14780', value: item.copied.P14780 } : null
  },
}

describe('lookupOf', () => {
  test('a statement, with the value trimmed', () => {
    expect(lookupOf(provider, { copied: { P14780: ' 908369.01 ' } }))
      .toEqual({ property: 'P14780', value: '908369.01' })
  })

  test('a linked item by its Q-id', () => {
    expect(lookupOf(provider, { linked: 'Q142450999' })).toEqual({ itemId: 'Q142450999' })
  })

  test('null for items without lookup, providers without lookup and invalid answers', () => {
    expect(lookupOf(provider, { copied: {} })).toBeNull()
    expect(lookupOf({}, { copied: { P14780: 'x' } })).toBeNull()
    expect(lookupOf(provider, null)).toBeNull()
    expect(lookupOf(provider, { linked: 'P31' })).toBeNull()
    expect(lookupOf({ wikidataLookup: () => ({ property: 'label', value: 'x' }) }, {})).toBeNull()
    expect(lookupOf({ wikidataLookup: () => ({ property: 'P1', value: 3 }) }, {})).toBeNull()
  })

  test('a lookup that throws counts as "not checked"', () => {
    const throwing = { wikidataLookup: () => { throw new Error('boom') } }
    expect(lookupOf(throwing, {})).toBeNull()
  })
})

test('collectLookups groups statement values by property and lists linked items, each once', () => {
  const items = [
    { copied: { P14780: '1.01' } },
    { copied: { P14780: '2.01' } },
    { copied: { P14780: '1.01' } },
    { linked: 'Q5' },
    { linked: 'Q5' },
    { copied: {} },
  ]
  const lookups = collectLookups([provider], items)
  expect(lookups).toEqual({ statements: new Map([['P14780', ['1.01', '2.01']]]), itemIds: ['Q5'] })
  expect(lookupKeysOf(lookups)).toEqual(['P14780=1.01', 'P14780=2.01', 'Q5'])
  expect(collectLookups([], items)).toEqual({ statements: new Map(), itemIds: [] })
})

test('withoutKeys leaves out the lookups already asked', () => {
  const lookups = { statements: new Map([['P14780', ['1.01', '2.01']], ['P1', ['x']]]), itemIds: ['Q5', 'Q6'] }
  expect(withoutKeys(lookups, new Set(['P14780=1.01', 'P1=x', 'Q5']))).toEqual({
    statements: new Map([['P14780', ['2.01']]]),
    itemIds: ['Q6'],
  })
})

test('lookupKey', () => {
  expect(lookupKey({ property: 'P14780', value: '1.01' })).toBe('P14780=1.01')
  expect(lookupKey({ itemId: 'Q5' })).toBe('Q5')
})

test('buildStatementQuery matches any rank and escapes quotes in values', () => {
  const query = buildStatementQuery('P14780', ['908369.01', 'a"b\\c'])
  expect(query).toContain('VALUES ?value { "908369.01" "a\\"b\\\\c" }')
  expect(query).toContain('?item p:P14780/ps:P14780 ?value .')
})

test('buildStatementQuery escapes line breaks and tabs, so one such value cannot break the query (review F3)', () => {
  const query = buildStatementQuery('P14780', ['a\r\nb\tc'])
  expect(query).toContain('VALUES ?value { "a\\r\\nb\\tc" }')
  expect(query).not.toMatch(/[\r\t]/)
})

const entity = (qid) => ({ type: 'uri', value: `http://www.wikidata.org/entity/${qid}` })

test('parseStatementQueryResult maps each statement to its Q-ids, duplicates included once', () => {
  const binding = (qid, value) => ({ item: entity(qid), value: { type: 'literal', value } })
  const response = {
    results: { bindings: [binding('Q1', '1.01'), binding('Q2', '1.01'), binding('Q1', '1.01'), binding('Q3', '2.01')] },
  }
  expect(parseStatementQueryResult('P14780', response)).toEqual(new Map([
    ['P14780=1.01', ['Q1', 'Q2']],
    ['P14780=2.01', ['Q3']],
  ]))
  expect(parseStatementQueryResult('P14780', {})).toEqual(new Map())
})

test('parseExistingItemsResult lists the items that exist, without missing or redirected ones', () => {
  const response = {
    query: {
      pages: [
        { pageid: 133, ns: 0, title: 'Q5' },
        { ns: 0, title: 'Q999999999999', missing: true },
        { pageid: 7, ns: 0, title: 'Q7', redirect: true },
        { pageid: 8, ns: 0, title: 'Talk:Q8' },
      ],
    },
  }
  expect(parseExistingItemsResult(response)).toEqual(new Map([['Q5', ['Q5']]]))
  expect(parseExistingItemsResult(null)).toEqual(new Map())
})
