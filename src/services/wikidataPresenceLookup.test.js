import { afterEach, describe, expect, test, vi } from 'vitest'
import { findOnWikidata } from './wikidataPresenceLookup'

const entity = (qid) => ({ value: `http://www.wikidata.org/entity/${qid}` })

function sparqlAnswer(bindings) {
  return { ok: true, json: async () => ({ results: { bindings } }) }
}

const queryOf = (call) => new URL(call[0]).searchParams.get('query')

describe('findOnWikidata', () => {
  afterEach(() => vi.unstubAllGlobals())

  test('asks the Wikidata Query Service for statements and returns what was found', async () => {
    const fetchMock = vi.fn(async () => sparqlAnswer([{ item: entity('Q142450999'), value: { value: '902295.01' } }]))
    vi.stubGlobal('fetch', fetchMock)

    const found = await findOnWikidata({ statements: new Map([['P14780', ['902295.01', '907182.01']]]), itemIds: [] })

    expect(found).toEqual(new Map([['P14780=902295.01', ['Q142450999']]]))
    const url = new URL(fetchMock.mock.calls[0][0])
    expect(url.origin + url.pathname).toBe('https://query.wikidata.org/sparql')
    expect(url.searchParams.get('format')).toBe('json')
    expect(queryOf(fetchMock.mock.calls[0])).toContain('"907182.01"')
  })

  test('checks that linked items exist', async () => {
    const fetchMock = vi.fn(async () => sparqlAnswer([{ item: entity('Q5') }]))
    vi.stubGlobal('fetch', fetchMock)

    const found = await findOnWikidata({ statements: new Map(), itemIds: ['Q5', 'Q999999999999'] })

    expect(found).toEqual(new Map([['Q5', ['Q5']]]))
    expect(queryOf(fetchMock.mock.calls[0])).toContain('wd:Q5 wd:Q999999999999')
  })

  test('splits many values into several queries', async () => {
    const fetchMock = vi.fn(async () => sparqlAnswer([]))
    vi.stubGlobal('fetch', fetchMock)
    const values = Array.from({ length: 450 }, (_, index) => `${index}.01`)
    const itemIds = Array.from({ length: 201 }, (_, index) => `Q${index + 1}`)

    await findOnWikidata({ statements: new Map([['P14780', values]]), itemIds })

    expect(fetchMock).toHaveBeenCalledTimes(5)
  })

  test('a failing query rejects with the HTTP status', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 429 })))
    await expect(findOnWikidata({ statements: new Map([['P14780', ['1']]]), itemIds: [] })).rejects.toThrow('HTTP 429')
  })
})
