// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'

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

async function mountWithOpenModal() {
  const wrapper = mount(OnlineAccessPanel)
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

  test('leaving online mode from elsewhere closes the modal', async () => {
    const wrapper = await mountWithOpenModal()
    mode.appMode.value = 'offline'
    await flushPromises()

    expect(wrapper.find('.login-modal').exists()).toBe(false)
  })
})
