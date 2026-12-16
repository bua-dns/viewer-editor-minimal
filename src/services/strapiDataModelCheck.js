// "Datenmodell-Implementierung prüfen": does Strapi deliver the component fields of each collection in
// the shape the viewer expects — Wikidata fields with `id` + `label` per entity, date fields as the
// component `{ date_display, date_earliest, date_latest }` with text parts? Reads the viewer settings in the layout
// the basic config asks for (viewerSettingsLayout.js), so it checks the same collections the app loads.
import {
  fetchDroppingInvalidPopulateKeys,
  resolveItemsPathFromSettings,
} from './strapiApi'
import { fetchViewerSettingsRecordFromStrapi } from './strapiCollectionConfig'
import { collectionConfigToSettings, readViewerSettingsLayout } from './viewerSettingsLayout'
import { isPlainObject } from '../domain/objects'
import { buildItemsPathWithPopulate } from '../domain/strapiQuery'
import { getWikidataAutosuggestFieldKeysFromSettings } from '../domain/wikidataEntityMapping'
import { DATE_BLOCK_PARTS, isDateBlockType } from '../domain/dateBlock'

const STATUS_RANK = { ok: 0, warning: 1, error: 2 }

function hasText(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function fieldResult(fieldKey, status, message) {
  return { fieldKey, status, message }
}

function checkFirstEntity(fieldKey, entity) {
  if (!entity) return fieldResult(fieldKey, 'error', `Field "${fieldKey}" entries must be objects.`)
  if (hasText(entity.id) && hasText(entity.label)) {
    return fieldResult(fieldKey, 'ok', `Field "${fieldKey}" matches viewer shape (id + label).`)
  }
  if (hasText(entity.wikidata_id)) {
    return fieldResult(fieldKey, 'error', `Field "${fieldKey}" uses "wikidata_id". Viewer expects "id" + "label" in each entity.`)
  }
  return fieldResult(fieldKey, 'error', `Field "${fieldKey}" entities must contain "id" and "label".`)
}

function hasField(valueSource, fieldKey) {
  return isPlainObject(valueSource) && Object.prototype.hasOwnProperty.call(valueSource, fieldKey)
}

function checkWikidataField(valueSource, fieldKey) {
  if (!hasField(valueSource, fieldKey)) return fieldResult(fieldKey, 'error', `Missing field "${fieldKey}" in items payload.`)
  const fieldValue = valueSource[fieldKey]
  if (!Array.isArray(fieldValue)) return fieldResult(fieldKey, 'error', `Field "${fieldKey}" must be an array.`)
  if (!fieldValue.length) {
    return fieldResult(fieldKey, 'warning', `Field "${fieldKey}" is an empty array, no entity shape could be verified.`)
  }
  return checkFirstEntity(fieldKey, fieldValue.find((entry) => isPlainObject(entry)))
}

function isTextPart(value) {
  return value === null || typeof value === 'string'
}

function checkDateBlockShape(fieldKey, block) {
  const missingParts = DATE_BLOCK_PARTS.filter((part) => !Object.prototype.hasOwnProperty.call(block, part))
  if (missingParts.length) {
    return fieldResult(fieldKey, 'error', `Field "${fieldKey}" lacks ${missingParts.join(', ')}. A date field needs date_display, date_earliest and date_latest.`)
  }
  const nonTextParts = DATE_BLOCK_PARTS.filter((part) => !isTextPart(block[part]))
  if (nonTextParts.length) {
    return fieldResult(fieldKey, 'error', `Field "${fieldKey}": ${nonTextParts.join(', ')} must be text fields.`)
  }
  return fieldResult(fieldKey, 'ok', `Field "${fieldKey}" matches the date block (date_display, date_earliest, date_latest).`)
}

// A date field is a non-repeatable Strapi component; populated, it comes as an object or null.
function checkDateField(valueSource, fieldKey) {
  if (!hasField(valueSource, fieldKey)) return fieldResult(fieldKey, 'error', `Missing field "${fieldKey}" in items payload.`)
  const fieldValue = valueSource[fieldKey]
  if (fieldValue === null) {
    return fieldResult(fieldKey, 'warning', `Field "${fieldKey}" is empty, no date block shape could be verified.`)
  }
  if (!isPlainObject(fieldValue)) {
    return fieldResult(fieldKey, 'error', `Field "${fieldKey}" must be a component (date_display, date_earliest, date_latest), not a plain value.`)
  }
  return checkDateBlockShape(fieldKey, fieldValue)
}

function getDateFieldKeysFromSettings(settings) {
  const fields = isPlainObject(settings?.fields) ? settings.fields : {}
  return Object.keys(fields).filter((fieldKey) => isDateBlockType(fields[fieldKey]?.type))
}

function worstStatus(statuses) {
  return statuses.reduce((worst, status) => (STATUS_RANK[status] > STATUS_RANK[worst] ? status : worst), 'ok')
}

function collectionError(collectionId, message) {
  return { collectionId, status: 'error', itemsPath: '', probePath: '', droppedPopulateKeys: [], wikidataFieldKeys: [], dateFieldKeys: [], checks: [fieldResult('', 'error', message)], rowCount: 0 }
}

/** Probes one item of the collection with its component fields populated and checks their shape. */
async function checkCollection({ profile, token }, { collectionId, settings, error }) {
  if (error) return collectionError(collectionId, error)
  const itemsPath = resolveItemsPathFromSettings(settings)
  if (!itemsPath) return collectionError(collectionId, 'The collection settings must provide itemsPath.')

  const wikidataFieldKeys = getWikidataAutosuggestFieldKeysFromSettings(settings)
  const dateFieldKeys = getDateFieldKeysFromSettings(settings)
  const buildPath = (populate) => buildItemsPathWithPopulate(itemsPath, { page: 1, pageSize: 1, populateFields: populate })
  const { payload, populateFields, droppedKeys } = await fetchDroppingInvalidPopulateKeys({
    profile,
    token,
    populateFields: [...wikidataFieldKeys, ...dateFieldKeys],
    buildPath,
  })
  if (!Array.isArray(payload?.data)) throw new Error(`Items response of ${itemsPath} must contain an array at data.`)

  const firstRow = payload.data[0] || null
  const valueSource = isPlainObject(firstRow?.attributes) ? firstRow.attributes : firstRow
  const checks = [
    ...wikidataFieldKeys.map((fieldKey) => checkWikidataField(valueSource, fieldKey)),
    ...dateFieldKeys.map((fieldKey) => checkDateField(valueSource, fieldKey)),
  ]
  const droppedStatus = droppedKeys.length ? 'warning' : 'ok'
  return {
    collectionId,
    status: worstStatus([...checks.map((check) => check.status), droppedStatus]),
    itemsPath,
    probePath: buildPath(populateFields),
    droppedPopulateKeys: droppedKeys,
    wikidataFieldKeys,
    dateFieldKeys,
    checks,
    rowCount: payload.data.length,
  }
}

function collectionsToCheck(layout) {
  const primary = { collectionId: layout.primaryId, settings: layout.settings }
  const secondaries = layout.secondaries.map(({ id, config, error }) =>
    error ? { collectionId: id, error } : { collectionId: id, settings: collectionConfigToSettings(config) },
  )
  return [primary, ...secondaries]
}

/**
 * Checks every collection of the layout: v1 the one `settings` (`collectionId` ''), v2 the primary
 * and each secondary collection. Returns `{ ok, status, collections }`, one entry per collection with
 * `collectionId`, `status`, `itemsPath`, `probePath`, `droppedPopulateKeys`, `wikidataFieldKeys`,
 * `dateFieldKeys`, `checks` and `rowCount`. Throws when the record lacks what the layout needs.
 */
export async function checkDataModelImplementationInStrapi({ profile, token = '', primaryCollection = '', secondaryCollections = [] }) {
  const record = await fetchViewerSettingsRecordFromStrapi({ profile, token })
  const layout = readViewerSettingsLayout(record, { primaryCollection, secondaryCollections })
  const collections = []
  for (const collection of collectionsToCheck(layout)) {
    collections.push(await checkCollection({ profile, token }, collection))
  }
  const status = worstStatus(collections.map((collection) => collection.status))
  return { ok: status !== 'error', status, collections }
}
