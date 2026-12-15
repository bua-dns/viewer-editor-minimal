// After a data source is opened: which of its items are already on Wikidata? Only items for which a
// derived values provider names a lookup (wikidataLookup) are checked: an identifying statement (e.g.
// a ship's copied SDL ID) or the Wikidata item it is linked to. The list marks the items found
// (WikidataPresenceBadge). Lookups that appear later (a value copied, a ship linked) are checked when
// they appear; recheck() asks again for all, e.g. for items created on Wikidata after the file was opened.
import { computed, ref, shallowRef } from 'vue'
import { collectLookups, lookupKey, lookupKeysOf, lookupOf, withoutKeys } from '../domain/wikidataPresence'
import { getDerivedValueProviders } from '../plugins/derivedValues'
import { findOnWikidata } from '../services/wikidataPresenceLookup'

// 'idle' (nothing to check) · 'checking' · 'done' · 'failed'
const status = ref('idle')
const errorMessage = ref('')
const checkedCount = ref(0)
// Map lookupKey → ["Q…"]: what was found on Wikidata ("P14780=908369.01" → ["Q…"], "Q1" → ["Q1"]).
const foundByLookup = shallowRef(new Map())
// Keys of the lookups asked for the current data source, running or answered.
const askedKeys = new Set()
// Aborted by the next full check (a new data source or recheck()); shared by the checks started since.
let controller = new AbortController()
let runningChecks = 0
// The items of the last check, for recheck().
let lastItems = []

const foundCount = computed(() => foundByLookup.value.size)

function isAbort(error) {
  return error?.name === 'AbortError'
}

function startOver() {
  controller.abort()
  controller = new AbortController()
  runningChecks = 0
  askedKeys.clear()
  status.value = 'idle'
  errorMessage.value = ''
  checkedCount.value = 0
  foundByLookup.value = new Map()
}

function finishCheck() {
  runningChecks -= 1
  if (!runningChecks) status.value = errorMessage.value ? 'failed' : 'done'
}

// Asks Wikidata for the lookups not asked yet and adds what was found.
async function askForNew(items, { providers, find }) {
  lastItems = items
  const lookups = withoutKeys(collectLookups(providers, Array.isArray(items) ? items : []), askedKeys)
  const keys = lookupKeysOf(lookups)
  if (!keys.length) return
  keys.forEach((key) => askedKeys.add(key))
  checkedCount.value = askedKeys.size
  const { signal } = controller
  runningChecks += 1
  status.value = 'checking'
  try {
    const found = await find(lookups, { signal })
    if (signal.aborted) return
    foundByLookup.value = new Map([...foundByLookup.value, ...found])
    finishCheck()
  } catch (error) {
    if (signal.aborted || isAbort(error)) return
    errorMessage.value = error?.message || String(error)
    finishCheck()
  }
}

/**
 * Checks all items, forgetting earlier results; a running check is cancelled.
 * `find`: findOnWikidata(lookups, { signal }), replaceable in tests.
 */
async function checkItemsOnWikidata(items, { providers = getDerivedValueProviders(), find = findOnWikidata } = {}) {
  startOver()
  await askForNew(items, { providers, find })
}

/** Checks only the lookups not asked yet (a value copied or an item linked since); keeps the results. */
async function checkNewLookups(items, { providers = getDerivedValueProviders(), find = findOnWikidata } = {}) {
  await askForNew(items, { providers, find })
}

/** Checks the items of the last check again, all of them. */
function recheck(options) {
  return checkItemsOnWikidata(lastItems, options)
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

/** Key of everything the items would be looked up by; changes when a lookup appears or changes. */
function lookupSignature(items, providers = getDerivedValueProviders()) {
  return lookupKeysOf(collectLookups(providers, Array.isArray(items) ? items : [])).join('\n')
}

export function useWikidataPresenceStore() {
  return {
    status,
    errorMessage,
    checkedCount,
    foundCount,
    checkItemsOnWikidata,
    checkNewLookups,
    recheck,
    wikidataIdsOf,
    lookupSignature,
  }
}
