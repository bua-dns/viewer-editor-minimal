// Menu of `pnpm project:create`: template → (source) → name → titles → (language, color) →
// (data file | connection) → summary → write → (Strapi check). All I/O is injected:
// `ask(prompt)`, `write(line)`, `projectsDir`, `listSources()`, `readSource(name)`,
// `create(plan)` (returns the folder) and `check(answers)` (returns report lines).
import { BACK, QUIT, askText, choose, confirmWith, runSteps } from './menuPrompts.js'
import { defaultBase } from './projectMode.js'
import {
  attributeError,
  cleanPath,
  colorError,
  dataFileError,
  DEFAULT_CONFIG_PATH,
  DEFAULT_PRIMARY_COLOR,
  describePlan,
  itemsPathError,
  languageError,
  planProject,
  profileFieldError,
  KEPT_ON_OVERWRITE,
  projectExists,
  projectNameError,
  SIMPLE_LAYOUT_ATTRIBUTE,
  STRAPI_SETUP_DIR,
  TEMPLATES,
} from './projectCreate.js'

const isCopy = (session) => session.template === 'copy'
const isTemplate = (id) => (session) => session.template === id
const notCopy = (session) => !isCopy(session)
// A copy keeps its source's mode; only a fixed profile is asked again.
const asksProfile = (session) => session.template === 'online-strapi' || Boolean(isCopy(session) && session.source?.appConfig.connectionProfile)

// A text step that stores the answer under `key`; `defaultOf(session)` gives the suggestion.
function textStep(key, label, { when, defaultOf = () => '', validate } = {}) {
  return {
    when,
    async run(io, session) {
      const value = await askText(io, { label, defaultValue: session[key] || defaultOf(session), validate: (input) => validate?.(input, io, session) || '' })
      if (typeof value === 'string') session[key] = value
      return value
    },
  }
}

// Profile fields live in session.profile; their defaults come from the source project on a copy.
function profileStep(key, label, defaultOf) {
  return {
    when: asksProfile,
    async run(io, session) {
      const profile = session.profile
      const value = await askText(io, {
        label,
        defaultValue: profile[key] || defaultOf(session),
        validate: (input) => profileFieldError({ ...profile, [key]: input }, key),
      })
      if (typeof value === 'string') profile[key] = value
      return value
    },
  }
}

const sourceProfile = (session) => session.source?.appConfig.connectionProfile || {}

const STEPS = [
  {
    async run(io, session) {
      const options = TEMPLATES.map((template) => ({ label: template.label, value: template.id }))
      const value = await choose(io, { title: 'Start from:', options, defaultIndex: Math.max(0, options.findIndex((option) => option.value === session.template)) })
      if (typeof value !== 'string') return value
      session.template = value
      if (value !== 'copy') session.source = null
      return value
    },
  },
  {
    when: isCopy,
    async run(io, session) {
      const sources = io.listSources()
      if (!sources.length) throw new Error('There is no project with a basic config to copy.')
      const options = sources.map((name) => ({ label: name, value: name }))
      const value = await choose(io, { title: 'Copy which project:', options, defaultIndex: Math.max(0, sources.indexOf(session.source?.name)) })
      if (typeof value !== 'string') return value
      session.source = io.readSource(value)
      session.profile = {}
      return value
    },
  },
  {
    // An existing name is only taken after an explicit overwrite confirmation; "no" asks for another name.
    async run(io, session) {
      for (;;) {
        const value = await askText(io, { label: 'Project name (folder)', defaultValue: session.name, validate: projectNameError })
        if (typeof value !== 'string') return value
        session.name = value
        session.overwrite = projectExists(io.projectsDir, value)
        if (!session.overwrite) return value
        io.write(`A project "${value}" already exists in ${io.projectsDir}.`)
        if (await confirmWith(io.ask, `Overwrite it? Its files are replaced; ${KEPT_ON_OVERWRITE.join(', ')} are kept.`)) return value
        session.name = ''
      }
    },
  },
  textStep('title', 'Page title', { defaultOf: (session) => session.source?.projectJson.title || session.name }),
  textStep('appTitleDe', 'App title DE', { defaultOf: (session) => session.source?.appConfig.appTitle?.de || session.title }),
  textStep('appTitleEn', 'App title EN', { defaultOf: (session) => session.source?.appConfig.appTitle?.en || session.appTitleDe }),
  textStep('language', 'Start language', { when: notCopy, defaultOf: () => 'de', validate: languageError }),
  {
    when: notCopy,
    async run(io, session) {
      const options = [
        { label: 'multi    the DE | EN switch is shown', value: 'multi' },
        { label: 'single   one language, no switch', value: 'single' },
      ]
      const value = await choose(io, { title: 'Language mode:', options, defaultIndex: session.languageMode === 'single' ? 1 : 0 })
      if (typeof value === 'string') session.languageMode = value
      return value
    },
  },
  textStep('primaryColor', 'Primary color', { when: notCopy, defaultOf: () => DEFAULT_PRIMARY_COLOR, validate: colorError }),
  {
    when: isTemplate('offline-data'),
    async run(io, session) {
      const value = await askText(io, { label: 'CSV or JSON file (path)', defaultValue: session.dataFile, validate: (input) => dataFileError(cleanPath(input)) })
      if (typeof value === 'string') session.dataFile = cleanPath(value)
      return value
    },
  },
  profileStep('baseUrl', 'Strapi base URL', (session) => sourceProfile(session).baseUrl || ''),
  profileStep('label', 'Profile label', (session) => sourceProfile(session).label || session.title),
  profileStep('configPath', 'Config path', (session) => sourceProfile(session).configPath || DEFAULT_CONFIG_PATH),
  textStep('collection', `Collection attribute in viewer-setting (${SIMPLE_LAYOUT_ATTRIBUTE} = simple layout)`, {
    when: isTemplate('online-strapi'),
    defaultOf: () => SIMPLE_LAYOUT_ATTRIBUTE,
    validate: attributeError,
  }),
  textStep('itemsPath', 'Items path of the collection', { when: isTemplate('online-strapi'), validate: itemsPathError }),
  { run: confirmAndCreate },
]

export function answersOf(session) {
  const answers = {
    template: session.template,
    name: session.name,
    title: session.title,
    appTitle: { de: session.appTitleDe, en: session.appTitleEn },
    language: session.language,
    languageMode: session.languageMode,
    primaryColor: session.primaryColor,
    dataFile: session.dataFile,
    profile: asksProfile(session) ? { ...session.profile } : null,
    collection: session.collection,
    itemsPath: session.itemsPath,
    overwrite: session.overwrite,
  }
  // A copied online project is checked against its source's collection.
  if (isCopy(session)) answers.collection = session.source.appConfig.primaryCollection || SIMPLE_LAYOUT_ATTRIBUTE
  return answers
}

function nextStepLines(session, answers, dir) {
  const lines = ['', `${answers.overwrite ? 'Replaced' : 'Created'} ${dir}`]
  if (session.template === 'online-strapi') {
    lines.push(`If viewer-setting has no "${answers.collection}" yet: paste ${STRAPI_SETUP_DIR}/${answers.collection}.json into that field in the Strapi admin.`)
  }
  if (session.template === 'offline-data') lines.push('Your file is the sample data: "Beispieldaten laden" (load sample data) opens it.')
  lines.push(
    `Start it: pnpm dev --mode ${answers.name}   (with "--mode"; without it Vite takes the name as a folder and serves 404)`,
    `Then open: http://localhost:5173${devBase(session, answers)}   (Vite prints the port if 5173 is taken)`,
    'Commit the new folder in the config repo when you are happy with it.',
  )
  return lines
}

// The dev server's path: project.json `base` (only a copy can carry one), else /<name>/ (projectMode.js).
function devBase(session, answers) {
  return session.source?.projectJson.base || defaultBase(answers.name, 'serve')
}

// Asks until the project is written (returns its folder), declined (BACK) or quit (QUIT). A failed
// write (e.g. a locked file) is shown and asked again, so it can be retried after fixing the cause.
async function createConfirmed(io, plan, overwrite) {
  for (;;) {
    const answer = (await io.ask(`${overwrite ? 'Replace' : 'Create'} this project? [y/N] (b back, q quit) `)).trim().toLowerCase()
    if (answer === 'q') return QUIT
    if (answer !== 'y' && answer !== 'yes') {
      io.write('Nothing written.')
      return BACK
    }
    try {
      return io.create(plan)
    } catch (error) {
      io.write(`Error: ${error.message}`)
      io.write('Fix the cause, then answer y to try again.')
    }
  }
}

async function confirmAndCreate(io, session) {
  const answers = answersOf(session)
  const plan = planProject(answers, session.source)
  io.write('')
  describePlan(plan, io.projectsDir).forEach((line) => io.write(line))
  const dir = await createConfirmed(io, plan, answers.overwrite)
  if (typeof dir !== 'string') return dir
  nextStepLines(session, answers, dir).forEach((line) => io.write(line))
  if (answers.profile) {
    io.write('')
    io.write('Checking Strapi (read only) …')
    const report = await io.check(answers)
    report.forEach((line) => io.write(line))
  }
  io.write('')
  session.startDev = await confirmWith(io.ask, `Start the dev server now (pnpm dev --mode ${answers.name})?`)
  return QUIT
}

/**
 * Runs the menu until the project is created, `q`, or `b` on the first step. Returns the name of the
 * created project if the dev server should start for it (the CLI starts it once the menu is closed), else ''.
 */
export async function runMenu(io) {
  const session = { template: '', source: null, profile: {}, startDev: false }
  await runSteps(io, STEPS, session)
  return session.startDev ? session.name : ''
}
