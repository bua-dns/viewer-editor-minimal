import { describe, expect, test, vi } from 'vitest'
import { ref } from 'vue'
import { useImportFormatImport } from './useImportFormatImport'

const linesFormat = {
  id: 'lines',
  extensions: ['.lines'],
  parse: (text) => (text ? { ok: true, payload: { data: [{ line: text }] } } : { ok: false, error: 'empty' }),
}

function createFile(name, text) {
  return { name, text: async () => text }
}

function createModel({ format = linesFormat } = {}) {
  const deps = {
    findImportFormat: (id) => (id === format.id ? format : null),
    setDataMode: vi.fn(),
    setModeErrorMessage: vi.fn(),
    errorMessage: ref(''),
    t: (key, fallback) => fallback,
    openDataFromText: vi.fn(async () => true),
  }
  return { ...deps, ...useImportFormatImport(deps) }
}

describe('useImportFormatImport', () => {
  test('opens the parsed payload as JSON data', async () => {
    const model = createModel()

    await model.onImportFormatFileSelected(createFile('ships.lines', 'a'), 'lines')

    expect(model.setDataMode).toHaveBeenCalledWith('json')
    expect(model.openDataFromText).toHaveBeenCalledWith(JSON.stringify({ data: [{ line: 'a' }] }), 'ships.json')
  })

  test('a parse error is shown and nothing is opened', async () => {
    const model = createModel()

    await model.onImportFormatFileSelected(createFile('ships.lines', ''), 'lines')

    expect(model.errorMessage.value).toBe('empty')
    expect(model.openDataFromText).not.toHaveBeenCalled()
    expect(model.setDataMode).not.toHaveBeenCalled()
  })

  test('a parser that throws counts as a parse error', async () => {
    const model = createModel({ format: { ...linesFormat, parse: () => { throw new Error('line 3: broken') } } })
    await model.onImportFormatFileSelected(createFile('ships.lines', 'a'), 'lines')
    expect(model.errorMessage.value).toBe('line 3: broken')
    expect(model.openDataFromText).not.toHaveBeenCalled()
  })

  test('a file with another extension is rejected', async () => {
    const model = createModel()
    await model.onImportFormatFileSelected(createFile('ships.csv', 'a'), 'lines')
    expect(model.setModeErrorMessage).toHaveBeenCalledWith('Dateityp passt nicht zum gewählten Import.')
    expect(model.openDataFromText).not.toHaveBeenCalled()
  })
})

describe('useImportFormatImport pasted text', () => {
  test('imports pasted text, named after the format', async () => {
    const model = createModel()
    const result = await model.onImportFormatTextSubmitted({ formatId: 'lines', text: 'a' })
    expect(result).toEqual({ ok: true })
    expect(model.setDataMode).toHaveBeenCalledWith('json')
    expect(model.openDataFromText).toHaveBeenCalledWith(JSON.stringify({ data: [{ line: 'a' }] }), 'lines.json')
  })

  test('a file read into the dialog keeps its name', async () => {
    const model = createModel()
    await model.onImportFormatTextSubmitted({ formatId: 'lines', text: 'a', fileName: 'ships.lines' })
    expect(model.openDataFromText).toHaveBeenCalledWith(expect.any(String), 'ships.json')
  })

  test('errors go back to the dialog, not under the list', async () => {
    const model = createModel({ format: { ...linesFormat, parse: () => ({ ok: false, error: 'Zeile 2: kaputt' }) } })
    const result = await model.onImportFormatTextSubmitted({ formatId: 'lines', text: 'x' })
    expect(result).toEqual({ ok: false, error: 'Zeile 2: kaputt' })
    expect(model.errorMessage.value).toBe('')
    expect(model.openDataFromText).not.toHaveBeenCalled()
  })

  test('empty text is refused before parsing', async () => {
    const model = createModel()
    const result = await model.onImportFormatTextSubmitted({ formatId: 'lines', text: '  \n' })
    expect(result).toEqual({ ok: false, error: 'Bitte zuerst Text einfügen.' })
  })
})
