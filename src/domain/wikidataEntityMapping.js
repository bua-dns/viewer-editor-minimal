// Wikidata fields between the viewer and Strapi. The viewer keeps an entity flat
// (`{ id, label, description, ...extra }`); Strapi stores it as a component
// (`{ wikidata_id, label, description, additional_data: { ...extra } }`).
import { isPlainObject } from './objects'

const WIKIDATA_AUTOSUGGEST_TYPE = 'wikidata-autosuggest'
const COMPONENT_OWN_KEYS = new Set(['id', 'wikidata_id', 'label', 'description', 'additional_data'])

export function isWikidataAutosuggestType(type) {
  return String(type || '').trim().toLowerCase() === WIKIDATA_AUTOSUGGEST_TYPE
}

function trimmedString(value) {
  return typeof value === 'string' ? value.trim() : ''
}

/** Strapi component → viewer entity; `additional_data` is spread into the entity. */
export function normalizeWikidataEntityFromStrapi(entity) {
  if (!isPlainObject(entity)) return entity

  const wikidataId = trimmedString(entity.wikidata_id) || trimmedString(entity.id)
  if (!wikidataId) return entity

  const additionalData = isPlainObject(entity.additional_data) ? entity.additional_data : {}
  const mergedEntity = { ...additionalData, ...entity, id: wikidataId }
  delete mergedEntity.wikidata_id
  delete mergedEntity.additional_data
  return mergedEntity
}

/** Viewer entity → Strapi component; every key besides id, label and description goes to `additional_data`. */
export function normalizeWikidataEntityForStrapi(entity) {
  if (!isPlainObject(entity)) return entity

  const wikidataId = trimmedString(entity.wikidata_id) || trimmedString(entity.id)
  if (!wikidataId) return entity

  const nextEntity = { wikidata_id: wikidataId, label: entity.label, description: entity.description }

  const additionalData = isPlainObject(entity.additional_data) ? { ...entity.additional_data } : {}
  Object.entries(entity).forEach(([key, value]) => {
    if (!COMPONENT_OWN_KEYS.has(key)) additionalData[key] = value
  })
  if (Object.keys(additionalData).length) nextEntity.additional_data = additionalData

  return nextEntity
}

function mapWikidataFieldValue(value, fieldConfig, mapEntity) {
  if (!isWikidataAutosuggestType(fieldConfig?.type) || !Array.isArray(value)) return value
  return value.map(mapEntity)
}

/** A field value as loaded from Strapi, in viewer shape (only Wikidata fields change). */
export function normalizeOnlineFieldValueFromStrapi(value, fieldConfig) {
  return mapWikidataFieldValue(value, fieldConfig, normalizeWikidataEntityFromStrapi)
}

/** Changed fields in the shape Strapi expects (only Wikidata fields change). */
export function normalizeOnlineChangedFieldsForStrapi(changedFields = {}, fieldConfigs = {}) {
  if (!isPlainObject(changedFields)) return {}

  const normalizedFieldConfigs = isPlainObject(fieldConfigs) ? fieldConfigs : {}
  const nextFields = {}
  Object.entries(changedFields).forEach(([fieldKey, value]) => {
    nextFields[fieldKey] = mapWikidataFieldValue(value, normalizedFieldConfigs[fieldKey], normalizeWikidataEntityForStrapi)
  })
  return nextFields
}

/** Keys of the Wikidata fields in `settings.fields` (these need `populate` in Strapi requests). */
export function getWikidataAutosuggestFieldKeysFromSettings(settings = {}) {
  const fields = settings?.fields
  if (!isPlainObject(fields)) return []

  return Object.entries(fields)
    .filter(([, fieldConfig]) => isWikidataAutosuggestType(fieldConfig?.type))
    .map(([fieldKey]) => String(fieldKey || '').trim())
    .filter(Boolean)
}
