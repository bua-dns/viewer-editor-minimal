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

function createModel({ format = linesFormat, opened = true } = {}) {
  const deps = {
    findImportFormat: (id) => (id === format.id ? format : null),
    setDataMode: vi.fn(),
    setModeErrorMessage: vi.fn(),
    errorMessage: ref(''),
    isDirty: ref(false),
    t: (key, fallback) => fallback,
    openDataFromText: vi.fn(async () => opened),
  }
  return { ...deps, ...useImportFormatImport(deps) }
}

describe('useImportFormatImport', () => {
  test('opens the parsed payload as JSON data that counts as changed', async () => {
    const model = createModel()

    await model.onImportFormatFileSelected(createFile('ships.lines', 'a'), 'lines')

    expect(model.setDataMode).toHaveBeenCalledWith('json')
    expect(model.openDataFromText).toHaveBeenCalledWith(JSON.stringify({ data: [{ line: 'a' }] }), 'ships.json')
    expect(model.isDirty.value).toBe(true)
  })

  test('data the JSON path rejects does not count as changed', async () => {
    const model = createModel({ opened: false })
    await model.onImportFormatFileSelected(createFile('ships.lines', 'a'), 'lines')
    expect(model.isDirty.value).toBe(false)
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
