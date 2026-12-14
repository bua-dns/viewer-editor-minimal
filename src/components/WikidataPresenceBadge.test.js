// @vitest-environment jsdom
import { mount } from '@vue/test-utils'
import { describe, expect, test } from 'vitest'
import WikidataPresenceBadge from './WikidataPresenceBadge.vue'
import { useWikidataPresenceStore } from '../stores/useWikidataPresenceStore'

const providers = [{ wikidataLookup: (item) => ({ property: 'P14780', value: item.sdl }) }]

async function checkWith(found) {
  await useWikidataPresenceStore().checkItemsOnWikidata(
    [{ sdl: '1.01' }, { sdl: '2.01' }, { sdl: '3.01' }],
    { providers, lookup: async () => new Map(found) },
  )
}

describe('WikidataPresenceBadge', () => {
  test('links an item found on Wikidata to it; nothing for the others', async () => {
    await checkWith([['P14780=1.01', ['Q142450999']]])

    const badge = mount(WikidataPresenceBadge, { props: { item: { sdl: '1.01' }, providers } }).find('a')
    expect(badge.text()).toBe('auf Wikidata')
    expect(badge.attributes('href')).toBe('https://www.wikidata.org/wiki/Q142450999')
    expect(badge.attributes('title')).toBe('Q142450999')
    expect(mount(WikidataPresenceBadge, { props: { item: { sdl: '2.01' }, providers } }).text()).toBe('')
  })

  test('names every item when the identifier is on Wikidata more than once', async () => {
    await checkWith([['P14780=3.01', ['Q1', 'Q2']]])

    const badge = mount(WikidataPresenceBadge, { props: { item: { sdl: '3.01' }, providers } }).find('a')
    expect(badge.text()).toBe('auf Wikidata (2×)')
    expect(badge.attributes('title')).toBe('mehrfach auf Wikidata: Q1, Q2')
  })
})
