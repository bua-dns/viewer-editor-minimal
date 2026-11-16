// CLI: pnpm project:create — a menu (terminal only) that creates a new project folder in the config
// repo from a template or as a copy of an existing project. Overwrites only after a confirmation; writes
// nothing to Strapi.
// Logic: projectCreate.js, menu: projectCreateMenu.js.
import { spawn } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { loadCliEnv } from './cliEnv.js'
import { withTerminalMenu } from './menuTerminal.js'
import { checkOnlineProject, readSourceProject, writeProject } from './projectCreate.js'
import { runMenu } from './projectCreateMenu.js'
import { PROJECTS_DIR_ENV_KEY } from './projectMode.js'
import { listBackupableProjects } from './settingsBackup.js'

export const USAGE = `Usage: pnpm project:create   (menu, in a terminal)

Creates (or, after a confirmation, replaces) <projects dir>/<name>/ with project.json and public/app-config/viewer-editor-app-config.v1.json.
Templates: offline-empty (default), offline-data (a CSV/JSON file as sample data), online-strapi
(connection profile + strapi-setup/<collection>.json to paste into the Strapi admin), or a copy of
an existing project. Online projects get a read-only Strapi check at the end.
Optional: ${PROJECTS_DIR_ENV_KEY}.`

/** The menu's I/O around the real file system and network; `ask`/`write` come from the terminal. */
export function createMenuIo({ ask, write, projectsDir, fetchImpl = fetch }) {
  return {
    ask,
    write,
    projectsDir,
    listSources: () => listBackupableProjects(projectsDir),
    readSource: (name) => readSourceProject(projectsDir, name),
    create: (plan) => writeProject(projectsDir, plan),
    check: (answers) => checkOnlineProject(answers, { fetchImpl }),
  }
}

// Runs `pnpm dev --mode <name>` in this terminal and resolves with its exit code.
function startDevServer(name) {
  const child = spawn('pnpm', ['dev', '--mode', name], { stdio: 'inherit', shell: process.platform === 'win32' })
  return new Promise((resolve) => child.on('exit', (code) => resolve(code ?? 0)))
}

async function startMenu(projectsDir) {
  let devProject = ''
  await withTerminalMenu(async ({ ask, write }) => {
    write(`Projects dir: ${projectsDir}`)
    devProject = await runMenu(createMenuIo({ ask, write, projectsDir }))
  })
  // Started only after the menu has released the terminal.
  return devProject ? startDevServer(devProject) : 0
}

async function cli() {
  const projectsDir = loadCliEnv()
  const isTerminal = process.stdin.isTTY && process.stderr.isTTY
  const wantsHelp = process.argv.slice(2).some((arg) => arg === '-h' || arg === '--help')
  if (isTerminal && !wantsHelp) return startMenu(projectsDir)
  console.log(USAGE)
  return wantsHelp ? 0 : 2
}

// Run only as a script, not when imported (tests, other tools).
const isScript = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href
if (isScript) process.exitCode = await cli()
