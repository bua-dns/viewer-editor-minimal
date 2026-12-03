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
})
