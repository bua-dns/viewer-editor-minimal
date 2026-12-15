// After a data source is opened: which of its items are already on Wikidata? Only items for which a
// derived values provider names a lookup (wikidataLookup) are checked: an identifying statement (e.g.
// a ship's copied SDL ID) or the Wikidata item it is linked to. The list marks the items found
// (WikidataPresenceBadge).
import { computed, ref, shallowRef } from 'vue'
import { collectLookups, countLookups, lookupKey, lookupOf } from '../domain/wikidataPresence'
import { getDerivedValueProviders } from '../plugins/derivedValues'
import { findOnWikidata } from '../services/wikidataPresenceLookup'

// 'idle' (nothing to check) · 'checking' · 'done' · 'failed'
const status = ref('idle')
const errorMessage = ref('')
const checkedCount = ref(0)
// Map lookupKey → ["Q…"]: what was found on Wikidata ("P14780=908369.01" → ["Q…"], "Q1" → ["Q1"]).
const foundByLookup = shallowRef(new Map())
let runningCheck = null

const foundCount = computed(() => foundByLookup.value.size)

function isAbort(error) {
  return error?.name === 'AbortError'
}

function resetResult(nextStatus) {
  status.value = nextStatus
  errorMessage.value = ''
  foundByLookup.value = new Map()
}

/**
 * Checks the items; a newer check (or a new data source) cancels the running one.
 * `find`: findOnWikidata(lookups, { signal }), replaceable in tests.
 */
async function checkItemsOnWikidata(items, { providers = getDerivedValueProviders(), find = findOnWikidata } = {}) {
  runningCheck?.abort()
  const lookups = collectLookups(providers, Array.isArray(items) ? items : [])
  checkedCount.value = countLookups(lookups)
  if (!checkedCount.value) {
    runningCheck = null
    resetResult('idle')
    return
  }

  const controller = new AbortController()
  runningCheck = controller
  resetResult('checking')
  try {
    const found = await find(lookups, { signal: controller.signal })
    if (controller.signal.aborted) return
    foundByLookup.value = found
    status.value = 'done'
  } catch (error) {
    if (controller.signal.aborted || isAbort(error)) return
    status.value = 'failed'
    errorMessage.value = error?.message || String(error)
  }
}

/** The Q-ids of the Wikidata items found for the item's lookup; [] when none. */
function wikidataIdsOf(item, providers = getDerivedValueProviders()) {
  for (const provider of providers) {
    const lookup = lookupOf(provider, item)
    const itemIds = lookup ? foundByLookup.value.get(lookupKey(lookup)) : null
    if (itemIds?.length) return itemIds
  }
  return []
}

export function useWikidataPresenceStore() {
  return { status, errorMessage, checkedCount, foundCount, checkItemsOnWikidata, wikidataIdsOf }
}
