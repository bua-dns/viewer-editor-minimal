import { describe, expect, test } from 'vitest'
import {
  getWikidataAutosuggestFieldKeysFromSettings,
  isWikidataAutosuggestType,
  normalizeOnlineChangedFieldsForStrapi,
  normalizeOnlineFieldValueFromStrapi,
  normalizeWikidataEntityForStrapi,
  normalizeWikidataEntityFromStrapi,
} from './wikidataEntityMapping'

const WIKIDATA_FIELD = { type: 'wikidata-autosuggest' }

describe('isWikidataAutosuggestType', () => {
  test('accepts the type regardless of case and surrounding blanks', () => {
    expect(isWikidataAutosuggestType('wikidata-autosuggest')).toBe(true)
    expect(isWikidataAutosuggestType(' Wikidata-Autosuggest ')).toBe(true)
  })

  test('rejects other types, including the dropped underscore alias', () => {
    expect(isWikidataAutosuggestType('wikidata_autosuggest')).toBe(false)
    expect(isWikidataAutosuggestType('normal')).toBe(false)
    expect(isWikidataAutosuggestType(undefined)).toBe(false)
  })
})

test('extracts wikidata autosuggest field keys from settings', () => {
  const keys = getWikidataAutosuggestFieldKeysFromSettings({
    fields: {
      label: { type: 'normal' },
      location: { type: 'wikidata-autosuggest' },
      collector: { type: 'wikidata-autosuggest' },
    },
  })

  expect(keys).toEqual(['location', 'collector'])
  expect(getWikidataAutosuggestFieldKeysFromSettings({})).toEqual([])
})

describe('normalizeWikidataEntityFromStrapi', () => {
  test('turns the Strapi component into the flat viewer entity', () => {
    expect(
      normalizeWikidataEntityFromStrapi({
        wikidata_id: ' Q146351 ',
        label: 'Liberec',
        description: 'city',
        additional_data: { geoNames: ['3071961'] },
      }),
    ).toEqual({ id: 'Q146351', label: 'Liberec', description: 'city', geoNames: ['3071961'] })
  })

  test('falls back to a string id and leaves entities without any id unchanged', () => {
    expect(normalizeWikidataEntityFromStrapi({ id: 'Q1', label: 'x' })).toEqual({ id: 'Q1', label: 'x' })
    const noId = { id: 7, label: 'x' }
    expect(normalizeWikidataEntityFromStrapi(noId)).toBe(noId)
  })
})

describe('normalizeWikidataEntityForStrapi', () => {
  test('moves every extra key into additional_data', () => {
    expect(
      normalizeWikidataEntityForStrapi({ id: 'Q146351', label: 'Liberec', description: 'city', geoNames: ['3071961'] }),
    ).toEqual({
      wikidata_id: 'Q146351',
      label: 'Liberec',
      description: 'city',
      additional_data: { geoNames: ['3071961'] },
    })
  })

  test('prefers wikidata_id, keeps existing additional_data and omits an empty one', () => {
    expect(
      normalizeWikidataEntityForStrapi({ id: 'x', wikidata_id: 'Q2', label: 'a', additional_data: { k: 1 } }),
    ).toEqual({ wikidata_id: 'Q2', label: 'a', description: undefined, additional_data: { k: 1 } })
    expect(normalizeWikidataEntityForStrapi({ id: 'Q3', label: 'b' })).not.toHaveProperty('additional_data')
  })
})

test('normalizes viewer wikidata entities into Strapi component shape on save', () => {
  const changedFields = normalizeOnlineChangedFieldsForStrapi(
    {
      locations: [{ id: 'Q146351', label: 'Liberec', description: 'city', geoNames: ['3071961'] }],
      title: 'unchanged',
    },
    { locations: WIKIDATA_FIELD, title: { type: 'normal' } },
  )

  expect(changedFields.locations[0]).toEqual({
    wikidata_id: 'Q146351',
    label: 'Liberec',
    description: 'city',
    additional_data: { geoNames: ['3071961'] },
  })
  expect(changedFields.title).toBe('unchanged')
})

test('maps only array values of Wikidata fields when loading', () => {
  expect(normalizeOnlineFieldValueFromStrapi([{ wikidata_id: 'Q1' }], WIKIDATA_FIELD)).toEqual([{ id: 'Q1' }])
  expect(normalizeOnlineFieldValueFromStrapi('Q1', WIKIDATA_FIELD)).toBe('Q1')
  expect(normalizeOnlineFieldValueFromStrapi([{ wikidata_id: 'Q1' }], { type: 'normal' })).toEqual([{ wikidata_id: 'Q1' }])
})
