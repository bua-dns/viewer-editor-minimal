import { describe, expect, test, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { useOnlineSession } from './useOnlineSession'

const profile = { baseUrl: 'https://cms.example.org', configPath: '/api/viewer-setting' }
const settings = { itemsPath: '/api/items', fields: { title: { type: 'normal' } } }

function deferred() {
  let resolve
  const promise = new Promise((done) => {
    resolve = done
  })
  return { promise, resolve }
}

async function flush() {
  for (let i = 0; i < 5; i += 1) await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 0))
}

function createHarness({ configOnly = false } = {}) {
  const session = {
    appMode: ref('offline'),
    hasOnlineSession: ref(false),
    sessionUserId: ref(null),
    onlineConfigOnly: ref(configOnly),
    connectionProfile: ref(profile),
    token: ref('jwt'),
    primaryCollection: ref(''),
    secondaryCollections: ref([]),
  }
  session.isOnlineSession = { get value() { return session.appMode.value === 'online' && session.hasOnlineSession.value } }

  const settingsStore = {
    settings: ref(null),
    fetchOnlineSettings: vi.fn(async () => {
      settingsStore.settings.value = settings
      return { ok: true, settings, wording: { appTitle: { de: 'Online' } }, replacements: { a: 'b' }, mappings: [] }
    }),
    clearOnlineSettings: vi.fn(() => {
      settingsStore.settings.value = null
    }),
    markOnlineSettingsInvalid: vi.fn(),
  }
  const itemsStore = {
    itemsStatus: ref('idle'),
    activeItemsPath: ref('/api/items'),
    fetchOnlineItems: vi.fn(async () => ({ ok: true, items: [{ title: 'Eiche' }], itemsPath: '/api/items' })),
    fetchOnlineItemsForHierarchyLevel1: vi.fn(async ({ level1Value }) => ({
      ok: true,
      items: [{ title: `in ${level1Value}` }],
      itemsPath: '/api/items',
    })),
    searchOnlineItems: vi.fn(async () => ({ ok: true, items: [{ title: 'Treffer' }], itemsPath: '/api/items' })),
    clearOnlineItems: vi.fn(),
  }
  const viewerData = {
    rawItems: ref([]),
    searchQuery: ref(''),
    importFileName: ref(''),
    initializeFromJsonArray: vi.fn((items, fileName = '') => {
      viewerData.rawItems.value = items
      viewerData.searchQuery.value = ''
      viewerData.importFileName.value = fileName
    }),
  }
  const deps = {
    session,
    settingsStore,
    itemsStore,
    discardPendingChanges: vi.fn(),
    appConfig: {
      setOnlineWording: vi.fn(),
      clearOnlineWording: vi.fn(),
      setDataSourceViewerSettings: vi.fn(),
      clearDataSourceViewerSettings: vi.fn(),
    },
    userConfig: {
      applyImportedConfigPayload: vi.fn(() => ({ ok: true })),
      applyUserConfigToRawItems: vi.fn(),
      initializeUserConfig: vi.fn(),
    },
    viewerData,
    initializeReplacements: vi.fn(),
    confirmDiscard: vi.fn(async () => true),
    clearSelection: vi.fn(),
    hierarchy: {
      hasSelectedLevel1: ref(false),
      selectedLevel1: ref(''),
      expandInitial: vi.fn(),
      resetSelection: vi.fn(),
    },
    loadStructuredFieldKeys: vi.fn(async () => []),
    onSettingsLoaded: vi.fn(),
    onConfigApplied: vi.fn(),
    onDataSourceClosed: vi.fn(),
  }
  return { deps, onlineSession: useOnlineSession(deps) }
}

async function goOnline(deps) {
  deps.session.appMode.value = 'online'
  deps.session.hasOnlineSession.value = true
  await flush()
}

function titles(deps) {
  return deps.viewerData.rawItems.value.map((item) => item.title)
}

describe('useOnlineSession: opening and closing the data source', () => {
  test('a session loads the settings with the connection, then the items', async () => {
    const { deps } = createHarness()
    await goOnline(deps)

    expect(deps.settingsStore.fetchOnlineSettings).toHaveBeenCalledWith(
      expect.objectContaining({ profile, token: 'jwt', primaryCollection: '', secondaryCollections: [] }),
    )
    expect(deps.appConfig.setOnlineWording).toHaveBeenCalledWith({ appTitle: { de: 'Online' } })
    expect(deps.initializeReplacements).toHaveBeenCalledWith({ a: 'b' })
    expect(deps.onSettingsLoaded).toHaveBeenCalled()
    expect(deps.appConfig.setDataSourceViewerSettings).toHaveBeenCalledWith(settings)
    expect(deps.onConfigApplied).toHaveBeenCalled()
    expect(deps.itemsStore.fetchOnlineItems).toHaveBeenCalledWith(expect.objectContaining({ settings, profile, token: 'jwt' }))
    expect(titles(deps)).toEqual(['Eiche'])
    expect(deps.discardPendingChanges).toHaveBeenCalledWith({ reason: 'reinit' })
    expect(deps.hierarchy.resetSelection).toHaveBeenCalled()
  })

  test('Configuration only loads the settings but no items', async () => {
    const { deps } = createHarness({ configOnly: true })
    await goOnline(deps)

    expect(deps.settingsStore.fetchOnlineSettings).toHaveBeenCalled()
    expect(deps.onConfigApplied).toHaveBeenCalled()
    expect(deps.itemsStore.fetchOnlineItems).not.toHaveBeenCalled()
    expect(titles(deps)).toEqual([])
  })

  test('with a hierarchy the item load brings no items', async () => {
    const { deps } = createHarness()
    deps.itemsStore.fetchOnlineItems.mockResolvedValueOnce({ ok: true, items: [], itemsPath: '/api/items', hierarchyEnabled: true })
    await goOnline(deps)
    expect(titles(deps)).toEqual([])
    expect(deps.viewerData.initializeFromJsonArray).toHaveBeenLastCalledWith([], 'online:/api/items')
  })

  test('a failed settings fetch clears the wording and viewer settings and loads no items', async () => {
    const { deps } = createHarness()
    deps.settingsStore.fetchOnlineSettings.mockResolvedValueOnce({ ok: false, error: 'down' })
    await goOnline(deps)

    expect(deps.appConfig.clearOnlineWording).toHaveBeenCalled()
    expect(deps.appConfig.clearDataSourceViewerSettings).toHaveBeenCalled()
    expect(deps.appConfig.setDataSourceViewerSettings).not.toHaveBeenCalled()
    expect(deps.itemsStore.fetchOnlineItems).not.toHaveBeenCalled()
  })

  test('an invalid settings config marks the settings invalid and loads no items', async () => {
    const { deps } = createHarness()
    deps.userConfig.applyImportedConfigPayload.mockReturnValueOnce({ ok: false, error: 'config.fields' })
    await goOnline(deps)

    expect(deps.settingsStore.markOnlineSettingsInvalid).toHaveBeenCalledWith('config.fields')
    expect(deps.appConfig.clearDataSourceViewerSettings).toHaveBeenCalled()
    expect(deps.appConfig.setDataSourceViewerSettings).not.toHaveBeenCalled()
    expect(deps.itemsStore.fetchOnlineItems).not.toHaveBeenCalled()
  })

  test('leaving online mode tears the data source down', async () => {
    const { deps } = createHarness()
    await goOnline(deps)
    deps.session.appMode.value = 'offline'
    await flush()

    expect(deps.onDataSourceClosed).toHaveBeenCalled()
    expect(deps.appConfig.clearOnlineWording).toHaveBeenCalled()
    expect(deps.appConfig.clearDataSourceViewerSettings).toHaveBeenCalled()
    expect(deps.settingsStore.clearOnlineSettings).toHaveBeenCalled()
    expect(deps.itemsStore.clearOnlineItems).toHaveBeenCalled()
    expect(deps.discardPendingChanges).toHaveBeenCalledWith({ reason: 'teardown' })
    expect(titles(deps)).toEqual([])
    expect(deps.viewerData.importFileName.value).toBe('')
  })

  // Otherwise a file without a config, opened next, would inherit the fields of the Strapi project.
  test('leaving online mode also drops the field config of the online data source', async () => {
    const { deps } = createHarness()
    await goOnline(deps)
    deps.userConfig.initializeUserConfig.mockClear()
    deps.session.appMode.value = 'offline'
    await flush()

    expect(deps.userConfig.initializeUserConfig).toHaveBeenCalledTimes(1)
  })

  test('closing keeps a file loaded offline', async () => {
    const { deps } = createHarness()
    deps.viewerData.initializeFromJsonArray([{ title: 'Datei' }], 'local.json')
    deps.session.connectionProfile.value = { ...deps.session.connectionProfile.value, baseUrl: 'http://other' }
    await flush()

    expect(deps.settingsStore.clearOnlineSettings).toHaveBeenCalled()
    expect(titles(deps)).toEqual(['Datei'])
    expect(deps.userConfig.initializeUserConfig).not.toHaveBeenCalled()
  })

  test('a load overtaken by a mode switch writes nothing and clears what was written', async () => {
    const { deps } = createHarness()
    const settingsAnswer = deferred()
    deps.settingsStore.fetchOnlineSettings.mockReturnValueOnce(settingsAnswer.promise)
    await goOnline(deps)
    deps.session.appMode.value = 'offline'
    await flush()
    deps.onDataSourceClosed.mockClear()

    settingsAnswer.resolve({ ok: true, settings, wording: {}, replacements: {} })
    await flush()

    expect(deps.appConfig.setOnlineWording).not.toHaveBeenCalled()
    expect(deps.itemsStore.fetchOnlineItems).not.toHaveBeenCalled()
    // The stale run may have written the stores before the check; it closes them again.
    expect(deps.onDataSourceClosed).toHaveBeenCalledTimes(1)
  })

  test('another user reloads the data source; the same user does not', async () => {
    const { deps } = createHarness()
    deps.session.sessionUserId.value = 7
    await goOnline(deps)
    expect(deps.settingsStore.fetchOnlineSettings).toHaveBeenCalledTimes(1)

    deps.session.sessionUserId.value = 8
    await flush()
    expect(deps.settingsStore.fetchOnlineSettings).toHaveBeenCalledTimes(2)
  })
})

describe('useOnlineSession: replacing the loaded items', () => {
  test('a bucket load asks, clears the selection and replaces the items', async () => {
    const { deps, onlineSession } = createHarness()
    await goOnline(deps)

    const isLoaded = await onlineSession.loadHierarchyBucket('Sachsen')

    expect(isLoaded).toBe(true)
    expect(deps.confirmDiscard).toHaveBeenCalledWith('bucket-switch')
    expect(deps.clearSelection).toHaveBeenCalled()
    expect(deps.itemsStore.fetchOnlineItemsForHierarchyLevel1).toHaveBeenCalledWith(
      expect.objectContaining({ settings, profile, token: 'jwt', level1Value: 'Sachsen' }),
    )
    expect(titles(deps)).toEqual(['in Sachsen'])
    expect(deps.discardPendingChanges).toHaveBeenLastCalledWith({ reason: 'bucket-switch' })
  })

  test('a declined discard leaves the items unchanged', async () => {
    const { deps, onlineSession } = createHarness()
    await goOnline(deps)
    deps.confirmDiscard.mockResolvedValueOnce(false)
    deps.discardPendingChanges.mockClear()

    expect(await onlineSession.loadHierarchyBucket('Sachsen')).toBe(false)
    expect(titles(deps)).toEqual(['Eiche'])
    expect(deps.clearSelection).not.toHaveBeenCalled()
    expect(deps.discardPendingChanges).not.toHaveBeenCalled()
  })

  test('without loaded settings nothing is loaded', async () => {
    const { deps, onlineSession } = createHarness()
    expect(await onlineSession.loadHierarchyBucket('Sachsen')).toBe(false)
    expect(deps.confirmDiscard).not.toHaveBeenCalled()
  })

  test('an earlier bucket answering last writes nothing', async () => {
    const { deps, onlineSession } = createHarness()
    await goOnline(deps)
    const slow = deferred()
    deps.itemsStore.fetchOnlineItemsForHierarchyLevel1.mockReturnValueOnce(slow.promise)

    const first = onlineSession.loadHierarchyBucket('A')
    await flush()
    await onlineSession.loadHierarchyBucket('B')
    slow.resolve({ ok: true, items: [{ title: 'in A' }], itemsPath: '/api/items' })

    expect(await first).toBe(false)
    expect(titles(deps)).toEqual(['in B'])
  })

  test('a search keeps its query as the local filter over the hits', async () => {
    const { deps, onlineSession } = createHarness()
    await goOnline(deps)

    const result = await onlineSession.runOnlineSearch('eiche')

    expect(result.ok).toBe(true)
    expect(deps.confirmDiscard).toHaveBeenCalledWith('search')
    expect(deps.itemsStore.searchOnlineItems).toHaveBeenCalledWith(
      expect.objectContaining({ query: 'eiche', loadExcludedFieldKeys: deps.loadStructuredFieldKeys }),
    )
    expect(titles(deps)).toEqual(['Treffer'])
    expect(deps.viewerData.searchQuery.value).toBe('eiche')
  })

  test('returnToCategories reloads the selected bucket and opens its first group', async () => {
    const { deps, onlineSession } = createHarness()
    await goOnline(deps)
    deps.hierarchy.hasSelectedLevel1.value = true
    deps.hierarchy.selectedLevel1.value = 'Sachsen'

    expect(await onlineSession.returnToCategories()).toEqual({ ok: true })
    expect(titles(deps)).toEqual(['in Sachsen'])
    expect(deps.hierarchy.expandInitial).toHaveBeenCalled()
  })

  test('returnToCategories without a selected bucket empties the list', async () => {
    const { deps, onlineSession } = createHarness()
    await goOnline(deps)

    const result = await onlineSession.returnToCategories()

    expect(result.ok).toBe(true)
    expect(titles(deps)).toEqual([])
    expect(deps.hierarchy.expandInitial).not.toHaveBeenCalled()
  })

  test('isOnlineItemsLoading follows the items status only in an online session', async () => {
    const { deps, onlineSession } = createHarness()
    deps.itemsStore.itemsStatus.value = 'loading'
    expect(onlineSession.isOnlineItemsLoading.value).toBe(false)
    deps.settingsStore.fetchOnlineSettings.mockReturnValueOnce(new Promise(() => {}))
    await goOnline(deps)
    expect(onlineSession.isOnlineItemsLoading.value).toBe(true)
  })
})
