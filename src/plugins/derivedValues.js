// Derived values contributed by plugins: values computed from the selected item's fields (e.g. a
// Wikidata label from the ship's name and year), shown read-only next to the field editors.
import { isPlainObject } from '../domain/objects'
import { createPluginRegistry, isNonEmptyString } from './pluginRegistry'

const PROVIDER_RULES = [
  [(definition) => isNonEmptyString(definition.id), '"id" must be a non-empty string'],
  [(definition) => isNonEmptyString(definition.titleFallback), '"titleFallback" must be a non-empty string'],
  [(definition) => typeof definition.derive === 'function', '"derive" must be a function'],
]

function toProvider(definition, pluginId) {
  return {
    id: definition.id,
    pluginId,
    titleKey: typeof definition.titleKey === 'string' ? definition.titleKey : '',
    titleFallback: definition.titleFallback,
    // Set: the download (JSON and CSV) writes the filled values into each item under this key,
    // e.g. "Für Wikidata": { "label_de": "…" }. The editor hides that field (it is shown on the right).
    exportKey: isNonEmptyString(definition.exportKey) ? definition.exportKey : '',
    // derive(item) → [{ key, value, hint? }]: `value` is the text to copy, `hint` says why it is
    // empty or incomplete.
    derive: definition.derive,
  }
}

export function createDerivedValuesRegistry() {
  return createPluginRegistry({ kind: 'derived values provider', rules: PROVIDER_RULES, toEntry: toProvider })
}

function asText(value) {
  return value === null || value === undefined ? '' : String(value)
}

function toDerivedValue(entry) {
  if (!isPlainObject(entry) || !isNonEmptyString(entry.key)) return null
  return { key: entry.key, value: asText(entry.value), hint: asText(entry.hint) }
}

/**
 * Runs one provider on an item. A provider that throws or returns something else than a list
 * gives `error` instead of breaking the editor.
 * Returns { provider, values: [{ key, value, hint }], error }.
 */
export function deriveValues(provider, item) {
  try {
    const result = provider.derive(item)
    if (!Array.isArray(result)) throw new Error('derive() must return a list')
    return { provider, values: result.map(toDerivedValue).filter(Boolean), error: '' }
  } catch (error) {
    return { provider, values: [], error: error.message }
  }
}

function filledValues(provider, item) {
  const { values } = deriveValues(provider, item)
  return Object.fromEntries(values.filter((entry) => entry.value).map((entry) => [entry.key, entry.value]))
}

function withExportedValues(item, providers) {
  const next = { ...item }
  providers.forEach((provider) => {
    const values = filledValues(provider, item)
    // Recomputed on every download: an older copy (e.g. from a re-imported file) is replaced or dropped.
    if (Object.keys(values).length) next[provider.exportKey] = values
    else delete next[provider.exportKey]
  })
  return next
}

/**
 * For the list badge: { filled: false } when the provider derives no filled value for the item;
 * else { filled: true, missing: [hints of the values that stay empty] } (e.g. "fehlt: Baujahr").
 */
export function describeDerivedValues(provider, item) {
  const { values } = deriveValues(provider, item)
  if (!values.some((entry) => entry.value)) return { filled: false, missing: [] }
  const missing = values.filter((entry) => !entry.value).map((entry) => `${entry.key}: ${entry.hint || '–'}`)
  return { filled: true, missing }
}

/** The items for a download, with the derived values of every provider that has an `exportKey`. */
export function addDerivedValuesForExport(items, providers = getDerivedValueProviders()) {
  const exporting = providers.filter((provider) => provider.exportKey)
  if (!exporting.length) return items
  return items.map((item) => withExportedValues(item, exporting))
}

// Fields the download fills from derived values; the field editors leave them out.
export function getDerivedExportKeys(providers = getDerivedValueProviders()) {
  return providers.map((provider) => provider.exportKey).filter(Boolean)
}

// The app's registry, filled by installPlugins() before the app mounts.
export const derivedValuesRegistry = createDerivedValuesRegistry()

export function getDerivedValueProviders() {
  return derivedValuesRegistry.list()
}
