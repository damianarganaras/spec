import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { parseProjectCommands } from './guard.js'
import { computeAffectedSet } from './affected-set.js'
import { planTestSelection } from './test-selection.js'
import { isValidChangeSlug, resolveActiveChange } from './state.js'

// Compilador deterministico del Validation Ledger: reutiliza los comandos
// declarados en PRODUCT.md (`## Project Commands`), el grafo de
// `affected-set.js` y la seleccion de `test-selection.js`. Sin timestamps ni
// rutas absolutas en el ledger.

export const CHANGE_ROOT = join('aspec', 'changes')

const toPosix = (value) => String(value).replace(/\\/g, '/')

function ledgerError(message, code = 'LEDGER_ERROR') {
  const error = new Error(message)
  error.code = code
  return error
}

export function ledgerPath({ rootDir, change }) {
  return join(rootDir, CHANGE_ROOT, change, 'validation-ledger.json')
}

const VALIDATION_KEYS = new Set(['lint', 'tests', 'format', 'typecheck', 'build'])

export function declaredValidationCommands(productText = '') {
  const entries = parseProjectCommands(productText)
  const commands = []
  for (const entry of entries) {
    if (!VALIDATION_KEYS.has(entry.key)) continue
    if (entry.omitted) {
      commands.push({ name: entry.name, key: entry.key, command: 'not-configured' })
      continue
    }
    const command = entry.commands[0]
    if (!command) continue
    commands.push({ name: entry.name, key: entry.key, command })
  }
  return commands
}

function defaultRunGit(rootDir, args) {
  const result = spawnSync('git', args, { cwd: rootDir, encoding: 'utf8', windowsHide: true })
  if (result.error || result.status !== 0) return { ok: false, stdout: '' }
  return { ok: true, stdout: result.stdout || '' }
}

export function collectChangedFiles({ rootDir, runGit, deps = {} } = {}) {
  const runner = runGit || deps.runGit || ((args) => defaultRunGit(rootDir, args))
  const status = runner(['status', '--porcelain', '-z'])
  const stdout = typeof status === 'string' ? status : status?.stdout
  if (!stdout) return []
  const tokens = stdout.split('\0')
  const files = new Set()
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i]
    if (!token || token.length < 4) continue
    const code = token.slice(0, 2)
    const file = token.slice(3)
    if (file) files.add(toPosix(file))
    if (code.includes('R') || code.includes('C')) i += 1
  }
  return [...files].sort()
}

function normalizeResult(result, error) {
  if (error) return { status: 'fail', exitCode: 1 }
  if (typeof result === 'number') return { status: result === 0 ? 'pass' : 'fail', exitCode: result }
  const exitCode = typeof result?.exitCode === 'number'
    ? result.exitCode
    : typeof result?.status === 'number' ? result.status : 1
  const status = result?.status === 'pass' || result?.status === 'fail'
    ? result.status
    : exitCode === 0 ? 'pass' : 'fail'
  return { status, exitCode }
}

export function selectTestsForChangedFiles({ rootDir, changedFiles, deps = {} } = {}) {
  const files = [...new Set((changedFiles || []).map(toPosix))].sort()
  const computeAffected = deps.computeAffectedSet || computeAffectedSet
  const planSelection = deps.planTestSelection || planTestSelection
  const computed = computeAffected({ rootDir, seeds: files })
  const selection = planSelection({
    rootDir,
    affected: computed.affected,
    unresolved: computed.unresolved
  })
  return {
    affected: computed.affected,
    unresolved: computed.unresolved,
    tests: selection.selected,
    complete: selection.complete,
    reasons: selection.reasons
  }
}

function overallStatus(entries) {
  if (entries.some((entry) => entry.status === 'fail')) return 'fail'
  if (entries.every((entry) => entry.status === 'pass' || entry.status === 'not-configured')) return 'pass'
  return 'pending'
}

function writeJsonAtomic(file, value) {
  const serialized = `${JSON.stringify(value, null, 2)}\n`
  const tmp = `${file}.tmp-${process.pid}`
  writeFileSync(tmp, serialized, 'utf8')
  renameSync(tmp, file)
}

export function buildValidationLedger({
  rootDir,
  change,
  changedFiles,
  runner,
  productText,
  deps = {},
  persist = true
} = {}) {
  if (!isValidChangeSlug(change)) throw ledgerError(`slug invalido: "${change || ''}"`, 'INVALID_CHANGE')
  const changeDir = join(rootDir, CHANGE_ROOT, change)
  if (!existsSync(changeDir)) throw ledgerError(`no existe el change "${change}" en ${CHANGE_ROOT}/`, 'CHANGE_NOT_FOUND')
  const product = productText !== undefined
    ? productText
    : existsSync(join(rootDir, 'PRODUCT.md')) ? readFileSync(join(rootDir, 'PRODUCT.md'), 'utf8') : ''
  const declared = declaredValidationCommands(product)
  if (declared.length === 0) {
    throw ledgerError(`PRODUCT.md no declara comandos en ## Project Commands`, 'NO_DECLARED_COMMANDS')
  }
  const files = changedFiles !== undefined ? changedFiles.map(toPosix).sort() : collectChangedFiles({ rootDir, deps })
  const selection = selectTestsForChangedFiles({ rootDir, changedFiles: files, deps })
  const run = runner || deps.runner
  const entries = []
  for (const item of declared) {
    if (item.command === 'not-configured') {
      entries.push({
        name: item.name,
        command: item.command,
        status: 'not-configured',
        exitCode: null,
        tests: []
      })
      continue
    }
    let normalized = { status: 'pending', exitCode: null }
    if (run) {
      try {
        normalized = normalizeResult(awaitlessRun(run, item, rootDir))
      } catch (error) {
        normalized = normalizeResult(null, error)
      }
    }
    const entry = {
      name: item.name,
      command: item.command,
      status: normalized.status,
      exitCode: normalized.exitCode,
      tests: []
    }
    if (item.key === 'tests') {
      entry.affected = selection.affected
      entry.tests = selection.tests
    }
    entries.push(entry)
  }
  const ledger = {
    schemaVersion: 1,
    change,
    commands: entries,
    status: overallStatus(entries)
  }
  if (persist) {
    if (!existsSync(changeDir)) mkdirSync(changeDir, { recursive: true })
    writeJsonAtomic(ledgerPath({ rootDir, change }), ledger)
  }
  return ledger
}

function awaitlessRun(run, item, rootDir) {
  return run(item.command, { cwd: rootDir, name: item.name, key: item.key })
}

export function readValidationLedger({ rootDir, change }) {
  const file = ledgerPath({ rootDir, change })
  if (!existsSync(file)) return null
  try {
    const data = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
    if (!data || typeof data !== 'object' || !Array.isArray(data.commands)) return null
    return data
  } catch {
    return null
  }
}

// Registra el resultado de un comando ya ejecutado por el host (hook after del
// plugin). No modifica nada si el comando no es una validacion declarada.
export function recordValidationResult({
  rootDir,
  change,
  command,
  exitCode,
  status
} = {}) {
  let targetChange = change
  if (!targetChange) {
    try {
      targetChange = resolveActiveChange({ rootDir, change: null })
    } catch {
      return { recorded: false, reason: 'no-active-change' }
    }
  }
  if (!isValidChangeSlug(targetChange)) return { recorded: false, reason: 'invalid-change' }
  const changeDir = join(rootDir, CHANGE_ROOT, targetChange)
  if (!existsSync(changeDir)) return { recorded: false, reason: 'change-not-found' }
  const product = existsSync(join(rootDir, 'PRODUCT.md')) ? readFileSync(join(rootDir, 'PRODUCT.md'), 'utf8') : ''
  const declared = declaredValidationCommands(product)
  const match = declared.find((item) => item.command === command)
  if (!match) return { recorded: false, reason: 'not-declared' }
  const existing = readValidationLedger({ rootDir, change: targetChange })
  const commands = declared.map((item) => {
    const previous = existing?.commands?.find((entry) => entry.command === item.command)
    const tests = Array.isArray(previous?.tests) ? previous.tests : []
    const affected = previous?.affected ? { affected: previous.affected } : {}
    if (item.command === 'not-configured') {
      return {
        name: item.name,
        command: item.command,
        status: 'not-configured',
        exitCode: null,
        tests,
        ...affected
      }
    }
    if (previous && (previous.status === 'pass' || previous.status === 'fail')) {
      return {
        name: item.name,
        command: item.command,
        status: previous.status,
        exitCode: typeof previous.exitCode === 'number' ? previous.exitCode : null,
        tests,
        ...affected
      }
    }
    return {
      name: item.name,
      command: item.command,
      status: 'pending',
      exitCode: null,
      tests,
      ...affected
    }
  })
  const target = commands.find((entry) => entry.command === command)
  if (target.command !== 'not-configured') {
    const hasStatus = status === 'pass' || status === 'fail'
    const hasCode = typeof exitCode === 'number'
    if (hasStatus || hasCode) {
      const code = hasCode ? exitCode : status === 'pass' ? 0 : 1
      target.status = hasStatus ? status : code === 0 ? 'pass' : 'fail'
      target.exitCode = code
    }
  }
  const ledger = {
    schemaVersion: 1,
    change: targetChange,
    commands,
    status: overallStatus(commands)
  }
  writeJsonAtomic(ledgerPath({ rootDir, change: targetChange }), ledger)
  return { recorded: true, change: targetChange, ledger }
}
