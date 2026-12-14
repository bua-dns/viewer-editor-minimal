// Is an item already on Wikidata? A derived values provider may name, per item, a statement that
// identifies it there (e.g. P14780 = the SDL ID it copied). These helpers turn such statements into
// SPARQL queries and the answers back into "statement → Q-ids", without any network access.
import { isPlainObject } from './objects'

const PROPERTY_PATTERN = /^P[1-9]\d*$/
const ENTITY_URI_PATTERN = /\/entity\/(Q\d+)$/

/** The statement that identifies the item on Wikidata, { property, value }, else null. */
export function lookupStatementOf(provider, item) {
  if (typeof provider?.wikidataLookup !== 'function' || !item) return null
  let statement
  try {
    statement = provider.wikidataLookup(item)
  } catch {
    return null
  }
  if (!isPlainObject(statement) || !PROPERTY_PATTERN.test(statement.property)) return null
  const value = typeof statement.value === 'string' ? statement.value.trim() : ''
  return value ? { property: statement.property, value } : null
}

/** Key of a statement in the lookup result, e.g. "P14780=908369.01". */
export function statementKey({ property, value }) {
  return `${property}=${value}`
}

/** The values to look up per property: Map "P14780" → ["908369.01", …], each value once. */
export function collectLookupStatements(providers, items) {
  const valuesByProperty = new Map()
  for (const item of items) {
    for (const provider of providers) {
      const statement = lookupStatementOf(provider, item)
      if (!statement) continue
      if (!valuesByProperty.has(statement.property)) valuesByProperty.set(statement.property, new Set())
      valuesByProperty.get(statement.property).add(statement.value)
    }
  }
  return new Map([...valuesByProperty].map(([property, values]) => [property, [...values]]))
}

function sparqlString(value) {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`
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

/** The query answer as Map "P14780=908369.01" → ["Q142450999", …]. */
export function parseStatementQueryResult(property, response) {
  const bindings = Array.isArray(response?.results?.bindings) ? response.results.bindings : []
  const itemsByKey = new Map()
  for (const binding of bindings) {
    const itemId = ENTITY_URI_PATTERN.exec(binding?.item?.value || '')?.[1]
    const value = binding?.value?.value
    if (!itemId || typeof value !== 'string') continue
    const key = statementKey({ property, value })
    const itemIds = itemsByKey.get(key) || []
    if (!itemIds.includes(itemId)) itemIds.push(itemId)
    itemsByKey.set(key, itemIds)
  }
  return itemsByKey
}
