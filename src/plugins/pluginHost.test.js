import { describe, expect, test, vi } from 'vitest'
import fixturePlugin from '../../test/fixtures/plugins/fixture-format/index.js'
import { createImportFormatRegistry } from './importFormats'
import { PLUGIN_API_VERSION, installPlugins } from './pluginHost'

function createServices(pluginConfig = {}) {
  return {
    importFormats: createImportFormatRegistry(),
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
