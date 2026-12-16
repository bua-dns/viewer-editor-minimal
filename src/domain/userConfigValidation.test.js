import { describe, expect, test } from 'vitest'
import { validateImportedConfigPayload } from './userConfigValidation'

describe('validateImportedConfigPayload', () => {
  test('accepts valid payload', () => {
    const result = validateImportedConfigPayload({
      itemLabelField: 'species',
      markAsEditedBasis: 'species',
      showOnlyNonEmptyFields: true,
      fields: {
        species: {
          type: 'normal',
          fieldWidth: '50%',
          readOnly: true,
          label: '',
          order: 0,
          placeholder: '',
          hint: '',
        },
      },
    })
    expect(result.ok).toBe(true)
  })

  test('accepts viewer settings of the data source', () => {
    const result = validateImportedConfigPayload({
      fields: {},
      language: 'en',
      languageMode: 'single',
      primaryColor: '#123456',
      dataInspectionMode: true,
    })
    expect(result.ok).toBe(true)
  })

  test.each([
    ['language', ''],
    ['language', 5],
    ['languageMode', 'both'],
    ['primaryColor', ''],
    ['dataInspectionMode', 'yes'],
  ])('rejects invalid viewer setting %s = %j', (key, value) => {
    const result = validateImportedConfigPayload({ fields: {}, [key]: value })
    expect(result.ok).toBe(false)
  })

  test('rejects non-string itemLabelField', () => {
    const result = validateImportedConfigPayload({
      itemLabelField: 5,
      fields: {
        species: {
          type: 'normal',
        },
      },
    })

    expect(result.ok).toBe(false)
  })

  test('rejects itemLabelField when missing in fields', () => {
    const result = validateImportedConfigPayload({
      itemLabelField: 'inventory_number',
      fields: {
        species: {
          type: 'normal',
        },
      },
    })

    expect(result.ok).toBe(false)
  })

  test('rejects non-string markAsEditedBasis', () => {
    const result = validateImportedConfigPayload({
      markAsEditedBasis: 5,
      fields: {
        species: {
          type: 'normal',
        },
      },
    })

    expect(result.ok).toBe(false)
  })

  test('rejects markAsEditedBasis when missing in fields', () => {
    const result = validateImportedConfigPayload({
      markAsEditedBasis: 'edited_note',
      fields: {
        species: {
          type: 'normal',
        },
      },
    })

    expect(result.ok).toBe(false)
  })

  test('rejects non-boolean showOnlyNonEmptyFields', () => {
    const result = validateImportedConfigPayload({
      showOnlyNonEmptyFields: 'yes',
      fields: {
        species: {
          type: 'normal',
        },
      },
    })

    expect(result.ok).toBe(false)
  })

  test('accepts autosuggest object on wikidata-autosuggest fields', () => {
    const result = validateImportedConfigPayload({
      fields: {
        subject: {
          type: 'wikidata-autosuggest',
          autosuggest: {
            searchLanguages: ['de', 'en'],
            prioritize: {
              claimValueMatch: {
                property: 'P31',
                value: 'Q5',
              },
            },
          },
        },
      },
    })

    expect(result.ok).toBe(true)
  })

  test('rejects missing fields object', () => {
    const result = validateImportedConfigPayload({ version: 1 })
    expect(result.ok).toBe(false)
  })

  test('rejects invalid field type', () => {
    const result = validateImportedConfigPayload({
      fields: {
        species: {
          type: 'datetime',
        },
      },
    })
    expect(result.ok).toBe(false)
  })

  test('rejects non-object autosuggest config', () => {
    const result = validateImportedConfigPayload({
      fields: {
        subject: {
          type: 'wikidata-autosuggest',
          autosuggest: ['de'],
        },
      },
    })

    expect(result.ok).toBe(false)
  })

  test('rejects autosuggest on non-wikidata field types', () => {
    const result = validateImportedConfigPayload({
      fields: {
        subject: {
          type: 'normal',
          autosuggest: {
            minChars: 2,
          },
        },
      },
    })

    expect(result.ok).toBe(false)
  })

  test('accepts autosuggest prefillWith on normal source fields', () => {
    const result = validateImportedConfigPayload({
      fields: {
        title: {
          type: 'normal',
        },
        subject: {
          type: 'wikidata-autosuggest',
          autosuggest: {
            prefillWith: 'title',
          },
        },
      },
    })

    expect(result.ok).toBe(true)
  })

  test('rejects autosuggest prefillWith when source field is missing', () => {
    const result = validateImportedConfigPayload({
      fields: {
        subject: {
          type: 'wikidata-autosuggest',
          autosuggest: {
            prefillWith: 'title',
          },
        },
      },
    })

    expect(result.ok).toBe(false)
  })

  test('rejects autosuggest prefillWith when source field is not normal string', () => {
    const result = validateImportedConfigPayload({
      fields: {
        title: {
          type: 'text',
        },
        subject: {
          type: 'wikidata-autosuggest',
          autosuggest: {
            prefillWith: 'title',
          },
        },
      },
    })

    expect(result.ok).toBe(false)
  })

  test('accepts field-level prefillWith on any field type with a normal source', () => {
    const result = validateImportedConfigPayload({
      fields: {
        source: { type: 'normal' },
        title: { type: 'text', prefillWith: 'source' },
        subject: { type: 'wikidata-autosuggest', prefillWith: 'source' },
      },
    })

    expect(result.ok).toBe(true)
  })

  test('rejects field-level prefillWith with a missing source or a non-string value', () => {
    const missing = validateImportedConfigPayload({
      fields: { title: { type: 'normal', prefillWith: 'source' } },
    })
    const notString = validateImportedConfigPayload({
      fields: { source: { type: 'normal' }, title: { type: 'normal', prefillWith: 1 } },
    })

    expect(missing.ok).toBe(false)
    expect(notString.ok).toBe(false)
  })

  test('still validates later fields after an empty prefillWith', () => {
    const result = validateImportedConfigPayload({
      fields: {
        title: { type: 'normal', prefillWith: '' },
        note: { type: 'normal', readOnly: 'yes' },
      },
    })

    expect(result.ok).toBe(false)
  })

  test('accepts autosuggest alsoGetDataFrom with valid property id', () => {
    const result = validateImportedConfigPayload({
      fields: {
        subject: {
          type: 'wikidata-autosuggest',
          autosuggest: {
            alsoGetDataFrom: 'P31',
          },
        },
      },
    })

    expect(result.ok).toBe(true)
  })

  test('rejects invalid fieldWidth value', () => {
    const result = validateImportedConfigPayload({
      fields: {
        species: {
          type: 'normal',
          fieldWidth: '25%',
        },
      },
    })

    expect(result.ok).toBe(false)
  })

  test('accepts autosuggest alsoGetDataFrom as repeater entries with labels', () => {
    const result = validateImportedConfigPayload({
      fields: {
        subject: {
          type: 'wikidata-autosuggest',
          autosuggest: {
            alsoGetDataFrom: [
              { propertyId: 'P31', label: 'instance of' },
              { propertyId: 'P279', label: 'subclass of' },
            ],
          },
        },
      },
    })

    expect(result.ok).toBe(true)
  })

  test('rejects autosuggest alsoGetDataFrom when property id is invalid', () => {
    const result = validateImportedConfigPayload({
      fields: {
        subject: {
          type: 'wikidata-autosuggest',
          autosuggest: {
            alsoGetDataFrom: 'Q5',
          },
        },
      },
    })

    expect(result.ok).toBe(false)
  })

  test('rejects autosuggest alsoGetDataFrom repeater entry when property id is invalid', () => {
    const result = validateImportedConfigPayload({
      fields: {
        subject: {
          type: 'wikidata-autosuggest',
          autosuggest: {
            alsoGetDataFrom: [{ propertyId: 'Q5', label: 'invalid property' }],
          },
        },
      },
    })

    expect(result.ok).toBe(false)
  })

  test('rejects autosuggest alsoGetDataFrom when type is not string or array', () => {
    const result = validateImportedConfigPayload({
      fields: {
        subject: {
          type: 'wikidata-autosuggest',
          autosuggest: {
            alsoGetDataFrom: 31,
          },
        },
      },
    })

    expect(result.ok).toBe(false)
  })

  test('rejects non-boolean readOnly', () => {
    const result = validateImportedConfigPayload({
      fields: {
        species: {
          type: 'normal',
          readOnly: 'yes',
        },
      },
    })

    expect(result.ok).toBe(false)
  })

  test('accepts hidden on every field type and rejects non-boolean hidden', () => {
    const accepted = validateImportedConfigPayload({
      fields: {
        source: { type: 'normal', hidden: true },
        subject: { type: 'wikidata-autosuggest', hidden: false, autosuggest: { prefillWith: 'source' } },
      },
    })
    const rejected = validateImportedConfigPayload({
      fields: { source: { type: 'normal', hidden: 'yes' } },
    })

    expect(accepted.ok).toBe(true)
    expect(rejected.ok).toBe(false)
  })

  test('rejects readOnly on wikidata-autosuggest fields', () => {
    const result = validateImportedConfigPayload({
      fields: {
        subject: {
          type: 'wikidata-autosuggest',
          readOnly: true,
        },
      },
    })

    expect(result.ok).toBe(false)
  })

  test('rejects non-string hint', () => {
    const result = validateImportedConfigPayload({
      fields: {
        species: {
          type: 'normal',
          hint: 123,
        },
      },
    })

    expect(result.ok).toBe(false)
  })

  test('accepts candidate config with target field and input type', () => {
    const result = validateImportedConfigPayload({
      fields: {
        title: {
          type: 'normal',
        },
        title_candidate: {
          type: 'candidate',
          candidate: {
            targetField: 'title',
            inputType: 'text',
          },
        },
      },
    })

    expect(result.ok).toBe(true)
  })

  test('rejects candidate config with missing target field', () => {
    const result = validateImportedConfigPayload({
      fields: {
        title: {
          type: 'normal',
        },
        title_candidate: {
          type: 'candidate',
          candidate: {
            targetField: '',
          },
        },
      },
    })

    expect(result.ok).toBe(false)
  })

  test('rejects candidate config targeting another candidate field', () => {
    const result = validateImportedConfigPayload({
      fields: {
        title: {
          type: 'normal',
        },
        first_candidate: {
          type: 'candidate',
          candidate: {
            targetField: 'title',
          },
        },
        second_candidate: {
          type: 'candidate',
          candidate: {
            targetField: 'first_candidate',
          },
        },
      },
    })

    expect(result.ok).toBe(false)
  })
})
