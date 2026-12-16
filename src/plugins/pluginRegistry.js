// The common shape of every plugin extension point: entries are registered during plugin setup,
// validated by a rules table, unique by id, and read-only once installPlugins() has sealed it.
import { isPlainObject } from '../domain/objects'

export function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== ''
}

/**
 * kind: the entry's name in error messages ("import format").
 * rules: [[check(definition), message], …]; the first failing rule describes the problem.
 * toEntry(definition, pluginId): the frozen entry that is stored.
 */
export function createPluginRegistry({ kind, rules, toEntry }) {
  const entries = new Map()
  const ownerById = new Map()
  let sealed = false

  function describeInvalid(definition) {
    if (!isPlainObject(definition)) return `the ${kind} must be an object`
    const failedRule = rules.find(([check]) => !check(definition))
    return failedRule ? failedRule[1] : ''
  }

  function register(definition, pluginId = '') {
    if (sealed) throw new Error(`A ${kind} can only be registered during plugin setup.`)
    const problem = describeInvalid(definition)
    if (problem) throw new Error(`Invalid ${kind}: ${problem}.`)
    if (entries.has(definition.id)) throw new Error(`The ${kind} "${definition.id}" is already registered.`)
    entries.set(definition.id, Object.freeze(toEntry(definition, pluginId)))
    ownerById.set(definition.id, pluginId)
  }

  // Drops what a plugin registered, so a plugin whose setup failed leaves nothing half-installed.
  function removePlugin(pluginId) {
    for (const [id, owner] of ownerById) {
      if (owner !== pluginId) continue
      entries.delete(id)
      ownerById.delete(id)
    }
  }

  return {
    register,
    removePlugin,
    seal() {
      sealed = true
    },
    list() {
      return [...entries.values()]
    },
    find(id) {
      return entries.get(id) || null
    },
  }
}
