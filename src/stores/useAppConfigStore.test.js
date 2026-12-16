import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { normalizeBasicConfig, useAppConfigStore } from './useAppConfigStore'
import { createLocalStorageMock } from '../../test/helpers/storageMock.js'

const shippedWording = JSON.parse(
  readFileSync(new URL('../../public/app-config/wording.json', import.meta.url), 'utf8'),
)

describe('useAppConfigStore wording merge', () => {
  beforeEach(() => {
    const store = useAppConfigStore()
    store.setLocalWording(shippedWording)
    store.setLanguage('de')
    store.clearOnlineWording()
  })

  test('uses local wording by default', () => {
    const store = useAppConfigStore()
    store.setLanguage('en')
    expect(store.t('appTitle', '')).toBe('Viewer Editor for Finding Aids')
  })

  test('overrides local wording with backend values per language', () => {
    const store = useAppConfigStore()

    store.setOnlineWording({
      appTitle: {
        de: 'Online Titel',
      },
    })

    store.setLanguage('de')
    expect(store.t('appTitle', '')).toBe('Online Titel')

    store.setLanguage('en')
    expect(store.t('appTitle', '')).toBe('Viewer Editor for Finding Aids')
  })

  test('accepts backend-only wording keys', () => {
    const store = useAppConfigStore()

    store.setOnlineWording({
      onlineOnlyKey: {
        de: 'Nur online',
        en: 'Online only',
      },
    })

    store.setLanguage('de')
    expect(store.t('onlineOnlyKey', '')).toBe('Nur online')
  })

  test('falls back to local wording after clearing backend wording', () => {
    const store = useAppConfigStore()
    store.setLanguage('en')

    store.setOnlineWording({
      appTitle: {
        en: 'Online title',
      },
    })
    expect(store.t('appTitle', '')).toBe('Online title')

    store.clearOnlineWording()
    expect(store.t('appTitle', '')).toBe('Viewer Editor for Finding Aids')
  })

  test('keeps local settings tab wording even with backend wording override', () => {
    const store = useAppConfigStore()

    store.setOnlineWording({
      tabDatabaseConnection: {
        de: 'Datenbankanbindung',
        en: 'Database link',
      },
    })

    store.setLanguage('de')
    expect(store.t('tabDatabaseConnection', '')).toBe('Einstellungen')
  })

  test('uses the inline fallback when no wording is loaded', () => {
    const store = useAppConfigStore()
    store.setLocalWording({})
    expect(store.t('appTitle', 'Fallback title')).toBe('Fallback title')
  })
})

describe('useAppConfigStore basic config', () => {
  const originalFetch = globalThis.fetch
  const originalLocalStorage = globalThis.localStorage

  const basicConfigPayload = {
    version: 1,
    connectionMode: 'offline',
    connectionProfile: {
      label: 'Shipped',
      baseUrl: 'https://cms.example.org/base/',
      configPath: 'api/viewer-setting',
    },
    language: 'en',
    languageMode: 'single',
    primaryColor: '#123456',
    dataInspectionMode: true,
  }

  function stubPublicFiles({ config = basicConfigPayload, wording = { appTitle: { de: 'Titel', en: 'Title' } } } = {}) {
    const calls = []
    globalThis.fetch = async (url) => {
      calls.push(url)
      if (config !== null && url === '/viewer-editor/app-config/viewer-editor-app-config.v1.json') {
        return { ok: true, text: async () => (typeof config === 'string' ? config : JSON.stringify(config)) }
      }
      if (wording !== null && url === '/viewer-editor/app-config/wording.json') {
        return { ok: true, text: async () => JSON.stringify(wording) }
      }
      return { ok: false, status: 404 }
    }
    return calls
  }

  beforeEach(() => {
    globalThis.localStorage = createLocalStorageMock()
    Object.defineProperty(globalThis, 'location', {
      value: { pathname: '/viewer-editor/index.html' },
      configurable: true,
    })
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    // Module-global state: reset to the defaults so a loaded file does not leak into other tests.
    useAppConfigStore().clearDataSourceViewerSettings()
    useAppConfigStore().applyBasicConfig({})
    useAppConfigStore().setLocalWording(shippedWording)
    globalThis.localStorage = originalLocalStorage
  })

  test('uses the hard-coded defaults before anything is loaded', () => {
    const store = useAppConfigStore()
    store.applyBasicConfig({})

    expect(store.connectionMode.value).toBe('switchable')
    expect(store.basicConnectionProfile.value).toBe(null)
    expect(store.language.value).toBe('de')
    expect(store.languageMode.value).toBe('multi')
    expect(store.showLanguageSwitch.value).toBe(true)
    expect(store.primaryColor.value).toBe('#0066CC')
    expect(store.dataInspectionMode.value).toBe(false)
    expect(store.isDeriveItemsEnabled.value).toBe(false)
  })

  test('switches "derive items" on only with a literal true', () => {
    const store = useAppConfigStore()
    store.applyBasicConfig({ deriveItems: 'yes' })
    expect(store.isDeriveItemsEnabled.value).toBe(false)
    store.applyBasicConfig({ deriveItems: true })
    expect(store.isDeriveItemsEnabled.value).toBe(true)
  })

  test('loads the basic config and the wording from the app-config folder', async () => {
    const store = useAppConfigStore()
    const calls = stubPublicFiles()

    const result = await store.loadBasicConfig()

    expect(result.ok).toBe(true)
    expect(calls).toContain('/viewer-editor/app-config/viewer-editor-app-config.v1.json')
    expect(calls).toContain('/viewer-editor/app-config/wording.json')
    expect(store.basicConfigSource.value).toBe('file')
    expect(store.connectionMode.value).toBe('offline')
    expect(store.language.value).toBe('en')
    expect(store.languageMode.value).toBe('single')
    expect(store.primaryColor.value).toBe('#123456')
    expect(store.dataInspectionMode.value).toBe(true)
    expect(store.t('appTitle', '')).toBe('Title')
  })

  test('normalizes a shipped connection profile', async () => {
    const store = useAppConfigStore()
    stubPublicFiles()

    await store.loadBasicConfig()

    expect(store.basicConnectionProfile.value.baseUrl).toBe('https://cms.example.org/base')
    expect(store.basicConnectionProfile.value.configPath).toBe('/api/viewer-setting')
  })

  test('ignores an invalid shipped connection profile', async () => {
    const store = useAppConfigStore()
    stubPublicFiles({ config: { ...basicConfigPayload, connectionProfile: { baseUrl: 'not a url' } } })

    await store.loadBasicConfig()

    expect(store.basicConnectionProfile.value).toBe(null)
  })

  test('keeps the defaults when the basic config file is missing', async () => {
    const store = useAppConfigStore()
    stubPublicFiles({ config: null })

    const result = await store.loadBasicConfig()

    expect(result.ok).toBe(false)
    expect(result.config.reason).toBe('fetch-failed')
    expect(store.basicConfigSource.value).toBe('defaults')
    expect(store.primaryColor.value).toBe('#0066CC')
    expect(store.t('appTitle', '')).toBe('Titel')
  })

  test('keeps the defaults when the basic config file is not valid JSON', async () => {
    const store = useAppConfigStore()
    stubPublicFiles({ config: 'not json' })

    const result = await store.loadBasicConfig()

    expect(result.config.reason).toBe('invalid-json')
    expect(store.connectionMode.value).toBe('switchable')
  })

  test('falls back to inline texts when the wording file is missing', async () => {
    const store = useAppConfigStore()
    stubPublicFiles({ wording: null })

    await store.loadBasicConfig()

    expect(store.t('appTitle', 'Inline')).toBe('Inline')
  })

  test('lets the data source override viewer settings key by key', () => {
    const store = useAppConfigStore()
    store.applyBasicConfig({ primaryColor: '#111111', languageMode: 'multi', dataInspectionMode: false })

    store.setDataSourceViewerSettings({ primaryColor: '#222222', fields: {}, itemsPath: '/api/items' })

    expect(store.dataSourceViewerSettings.value).toEqual({ primaryColor: '#222222' })
    expect(store.primaryColor.value).toBe('#222222')
    expect(store.languageMode.value).toBe('multi')
    expect(store.dataInspectionMode.value).toBe(false)

    store.clearDataSourceViewerSettings()
    expect(store.primaryColor.value).toBe('#111111')
  })

  test('ignores invalid viewer settings from the data source', () => {
    const store = useAppConfigStore()
    store.applyBasicConfig({})

    store.setDataSourceViewerSettings({ languageMode: 'both', primaryColor: '', dataInspectionMode: 'yes' })

    expect(store.dataSourceViewerSettings.value).toEqual({})
    expect(store.languageMode.value).toBe('multi')
  })

  test('sets the language from the data source and restores it when the source closes', () => {
    const store = useAppConfigStore()
    store.applyBasicConfig({ language: 'de' })

    store.setDataSourceViewerSettings({ language: 'en' })
    expect(store.language.value).toBe('en')

    store.clearDataSourceViewerSettings()
    expect(store.language.value).toBe('de')
  })

  test('keeps a manually chosen language when the data source sets none', () => {
    const store = useAppConfigStore()
    store.applyBasicConfig({ language: 'de' })
    store.setLanguage('en')

    store.setDataSourceViewerSettings({ primaryColor: '#222222' })
    store.clearDataSourceViewerSettings()

    expect(store.language.value).toBe('en')
  })

  test('exports an edited draft as the file content for public/app-config', () => {
    const store = useAppConfigStore()
    store.applyBasicConfig({ primaryColor: '#111111' })

    const exported = JSON.parse(
      store.exportBasicConfigAsJson({
        connectionMode: 'online',
        connectionProfile: { label: 'Main', baseUrl: 'https://cms.example.org/', configPath: 'api/viewer-setting' },
        language: 'en',
        languageMode: 'single',
        primaryColor: '#222222',
        dataInspectionMode: true,
        deriveItems: true,
        editLayout: 'wide-editor',
      }),
    )

    expect(exported).toEqual({
      version: 1,
      connectionMode: 'online',
      connectionProfile: { label: 'Main', baseUrl: 'https://cms.example.org', configPath: '/api/viewer-setting' },
      language: 'en',
      languageMode: 'single',
      primaryColor: '#222222',
      dataInspectionMode: true,
      deriveItems: true,
      editLayout: 'wide-editor',
    })
    // Exporting does not change the basic config in effect.
    expect(store.primaryColor.value).toBe('#111111')
  })

  test('removes the old app settings snapshot from localStorage', async () => {
    const store = useAppConfigStore()
    globalThis.localStorage.setItem('viewerEditor.appConfig.v1', '{"primaryColor":"#abcdef"}')
    stubPublicFiles()

    await store.loadBasicConfig()

    expect(globalThis.localStorage.getItem('viewerEditor.appConfig.v1')).toBe(null)
    expect(store.primaryColor.value).toBe('#123456')
  })
})

describe('useAppConfigStore edit layout', () => {
  afterEach(() => {
    useAppConfigStore().applyBasicConfig({})
  })

  test('keeps the standard layout unless a known preset is named', () => {
    expect(normalizeBasicConfig({}).editLayout).toBe('standard')
    expect(normalizeBasicConfig({ editLayout: 'unknown' }).editLayout).toBe('standard')
    expect(normalizeBasicConfig({ editLayout: ' wide-editor ' }).editLayout).toBe('wide-editor')
  })

  test('exposes the preset of the basic config in effect', () => {
    const store = useAppConfigStore()
    store.applyBasicConfig({ editLayout: 'wide-editor' })
    expect(store.editLayout.value).toBe('wide-editor')
  })
})

describe('useAppConfigStore collection layout keys', () => {
  afterEach(() => {
    useAppConfigStore().applyBasicConfig({})
  })

  test('normalizes primary and secondary collections', () => {
    const config = normalizeBasicConfig({
      primaryCollection: ' index_cards ',
      secondaryCollections: ['collection_items', 'index_cards', ' collection_items ', '', 7],
    })
    expect(config.primaryCollection).toBe('index_cards')
    expect(config.secondaryCollections).toEqual(['collection_items', '7'])
  })

  test('defaults keep the single-collection layout', () => {
    const config = normalizeBasicConfig({})
    expect(config.primaryCollection).toBe('')
    expect(config.secondaryCollections).toEqual([])
    expect(config.appTitle).toBe(null)
  })

  test('the app title of the basic config wins over the data source wording', () => {
    const store = useAppConfigStore()
    store.applyBasicConfig({ appTitle: { de: 'Karteikarten', en: 'Index cards' } })
    store.setOnlineWording({ appTitle: { de: 'Online Titel' } })
    store.setLanguage('de')
    expect(store.t('appTitle', '')).toBe('Karteikarten')
    store.clearOnlineWording()
  })

  test('the export leaves unset collection keys out and keeps set ones', () => {
    const store = useAppConfigStore()
    expect(JSON.parse(store.exportBasicConfigAsJson({}))).not.toHaveProperty('primaryCollection')

    const exported = JSON.parse(
      store.exportBasicConfigAsJson({
        primaryCollection: 'index_cards',
        secondaryCollections: ['collection_items'],
        appTitle: { de: 'Karteikarten' },
      }),
    )
    expect(exported.primaryCollection).toBe('index_cards')
    expect(exported.secondaryCollections).toEqual(['collection_items'])
    expect(exported.appTitle).toEqual({ de: 'Karteikarten' })
  })
})
