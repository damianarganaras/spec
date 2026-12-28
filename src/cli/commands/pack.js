import { SECTIONS, DEFAULT_BUDGET, compileContextPack } from '../../core/context-pack.js'

export const PACK_USAGE = `ancleto pack --topic "<change|pregunta>" [opciones]
  Compila en una sola invocacion un pack de contexto determinista (read-only) con secciones
  fijas en orden fijo: STATE, SPECS, MEMORY, ENV, DIFF, FILES, CHECKS, SEED.

  --topic <texto>    Tema o pregunta del pack (obligatorio)
  --change <slug>    Change activo a incluir (delta specs)
  --files <csv>      Archivos relevantes separados por coma (default: affected set desde git)
  --budget <tokens>  Presupuesto de tokens (default ${DEFAULT_BUDGET}); al exceder marca truncated
  --scope <csv>      Subconjunto de ${SECTIONS.join(', ')}
  --json             Salida JSON parseable (topic, sections, budget, used, truncated, omitted, seed, content)
  --help, -h         Muestra esta ayuda sin escribir archivos
`

const VALUE_FLAGS = new Set(['--topic', '--change', '--files', '--budget', '--scope'])
const BOOL_FLAGS = new Set(['--json'])

function parseCsv(value) {
  return String(value || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

function fail(message) {
  console.error(`ancleto pack: ${message}`)
  console.error(PACK_USAGE)
  process.exitCode = 2
}

export async function packCmd(args = []) {
  if (args.includes('--help') || args.includes('-h')) {
    console.log(PACK_USAGE)
    return
  }
  const opts = { topic: null, change: null, files: null, budget: DEFAULT_BUDGET, scope: null, json: false }
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i]
    if (BOOL_FLAGS.has(arg)) {
      opts.json = true
      continue
    }
    if (VALUE_FLAGS.has(arg)) {
      const value = args[i + 1]
      if (value === undefined || (value.startsWith('-') && value !== '-')) {
        fail(`falta valor para ${arg}`)
        return
      }
      i += 1
      if (arg === '--topic') opts.topic = value
      else if (arg === '--change') opts.change = value
      else if (arg === '--files') opts.files = parseCsv(value)
      else if (arg === '--scope') opts.scope = parseCsv(value).map((s) => s.toLowerCase())
      else if (arg === '--budget') {
        if (!/^\d+$/.test(value)) {
          fail(`--budget invalido: ${value} (entero >= 0)`)
          return
        }
        opts.budget = Number(value)
      }
      continue
    }
    fail(`flag invalido: ${arg}`)
    return
  }
  if (!opts.topic || !String(opts.topic).trim()) {
    fail('falta --topic')
    return
  }
  if (opts.scope !== null) {
    const invalid = opts.scope.filter((s) => !SECTIONS.includes(s))
    if (invalid.length > 0 || opts.scope.length === 0) {
      fail(`--scope invalido${invalid.length ? `: ${invalid.join(', ')}` : ''} (secciones: ${SECTIONS.join(', ')})`)
      return
    }
  }
  const result = compileContextPack({
    rootDir: process.cwd(),
    topic: opts.topic,
    change: opts.change,
    files: opts.files,
    budget: opts.budget,
    scope: opts.scope
  })
  if (opts.json) console.log(JSON.stringify(result, null, 2))
  else process.stdout.write(result.content)
}
