import { describe, expect, test } from 'vitest'
import {
  collectPrioritizePropertyIds,
  collectPrioritizePropertyLabels,
  getPropertyIdsForPrioritizeRule,
  getPropertyLabelForPrioritizeRule,
  normalizeAlsoGetDataFromDefs,
  normalizeClaimPresenceDefs,
} from './wikidataPrioritize'

describe('getPropertyIdsForPrioritizeRule', () => {
  test('claimPresence accepts ids as strings, propertyId or property, trimmed, blanks dropped', () => {
    expect(
      getPropertyIdsForPrioritizeRule('claimPresence', [' P625 ', { propertyId: 'P17' }, { property: 'P131' }, {}, '']),
    ).toEqual(['P625', 'P17', 'P131'])
  })

  test('claimValueMatch reads only property', () => {
    expect(
      getPropertyIdsForPrioritizeRule('claimValueMatch', [{ property: 'P31', value: 'Q515' }, { propertyId: 'P17' }, 'P5']),
    ).toEqual(['P31'])
  })

  test('unknown rules and missing defs name no property', () => {
    expect(getPropertyIdsForPrioritizeRule('other', ['P1'])).toEqual([])
    expect(getPropertyIdsForPrioritizeRule('claimPresence', undefined)).toEqual([])
  })
})

describe('getPropertyLabelForPrioritizeRule', () => {
  test('claimPresence prefers propertyLabel, then label', () => {
    expect(getPropertyLabelForPrioritizeRule('claimPresence', { propertyLabel: ' Koordinaten ', label: 'x' })).toBe(
      'Koordinaten',
    )
    expect(getPropertyLabelForPrioritizeRule('claimPresence', { propertyLabel: ' ', label: 'Land' })).toBe('Land')
  })

  test('claimValueMatch uses only label; strings and unknown rules have no label', () => {
    expect(getPropertyLabelForPrioritizeRule('claimValueMatch', { label: 'ist Stadt', propertyLabel: 'x' })).toBe(
      'ist Stadt',
    )
    expect(getPropertyLabelForPrioritizeRule('claimValueMatch', { propertyLabel: 'x' })).toBe('')
    expect(getPropertyLabelForPrioritizeRule('claimPresence', 'P625')).toBe('')
    expect(getPropertyLabelForPrioritizeRule('other', { label: 'x' })).toBe('')
  })
})

const PRIORITIZE = {
  claimPresence: {
    showInSuggestion: true,
    includeInEmitData: false,
    defs: ['P625', { propertyId: 'P17', propertyLabel: 'Land' }],
  },
  claimValueMatch: {
    showInSuggestion: false,
    includeInEmitData: true,
    defs: [
      { property: 'P31', value: 'Q515', label: 'Instanz' },
      { property: 'P17', value: 'Q183', label: 'Staat' },
    ],
  },
}

describe('collectPrioritizePropertyIds', () => {
  test('collects the ids of the rules with the flag set', () => {
    expect(collectPrioritizePropertyIds(PRIORITIZE, 'showInSuggestion')).toEqual(['P625', 'P17'])
    expect(collectPrioritizePropertyIds(PRIORITIZE, 'includeInEmitData')).toEqual(['P31', 'P17'])
  })

  test('tolerates a missing config and rules that are not objects', () => {
    expect(collectPrioritizePropertyIds(undefined, 'showInSuggestion')).toEqual([])
    expect(collectPrioritizePropertyIds({ claimPresence: null }, 'showInSuggestion')).toEqual([])
  })
})

describe('collectPrioritizePropertyLabels', () => {
  test('without a flag, every rule counts and the first label per property wins', () => {
    expect(collectPrioritizePropertyLabels(PRIORITIZE)).toEqual({ P17: 'Land', P31: 'Instanz' })
  })

  test('with a flag, only rules that have it set count', () => {
    expect(collectPrioritizePropertyLabels(PRIORITIZE, { flagName: 'includeInEmitData' })).toEqual({
      P31: 'Instanz',
      P17: 'Staat',
    })
  })

  test('returns no labels for a missing config', () => {
    expect(collectPrioritizePropertyLabels(null)).toEqual({})
  })
})

describe('normalizeAlsoGetDataFromDefs', () => {
  test('accepts a single id, ids and definitions with either key spelling', () => {
    expect(normalizeAlsoGetDataFromDefs('P1566')).toEqual([{ propertyId: 'P1566', label: '' }])
    expect(
      normalizeAlsoGetDataFromDefs(['P1', { property: 'P2', propertyLabel: 'Zwei' }, { propertyId: 'P3', label: 'Drei' }]),
    ).toEqual([
      { propertyId: 'P1', label: '' },
      { propertyId: 'P2', label: 'Zwei' },
      { propertyId: 'P3', label: 'Drei' },
    ])
  })

  test('keeps what was typed and returns [] for other values', () => {
    expect(normalizeAlsoGetDataFromDefs([{ propertyId: ' p9 ' }])).toEqual([{ propertyId: ' p9 ', label: '' }])
    expect(normalizeAlsoGetDataFromDefs(undefined)).toEqual([])
  })
})

test('normalizeClaimPresenceDefs gives editor rows with propertyLabel before label', () => {
  expect(normalizeClaimPresenceDefs(['P625', { property: 'P17', label: 'Land', propertyLabel: 'Staat' }, {}])).toEqual([
    { propertyId: 'P625', propertyLabel: '' },
    { propertyId: 'P17', propertyLabel: 'Staat' },
    { propertyId: '', propertyLabel: '' },
  ])
  expect(normalizeClaimPresenceDefs(null)).toEqual([])
})
