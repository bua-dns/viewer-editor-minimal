// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { useIncrementalList } from './useIncrementalList'

const makeItems = (count) => Array.from({ length: count }, (_, index) => ({ _uid: `u${index}` }))

function mountList({ items, resetKey = ref(''), batchSize = 10 }) {
  let state
  const Host = defineComponent({
    setup() {
      state = useIncrementalList({ items: () => items.value, resetKey: () => resetKey.value, batchSize })
      return () => h('ul', [
        ...state.visibleItems.value.map((item) => h('li', { key: item._uid }, item._uid)),
        state.remainingCount.value > 0 ? h('li', { ref: state.sentinel, class: 'more' }) : null,
      ])
    },
  })
  const wrapper = mount(Host)
  return { wrapper, state: () => state }
}

describe('useIncrementalList', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test('renders the first batch and the rest on demand', async () => {
    const items = ref(makeItems(25))
    const { state } = mountList({ items })

    expect(state().visibleItems.value).toHaveLength(10)
    expect(state().remainingCount.value).toBe(15)

    state().showMore()
    state().showMore()
    expect(state().visibleItems.value).toHaveLength(25)
    expect(state().remainingCount.value).toBe(0)
  })

  test('keeps the rendered amount when the list is recomputed, and starts over on a reset', async () => {
    const items = ref(makeItems(50))
    const resetKey = ref('')
    const { state } = mountList({ items, resetKey })
    state().showMore()
    expect(state().visibleItems.value).toHaveLength(20)

    items.value = makeItems(50).reverse()
    await nextTick()
    expect(state().visibleItems.value).toHaveLength(20)
    expect(state().visibleItems.value[0]._uid).toBe('u49')

    resetKey.value = 'pine'
    await nextTick()
    expect(state().visibleItems.value).toHaveLength(10)
  })

  test('shrinks with a shorter list', async () => {
    const items = ref(makeItems(50))
    const { state } = mountList({ items })
    items.value = makeItems(3)
    await nextTick()
    expect(state().visibleItems.value).toHaveLength(3)
    expect(state().remainingCount.value).toBe(0)
  })

  test('adds a batch when the sentinel reaches the viewport', async () => {
    const observers = []
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback) {
        this.callback = callback
        this.disconnect = vi.fn()
        observers.push(this)
      }
      observe(element) {
        this.element = element
      }
    })
    const items = ref(makeItems(25))
    const { state, wrapper } = mountList({ items })
    await nextTick()

    const current = observers.at(-1)
    expect(current.element).toBe(wrapper.find('.more').element)
    current.callback([{ isIntersecting: true }])
    expect(state().visibleItems.value).toHaveLength(20)

    await nextTick()
    observers.at(-1).callback([{ isIntersecting: false }])
    expect(state().visibleItems.value).toHaveLength(20)

    wrapper.unmount()
    expect(observers.at(-1).disconnect).toHaveBeenCalled()
  })
})
