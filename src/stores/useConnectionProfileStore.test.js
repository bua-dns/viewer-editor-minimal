import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { useAppConfigStore } from './useAppConfigStore'
import { useConnectionProfileStore } from './useConnectionProfileStore'
import { createLocalStorageMock } from '../../test/helpers/storageMock.js'

// Stubs the two endpoints `testConnection` probes. `status` is returned for both; Strapi answers JSON
// even for errors, `isJson: false` imitates an HTML page (proxy or SPA fallback).
function stubConnectionTest(status = 200, { isJson = true } = {}) {
  const calls = []
  globalThis.fetch = async (url, options = {}) => {
    calls.push({ url, method: options.method || 'GET', signal: options.signal })
    const json = async () => {
      if (!isJson) throw new SyntaxError('Unexpected token <')
      return { data: null }
    }
    return { ok: status < 400, status, json }
  }
  return calls
}

const PROFILE = { baseUrl: 'https://cms.example.org/project', configPath: '/api/viewer-setting' }

describe('useConnectionProfileStore', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    globalThis.localStorage = createLocalStorageMock()
    useAppConfigStore().applyBasicConfig({})
    const store = useConnectionProfileStore()
    store.clearConnectionProfile()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
    useAppConfigStore().applyBasicConfig({})
  })

  test('saves a profile that passes the connection test and reloads it', async () => {
    const store = useConnectionProfileStore()
    const calls = stubConnectionTest(200)

    const saved = await store.saveConnectionProfile({
      label: 'Migration',
      baseUrl: 'https://cms.example.org/project/',
      configPath: 'api/viewer-setting',
    })

    expect(saved.ok).toBe(true)
    expect(calls.map((call) => call.url)).toContain('https://cms.example.org/project/api/viewer-setting')
    expect(store.connectionProfile.value.baseUrl).toBe('https://cms.example.org/project')
    expect(store.connectionProfile.value.configPath).toBe('/api/viewer-setting')

    store.connectionProfile.value = null
    const loaded = store.initializeConnectionProfile()
    expect(loaded.ok).toBe(true)
    expect(loaded.source).toBe('storage')
    expect(store.connectionProfile.value.baseUrl).toBe('https://cms.example.org/project')
  })

  test('does not save a profile when the connection test fails', async () => {
    const store = useConnectionProfileStore()
    stubConnectionTest(404)

    const result = await store.saveConnectionProfile({
      baseUrl: 'https://cms.example.org/project',
      configPath: '/api/viewer-setting',
    })

    expect(result.ok).toBe(false)
    expect(result.reason).toBe('connection-test-failed')
    expect(store.connectionProfile.value).toBe(null)
    expect(globalThis.localStorage.getItem('viewerEditor.connectionProfile.v1')).toBe(null)
  })

  test('rejects an invalid profile without calling the backend', async () => {
    const store = useConnectionProfileStore()
    const calls = stubConnectionTest(200)

    const result = await store.saveConnectionProfile({ baseUrl: 'foo', configPath: '' })

    expect(result.ok).toBe(false)
    expect(result.errors.baseUrl).toBeTruthy()
    expect(result.errors.configPath).toBeTruthy()
    expect(calls).toHaveLength(0)
  })

  test('imports profile JSON', async () => {
    const store = useConnectionProfileStore()
    stubConnectionTest(200)

    const result = await store.importConnectionProfileFromJsonText(
      JSON.stringify({
        version: 1,
        label: 'Import',
        baseUrl: 'https://example.org/base',
        configPath: '/api/viewer-setting',
      }),
    )

    expect(result.ok).toBe(true)
    expect(store.connectionProfile.value.label).toBe('Import')
  })

  test('uses the profile shipped in the basic config over a stored one', () => {
    globalThis.localStorage.setItem(
      'viewerEditor.connectionProfile.v1',
      JSON.stringify({ version: 1, baseUrl: 'https://stored.example.org', configPath: '/api/viewer-setting' }),
    )
    useAppConfigStore().applyBasicConfig({
      connectionProfile: { baseUrl: 'https://shipped.example.org/', configPath: 'api/viewer-setting' },
    })
    const store = useConnectionProfileStore()

    const result = store.initializeConnectionProfile()

    expect(result.source).toBe('basic-config')
    expect(store.isProfileFixed.value).toBe(true)
    expect(store.connectionProfile.value.baseUrl).toBe('https://shipped.example.org')
    // The stored profile is ignored, not deleted.
    expect(globalThis.localStorage.getItem('viewerEditor.connectionProfile.v1')).toContain('stored.example.org')
  })

  test('refuses to save or clear a shipped profile', async () => {
    useAppConfigStore().applyBasicConfig({
      connectionProfile: { baseUrl: 'https://shipped.example.org', configPath: '/api/viewer-setting' },
    })
    const store = useConnectionProfileStore()
    store.initializeConnectionProfile()
    const calls = stubConnectionTest(200)

    const saved = await store.saveConnectionProfile({
      baseUrl: 'https://other.example.org',
      configPath: '/api/viewer-setting',
    })

    expect(saved.ok).toBe(false)
    expect(saved.reason).toBe('fixed')
    expect(calls).toHaveLength(0)
    expect(store.clearConnectionProfile()).toBe(false)
    expect(store.connectionProfile.value.baseUrl).toBe('https://shipped.example.org')
  })

  test('connection test reports the status of both endpoints, each request with a timeout', async () => {
    const calls = stubConnectionTest(403)

    const result = await useConnectionProfileStore().testConnection(PROFILE)

    expect(result.ok).toBe(true)
    expect(result.details).toEqual({ configStatus: 403, authStatus: 403 })
    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      'GET https://cms.example.org/project/api/viewer-setting',
      'POST https://cms.example.org/project/api/auth/local',
    ])
    expect(calls.every((call) => call.signal instanceof AbortSignal)).toBe(true)
  })

  test('connection test fails when an endpoint answers with a page instead of JSON', async () => {
    stubConnectionTest(200, { isJson: false })

    const result = await useConnectionProfileStore().testConnection(PROFILE)

    expect(result.ok).toBe(false)
    expect(result.error).toMatch(/did not answer with JSON/)
    expect(result.details).toEqual({ configStatus: 200, authStatus: 200 })
  })

  test('connection test names the endpoint that could not be reached', async () => {
    globalThis.fetch = async () => {
      throw new TypeError('Failed to fetch')
    }

    const result = await useConnectionProfileStore().testConnection(PROFILE)

    expect(result.ok).toBe(false)
    expect(result.error).toBe('Could not reach config endpoint. The server could not be reached.')
    expect(result.configUrl).toBe('https://cms.example.org/project/api/viewer-setting')
  })

  test('connection test keeps the config status when only the auth probe fails', async () => {
    globalThis.fetch = async (url) => {
      if (url.endsWith('/api/auth/local')) throw new TypeError('Failed to fetch')
      return { ok: true, status: 200, json: async () => ({ data: {} }) }
    }

    const result = await useConnectionProfileStore().testConnection(PROFILE)

    expect(result.ok).toBe(false)
    expect(result.error).toMatch(/^Config endpoint is reachable, but auth endpoint probe failed\./)
    expect(result.details).toEqual({ configStatus: 200 })
  })
})
