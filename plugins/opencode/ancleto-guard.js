// Piloto opt-in de OpenCode para `ancleto guard` (Capa 2).
// No activa nada por defecto, no reimplementa reglas y no muta el system prompt
// ni las definiciones de tools: delega la evaluacion determinista en el CLI
// `ancleto guard`. Ante cualquier fallo del CLI, falla abierto (no bloquea) y
// solo reporta el aviso, sin escribir archivos.
import { spawnSync } from 'node:child_process'

const COMMAND_TOOLS = new Set(['bash', 'shell'])

export function extractCommand(event = {}) {
  const tool = event.tool || event.name || ''
  if (!COMMAND_TOOLS.has(tool)) return ''
  const command = event.command ?? event.input?.command ?? event.args?.command
  return typeof command === 'string' ? command : ''
}

export function evaluateCommand({ command, cwd = process.cwd(), bin, spawn = spawnSync, env = process.env } = {}) {
  if (!command || !String(command).trim()) return { blocked: false, status: 0 }
  const executable = bin || env.ANCLETO_GUARD_BIN || 'ancleto'
  let result
  try {
    result = spawn(executable, ['guard', '--json', '--command', String(command)], {
      cwd,
      encoding: 'utf8',
      shell: process.platform === 'win32'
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
  let report = null
  try {
    report = JSON.parse(result.stdout || '{}')
  } catch {
    report = null
  }
  const blocking = Array.isArray(report?.rules)
    ? report.rules
      .filter((r) => r?.status === 'block')
      .flatMap((r) => (r.findings || []).filter((f) => f?.level === 'block').map((f) => f.message))
    : []
  const reason = blocking.length > 0 ? blocking.join('; ') : `bloqueado por ancleto guard (exit ${result.status})`
  return { blocked: true, status: result.status, reason, report }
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
    env: options.env
  })
  if (outcome.unavailable) {
    console.warn(`ancleto guard: evaluacion no disponible (${outcome.error}); se continua sin bloquear`)
    return
  }
  if (outcome.blocked) throw new Error(`ancleto guard: ${outcome.reason}`)
}

export default {
  id: 'ancleto-guard',
  async setup(ctx = {}) {
    const options = ctx.options || {}
    if (options.enabled === false) return
    const cwd = ctx.directory || ctx.location?.project?.directory || process.cwd()
    await ctx.tool.hook('execute.before', async (event = {}) => {
      await before({ tool: event.tool || event.name, command: extractCommand(event), cwd, options })
    })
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
      }
    }
  }
}
