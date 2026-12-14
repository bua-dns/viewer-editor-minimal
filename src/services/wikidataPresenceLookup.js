// Asks the Wikidata Query Service which items carry given statements (e.g. the SDL ID P14780
// "908369.01"), and the Wikidata API which linked items exist (the API has no lag, so items created
// minutes ago count). Query building and parsing: domain/wikidataPresence.js.
import {
  buildStatementQuery,
  parseExistingItemsResult,
  parseStatementQueryResult,
} from '../domain/wikidataPresence'

const WIKIDATA_SPARQL_URL = 'https://query.wikidata.org/sparql'
const WIKIDATA_API_URL = 'https://www.wikidata.org/w/api.php'
export const PRESENCE_LOOKUP_TIMEOUT_MS = 30_000
// Values per query; keeps the GET URL well below the server's limit.
const VALUES_PER_QUERY = 200
// The API's limit for titles per request.
const TITLES_PER_REQUEST = 50

function chunk(values, size) {
  const chunks = []
  for (let start = 0; start < values.length; start += size) chunks.push(values.slice(start, start + size))
  return chunks
}

async function fetchJson(url, serviceName, signal) {
  const timeout = AbortSignal.timeout(PRESENCE_LOOKUP_TIMEOUT_MS)
  const response = await fetch(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout })
  if (!response.ok) throw new Error(`${serviceName}: HTTP ${response.status}`)
  return response.json()
}

function runQuery(query, signal) {
  const params = new URLSearchParams({ query, format: 'json' })
  return fetchJson(`${WIKIDATA_SPARQL_URL}?${params}`, 'Wikidata Query Service', signal)
}

function fetchPageInfo(itemIds, signal) {
  const params = new URLSearchParams({
    action: 'query',
    titles: itemIds.join('|'),
    prop: 'info',
    format: 'json',
    formatversion: '2',
    origin: '*',
  })
  return fetchJson(`${WIKIDATA_API_URL}?${params}`, 'Wikidata API', signal)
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
  for (const idChunk of chunk(itemIds, TITLES_PER_REQUEST)) {
    addAll(found, parseExistingItemsResult(await fetchPageInfo(idChunk, signal)))
  }
  return found
}
