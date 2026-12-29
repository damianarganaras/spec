import { collectTelemetry, resolveOpencodeDbPath } from '../../core/telemetry.js'

export const TELEMETRY_USAGE = `ancleto telemetry [--since <N>d] [--db <path>] [--prune-days <N>] [--json] [--help]

  Lee metricas agregadas de la base de opencode sin abrirla directo: copia la base
  (junto con -wal/-shm si existen) a un temporal propio, la abre read-only y limpia
  el temporal al terminar.

  --since <N>d      Ventana en dias (default: 90d)
  --db <path>       Base de opencode a leer (default: ANCLETO_OPENCODE_DB o ~/.local/share/opencode/opencode.db)
  --prune-days <N>  Antiguedad minima para candidatos de poda en .ancleto/memory.db (default: 30)
  --json            Salida JSON determinista (schemaVersion 1)
  --help            Muestra esta ayuda

  Codigos de salida: 0 ok; 1 base ausente, esquema invalido/no soportado o error SQLite; 2 uso invalido.`

const ERROR_CODES = new Set(['DB_NOT_FOUND', 'SCHEMA_UNSUPPORTED', 'SCHEMA_INVALID', 'SQLITE_ERROR'])

function takeValue(args, index) {
  const arg = args[index]
  const eq = arg.indexOf('=')
  if (eq >= 0) return { value: arg.slice(eq + 1), next: index }
  const nextValue = args[index + 1]
  if (nextValue === undefined || nextValue === '' || nextValue.startsWith('--')) {
    return { value: null, next: index }
  }
  return { value: nextValue, next: index + 1 }
}

function parseTelemetryArgs(args = []) {
  const parsed = {
    sinceLabel: '90d',
    sinceDays: 90,
    db: null,
    pruneDays: 30,
    json: false,
    help: false,
    error: null
  }
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i]
    if (arg === '--json') {
      parsed.json = true
      continue
    }
    if (arg === '--help' || arg === '-h') {
      parsed.help = true
      continue
    }
    if (arg === '--since' || arg.startsWith('--since=')) {
      const { value, next } = takeValue(args, i)
      i = next
      if (!value) {
        parsed.error = 'falta valor para --since'
        break
      }
      const match = /^([1-9]\d*)d$/.exec(value)
      if (!match) {
        parsed.error = `--since invalido: ${value} (formato esperado: <N>d, por ejemplo 90d)`
        break
      }
      parsed.sinceDays = Number(match[1])
      parsed.sinceLabel = `${parsed.sinceDays}d`
      continue
    }
    if (arg === '--db' || arg.startsWith('--db=')) {
      const { value, next } = takeValue(args, i)
      i = next
      if (!value) {
        parsed.error = 'falta valor para --db'
        break
      }
      parsed.db = value
      continue
    }
    if (arg === '--prune-days' || arg.startsWith('--prune-days=')) {
      const { value, next } = takeValue(args, i)
      i = next
      if (!value) {
        parsed.error = 'falta valor para --prune-days'
        break
      }
      if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) {
        parsed.error = `--prune-days invalido: ${value} (entero positivo esperado)`
        break
      }
      parsed.pruneDays = Number(value)
      continue
    }
    parsed.error = `argumento desconocido: ${arg}`
    break
  }
  return parsed
}

function usageFail(parsed, message) {
  if (parsed.json) {
    console.log(JSON.stringify({ ok: false, error: { code: 'INVALID_ARGS', message } }, null, 2))
  } else {
    console.error(TELEMETRY_USAGE)
    console.error(`ancleto: ${message}`)
  }
  process.exitCode = 2
}

function fmtCost(value) {
  return Number(value).toFixed(4)
}

function fmtTokens(tokens) {
  return `entrada ${tokens.input} · cache ${tokens.cacheRead} · salida ${tokens.output} · razonamiento ${tokens.reasoning}`
}

function printProject(project) {
  const totals = project.totals
  console.log(
    `  ${project.project}: sesiones ${totals.sessions.root} root/${totals.sessions.child} hijas · ` +
    `turnos ${totals.assistantTurns} · tools ${totals.toolCalls} · costo ${fmtCost(totals.costUsd)} USD · ` +
    `p50 ${totals.durationMs.p50} ms / p90 ${totals.durationMs.p90} ms · cache hit ${(totals.cacheHitRate * 100).toFixed(2)}%`
  )
  for (const change of project.changes) {
    const ct = change.totals
    console.log(
      `    ${change.change}: sesiones ${ct.sessions.root + ct.sessions.child} · turnos ${ct.assistantTurns} · ` +
      `tools ${ct.toolCalls} · costo ${fmtCost(ct.costUsd)} USD · ${fmtTokens(ct.tokens)}`
    )
  }
  if (project.unattributed.sessions > 0) {
    console.log(
      `    (sin change): sesiones ${project.unattributed.sessions} · turnos ${project.unattributed.assistantTurns} · ` +
      `costo ${fmtCost(project.unattributed.costUsd)} USD`
    )
  }
}

function printHuman(payload) {
  const { scope, totals, projects, memory, casd } = payload
  console.log(`ancleto: telemetry — ultimos ${scope.since} (esquema ${scope.schema})`)
  console.log(
    `  sesiones: ${totals.sessions.root} root, ${totals.sessions.child} hijas · ` +
    `turnos assistant: ${totals.assistantTurns} · tool calls: ${totals.toolCalls}`
  )
  console.log(`  tokens: ${fmtTokens(totals.tokens)}`)
  console.log(
    `  costo: ${fmtCost(totals.costUsd)} USD · duracion p50 ${totals.durationMs.p50} ms / p90 ${totals.durationMs.p90} ms · ` +
    `cache hit ${(totals.cacheHitRate * 100).toFixed(2)}%`
  )
  if (projects.length === 0) {
    console.log('  proyectos: (sin sesiones en la ventana)')
  } else {
    console.log('  proyectos:')
    for (const project of projects) printProject(project)
  }
  console.log(
    `  memoria (.ancleto/memory.db): ${memory.status} · activos ${memory.active} · superseded ${memory.superseded} · ` +
    `reglas ${memory.rules.active}/${memory.rules.superseded} · decisiones ${memory.decisions.active}/${memory.decisions.superseded} · ` +
    `candidatos de poda ${memory.pruneCandidates.length}`
  )
  if (memory.status === 'error') console.log(`    memoria error: ${memory.error}`)
  for (const candidate of memory.pruneCandidates) {
    console.log(`    poda candidata: ${candidate.memory_key} (${candidate.createdAt}, ${candidate.reason})`)
  }
  const baseline = casd.baselineComparable
  console.log(
    `  casd: baseline comparable ${baseline.range} · sesiones ${baseline.sessions} · prompts ${baseline.prompts} · ` +
    `pasos ${baseline.steps} · dias activos ${baseline.activeDays} · costo ${fmtCost(baseline.cost)} USD · ` +
    `modelos ${baseline.modelsCount} · review queue ${casd.reviewQueue.length}`
  )
  console.log('  nota casd: insumos read-only para revision/destilacion offline; comparar con scripts/eval-baseline.mjs')
}

export async function telemetryCmd(args = []) {
  const parsed = parseTelemetryArgs(args)
  if (parsed.help) {
    console.log(TELEMETRY_USAGE)
    return
  }
  if (parsed.error) {
    usageFail(parsed, parsed.error)
    return
  }
  let payload
  try {
    payload = collectTelemetry({
      dbPath: parsed.db || resolveOpencodeDbPath(),
      sinceDays: parsed.sinceDays,
      pruneDays: parsed.pruneDays,
      cwd: process.cwd()
    })
  } catch (error) {
    const code = error && ERROR_CODES.has(error.code) ? error.code : 'SQLITE_ERROR'
    const message = error?.message || String(error)
    if (parsed.json) console.log(JSON.stringify({ ok: false, error: { code, message } }, null, 2))
    else console.error(`ancleto: telemetry: ${message}`)
    process.exitCode = 1
    return
  }
  if (payload.memory && payload.memory.status === 'error') process.exitCode = 1
  if (parsed.json) console.log(JSON.stringify(payload, null, 2))
  else printHuman(payload)
}
