import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  APP_CONFIG_PATH,
  buildAppConfig,
  checkOnlineProject,
  cleanPath,
  colorError,
  dataFileError,
  describePlan,
  planProject,
  projectExists,
  projectNameError,
  readSourceProject,
  writeProject,
} from './projectCreate.js'

const base = {
  name: 'demo',
  title: 'Demo',
  appTitle: { de: 'Demo DE', en: 'Demo EN' },
  language: 'de',
  languageMode: 'multi',
  primaryColor: '#1f7a8c',
}
const online = {
  ...base,
  template: 'online-strapi',
  profile: { label: 'Demo', baseUrl: 'https://cms.example.org/demo/', configPath: '/api/viewer-setting' },
  collection: 'objects',
  itemsPath: '/api/objects',
}

let projectsDir
beforeEach(() => {
  projectsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'project-create-'))
})
afterEach(() => {
  fs.rmSync(projectsDir, { recursive: true, force: true })
})

// Writes { 'relative/path': content } below dir.
function writeTree(dir, files) {
  for (const [file, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
    fs.writeFileSync(path.join(dir, file), content)
  }
}

const readJson = (...parts) => JSON.parse(fs.readFileSync(path.join(projectsDir, ...parts), 'utf8'))

describe('validation', () => {
  test('project names follow the project-mode rule', () => {
    fs.mkdirSync(path.join(projectsDir, 'taken'))
    expect(projectNameError('')).toMatch(/required/)
    expect(projectNameError('mit leerzeichen')).toMatch(/letters, digits/)
    expect(projectNameError('demo_2')).toBe('')
    expect(projectExists(projectsDir, 'taken')).toBe(true)
    expect(projectExists(projectsDir, 'demo_2')).toBe(false)
  })

  test('colors are hex; data files must be existing CSV or valid JSON', () => {
    expect(colorError('#abc')).toBe('')
    expect(colorError('red')).toMatch(/hex/)
    const broken = path.join(projectsDir, 'broken.json')
    fs.writeFileSync(broken, '{ nope')
    expect(dataFileError(broken)).toMatch(/Not valid JSON/)
    expect(dataFileError(path.join(projectsDir, 'missing.csv'))).toMatch(/File not found/)
    expect(dataFileError(path.join(projectsDir, 'data.txt'))).toMatch(/\.csv or \.json/)
    expect(cleanPath('"C:\\data\\items.csv"')).toBe('C:\\data\\items.csv')
  })
})

describe('templates', () => {
  test('offline-empty: offline basic config with app title, no profile, no collection', () => {
    expect(buildAppConfig({ ...base, template: 'offline-empty' })).toEqual({
      version: 1,
      connectionMode: 'offline',
      connectionProfile: null,
      language: 'de',
      languageMode: 'multi',
      primaryColor: '#1f7a8c',
      dataInspectionMode: false,
      deriveItems: false,
      appTitle: { de: 'Demo DE', en: 'Demo EN' },
    })
  })

  test('online-strapi: fixed profile (normalised base URL), primaryCollection only outside the simple layout', () => {
    const config = buildAppConfig(online)
    expect(config.connectionMode).toBe('online')
    expect(config.connectionProfile).toEqual({ label: 'Demo', baseUrl: 'https://cms.example.org/demo', configPath: '/api/viewer-setting' })
    expect(config.primaryCollection).toBe('objects')
    expect(buildAppConfig({ ...online, collection: 'settings' })).not.toHaveProperty('primaryCollection')
  })

  test('online-strapi writes the record to paste into Strapi next to the config', () => {
    writeProject(projectsDir, planProject(online))
    expect(readJson('demo', 'project.json')).toEqual({ title: 'Demo' })
    expect(readJson('demo', 'strapi-setup', 'objects.json')).toEqual({ version: 1, itemsPath: '/api/objects', fields: {} })
    expect(readJson('demo', ...APP_CONFIG_PATH.split('/')).connectionMode).toBe('online')
  })

  test('offline-data copies the file as the project sample data', () => {
    const dataFile = path.join(projectsDir, 'Items.CSV')
    fs.writeFileSync(dataFile, 'title\nA\n')
    writeProject(projectsDir, planProject({ ...base, template: 'offline-data', dataFile }))
    expect(fs.readFileSync(path.join(projectsDir, 'demo', 'public', 'sample-data.csv'), 'utf8')).toBe('title\nA\n')
  })
})

describe('writing', () => {
  test('without overwrite, an existing folder is an error and stays as it is', () => {
    fs.mkdirSync(path.join(projectsDir, 'demo'))
    fs.writeFileSync(path.join(projectsDir, 'demo', 'keep.txt'), 'mine')
    expect(() => writeProject(projectsDir, planProject({ ...base, template: 'offline-empty' }))).toThrow(/EEXIST/)
    expect(fs.readdirSync(path.join(projectsDir, 'demo'))).toEqual(['keep.txt'])
  })

  function makeOldProject() {
    const files = {
      'project.json': '{"title":"Old"}',
      'public/old-logo.svg': '<svg/>',
      '.env.local': 'SECRET=1',
      'settings-backups/x/settings.json': '{}',
      '_INTERN/notes.md': 'notes',
    }
    writeTree(path.join(projectsDir, 'demo'), files)
  }

  test('overwrite replaces the folder, keeps secrets, backups and notes, and leaves no temp folders', () => {
    makeOldProject()
    const plan = planProject({ ...base, template: 'offline-empty', overwrite: true })
    expect(describePlan(plan, projectsDir)).toEqual([
      `Replaces the project folder: ${path.join(projectsDir, 'demo')}`,
      '  project.json',
      '  public/app-config/viewer-editor-app-config.v1.json',
      '  Everything else in the old folder is deleted, except .env.local, settings-backups, _INTERN (kept).',
    ])
    writeProject(projectsDir, plan)

    expect(readJson('demo', 'project.json')).toEqual({ title: 'Demo' })
    expect(fs.existsSync(path.join(projectsDir, 'demo', 'public', 'old-logo.svg'))).toBe(false)
    expect(fs.readFileSync(path.join(projectsDir, 'demo', '.env.local'), 'utf8')).toBe('SECRET=1')
    expect(fs.existsSync(path.join(projectsDir, 'demo', 'settings-backups', 'x', 'settings.json'))).toBe(true)
    expect(fs.existsSync(path.join(projectsDir, 'demo', '_INTERN', 'notes.md'))).toBe(true)
    expect(fs.readdirSync(projectsDir)).toEqual(['demo'])
  })

  test('a failed overwrite leaves the old folder untouched', () => {
    makeOldProject()
    const plan = { name: 'demo', overwrite: true, files: [{ path: 'project.json', content: '{}' }, { path: 'x.csv', from: path.join(projectsDir, 'missing.csv') }] }
    expect(() => writeProject(projectsDir, plan)).toThrow()
    expect(readJson('demo', 'project.json')).toEqual({ title: 'Old' })
    expect(fs.readdirSync(projectsDir)).toEqual(['demo'])
  })

  test('a failed write removes the new folder again', () => {
    const plan = { name: 'demo', files: [{ path: 'project.json', content: '{}' }, { path: 'x.csv', from: path.join(projectsDir, 'missing.csv') }] }
    expect(() => writeProject(projectsDir, plan)).toThrow()
    expect(fs.existsSync(path.join(projectsDir, 'demo'))).toBe(false)
  })
})

describe('copy', () => {
  function makeSource() {
    const dir = path.join(projectsDir, 'source')
    const files = {
      'project.json': JSON.stringify({ title: 'Source', favicon: 'favicon.svg' }),
      [APP_CONFIG_PATH]: JSON.stringify({ ...online, connectionMode: 'online', connectionProfile: online.profile, deriveItems: true, primaryCollection: 'objects', secondaryCollections: ['parts'] }),
      'public/favicon.svg': '<svg/>',
      '.env': 'VITE_X=1',
      '.env.local': 'SECRET=1',
      'settings-backups/x/settings.json': '{}',
      '_INTERN/notes.md': 'notes',
    }
    writeTree(dir, files)
  }

  test('keeps the source config, replaces title, app title and profile, leaves out secrets and backups', () => {
    makeSource()
    const source = readSourceProject(projectsDir, 'source')
    const answers = { template: 'copy', name: 'demo', title: 'Copy', appTitle: { de: 'Kopie', en: 'Copy' }, profile: { label: 'Other', baseUrl: 'https://other.example.org', configPath: '/api/vs' } }
    writeProject(projectsDir, planProject(answers, source))

    expect(readJson('demo', 'project.json')).toEqual({ title: 'Copy', favicon: 'favicon.svg' })
    const config = readJson('demo', ...APP_CONFIG_PATH.split('/'))
    expect(config).toMatchObject({ deriveItems: true, primaryCollection: 'objects', secondaryCollections: ['parts'], appTitle: { de: 'Kopie', en: 'Copy' } })
    expect(config.connectionProfile).toEqual({ label: 'Other', baseUrl: 'https://other.example.org', configPath: '/api/vs' })
    const copied = fs.readdirSync(path.join(projectsDir, 'demo'), { recursive: true }).map((entry) => entry.replaceAll('\\', '/'))
    expect(copied).toEqual(expect.arrayContaining(['.env', 'public/favicon.svg']))
    expect(copied.some((entry) => /\.env\.local|settings-backups|_INTERN/.test(entry))).toBe(false)
  })

  test('a source without basic config cannot be copied', () => {
    fs.mkdirSync(path.join(projectsDir, 'bare'))
    expect(() => readSourceProject(projectsDir, 'bare')).toThrow(/has no public\/app-config/)
  })
})

describe('Strapi check (read only)', () => {
  const respond = (status, body = {}) => ({ ok: status < 400, status, json: async () => body })

  test('settings and collection answer; a protected collection is fine', async () => {
    const fetchImpl = vi.fn(async (url) =>
      url.includes('viewer-setting') ? respond(200, { data: { objects: { itemsPath: '/api/objects' } } }) : respond(403),
    )
    const lines = await checkOnlineProject(online, { fetchImpl })
    expect(fetchImpl).toHaveBeenCalledWith('https://cms.example.org/demo/api/objects?pagination[pageSize]=1', expect.anything())
    expect(lines).toEqual([
      'ok  https://cms.example.org/demo/api/viewer-setting answers.',
      'ok  viewer-setting.objects exists (itemsPath /api/objects).',
      'ok  /api/objects exists but is not public (HTTP 403); the app reads it after login.',
    ])
    expect(fetchImpl.mock.calls.every(([, init]) => !init.method)).toBe(true)
  })

  test('a missing attribute points to the setup file; the entered items path is still checked', async () => {
    const fetchImpl = async (url) => (url.includes('viewer-setting') ? respond(200, { data: { settings: {} } }) : respond(404))
    const lines = await checkOnlineProject(online, { fetchImpl })
    expect(lines[1]).toBe('!!  viewer-setting has no "objects" yet: paste strapi-setup/objects.json into that field in the Strapi admin.')
    expect(lines[2]).toMatch(/^!! {2}\/api\/objects failed: HTTP 404/)
  })

  test('HTTP and network errors become report lines', async () => {
    expect(await checkOnlineProject(online, { fetchImpl: async () => respond(404) })).toEqual([
      '!!  https://cms.example.org/demo/api/viewer-setting failed: HTTP 404. Check baseUrl and configPath.',
    ])
    const offline = async () => {
      throw new Error('getaddrinfo ENOTFOUND')
    }
    expect(await checkOnlineProject(online, { fetchImpl: offline })).toEqual(['!!  Strapi check failed: getaddrinfo ENOTFOUND'])
  })
})
