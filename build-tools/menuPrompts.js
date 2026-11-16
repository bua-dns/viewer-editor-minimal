// Prompts shared by the admin menus (fields:sync, project:create). `io` carries `ask(prompt)`, which
// resolves to the typed line, and `write(line)`. Enter takes the default, `b` goes back, `q` quits.
export const BACK = Symbol('back')
export const QUIT = Symbol('quit')

/** Numbered choice; anything that is not a number, Enter, `b` or `q` is asked again. */
export async function choose({ ask, write }, { title, options, defaultIndex = 0 }) {
  write('')
  write(title)
  options.forEach((option, index) => write(`  ${index + 1}) ${option.label}${index === defaultIndex ? '  (default)' : ''}`))
  for (;;) {
    const answer = (await ask(`Choice [${defaultIndex + 1}] (b back, q quit): `)).trim().toLowerCase()
    if (answer === '') return options[defaultIndex].value
    if (answer === 'b') return BACK
    if (answer === 'q') return QUIT
    const index = Number(answer) - 1
    if (Number.isInteger(index) && options[index]) return options[index].value
    write(`Please enter a number from 1 to ${options.length}, b or q.`)
  }
}

/**
 * Free text with a suggested default. `validate(value)` returns an error message or '' and runs on
 * the default too, so a required value without default is asked until it is given.
 */
export async function askText({ ask, write }, { label, defaultValue = '', validate = () => '' }) {
  const hint = defaultValue ? ` [${defaultValue}]` : ''
  for (;;) {
    const answer = (await ask(`${label}${hint} (b back, q quit): `)).trim()
    if (answer === 'b') return BACK
    if (answer === 'q') return QUIT
    const value = answer || defaultValue
    const error = validate(value)
    if (!error) return value
    write(error)
  }
}

/** y/N question; only `y` / `yes` confirms. */
export async function confirmWith(ask, question) {
  const answer = (await ask(`${question} [y/N] `)).trim().toLowerCase()
  return answer === 'y' || answer === 'yes'
}

/**
 * Runs `steps` in order until one returns QUIT or the first step returns BACK. A step is
 * `{ when?(session), run(io, session) }` and returns a value, BACK or QUIT; steps whose `when` is
 * false are skipped in both directions. A thrown error is shown and counts as BACK.
 */
export async function runSteps(io, steps, session) {
  let index = 0
  let direction = 1
  while (index >= 0 && index < steps.length) {
    const step = steps[index]
    if (step.when && !step.when(session)) {
      index += direction
      continue
    }
    let result
    try {
      result = await step.run(io, session)
    } catch (error) {
      io.write(`Error: ${error.message}`)
      result = BACK
    }
    if (result === QUIT) return QUIT
    direction = result === BACK ? -1 : 1
    index += direction
  }
  return index < 0 ? BACK : undefined
}
