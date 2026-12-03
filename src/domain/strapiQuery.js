import { isPlainObject } from './objects'

/** Trimmed, non-empty, de-duplicated field names in their first order. */
export function uniqueFieldNames(fieldNames) {
  return Array.from(
    new Set(
      (Array.isArray(fieldNames) ? fieldNames : [])
        .map((fieldName) => String(fieldName || '').trim())
        .filter(Boolean),
    ),
  )
}

/** Appends `[key, value]` entries to the query of `path`; keeps its existing query, drops a hash. */
export function buildPathWithAdditionalQueryParams(path, entries = []) {
  const normalizedPath = String(path || '').split('#')[0]
  const [basePath, existingQuery = ''] = normalizedPath.split('?')
  const query = new URLSearchParams(existingQuery)

  for (const [key, rawValue] of entries) {
    const normalizedKey = String(key || '').trim()
    if (!normalizedKey) continue
    query.append(normalizedKey, String(rawValue ?? ''))
  }

  const queryString = query.toString()
  return queryString ? `${basePath}?${queryString}` : basePath
}

function buildIndexedEntries(prefix, fieldNames) {
  return uniqueFieldNames(fieldNames).map((fieldName, index) => [`${prefix}[${index}]`, fieldName])
}

function buildEqualityFilterEntries(filtersEq) {
  if (!isPlainObject(filtersEq)) return []
  return Object.entries(filtersEq)
    .map(([fieldKey, fieldValue]) => [String(fieldKey || '').trim(), fieldValue])
    .filter(([fieldKey]) => fieldKey)
    .map(([fieldKey, fieldValue]) => [`filters[${fieldKey}][$eq]`, fieldValue ?? ''])
}

// Matches items whose field is null or an empty string (the "unassigned" hierarchy group).
function buildEmptyValueFilterEntries(fieldKey) {
  const normalizedFieldKey = String(fieldKey || '').trim()
  if (!normalizedFieldKey) return []
  return [
    [`filters[$or][0][${normalizedFieldKey}][$null]`, 'true'],
    [`filters[$or][1][${normalizedFieldKey}][$eq]`, ''],
  ]
}

/** The list path of a collection with pagination, populate, fields and filter query parameters. */
export function buildItemsPathWithPopulate(
  itemsPath,
  {
    page = 1,
    pageSize = 100,
    populateFields = [],
    fieldKeys = [],
    filtersEq = {},
    filterEmptyField = '',
    extraFilterEntries = [],
  } = {},
) {
  const queryEntries = [
    ['pagination[page]', page],
    ['pagination[pageSize]', pageSize],
    ...buildIndexedEntries('populate', populateFields),
    ...buildIndexedEntries('fields', fieldKeys),
    ...buildEqualityFilterEntries(filtersEq),
    ...buildEmptyValueFilterEntries(filterEmptyField),
  ]
  if (Array.isArray(extraFilterEntries)) queryEntries.push(...extraFilterEntries)

  return buildPathWithAdditionalQueryParams(itemsPath, queryEntries)
}

/** The query key Strapi rejected ("Invalid key xyz"), or ''. */
export function parseInvalidStrapiQueryKey(error) {
  const message = String(error?.message || '').trim()
  const match = message.match(/invalid key\s+([A-Za-z0-9_-]+)/i)
  if (!match) return ''
  return String(match[1] || '').trim()
}
