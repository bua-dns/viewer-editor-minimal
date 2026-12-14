import path from 'node:path'
import { describe, expect, test } from 'vitest'
import { createPluginsModuleSource, pluginsModulePlugin, readPluginIds, resolvePlugins } from './pluginLoader.js'

const FIXTURE_PLUGINS_DIR = path.resolve('test/fixtures/plugins')
const env = { VIEWER_EDITOR_PLUGINS_DIR: FIXTURE_PLUGINS_DIR }
const root = process.cwd()

describe('readPluginIds', () => {
  test('accepts a list of ids, defaults to none', () => {
    expect(readPluginIds(undefined, 'p.json')).toEqual([])
    expect(readPluginIds(['wikitable-import', 'b_2'], 'p.json')).toEqual(['wikitable-import', 'b_2'])
  })

  test('rejects anything else with the file name in the message', () => {
    expect(() => readPluginIds('a', 'p.json')).toThrow('p.json: "plugins" must be a list')
    expect(() => readPluginIds(['../x'], 'p.json')).toThrow('invalid plugin id "../x"')
    expect(() => readPluginIds(['a', 'a'], 'p.json')).toThrow('listed twice')
  })
})

describe('resolvePlugins', () => {
  test('finds index.js of each plugin in the plugins dir from the env', () => {
    const result = resolvePlugins({ ids: ['fixture-format'], root, env })
    expect(result.dir).toBe(FIXTURE_PLUGINS_DIR)
    expect(result.plugins).toEqual([{ id: 'fixture-format', entry: path.join(FIXTURE_PLUGINS_DIR, 'fixture-format', 'index.js') }])
  })

  test('a missing plugin stops the build and names the available ones', () => {
    expect(() => resolvePlugins({ ids: ['nope'], root, env }))
      .toThrow(/Plugin "nope" not found.*Available: fixture-format\./)
  })
})

describe('virtual plugins module', () => {
  test('imports each plugin and exports them as a list; the generic build gets []', () => {
    const entry = path.join(FIXTURE_PLUGINS_DIR, 'fixture-format', 'index.js')
    const source = createPluginsModuleSource([{ id: 'fixture-format', entry }])
    expect(source).toContain(`import plugin0 from ${JSON.stringify(entry.split(path.sep).join('/'))}`)
    expect(source).toContain('export default [plugin0]')
    expect(createPluginsModuleSource([])).toBe('export default []\n')
  })

  test('the Vite plugin resolves and loads only its own module id', () => {
    const plugin = pluginsModulePlugin([])
    const resolved = plugin.resolveId('virtual:viewer-editor-plugins')
    expect(plugin.load(resolved)).toBe('export default []\n')
    expect(plugin.resolveId('vue')).toBeNull()
  })
})
