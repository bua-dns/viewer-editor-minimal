import { describe, expect, test, vi } from 'vitest'
import { checkDataModelImplementationInStrapi } from './strapiDataModelCheck'

const profile = { baseUrl: 'https://cms.example.org/project', configPath: '/api/viewer-setting' }

function json(body, status = 200) {
  return { ok: status < 400, status, json: async () => body }
}

function itemsResponse(rows) {
  return json({ data: rows, meta: { pagination: { pageCount: 1 } } })
}

const wikidataFields = { label: { type: 'normal' }, locations: { type: 'wikidata-autosuggest' } }

describe('checkDataModelImplementationInStrapi', () => {
  test('v1: reports entities that use wikidata_id instead of id + label', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(json({ data: { settings: { itemsPath: '/api/index-cards', fields: wikidataFields } } }))
      .mockResolvedValueOnce(itemsResponse([{ documentId: 'doc-1', locations: [{ wikidata_id: 'Q146351', label: 'Liberec' }] }]))

    const result = await checkDataModelImplementationInStrapi({ profile, token: 'jwt-1' })

    expect(result.ok).toBe(false)
    expect(result.status).toBe('error')
    expect(result.collections).toHaveLength(1)
    const [collection] = result.collections
    expect(collection.collectionId).toBe('')
    expect(collection.probePath).toContain('populate%5B0%5D=locations')
    expect(collection.checks[0].message).toContain('wikidata_id')
  })

  test('drops a populate key Strapi rejects and reports a warning', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(json({ data: { settings: { itemsPath: '/api/index-cards', fields: { location: { type: 'wikidata-autosuggest' } } } } }))
      .mockResolvedValueOnce(json({ error: { message: 'Invalid key location' } }, 400))
      .mockResolvedValueOnce(itemsResponse([{ documentId: 'doc-1', location: [] }]))

    const result = await checkDataModelImplementationInStrapi({ profile, token: 'jwt-1' })

    expect(result.ok).toBe(true)
    expect(result.status).toBe('warning')
    expect(result.collections[0].droppedPopulateKeys).toEqual(['location'])
    expect(result.collections[0].probePath).not.toContain('populate%5B0%5D=location')
  })

  test('v2: checks the primary and every secondary collection, not the legacy settings (review F2)', async () => {
    const record = {
      settings: { itemsPath: '/api/legacy', fields: {} },
      index_cards: { itemsPath: '/api/index-cards', fields: wikidataFields },
      collection_items: { itemsPath: '/api/collection-items', fields: { label: { type: 'normal' } } },
    }
    globalThis.fetch = vi.fn(async (url) => {
      const path = new URL(url).pathname
      if (path.endsWith('/api/viewer-setting')) return json({ data: record })
      if (path.endsWith('/api/index-cards')) return itemsResponse([{ documentId: 'c1', locations: [{ id: 'Q1', label: 'A' }] }])
      if (path.endsWith('/api/collection-items')) return itemsResponse([{ documentId: 'i1', label: 'x' }])
      return json({ error: { message: `unexpected ${path}` } }, 404)
    })

    const result = await checkDataModelImplementationInStrapi({
      profile,
      primaryCollection: 'index_cards',
      secondaryCollections: ['collection_items'],
    })

    expect(result.status).toBe('ok')
    expect(result.collections.map((collection) => [collection.collectionId, collection.itemsPath])).toEqual([
      ['index_cards', '/api/index-cards'],
      ['collection_items', '/api/collection-items'],
    ])
    expect(result.collections[0].checks[0].status).toBe('ok')
    const requestedPaths = globalThis.fetch.mock.calls.map(([url]) => new URL(url).pathname)
    expect(requestedPaths).not.toContain('/project/api/legacy')
  })

  test('v2: a record without the legacy settings is checked too', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(json({ data: { index_cards: { itemsPath: '/api/index-cards', fields: {} } } }))
      .mockResolvedValueOnce(itemsResponse([]))

    const result = await checkDataModelImplementationInStrapi({ profile, primaryCollection: 'index_cards' })

    expect(result.ok).toBe(true)
    expect(result.collections[0]).toMatchObject({ collectionId: 'index_cards', wikidataFieldKeys: [], rowCount: 0 })
  })

  test('v2: a missing secondary attribute is an error of that collection', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(json({ data: { index_cards: { itemsPath: '/api/index-cards', fields: {} } } }))
      .mockResolvedValueOnce(itemsResponse([]))

    const result = await checkDataModelImplementationInStrapi({
      profile,
      primaryCollection: 'index_cards',
      secondaryCollections: ['collection_items'],
    })

    expect(result.ok).toBe(false)
    expect(result.collections[1].collectionId).toBe('collection_items')
    expect(result.collections[1].checks[0].message).toContain('no JSON attribute "collection_items"')
    expect(globalThis.fetch).toHaveBeenCalledTimes(2)
  })

  test('a collection without itemsPath is reported, not thrown', async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce(json({ data: { settings: { fields: {} } } }))

    const result = await checkDataModelImplementationInStrapi({ profile })

    expect(result.status).toBe('error')
    expect(result.collections[0].checks[0].message).toContain('itemsPath')
  })

  test('fails once on a non-JSON answer', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(json({ data: { settings: { itemsPath: '/api/index-cards' } } }))
      .mockResolvedValue({ ok: true, status: 200, json: async () => null })

    await expect(checkDataModelImplementationInStrapi({ profile, token: 'jwt-1' })).rejects.toThrow('not JSON')
    expect(globalThis.fetch).toHaveBeenCalledTimes(2)
  })

  describe('date fields (review F2)', () => {
    const dateFields = { label: { type: 'normal' }, dating: { type: 'date' } }

    async function checkDating(row, { rejectPopulate = false } = {}) {
      const fetch = vi.fn().mockResolvedValueOnce(json({ data: { settings: { itemsPath: '/api/index-cards', fields: dateFields } } }))
      if (rejectPopulate) fetch.mockResolvedValueOnce(json({ error: { message: 'Invalid key dating' } }, 400))
      fetch.mockResolvedValueOnce(itemsResponse([row]))
      globalThis.fetch = fetch
      const [collection] = (await checkDataModelImplementationInStrapi({ profile, token: 'jwt-1' })).collections
      return collection
    }

    test('populates the date field and accepts the component with three text parts', async () => {
      const collection = await checkDating({
        documentId: 'doc-1',
        dating: { id: 4, date_display: 'um 1850', date_earliest: '1845', date_latest: null },
      })

      expect(collection.probePath).toContain('populate%5B0%5D=dating')
      expect(collection.dateFieldKeys).toEqual(['dating'])
      expect(collection.status).toBe('ok')
    })

    test('a plain text attribute instead of a component is an error, also after the populate key was dropped', async () => {
      const collection = await checkDating({ documentId: 'doc-1', dating: 'um 1850' }, { rejectPopulate: true })

      expect(collection.status).toBe('error')
      expect(collection.droppedPopulateKeys).toEqual(['dating'])
      expect(collection.checks[0].message).toContain('must be a component')
    })

    test('names missing parts and parts that are no text', async () => {
      const missing = await checkDating({ documentId: 'doc-1', dating: { date_display: '1850' } })
      expect(missing.checks[0].message).toContain('lacks date_earliest, date_latest')

      const numeric = await checkDating({ documentId: 'doc-1', dating: { date_display: '1850', date_earliest: 1845, date_latest: 1855 } })
      expect(numeric.checks[0].message).toContain('date_earliest, date_latest must be text fields')
    })

    test('an empty component is a warning, a missing field an error', async () => {
      expect((await checkDating({ documentId: 'doc-1', dating: null })).status).toBe('warning')
      expect((await checkDating({ documentId: 'doc-1' })).status).toBe('error')
    })
  })
})
