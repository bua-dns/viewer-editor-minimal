import { describe, expect, test, vi } from 'vitest'
import { useWikidataPresenceStore } from './useWikidataPresenceStore'

const provider = {
  wikidataLookup: (item) => (item.sdl ? { property: 'P14780', value: item.sdl } : null),
}
const providers = [provider]

describe('useWikidataPresenceStore', () => {
  test('marks the items found on Wikidata and counts them', async () => {
    const store = useWikidataPresenceStore()
    const lookup = vi.fn(async () => new Map([['P14780=1.01', ['Q1']]]))
    const items = [{ sdl: '1.01' }, { sdl: '2.01' }, { name: 'without SDL ID' }]

    await store.checkItemsOnWikidata(items, { providers, lookup })

    expect(lookup.mock.calls[0][0]).toEqual(new Map([['P14780', ['1.01', '2.01']]]))
    expect(store.status.value).toBe('done')
    expect(store.checkedCount.value).toBe(2)
    expect(store.foundCount.value).toBe(1)
    expect(store.wikidataIdsOf(items[0], providers)).toEqual(['Q1'])
    expect(store.wikidataIdsOf(items[1], providers)).toEqual([])
    expect(store.wikidataIdsOf(items[2], providers)).toEqual([])
  })

  test('nothing to check: no request, and an earlier result is cleared', async () => {
    const store = useWikidataPresenceStore()
    await store.checkItemsOnWikidata([{ sdl: '1.01' }], { providers, lookup: async () => new Map([['P14780=1.01', ['Q1']]]) })
    const lookup = vi.fn()

    await store.checkItemsOnWikidata([{ name: 'x' }], { providers, lookup })

    expect(lookup).not.toHaveBeenCalled()
    expect(store.status.value).toBe('idle')
    expect(store.wikidataIdsOf({ sdl: '1.01' }, providers)).toEqual([])
  })

  test('a failed check reports the error and marks nothing', async () => {
    const store = useWikidataPresenceStore()
    await store.checkItemsOnWikidata([{ sdl: '1.01' }], {
      providers,
      lookup: async () => { throw new Error('HTTP 500') },
    })
    expect(store.status.value).toBe('failed')
    expect(store.errorMessage.value).toBe('HTTP 500')
    expect(store.wikidataIdsOf({ sdl: '1.01' }, providers)).toEqual([])
  })

  test('a newer check wins over one still running', async () => {
    const store = useWikidataPresenceStore()
    let finishFirst
    const first = store.checkItemsOnWikidata([{ sdl: '1.01' }], {
      providers,
      lookup: () => new Promise((resolve) => { finishFirst = resolve }),
    })
    await store.checkItemsOnWikidata([{ sdl: '2.01' }], { providers, lookup: async () => new Map([['P14780=2.01', ['Q2']]]) })
    finishFirst(new Map([['P14780=1.01', ['Q1']]]))
    await first

    expect(store.wikidataIdsOf({ sdl: '1.01' }, providers)).toEqual([])
    expect(store.wikidataIdsOf({ sdl: '2.01' }, providers)).toEqual(['Q2'])
    expect(store.status.value).toBe('done')
  })
})
