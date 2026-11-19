// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { ref } from 'vue'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'

const auth = {
  authStatus: ref('idle'),
  isAuthenticated: ref(false),
  hasOnlineSession: ref(false),
  lastAuthError: ref(''),
  login: vi.fn(),
  logout: vi.fn(),
}
const mode = {
  appMode: ref('online'),
  onlineConfigOnly: ref(false),
  isConnectionModeSwitchable: ref(true),
  setAppMode: vi.fn((next) => { mode.appMode.value = next }),
  setOnlineConfigOnly: vi.fn(),
}

vi.mock('../stores/useAuthStore', () => ({ useAuthStore: () => auth }))
vi.mock('../stores/useOnlineModeStore', () => ({ useOnlineModeStore: () => mode }))
vi.mock('../stores/useConnectionProfileStore', () => ({
  useConnectionProfileStore: () => ({ hasConnectionProfile: ref(true) }),
}))
vi.mock('../composables/usePendingOnlineChangesGuard', () => ({
  usePendingOnlineChangesGuard: () => ({ requestDiscard: async () => true }),
}))

const { default: OnlineAccessPanel } = await import('./OnlineAccessPanel.vue')

enableAutoUnmount(afterEach)

async function mountWithOpenModal() {
  const wrapper = mount(OnlineAccessPanel, { attachTo: document.body })
  await wrapper.find('.auth-user-card button').trigger('click')
  expect(wrapper.find('.login-modal').exists()).toBe(true)
  return wrapper
}

describe('OnlineAccessPanel: login modal', () => {
  beforeEach(() => {
    auth.isAuthenticated.value = false
    auth.login.mockReset()
    mode.appMode.value = 'online'
  })

  test('a successful login closes the modal', async () => {
    auth.login.mockImplementation(async () => {
      auth.isAuthenticated.value = true
      return { ok: true }
    })
    const wrapper = await mountWithOpenModal()
    const [identifier, password] = wrapper.findAll('.login-modal input')
    await identifier.setValue('editor')
    await password.setValue('secret')
    await password.trigger('keydown', { key: 'Enter' })
    await flushPromises()

    expect(wrapper.find('.login-modal').exists()).toBe(false)
  })

  test('a failed login keeps the modal open', async () => {
    auth.login.mockResolvedValue({ ok: false, error: 'Wrong password' })
    const wrapper = await mountWithOpenModal()
    await wrapper.findAll('.login-modal input')[1].trigger('keydown', { key: 'Enter' })
    await flushPromises()

    expect(wrapper.find('.login-modal').exists()).toBe(true)
  })

  test('focus moves into the modal and Tab cannot leave it', async () => {
    const wrapper = await mountWithOpenModal()
    await flushPromises()
    const modal = wrapper.find('.login-modal').element
    expect(modal.contains(document.activeElement)).toBe(true)

    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
    document.activeElement.dispatchEvent(tab)
    expect(modal.contains(document.activeElement)).toBe(true)
  })

  test('Escape closes the modal', async () => {
    const wrapper = await mountWithOpenModal()
    await flushPromises()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await flushPromises()

    expect(wrapper.find('.login-modal').exists()).toBe(false)
  })
})
