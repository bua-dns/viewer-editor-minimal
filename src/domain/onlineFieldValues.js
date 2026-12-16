// Field values between the viewer and Strapi. Only the component field types differ between the
// two sides: Wikidata fields (see wikidataEntityMapping) and date blocks (see dateBlock). Strapi
// returns components only when they are populated, so these fields are named in every request.
import { isPlainObject } from './objects'
import {
  isWikidataAutosuggestType,
  normalizeWikidataEntityForStrapi,
  normalizeWikidataEntityFromStrapi,
} from './wikidataEntityMapping'
import { isDateBlockType, normalizeDateBlockValue } from './dateBlock'

function mapWikidataValue(value, mapEntity) {
  return Array.isArray(value) ? value.map(mapEntity) : value
}

/** A field value as loaded from Strapi, in viewer shape. */
export function normalizeOnlineFieldValueFromStrapi(value, fieldConfig) {
  if (isWikidataAutosuggestType(fieldConfig?.type)) return mapWikidataValue(value, normalizeWikidataEntityFromStrapi)
  if (isDateBlockType(fieldConfig?.type)) return normalizeDateBlockValue(value)
  return value
}

function normalizeOnlineFieldValueForStrapi(value, fieldConfig) {
  if (isWikidataAutosuggestType(fieldConfig?.type)) return mapWikidataValue(value, normalizeWikidataEntityForStrapi)
  if (isDateBlockType(fieldConfig?.type)) return normalizeDateBlockValue(value)
  return value
}

/** Changed fields in the shape Strapi expects. */
export function normalizeOnlineChangedFieldsForStrapi(changedFields = {}, fieldConfigs = {}) {
  if (!isPlainObject(changedFields)) return {}

  const normalizedFieldConfigs = isPlainObject(fieldConfigs) ? fieldConfigs : {}
  return Object.fromEntries(
    Object.entries(changedFields).map(([fieldKey, value]) => [
      fieldKey,
      normalizeOnlineFieldValueForStrapi(value, normalizedFieldConfigs[fieldKey]),
    ]),
  )
}

function isComponentFieldConfig(fieldConfig) {
  return isWikidataAutosuggestType(fieldConfig?.type) || isDateBlockType(fieldConfig?.type)
}

/** Keys of the component fields (Wikidata, date) in `settings.fields`: they need `populate`. */
export function getPopulatedFieldKeysFromSettings(settings = {}) {
  const fields = settings?.fields
  if (!isPlainObject(fields)) return []

  return Object.entries(fields)
    .filter(([, fieldConfig]) => isComponentFieldConfig(fieldConfig))
    .map(([fieldKey]) => String(fieldKey || '').trim())
    .filter(Boolean)
}
