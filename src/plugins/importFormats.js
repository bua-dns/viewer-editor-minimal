// Import formats contributed by plugins (e.g. a wiki table). JSON and CSV are not in this
// registry: they are the data modes and also decide the export format.
import { createPluginRegistry, isNonEmptyString } from './pluginRegistry'

const EXTENSION_PATTERN = /^\.[a-z0-9]+$/i

function isExtensionList(value) {
  return Array.isArray(value) && value.length > 0 && value.every((ext) => EXTENSION_PATTERN.test(ext))
}

const FORMAT_RULES = [
  [(definition) => isNonEmptyString(definition.id), '"id" must be a non-empty string'],
  [(definition) => isNonEmptyString(definition.labelFallback), '"labelFallback" must be a non-empty string'],
  [(definition) => isExtensionList(definition.extensions), '"extensions" must list file extensions like ".txt"'],
  [(definition) => typeof definition.parse === 'function', '"parse" must be a function'],
]

function toFormat(definition, pluginId) {
  return {
    id: definition.id,
    pluginId,
    labelKey: typeof definition.labelKey === 'string' ? definition.labelKey : '',
    labelFallback: definition.labelFallback,
    extensions: [...definition.extensions],
    // true: the button opens a dialog to paste the text (a file can still be chosen there).
    acceptsText: definition.acceptsText === true,
    parse: definition.parse,
  }
}

export function createImportFormatRegistry() {
  return createPluginRegistry({ kind: 'import format', rules: FORMAT_RULES, toEntry: toFormat })
}

// The app's registry, filled by installPlugins() before the app mounts.
export const importFormatRegistry = createImportFormatRegistry()

export function getImportFormats() {
  return importFormatRegistry.list()
}

export function findImportFormat(id) {
  return importFormatRegistry.find(id)
}
