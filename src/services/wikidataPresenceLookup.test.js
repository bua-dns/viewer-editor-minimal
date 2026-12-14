import { afterEach, describe, expect, test, vi } from 'vitest'
import { findItemsByStatements } from './wikidataPresenceLookup'

function sparqlAnswer(rows) {
  return {
    ok: true,
    json: async () => ({
      results: {
        bindings: rows.map(([qid, value]) => ({
          item: { value: `http://www.wikidata.org/entity/${qid}` },
          value: { value },
        })),
      },
    }),
  }
}

describe('findItemsByStatements', () => {
  afterEach(() => vi.unstubAllGlobals())

  test('asks the Wikidata Query Service and returns the statements found', async () => {
    const fetchMock = vi.fn(async () => sparqlAnswer([['Q142450999', '902295.01']]))
    vi.stubGlobal('fetch', fetchMock)

    const found = await findItemsByStatements(new Map([['P14780', ['902295.01', '907182.01']]]))

    expect(found).toEqual(new Map([['P14780=902295.01', ['Q142450999']]]))
    const url = new URL(fetchMock.mock.calls[0][0])
    expect(url.origin + url.pathname).toBe('https://query.wikidata.org/sparql')
    expect(url.searchParams.get('format')).toBe('json')
    expect(url.searchParams.get('query')).toContain('"907182.01"')
  })

  test('splits many values into several queries', async () => {
    const fetchMock = vi.fn(async () => sparqlAnswer([]))
    vi.stubGlobal('fetch', fetchMock)
    const values = Array.from({ length: 450 }, (_, index) => `${index}.01`)

    await findItemsByStatements(new Map([['P14780', values]]))

    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  test('a failing query rejects with the HTTP status', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 429 })))
    await expect(findItemsByStatements(new Map([['P14780', ['1']]]))).rejects.toThrow('HTTP 429')
  })
})
