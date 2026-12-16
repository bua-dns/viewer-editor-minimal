import { describe, expect, test } from 'vitest'
import {
  getPopulatedFieldKeysFromSettings,
  normalizeOnlineChangedFieldsForStrapi,
  normalizeOnlineFieldValueFromStrapi,
} from './onlineFieldValues'

const WIKIDATA_FIELD = { type: 'wikidata-autosuggest' }
const DATE_FIELD = { type: 'date' }

describe('normalizeOnlineChangedFieldsForStrapi', () => {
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

  test('sends a date block with its three parts, and an emptied one as null', () => {
    const changedFields = normalizeOnlineChangedFieldsForStrapi(
      {
        date: { date_display: 'um 1850', date_earliest: '1845', date_latest: '' },
        emptied: { date_display: '', date_earliest: '', date_latest: '' },
      },
      { date: DATE_FIELD, emptied: DATE_FIELD },
    )

    expect(changedFields.date).toEqual({ date_display: 'um 1850', date_earliest: '1845', date_latest: null })
    expect(changedFields.emptied).toBeNull()
  })
})

describe('normalizeOnlineFieldValueFromStrapi', () => {
  test('maps only array values of Wikidata fields when loading', () => {
    expect(normalizeOnlineFieldValueFromStrapi([{ wikidata_id: 'Q1' }], WIKIDATA_FIELD)).toEqual([{ id: 'Q1' }])
    expect(normalizeOnlineFieldValueFromStrapi('Q1', WIKIDATA_FIELD)).toBe('Q1')
    expect(normalizeOnlineFieldValueFromStrapi([{ wikidata_id: 'Q1' }], { type: 'normal' })).toEqual([{ wikidata_id: 'Q1' }])
  })

  test('drops the component id of a date block, so a later save sees no foreign change', () => {
    expect(
      normalizeOnlineFieldValueFromStrapi({ id: 12, date_display: '1850', date_earliest: '1850', date_latest: '1850' }, DATE_FIELD),
    ).toEqual({ date_display: '1850', date_earliest: '1850', date_latest: '1850' })
    expect(normalizeOnlineFieldValueFromStrapi(null, DATE_FIELD)).toBeNull()
  })
})

test('populates the Wikidata and date fields of the settings', () => {
  const keys = getPopulatedFieldKeysFromSettings({
    fields: {
      label: { type: 'normal' },
      location: { type: 'wikidata-autosuggest' },
      date: { type: 'date' },
    },
  })

  expect(keys).toEqual(['location', 'date'])
  expect(getPopulatedFieldKeysFromSettings({})).toEqual([])
})
