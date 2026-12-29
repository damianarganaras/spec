import { flagValue } from '../lib/flags.js'
import {
  readState,
  nextAction,
  transitionState,
  resolveActiveChange,
  isValidChangeSlug,
  stateFileExists
} from '../../core/state.js'
import { resolveTierRouting } from '../../core/tier-routing.js'

const NEXT_STEP_BY_ACTION = {
  'approve-contract': 'spec-authoring',
  'commit-checkpoint': 'implementation',
  'tester-pass': 'tests',
  'reviewer-verdict': 'review',
  archive: 'archive'
}

function routingForView(view) {
  const step = view.next ? (NEXT_STEP_BY_ACTION[view.next.action] || 'state') : 'state'
  return resolveTierRouting({ risk: 'high', step, withModels: false })
}

export const STATE_USAGE = `ancleto state [--change <slug>] [--json]
  ancleto state next [--change <slug>] [--json]
  ancleto state transition <event> [--change <slug>] [--approve] [--json]

  Estados: proposed -> contracted -> implementing -> verifying -> reviewing -> archiving -> archived
  Eventos: approve-contract, commit-checkpoint, tester-pass, reviewer-verdict, archive
  Gates humanos (requieren --approve): approve-contract, archive

  --change <slug>  Change objetivo (default: unico change activo en aspec/changes/)
  --approve        Aprueba un gate humano
  --json           Salida JSON parseable
  --help, -h       Muestra esta ayuda sin ejecutar ni escribir`

function fail(message, code = 1) {
  console.error(`ancleto state: ${message}`)
  process.exitCode = code
}

function printJson(value) {
  console.log(JSON.stringify(value, null, 2))
}

function printStateView(view) {
  const lines = [`change: ${view.change}`, `state: ${view.state}`]
  lines.push(`pending gates: ${view.pendingGates.length ? view.pendingGates.join(', ') : '(ninguno)'}`)
  if (view.next) {
    lines.push(`next: ${view.next.action} (${view.next.suggestedAgent})`)
    lines.push(`suggested command: ${view.next.suggestedCommand}`)
  } else {
    lines.push('next: (ninguna)')
  }
  console.log(lines.join('\n'))
}

export async function stateCmd(args = []) {
  if (args.includes('--help') || args.includes('-h')) {
    console.log(STATE_USAGE)
    return
  }
  const rootDir = process.cwd()
  let sub = null
  let subIndex = -1
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i]
    if (arg === '--change') { i += 1; continue }
    if (arg.startsWith('-')) continue
    sub = arg
    subIndex = i
    break
  }
  if (sub && sub !== 'next' && sub !== 'transition') {
    fail(`subcomando desconocido "${sub}"; uso: ancleto state [next|transition] [--help]`, 2)
    return
  }
  const changeFlag = flagValue(args, '--change')
  if (changeFlag !== null && !isValidChangeSlug(changeFlag)) {
    fail(`slug invalido: "${changeFlag}"`, 2)
    return
  }
  const asJson = args.includes('--json')
  try {
    const change = resolveActiveChange({ rootDir, change: changeFlag })
    if (!isValidChangeSlug(change)) {
      fail(`slug invalido: "${change}"`, 2)
      return
    }
    if (sub === 'transition') {
      const event = args[subIndex + 1]
      if (!event || event.startsWith('-')) {
        fail('falta el evento: ancleto state transition <event> [--change <slug>] [--approve]', 2)
        return
      }
      const approved = args.includes('--approve')
      const result = transitionState({ rootDir, change, event, approved })
      if (asJson) printJson(result)
      else console.log(`ancleto state: ${result.event} ${result.from} -> ${result.to} (approved: ${result.approved})`)
      return
    }
    const doc = readState({ rootDir, change })
    const view = nextAction({ change, state: doc.state })
    const payload = { ...view, events: doc.events, inferred: !stateFileExists({ rootDir, change }), routing: routingForView(view) }
    if (asJson) printJson(payload)
    else printStateView(view)
  } catch (error) {
    fail(error?.message || String(error), error?.code === 'APPROVAL_REQUIRED' ? 1 : 2)
  }
}
