import { access, mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { createMemoryEngine, createReadonlyMemoryEngine, defaultMemoryDbPath, validateImportEntries, simulateImportClassification } from '../../core/memory/engine.js'
import { openDatabase } from '../../core/memory/database.js'
import { snapshotDatabase } from '../../core/memory/snapshot.js'
import { workingContextPath, renderWorkingContextBlock, resolveMemoryProjectRoot, checkWorkingContextFreshness, refreshWorkingContextOnWrite, readCriticalMemoryKeys, shouldRefreshWorkingContext } from '../../core/memory/working-context.js'
import { memoryDoctor, SCHEMA_UNINITIALIZED_DETAIL, UNREADABLE_DETAIL } from '../../core/memory/doctor.js'
import { inspectMemoryStatus, hasMemorySchema } from '../../core/memory/status.js'
import { curateMemory } from '../../core/memory/curation.js'
import { flagValue } from '../lib/flags.js'

// Helpers compartidos de parsing se importan de lib/flags.js; el bloque memory
// conserva aqui su propio helper de existencia read-only.

export const MEMORY_USAGE = [
  'ancleto memory context [--scope X] [--out file]',
  'ancleto memory search [consulta] [--query X] [--type rule|decision] [--limit N] [--expand] [--keys k1,k2,...] [--required k1,k2,...] [--json]',
  'ancleto memory record <memory_key> --type <rule|decision> --content <texto> [--justification <texto>] [--scope project|feature|task] [--json]',
  'ancleto memory list [--type X] [--scope X] [--all] [--json]',
  'ancleto memory doctor [--rebuild]',
  'ancleto memory export [--out <archivo>]',
  'ancleto memory import <archivo> [--dry-run] [--json]',
  'ancleto memory gc [--dry-run] [--days <n>]',
  'ancleto memory snapshot --out <archivo.db> [--force] [--json]',
  'ancleto memory merge --target <key> --sources <k1,k2,...> [--dry-run] [--force-critical] [--json]',
  'ancleto memory consolidate [--dry-run] [--apply] [--force-critical] [--json]',
  'ancleto memory repair refs --memory-key <key> [--apply] [--force-critical] [--json]',
  'ancleto memory curate [--json] [--strict]',
  'ancleto memory status [--json]'
]

async function exists(p) {
  try { await access(p); return true } catch { return false }
}

// Apertura read-only compartida por las superficies de lectura de memoria:
// precheck de existencia y de esquema antes de construir el engine, que se arma
// dentro del manejo de error. `openDatabase` con `readonly: true` no ejecuta
// `mkdirSync` y `createReadonlyMemoryEngine` no migra, asi que ni el directorio
// ni el archivo se crean como efecto de leer.
async function openReadableMemory(dbPath) {
  if (!(await exists(dbPath))) return { state: 'no-db' }
  let db
  try {
    db = openDatabase(dbPath, { readonly: true, migrate: false })
  } catch (error) {
    return { state: 'unreadable', error }
  }
  let hasSchema
  try {
    hasSchema = hasMemorySchema(db)
  } catch (error) {
    return { state: 'unreadable', error }
  } finally {
    // El cierre es best-effort: un fallo de `close` no debe reemplazar el estado
    // ya determinado del probe (el `finally` pisaria el return del catch y el
    // stack escaparia a un call site sin try).
    try { db.close() } catch { /* ignore */ }
  }
  if (!hasSchema) return { state: 'uninitialized' }
  try {
    return { state: 'ok', engine: createReadonlyMemoryEngine(dbPath) }
  } catch (error) {
    return { state: 'unreadable', error }
  }
}

async function memoryContext(flags) {
  // `--scope` es opcional, pero si aparece sin valor es error de uso: `flagValue`
  // devolveria null y caeria en el default `project` en silencio.
  const scopeRaw = requiredMemoryFlag(flags, '--scope')
  if (flags.includes('--scope') && !scopeRaw) {
    console.error('ancleto: --scope requiere un valor (project|feature|task)')
    process.exitCode = 1
    return
  }
  const scope = scopeRaw || 'project'
  // Misma validacion que `memory list`: un scope invalido es un error de uso, no un
  // fallo del engine ("la memory_key ... no existe como rule activa del scope X").
  if (!['project', 'feature', 'task'].includes(scope)) {
    console.error(`ancleto: --scope invalido: ${scope} (project|feature|task)`)
    process.exitCode = 1
    return
  }
  const out = flagValue(flags, '--out')
  const projectDir = process.cwd()
  const dbPath = defaultMemoryDbPath(projectDir)
  // Dia-cero: sin base de memoria o sin esquema se renderiza igual la topologia
  // (sin abrir el motor), por el mismo camino que el refresh de lifecycle. Sin
  // topologia ni reglas no se fabrica contenido: el bloque es null. Con esquema,
  // el engine es read-only: leer nunca migra ni crea la base.
  const opened = await openReadableMemory(dbPath)
  if (opened.state === 'unreadable') {
    console.error(`ancleto: no se pudo leer la base de memoria (${dbPath}): ${opened.error.message}`)
    process.exitCode = 1
    return
  }
  const engine = opened.state === 'ok' ? opened.engine : null
  // Paridad con `writeWorkingContextBlock`: el archivo destino se materializa aunque
  // falte su directorio (dia-cero crea `.ancleto/` si no existia).
  if (out) await mkdir(dirname(resolve(out)), { recursive: true })
  try {
    const block = renderWorkingContextBlock(engine, projectDir, scope)
    if (block === null) {
      if (out) await writeFile(resolve(out), '')
      console.error(`ancleto: sin reglas activas para el scope "${scope}"`)
      return
    }
    if (out) {
      await writeFile(resolve(out), block + '\n')
      console.log(`ancleto: bloque <ProjectMemoryRules> escrito en ${out}`)
    } else {
      console.log(block)
    }
  } catch (err) {
    // Superficie explicita: hay un humano esperando; falla visiblemente, nombra la
    // memory_key y NO sobrescribe el archivo destino (ni con `--out`).
    console.error(err.message)
    process.exitCode = 1
  } finally {
    if (engine) engine.close()
  }
}

const MEMORY_STATUS_FLAGS = new Set(['--json'])

// Estado advisory de la memoria: exit 0 en los cuatro estados; el 1 queda
// reservado a un error inesperado de E/S o de apertura. No es un gate.
async function memoryStatusCmd(flags) {
  const unknown = flags.filter((flag) => !MEMORY_STATUS_FLAGS.has(flag))
  if (unknown.length > 0) {
    console.error(`ancleto: flag desconocido: ${unknown[0]}`)
    console.error('ancleto: uso: ancleto memory status [--json]')
    process.exitCode = 1
    return
  }
  const asJson = flags.includes('--json')
  // La memoria es cwd-scoped por contrato (`<cwd>/.ancleto/memory.db`), asi que la
  // evidencia se ancla a la MISMA raiz. `inspectMemoryStatus` deriva la base y el
  // archive de una unica raiz: el llamador no puede mezclarlas.
  const projectRoot = process.cwd()
  const dbPath = defaultMemoryDbPath(projectRoot)
  let result
  try {
    result = inspectMemoryStatus({ cwd: projectRoot })
  } catch (err) {
    console.error(`ancleto: ${err.message}`)
    process.exitCode = 1
    return
  }
  if (asJson) {
    console.log(JSON.stringify(result))
    return
  }
  const statusLines = {
    ok: `ancleto: memoria ok (${result.activeNodes} nodo(s) activo(s))`,
    empty: 'ancleto: memoria sin nodos activos',
    'no-db': `ancleto: sin base de memoria (${dbPath})`,
    uninitialized: `ancleto: base de memoria sin esquema inicializado (${dbPath})`
  }
  console.log(statusLines[result.status])
  if (result.gap) {
    console.log(`ancleto: gap de memoria: hay evidencia versionada de memoria esperable; recupera con ${result.recovery.map((cmd) => `"${cmd}"`).join(', ')}`)
  }
}

async function memoryDoctorCmd(flags) {
  const rebuild = flags.includes('--rebuild')
  const dbPath = defaultMemoryDbPath()
  if (!(await exists(dbPath))) {
    console.error(`ancleto: no hay memoria en este repo (${dbPath})`)
    process.exit(0)
  }
  // `memoryDoctor` abre y cierra la DB dentro de su `try/finally`; el manejo aca
  // cubre tambien un fallo de apertura o de cierre (p. ej. `--rebuild` sobre un
  // archivo que no es SQLite) para que ningun throw llegue al proceso como stack.
  let report
  try {
    report = memoryDoctor(dbPath, { rebuild })
  } catch (err) {
    console.error(`ancleto: no se pudo leer la base de memoria (${dbPath}): ${err.message}`)
    process.exit(1)
  }
  const { checks, healthy, rebuilt } = report
  if (rebuilt) console.log('ancleto: indice FTS5 reconstruido')
  for (const c of checks) {
    console.log(`  ${c.skipped ? '−' : c.ok ? '✔' : '✖'} ${c.name}: ${c.detail}`)
  }
  // Frescura del working-context: advisory, no afecta el exit code (que sigue midiendo
  // la integridad de la DB). Read-only: no reescribe el artefacto.
  // `memoryDoctor` reporta el path temprano de esquema no inicializado con este
  // `detail` (contrato de `src/core/memory/doctor.js`): sin `memory_nodes` no se
  // construye el engine read-only de frescura, porque prepara statements contra esa
  // tabla y abortaria con `no such table` fuera del `try`.
  const schemaUninitialized = checks.some((c) => c.detail === SCHEMA_UNINITIALIZED_DETAIL)
  // Base ilegible: distinto de "sin esquema". El engine read-only de frescura
  // prepara statements contra `memory_nodes` y abortaria igual, asi que se omite.
  const dbUnreadable = checks.some((c) => c.detail === UNREADABLE_DETAIL)
  if (dbUnreadable) {
    console.error(`ancleto: no se pudo leer la base de memoria (${dbPath}): ${UNREADABLE_DETAIL}`)
  }
  let staleness = null
  if (!schemaUninitialized && !dbUnreadable) {
    const projectRoot = resolveMemoryProjectRoot(dbPath) || process.cwd()
    let engine
    try {
      engine = createReadonlyMemoryEngine(dbPath)
      staleness = checkWorkingContextFreshness(engine, projectRoot)
    } catch (err) {
      // Advisory best-effort: una clave critica invalida no debe tumbar el doctor ni
      // cambiar su exit code (que sigue midiendo la integridad de la DB).
      console.warn(`ancleto: no se pudo verificar el working-context: ${err.message}`)
      staleness = null
    } finally {
      if (engine) engine.close()
    }
  }
  if (staleness === null) {
    console.log('  ⚠ Working-context: no verificable')
  } else {
    const staleSymbol = staleness.state === 'ok' ? '✔' : '⚠'
    const hint = staleness.state === 'ok' ? '' : ' (regenerá con `ancleto memory context --out .ancleto/working-context.md`)'
    console.log(`  ${staleSymbol} Working-context: ${staleness.state}${hint}`)
  }
  process.exit(healthy ? 0 : 1)
}

async function memoryListCmd(flags) {
  const dbPath = defaultMemoryDbPath()
  if (!(await exists(dbPath))) {
    console.error(`ancleto: no hay memoria en este repo (${dbPath})`)
    process.exit(0)
  }
  const type = flagValue(flags, '--type')
  const scope = flagValue(flags, '--scope')
  const status = flags.includes('--all') ? null : 'active'
  if (type && type !== 'rule' && type !== 'decision') {
    console.error(`ancleto: --type invalido: ${type} (rule|decision)`)
    process.exit(1)
  }
  if (scope && !['project', 'feature', 'task'].includes(scope)) {
    console.error(`ancleto: --scope invalido: ${scope} (project|feature|task)`)
    process.exit(1)
  }

  // read-only: el engine abre la DB sin migrar y sin escribir (no toca el WAL).
  // Se construye despues del precheck y dentro del manejo de error para que un
  // esquema ausente no termine en un stack trace.
  const opened = await openReadableMemory(dbPath)
  if (opened.state === 'no-db') {
    console.error(`ancleto: no hay memoria en este repo (${dbPath})`)
    process.exit(0)
  }
  if (opened.state === 'uninitialized') {
    console.error(`ancleto: base de memoria sin esquema inicializado (${dbPath})`)
    process.exit(0)
  }
  if (opened.state === 'unreadable') {
    console.error(`ancleto: no se pudo leer la base de memoria (${dbPath}): ${opened.error.message}`)
    process.exit(1)
  }
  const engine = opened.engine
  let nodes
  try {
    nodes = engine.listNodes({ type, scope, status })
  } catch (err) {
    console.error(`ancleto: no se pudo leer la memoria: ${err.message}`)
    process.exit(1)
  } finally {
    engine.close()
  }

  if (flags.includes('--json')) {
    console.log(JSON.stringify(nodes, null, 2))
    return
  }
  if (nodes.length === 0) {
    console.log('ancleto: sin nodos para ese filtro')
    return
  }
  for (const n of nodes) {
    console.log(`  [${n.type}/${n.scope}${n.status === 'active' ? '' : '/' + n.status}] ${n.memory_key} (${n.source})`)
    console.log(`      ${n.content}`)
  }
  console.log(`ancleto: ${nodes.length} nodo(s)`)
}

async function memoryExport(flags) {
  const out = flagValue(flags, '--out')
  const dbPath = defaultMemoryDbPath()
  const opened = await openReadableMemory(dbPath)
  if (opened.state === 'no-db') {
    console.error(`ancleto: no hay memoria en este repo (${dbPath})`)
    process.exit(1)
  }
  if (opened.state === 'uninitialized') {
    console.error(`ancleto: base de memoria sin esquema inicializado (${dbPath})`)
    process.exit(1)
  }
  if (opened.state === 'unreadable') {
    console.error(`ancleto: no se pudo leer la base de memoria (${dbPath}): ${opened.error.message}`)
    process.exit(1)
  }
  const engine = opened.engine
  try {
    const nodes = engine.exportActive()
    const json = JSON.stringify(nodes, null, 2)
    if (out) {
      await writeFile(resolve(out), json + '\n')
      console.log(`ancleto: exportados ${nodes.length} nodo(s) a ${out}`)
    } else {
      console.log(json)
    }
  } finally {
    engine.close()
  }
}

async function memoryImport(flags) {
  const positional = flags.find((a) => !a.startsWith('-'))
  if (!positional) {
    console.error('ancleto: uso: ancleto memory import <archivo> [--dry-run] [--json]')
    process.exit(1)
  }
  const dryRun = flags.includes('--dry-run')
  const asJson = flags.includes('--json')
  const file = resolve(positional)
  if (!(await exists(file))) {
    console.error(`ancleto: no existe el archivo: ${file}`)
    process.exit(1)
  }
  let json
  try {
    json = JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''))
  } catch (err) {
    console.error(`ancleto: no se pudo parsear ${file} como JSON: ${err.message}`)
    process.exit(1)
  }
  if (dryRun) {
    await memoryImportDryRun(json, asJson)
    return
  }
  const dbPath = defaultMemoryDbPath()
  const projectDir = process.cwd()
  // Mismo contrato de error que el dry-run: un archivo invalido se reporta como
  // `import invalido` antes de abrir (y crear) la base, en lugar de escapar como
  // stack. `importNodes` valida antes de la transaccion (`engine.js:1336`), igual
  // que este pre-check.
  try {
    validateImportEntries(json)
  } catch (err) {
    console.error(`ancleto: import invalido: ${err.message}`)
    process.exitCode = 1
    return
  }
  const engine = createMemoryEngine(dbPath)
  try {
    const summary = engine.importNodes(json)
    console.log(`ancleto: import OK -> insertados:${summary.inserted} actualizados:${summary.updated} omitidos:${summary.skipped}`)
    if (summary.inserted + summary.updated > 0) {
      try {
        refreshWorkingContextOnWrite(engine, projectDir)
      } catch (err) {
        console.warn(`ancleto: no se pudo refrescar el working-context: ${err.message}`)
      }
    }
  } finally {
    engine.close()
  }
}

// Dry-run read-only de `memory import`: clasifica el archivo sin escribir ni
// abrir transaccion y sin refrescar el working-context. Si la base no existe no
// la crea: simula la clasificacion sobre un estado vacio con el MISMO simulador
// que `classifyImport`, de modo que los duplicados de una key en el archivo
// predicen el mismo `inserted`/`updated` que el import real.
async function memoryImportDryRun(json, asJson) {
  const dbPath = defaultMemoryDbPath()
  const opened = await openReadableMemory(dbPath)
  if (opened.state === 'unreadable') {
    console.error(`ancleto: no se pudo leer la base de memoria (${dbPath}): ${opened.error.message}`)
    process.exitCode = 1
    return
  }
  // Un archivo con esquema ausente es una base vacia legitima para el simulacro:
  // se clasifica sobre estado vacio sin migrar, conservando `databasePresent`.
  const databasePresent = opened.state !== 'no-db'
  let report
  if (opened.state === 'ok') {
    const engine = opened.engine
    try {
      report = engine.classifyImport(json)
    } catch (err) {
      console.error(`ancleto: import invalido: ${err.message}`)
      process.exitCode = 1
      return
    } finally {
      engine.close()
    }
  } else {
    try {
      validateImportEntries(json)
    } catch (err) {
      console.error(`ancleto: import invalido: ${err.message}`)
      process.exitCode = 1
      return
    }
    report = simulateImportClassification(json, () => ({ active: null, hasSuperseded: false }))
  }
  if (asJson) {
    console.log(JSON.stringify({
      dryRun: true,
      databasePresent,
      summary: report.summary,
      entries: report.entries
    }))
    return
  }
  const { summary, entries } = report
  console.log(`ancleto: import --dry-run -> nuevo:${summary.nuevo} identico:${summary.identico} divergente:${summary.divergente} tombstone:${summary.tombstone}`)
  for (const entry of entries) {
    if (entry.action === 'skip' && (entry.classification === 'divergente' || entry.classification === 'tombstone')) {
      console.log(`${entry.memory_key}: ${entry.classification} (skip)`)
    }
  }
}

// Unico literal de "sin base" del comando gc: la rama apply (guard de existencia,
// porque crear el engine crearia la DB) y la rama dry-run (via `openReadableMemory`
// -> `no-db`) emiten exactamente la misma salida.
function noMemoryMessage(dbPath) {
  return `ancleto: no hay memoria en este repo (${dbPath})`
}

async function memoryGc(flags) {
  const dryRun = flags.includes('--dry-run')
  const daysRaw = flagValue(flags, '--days')
  let days
  if (daysRaw !== null) {
    days = Number(daysRaw)
    if (!Number.isFinite(days) || days <= 0 || !Number.isInteger(days)) {
      console.error(`ancleto: --days invalido: ${daysRaw} (entero positivo)`)
      process.exit(1)
    }
  }
  const dbPath = defaultMemoryDbPath()
  // `--dry-run` es estrictamente read-only: abre con el helper compartido (sin
  // migrar ni crear la base) y solo reporta. La rama de purga conserva el engine
  // de escritura, que migra antes de tocar la DB: por eso el guard de existencia
  // vive solo ahi, y el dry-run resuelve `no-db` por el helper (caso alcanzable).
  let engine
  if (dryRun) {
    const opened = await openReadableMemory(dbPath)
    if (opened.state === 'no-db') {
      console.error(noMemoryMessage(dbPath))
      process.exit(0)
    }
    if (opened.state === 'uninitialized') {
      console.error(`ancleto: base de memoria sin esquema inicializado (${dbPath})`)
      process.exit(0)
    }
    if (opened.state === 'unreadable') {
      console.error(`ancleto: no se pudo leer la base de memoria (${dbPath}): ${opened.error.message}`)
      process.exit(1)
    }
    engine = opened.engine
  } else {
    if (!(await exists(dbPath))) {
      console.error(noMemoryMessage(dbPath))
      process.exit(0)
    }
    engine = createMemoryEngine(dbPath)
  }
  try {
    const result = engine.gcSuperseded({ dryRun, days })
    if (result.dryRun) {
      console.log(`ancleto: gc --dry-run (umbral ${result.days} dias) -> ${result.nodes} nodo(s), ~${result.estimated_bytes} bytes a liberar`)
    } else {
      console.log(`ancleto: gc (umbral ${result.days} dias) -> ${result.removed} nodo(s) purgados + VACUUM + REINDEX`)
      if (result.vacuumError) {
        console.error(`ancleto: advertencia: VACUUM/REINDEX falló: ${result.vacuumError}`)
      }
    }
  } catch (err) {
    // La rama apply conserva su contrato (el error sigue visible). El dry-run acota
    // el fallo de la consulta a un mensaje deterministico sin stack trace.
    if (!dryRun) throw err
    console.error(`ancleto: no se pudo completar gc --dry-run (${dbPath}): ${UNREADABLE_DETAIL}`)
    process.exitCode = 1
  } finally {
    // Cierre best-effort: un fallo de `close` no tapa el estado ya emitido.
    try { engine.close() } catch { /* ignore */ }
  }
}

// `flagValue` devuelve el token siguiente sin mirar si es otro flag. En los
// comandos con flags obligatorios, un valor vacio o que empieza con `--` cuenta
// como flag faltante (sin cambiar el helper global que usan otros comandos).
function requiredMemoryFlag(flags, flag) {
  const value = flagValue(flags, flag)
  return value && !value.startsWith('--') ? value : null
}

async function memorySnapshot(flags) {
  const out = requiredMemoryFlag(flags, '--out')
  if (!out) {
    console.error('ancleto: uso: ancleto memory snapshot --out <archivo.db> [--force] [--json]')
    process.exitCode = 1
    return
  }
  const dbPath = defaultMemoryDbPath()
  if (!(await exists(dbPath))) {
    console.error(`ancleto: no hay memoria en este repo (${dbPath})`)
    process.exitCode = 1
    return
  }
  let result
  try {
    result = snapshotDatabase(dbPath, resolve(out), { overwrite: flags.includes('--force') })
  } catch (err) {
    console.error(`ancleto: no se pudo crear el snapshot: ${err.message}`)
    process.exitCode = 1
    return
  }
  if (flags.includes('--json')) {
    console.log(JSON.stringify({ out: result.out, bytes: result.bytes }))
  } else {
    console.log(`ancleto: snapshot escrito en ${result.out} (${result.bytes} bytes)`)
  }
}

// Rechazo de la puerta de criticidad: exit 2 sin refrescar el bloque derivado.
// Con `--json` el objeto va a stdout; sin `--json`, stderr nombra cada clave.
function criticalGateExit(err, asJson) {
  const keys = Array.isArray(err.criticalAffected) ? err.criticalAffected : []
  if (asJson) {
    console.log(JSON.stringify({ error: 'critical-key-gate', criticalAffected: keys }))
  } else {
    console.error(`ancleto: rechazado por criticidad: ${keys.join(', ')}; usa --force-critical para autorizar la escritura`)
  }
  process.exitCode = 2
}

async function memoryMerge(flags) {
  const target = requiredMemoryFlag(flags, '--target')
  const sourcesRaw = requiredMemoryFlag(flags, '--sources')
  if (!target || !sourcesRaw) {
    console.error('ancleto: uso: ancleto memory merge --target <key> --sources <k1,k2,...> [--dry-run] [--force-critical] [--json]')
    process.exitCode = 1
    return
  }
  const sources = sourcesRaw.split(',').map((s) => s.trim()).filter(Boolean)
  if (sources.length === 0) {
    console.error('ancleto: uso: ancleto memory merge --target <key> --sources <k1,k2,...> [--dry-run] [--force-critical] [--json]')
    process.exitCode = 1
    return
  }
  const dryRun = flags.includes('--dry-run')
  // En dry-run el flag no tiene efecto: el engine nunca bloquea por criticidad.
  const forceCritical = !dryRun && flags.includes('--force-critical')
  const dbPath = defaultMemoryDbPath()
  if (!(await exists(dbPath))) {
    console.error(`ancleto: no hay memoria en este repo (${dbPath})`)
    process.exitCode = 1
    return
  }
  // La raiz se deriva una sola vez: alimenta el conjunto critico inyectado al
  // engine y el refresh del bloque derivado (`resolveMemoryProjectRoot`).
  const projectRoot = resolveMemoryProjectRoot(dbPath)
  // `createMemoryEngine` aplica `PRAGMA journal_mode=WAL` y migraciones al abrir;
  // un dry-run no debe escribir ni la base ni sus sidecars, asi que usa la
  // conexion read-only (su `merge` solo acepta `dryRun: true`), construida tras
  // el precheck de esquema.
  let engine
  if (dryRun) {
    const opened = await openReadableMemory(dbPath)
    if (opened.state === 'no-db') {
      console.error(`ancleto: no hay memoria en este repo (${dbPath})`)
      process.exitCode = 1
      return
    }
    if (opened.state === 'uninitialized') {
      console.error(`ancleto: base de memoria sin esquema inicializado (${dbPath})`)
      process.exitCode = 1
      return
    }
    if (opened.state === 'unreadable') {
      console.error(`ancleto: no se pudo leer la base de memoria (${dbPath}): ${opened.error.message}`)
      process.exitCode = 1
      return
    }
    engine = opened.engine
  } else {
    engine = createMemoryEngine(dbPath)
  }
  try {
    let result
    try {
      result = engine.merge({ target, sources, dryRun, criticalKeys: readCriticalMemoryKeys(projectRoot), forceCritical })
    } catch (err) {
      if (!dryRun && err.code === 'MEMORY_CRITICAL_KEY') {
        criticalGateExit(err, flags.includes('--json'))
        return
      }
      console.error(`ancleto: merge rechazado: ${err.message}`)
      process.exitCode = 1
      return
    }
    if (result.dryRun) {
      if (flags.includes('--json')) {
        console.log(JSON.stringify(result))
      } else {
        console.log(`ancleto: merge --dry-run -> target ${result.target}; sources ${result.sources.join(', ')}; ${result.superseded} nodo(s) a superseder`)
        if (result.criticalAffected.length > 0) {
          console.log(`  claves criticas afectadas: ${result.criticalAffected.join(', ')}`)
        }
      }
      return
    }
    // Mismo render que el refresh on-write de `import`; la raiz se deriva del
    // directorio de la DB, no de process.cwd() (aisla fixtures en tmpdir).
    try {
      refreshWorkingContextOnWrite(engine, projectRoot)
    } catch (err) {
      // El merge ya quedo commiteado en la base: no se revierte. Reportar exito
      // sobre un bloque derivado desactualizado seria mentir; salir != 0 y decir
      // exactamente que si se aplico, que quedo viejo y como regenerarlo.
      const ctxPath = workingContextPath(projectRoot)
      console.error(`ancleto: el merge SI se aplico en la base (${result.superseded} nodo(s) superseded hacia ${result.target}), pero el bloque derivado ${ctxPath} quedo desactualizado: ${err.message}`)
      console.error(`ancleto: regenera el bloque con: ancleto memory context --out ${ctxPath}`)
      process.exitCode = 1
      return
    }
    if (flags.includes('--json')) console.log(JSON.stringify(result))
    else console.log(`ancleto: merge OK -> ${result.superseded} nodo(s) superseded hacia ${result.target}`)
  } finally {
    engine.close()
  }
}

// `--dry-run` es el default (usa la conexion read-only); `--apply` es el unico
// camino que escribe. El refresco del bloque derivado replica el patron de
// `memory merge`: la raiz se deriva del directorio de la DB, no de process.cwd().
async function memoryConsolidate(flags) {
  const apply = flags.includes('--apply')
  if (apply && flags.includes('--dry-run')) {
    console.error('ancleto: uso: ancleto memory consolidate [--dry-run] [--apply] [--force-critical] [--json]')
    process.exitCode = 1
    return
  }
  const dryRun = !apply
  const asJson = flags.includes('--json')
  // En dry-run el flag no tiene efecto: el engine nunca bloquea por criticidad.
  const forceCritical = !dryRun && flags.includes('--force-critical')
  const dbPath = defaultMemoryDbPath()
  if (!(await exists(dbPath))) {
    console.error(`ancleto: no hay memoria en este repo (${dbPath})`)
    process.exitCode = 1
    return
  }
  // La raiz se deriva una sola vez: alimenta el conjunto critico inyectado al
  // engine y el refresh del bloque derivado (`resolveMemoryProjectRoot`).
  const projectRoot = resolveMemoryProjectRoot(dbPath)
  const engine = dryRun ? createReadonlyMemoryEngine(dbPath) : createMemoryEngine(dbPath)
  try {
    let result
    try {
      result = engine.consolidate({ dryRun, criticalKeys: readCriticalMemoryKeys(projectRoot), forceCritical })
    } catch (err) {
      if (!dryRun && err.code === 'MEMORY_CRITICAL_KEY') {
        criticalGateExit(err, asJson)
        return
      }
      console.error(`ancleto: consolidate rechazado: ${err.message}`)
      process.exitCode = 1
      return
    }
    if (!dryRun) {
      try {
        refreshWorkingContextOnWrite(engine, projectRoot)
      } catch (err) {
        const ctxPath = workingContextPath(projectRoot)
        console.error(`ancleto: la consolidacion SI se aplico en la base (${result.superseded.length} nodo(s) superseded), pero el bloque derivado ${ctxPath} quedo desactualizado: ${err.message}`)
        console.error(`ancleto: regenera el bloque con: ancleto memory context --out ${ctxPath}`)
        process.exitCode = 1
        return
      }
    }
    if (asJson) {
      console.log(JSON.stringify(result))
      return
    }
    const action = dryRun ? 'a superseder' : 'superseded'
    console.log(`ancleto: consolidate ${dryRun ? '--dry-run' : 'OK'} -> ${result.exactGroups.length} grupo(s) exacto(s), ${result.superseded.length} nodo(s) ${action}`)
    for (const group of result.exactGroups) {
      console.log(`  ${group.type}: ${group.canonical} <- ${group.superseded.join(', ')} (${group.refs} refs)`)
    }
    if (result.nearDuplicates.length > 0) {
      console.log('  near-duplicates:')
      for (const pair of result.nearDuplicates) {
        console.log(`    ${pair.a} ~ ${pair.b} (${pair.score})`)
      }
    }
    if (result.criticalAffected.length > 0) {
      console.log(`  claves criticas afectadas: ${result.criticalAffected.join(', ')}`)
    }
  } finally {
    engine.close()
  }
}

const CURATE_FLAGS = new Set(['--json', '--strict'])

function curateFailure(asJson, reason) {
  if (asJson) {
    console.log(JSON.stringify({ status: 'error', reason, brokenRefs: null, unverifiable: null, exactDuplicates: null }))
  } else {
    console.error(`ancleto: no se pudo leer la memoria: ${reason}`)
  }
  process.exitCode = 1
}

// Curaduria read-only: abre exclusivamente con `readonly: true` y `migrate: false`
// (sin migraciones, sin pragmas mutantes, sin snapshot). Advisory por defecto;
// `--strict` convierte hallazgos en exit != 0. `no-db` nunca es un reporte limpio.
async function memoryCurateCmd(flags) {
  const unknown = flags.filter((flag) => !CURATE_FLAGS.has(flag))
  if (unknown.length > 0) {
    console.error(`ancleto: flag desconocido: ${unknown[0]}`)
    console.error('ancleto: uso: ancleto memory curate [--json] [--strict]')
    process.exitCode = 1
    return
  }
  const asJson = flags.includes('--json')
  const strict = flags.includes('--strict')
  const dbPath = defaultMemoryDbPath()
  const opened = await openReadableMemory(dbPath)
  if (opened.state === 'no-db') {
    if (asJson) {
      console.log(JSON.stringify({ status: 'no-db', brokenRefs: null, unverifiable: null, exactDuplicates: null }))
    } else {
      console.error(`ancleto: no hay memoria en este repo (${dbPath})`)
    }
    process.exitCode = 1
    return
  }
  if (opened.state === 'uninitialized') {
    curateFailure(asJson, SCHEMA_UNINITIALIZED_DETAIL)
    return
  }
  if (opened.state === 'unreadable') {
    curateFailure(asJson, `base ilegible (${dbPath}): ${opened.error.message}`)
    return
  }
  const engine = opened.engine
  let report
  try {
    report = curateMemory(engine, { projectRoot: resolveMemoryProjectRoot(dbPath) })
  } catch (err) {
    curateFailure(asJson, err.message)
    return
  } finally {
    engine.close()
  }
  if (asJson) {
    console.log(JSON.stringify(report))
  } else {
    console.log(`ancleto: curate -> ${report.brokenRefs.length} ref(s) rota(s), ${report.unverifiable.length} no verificable(s), ${report.exactDuplicates.length} grupo(s) exacto(s)`)
    for (const item of report.brokenRefs) {
      console.log(`  [rota] ${item.memory_key} -> ${item.ref} (${item.reason})`)
    }
    for (const item of report.unverifiable) {
      console.log(`  [no verificable] ${item.memory_key} -> ${item.ref}`)
    }
    for (const group of report.exactDuplicates) {
      console.log(`  [duplicado exacto] ${group.canonical} <- ${group.superseded.join(', ')}`)
    }
  }
  // Advisory por defecto: solo `--strict` convierte los hallazgos en falla.
  // `unverifiable` no afecta el codigo de salida en ningun modo.
  if (strict && (report.brokenRefs.length > 0 || report.exactDuplicates.length > 0)) {
    process.exitCode = 1
  }
}

const REPAIR_REFS_BOOL_FLAGS = new Set(['--apply', '--force-critical', '--json'])

// `--memory-key` consume el token siguiente (su valor); el resto son booleanas.
// Una flag desconocida se rechaza como en `curate`, sin inventar un `--strict`.
function firstUnknownRepairRefsFlag(flags) {
  for (let i = 0; i < flags.length; i++) {
    if (flags[i] === '--memory-key') {
      i += 1
      continue
    }
    if (!REPAIR_REFS_BOOL_FLAGS.has(flags[i])) return flags[i]
  }
  return null
}

function repairRefsUsage() {
  console.error('ancleto: uso: ancleto memory repair refs --memory-key <key> [--apply] [--force-critical] [--json]')
}

// Dry-run por defecto con la conexion read-only (sin migraciones ni escrituras);
// `--apply` es la unica via de escritura y refresca el bloque derivado con la
// misma guarda que import/merge/consolidate.
async function memoryRepairRefs(flags) {
  const unknown = firstUnknownRepairRefsFlag(flags)
  if (unknown) {
    console.error(`ancleto: flag desconocido: ${unknown}`)
    repairRefsUsage()
    process.exitCode = 1
    return
  }
  const memoryKey = requiredMemoryFlag(flags, '--memory-key')
  if (!memoryKey) {
    repairRefsUsage()
    process.exitCode = 1
    return
  }
  const asJson = flags.includes('--json')
  const apply = flags.includes('--apply')
  const dryRun = !apply
  // En dry-run el flag no tiene efecto: el engine nunca bloquea por criticidad.
  const forceCritical = apply && flags.includes('--force-critical')
  const dbPath = defaultMemoryDbPath()
  // El conjunto critico se resuelve antes del engine: toda salida JSON, incluidas
  // las de rechazo, reporta la pertenencia real de la key y no un `critical:false`
  // fijo. No depende de que la base exista.
  const projectRoot = resolveMemoryProjectRoot(dbPath)
  const criticalKeys = readCriticalMemoryKeys(projectRoot)
  const critical = criticalKeys.includes(memoryKey)
  // `remaining` solo tiene sentido en un plan resuelto (ok/no-op): en `no-db` y
  // `error` se omite para no afirmar cero refs cuando el nodo conserva las suyas.
  const empty = { memory_key: memoryKey, dry_run: dryRun, applied: false, critical, removed: [] }
  if (!(await exists(dbPath))) {
    if (asJson) console.log(JSON.stringify({ status: 'no-db', ...empty }))
    else console.error(`ancleto: no hay memoria en este repo (${dbPath})`)
    process.exitCode = 1
    return
  }
  let engine
  if (dryRun) {
    const opened = await openReadableMemory(dbPath)
    if (opened.state === 'no-db') {
      if (asJson) console.log(JSON.stringify({ status: 'no-db', ...empty }))
      else console.error(`ancleto: no hay memoria en este repo (${dbPath})`)
      process.exitCode = 1
      return
    }
    if (opened.state === 'uninitialized') {
      if (asJson) console.log(JSON.stringify({ status: 'error', ...empty, reason: SCHEMA_UNINITIALIZED_DETAIL }))
      else console.error(`ancleto: base de memoria sin esquema inicializado (${dbPath})`)
      process.exitCode = 1
      return
    }
    if (opened.state === 'unreadable') {
      const reason = `base ilegible (${dbPath}): ${opened.error.message}`
      if (asJson) console.log(JSON.stringify({ status: 'error', ...empty, reason }))
      else console.error(`ancleto: no se pudo leer la base de memoria (${dbPath}): ${opened.error.message}`)
      process.exitCode = 1
      return
    }
    engine = opened.engine
  } else {
    engine = createMemoryEngine(dbPath)
  }
  try {
    let result
    try {
      result = engine.repairRefs({
        memoryKey,
        dryRun,
        projectRoot,
        criticalKeys,
        forceCritical
      })
    } catch (err) {
      if (apply && err.code === 'MEMORY_CRITICAL_KEY') {
        criticalGateExit(err, asJson)
        return
      }
      if (asJson) console.log(JSON.stringify({ status: 'error', ...empty, reason: err.message }))
      console.error(`ancleto: repair refs rechazado: ${err.message}`)
      process.exitCode = 1
      return
    }
    // Un no-op no escribio nada: refrescar el bloque derivado seria una escritura
    // que el contrato no autoriza.
    if (result.applied) {
      try {
        refreshWorkingContextOnWrite(engine, projectRoot)
      } catch (err) {
        const ctxPath = workingContextPath(projectRoot)
        console.error(`ancleto: la reparacion SI se aplico en la base (${result.removed.length} ref(s) removidas de ${result.memory_key}), pero el bloque derivado ${ctxPath} quedo desactualizado: ${err.message}`)
        console.error(`ancleto: regenera el bloque con: ancleto memory context --out ${ctxPath}`)
        process.exitCode = 1
        return
      }
    }
    if (asJson) {
      console.log(JSON.stringify(result))
      return
    }
    if (result.status === 'no-op') {
      console.log(`ancleto: repair refs -> sin cambios (0 refs removibles en ${result.memory_key})`)
      return
    }
    const action = result.dry_run ? 'a remover' : 'removida(s)'
    console.log(`ancleto: repair refs ${result.dry_run ? '--dry-run' : 'OK'} -> ${result.removed.length} ref(s) ${action}; ${result.remaining} conservada(s)`)
    for (const item of result.removed) console.log(`  [${item.kind}] ${item.ref} (${item.reason})`)
    if (result.critical) console.log('  clave critica: requiere --force-critical para aplicar')
  } finally {
    engine.close()
  }
}

async function memoryRepairCmd(args) {
  const [action, ...flags] = args
  if (action !== 'refs') {
    console.error(`ancleto: subcomando de memory repair desconocido: ${action || '(ninguno)'}`)
    for (const line of MEMORY_USAGE) console.error(`ancleto: uso: ${line}`)
    process.exitCode = 1
    return
  }
  await memoryRepairRefs(flags)
}

function memorySearchUsage() {
  console.error('ancleto: uso: ancleto memory search [consulta] [--query <texto>] [--type <rule|decision>] [--limit <n>] [--expand] [--keys <k1,k2,...>] [--required <k1,k2,...>] [--json]')
}

function splitMemoryList(raw) {
  return raw.split(',').map((s) => s.trim()).filter(Boolean)
}

function parseMemorySearchFlags(flags) {
  const valueFlags = new Set(['--query', '--type', '--limit', '--keys', '--required'])
  const positionals = []
  for (let i = 0; i < flags.length; i++) {
    const arg = flags[i]
    if (valueFlags.has(arg)) {
      if (i + 1 >= flags.length || flags[i + 1].startsWith('--')) return { error: `falta valor para ${arg}` }
      i++
      continue
    }
    if (arg === '--expand' || arg === '--json') continue
    if (arg.startsWith('--')) return { error: `flag desconocido: ${arg}` }
    positionals.push(arg)
  }
  const queryRaw = requiredMemoryFlag(flags, '--query')
  const query = queryRaw !== null ? queryRaw : positionals[0]
  const keysRaw = requiredMemoryFlag(flags, '--keys')
  const requiredRaw = requiredMemoryFlag(flags, '--required')
  return {
    query,
    type: requiredMemoryFlag(flags, '--type') || undefined,
    limit: requiredMemoryFlag(flags, '--limit') || undefined,
    expand: flags.includes('--expand'),
    keys: keysRaw !== null ? splitMemoryList(keysRaw) : undefined,
    required: requiredRaw !== null ? splitMemoryList(requiredRaw) : undefined,
    asJson: flags.includes('--json')
  }
}

async function memorySearch(flags) {
  const parsed = parseMemorySearchFlags(flags)
  if (parsed.error) {
    console.error(`ancleto: ${parsed.error}`)
    memorySearchUsage()
    process.exitCode = 1
    return
  }
  const dbPath = defaultMemoryDbPath()
  const opened = await openReadableMemory(dbPath)
  if (opened.state === 'no-db') {
    console.error(`ancleto: no hay memoria en este repo (${dbPath})`)
    process.exitCode = 1
    return
  }
  if (opened.state === 'uninitialized') {
    console.error(`ancleto: base de memoria sin esquema inicializado (${dbPath})`)
    process.exitCode = 1
    return
  }
  if (opened.state === 'unreadable') {
    console.error(`ancleto: no se pudo leer la base de memoria (${dbPath}): ${opened.error.message}`)
    process.exitCode = 1
    return
  }
  const engine = opened.engine
  let results
  try {
    results = engine.searchMemory({
      query: parsed.query,
      type: parsed.type,
      limit: parsed.limit,
      expand: parsed.expand,
      keys: parsed.keys,
      required: parsed.required
    })
  } catch (err) {
    console.error(`ancleto: ${err.message}`)
    process.exitCode = 1
    return
  } finally {
    engine.close()
  }
  if (parsed.asJson) {
    console.log(JSON.stringify(results, null, 2))
    return
  }
  for (const node of results) {
    const body = node.content ?? node.preview
    const truncated = node.content === undefined && node.content_truncated
    const suffix = truncated ? ' [truncado; usar --expand para ver el contenido completo]' : ''
    console.log(`- [${node.type}/${node.scope}] ${node.memory_key}: ${body}${suffix}`)
  }
}

function memoryRecordUsage() {
  console.error('ancleto: uso: ancleto memory record <memory_key> --type <rule|decision> --content <texto> [--justification <texto>] [--scope project|feature|task] [--json]')
}

function parseMemoryRecordFlags(flags) {
  const valueFlags = new Set(['--type', '--content', '--justification', '--scope'])
  const positionals = []
  for (let i = 0; i < flags.length; i++) {
    const arg = flags[i]
    if (valueFlags.has(arg)) {
      if (i + 1 >= flags.length || flags[i + 1].startsWith('--')) return { error: `falta valor para ${arg}` }
      i++
      continue
    }
    if (arg === '--json') continue
    if (arg.startsWith('--')) return { error: `flag desconocido: ${arg}` }
    positionals.push(arg)
  }
  return {
    memoryKey: positionals[0],
    type: requiredMemoryFlag(flags, '--type'),
    content: requiredMemoryFlag(flags, '--content'),
    justification: requiredMemoryFlag(flags, '--justification') || '',
    scope: requiredMemoryFlag(flags, '--scope') || 'project',
    asJson: flags.includes('--json')
  }
}

async function memoryRecord(flags) {
  const parsed = parseMemoryRecordFlags(flags)
  if (parsed.error) {
    console.error(`ancleto: ${parsed.error}`)
    memoryRecordUsage()
    process.exitCode = 1
    return
  }
  if (!parsed.memoryKey) {
    console.error('ancleto: falta memory_key')
    memoryRecordUsage()
    process.exitCode = 1
    return
  }
  if (parsed.type !== 'rule' && parsed.type !== 'decision') {
    console.error(`ancleto: --type faltante o invalido: ${parsed.type || '(ninguno)'} (rule|decision)`)
    memoryRecordUsage()
    process.exitCode = 1
    return
  }
  if (parsed.content === null) {
    console.error('ancleto: falta --content')
    memoryRecordUsage()
    process.exitCode = 1
    return
  }
  if (!['project', 'feature', 'task'].includes(parsed.scope)) {
    console.error(`ancleto: --scope invalido: ${parsed.scope} (project|feature|task)`)
    memoryRecordUsage()
    process.exitCode = 1
    return
  }
  const dbPath = defaultMemoryDbPath()
  const projectRoot = resolveMemoryProjectRoot(dbPath)
  const engine = createMemoryEngine(dbPath)
  let result
  try {
    result = engine.recordNode(
      {
        memory_key: parsed.memoryKey,
        type: parsed.type,
        content: parsed.content,
        justification: parsed.justification,
        scope: parsed.scope
      },
      { source: 'cli:record', projectRoot: projectRoot || process.cwd() }
    )
    if (projectRoot && shouldRefreshWorkingContext(result)) {
      try {
        refreshWorkingContextOnWrite(engine, projectRoot)
      } catch (err) {
        console.warn(`ancleto: no se pudo refrescar el working-context: ${err.message}`)
      }
    }
  } catch (err) {
    console.error(`ancleto: ${err.message}`)
    process.exitCode = 1
    return
  } finally {
    engine.close()
  }
  if (parsed.asJson) {
    console.log(JSON.stringify(result, null, 2))
    return
  }
  console.log(`ancleto: ${parsed.type} ${parsed.memoryKey} registrada (scope ${parsed.scope})`)
}

export async function memoryCmd(args) {
  const [sub, ...flags] = args
  if (sub === 'context') {
    await memoryContext(flags)
    return
  }
  if (sub === 'list') {
    await memoryListCmd(flags)
    return
  }
  if (sub === 'doctor') {
    await memoryDoctorCmd(flags)
    return
  }
  if (sub === 'export') {
    await memoryExport(flags)
    return
  }
  if (sub === 'import') {
    await memoryImport(flags)
    return
  }
  if (sub === 'gc') {
    await memoryGc(flags)
    return
  }
  if (sub === 'snapshot') {
    await memorySnapshot(flags)
    return
  }
  if (sub === 'merge') {
    await memoryMerge(flags)
    return
  }
  if (sub === 'consolidate') {
    await memoryConsolidate(flags)
    return
  }
  if (sub === 'curate') {
    await memoryCurateCmd(flags)
    return
  }
  if (sub === 'status') {
    await memoryStatusCmd(flags)
    return
  }
  if (sub === 'repair') {
    await memoryRepairCmd(flags)
    return
  }
  if (sub === 'search') {
    await memorySearch(flags)
    return
  }
  if (sub === 'record') {
    await memoryRecord(flags)
    return
  }
  console.error(`ancleto: subcomando de memory desconocido: ${sub || '(ninguno)'}`)
  for (const line of MEMORY_USAGE) console.error(`ancleto: uso: ${line}`)
  process.exit(1)
}
