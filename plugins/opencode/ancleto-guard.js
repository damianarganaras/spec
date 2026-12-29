// Plugin always-on de OpenCode para `ancleto guard` (Capa 2).
// No reimplementa reglas y no muta el system prompt ni las definiciones de tools:
// delega la evaluacion determinista en el CLI `ancleto guard`. Ante cualquier fallo
// del CLI, falla abierto (no bloquea) y solo reporta el aviso, sin escribir archivos.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const COMMAND_TOOLS = new Set(['bash', 'shell'])
const PLUGIN_DIR = dirname(fileURLToPath(import.meta.url))
const CLI_ENTRY_REL = join('src', 'cli', 'index.js')
const PACKAGE_ENTRY_REL = join('node_modules', '@ancleto', 'spec', CLI_ENTRY_REL)

export function resolveCliEntry({ cwd = process.cwd(), bin, env = process.env } = {}) {
  const candidates = []
  const explicit = bin || env.ANCLETO_GUARD_BIN
  if (explicit) {
    const abs = resolve(cwd, String(explicit))
    if (/\.(?:mjs|cjs|js)$/i.test(abs)) candidates.push(abs)
    candidates.push(join(abs, CLI_ENTRY_REL))
    candidates.push(join(dirname(abs), PACKAGE_ENTRY_REL))
    candidates.push(join(dirname(abs), '..', 'lib', PACKAGE_ENTRY_REL))
  }
  candidates.push(join(PLUGIN_DIR, '..', '..', CLI_ENTRY_REL))
  let dir = resolve(cwd)
  for (let i = 0; i < 6; i += 1) {
    candidates.push(join(dir, PACKAGE_ENTRY_REL))
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate
  }
  return null
}

export function resolveNodeRunner({
  env = process.env,
  execPath = process.execPath,
  versions = process.versions,
  platform = process.platform
} = {}) {
  const configured = env?.ANCLETO_NODE
  if (typeof configured === 'string' && configured.trim()) return configured.trim()
  const base = typeof execPath === 'string'
    ? execPath.replace(/\\/g, '/').split('/').pop().toLowerCase()
    : ''
  const isNodeBinary = ['node', 'node.exe', 'nodejs', 'nodejs.exe'].includes(base)
  if (!versions?.bun && isNodeBinary) return execPath
  return platform === 'win32' ? 'node.exe' : 'node'
}

export function extractCommand(event = {}) {
  const tool = event.tool || event.name || ''
  if (!COMMAND_TOOLS.has(tool)) return ''
  const command = event.command ?? event.input?.command ?? event.args?.command
  return typeof command === 'string' ? command : ''
}

export function extractAfterCommand(input = {}, output = {}) {
  const tool = input.tool || input.name || output.tool || output.name || ''
  if (!COMMAND_TOOLS.has(tool)) return ''
  const command = output?.args?.command ??
    input?.args?.command ??
    input?.input?.command ??
    input?.command ??
    output?.command
  return typeof command === 'string' ? command : ''
}

export function extractAfterExitCode(input = {}, output = {}) {
  const candidates = [
    output?.exitCode,
    output?.exit,
    output?.metadata?.exit,
    output?.metadata?.exitCode,
    output?.result?.exitCode,
    output?.result?.exit,
    output?.result?.metadata?.exit,
    input?.exitCode,
    input?.metadata?.exit
  ]
  for (const candidate of candidates) {
    if (typeof candidate === 'number' && Number.isFinite(candidate)) return candidate
  }
  if (output?.error || output?.isError || output?.status === 'error' || output?.result?.isError) return 1
  return 0
}

export function evaluateCommand({
  command,
  cwd = process.cwd(),
  bin,
  spawn = spawnSync,
  env = process.env,
  runner,
  execPath = process.execPath,
  versions = process.versions,
  platform = process.platform
} = {}) {
  if (!command || !String(command).trim()) return { blocked: false, status: 0 }
  const cliEntry = resolveCliEntry({ cwd, bin, env })
  if (!cliEntry) {
    return {
      blocked: false,
      status: null,
      unavailable: true,
      error: 'entry de ancleto guard no encontrado'
    }
  }
  const nodeRunner = runner || resolveNodeRunner({ env, execPath, versions, platform })
  let result
  try {
    result = spawn(nodeRunner, [cliEntry, 'guard', '--json', '--command', String(command)], {
      cwd,
      encoding: 'utf8',
      shell: false,
      windowsHide: true
    })
  } catch (error) {
    return { blocked: false, status: null, unavailable: true, error: String(error?.message || error) }
  }
  if (!result || result.error || typeof result.status !== 'number') {
    return {
      blocked: false,
      status: null,
      unavailable: true,
      error: String(result?.error?.message || 'guard no disponible')
    }
  }
  if (result.status === 0) return { blocked: false, status: 0 }
  if (result.status !== 1) {
    return {
      blocked: false,
      status: result.status,
      unavailable: true,
      error: `guard salio con exit ${result.status} sin bloqueo estructurado`
    }
  }
  let report = null
  try {
    report = JSON.parse(result.stdout || '')
  } catch {
    report = null
  }
  if (!report || typeof report !== 'object' || Array.isArray(report) || !Array.isArray(report.rules)) {
    return {
      blocked: false,
      status: result.status,
      unavailable: true,
      error: `salida invalida de ancleto guard (exit ${result.status})`
    }
  }
  const blockingRules = report.rules
    .filter((r) => r?.status === 'block')
    .map((r) => ({
      rule: r.rule || 'unknown',
      messages: (r.findings || []).filter((f) => f?.level === 'block').map((f) => f.message)
    }))
  if (blockingRules.length === 0) {
    return {
      blocked: false,
      status: result.status,
      unavailable: true,
      error: `salida de ancleto guard sin reglas bloqueantes (exit ${result.status})`
    }
  }
  const blocking = blockingRules.flatMap((r) => r.messages)
  const reason = blocking.length > 0 ? blocking.join('; ') : `bloqueado por ancleto guard (exit ${result.status})`
  return { blocked: true, status: result.status, reason, rules: blockingRules, report }
}

function blockedError({ reason, command, rules, report }) {
  const error = new Error(`ancleto guard: ${reason}`)
  error.code = 'ANCLETO_GUARD_BLOCKED'
  error.command = String(command)
  error.rules = rules || []
  if (report) error.report = report
  return error
}

async function before({ tool, command, cwd, options }) {
  if (options.enabled === false) return
  if (!COMMAND_TOOLS.has(tool)) return
  if (!command) return
  const outcome = evaluateCommand({
    command,
    cwd,
    bin: options.bin,
    spawn: options.spawn,
    env: options.env,
    runner: options.runner,
    execPath: options.execPath,
    versions: options.versions,
    platform: options.platform
  })
  if (outcome.unavailable) {
    console.warn(`ancleto guard: evaluacion no disponible (${outcome.error}); se continua sin bloquear`)
    return
  }
  if (outcome.blocked) {
    throw blockedError({ reason: outcome.reason, command, rules: outcome.rules, report: outcome.report })
  }
}

async function after({ tool, command, exitCode, cwd, options }) {
  if (options.enabled === false) return { recorded: false }
  if (!COMMAND_TOOLS.has(tool)) return { recorded: false }
  if (!command) return { recorded: false }
  try {
    if (typeof options.record === 'function') {
      return await options.record({ tool, command, exitCode, cwd })
    }
    const cliEntry = resolveCliEntry({ cwd, bin: options.bin, env: options.env })
    if (!cliEntry) return { recorded: false }
    const coreEntry = join(dirname(cliEntry), '..', 'core', 'validation-ledger.js')
    if (!existsSync(coreEntry)) return { recorded: false }
    const core = await import(pathToFileURL(coreEntry).href)
    if (typeof core?.recordValidationResult !== 'function') return { recorded: false }
    return core.recordValidationResult({ rootDir: cwd, command, exitCode })
  } catch (error) {
    if (options.quiet !== true) {
      console.warn(`ancleto guard: registro en ledger omitido (${error?.message || error})`)
    }
    return { recorded: false }
  }
}

export function stateNext({
  cwd = process.cwd(),
  bin,
  spawn = spawnSync,
  env = process.env,
  runner,
  execPath = process.execPath,
  versions = process.versions,
  platform = process.platform
} = {}) {
  const cliEntry = resolveCliEntry({ cwd, bin, env })
  if (!cliEntry) return { available: false, error: 'entry de ancleto state no encontrado' }
  const nodeRunner = runner || resolveNodeRunner({ env, execPath, versions, platform })
  let result
  try {
    result = spawn(nodeRunner, [cliEntry, 'state', 'next', '--json'], {
      cwd,
      encoding: 'utf8',
      shell: false,
      windowsHide: true,
      timeout: 5000
    })
  } catch (error) {
    return { available: false, error: String(error?.message || error) }
  }
  if (!result || result.error || typeof result.status !== 'number' || result.status !== 0) {
    return { available: false, error: String(result?.error?.message || `state next salio con exit ${result?.status}`) }
  }
  try {
    return JSON.parse(result.stdout || '')
  } catch {
    return { available: false, error: 'salida invalida de ancleto state next' }
  }
}

export default {
  id: 'ancleto-guard',
  stateNext,
  async setup(ctx = {}) {
    const options = ctx.options || {}
    if (options.enabled === false) return
    const cwd = ctx.directory || ctx.location?.project?.directory || process.cwd()
    await ctx.tool.hook('execute.before', async (event = {}) => {
      await before({ tool: event.tool || event.name, command: extractCommand(event), cwd, options })
    })
    try {
      if (ctx.tool && typeof ctx.tool.hook === 'function') {
        await ctx.tool.hook('execute.after', async (input = {}, output = {}) => {
          await after({
            tool: input.tool || input.name,
            command: extractAfterCommand(input, output),
            exitCode: extractAfterExitCode(input, output),
            cwd,
            options
          })
        })
      }
    } catch (error) {
      if (options.quiet !== true) {
        console.warn(`ancleto guard: hook execute.after no disponible (${error?.message || error})`)
      }
    }
  },
  async server(ctx = {}) {
    const options = ctx.options || {}
    if (options.enabled === false) return {}
    const cwd = ctx.directory || ctx.location?.project?.directory || process.cwd()
    return {
      'tool.execute.before': async (input = {}, output = {}) => {
        await before({
          tool: input.tool || input.name,
          command: extractCommand({ tool: input.tool || input.name, input: output.args || {} }),
          cwd,
          options
        })
      },
      'tool.execute.after': async (input = {}, output = {}) => {
        await after({
          tool: input.tool || input.name,
          command: extractAfterCommand(input, output),
          exitCode: extractAfterExitCode(input, output),
          cwd,
          options
        })
      }
    }
  }
}
