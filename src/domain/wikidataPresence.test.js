import { describe, expect, test } from 'vitest'
import {
  buildStatementQuery,
  collectLookupStatements,
  lookupStatementOf,
  parseStatementQueryResult,
  statementKey,
} from './wikidataPresence'

const bySdlId = {
  wikidataLookup: (item) => (item.copied?.P14780 ? { property: 'P14780', value: item.copied.P14780 } : null),
}

describe('lookupStatementOf', () => {
  test('the statement the provider names, with the value trimmed', () => {
    expect(lookupStatementOf(bySdlId, { copied: { P14780: ' 908369.01 ' } }))
      .toEqual({ property: 'P14780', value: '908369.01' })
  })

  test('null for items without the value, providers without lookup and invalid answers', () => {
    expect(lookupStatementOf(bySdlId, { copied: {} })).toBeNull()
    expect(lookupStatementOf({}, { copied: { P14780: 'x' } })).toBeNull()
    expect(lookupStatementOf(bySdlId, null)).toBeNull()
    expect(lookupStatementOf({ wikidataLookup: () => ({ property: 'label', value: 'x' }) }, {})).toBeNull()
    expect(lookupStatementOf({ wikidataLookup: () => ({ property: 'P1', value: 3 }) }, {})).toBeNull()
  })

  test('a lookup that throws counts as "not checked"', () => {
    const throwing = { wikidataLookup: () => { throw new Error('boom') } }
    expect(lookupStatementOf(throwing, {})).toBeNull()
  })
})

test('collectLookupStatements groups the values by property, each value once', () => {
  const items = [
    { copied: { P14780: '1.01' } },
    { copied: { P14780: '2.01' } },
    { copied: { P14780: '1.01' } },
    { copied: {} },
  ]
  expect(collectLookupStatements([bySdlId], items)).toEqual(new Map([['P14780', ['1.01', '2.01']]]))
  expect(collectLookupStatements([], items)).toEqual(new Map())
})

test('buildStatementQuery matches any rank and escapes quotes in values', () => {
  const query = buildStatementQuery('P14780', ['908369.01', 'a"b\\c'])
  expect(query).toContain('VALUES ?value { "908369.01" "a\\"b\\\\c" }')
  expect(query).toContain('?item p:P14780/ps:P14780 ?value .')
})

test('parseStatementQueryResult maps each statement to its Q-ids, duplicates included once', () => {
  const binding = (qid, value) => ({
    item: { type: 'uri', value: `http://www.wikidata.org/entity/${qid}` },
    value: { type: 'literal', value },
  })
  const response = {
    results: { bindings: [binding('Q1', '1.01'), binding('Q2', '1.01'), binding('Q1', '1.01'), binding('Q3', '2.01')] },
  }
  expect(parseStatementQueryResult('P14780', response)).toEqual(new Map([
    ['P14780=1.01', ['Q1', 'Q2']],
    ['P14780=2.01', ['Q3']],
  ]))
  expect(parseStatementQueryResult('P14780', {})).toEqual(new Map())
})

test('statementKey', () => {
  expect(statementKey({ property: 'P14780', value: '1.01' })).toBe('P14780=1.01')
})
