import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { runMenu } from './projectCreateMenu.js'

let projectsDir
beforeEach(() => {
  projectsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'project-menu-'))
  fs.mkdirSync(path.join(projectsDir, 'taken'))
  // The copy plan lists the source folder's files.
  source.dir = path.join(projectsDir, 'xylothek')
  fs.mkdirSync(path.join(source.dir, 'public'), { recursive: true })
  fs.writeFileSync(path.join(source.dir, 'public', 'logo.svg'), '<svg/>')
})
afterEach(() => {
  fs.rmSync(projectsDir, { recursive: true, force: true })
})

const source = {
  name: 'xylothek',
  dir: '',
  projectJson: { title: 'Xylothek Editor' },
  appConfig: {
    connectionMode: 'online',
    connectionProfile: { label: 'FU Xylothek', baseUrl: 'https://cms.example.org/xylo', configPath: '/api/viewer-setting' },
    primaryCollection: 'index_cards',
    appTitle: { de: 'Xylothek DE', en: 'Xylothek EN' },
  },
}

// Plays a session: each prompt takes the next scripted answer; running out of answers quits.
function session(answers) {
  const queue = [...answers]
  const prompts = []
  const lines = []
  const io = {
    ask: vi.fn(async (prompt) => {
      prompts.push(prompt)
      return queue.length ? queue.shift() : 'q'
    }),
    write: (line) => lines.push(line),
    projectsDir,
    listSources: () => ['xylothek'],
    readSource: vi.fn(() => source),
    create: vi.fn((plan) => path.join(projectsDir, plan.name)),
    check: vi.fn(async () => ['ok  check line']),
  }
  return { io, prompts, lines, done: runMenu(io) }
}

const fileOf = (plan, filePath) => JSON.parse(plan.files.find((file) => file.path === filePath).content)
const APP_CONFIG = 'public/app-config/viewer-editor-app-config.v1.json'

describe('project:create menu', () => {
  test('offline-empty with all defaults: only the name is typed; no Strapi check; the dev server is offered', async () => {
    const { io, prompts, lines, done } = session(['', 'demo', '', '', '', '', '', '', 'y', 'y'])
    expect(await done).toBe('demo')

    expect(prompts).toEqual([
      'Choice [1] (b back, q quit): ',
      'Project name (folder) (b back, q quit): ',
      'Page title [demo] (b back, q quit): ',
      'App title DE [demo] (b back, q quit): ',
      'App title EN [demo] (b back, q quit): ',
      'Start language [de] (b back, q quit): ',
      'Choice [1] (b back, q quit): ',
      'Primary color [#1f7a8c] (b back, q quit): ',
      'Create this project? [y/N] (b back, q quit) ',
      'Start the dev server now (pnpm dev --mode demo)? [y/N] ',
    ])
    const plan = io.create.mock.calls[0][0]
    expect(plan.files.map((file) => file.path)).toEqual(['project.json', APP_CONFIG])
    expect(fileOf(plan, APP_CONFIG)).toMatchObject({ connectionMode: 'offline', language: 'de', languageMode: 'multi', appTitle: { de: 'demo', en: 'demo' } })
    expect(lines).toContain('  1) offline-empty   offline, no data: start from scratch  (default)')
    expect(lines).toContain('Start it: pnpm dev --mode demo   (with "--mode"; without it Vite takes the name as a folder and serves 404)')
    expect(lines).toContain('Then open: http://localhost:5173/demo/   (Vite prints the port if 5173 is taken)')
    expect(io.check).not.toHaveBeenCalled()
  })

  test('online-strapi asks for the connection and the collection, then checks Strapi', async () => {
    const answers = ['3', 'demo', 'Demo', '', '', 'en', '2', '#123456', 'https://cms.example.org/demo', '', '', 'objects', '/api/objects', 'y']
    const { io, lines, done } = session(answers)
    expect(await done).toBe('')

    const plan = io.create.mock.calls[0][0]
    expect(plan.files.map((file) => file.path)).toEqual(['project.json', APP_CONFIG, 'strapi-setup/objects.json'])
    expect(fileOf(plan, APP_CONFIG)).toMatchObject({
      connectionMode: 'online',
      connectionProfile: { label: 'Demo', baseUrl: 'https://cms.example.org/demo', configPath: '/api/viewer-setting' },
      primaryCollection: 'objects',
      language: 'en',
      languageMode: 'single',
      primaryColor: '#123456',
    })
    expect(io.check).toHaveBeenCalledWith(expect.objectContaining({ collection: 'objects', itemsPath: '/api/objects' }))
    expect(lines).toContain('ok  check line')
  })

  test('bad input is asked again with what is valid', async () => {
    const { prompts, lines, done } = session(['', 'Bad Name', 'demo', 'q'])
    await done

    expect(lines).toContain('Use letters, digits, "-" and "_" only, starting with a letter or digit.')
    expect(prompts.filter((prompt) => prompt.startsWith('Project name'))).toHaveLength(2)
  })

  test('an existing name needs an explicit overwrite; "no" asks for another name', async () => {
    const { io, prompts, lines, done } = session(['', 'taken', '', 'taken', 'y', '', '', '', '', '', '', 'y'])
    await done

    expect(lines.filter((line) => line === `A project "taken" already exists in ${projectsDir}.`)).toHaveLength(2)
    expect(prompts).toContain('Overwrite it? Its files are replaced; .env.local, settings-backups, item-dumps, _INTERN are kept. [y/N] ')
    expect(prompts.filter((prompt) => prompt.startsWith('Project name'))).toHaveLength(2)
    expect(io.create.mock.calls[0][0]).toMatchObject({ name: 'taken', overwrite: true })
    expect(prompts).toContain('Replace this project? [y/N] (b back, q quit) ')
    expect(lines).toContain(`Replaced ${path.join(projectsDir, 'taken')}`)
  })

  test('b goes back; declining writes nothing and returns to the last question', async () => {
    const { io, lines, done } = session(['', 'b', '2', 'b', '1', 'demo', '', '', '', '', '', '', 'n', 'q'])
    await done

    expect(lines.filter((line) => line === 'Start from:')).toHaveLength(3)
    expect(lines).toContain('Nothing written.')
    expect(io.create).not.toHaveBeenCalled()
  })

  test('q at the confirmation quits without writing', async () => {
    const { io, lines, done } = session(['', 'demo', '', '', '', '', '', '', 'q', 'never asked'])
    await done

    expect(io.create).not.toHaveBeenCalled()
    expect(lines).not.toContain('Nothing written.')
    expect(io.ask).toHaveBeenCalledTimes(9)
  })

  test('a failed write is shown and the confirmation is asked again', async () => {
    const { io, lines, done } = session(['', 'demo', '', '', '', '', '', '', 'y', 'y', 'n'])
    io.create.mockImplementationOnce(() => {
      throw new Error('EBUSY: resource busy')
    })
    await done

    expect(lines).toContain('Error: EBUSY: resource busy')
    expect(io.create).toHaveBeenCalledTimes(2)
    expect(lines).toContain(`Created ${path.join(projectsDir, 'demo')}`)
  })

  test('copy takes its defaults from the source and asks the profile again', async () => {
    const { io, prompts, done } = session(['4', '', 'demo', '', '', '', 'https://cms.example.org/other', '', '', 'y'])
    await done

    expect(io.readSource).toHaveBeenCalledWith('xylothek')
    expect(io.create.mock.calls[0][0].files.map((file) => file.path)).toEqual(['project.json', APP_CONFIG, 'public/logo.svg'])
    expect(prompts).toContain('Page title [Xylothek Editor] (b back, q quit): ')
    expect(prompts).toContain('Strapi base URL [https://cms.example.org/xylo] (b back, q quit): ')
    expect(prompts.some((prompt) => prompt.startsWith('Start language'))).toBe(false)
    expect(io.check).toHaveBeenCalledWith(expect.objectContaining({ template: 'copy', collection: 'index_cards', profile: expect.objectContaining({ baseUrl: 'https://cms.example.org/other', label: 'FU Xylothek' }) }))
  })
})
