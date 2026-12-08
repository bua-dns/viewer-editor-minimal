// Display entries for a stored list of Wikidata items, e.g. an export of the form
// `[{ "value": { "qid": "Q1206012", "label_de": "Deutsches Reich", "label_en": "German Reich" } }]`.
// Tolerant on purpose: a single item instead of a list, entries without the `value` wrapper,
// `id` instead of `qid`, `label` or `labels: { de, en }` instead of `label_<lang>`, or a bare "Q123".
import { isPlainObject } from './objects'

const QID_PATTERN = /^Q\d+$/i

/**
 * @param {*} value      the stored field value
 * @param {string} language  preferred label language ('de', 'en', ...)
 * @returns {Array<{ key: string, qid: string, label: string, url: string }>}
 *   `qid` and `url` are '' for an entry without an item id; its label is then the entry as JSON.
 */
export function toWikidataListEntries(value, language = 'de') {
  return toEntryList(value)
    .map((entry, position) => toDisplayEntry(entry, language, position))
    .filter(Boolean)
}

export function getWikidataItemUrl(qid) {
  return qid ? `https://www.wikidata.org/wiki/${encodeURIComponent(qid)}` : ''
}

function toEntryList(value) {
  if (value == null || value === '') return []
  return Array.isArray(value) ? value : [value]
}

function toDisplayEntry(entry, language, position) {
  if (entry == null || entry === '') return null
  const item = unwrapValue(entry)
  const qid = readQid(item)
  const label = readLabel(item, language) || qid || JSON.stringify(entry)
  return { key: `${position}-${qid}`, qid, label, url: getWikidataItemUrl(qid) }
}

function unwrapValue(entry) {
  return isPlainObject(entry) && isPlainObject(entry.value) ? entry.value : entry
}

function readQid(item) {
  if (typeof item === 'string') return QID_PATTERN.test(item.trim()) ? item.trim().toUpperCase() : ''
  if (!isPlainObject(item)) return ''
  const candidate = String(item.qid ?? item.id ?? '').trim()
  return QID_PATTERN.test(candidate) ? candidate.toUpperCase() : ''
}

// The label in the preferred language, else in any other language, else the plain `label`.
function readLabel(item, language) {
  if (!isPlainObject(item)) return ''
  const labels = collectLabels(item)
  const preferred = labels[language]
  if (preferred) return preferred
  const other = Object.values(labels).find(Boolean)
  return other || nonEmptyString(item.label)
}

function collectLabels(item) {
  const labels = isPlainObject(item.labels) ? { ...item.labels } : {}
  Object.keys(item).forEach((key) => {
    const match = /^label_(\w+)$/.exec(key)
    if (match) labels[match[1]] = item[key]
  })
  return Object.fromEntries(
    Object.entries(labels).map(([lang, text]) => [lang, nonEmptyString(text)]),
  )
}

function nonEmptyString(value) {
  return typeof value === 'string' ? value.trim() : ''
}
