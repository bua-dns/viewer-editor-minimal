// Terminal side of the admin menus (fields:sync, project:create): the menu talks on stderr, so
// stdout stays for data; Ctrl+C exits with 130, Ctrl+D (closed input) quits quietly.
import readline from 'node:readline/promises'

const CLOSED = 'closed'

/** Runs `menu({ ask, write })` on a readline terminal and returns exit code 0. */
export async function withTerminalMenu(menu) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stderr })
  rl.on('SIGINT', () => process.exit(130))
  const closed = new Promise((resolve) => rl.once('close', resolve))
  const ask = (prompt) => Promise.race([rl.question(prompt), closed.then(() => Promise.reject(new Error(CLOSED)))])
  const write = (line) => process.stderr.write(`${line}\n`)
  try {
    await menu({ ask, write })
  } catch (error) {
    if (error.message !== CLOSED) throw error
  } finally {
    rl.close()
  }
  return 0
}
