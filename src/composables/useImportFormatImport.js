// Import through a format contributed by a plugin (src/plugins/importFormats.js): from a file, or
// from text pasted into ImportTextDialog.vue for formats with `acceptsText`.
import { findImportFormat as findRegisteredImportFormat } from '../plugins/importFormats'

function hasExtension(fileName, extensions) {
  const lowerFileName = fileName.toLowerCase()
  return extensions.some((extension) => lowerFileName.endsWith(extension.toLowerCase()))
}

// A plugin import counts as a JSON file of the same name: the download then offers `<name>-edited.json`.
function toJsonFileName(fileName) {
  return `${fileName.replace(/\.[^.]+$/, '')}.json`
}

function parseWithImportFormat(format, text, fileName) {
  try {
    return format.parse(text, fileName) || { ok: false }
  } catch (error) {
    return { ok: false, error: error.message }
  }
}

// `openDataFromText(text, fileName)` comes from useDataImportExport.
export function useImportFormatImport({
  findImportFormat = findRegisteredImportFormat,
  setDataMode,
  setModeErrorMessage,
  errorMessage,
  t,
  openDataFromText,
}) {
  // A plugin format turns the text into the JSON payload `{ data, config? }`, which then takes
  // the normal JSON path. The data mode switches to JSON so an embedded config is applied; the
  // export format can be switched to CSV afterwards. Returns { ok } or { ok: false, error }.
  async function importText(format, text, fileName) {
    const result = parseWithImportFormat(format, text, fileName)
    if (!result.ok) {
      return { ok: false, error: result.error || t('importFormatError', 'Die Datei konnte nicht gelesen werden.') }
    }
    setDataMode('json')
    const opened = await openDataFromText(JSON.stringify(result.payload), toJsonFileName(fileName))
    return opened ? { ok: true } : { ok: false, error: errorMessage.value }
  }

  async function onImportFormatFileSelected(file, formatId) {
    const format = findImportFormat(formatId)
    if (!format) return
    if (!hasExtension(file.name, format.extensions)) {
      setModeErrorMessage(t('importFormatFileTypeError', 'Dateityp passt nicht zum gewählten Import.'))
      return
    }

    setModeErrorMessage('')
    const result = await importText(format, await file.text(), file.name)
    if (!result.ok) errorMessage.value = result.error
  }

  // Pasted text; the error goes back to the dialog, so the text can be fixed and imported again.
  // Without a file the data is named after the format (`<format id>.json`).
  async function onImportFormatTextSubmitted({ formatId, text, fileName = '' }) {
    const format = findImportFormat(formatId)
    if (!format) return { ok: false, error: '' }
    if (!String(text).trim()) {
      return { ok: false, error: t('importFormatEmptyText', 'Bitte zuerst Text einfügen.') }
    }
    setModeErrorMessage('')
    return importText(format, text, fileName || `${format.id}.txt`)
  }

  return { onImportFormatFileSelected, onImportFormatTextSubmitted }
}
