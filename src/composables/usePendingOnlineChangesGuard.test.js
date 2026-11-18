// @vitest-environment jsdom
import { ref } from 'vue'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

const state = {
  appMode: ref('online'),
  hasOnlineSession: ref(true),
  isAuthenticated: ref(true),
  connectionProfile: ref({ baseUrl: 'https://cms.example.org' }),
  hasPendingUpdates: ref(false),
  hasReplacementsChanges: ref(false),
  clearOnlineUpdates: vi.fn(),
}

vi.mock('../stores/useOnlineModeStore', () => ({ useOnlineModeStore: () => ({ appMode: state.appMode }) }))
vi.mock('../stores/useAuthStore', () => ({
  useAuthStore: () => ({ hasOnlineSession: state.hasOnlineSession, isAuthenticated: state.isAuthenticated }),
}))
vi.mock('../stores/useConnectionProfileStore', () => ({
  useConnectionProfileStore: () => ({ connectionProfile: state.connectionProfile }),
}))
vi.mock('../stores/useOnlineUpdatesStore', () => ({
  useOnlineUpdatesStore: () => ({ hasPendingUpdates: state.hasPendingUpdates, clearOnlineUpdates: state.clearOnlineUpdates }),
}))
vi.mock('../stores/useReplacementsStore', () => ({
  useReplacementsStore: () => ({ hasReplacementsChanges: state.hasReplacementsChanges }),
}))

const { usePendingOnlineChangesGuard } = await import('./usePendingOnlineChangesGuard')
const { default: ConfirmDiscardModal } = await import('../components/ConfirmDiscardModal.vue')

let modal

function dialog() {
  return modal.find('[role="alertdialog"]')
}

function dialogButton(text) {
  return dialog().findAll('button').find((button) => button.text() === text)
}

beforeEach(() => {
  state.appMode.value = 'online'
  state.hasOnlineSession.value = true
  state.hasPendingUpdates.value = false
  state.hasReplacementsChanges.value = false
  state.isAuthenticated.value = true
  state.connectionProfile.value = { baseUrl: 'https://cms.example.org' }
  modal = mount(ConfirmDiscardModal, { attachTo: document.body })
})

afterEach(() => {
  usePendingOnlineChangesGuard().answerDiscardRequest(false)
  modal.unmount()
})

describe('usePendingOnlineChangesGuard', () => {
  test('canWriteOnline needs online mode, a login and a profile', () => {
    const { canWriteOnline } = usePendingOnlineChangesGuard()
    expect(canWriteOnline.value).toBe(true)
    state.isAuthenticated.value = false
    expect(canWriteOnline.value).toBe(false)
    state.isAuthenticated.value = true
    state.connectionProfile.value = null
    expect(canWriteOnline.value).toBe(false)
    state.connectionProfile.value = { baseUrl: 'x' }
    state.appMode.value = 'offline'
    expect(canWriteOnline.value).toBe(false)
  })

  test('resolves true without asking when nothing is pending', async () => {
    const { requestDiscard } = usePendingOnlineChangesGuard()
    await expect(requestDiscard('logout')).resolves.toBe(true)
    await flushPromises()
    expect(dialog().exists()).toBe(false)
  })

  test('does not ask outside an online session', async () => {
    state.hasPendingUpdates.value = true
    state.appMode.value = 'offline'
    const { requestDiscard } = usePendingOnlineChangesGuard()
    await expect(requestDiscard('mode-switch')).resolves.toBe(true)
  })

  test('with pending item changes it opens the modal; Cancel resolves false', async () => {
    state.hasPendingUpdates.value = true
    const { requestDiscard } = usePendingOnlineChangesGuard()
    const answer = requestDiscard('logout')
    await flushPromises()

    expect(dialog().exists()).toBe(true)
    await dialogButton('Abbrechen').trigger('click')
    await expect(answer).resolves.toBe(false)
    expect(dialog().exists()).toBe(false)
  })

  test('confirming resolves true', async () => {
    state.hasPendingUpdates.value = true
    const { requestDiscard } = usePendingOnlineChangesGuard()
    const answer = requestDiscard('profile-change')
    await flushPromises()

    await dialogButton('Discard changes').trigger('click')
    await expect(answer).resolves.toBe(true)
  })

  test('Escape cancels', async () => {
    state.hasReplacementsChanges.value = true
    const { requestDiscard } = usePendingOnlineChangesGuard()
    const answer = requestDiscard('config-only')
    await flushPromises()

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await expect(answer).resolves.toBe(false)
  })

  test('a bucket switch or search ignores changed replacement rules, since it keeps them', async () => {
    state.hasReplacementsChanges.value = true
    const { requestDiscard } = usePendingOnlineChangesGuard()
    await expect(requestDiscard('bucket-switch')).resolves.toBe(true)
    await expect(requestDiscard('search')).resolves.toBe(true)

    state.hasPendingUpdates.value = true
    const answer = requestDiscard('bucket-switch')
    await flushPromises()
    expect(dialog().exists()).toBe(true)
    await dialogButton('Abbrechen').trigger('click')
    await expect(answer).resolves.toBe(false)
  })

  test('discardPendingChanges clears the pending updates for a known reason only', () => {
    const { discardPendingChanges } = usePendingOnlineChangesGuard()
    state.clearOnlineUpdates.mockClear()
    for (const reason of ['bucket-switch', 'search', 'teardown', 'reinit', 'reset']) {
      discardPendingChanges({ reason })
    }
    expect(state.clearOnlineUpdates).toHaveBeenCalledTimes(5)
    expect(() => discardPendingChanges({ reason: 'whatever' })).toThrow('whatever')
  })

  test('a second question cancels the unanswered first one', async () => {
    state.hasPendingUpdates.value = true
    const { requestDiscard } = usePendingOnlineChangesGuard()
    const first = requestDiscard('logout')
    const second = requestDiscard('mode-switch')

    await expect(first).resolves.toBe(false)
    await flushPromises()
    await dialogButton('Discard changes').trigger('click')
    await expect(second).resolves.toBe(true)
  })
})
