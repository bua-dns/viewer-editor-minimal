// Plugins are compiled into a project build (build-tools/pluginLoader.js) and set up once, after
// the basic config has loaded and before the app mounts. They reach the app only through the
// `host` object built here, never through stores or composables.
import { isPlainObject } from '../domain/objects'

// Raise on every change that breaks an existing plugin.
export const PLUGIN_API_VERSION = 1

const PLUGIN_ID_PATTERN = /^[a-z0-9][a-z0-9_-]*$/i

function describeInvalidPlugin(plugin) {
  if (!isPlainObject(plugin)) return 'the default export must be an object'
  if (typeof plugin.id !== 'string' || !PLUGIN_ID_PATTERN.test(plugin.id)) {
    return '"id" must use letters, digits, "-" and "_" only'
  }
  if (plugin.apiVersion !== PLUGIN_API_VERSION) {
    return `"apiVersion" is ${JSON.stringify(plugin.apiVersion)}, this app provides ${PLUGIN_API_VERSION}`
  }
  if (typeof plugin.setup !== 'function') return '"setup" must be a function'
  return ''
}

// Wording handles of a plugin live under `plugin.<id>.`, so plugins cannot overwrite app texts.
function pickOwnWording(pluginId, wording) {
  if (!isPlainObject(wording)) return {}
  const prefix = `plugin.${pluginId}.`
  return Object.fromEntries(Object.entries(wording).filter(([key]) => key.startsWith(prefix)))
}

// `stagedWording` collects the plugin's texts; they are applied only when its setup succeeds.
function createHost(pluginId, services, stagedWording) {
  return Object.freeze({
    pluginId,
    apiVersion: PLUGIN_API_VERSION,
    importFormats: Object.freeze({
      register: (definition) => services.importFormats.register(definition, pluginId),
    }),
    exportFormats: Object.freeze({
      register: (definition) => services.exportFormats.register(definition, pluginId),
    }),
    derivedValues: Object.freeze({
      register: (definition) => services.derivedValues.register(definition, pluginId),
    }),
    wording: Object.freeze({
      add: (wording) => stagedWording.push(pickOwnWording(pluginId, wording)),
    }),
    config: Object.freeze({
      // The plugin's own block `plugins.<id>` of the basic config; `{}` when not set.
      get: () => services.getPluginConfig(pluginId),
    }),
  })
}

const REGISTRY_KEYS = ['importFormats', 'exportFormats', 'derivedValues']

function installOne(plugin, services, installedIds) {
  const problem = describeInvalidPlugin(plugin)
  if (problem) throw new Error(problem)
  if (installedIds.has(plugin.id)) throw new Error('listed twice')
  const stagedWording = []
  try {
    plugin.setup(createHost(plugin.id, services, stagedWording))
  } catch (error) {
    REGISTRY_KEYS.forEach((key) => services[key].removePlugin(plugin.id))
    throw error
  }
  stagedWording.forEach((wording) => services.addWording(wording))
  installedIds.add(plugin.id)
}

/**
 * Sets up every plugin; one that fails is skipped and reported, the others still run.
 * `services`: { importFormats, exportFormats, derivedValues: registries; addWording(dict), getPluginConfig(id) }.
 * Returns { installed: string[], failed: [{ id, error }] }.
 */
export function installPlugins(plugins, services) {
  const installedIds = new Set()
  const failed = []
  for (const plugin of Array.isArray(plugins) ? plugins : []) {
    try {
      installOne(plugin, services, installedIds)
    } catch (error) {
      failed.push({ id: typeof plugin?.id === 'string' ? plugin.id : '(unknown)', error: error.message })
    }
  }
  REGISTRY_KEYS.forEach((key) => services[key].seal())
  return { installed: [...installedIds], failed }
}
