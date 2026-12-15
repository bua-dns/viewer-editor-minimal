import { describe, expect, test, vi } from 'vitest'
import { useWikidataPresenceStore } from './useWikidataPresenceStore'

// A linked item is looked up by its Q-id, the others by their SDL ID.
const provider = {
  wikidataLookup: (item) => {
    if (item.linked) return { itemId: item.linked }
    return item.sdl ? { property: 'P14780', value: item.sdl } : null
  },
}
const providers = [provider]

describe('useWikidataPresenceStore', () => {
  test('marks the items found on Wikidata and counts them', async () => {
    const store = useWikidataPresenceStore()
    const find = vi.fn(async () => new Map([['P14780=1.01', ['Q1']], ['Q7', ['Q7']]]))
    const items = [{ sdl: '1.01' }, { sdl: '2.01' }, { name: 'without SDL ID' }, { linked: 'Q7' }, { linked: 'Q8' }]

    await store.checkItemsOnWikidata(items, { providers, find })

    expect(find.mock.calls[0][0]).toEqual({ statements: new Map([['P14780', ['1.01', '2.01']]]), itemIds: ['Q7', 'Q8'] })
    expect(store.status.value).toBe('done')
    expect(store.checkedCount.value).toBe(4)
    expect(store.foundCount.value).toBe(2)
    expect(store.wikidataIdsOf(items[0], providers)).toEqual(['Q1'])
    expect(store.wikidataIdsOf(items[1], providers)).toEqual([])
    expect(store.wikidataIdsOf(items[2], providers)).toEqual([])
    expect(store.wikidataIdsOf(items[3], providers)).toEqual(['Q7'])
    expect(store.wikidataIdsOf(items[4], providers)).toEqual([])
  })

  test('nothing to check: no request, and an earlier result is cleared', async () => {
    const store = useWikidataPresenceStore()
    await store.checkItemsOnWikidata([{ sdl: '1.01' }], { providers, find: async () => new Map([['P14780=1.01', ['Q1']]]) })
    const find = vi.fn()

    await store.checkItemsOnWikidata([{ name: 'x' }], { providers, find })

    expect(find).not.toHaveBeenCalled()
    expect(store.status.value).toBe('idle')
    expect(store.wikidataIdsOf({ sdl: '1.01' }, providers)).toEqual([])
  })

  test('a failed check reports the error and marks nothing', async () => {
    const store = useWikidataPresenceStore()
    await store.checkItemsOnWikidata([{ sdl: '1.01' }], {
      providers,
      find: async () => { throw new Error('HTTP 500') },
    })
    expect(store.status.value).toBe('failed')
    expect(store.errorMessage.value).toBe('HTTP 500')
    expect(store.wikidataIdsOf({ sdl: '1.01' }, providers)).toEqual([])
  })

  test('a lookup that appears later (value copied, item linked) is checked alone; earlier results stay', async () => {
    const store = useWikidataPresenceStore()
    const items = [{ sdl: '1.01' }, { name: 'not copied yet' }]
    await store.checkItemsOnWikidata(items, { providers, find: async () => new Map([['P14780=1.01', ['Q1']]]) })
    items[1].sdl = '2.01'
    const find = vi.fn(async () => new Map([['P14780=2.01', ['Q2']]]))

    await store.checkNewLookups(items, { providers, find })

    expect(find).toHaveBeenCalledTimes(1)
    expect(find.mock.calls[0][0]).toEqual({ statements: new Map([['P14780', ['2.01']]]), itemIds: [] })
    expect(store.wikidataIdsOf(items[0], providers)).toEqual(['Q1'])
    expect(store.wikidataIdsOf(items[1], providers)).toEqual(['Q2'])
    expect(store.checkedCount.value).toBe(2)
    expect(store.status.value).toBe('done')

    await store.checkNewLookups(items, { providers, find })
    expect(find).toHaveBeenCalledTimes(1)
  })

  test('recheck asks again for all items of the last check', async () => {
    const store = useWikidataPresenceStore()
    const items = [{ sdl: '1.01' }]
    await store.checkItemsOnWikidata(items, { providers, find: async () => new Map() })
    expect(store.wikidataIdsOf(items[0], providers)).toEqual([])

    const find = vi.fn(async () => new Map([['P14780=1.01', ['Q1']]]))
    await store.recheck({ providers, find })

    expect(find.mock.calls[0][0]).toEqual({ statements: new Map([['P14780', ['1.01']]]), itemIds: [] })
    expect(store.wikidataIdsOf(items[0], providers)).toEqual(['Q1'])
  })

  test('a new data source cancels a later check still running', async () => {
    const store = useWikidataPresenceStore()
    const items = [{ name: 'x' }]
    await store.checkItemsOnWikidata(items, { providers, find: async () => new Map() })
    items[0].sdl = '1.01'
    let finishLater
    const later = store.checkNewLookups(items, {
      providers,
      find: () => new Promise((resolve) => { finishLater = resolve }),
    })
    await store.checkItemsOnWikidata([{ sdl: '2.01' }], { providers, find: async () => new Map() })
    finishLater(new Map([['P14780=1.01', ['Q1']]]))
    await later

    expect(store.wikidataIdsOf({ sdl: '1.01' }, providers)).toEqual([])
    expect(store.status.value).toBe('done')
  })

  test('a newer check wins over one still running', async () => {
    const store = useWikidataPresenceStore()
    let finishFirst
    const first = store.checkItemsOnWikidata([{ sdl: '1.01' }], {
      providers,
      find: () => new Promise((resolve) => { finishFirst = resolve }),
    })
    await store.checkItemsOnWikidata([{ sdl: '2.01' }], { providers, find: async () => new Map([['P14780=2.01', ['Q2']]]) })
    finishFirst(new Map([['P14780=1.01', ['Q1']]]))
    await first

    expect(store.wikidataIdsOf({ sdl: '1.01' }, providers)).toEqual([])
    expect(store.wikidataIdsOf({ sdl: '2.01' }, providers)).toEqual(['Q2'])
    expect(store.status.value).toBe('done')
  })
})
