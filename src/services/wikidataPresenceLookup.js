// Looks up on the Wikidata Query Service which items carry given statements, e.g. which items have
// the SDL ID (P14780) "908369.01". Query building and parsing: domain/wikidataPresence.js.
import { buildStatementQuery, parseStatementQueryResult } from '../domain/wikidataPresence'

const WIKIDATA_SPARQL_URL = 'https://query.wikidata.org/sparql'
export const PRESENCE_LOOKUP_TIMEOUT_MS = 30_000
// Values per query; keeps the GET URL well below the server's limit.
const VALUES_PER_QUERY = 200

function chunk(values, size) {
  const chunks = []
  for (let start = 0; start < values.length; start += size) chunks.push(values.slice(start, start + size))
  return chunks
}

async function queryChunk(property, values, signal) {
  const params = new URLSearchParams({ query: buildStatementQuery(property, values), format: 'json' })
  const timeout = AbortSignal.timeout(PRESENCE_LOOKUP_TIMEOUT_MS)
  const response = await fetch(`${WIKIDATA_SPARQL_URL}?${params}`, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  })
  if (!response.ok) throw new Error(`Wikidata Query Service: HTTP ${response.status}`)
  return parseStatementQueryResult(property, await response.json())
}

/**
 * statements: Map "P14780" → ["908369.01", …] (collectLookupStatements()).
 * Returns Map "P14780=908369.01" → ["Q…"] for the statements found; one failing query rejects all.
 */
export async function findItemsByStatements(statements, { signal } = {}) {
  const found = new Map()
  for (const [property, values] of statements) {
    for (const valueChunk of chunk(values, VALUES_PER_QUERY)) {
      for (const [key, itemIds] of await queryChunk(property, valueChunk, signal)) found.set(key, itemIds)
    }
  }
  return found
}
