import { describe, expect, test, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { useHierarchyNavigation } from './useHierarchyNavigation'

const woods = [
  { title: 'Eiche', region: 'Brandenburg', site: 'Lebus' },
  { title: 'Kiefer', region: 'Brandenburg', site: 'Lebus' },
  { title: 'Linde', region: 'Brandenburg', site: 'Oderberg' },
  { title: 'Buche', region: 'Sachsen', site: 'Dresden' },
]

function createHarness({ online = false, items = woods, loadBucket } = {}) {
  const deps = {
    isOnlineSession: ref(online),
    onlineSettings: ref(online ? { hierarchyFields: ['region', 'site'] } : null),
    appliedHierarchyFields: ref(online ? [] : ['region', 'site']),
    appliedFirstLevelStaticList: ref([]),
    rawItems: ref(items.map((item) => ({ ...item }))),
    onlineLevel1Options: ref(online ? [{ value: 'Brandenburg' }, { value: 'Sachsen' }] : []),
    onlineSelectedLevel1Value: ref(''),
    loadBucket: loadBucket || vi.fn(async () => true),
    clearSelection: vi.fn(),
    clearSearchResults: vi.fn(),
  }
  return { deps, hierarchy: useHierarchyNavigation(deps) }
}

describe('useHierarchyNavigation offline', () => {
  test('reads the fields from the applied config and counts the boxes from the items', () => {
    const { hierarchy } = createHarness()
    expect(hierarchy.hierarchyEnabled.value).toBe(true)
    expect(hierarchy.hierarchyFields.value).toEqual(['region', 'site'])
    expect(hierarchy.level1Options.value.map((entry) => [entry.value, entry.count])).toEqual([
      ['Brandenburg', 3],
      ['Sachsen', 1],
    ])
  })

  test('selecting a box opens its first level-2 group without loading anything', async () => {
    const { deps, hierarchy } = createHarness()
    await hierarchy.selectLevel1('Brandenburg')

    expect(deps.loadBucket).not.toHaveBeenCalled()
    expect(deps.clearSelection).toHaveBeenCalledTimes(1)
    expect(deps.clearSearchResults).toHaveBeenCalled()
    expect(hierarchy.hasSelectedLevel1.value).toBe(true)
    expect(hierarchy.selectedLevel1.value).toBe('Brandenburg')
    expect(deps.onlineSelectedLevel1Value.value).toBe('')
    expect(hierarchy.expandedLevel2Values.value).toEqual(['Lebus'])
  })

  test('removing the hierarchy fields through an applied config resets the selection', async () => {
    const { deps, hierarchy } = createHarness()
    await hierarchy.selectLevel1('Brandenburg')
    deps.clearSearchResults.mockClear()

    deps.appliedHierarchyFields.value = []
    await nextTick()

    expect(hierarchy.hierarchyEnabled.value).toBe(false)
    expect(hierarchy.hasSelectedLevel1.value).toBe(false)
    expect(hierarchy.selectedLevel1.value).toBe('')
    expect(hierarchy.expandedLevel2Values.value).toEqual([])
    expect(deps.clearSearchResults).toHaveBeenCalled()
  })

  test('a box that loses its last item closes', async () => {
    const { deps, hierarchy } = createHarness()
    await hierarchy.selectLevel1('Sachsen')

    deps.rawItems.value[3].region = 'Brandenburg'
    deps.rawItems.value = [...deps.rawItems.value]
    await nextTick()

    expect(hierarchy.hasSelectedLevel1.value).toBe(false)
    expect(hierarchy.selectedLevel1.value).toBe('')
  })

  test('the unassigned box (empty string) is a valid selection', async () => {
    const { deps, hierarchy } = createHarness({ items: [...woods, { title: 'Ahorn', region: '', site: '' }] })
    await hierarchy.selectLevel1('')
    deps.rawItems.value = [...deps.rawItems.value]
    await nextTick()

    expect(hierarchy.hasSelectedLevel1.value).toBe(true)
    expect(hierarchy.selectedLevel1.value).toBe('')
    expect(hierarchy.expandedLevel2Values.value).toEqual([''])
  })

  test('selecting is ignored while the hierarchy is off', async () => {
    const { deps, hierarchy } = createHarness()
    deps.appliedHierarchyFields.value = ['region']
    await hierarchy.selectLevel1('Brandenburg')
    expect(hierarchy.hasSelectedLevel1.value).toBe(false)
    expect(deps.clearSelection).not.toHaveBeenCalled()
  })
})

describe('useHierarchyNavigation online', () => {
  test('reads the fields from the settings and the boxes from the server', () => {
    const { hierarchy } = createHarness({ online: true })
    expect(hierarchy.hierarchyFields.value).toEqual(['region', 'site'])
    expect(hierarchy.level1Options.value.map((entry) => entry.value)).toEqual(['Brandenburg', 'Sachsen'])
  })

  test('selecting a box loads it and then opens its first group', async () => {
    const { deps, hierarchy } = createHarness({ online: true })
    await hierarchy.selectLevel1('  Brandenburg ')

    expect(deps.loadBucket).toHaveBeenCalledWith('Brandenburg')
    expect(deps.clearSelection).not.toHaveBeenCalled()
    expect(hierarchy.selectedLevel1.value).toBe('Brandenburg')
    expect(deps.onlineSelectedLevel1Value.value).toBe('Brandenburg')
    expect(hierarchy.expandedLevel2Values.value).toEqual(['Lebus'])
  })

  test('a failed or declined load leaves the selection unchanged', async () => {
    const loadBucket = vi.fn(async () => true)
    const { deps, hierarchy } = createHarness({ online: true, loadBucket })
    await hierarchy.selectLevel1('Brandenburg')
    hierarchy.collapseAllLevel2()
    deps.clearSearchResults.mockClear()

    loadBucket.mockResolvedValueOnce(false)
    await hierarchy.selectLevel1('Sachsen')

    expect(hierarchy.selectedLevel1.value).toBe('Brandenburg')
    expect(hierarchy.hasSelectedLevel1.value).toBe(true)
    expect(hierarchy.expandedLevel2Values.value).toEqual([])
    expect(deps.clearSearchResults).not.toHaveBeenCalled()
  })

  test('boxes from the server do not invalidate the selection', async () => {
    const { deps, hierarchy } = createHarness({ online: true })
    await hierarchy.selectLevel1('Brandenburg')
    deps.onlineLevel1Options.value = [{ value: 'Sachsen' }]
    await nextTick()
    expect(hierarchy.hasSelectedLevel1.value).toBe(true)
  })

  test('settings without a hierarchy reset the selection', async () => {
    const { deps, hierarchy } = createHarness({ online: true })
    await hierarchy.selectLevel1('Brandenburg')
    deps.onlineSettings.value = { hierarchyFields: [] }
    await nextTick()
    expect(hierarchy.hasSelectedLevel1.value).toBe(false)
    expect(deps.onlineSelectedLevel1Value.value).toBe('')
  })
})

describe('useHierarchyNavigation level 2', () => {
  test('toggling opens and closes a group; collapse all closes every group', async () => {
    const { hierarchy } = createHarness()
    await hierarchy.selectLevel1('Brandenburg')

    hierarchy.toggleLevel2('Oderberg')
    expect(hierarchy.expandedLevel2Values.value).toEqual(['Lebus', 'Oderberg'])
    hierarchy.toggleLevel2('Lebus')
    expect(hierarchy.expandedLevel2Values.value).toEqual(['Oderberg'])
    hierarchy.collapseAllLevel2()
    expect(hierarchy.expandedLevel2Values.value).toEqual([])
  })

  test('after collapse all, adding an item leaves every group collapsed', async () => {
    const { deps, hierarchy } = createHarness()
    await hierarchy.selectLevel1('Brandenburg')
    await nextTick()
    hierarchy.collapseAllLevel2()

    deps.rawItems.value = [...deps.rawItems.value, { title: 'Ulme', region: 'Brandenburg', site: '' }]
    await nextTick()

    expect(hierarchy.expandedLevel2Values.value).toEqual([])
  })

  test('editing a level-2 value at the same item count drops the group that is gone', async () => {
    const { deps, hierarchy } = createHarness()
    await hierarchy.selectLevel1('Brandenburg')
    hierarchy.toggleLevel2('Oderberg')
    await nextTick()

    deps.rawItems.value[2].site = 'Lebus'
    deps.rawItems.value = [...deps.rawItems.value]
    await nextTick()

    expect(hierarchy.expandedLevel2Values.value).toEqual(['Lebus'])
  })

  test('expandInitial opens the first group again, or none when the box is empty', async () => {
    const { deps, hierarchy } = createHarness({ online: true })
    await hierarchy.selectLevel1('Brandenburg')
    hierarchy.collapseAllLevel2()

    hierarchy.expandInitial()
    expect(hierarchy.expandedLevel2Values.value).toEqual(['Lebus'])

    deps.rawItems.value = []
    hierarchy.expandInitial()
    expect(hierarchy.expandedLevel2Values.value).toEqual([])
  })

  test('resetSelection closes the box and clears the search results', async () => {
    const { deps, hierarchy } = createHarness()
    await hierarchy.selectLevel1('Brandenburg')
    deps.clearSearchResults.mockClear()

    hierarchy.resetSelection()

    expect(hierarchy.hasSelectedLevel1.value).toBe(false)
    expect(hierarchy.selectedLevel1.value).toBe('')
    expect(hierarchy.expandedLevel2Values.value).toEqual([])
    expect(deps.clearSearchResults).toHaveBeenCalledTimes(1)
  })
})
