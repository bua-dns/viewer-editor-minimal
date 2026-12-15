// Derived values contributed by plugins: values computed from the selected item's fields (e.g. a
// Wikidata label from the ship's name and year), shown read-only next to the field editors.
import { isPlainObject } from '../domain/objects'
import { createPluginRegistry, isNonEmptyString } from './pluginRegistry'

const PROVIDER_RULES = [
  [(definition) => isNonEmptyString(definition.id), '"id" must be a non-empty string'],
  [(definition) => isNonEmptyString(definition.titleFallback), '"titleFallback" must be a non-empty string'],
  [(definition) => typeof definition.derive === 'function', '"derive" must be a function'],
  [(definition) => isOptionalFunction(definition.wikidataLookup), '"wikidataLookup" must be a function'],
]

function isOptionalFunction(value) {
  return value === undefined || typeof value === 'function'
}

function toProvider(definition, pluginId) {
  return {
    id: definition.id,
    pluginId,
    titleKey: typeof definition.titleKey === 'string' ? definition.titleKey : '',
    titleFallback: definition.titleFallback,
    // Set: a value copied in the editor is recorded in the item under this key, e.g.
    // "Für Wikidata": { "label_de": "…" }, and so is part of the download. Only copied values count.
    exportKey: isNonEmptyString(definition.exportKey) ? definition.exportKey : '',
    // derive(item) → [{ key, value, hint? }]: `value` is the text to copy, `hint` says why it is
    // empty or incomplete.
    derive: definition.derive,
    // Optional: wikidataLookup(item) → { property, value } names the statement that identifies the
    // item on Wikidata (e.g. its copied SDL ID), { itemId } the Wikidata item it is linked to; after a
    // data source is opened the app checks which items exist there and marks them in the list.
    // null: the item is not checked.
    wikidataLookup: definition.wikidataLookup || null,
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

/** The values copied from this provider and recorded in the item (`item[exportKey]`), else {}. */
export function copiedValuesOf(provider, item) {
  const copied = provider.exportKey ? item?.[provider.exportKey] : null
  return isPlainObject(copied) ? copied : {}
}

/**
 * For the list badge: { copied: false } when nothing was copied for the item; else
 * { copied: true, changed: ['label_de: kopiert „…“, jetzt „…“'] } for copied values that no longer
 * match what the provider derives now.
 */
export function describeCopiedValues(provider, item) {
  const copied = copiedValuesOf(provider, item)
  const keys = Object.keys(copied)
  if (!keys.length) return { copied: false, changed: [] }
  const current = filledValues(provider, item)
  const changed = keys
    .filter((key) => current[key] !== copied[key])
    .map((key) => `${key}: kopiert „${copied[key]}“, jetzt „${current[key] || '–'}“`)
  return { copied: true, changed }
}

// Fields that hold copied values; the field editors leave them out (shown on the right).
export function getDerivedExportKeys(providers = getDerivedValueProviders()) {
  return providers.map((provider) => provider.exportKey).filter(Boolean)
}

// The app's registry, filled by installPlugins() before the app mounts.
export const derivedValuesRegistry = createDerivedValuesRegistry()

export function getDerivedValueProviders() {
  return derivedValuesRegistry.list()
}
