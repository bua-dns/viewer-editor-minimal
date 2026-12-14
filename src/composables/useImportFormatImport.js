// Import through a format contributed by a plugin (src/plugins/importFormats.js).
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
  isDirty,
  t,
  openDataFromText,
}) {
  // A plugin format turns the file into the JSON payload `{ data, config? }`, which then takes
  // the normal JSON path. The data mode switches to JSON so an embedded config is applied; the
  // export format can be switched back afterwards. The state counts as changed, like after
  // "start from scratch", so the result can be downloaded at once.
  async function onImportFormatFileSelected(file, formatId) {
    const format = findImportFormat(formatId)
    if (!format) return
    if (!hasExtension(file.name, format.extensions)) {
      setModeErrorMessage(t('importFormatFileTypeError', 'Dateityp passt nicht zum gewählten Import.'))
      return
    }

    setModeErrorMessage('')
    const result = parseWithImportFormat(format, await file.text(), file.name)
    if (!result.ok) {
      errorMessage.value = result.error || t('importFormatError', 'Die Datei konnte nicht gelesen werden.')
      return
    }

    setDataMode('json')
    if (await openDataFromText(JSON.stringify(result.payload), toJsonFileName(file.name))) {
      isDirty.value = true
    }
  }

  return { onImportFormatFileSelected }
}
