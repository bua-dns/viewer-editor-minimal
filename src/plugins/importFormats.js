// Import formats contributed by plugins (e.g. a wiki table). JSON and CSV are not in this
// registry: they are the data modes and also decide the export format.
import { isPlainObject } from '../domain/objects'

const EXTENSION_PATTERN = /^\.[a-z0-9]+$/i

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== ''
}

function isExtensionList(value) {
  return Array.isArray(value) && value.length > 0 && value.every((ext) => EXTENSION_PATTERN.test(ext))
}

// Each rule: [check, message]; the first failing rule describes the problem.
const FORMAT_RULES = [
  [(definition) => isNonEmptyString(definition.id), '"id" must be a non-empty string'],
  [(definition) => isNonEmptyString(definition.labelFallback), '"labelFallback" must be a non-empty string'],
  [(definition) => isExtensionList(definition.extensions), '"extensions" must list file extensions like ".txt"'],
  [(definition) => typeof definition.parse === 'function', '"parse" must be a function'],
]

function describeInvalidFormat(definition) {
  if (!isPlainObject(definition)) return 'the format must be an object'
  const failedRule = FORMAT_RULES.find(([check]) => !check(definition))
  return failedRule ? failedRule[1] : ''
}

export function createImportFormatRegistry() {
  const formats = new Map()
  let sealed = false

  function register(definition, pluginId = '') {
    if (sealed) throw new Error('Import formats can only be registered during plugin setup.')
    const problem = describeInvalidFormat(definition)
    if (problem) throw new Error(`Invalid import format: ${problem}.`)
    if (formats.has(definition.id)) throw new Error(`Import format "${definition.id}" is already registered.`)

    formats.set(definition.id, Object.freeze({
      id: definition.id,
      pluginId,
      labelKey: typeof definition.labelKey === 'string' ? definition.labelKey : '',
      labelFallback: definition.labelFallback,
      extensions: [...definition.extensions],
      // true: the button opens a dialog to paste the text (a file can still be chosen there).
      acceptsText: definition.acceptsText === true,
      parse: definition.parse,
    }))
  }

  return {
    register,
    seal() {
      sealed = true
    },
    list() {
      return [...formats.values()]
    },
    find(id) {
      return formats.get(id) || null
    },
  }
}

// The app's registry, filled by installPlugins() before the app mounts.
export const importFormatRegistry = createImportFormatRegistry()

export function getImportFormats() {
  return importFormatRegistry.list()
}

export function findImportFormat(id) {
  return importFormatRegistry.find(id)
}
