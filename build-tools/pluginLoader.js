// Plugins: a project lists plugin ids in project.json (`"plugins": ["wikitable-import"]`); each id
// is a folder with an `index.js` in the plugins repo. The Vite plugin below compiles them into the
// build through the virtual module `virtual:viewer-editor-plugins`, which src/main.js imports.
// The generic build gets an empty list. Runs in Node (vite.config.js), never in the browser.
import fs from 'node:fs'
import path from 'node:path'

export const DEFAULT_PLUGINS_DIR = '../viewer-editor-plugins'
export const PLUGINS_DIR_ENV_KEY = 'VIEWER_EDITOR_PLUGINS_DIR'
export const PLUGINS_MODULE_ID = 'virtual:viewer-editor-plugins'
const RESOLVED_MODULE_ID = `\0${PLUGINS_MODULE_ID}`
const PLUGIN_ENTRY = 'index.js'
const PLUGIN_ID_PATTERN = /^[a-z0-9][a-z0-9_-]*$/i

// `plugins` in project.json: optional list of plugin ids, each listed once.
export function readPluginIds(value, fileName) {
  if (value === undefined) return []
  if (!Array.isArray(value)) throw new Error(`${fileName}: "plugins" must be a list of plugin ids.`)
  const invalid = value.filter((id) => typeof id !== 'string' || !PLUGIN_ID_PATTERN.test(id))
  if (invalid.length) {
    throw new Error(`${fileName}: invalid plugin id ${JSON.stringify(invalid[0])} (letters, digits, "-" and "_").`)
  }
  if (new Set(value).size !== value.length) throw new Error(`${fileName}: a plugin is listed twice.`)
  return [...value]
}

function listPlugins(pluginsDir) {
  if (!fs.existsSync(pluginsDir)) return []
  return fs
    .readdirSync(pluginsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(pluginsDir, entry.name, PLUGIN_ENTRY)))
    .map((entry) => entry.name)
}

// Returns the plugins dir and one { id, entry } per id; a missing plugin stops the build.
export function resolvePlugins({ ids, root, env = {} }) {
  const dir = path.resolve(root, env[PLUGINS_DIR_ENV_KEY] || DEFAULT_PLUGINS_DIR)
  const plugins = ids.map((id) => {
    const entry = path.join(dir, id, PLUGIN_ENTRY)
    if (!fs.existsSync(entry)) {
      const available = listPlugins(dir)
      const hint = available.length ? `Available: ${available.join(', ')}.` : 'No plugins found there.'
      throw new Error(`Plugin "${id}" not found: ${entry} is missing. ${hint}`)
    }
    return { id, entry }
  })
  return { dir, plugins }
}

export function createPluginsModuleSource(plugins) {
  const imports = plugins.map(({ entry }, index) => `import plugin${index} from ${JSON.stringify(toImportPath(entry))}`)
  const list = plugins.map((_, index) => `plugin${index}`).join(', ')
  return [...imports, `export default [${list}]`].join('\n') + '\n'
}

// Vite wants forward slashes, also on Windows.
function toImportPath(filePath) {
  return filePath.split(path.sep).join('/')
}

export function pluginsModulePlugin(plugins = []) {
  return {
    name: 'viewer-editor-plugins',
    resolveId(id) {
      return id === PLUGINS_MODULE_ID ? RESOLVED_MODULE_ID : null
    },
    load(id) {
      return id === RESOLVED_MODULE_ID ? createPluginsModuleSource(plugins) : null
    },
  }
}
