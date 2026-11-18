import { describe, expect, test, vi } from 'vitest'
import { ref } from 'vue'
import { useConfigApply } from './useConfigApply'

const loadedSettings = {
  itemsPath: '/api/index-cards',
  scanField: 'scan_url',
  fields: { old: { type: 'normal' } },
  primaryColor: '#000000',
}

function createHarness({ mode = 'offline', dataMode = 'json', items = [{ title: 'Eiche' }], collectionLayout = false } = {}) {
  const deps = {
    appMode: ref(mode),
    isAuthenticated: ref(mode === 'online'),
    onlineSettings: ref(mode === 'online' ? loadedSettings : null),
    isCollectionLayout: ref(collectionLayout),
    hasData: ref(items.length > 0),
    rawItems: ref(items),
    isDirty: ref(false),
    dataMode: ref(dataMode),
    setDataMode: vi.fn((next) => {
      deps.dataMode.value = next
    }),
    canWriteOnlineSettings: ref(mode === 'online'),
    applyUserConfigToRawItems: vi.fn(),
    createUserConfigPayload: vi.fn(() => ({ fields: { title: { type: 'normal' } }, itemLabelField: 'title' })),
    dataSourceViewerSettings: ref({}),
    setDataSourceViewerSettings: vi.fn((next) => {
      deps.dataSourceViewerSettings.value = next
    }),
    persistSettings: vi.fn(async (settings) => ({ ok: true, settings })),
    t: (_key, fallback) => fallback,
  }
  return { deps, configApply: useConfigApply(deps) }
}

describe('useConfigApply: Konfiguration anwenden', () => {
  test('offline it applies the config, marks the data dirty and switches CSV to JSON', async () => {
    const { deps, configApply } = createHarness({ dataMode: 'csv' })
    await configApply.applyUserConfig()

    expect(deps.applyUserConfigToRawItems).toHaveBeenCalledWith(deps.rawItems.value)
    expect(deps.isDirty.value).toBe(true)
    expect(deps.setDataMode).toHaveBeenCalledWith('json')
    expect(deps.persistSettings).not.toHaveBeenCalled()
  })

  test('offline without data nothing is marked dirty', async () => {
    const { deps, configApply } = createHarness({ items: [] })
    await configApply.applyUserConfig()
    expect(deps.isDirty.value).toBe(false)
  })

  test('online it persists the merged settings and keeps itemsPath and scanField', async () => {
    const { deps, configApply } = createHarness({ mode: 'online' })
    await configApply.applyUserConfig()

    expect(deps.persistSettings).toHaveBeenCalledTimes(1)
    const [written] = deps.persistSettings.mock.calls[0]
    expect(written).toMatchObject({
      itemsPath: '/api/index-cards',
      scanField: 'scan_url',
      fields: { title: { type: 'normal' } },
      itemLabelField: 'title',
    })
  })

  test('without write access it does not persist', async () => {
    const { deps, configApply } = createHarness({ mode: 'online' })
    deps.canWriteOnlineSettings.value = false
    await configApply.applyUserConfig()
    expect(deps.persistSettings).not.toHaveBeenCalled()
  })

  test('the config tab works offline without data, online only with loaded settings', () => {
    const offline = createHarness({ items: [] })
    expect(offline.configApply.canConfigureWithoutData.value).toBe(true)
    expect(offline.configApply.configurationNoDataHint.value).toContain('No data loaded')

    const online = createHarness({ mode: 'online', items: [] })
    expect(online.configApply.canConfigureWithoutData.value).toBe(true)
    expect(online.configApply.configurationNoDataHint.value).toBe('')
    online.deps.onlineSettings.value = null
    expect(online.configApply.canConfigureWithoutData.value).toBe(false)
  })
})

describe('useConfigApply: viewer settings', () => {
  test('are refused without a data source', async () => {
    const { deps, configApply } = createHarness({ items: [] })
    expect(configApply.canEditViewerSettings.value).toBe(false)
    expect(await configApply.applyViewerSettings({ primaryColor: '#123456' })).toEqual({
      ok: false,
      reason: 'no-data-source',
    })
    expect(deps.setDataSourceViewerSettings).not.toHaveBeenCalled()
  })

  test('are refused in the collection layout, where the basic config decides', async () => {
    const { deps, configApply } = createHarness({ mode: 'online', collectionLayout: true })
    expect(configApply.viewerSettingsFromBasicConfig.value).toBe(true)
    expect(configApply.canEditViewerSettings.value).toBe(false)
    expect((await configApply.applyViewerSettings({ primaryColor: '#123456' })).ok).toBe(false)
    expect(deps.persistSettings).not.toHaveBeenCalled()
  })

  test('offline they mark the data dirty and switch CSV to JSON', async () => {
    const { deps, configApply } = createHarness({ dataMode: 'csv' })
    expect(await configApply.applyViewerSettings({ primaryColor: '#123456' })).toEqual({ ok: true })
    expect(deps.dataSourceViewerSettings.value).toEqual({ primaryColor: '#123456' })
    expect(deps.isDirty.value).toBe(true)
    expect(deps.dataMode.value).toBe('json')
  })

  test('online they are written with the settings in one request', async () => {
    const { deps, configApply } = createHarness({ mode: 'online' })
    const result = await configApply.applyViewerSettings({ primaryColor: '#123456' })

    expect(result.ok).toBe(true)
    expect(deps.persistSettings).toHaveBeenCalledTimes(1)
    expect(deps.persistSettings.mock.calls[0][0]).toMatchObject({ itemsPath: '/api/index-cards', primaryColor: '#123456' })
  })

  test('null removes every override', async () => {
    const { deps, configApply } = createHarness()
    deps.dataSourceViewerSettings.value = { primaryColor: '#123456' }
    await configApply.applyViewerSettings(null)
    expect(deps.setDataSourceViewerSettings).toHaveBeenCalledWith({})
  })
})
