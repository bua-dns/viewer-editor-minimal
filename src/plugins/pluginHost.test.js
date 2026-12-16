import { describe, expect, test, vi } from 'vitest'
import fixturePlugin from '../../test/fixtures/plugins/fixture-format/index.js'
import { copiedValuesOf, createDerivedValuesRegistry, deriveValues, describeCopiedValues, getDerivedExportKeys } from './derivedValues'
import { buildExport, createExportFormatRegistry } from './exportFormats'
import { createImportFormatRegistry } from './importFormats'
import { PLUGIN_API_VERSION, installPlugins } from './pluginHost'

function createServices(pluginConfig = {}) {
  return {
    importFormats: createImportFormatRegistry(),
    exportFormats: createExportFormatRegistry(),
    derivedValues: createDerivedValuesRegistry(),
    addWording: vi.fn(),
    getPluginConfig: vi.fn((id) => pluginConfig[id] || {}),
  }
}

describe('installPlugins', () => {
  test('the fixture plugin registers its format, wording and reads its config (API contract)', () => {
    const services = createServices({ 'fixture-format': { prefix: '> ' } })
    const result = installPlugins([fixturePlugin], services)

    expect(result).toEqual({ installed: ['fixture-format'], failed: [] })
    expect(services.addWording).toHaveBeenCalledWith({
      'plugin.fixture-format.import': { de: 'Zeilen importieren', en: 'Import lines' },
    })
    const format = services.importFormats.find('lines')
    expect(format).toMatchObject({ pluginId: 'fixture-format', extensions: ['.lines'] })
    expect(format.parse('a\nb')).toEqual({ ok: true, payload: { data: [{ line: '> a' }, { line: '> b' }] } })
  })

  test('a plugin for another API version is skipped and reported, the others still run', () => {
    const services = createServices()
    const outdated = { id: 'old', apiVersion: PLUGIN_API_VERSION + 1, setup: vi.fn() }
    const result = installPlugins([outdated, fixturePlugin], services)

    expect(outdated.setup).not.toHaveBeenCalled()
    expect(result.installed).toEqual(['fixture-format'])
    expect(result.failed).toEqual([{ id: 'old', error: expect.stringContaining('apiVersion') }])
  })

  test('a plugin whose setup throws is reported, not fatal', () => {
    const broken = { id: 'broken', apiVersion: PLUGIN_API_VERSION, setup: () => { throw new Error('boom') } }
    const result = installPlugins([broken], createServices())
    expect(result).toEqual({ installed: [], failed: [{ id: 'broken', error: 'boom' }] })
  })

  test('a plugin whose setup throws midway keeps none of its registrations or wording', () => {
    const services = createServices()
    const halfDone = {
      id: 'half',
      apiVersion: PLUGIN_API_VERSION,
      setup: (host) => {
        host.wording.add({ 'plugin.half.label': { de: 'Halb' } })
        host.importFormats.register({ id: 'half-format', labelFallback: 'H', extensions: ['.h'], parse() {} })
        throw new Error('step two failed')
      },
    }
    const result = installPlugins([halfDone, fixturePlugin], services)

    expect(result).toEqual({ installed: ['fixture-format'], failed: [{ id: 'half', error: 'step two failed' }] })
    expect(services.importFormats.find('half-format')).toBeNull()
    expect(services.importFormats.find('lines')).not.toBeNull()
    expect(services.addWording).not.toHaveBeenCalledWith({ 'plugin.half.label': { de: 'Halb' } })
  })

  test('a plugin listed twice is set up once', () => {
    const result = installPlugins([fixturePlugin, fixturePlugin], createServices())
    expect(result.installed).toEqual(['fixture-format'])
    expect(result.failed).toEqual([{ id: 'fixture-format', error: 'listed twice' }])
  })

  test('wording outside the plugin namespace is dropped', () => {
    const services = createServices()
    const plugin = {
      id: 'p',
      apiVersion: PLUGIN_API_VERSION,
      setup: (host) => host.wording.add({ uploadJson: { de: 'X' }, 'plugin.p.ok': { de: 'Y' } }),
    }
    installPlugins([plugin], services)
    expect(services.addWording).toHaveBeenCalledWith({ 'plugin.p.ok': { de: 'Y' } })
  })

  test('no format can be registered after setup', () => {
    const services = createServices()
    let lateHost = null
    installPlugins([{ id: 'late', apiVersion: PLUGIN_API_VERSION, setup: (host) => { lateHost = host } }], services)
    expect(() => lateHost.importFormats.register({ id: 'x', labelFallback: 'X', extensions: ['.x'], parse() {} }))
      .toThrow('during plugin setup')
  })
})

describe('import format registry', () => {
  test('rejects invalid definitions and duplicate ids', () => {
    const registry = createImportFormatRegistry()
    expect(() => registry.register({ id: 'a', labelFallback: 'A', extensions: ['txt'], parse() {} })).toThrow('extensions')
    registry.register({ id: 'a', labelFallback: 'A', extensions: ['.txt'], parse() {} })
    expect(() => registry.register({ id: 'a', labelFallback: 'A', extensions: ['.txt'], parse() {} })).toThrow('already')
    expect(registry.list().map((format) => format.id)).toEqual(['a'])
    expect(registry.find('a').acceptsText).toBe(false)
    registry.register({ id: 'b', labelFallback: 'B', extensions: ['.txt'], acceptsText: true, parse() {} })
    expect(registry.find('b').acceptsText).toBe(true)
  })
})

describe('derived values', () => {
  const definition = { id: 'labels', titleFallback: 'Für Wikidata', derive: (item) => [{ key: 'label_de', value: item.name }] }

  test('a plugin registers a provider; it is read-only after setup', () => {
    const services = createServices()
    let lateHost = null
    const plugin = { id: 'p', apiVersion: PLUGIN_API_VERSION, setup: (host) => { lateHost = host; host.derivedValues.register(definition) } }
    expect(installPlugins([plugin], services).installed).toEqual(['p'])
    expect(services.derivedValues.find('labels')).toMatchObject({ pluginId: 'p', titleFallback: 'Für Wikidata' })
    expect(() => lateHost.derivedValues.register({ ...definition, id: 'late' })).toThrow('during plugin setup')
  })

  test('rejects a provider without derive()', () => {
    expect(() => createDerivedValuesRegistry().register({ id: 'x', titleFallback: 'X' })).toThrow('"derive"')
  })

  test('deriveValues normalises the result and turns a failing provider into an error', () => {
    const provider = { ...definition, derive: () => [{ key: 'a', value: 1960 }, { value: 'no key' }, { key: 'b', value: null, hint: 'fehlt: Baujahr' }] }
    expect(deriveValues(provider, {}).values).toEqual([
      { key: 'a', value: '1960', hint: '' },
      { key: 'b', value: '', hint: 'fehlt: Baujahr' },
    ])
    const broken = { ...definition, derive: () => { throw new Error('boom') } }
    expect(deriveValues(broken, {})).toMatchObject({ values: [], error: 'boom' })
    expect(deriveValues({ ...definition, derive: () => 'x' }, {}).error).toContain('must return a list')
  })
})

describe('export formats', () => {
  const definition = { id: 'qs', labelFallback: 'QuickStatements', fileName: 'quickstatements.txt', build: (items) => ({ text: `${items.length}`, summary: ['ok'] }) }

  test('a plugin registers an export format; invalid file names are rejected', () => {
    const services = createServices()
    const plugin = { id: 'p', apiVersion: PLUGIN_API_VERSION, setup: (host) => host.exportFormats.register(definition) }
    installPlugins([plugin], services)
    expect(services.exportFormats.find('qs')).toMatchObject({ pluginId: 'p', fileName: 'quickstatements.txt', mimeType: 'text/plain' })
    expect(() => createExportFormatRegistry().register({ ...definition, fileName: 'no extension' })).toThrow('"fileName"')
  })

  test('buildExport returns text and summary, or the error of a failing format', () => {
    expect(buildExport(definition, [{}, {}])).toEqual({ text: '2', summary: ['ok'], error: '' })
    expect(buildExport({ ...definition, build: () => ({}) }, []).error).toContain('{ text }')
    expect(buildExport({ ...definition, build: () => { throw new Error('boom') } }, []).error).toBe('boom')
  })

  test('buildExport passes the Wikidata check; without one, nothing counts as found', () => {
    const seen = []
    const probe = { ...definition, build: (items, context) => {
      seen.push([context.wikidataCheckStatus, context.wikidataIdsOf(items[0])])
      return { text: '' }
    } }
    buildExport(probe, [{}])
    buildExport(probe, [{}], { wikidataCheckStatus: 'done', wikidataIdsOf: () => ['Q1'] })
    expect(seen).toEqual([['idle', []], ['done', ['Q1']]])
  })
})

describe('copied derived values', () => {
  const provider = {
    id: 'labels',
    exportKey: 'Für Wikidata',
    derive: (item) => [{ key: 'label_de', value: item.name ? `${item.name} (Schiff)` : '' }, { key: 'P31', value: '' }],
  }

  test('copiedValuesOf reads the recorded copies; nothing without exportKey or record', () => {
    expect(copiedValuesOf(provider, { 'Für Wikidata': { label_de: 'x' } })).toEqual({ label_de: 'x' })
    expect(copiedValuesOf(provider, { name: 'Anna' })).toEqual({})
    expect(copiedValuesOf({ ...provider, exportKey: '' }, { 'Für Wikidata': { label_de: 'x' } })).toEqual({})
    expect(getDerivedExportKeys([provider, { ...provider, exportKey: '' }])).toEqual(['Für Wikidata'])
  })

  test('describeCopiedValues: only copied values count, changed ones are named', () => {
    expect(describeCopiedValues(provider, { name: 'Anna' })).toEqual({ copied: false, changed: [] })
    expect(describeCopiedValues(provider, { name: 'Anna', 'Für Wikidata': { label_de: 'Anna (Schiff)' } }))
      .toEqual({ copied: true, changed: [] })
    expect(describeCopiedValues(provider, { name: 'Berta', 'Für Wikidata': { label_de: 'Anna (Schiff)' } }).changed)
      .toEqual(['label_de: kopiert „Anna (Schiff)“, jetzt „Berta (Schiff)“'])
  })

  test('the registry keeps exportKey', () => {
    const registry = createDerivedValuesRegistry()
    registry.register({ id: 'a', titleFallback: 'A', derive: () => [], exportKey: 'Für Wikidata' })
    registry.register({ id: 'b', titleFallback: 'B', derive: () => [] })
    expect(registry.list().map((entry) => entry.exportKey)).toEqual(['Für Wikidata', ''])
  })

  test('wikidataLookup is optional, and must be a function when given', () => {
    const registry = createDerivedValuesRegistry()
    const lookup = () => null
    registry.register({ id: 'a', titleFallback: 'A', derive: () => [], wikidataLookup: lookup })
    registry.register({ id: 'b', titleFallback: 'B', derive: () => [] })
    expect(registry.list().map((entry) => entry.wikidataLookup)).toEqual([lookup, null])
    expect(() => registry.register({ id: 'c', titleFallback: 'C', derive: () => [], wikidataLookup: 'P14780' }))
      .toThrow('"wikidataLookup" must be a function')
  })
})
