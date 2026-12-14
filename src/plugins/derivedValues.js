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

// The app's registry, filled by installPlugins() before the app mounts.
export const derivedValuesRegistry = createDerivedValuesRegistry()

export function getDerivedValueProviders() {
  return derivedValuesRegistry.list()
}
