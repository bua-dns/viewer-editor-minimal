// Reading the `autosuggest` config of a Wikidata field: the prioritize rules (`claimPresence`,
// `claimValueMatch`) and `alsoGetDataFrom`. One place for the definition shapes the config accepts,
// shared by the suggestion input, the field display and the config editor.
import { isPlainObject } from './objects'

/** The first of `keys` whose value on `entry` is a string, or ''. */
function firstStringOf(entry, keys) {
  for (const key of keys) {
    if (typeof entry?.[key] === 'string') return entry[key]
  }
  return ''
}

/** The first of `keys` whose value on `entry` is a non-blank string, trimmed, or ''. */
function firstNonBlankOf(entry, keys) {
  for (const key of keys) {
    const value = typeof entry?.[key] === 'string' ? entry[key].trim() : ''
    if (value) return value
  }
  return ''
}

// claimPresence takes a property id as a string or as `{ propertyId | property, propertyLabel | label }`;
// claimValueMatch takes `{ property, value, label }`.
const RULE_SHAPES = {
  claimPresence: {
    readPropertyId: (definition) =>
      typeof definition === 'string' ? definition : firstStringOf(definition, ['propertyId', 'property']),
    labelKeys: ['propertyLabel', 'label'],
  },
  claimValueMatch: {
    readPropertyId: (definition) => definition?.property,
    labelKeys: ['label'],
  },
}

/** The property ids named by the definitions of one prioritize rule; unknown rules name none. */
export function getPropertyIdsForPrioritizeRule(ruleName, defs) {
  const shape = RULE_SHAPES[ruleName]
  if (!shape || !Array.isArray(defs)) return []

  return defs.map((definition) => String(shape.readPropertyId(definition) || '').trim()).filter(Boolean)
}

/** The display label of one prioritize definition, or ''. */
export function getPropertyLabelForPrioritizeRule(ruleName, definition) {
  const shape = RULE_SHAPES[ruleName]
  if (!shape || !isPlainObject(definition)) return ''
  return firstNonBlankOf(definition, shape.labelKeys)
}

/** The rules of `prioritize` as `[ruleName, ruleConfig]`, optionally only those with `flagName` set. */
function selectRules(prioritize, flagName) {
  if (!isPlainObject(prioritize)) return []
  return Object.entries(prioritize).filter(
    ([, ruleConfig]) => isPlainObject(ruleConfig) && (!flagName || ruleConfig[flagName]),
  )
}

/** Property ids of all rules with `flagName` set (e.g. `showInSuggestion`), without duplicates. */
export function collectPrioritizePropertyIds(prioritize, flagName) {
  const propertyIds = new Set()
  for (const [ruleName, ruleConfig] of selectRules(prioritize, flagName)) {
    getPropertyIdsForPrioritizeRule(ruleName, ruleConfig.defs).forEach((propertyId) => propertyIds.add(propertyId))
  }
  return Array.from(propertyIds)
}

/**
 * Labels by property id from the rule definitions; the first label for a property wins.
 * With `flagName`, only rules that have that flag set count.
 */
export function collectPrioritizePropertyLabels(prioritize, { flagName = '' } = {}) {
  const labelsByPropertyId = {}
  for (const [ruleName, ruleConfig] of selectRules(prioritize, flagName)) {
    if (!Array.isArray(ruleConfig.defs)) continue
    for (const definition of ruleConfig.defs) {
      const [propertyId] = getPropertyIdsForPrioritizeRule(ruleName, [definition])
      const label = getPropertyLabelForPrioritizeRule(ruleName, definition)
      if (!label) continue
      if (propertyId) labelsByPropertyId[propertyId] ??= label
    }
  }
  return labelsByPropertyId
}

/**
 * `alsoGetDataFrom` as a list of `{ propertyId, label }`, unvalidated and untrimmed (the config editor
 * shows what was typed). Accepts one property id, a list of ids, or definitions with
 * `propertyId | property` and `label | propertyLabel`.
 */
export function normalizeAlsoGetDataFromDefs(value) {
  if (typeof value === 'string') return [{ propertyId: value, label: '' }]
  if (!Array.isArray(value)) return []

  return value.map((entry) => {
    if (typeof entry === 'string') return { propertyId: entry, label: '' }
    return {
      propertyId: firstStringOf(entry, ['propertyId', 'property']),
      label: firstStringOf(entry, ['label', 'propertyLabel']),
    }
  })
}

/** The `claimPresence` definitions as `{ propertyId, propertyLabel }` rows for the config editor. */
export function normalizeClaimPresenceDefs(defs) {
  if (!Array.isArray(defs)) return []

  return defs.map((entry) => {
    if (typeof entry === 'string') return { propertyId: entry, propertyLabel: '' }
    return {
      propertyId: firstStringOf(entry, ['propertyId', 'property']),
      propertyLabel: firstStringOf(entry, ['propertyLabel', 'label']),
    }
  })
}
