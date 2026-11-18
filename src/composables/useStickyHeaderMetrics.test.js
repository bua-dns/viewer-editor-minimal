// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { useStickyHeaderMetrics } from './useStickyHeaderMetrics'

let observers
let restoreRaf

class RecordingResizeObserver {
  constructor(callback) {
    this.callback = callback
    this.observed = []
    this.disconnected = false
    observers.push(this)
  }
  observe(element, options) {
    this.observed.push({ element, options })
  }
  disconnect() {
    this.disconnected = true
  }
}

function elementWithHeight(height) {
  const element = document.createElement('div')
  Object.defineProperty(element, 'offsetHeight', { value: height, configurable: true })
  return element
}

function createHarness() {
  const refs = {
    appShellRef: ref(document.createElement('div')),
    topbarRef: ref(elementWithHeight(60)),
    appTabsRowRef: ref(elementWithHeight(40)),
    editStickyTopRef: ref(elementWithHeight(120)),
    activeTab: ref('edit'),
  }
  return { refs, metrics: useStickyHeaderMetrics(refs) }
}

function scrollTo(y) {
  window.scrollY = y
  window.dispatchEvent(new Event('scroll'))
}

beforeEach(() => {
  observers = []
  vi.stubGlobal('ResizeObserver', RecordingResizeObserver)
  const originalRaf = globalThis.requestAnimationFrame
  globalThis.requestAnimationFrame = (callback) => {
    callback()
    return 0
  }
  restoreRaf = () => {
    globalThis.requestAnimationFrame = originalRaf
  }
  window.scrollY = 0
})

afterEach(() => {
  vi.unstubAllGlobals()
  restoreRaf()
})

describe('useStickyHeaderMetrics', () => {
  test('attach observes the three elements by border box and writes the CSS variables', () => {
    const { refs, metrics } = createHarness()
    metrics.attach()

    expect(observers).toHaveLength(1)
    expect(observers[0].observed.map((entry) => entry.element)).toEqual([
      refs.topbarRef.value,
      refs.appTabsRowRef.value,
      refs.editStickyTopRef.value,
    ])
    expect(observers[0].observed.every((entry) => entry.options.box === 'border-box')).toBe(true)
    const style = refs.appShellRef.value.style
    expect(style.getPropertyValue('--ve-header-offset')).toBe('60px')
    expect(style.getPropertyValue('--ve-tabs-row-height')).toBe('40px')
    expect(style.getPropertyValue('--ve-edit-sticky-stack-height')).toBe('120px')
    metrics.detach()
  })

  test('a missing edit header is skipped and measured as 0', () => {
    const { refs, metrics } = createHarness()
    refs.editStickyTopRef.value = null
    metrics.attach()

    expect(observers[0].observed).toHaveLength(2)
    expect(refs.appShellRef.value.style.getPropertyValue('--ve-edit-sticky-stack-height')).toBe('0px')
    metrics.detach()
  })

  test('the topbar condenses above 24 px, expands below 8 px and stays put in between', () => {
    const { metrics } = createHarness()
    metrics.attach()

    scrollTo(20)
    expect(metrics.isTopbarCondensed.value).toBe(false)
    scrollTo(30)
    expect(metrics.isTopbarCondensed.value).toBe(true)
    scrollTo(10)
    expect(metrics.isTopbarCondensed.value).toBe(true)
    scrollTo(5)
    expect(metrics.isTopbarCondensed.value).toBe(false)
    metrics.detach()
  })

  test('detach disconnects the observer and removes both listeners', () => {
    const { refs, metrics } = createHarness()
    metrics.attach()
    metrics.detach()

    expect(observers[0].disconnected).toBe(true)
    scrollTo(100)
    expect(metrics.isTopbarCondensed.value).toBe(false)
    refs.topbarRef.value = elementWithHeight(99)
    window.dispatchEvent(new Event('resize'))
    expect(refs.appShellRef.value.style.getPropertyValue('--ve-header-offset')).toBe('60px')
  })

  test('a tab switch measures again and observes the new edit header', async () => {
    const { refs, metrics } = createHarness()
    metrics.attach()
    refs.editStickyTopRef.value = elementWithHeight(80)
    refs.activeTab.value = 'info'
    await nextTick()

    expect(refs.appShellRef.value.style.getPropertyValue('--ve-edit-sticky-stack-height')).toBe('80px')
    expect(observers[0].observed.at(-1).element).toBe(refs.editStickyTopRef.value)
    metrics.detach()
  })
})
