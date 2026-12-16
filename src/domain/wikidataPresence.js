// Is an item already on Wikidata? A derived values provider may name, per item, how to find it there:
// a statement that identifies it ({ property: 'P14780', value: '908369.01' }, e.g. its copied SDL ID) or the
// Wikidata item it is already linked to ({ itemId: 'Q142450999' }). These helpers turn such lookups into
// SPARQL queries and the answers (SPARQL, page info) back into "lookup → Q-ids", without any network access.
import { isPlainObject } from './objects'

const PROPERTY_PATTERN = /^P[1-9]\d*$/
const ITEM_ID_PATTERN = /^Q[1-9]\d*$/
const ENTITY_URI_PATTERN = /\/entity\/(Q\d+)$/

function toStatementLookup(answer) {
  if (!PROPERTY_PATTERN.test(answer.property)) return null
  const value = typeof answer.value === 'string' ? answer.value.trim() : ''
  return value ? { property: answer.property, value } : null
}

function toItemLookup(answer) {
  return ITEM_ID_PATTERN.test(answer.itemId) ? { itemId: answer.itemId } : null
}

function callLookup(provider, item) {
  try {
    return provider.wikidataLookup(item)
  } catch {
    return null
  }
}

/** How to find the item on Wikidata: { property, value } or { itemId }; null when it is not checked. */
export function lookupOf(provider, item) {
  if (typeof provider?.wikidataLookup !== 'function' || !item) return null
  const answer = callLookup(provider, item)
  if (!isPlainObject(answer)) return null
  return 'itemId' in answer ? toItemLookup(answer) : toStatementLookup(answer)
}

/** Key of a lookup in the result: "P14780=908369.01" for a statement, "Q142450999" for a linked item. */
export function lookupKey(lookup) {
  return lookup.itemId || `${lookup.property}=${lookup.value}`
}

/**
 * What to ask Wikidata for all items, each value once:
 * { statements: Map "P14780" → ["908369.01", …], itemIds: ["Q142450999", …] }.
 */
export function collectLookups(providers, items) {
  const valuesByProperty = new Map()
  const itemIds = new Set()
  for (const item of items) {
    for (const provider of providers) {
      const lookup = lookupOf(provider, item)
      if (!lookup) continue
      if (lookup.itemId) {
        itemIds.add(lookup.itemId)
        continue
      }
      if (!valuesByProperty.has(lookup.property)) valuesByProperty.set(lookup.property, new Set())
      valuesByProperty.get(lookup.property).add(lookup.value)
    }
  }
  const statements = new Map([...valuesByProperty].map(([property, values]) => [property, [...values]]))
  return { statements, itemIds: [...itemIds] }
}

/** The keys of all lookups (lookupKey()), statements first. */
export function lookupKeysOf({ statements, itemIds }) {
  const statementKeys = [...statements].flatMap(([property, values]) => values.map((value) => lookupKey({ property, value })))
  return [...statementKeys, ...itemIds]
}

/** The lookups whose key is not in `keys` (a Set), in the shape of collectLookups(). */
export function withoutKeys({ statements, itemIds }, keys) {
  const remaining = [...statements]
    .map(([property, values]) => [property, values.filter((value) => !keys.has(lookupKey({ property, value })))])
    .filter(([, values]) => values.length)
  return { statements: new Map(remaining), itemIds: itemIds.filter((itemId) => !keys.has(itemId)) }
}

// SPARQL string literals may not contain a raw quote, backslash, line feed or carriage return.
const SPARQL_ESCAPES = { '\\': '\\\\', '"': '\\"', '\n': '\\n', '\r': '\\r', '\t': '\\t' }

function sparqlString(value) {
  return `"${value.replace(/[\\"\n\r\t]/g, (char) => SPARQL_ESCAPES[char])}"`
}

/** SPARQL for the items that have one of `values` as a `property` statement (any rank). */
export function buildStatementQuery(property, values) {
  return [
    'SELECT ?item ?value WHERE {',
    `  VALUES ?value { ${values.map(sparqlString).join(' ')} }`,
    `  ?item p:${property}/ps:${property} ?value .`,
    '}',
  ].join('\n')
}

function bindingsOf(response) {
  return Array.isArray(response?.results?.bindings) ? response.results.bindings : []
}

function itemIdOf(binding) {
  return ENTITY_URI_PATTERN.exec(binding?.item?.value || '')?.[1] || ''
}

/** The statement query's answer as Map "P14780=908369.01" → ["Q142450999", …]. */
export function parseStatementQueryResult(property, response) {
  const itemsByKey = new Map()
  for (const binding of bindingsOf(response)) {
    const itemId = itemIdOf(binding)
    const value = binding?.value?.value
    if (!itemId || typeof value !== 'string') continue
    const key = lookupKey({ property, value })
    const itemIds = itemsByKey.get(key) || []
    if (!itemIds.includes(itemId)) itemIds.push(itemId)
    itemsByKey.set(key, itemIds)
  }
  return itemsByKey
}

/**
 * The Wikidata API's page info (action=query&prop=info&formatversion=2) as Map "Q142450999" → ["Q142450999"]
 * for each item that exists. Missing (never created or deleted) and redirected items do not count.
 * The API is asked instead of the Query Service, which lags behind and misses items created minutes ago.
 */
export function parseExistingItemsResult(response) {
  const pages = Array.isArray(response?.query?.pages) ? response.query.pages : []
  const itemIds = pages
    .filter((page) => !page.missing && !page.invalid && !page.redirect)
    .map((page) => page.title)
    .filter((title) => ITEM_ID_PATTERN.test(title))
  return new Map(itemIds.map((itemId) => [itemId, [itemId]]))
}
