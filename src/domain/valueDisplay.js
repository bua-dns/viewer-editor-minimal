// Readable form of list and object values for read-only display (sidebar, list captions):
//   Wikidata item  { id: 'Q1055', label: 'Hamburg' }           → "Hamburg" · Q1055, linked to Wikidata
//   link           { url, label }                              → "label", linked to url
//   sitelink       { language: 'de', title, url }              → "title" · de, linked to url
//   date block     { date_display, date_earliest, date_latest } → "date_display", else "earliest–latest"
// An entry needs a `label`, `title` or `name` (or at least a Wikidata id or URL); otherwise the
// whole value stays JSON, so nothing is hidden.
import { isPlainObject } from './objects'
import { formatDateBlock, looksLikeDateBlock } from './dateBlock'

const WIKIDATA_ID = /^Q\d+$/i
const HTTP_URL = /^https?:\/\//i
const LABEL_KEYS = ['label', 'title', 'name']

function readString(entry, key) {
  return typeof entry[key] === 'string' ? entry[key].trim() : ''
}

function readLabel(entry) {
  const key = LABEL_KEYS.find((candidate) => readString(entry, candidate))
  return key ? readString(entry, key) : ''
}

function readWikidataId(entry) {
  const id = readString(entry, 'id')
  return WIKIDATA_ID.test(id) ? id.toUpperCase() : ''
}

function readUrl(entry) {
  const url = readString(entry, 'url')
  return HTTP_URL.test(url) ? url : ''
}

function describeObject(entry) {
  if (looksLikeDateBlock(entry)) return { label: formatDateBlock(entry), detail: '', href: '' }
  const id = readWikidataId(entry)
  const url = readUrl(entry)
  const label = readLabel(entry) || id || url
  if (!label) return null
  return {
    label,
    detail: id || readString(entry, 'language'),
    href: url || (id ? `https://www.wikidata.org/wiki/${id}` : ''),
  }
}

function describeEntry(entry) {
  if (['string', 'number', 'boolean'].includes(typeof entry)) return { label: String(entry), detail: '', href: '' }
  return isPlainObject(entry) ? describeObject(entry) : null
}

/**
 * Entries `{ label, detail, href }` for a list or object value; `[]` for an empty list; null when an
 * entry has no readable label (show the JSON then).
 */
export function describeComplexValue(value) {
  const entries = Array.isArray(value) ? value : [value]
  const described = entries.map(describeEntry)
  return described.every(Boolean) ? described : null
}

/** One line of text for any value: labels joined by ", " for lists and objects, JSON as the last resort. */
export function toDisplayText(value) {
  if (value === null || value === undefined) return ''
  if (typeof value !== 'object') return String(value)
  const described = describeComplexValue(value)
  return described ? described.map((entry) => entry.label).join(', ') : JSON.stringify(value)
}
