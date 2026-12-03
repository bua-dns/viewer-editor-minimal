import { describe, expect, test } from 'vitest'
import {
  buildItemsPathWithPopulate,
  buildPathWithAdditionalQueryParams,
  parseInvalidStrapiQueryKey,
  uniqueFieldNames,
} from './strapiQuery'

describe('buildItemsPathWithPopulate', () => {
  test('builds items path with populate[n] for complex fields', () => {
    const path = buildItemsPathWithPopulate('/api/index-cards?sort=label:asc', {
      page: 2,
      pageSize: 25,
      populateFields: ['locations', 'collectors'],
      fieldKeys: ['level_1'],
      filtersEq: { level_1: 'A' },
    })

    expect(path).toContain('sort=label%3Aasc')
    expect(path).toContain('pagination%5Bpage%5D=2')
    expect(path).toContain('pagination%5BpageSize%5D=25')
    expect(path).toContain('populate%5B0%5D=locations')
    expect(path).toContain('populate%5B1%5D=collectors')
    expect(path).toContain('fields%5B0%5D=level_1')
    expect(path).toContain('filters%5Blevel_1%5D%5B%24eq%5D=A')
  })

  test('builds a null-or-empty filter for filterEmptyField', () => {
    const path = buildItemsPathWithPopulate('/api/index-cards', { filterEmptyField: 'level_1' })
    const query = new URLSearchParams(path.split('?')[1])

    expect(query.get('filters[$or][0][level_1][$null]')).toBe('true')
    expect(query.get('filters[$or][1][level_1][$eq]')).toBe('')
  })

  test('numbers populate and fields without blanks or duplicates, and appends extra filter entries', () => {
    const path = buildItemsPathWithPopulate('/api/cards', {
      populateFields: [' places ', '', 'places', 'people'],
      fieldKeys: ['a', 'a'],
      extraFilterEntries: [['filters[label][$containsi]', 'oak']],
    })
    const query = new URLSearchParams(path.split('?')[1])

    expect(query.getAll('populate[0]')).toEqual(['places'])
    expect(query.get('populate[1]')).toBe('people')
    expect(query.has('populate[2]')).toBe(false)
    expect(query.has('fields[1]')).toBe(false)
    expect(query.get('filters[label][$containsi]')).toBe('oak')
  })
})

describe('buildPathWithAdditionalQueryParams', () => {
  test('keeps the existing query, drops the hash and skips blank keys', () => {
    expect(buildPathWithAdditionalQueryParams('/api/x?sort=a#top', [['b', 1], [' ', 2], ['c', null]])).toBe(
      '/api/x?sort=a&b=1&c=',
    )
  })

  test('returns the bare path when there is nothing to add', () => {
    expect(buildPathWithAdditionalQueryParams('/api/x', [])).toBe('/api/x')
  })
})

describe('parseInvalidStrapiQueryKey', () => {
  test('reads the rejected key from a Strapi error message', () => {
    expect(parseInvalidStrapiQueryKey(new Error('Invalid key locations'))).toBe('locations')
  })

  test('returns an empty string for other errors', () => {
    expect(parseInvalidStrapiQueryKey(new Error('Forbidden'))).toBe('')
    expect(parseInvalidStrapiQueryKey(null)).toBe('')
  })
})

test('uniqueFieldNames trims, drops blanks and duplicates, and tolerates non-arrays', () => {
  expect(uniqueFieldNames([' a', 'b', 'a ', '', null])).toEqual(['a', 'b'])
  expect(uniqueFieldNames(undefined)).toEqual([])
})
