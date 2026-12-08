import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { RENDER_BATCH_SIZE, nextRenderLimit, renderLimitFor } from '../domain/renderWindow'

// Pixels below the viewport at which the next batch is added, so scrolling rarely meets the end.
const PRELOAD_MARGIN = '800px'

/**
 * Renders a long list in batches: the first batch at once, the next one when the sentinel element
 * at the end of the list comes near the viewport (or `showMore` is called, e.g. by a button).
 *
 * @param {object} options
 * @param {() => Array} options.items                 the full list
 * @param {() => *} [options.resetKey]                 a change (e.g. a new search) starts over with one batch
 * @param {number} [options.batchSize]
 */
export function useIncrementalList({ items, resetKey = () => '', batchSize = RENDER_BATCH_SIZE }) {
  const renderLimit = ref(0)
  const sentinel = ref(null)
  let observer = null

  const total = computed(() => items().length)

  function fitLimit() {
    renderLimit.value = renderLimitFor({
      current: renderLimit.value,
      total: total.value,
      batchSize,
    })
  }

  watch(total, fitLimit, { immediate: true })
  watch(resetKey, () => {
    renderLimit.value = 0
    fitLimit()
  })

  const visibleItems = computed(() => items().slice(0, renderLimit.value))
  const remainingCount = computed(() => Math.max(total.value - renderLimit.value, 0))

  function showMore() {
    renderLimit.value = nextRenderLimit(renderLimit.value, total.value, batchSize)
  }

  function observe(element) {
    observer?.disconnect()
    observer = null
    if (!element || typeof IntersectionObserver !== 'function') return
    observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) showMore()
    }, { rootMargin: `0px 0px ${PRELOAD_MARGIN} 0px` })
    observer.observe(element)
  }

  // Observing again after each batch makes the observer report the sentinel's current position, so
  // a screen that still shows the end of the list fills up without scrolling.
  watch(sentinel, observe, { flush: 'post' })
  watch(renderLimit, () => observe(sentinel.value), { flush: 'post' })
  onBeforeUnmount(() => observer?.disconnect())

  return { visibleItems, remainingCount, total, showMore, sentinel }
}
