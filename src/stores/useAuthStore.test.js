import { beforeEach, describe, expect, test, vi } from 'vitest'
import { useAuthStore } from './useAuthStore'
import { useConnectionProfileStore } from './useConnectionProfileStore'
import { strapiFetchJson } from '../services/strapiApi'
import { createLocalStorageMock } from '../../test/helpers/storageMock.js'

describe('useAuthStore', () => {
  beforeEach(() => {
    globalThis.localStorage = createLocalStorageMock()
    const authStore = useAuthStore()
    const connectionStore = useConnectionProfileStore()
    authStore.logout()
    connectionStore.clearConnectionProfile()
    connectionStore.connectionProfile.value = {
      version: 1,
      label: 'Test',
      baseUrl: 'https://cms.example.org/project',
      configPath: '/api/viewer-setting',
    }
  })

  test('logs in and stores JWT', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ jwt: 'token-1', user: { id: 1 } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 1, username: 'editor' }),
      })

    const authStore = useAuthStore()
    const result = await authStore.login('editor@example.org', 'secret')

    expect(result.ok).toBe(true)
    expect(authStore.isAuthenticated.value).toBe(true)
    expect(authStore.user.value.username).toBe('editor')
  })

  test('restoreSession loads JWT from storage and fetches user', async () => {
    globalThis.localStorage.setItem('viewerEditor.authToken.v1', 'token-restored')
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: 2, username: 'restored' }),
    })

    const authStore = useAuthStore()
    const result = await authStore.restoreSession()

    expect(result.ok).toBe(true)
    expect(result.restored).toBe(true)
    expect(authStore.user.value.username).toBe('restored')
    expect(authStore.isAuthenticated.value).toBe(true)
  })

  test('login fails without credentials', async () => {
    const authStore = useAuthStore()
    const result = await authStore.login('', '')

    expect(result.ok).toBe(false)
    expect(authStore.authStatus.value).toBe('error')
  })
})

describe('useAuthStore expired session (review F2, F10)', () => {
  const PROFILE = {
    version: 1,
    label: 'Test',
    baseUrl: 'https://cms.example.org/project',
    configPath: '/api/viewer-setting',
  }

  function okResponse(body) {
    return { ok: true, status: 200, json: async () => body }
  }

  function unauthorizedResponse() {
    return { ok: false, status: 401, json: async () => ({ error: { message: 'Invalid credentials' } }) }
  }

  async function loginAs(authStore, userId) {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(okResponse({ jwt: `token-${userId}`, user: { id: userId } }))
      .mockResolvedValueOnce(okResponse({ id: userId, username: `user-${userId}` }))
    return authStore.login('editor', 'secret')
  }

  async function expireToken(authStore) {
    globalThis.fetch = vi.fn().mockResolvedValue(unauthorizedResponse())
    await strapiFetchJson({ profile: PROFILE, path: '/api/cards', token: authStore.token.value }).catch(() => {})
  }

  beforeEach(() => {
    globalThis.localStorage = createLocalStorageMock()
    useAuthStore().logout()
    useConnectionProfileStore().connectionProfile.value = PROFILE
  })

  test('a 401 during the session keeps the session and the user, but drops the token', async () => {
    const authStore = useAuthStore()
    await loginAs(authStore, 1)

    await expireToken(authStore)

    expect(authStore.authStatus.value).toBe('expired')
    expect(authStore.isAuthenticated.value).toBe(false)
    expect(authStore.hasOnlineSession.value).toBe(true)
    expect(authStore.sessionUserId.value).toBe('1')
    expect(authStore.token.value).toBe('')
    expect(globalThis.localStorage.getItem('viewerEditor.authSession.v2')).toBeNull()
    expect(authStore.lastAuthError.value).toContain('unsaved changes are kept')
  })

  test('a failed re-login keeps the expired session open', async () => {
    const authStore = useAuthStore()
    await loginAs(authStore, 1)
    await expireToken(authStore)

    globalThis.fetch = vi.fn().mockResolvedValue(unauthorizedResponse())
    const result = await authStore.login('editor', 'wrong')

    expect(result.ok).toBe(false)
    expect(authStore.hasOnlineSession.value).toBe(true)
    expect(authStore.sessionUserId.value).toBe('1')
  })

  test('logging in again closes the expiry without changing the session user', async () => {
    const authStore = useAuthStore()
    await loginAs(authStore, 1)
    await expireToken(authStore)

    await loginAs(authStore, 1)

    expect(authStore.sessionExpired.value).toBe(false)
    expect(authStore.isAuthenticated.value).toBe(true)
    expect(authStore.sessionUserId.value).toBe('1')
  })

  test('logout closes an expired session', async () => {
    const authStore = useAuthStore()
    await loginAs(authStore, 1)
    await expireToken(authStore)

    authStore.logout()

    expect(authStore.hasOnlineSession.value).toBe(false)
    expect(authStore.sessionUserId.value).toBe('')
  })

  test('a rejected stored token at startup is not treated as an expired session', async () => {
    globalThis.localStorage.setItem('viewerEditor.authToken.v1', 'stale')
    globalThis.fetch = vi.fn().mockResolvedValue(unauthorizedResponse())
    const authStore = useAuthStore()

    await authStore.restoreSession()

    expect(authStore.sessionExpired.value).toBe(false)
    expect(authStore.hasOnlineSession.value).toBe(false)
  })
})

describe('useAuthStore token bound to its instance (review F1)', () => {
  const PROFILE_A = { version: 1, label: 'A', baseUrl: 'https://cms.example.org/a', configPath: '/api/viewer-setting' }
  const PROFILE_B = { version: 1, label: 'B', baseUrl: 'https://cms.example.org/b', configPath: '/api/viewer-setting' }
  const SESSION_KEY = 'viewerEditor.authSession.v2'
  const LEGACY_KEY = 'viewerEditor.authToken.v1'

  function okResponse(body) {
    return { ok: true, status: 200, json: async () => body }
  }

  async function loginOn(profile) {
    useConnectionProfileStore().connectionProfile.value = profile
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(okResponse({ jwt: 'token-a', user: { id: 1 } }))
      .mockResolvedValueOnce(okResponse({ id: 1, username: 'editor' }))
    await useAuthStore().login('editor', 'secret')
  }

  beforeEach(() => {
    globalThis.localStorage = createLocalStorageMock()
    useAuthStore().logout()
  })

  test('stores the token together with the base URL of its instance', async () => {
    await loginOn(PROFILE_A)

    expect(JSON.parse(globalThis.localStorage.getItem(SESSION_KEY))).toEqual({
      token: 'token-a',
      baseUrl: 'https://cms.example.org/a',
    })
  })

  test('a profile with another base URL gets no token and ends the session', async () => {
    const authStore = useAuthStore()
    await loginOn(PROFILE_A)

    useConnectionProfileStore().connectionProfile.value = PROFILE_B

    expect(authStore.token.value).toBe('')
    expect(authStore.isAuthenticated.value).toBe(false)
    expect(authStore.hasOnlineSession.value).toBe(false)
  })

  test('an expired session does not stay open on another instance', async () => {
    const authStore = useAuthStore()
    await loginOn(PROFILE_A)
    authStore.handleUnauthorized()
    expect(authStore.hasOnlineSession.value).toBe(true)

    useConnectionProfileStore().connectionProfile.value = PROFILE_B

    expect(authStore.hasOnlineSession.value).toBe(false)
  })

  test('tokenForBaseUrl hands the token out only for the issuing instance', async () => {
    const authStore = useAuthStore()
    await loginOn(PROFILE_A)

    expect(authStore.tokenForBaseUrl('https://cms.example.org/a/')).toBe('token-a')
    expect(authStore.tokenForBaseUrl('https://cms.example.org/b')).toBe('')
    expect(authStore.tokenForBaseUrl('https://evil.example.com/a')).toBe('')
  })

  test('a stored token of another instance is not sent and is dropped', async () => {
    globalThis.localStorage.setItem(SESSION_KEY, JSON.stringify({ token: 'token-a', baseUrl: PROFILE_A.baseUrl }))
    useConnectionProfileStore().connectionProfile.value = PROFILE_B
    globalThis.fetch = vi.fn()

    const result = await useAuthStore().restoreSession()

    expect(result).toEqual({ ok: true, restored: false })
    expect(globalThis.fetch).not.toHaveBeenCalled()
    expect(globalThis.localStorage.getItem(SESSION_KEY)).toBeNull()
  })

  test('a token stored before v2 is taken over for the current profile', async () => {
    globalThis.localStorage.setItem(LEGACY_KEY, 'token-old')
    useConnectionProfileStore().connectionProfile.value = PROFILE_A
    globalThis.fetch = vi.fn().mockResolvedValue(okResponse({ id: 3 }))

    const result = await useAuthStore().restoreSession()

    expect(result.restored).toBe(true)
    expect(globalThis.fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer token-old')
  })
})
