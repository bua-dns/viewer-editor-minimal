// After a data source is opened: which of its items are already on Wikidata? Only items for which a
// derived values provider names an identifying statement (wikidataLookup) are checked, e.g. ships
// with a copied SDL ID. The list marks the items found (WikidataPresenceBadge).
import { computed, ref, shallowRef } from 'vue'
import { collectLookupStatements, lookupStatementOf, statementKey } from '../domain/wikidataPresence'
import { getDerivedValueProviders } from '../plugins/derivedValues'
import { findItemsByStatements } from '../services/wikidataPresenceLookup'

// 'idle' (nothing to check) · 'checking' · 'done' · 'failed'
const status = ref('idle')
const errorMessage = ref('')
const checkedCount = ref(0)
// Map "P14780=908369.01" → ["Q…"]: the statements found on Wikidata.
const foundByStatement = shallowRef(new Map())
let runningCheck = null

const foundCount = computed(() => foundByStatement.value.size)

function isAbort(error) {
  return error?.name === 'AbortError'
}

function resetResult(nextStatus) {
  status.value = nextStatus
  errorMessage.value = ''
  foundByStatement.value = new Map()
}

/**
 * Checks the items; a newer check (or a new data source) cancels the running one.
 * `lookup`: findItemsByStatements(statements, { signal }), replaceable in tests.
 */
async function checkItemsOnWikidata(items, { providers = getDerivedValueProviders(), lookup = findItemsByStatements } = {}) {
  runningCheck?.abort()
  const statements = collectLookupStatements(providers, Array.isArray(items) ? items : [])
  checkedCount.value = [...statements.values()].reduce((sum, values) => sum + values.length, 0)
  if (!checkedCount.value) {
    runningCheck = null
    resetResult('idle')
    return
  }

  const controller = new AbortController()
  runningCheck = controller
  resetResult('checking')
  try {
    const found = await lookup(statements, { signal: controller.signal })
    if (controller.signal.aborted) return
    foundByStatement.value = found
    status.value = 'done'
  } catch (error) {
    if (controller.signal.aborted || isAbort(error)) return
    status.value = 'failed'
    errorMessage.value = error?.message || String(error)
  }
}

/** The Q-ids of the Wikidata items that match the item's identifying statement; [] when none. */
function wikidataIdsOf(item, providers = getDerivedValueProviders()) {
  for (const provider of providers) {
    const statement = lookupStatementOf(provider, item)
    const itemIds = statement ? foundByStatement.value.get(statementKey(statement)) : null
    if (itemIds?.length) return itemIds
  }
  return []
}

export function useWikidataPresenceStore() {
  return { status, errorMessage, checkedCount, foundCount, checkItemsOnWikidata, wikidataIdsOf }
}
