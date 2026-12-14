// Asks the Wikidata Query Service which items carry given statements (e.g. the SDL ID P14780
// "908369.01") and which linked items exist. Query building and parsing: domain/wikidataPresence.js.
import {
  buildItemExistsQuery,
  buildStatementQuery,
  parseItemExistsResult,
  parseStatementQueryResult,
} from '../domain/wikidataPresence'

const WIKIDATA_SPARQL_URL = 'https://query.wikidata.org/sparql'
export const PRESENCE_LOOKUP_TIMEOUT_MS = 30_000
// Values per query; keeps the GET URL well below the server's limit.
const VALUES_PER_QUERY = 200

function chunk(values, size) {
  const chunks = []
  for (let start = 0; start < values.length; start += size) chunks.push(values.slice(start, start + size))
  return chunks
}

async function runQuery(query, signal) {
  const params = new URLSearchParams({ query, format: 'json' })
  const timeout = AbortSignal.timeout(PRESENCE_LOOKUP_TIMEOUT_MS)
  const response = await fetch(`${WIKIDATA_SPARQL_URL}?${params}`, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  })
  if (!response.ok) throw new Error(`Wikidata Query Service: HTTP ${response.status}`)
  return response.json()
}

function addAll(target, source) {
  for (const [key, itemIds] of source) target.set(key, itemIds)
}

/**
 * lookups: { statements: Map "P14780" → ["908369.01", …], itemIds: ["Q…"] } (collectLookups()).
 * Returns Map lookupKey → ["Q…"] for what was found; one failing query rejects all.
 */
export async function findOnWikidata({ statements, itemIds }, { signal } = {}) {
  const found = new Map()
  for (const [property, values] of statements) {
    for (const valueChunk of chunk(values, VALUES_PER_QUERY)) {
      const response = await runQuery(buildStatementQuery(property, valueChunk), signal)
      addAll(found, parseStatementQueryResult(property, response))
    }
  }
  for (const idChunk of chunk(itemIds, VALUES_PER_QUERY)) {
    addAll(found, parseItemExistsResult(await runQuery(buildItemExistsQuery(idChunk), signal)))
  }
  return found
}
