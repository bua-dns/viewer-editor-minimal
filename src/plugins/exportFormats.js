// Export formats contributed by plugins (e.g. QuickStatements for Wikidata): a button next to the
// download that shows the generated text in a dialog, to copy or download. JSON and CSV are not in
// this registry; they are the data modes.
import { isPlainObject } from '../domain/objects'
import { createPluginRegistry, isNonEmptyString } from './pluginRegistry'

const FILE_NAME_PATTERN = /^[\w.-]+\.[a-z0-9]+$/i

const EXPORT_RULES = [
  [(definition) => isNonEmptyString(definition.id), '"id" must be a non-empty string'],
  [(definition) => isNonEmptyString(definition.labelFallback), '"labelFallback" must be a non-empty string'],
  [(definition) => FILE_NAME_PATTERN.test(definition.fileName || ''), '"fileName" must be a file name like "export.txt"'],
  [(definition) => typeof definition.build === 'function', '"build" must be a function'],
]

function toExportFormat(definition, pluginId) {
  return {
    id: definition.id,
    pluginId,
    labelKey: typeof definition.labelKey === 'string' ? definition.labelKey : '',
    labelFallback: definition.labelFallback,
    fileName: definition.fileName,
    mimeType: isNonEmptyString(definition.mimeType) ? definition.mimeType : 'text/plain',
    // build(items, context) → { text, summary?: string[] }; context: see buildExport()
    build: definition.build,
  }
}

export function createExportFormatRegistry() {
  return createPluginRegistry({ kind: 'export format', rules: EXPORT_RULES, toEntry: toExportFormat })
}

const NO_WIKIDATA_CHECK = Object.freeze({ wikidataCheckStatus: 'idle', wikidataIdsOf: () => [] })

/**
 * Runs an export format on the loaded items. A format that throws or returns no text gives
 * `error` instead of breaking the dialog. Returns { text, summary: string[], error }.
 * `context` (second argument of build): the Wikidata check after opening the data,
 * { wikidataCheckStatus: 'idle' | 'checking' | 'done' | 'failed', wikidataIdsOf(item) → ['Q…'] },
 * so a format can leave out items that already exist on Wikidata.
 */
export function buildExport(format, items, context = NO_WIKIDATA_CHECK) {
  try {
    const result = format.build(items, Object.freeze({ ...NO_WIKIDATA_CHECK, ...context }))
    if (!isPlainObject(result) || typeof result.text !== 'string') throw new Error('build() must return { text }')
    const summary = Array.isArray(result.summary) ? result.summary.map(String) : []
    return { text: result.text, summary, error: '' }
  } catch (error) {
    return { text: '', summary: [], error: error.message }
  }
}

// The app's registry, filled by installPlugins() before the app mounts.
export const exportFormatRegistry = createExportFormatRegistry()

export function getExportFormats() {
  return exportFormatRegistry.list()
}

export function findExportFormat(id) {
  return exportFormatRegistry.find(id)
}
