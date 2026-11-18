import { ref, watch } from 'vue'

// Hysteresis: the condense and expand thresholds lie apart, so the document height that shrinks
// when the topbar condenses does not flip it back and forth.
const TOPBAR_CONDENSE_SCROLL_Y = 24
const TOPBAR_EXPAND_SCROLL_Y = 8

/**
 * Sticky header stack of the app shell: measures topbar, tab row and edit header and writes their
 * heights as CSS variables on the app shell; condenses the topbar while scrolled.
 * Call `attach()` once the elements are mounted and `detach()` before unmounting.
 */
export function useStickyHeaderMetrics({ appShellRef, topbarRef, appTabsRowRef, editStickyTopRef, activeTab }) {
  const isTopbarCondensed = ref(false)
  let stickyResizeObserver = null

  // Border box: condensing the topbar only changes its padding, which leaves the content box (the
  // ResizeObserver default) unchanged.
  function observeStickyElement(element) {
    if (!stickyResizeObserver || !element) return
    stickyResizeObserver.observe(element, { box: 'border-box' })
  }

  function observeStickyElements() {
    observeStickyElement(topbarRef.value)
    observeStickyElement(appTabsRowRef.value)
    observeStickyElement(editStickyTopRef.value)
  }

  function updateStickyMeasurements() {
    if (!appShellRef.value) return
    const headerHeight = topbarRef.value?.offsetHeight || 0
    const tabsHeight = appTabsRowRef.value?.offsetHeight || 0
    const stickyTopHeight = editStickyTopRef.value?.offsetHeight || 0
    appShellRef.value.style.setProperty('--ve-header-offset', `${headerHeight}px`)
    appShellRef.value.style.setProperty('--ve-tabs-row-height', `${tabsHeight}px`)
    appShellRef.value.style.setProperty('--ve-edit-sticky-stack-height', `${stickyTopHeight}px`)
  }

  function updateTopbarCondensedState() {
    const scrollY = window.scrollY || window.pageYOffset || 0
    if (!isTopbarCondensed.value && scrollY > TOPBAR_CONDENSE_SCROLL_Y) {
      isTopbarCondensed.value = true
      return
    }
    if (isTopbarCondensed.value && scrollY < TOPBAR_EXPAND_SCROLL_Y) {
      isTopbarCondensed.value = false
    }
  }

  // The sticky offsets of topbar, tab row and edit header depend on the CSS variables set here.
  function attach() {
    window.addEventListener('resize', updateStickyMeasurements)
    window.addEventListener('scroll', updateTopbarCondensedState, { passive: true })
    stickyResizeObserver = new ResizeObserver(() => {
      updateStickyMeasurements()
    })
    observeStickyElements()
    updateTopbarCondensedState()
    updateStickyMeasurements()
    requestAnimationFrame(() => {
      updateStickyMeasurements()
    })
  }

  function detach() {
    window.removeEventListener('resize', updateStickyMeasurements)
    window.removeEventListener('scroll', updateTopbarCondensedState)
    if (stickyResizeObserver) {
      stickyResizeObserver.disconnect()
      stickyResizeObserver = null
    }
  }

  // A tab switch mounts or unmounts the edit header: measure again and observe the new element.
  watch(
    () => activeTab.value,
    () => {
      requestAnimationFrame(() => {
        updateStickyMeasurements()
        observeStickyElements()
      })
    },
  )

  return { isTopbarCondensed, attach, detach }
}
