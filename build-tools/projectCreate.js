// Logic of `pnpm project:create`: turns the menu's answers into a plan (the files of a new project
// folder in the config repo), writes it, and checks an online project's Strapi read-only.
// Menu: projectCreateMenu.js, CLI: createProject.js.
import fs from 'node:fs'
import path from 'node:path'
import { joinBaseUrlAndPath, validateConnectionProfile } from '../src/domain/connectionProfile.js'
import { isPlainObject } from '../src/domain/objects.js'
import { REQUEST_TIMEOUT_MS } from './settingsBackup.js'

export const PROJECT_FILE = 'project.json'
export const APP_CONFIG_PATH = 'public/app-config/viewer-editor-app-config.v1.json'
export const STRAPI_SETUP_DIR = 'strapi-setup'
// The attribute of viewer-setting used without a collection layout.
export const SIMPLE_LAYOUT_ATTRIBUTE = 'settings'
export const DEFAULT_CONFIG_PATH = '/api/viewer-setting'
export const DEFAULT_PRIMARY_COLOR = '#1f7a8c'

export const TEMPLATES = [
  { id: 'offline-empty', label: 'offline-empty   offline, no data: start from scratch' },
  { id: 'offline-data', label: 'offline-data    offline, with a CSV or JSON file as sample data' },
  { id: 'online-strapi', label: 'online-strapi   online, one Strapi collection' },
  { id: 'copy', label: 'copy            copy of an existing project (new name, titles, profile)' },
]

// Same rule as the project modes (projectMode.js).
const PROJECT_NAME_PATTERN = /^[a-z0-9][a-z0-9_-]*$/i
const ATTRIBUTE_PATTERN = /^[a-z_][a-z0-9_]*$/i
const COLOR_PATTERN = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i
const LANGUAGE_PATTERN = /^[a-z]{2,3}$/
const DATA_FILE_EXTENSIONS = new Set(['.csv', '.json'])
// Files of a source project that a copy leaves out: secrets, backups, dumps, notes.
const COPY_EXCLUDES = new Set(['.env.local', 'settings-backups', 'item-dumps', '_INTERN', STRAPI_SETUP_DIR])
// What overwriting a project keeps from the old folder: local data that no template can recreate.
export const KEPT_ON_OVERWRITE = ['.env.local', 'settings-backups', 'item-dumps', '_INTERN']

const json = (value) => `${JSON.stringify(value, null, 2)}\n`

// --- validation: each returns an error message or '' -------------------------------------------

export function projectNameError(name) {
  if (!name) return 'A project name is required.'
  if (!PROJECT_NAME_PATTERN.test(name)) return 'Use letters, digits, "-" and "_" only, starting with a letter or digit.'
  return ''
}

export function projectExists(projectsDir, name) {
  return fs.existsSync(path.join(projectsDir, name))
}

export function languageError(value) {
  return LANGUAGE_PATTERN.test(value) ? '' : 'Use a lower-case language code such as de or en.'
}

export function colorError(value) {
  return COLOR_PATTERN.test(value) ? '' : 'Use a hex color such as #1f7a8c.'
}

export function attributeError(value) {
  return ATTRIBUTE_PATTERN.test(value) ? '' : 'Use letters, digits and "_" only, e.g. settings or objects.'
}

export function itemsPathError(value) {
  if (!value) return 'The items path is required, e.g. /api/objects.'
  return value.startsWith('/') ? '' : 'The items path must start with "/".'
}

/** Profile field errors as the app reports them (src/domain/connectionProfile.js). */
export function profileFieldError(profile, key) {
  const { errors } = validateConnectionProfile({ version: 1, ...profile })
  return errors[key] || ''
}

// Drag-and-drop into a terminal wraps paths in quotes.
export function cleanPath(value) {
  return String(value || '').trim().replace(/^(["'])(.*)\1$/, '$2')
}

export function dataFileError(filePath) {
  if (!filePath) return 'A CSV or JSON file is required.'
  if (!DATA_FILE_EXTENSIONS.has(path.extname(filePath).toLowerCase())) return 'The file must end in .csv or .json.'
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return `File not found: ${filePath}`
  if (path.extname(filePath).toLowerCase() !== '.json') return ''
  try {
    JSON.parse(fs.readFileSync(filePath, 'utf8'))
    return ''
  } catch (error) {
    return `Not valid JSON: ${error.message}`
  }
}

// --- reading existing projects -----------------------------------------------------------------

function readJsonIfExists(fileName) {
  if (!fs.existsSync(fileName)) return null
  return JSON.parse(fs.readFileSync(fileName, 'utf8'))
}

/** project.json and the basic config of an existing project, for a copy. */
export function readSourceProject(projectsDir, name) {
  const dir = path.join(projectsDir, name)
  const appConfig = readJsonIfExists(path.join(dir, APP_CONFIG_PATH))
  if (!isPlainObject(appConfig)) throw new Error(`${name} has no ${APP_CONFIG_PATH}.`)
  return { name, dir, projectJson: readJsonIfExists(path.join(dir, PROJECT_FILE)) || {}, appConfig }
}

// --- planning ----------------------------------------------------------------------------------

function connectionProfileOf(answers) {
  const { label, baseUrl, configPath } = answers.profile
  return validateConnectionProfile({ version: 1, label, baseUrl, configPath }).profile
}

function publicProfile(answers) {
  const { label, baseUrl, configPath } = connectionProfileOf(answers)
  return label ? { label, baseUrl, configPath } : { baseUrl, configPath }
}

function usesCollectionLayout(answers) {
  return answers.collection !== SIMPLE_LAYOUT_ATTRIBUTE
}

/** The basic config of a new project made from a template. */
export function buildAppConfig(answers) {
  const isOnline = answers.template === 'online-strapi'
  const config = {
    version: 1,
    connectionMode: isOnline ? 'online' : 'offline',
    connectionProfile: isOnline ? publicProfile(answers) : null,
    language: answers.language,
    languageMode: answers.languageMode,
    primaryColor: answers.primaryColor,
    dataInspectionMode: false,
    deriveItems: false,
  }
  if (isOnline && usesCollectionLayout(answers)) config.primaryCollection = answers.collection
  config.appTitle = { ...answers.appTitle }
  return config
}

/** The record to paste into the viewer-setting attribute (online-strapi): items path, no fields yet. */
export function buildStrapiSetup(answers) {
  return { version: 1, itemsPath: answers.itemsPath, fields: {} }
}

function templateFiles(answers) {
  const files = [
    { path: PROJECT_FILE, content: json({ title: answers.title }) },
    { path: APP_CONFIG_PATH, content: json(buildAppConfig(answers)) },
  ]
  if (answers.template === 'offline-data') {
    const extension = path.extname(answers.dataFile).toLowerCase()
    files.push({ path: `public/sample-data${extension}`, from: answers.dataFile })
  }
  if (answers.template === 'online-strapi') {
    files.push({ path: `${STRAPI_SETUP_DIR}/${answers.collection}.json`, content: json(buildStrapiSetup(answers)) })
  }
  return files
}

function listFilesToCopy(dir, relative = '') {
  return fs.readdirSync(path.join(dir, relative), { withFileTypes: true }).flatMap((entry) => {
    const entryPath = relative ? `${relative}/${entry.name}` : entry.name
    if (!relative && COPY_EXCLUDES.has(entry.name)) return []
    if (entry.isDirectory()) return listFilesToCopy(dir, entryPath)
    return entry.isFile() ? [entryPath] : []
  })
}

function copiedAppConfig(source, answers) {
  const config = { ...source.appConfig, appTitle: { ...answers.appTitle } }
  if (answers.profile) config.connectionProfile = publicProfile(answers)
  return config
}

function copyFiles(source, answers) {
  const rewritten = {
    [PROJECT_FILE]: json({ ...source.projectJson, title: answers.title }),
    [APP_CONFIG_PATH]: json(copiedAppConfig(source, answers)),
  }
  const copied = listFilesToCopy(source.dir)
    .filter((filePath) => !(filePath in rewritten))
    .map((filePath) => ({ path: filePath, from: path.join(source.dir, filePath) }))
  return [...Object.entries(rewritten).map(([filePath, content]) => ({ path: filePath, content })), ...copied]
}

/**
 * `{ name, files, overwrite }`; a file has `content` (written) or `from` (copied). `source` only for a
 * copy. `overwrite` (from `answers.overwrite`) replaces an existing folder, see writeProject.
 */
export function planProject(answers, source = null) {
  const files = answers.template === 'copy' ? copyFiles(source, answers) : templateFiles(answers)
  return { name: answers.name, files, overwrite: Boolean(answers.overwrite) }
}

function keptEntries(dir) {
  return KEPT_ON_OVERWRITE.filter((entry) => fs.existsSync(path.join(dir, entry)))
}

/** Lines for the summary before writing. */
export function describePlan(plan, projectsDir) {
  const dir = path.join(projectsDir, plan.name)
  const replaces = plan.overwrite && fs.existsSync(dir)
  const kept = replaces ? keptEntries(dir) : []
  return [
    `${replaces ? 'Replaces the project folder' : 'New project folder'}: ${dir}`,
    ...plan.files.map((file) => `  ${file.path}${file.from ? `  (copy of ${file.from})` : ''}`),
    ...(replaces ? [`  Everything else in the old folder is deleted${kept.length ? `, except ${kept.join(', ')} (kept)` : ''}.`] : []),
  ]
}

// --- writing -----------------------------------------------------------------------------------

/**
 * Creates the folder and its files. Without `plan.overwrite` an existing folder is an error. A failed
 * write removes the new folder again and leaves an existing one untouched.
 */
export function writeProject(projectsDir, plan) {
  const dir = path.join(projectsDir, plan.name)
  fs.mkdirSync(projectsDir, { recursive: true })
  if (plan.overwrite && fs.existsSync(dir)) return replaceProject(projectsDir, plan)
  writeFolder(dir, plan.files)
  return dir
}

function writeFolder(dir, files) {
  fs.mkdirSync(dir)
  try {
    for (const file of files) writeFile(dir, file)
  } catch (error) {
    fs.rmSync(dir, { recursive: true, force: true })
    throw error
  }
}

// Retries cover short Windows locks (virus scanner, indexer, a file watcher letting go).
const RM_OPTIONS = { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }

/**
 * Replaces the folder's content in place: the folder itself is never renamed, because Windows refuses
 * that while a dev server or editor watches it. Steps: build the new files in a dot folder next to it
 * (not listed as a project), back up the entries that get replaced (all but KEPT_ON_OVERWRITE), delete
 * them, copy the new files in, delete staging and backup. Until the deleting starts the old folder is
 * untouched; after that, a failure names the backup.
 */
function replaceProject(projectsDir, plan) {
  const dir = path.join(projectsDir, plan.name)
  const stamp = Date.now()
  const staging = path.join(projectsDir, `.${plan.name}.new-${stamp}`)
  const backup = path.join(projectsDir, `.${plan.name}.old-${stamp}`)
  writeFolder(staging, plan.files)
  const replaced = fs.readdirSync(dir).filter((entry) => !KEPT_ON_OVERWRITE.includes(entry))
  try {
    for (const entry of replaced) fs.cpSync(path.join(dir, entry), path.join(backup, entry), { recursive: true })
  } catch (error) {
    fs.rmSync(staging, RM_OPTIONS)
    fs.rmSync(backup, RM_OPTIONS)
    throw new Error(`Cannot back up ${dir}; nothing was changed: ${error.message}`)
  }
  try {
    for (const entry of replaced) fs.rmSync(path.join(dir, entry), RM_OPTIONS)
    fs.cpSync(staging, dir, { recursive: true })
  } catch (error) {
    throw new Error(`Replacing ${dir} failed (is a dev server or editor using it?). Old files: ${backup}, new files: ${staging}. ${error.message}`)
  }
  fs.rmSync(staging, RM_OPTIONS)
  fs.rmSync(backup, RM_OPTIONS)
  return dir
}

function writeFile(dir, file) {
  const target = path.join(dir, file.path)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  if (file.from) fs.copyFileSync(file.from, target, fs.constants.COPYFILE_EXCL)
  else fs.writeFileSync(target, file.content, { flag: 'wx' })
}

// --- read-only Strapi check --------------------------------------------------------------------

async function getJson(url, fetchImpl) {
  const response = await fetchImpl(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
  return { status: response.status, ok: response.ok, body: response.ok ? await response.json() : null }
}

function withPageSizeOne(itemsPath) {
  return `${itemsPath}${itemsPath.includes('?') ? '&' : '?'}pagination[pageSize]=1`
}

function itemsStatusLine(itemsPath, result) {
  if (result.ok) return `ok  ${itemsPath} answers (HTTP ${result.status}).`
  if (result.status === 401 || result.status === 403) {
    return `ok  ${itemsPath} exists but is not public (HTTP ${result.status}); the app reads it after login.`
  }
  return `!!  ${itemsPath} failed: HTTP ${result.status}. Check the items path and the collection in Strapi.`
}

async function checkItems(baseUrl, itemsPath, fetchImpl) {
  const result = await getJson(joinBaseUrlAndPath(baseUrl, withPageSizeOne(itemsPath)), fetchImpl)
  return itemsStatusLine(itemsPath, result)
}

function attributeLines(attribute, answers, setupFile) {
  if (!isPlainObject(attribute)) {
    return { lines: [`!!  viewer-setting has no "${answers.collection}" yet: paste ${setupFile} into that field in the Strapi admin.`] }
  }
  const itemsPath = String(attribute.itemsPath || attribute.item_path || '')
  const lines = [`ok  viewer-setting.${answers.collection} exists (itemsPath ${itemsPath || '—'}).`]
  const differsFromAnswer = Boolean(answers.itemsPath) && itemsPath !== answers.itemsPath
  if (itemsPath && differsFromAnswer) {
    lines.push(`    Note: Strapi says ${itemsPath}, you entered ${answers.itemsPath}; the app uses Strapi's value.`)
  }
  return { lines, itemsPath }
}

/**
 * Read-only check of an online project: does the viewer-setting answer, does it hold the
 * collection's attribute, does the collection answer. Returns report lines; never throws.
 */
export async function checkOnlineProject(answers, { fetchImpl = fetch } = {}) {
  const { baseUrl, configPath } = connectionProfileOf(answers)
  const settingsUrl = joinBaseUrlAndPath(baseUrl, configPath)
  const setupFile = `${STRAPI_SETUP_DIR}/${answers.collection}.json`
  try {
    const settings = await getJson(settingsUrl, fetchImpl)
    if (!settings.ok) return [`!!  ${settingsUrl} failed: HTTP ${settings.status}. Check baseUrl and configPath.`]
    const lines = [`ok  ${settingsUrl} answers.`]
    const attribute = attributeLines(settings.body?.data?.[answers.collection], answers, setupFile)
    lines.push(...attribute.lines)
    const itemsPath = attribute.itemsPath || answers.itemsPath
    if (itemsPath) lines.push(await checkItems(baseUrl, itemsPath, fetchImpl))
    return lines
  } catch (error) {
    return [`!!  Strapi check failed: ${error.message}`]
  }
}
