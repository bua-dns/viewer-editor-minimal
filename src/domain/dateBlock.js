// Date block: a date as shown to the reader plus the range it stands for, the shape of the Strapi
// component `{ date_display, date_earliest, date_latest }` (all three are text fields there).
// The viewer keeps exactly these three keys; an empty block is `null`, which also removes the
// component in Strapi. The component's own `id` is dropped on load: Strapi gives the component a
// new id on every save, so keeping it would make the conflict check report changes nobody made.
import { isPlainObject } from './objects'

export const DATE_BLOCK_TYPE = 'date'
export const DATE_BLOCK_PARTS = Object.freeze(['date_display', 'date_earliest', 'date_latest'])

export function isDateBlockType(type) {
  return String(type || '').trim() === DATE_BLOCK_TYPE
}

function normalizePart(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return typeof value === 'string' && value !== '' ? value : null
}

function hasAnyPart(block) {
  return DATE_BLOCK_PARTS.some((part) => block[part] !== null)
}

// A block written to CSV is JSON text (see csvFormat); read it back as the block it was.
function parseJsonDateBlock(text) {
  if (!text.startsWith('{')) return null
  try {
    const parsed = JSON.parse(text)
    return looksLikeDateBlock(parsed) ? parsed : null
  } catch {
    return null
  }
}

function blockFromText(value) {
  const text = typeof value === 'string' ? value.trim() : value
  const parsedBlock = typeof text === 'string' ? parseJsonDateBlock(text) : null
  if (parsedBlock) return parsedBlock
  const display = normalizePart(text)
  return display === null ? null : { date_display: display }
}

/**
 * Any value → a date block or `null`. Objects keep the three parts (numbers become text, other keys
 * are dropped); JSON text of a block is read as that block; any other non-empty string or number
 * becomes `date_display`, e.g. when a text field is switched to the date type.
 */
export function normalizeDateBlockValue(value) {
  const source = isPlainObject(value) ? value : blockFromText(value)
  if (!source) return null
  const block = Object.fromEntries(DATE_BLOCK_PARTS.map((part) => [part, normalizePart(source[part])]))
  return hasAnyPart(block) ? block : null
}

/** True for an object with at least one of the three parts as key. */
export function looksLikeDateBlock(value) {
  return isPlainObject(value) && DATE_BLOCK_PARTS.some((part) => Object.prototype.hasOwnProperty.call(value, part))
}

function trimmedPart(block, part) {
  return typeof block?.[part] === 'string' ? block[part].trim() : ''
}

/** One line for lists and read-only views: `date_display`, else "earliest–latest" (or the one given). */
export function formatDateBlock(value) {
  const display = trimmedPart(value, 'date_display')
  if (display) return display
  const bounds = [trimmedPart(value, 'date_earliest'), trimmedPart(value, 'date_latest')].filter(Boolean)
  return [...new Set(bounds)].join('–')
}
