import { computed, ref } from 'vue'
import { fetchCurrentUserFromStrapi, loginWithStrapi, setUnauthorizedHandler } from '../services/strapiApi'
import { normalizeBaseUrl } from '../domain/connectionProfile'
import { useConnectionProfileStore } from './useConnectionProfileStore'

// `{ token, baseUrl }`: the token and the Strapi instance that issued it.
const AUTH_SESSION_STORAGE_KEY = 'viewerEditor.authSession.v2'
// Before v2 the token was stored alone; it is taken over for the profile that is saved now.
const LEGACY_TOKEN_STORAGE_KEY = 'viewerEditor.authToken.v1'

// The JWT as Strapi issued it, and the normalized base URL of that instance. The token is only
// handed out (`token`) while the connection profile points to that instance, so a profile with
// another base URL never receives it.
const issuedToken = ref('')
const sessionBaseUrl = ref('')
const user = ref(null)
const authStatus = ref('anonymous')
const lastAuthError = ref('')
// The token was rejected (401) during a session. The session and its unsaved changes stay open
// until the user logs in again or logs out; `user` keeps the last user meanwhile.
const sessionExpired = ref(false)

function getLocalStorageSafe() {
  try {
    return globalThis.localStorage
  } catch {
    return null
  }
}

function currentBaseUrl() {
  const { connectionProfile } = useConnectionProfileStore()
  return normalizeBaseUrl(connectionProfile.value?.baseUrl)
}

const isSessionInstance = computed(() => Boolean(sessionBaseUrl.value) && sessionBaseUrl.value === currentBaseUrl())
const token = computed(() => (isSessionInstance.value ? issuedToken.value : ''))

/** The token if `baseUrl` is the instance that issued it, else ''. For requests to an unsaved URL. */
function tokenForBaseUrl(baseUrl) {
  const isIssuer = Boolean(sessionBaseUrl.value) && normalizeBaseUrl(baseUrl) === sessionBaseUrl.value
  return isIssuer ? issuedToken.value : ''
}

function persistToken(nextToken) {
  const storage = getLocalStorageSafe()
  if (!storage) return

  storage.removeItem(LEGACY_TOKEN_STORAGE_KEY)
  if (nextToken) {
    storage.setItem(AUTH_SESSION_STORAGE_KEY, JSON.stringify({ token: nextToken, baseUrl: sessionBaseUrl.value }))
  } else {
    storage.removeItem(AUTH_SESSION_STORAGE_KEY)
  }
}

function parseStoredSession(text) {
  try {
    const parsed = JSON.parse(text)
    return { token: String(parsed?.token || ''), baseUrl: normalizeBaseUrl(parsed?.baseUrl) }
  } catch {
    return { token: '', baseUrl: '' }
  }
}

function readStoredSession(storage) {
  const stored = storage?.getItem(AUTH_SESSION_STORAGE_KEY)
  if (stored) return parseStoredSession(stored)
  return { token: storage?.getItem(LEGACY_TOKEN_STORAGE_KEY) || '', baseUrl: currentBaseUrl() }
}

function clearAuthState() {
  issuedToken.value = ''
  persistToken('')
  // An expired session keeps its user and instance, so a failed re-login does not close it.
  if (sessionExpired.value) return
  user.value = null
  sessionBaseUrl.value = ''
}

function normalizeAuthErrorMessage(error, fallback) {
  if (error?.status === 401) return 'Authentication failed. Please check credentials.'
  if (typeof error?.message === 'string' && error.message.trim()) return error.message.trim()
  return fallback
}

async function fetchCurrentUser() {
  const { connectionProfile } = useConnectionProfileStore()
  if (!connectionProfile.value || !token.value) {
    throw new Error('Cannot fetch user without token and connection profile.')
  }

  const currentUser = await fetchCurrentUserFromStrapi({
    profile: connectionProfile.value,
    token: token.value,
  })

  user.value = currentUser
  authStatus.value = 'authenticated'
  lastAuthError.value = ''
  sessionExpired.value = false
  return currentUser
}

async function login(identifier, password) {
  const normalizedIdentifier = String(identifier || '').trim()
  const normalizedPassword = String(password || '')
  const { connectionProfile } = useConnectionProfileStore()

  if (!connectionProfile.value) {
    authStatus.value = 'error'
    lastAuthError.value = 'No saved connection profile found.'
    return { ok: false, error: lastAuthError.value }
  }

  if (!normalizedIdentifier || !normalizedPassword) {
    authStatus.value = 'error'
    lastAuthError.value = 'Identifier and password are required.'
    return { ok: false, error: lastAuthError.value }
  }

  authStatus.value = 'authenticating'
  lastAuthError.value = ''

  try {
    const authResult = await loginWithStrapi({
      profile: connectionProfile.value,
      identifier: normalizedIdentifier,
      password: normalizedPassword,
    })

    issuedToken.value = authResult.jwt
    sessionBaseUrl.value = normalizeBaseUrl(connectionProfile.value.baseUrl)
    persistToken(authResult.jwt)
    await fetchCurrentUser()
    return { ok: true, user: user.value }
  } catch (error) {
    clearAuthState()
    authStatus.value = 'error'
    lastAuthError.value = normalizeAuthErrorMessage(error, 'Login failed.')
    return { ok: false, error: lastAuthError.value }
  }
}

function logout() {
  sessionExpired.value = false
  clearAuthState()
  authStatus.value = 'anonymous'
  lastAuthError.value = ''
}

/**
 * Strapi rejected the token of the running session (usually: it expired). Only the token is
 * dropped; the session stays open so unsaved changes survive until the user logs in again.
 * 401s outside a running session (login, restoring a stored token) are handled where they occur.
 */
function handleUnauthorized() {
  if (authStatus.value !== 'authenticated') return
  sessionExpired.value = true
  clearAuthState()
  authStatus.value = 'expired'
  lastAuthError.value = 'Session expired. Log in again to save; unsaved changes are kept.'
}

setUnauthorizedHandler(handleUnauthorized)

async function restoreSession() {
  const { connectionProfile } = useConnectionProfileStore()
  const stored = readStoredSession(getLocalStorageSafe())

  if (!stored.token) {
    clearAuthState()
    authStatus.value = 'anonymous'
    return { ok: true, restored: false }
  }

  if (!connectionProfile.value) {
    clearAuthState()
    authStatus.value = 'anonymous'
    lastAuthError.value = 'Session could not be restored because no connection profile is configured.'
    return { ok: false, restored: false, error: lastAuthError.value }
  }

  // A token of another instance is dropped, never sent to this one.
  if (stored.baseUrl !== currentBaseUrl()) {
    clearAuthState()
    authStatus.value = 'anonymous'
    return { ok: true, restored: false }
  }

  issuedToken.value = stored.token
  sessionBaseUrl.value = stored.baseUrl
  authStatus.value = 'restoring'
  lastAuthError.value = ''

  try {
    await fetchCurrentUser()
    return { ok: true, restored: true, user: user.value }
  } catch (error) {
    clearAuthState()
    authStatus.value = 'anonymous'
    lastAuthError.value = normalizeAuthErrorMessage(error, 'Session could not be restored.')
    return { ok: false, restored: false, error: lastAuthError.value }
  }
}

const isAuthenticated = computed(() => authStatus.value === 'authenticated' && Boolean(token.value))
// Open while logged in and while an expired session waits for a new login.
// Both end while the connection profile points to another instance than the session's.
const hasOnlineSession = computed(() => isAuthenticated.value || (sessionExpired.value && isSessionInstance.value))
// Changes when another user logs in; the loaded data and pending changes then belong to nobody.
const sessionUserId = computed(() => String(user.value?.id ?? user.value?.documentId ?? ''))

export function useAuthStore() {
  return {
    token,
    user,
    authStatus,
    lastAuthError,
    isAuthenticated,
    sessionExpired,
    hasOnlineSession,
    sessionUserId,
    tokenForBaseUrl,
    login,
    logout,
    restoreSession,
    fetchCurrentUser,
    handleUnauthorized,
  }
}
