import { copyFileSync, existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export const TELEMETRY_SCHEMA_VERSION = 1

const DAY_MS = 24 * 60 * 60 * 1000

export class TelemetryError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'TelemetryError'
    this.code = code
  }
}

export function resolveOpencodeDbPath({ env = process.env, home = homedir() } = {}) {
  return env.ANCLETO_OPENCODE_DB || join(home, '.local', 'share', 'opencode', 'opencode.db')
}

const SCHEMA_TABLES = {
  v2: {
    session: { table: 'session_v2', columns: ['id', 'parent_id', 'title', 'directory', 'time_created', 'time_updated'] },
    message: { table: 'session_message', columns: ['id', 'session_id', 'data'] },
    part: { table: 'session_part', columns: ['id', 'session_id', 'data', 'time_created'] }
  },
  legacy: {
    session: { table: 'session', columns: ['id', 'parent_id', 'title', 'directory', 'time_created', 'time_updated'] },
    message: { table: 'message', columns: ['id', 'session_id', 'data'] },
    part: { table: 'part', columns: ['id', 'session_id', 'data', 'time_created'] }
  }
}

function tableNames(db) {
  const rows = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()
  return new Set(rows.map((row) => String(row.name)))
}

function tableColumns(db, table) {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all()
  return new Set(rows.map((row) => String(row.name)))
}

export function detectTelemetrySchema(db) {
  const names = tableNames(db)
  let selected = null
  for (const candidate of ['v2', 'legacy']) {
    const tables = Object.values(SCHEMA_TABLES[candidate]).map((entry) => entry.table)
    if (tables.every((table) => names.has(table))) {
      selected = candidate
      break
    }
  }
  if (!selected) {
    const missing = (candidate) => Object.values(SCHEMA_TABLES[candidate])
      .map((entry) => entry.table)
      .filter((table) => !names.has(table))
    throw new TelemetryError(
      'SCHEMA_UNSUPPORTED',
      `esquema no soportado: faltan tablas v2 (${missing('v2').join(', ')}) y legacy (${missing('legacy').join(', ')})`
    )
  }
  const spec = SCHEMA_TABLES[selected]
  for (const entry of Object.values(spec)) {
    const columns = tableColumns(db, entry.table)
    for (const column of entry.columns) {
      if (!columns.has(column)) {
        throw new TelemetryError('SCHEMA_INVALID', `la tabla ${entry.table} no tiene la columna requerida ${column}`)
      }
    }
  }
  return { schema: selected, tables: spec }
}

function openCopiedDatabase(dbPath, { prefix = 'ancleto-telemetry-', label = 'base de opencode', busyTimeoutMs = null } = {}) {
  if (!dbPath || !existsSync(dbPath)) {
    throw new TelemetryError('DB_NOT_FOUND', `no se encontro la ${label} en ${dbPath}`)
  }
  let tempDir = null
  let db = null
  const close = () => {
    if (db) {
      try { db.close() } catch { /* la base copiada ya puede estar cerrada */ }
      db = null
    }
    if (tempDir) {
      try { rmSync(tempDir, { recursive: true, force: true }) } catch { /* limpieza best-effort */ }
      tempDir = null
    }
  }
  try {
    tempDir = mkdtempSync(join(tmpdir(), prefix))
    const copyPath = join(tempDir, basename(dbPath))
    copyFileSync(dbPath, copyPath)
    for (const suffix of ['-wal', '-shm']) {
      const source = `${dbPath}${suffix}`
      if (existsSync(source)) copyFileSync(source, `${copyPath}${suffix}`)
    }
    db = new DatabaseSync(copyPath, { readOnly: true })
    db.exec('PRAGMA query_only = ON')
    if (busyTimeoutMs !== null) db.exec(`PRAGMA busy_timeout = ${Number(busyTimeoutMs)}`)
    return { db, close }
  } catch (error) {
    close()
    if (error instanceof TelemetryError) throw error
    throw new TelemetryError('SQLITE_ERROR', `no se pudo abrir la ${label}: ${error?.message || error}`)
  }
}

function parseData(raw, table, id) {
  if (typeof raw !== 'string') {
    throw new TelemetryError('SCHEMA_INVALID', `data invalido en ${table} (id ${id}): se esperaba JSON`)
  }
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new TelemetryError('SCHEMA_INVALID', `data JSON invalido en ${table} (id ${id})`)
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new TelemetryError('SCHEMA_INVALID', `data no estructural en ${table} (id ${id})`)
  }
  return parsed
}

function toNumber(value) {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

function round4(value) {
  return Math.round(value * 10000) / 10000
}

function tokensFromMessage(data) {
  const tokens = data.tokens && typeof data.tokens === 'object' ? data.tokens : {}
  const cache = tokens.cache && typeof tokens.cache === 'object' ? tokens.cache : {}
  return {
    input: toNumber(tokens.input ?? data.tokens_input),
    output: toNumber(tokens.output ?? data.tokens_output),
    reasoning: toNumber(tokens.reasoning ?? data.tokens_reasoning),
    cacheRead: toNumber(cache.read ?? data.tokens_cache_read),
    cacheWrite: toNumber(cache.write ?? data.tokens_cache_write)
  }
}

function hasCacheWriteData(data) {
  const tokens = data.tokens && typeof data.tokens === 'object' ? data.tokens : {}
  const cache = tokens.cache && typeof tokens.cache === 'object' ? tokens.cache : {}
  const value = cache.write ?? data.tokens_cache_write
  return value !== undefined && value !== null
}

function modelFromMessage(data) {
  const nested = data.model && typeof data.model === 'object' ? data.model : {}
  const provider = data.providerID ?? data.provider_id ?? nested.providerID ?? nested.provider
  const rawModel = typeof data.model === 'string'
    ? data.model
    : data.modelID ?? data.model_id ?? nested.id
  if (!rawModel) return null
  const model = String(rawModel)
  if (model.includes('/')) return model
  return provider ? `${provider}/${model}` : model
}

function toolOutcome(data) {
  const state = data.state && typeof data.state === 'object' ? data.state : null
  const status = state && typeof state.status === 'string' ? state.status : null
  const exit = state && state.metadata ? state.metadata.exit : undefined
  const failedExit = exit !== undefined && exit !== null && toNumber(exit) !== 0
  if (status === 'error') return 'failed'
  if (status === 'completed') return failedExit ? 'failed' : 'succeeded'
  if (status !== null) return 'unfinished'
  return failedExit ? 'failed' : 'unfinished'
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0
  const index = Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)
  return sorted[Math.min(sorted.length - 1, index)]
}

function emptyMetrics() {
  return {
    sessions: { root: 0, child: 0 },
    assistantTurns: 0,
    toolCalls: 0,
    tokens: { input: 0, cacheRead: 0, output: 0, reasoning: 0 },
    costUsd: 0,
    durations: [],
    models: new Set()
  }
}

function addMessageToMetrics(metrics, tokens, cost, model) {
  metrics.tokens.input += tokens.input
  metrics.tokens.output += tokens.output
  metrics.tokens.reasoning += tokens.reasoning
  metrics.tokens.cacheRead += tokens.cacheRead
  metrics.costUsd += toNumber(cost)
  if (model) metrics.models.add(model)
}

function finalizeMetrics(metrics) {
  const durations = [...metrics.durations].sort((a, b) => a - b)
  const cacheDenominator = metrics.tokens.input + metrics.tokens.cacheRead
  return {
    sessions: { root: metrics.sessions.root, child: metrics.sessions.child },
    assistantTurns: metrics.assistantTurns,
    toolCalls: metrics.toolCalls,
    tokens: {
      input: metrics.tokens.input,
      cacheRead: metrics.tokens.cacheRead,
      output: metrics.tokens.output,
      reasoning: metrics.tokens.reasoning
    },
    costUsd: round4(metrics.costUsd),
    durationMs: {
      p50: percentile(durations, 50),
      p90: percentile(durations, 90)
    },
    cacheHitRate: cacheDenominator > 0 ? round4(metrics.tokens.cacheRead / cacheDenominator) : 0
  }
}

function compareCodePoint(a, b) {
  if (a === b) return 0
  return a < b ? -1 : 1
}

function normalizeProject(directory) {
  if (directory === null || directory === undefined) return '(sin proyecto)'
  const text = String(directory)
  if (!text.trim()) return '(sin proyecto)'
  return text.replace(/\\/g, '/')
}

function readChangeSlugs(dir) {
  const slugs = new Set()
  if (!dir || dir === '(sin proyecto)') return slugs
  const changesDir = join(dir, 'aspec', 'changes')
  let entries
  try {
    entries = readdirSync(changesDir, { withFileTypes: true })
  } catch {
    return slugs
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    if (entry.name === 'archive') {
      try {
        for (const archived of readdirSync(join(changesDir, 'archive'), { withFileTypes: true })) {
          if (!archived.isDirectory()) continue
          const match = /^\d{4}-\d{2}-\d{2}-(.+)$/.exec(archived.name)
          slugs.add(match ? match[1] : archived.name)
        }
      } catch { /* archive ausente o ilegible */ }
    } else {
      slugs.add(entry.name)
    }
  }
  return slugs
}

function attributeChange(title, knownSlugs) {
  if (typeof title !== 'string' || !title || knownSlugs.length === 0) return null
  const matches = knownSlugs.filter((slug) => title.includes(slug))
  if (matches.length === 0) return null
  matches.sort((a, b) => (b.length - a.length) || compareCodePoint(a, b))
  return matches[0]
}

function emptyMemory(status, error = null) {
  const memory = {
    status,
    active: 0,
    superseded: 0,
    rules: { active: 0, superseded: 0 },
    decisions: { active: 0, superseded: 0 },
    pruneCandidates: []
  }
  if (status === 'error') memory.error = error || 'error al leer la base de memoria'
  return memory
}

function parseTimestamp(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN
  if (typeof value !== 'string' || !value.trim()) return NaN
  const parsed = Date.parse(value)
  if (Number.isFinite(parsed)) return parsed
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : NaN
}

function readMemoryTelemetry({ cwd, now, pruneDays }) {
  const memoryPath = join(cwd, '.ancleto', 'memory.db')
  if (!existsSync(memoryPath)) return emptyMemory('not-configured')
  let handle = null
  try {
    handle = openCopiedDatabase(memoryPath, {
      prefix: 'ancleto-telemetry-memory-',
      label: 'base de memoria',
      busyTimeoutMs: 5000
    })
    const db = handle.db
    if (!tableNames(db).has('memory_nodes')) return emptyMemory('not-configured')
    const rows = db.prepare('SELECT rowid AS rid, memory_key, type, status, content, created_at FROM memory_nodes').all()
    const active = rows.filter((row) => row.status === 'active')
    const superseded = rows.filter((row) => row.status === 'superseded')
    const rules = {
      active: active.filter((row) => row.type === 'rule').length,
      superseded: superseded.filter((row) => row.type === 'rule').length
    }
    const decisions = {
      active: active.filter((row) => row.type === 'decision').length,
      superseded: superseded.filter((row) => row.type === 'decision').length
    }
    const cutoff = now - pruneDays * DAY_MS
    const pruneCandidates = []
    for (const row of active) {
      if (row.type !== 'rule') continue
      const createdAtMs = parseTimestamp(row.created_at)
      if (!Number.isFinite(createdAtMs) || createdAtMs >= cutoff) continue
      const content = typeof row.content === 'string' ? row.content : ''
      if (/^\s*refs:/im.test(content)) continue
      const key = String(row.memory_key)
      const cited = active.some((other) => (
        String(other.rid) !== String(row.rid) &&
        typeof other.content === 'string' &&
        other.content.includes(key)
      ))
      if (cited) continue
      pruneCandidates.push({
        memory_key: key,
        type: 'rule',
        createdAt: Number.isFinite(Date.parse(row.created_at))
          ? new Date(Date.parse(row.created_at)).toISOString()
          : String(row.created_at),
        reason: 'sin-citas'
      })
    }
    pruneCandidates.sort((a, b) => compareCodePoint(a.memory_key, b.memory_key))
    return {
      status: 'ok',
      active: active.length,
      superseded: superseded.length,
      rules,
      decisions,
      pruneCandidates
    }
  } catch (error) {
    return emptyMemory('error', error?.message || String(error))
  } finally {
    if (handle) handle.close()
  }
}

export function collectTelemetry({
  dbPath = resolveOpencodeDbPath(),
  sinceDays = 90,
  pruneDays = 30,
  now = Date.now(),
  cwd = process.cwd()
} = {}) {
  const handle = openCopiedDatabase(dbPath)
  try {
    const { schema, tables } = detectTelemetrySchema(handle.db)
    const threshold = now - sinceDays * DAY_MS
    const sessionRows = handle.db.prepare(
      `SELECT id, parent_id, title, directory, time_created, time_updated FROM ${tables.session.table} WHERE time_created >= ?`
    ).all(threshold)
    const messageRows = handle.db.prepare(
      `SELECT m.id AS id, m.session_id AS session_id, m.data AS data
       FROM ${tables.message.table} m
       JOIN ${tables.session.table} s ON s.id = m.session_id
       WHERE s.time_created >= ?`
    ).all(threshold)
    const partRows = handle.db.prepare(
      `SELECT p.id AS id, p.session_id AS session_id, p.data AS data
       FROM ${tables.part.table} p
       JOIN ${tables.session.table} s ON s.id = p.session_id
       WHERE s.time_created >= ?`
    ).all(threshold)

    const messagesBySession = new Map()
    for (const row of messageRows) {
      const sessionId = String(row.session_id)
      if (!messagesBySession.has(sessionId)) messagesBySession.set(sessionId, [])
      messagesBySession.get(sessionId).push(parseData(row.data, tables.message.table, row.id))
    }
    const partsBySession = new Map()
    for (const row of partRows) {
      const sessionId = String(row.session_id)
      if (!partsBySession.has(sessionId)) partsBySession.set(sessionId, [])
      partsBySession.get(sessionId).push(parseData(row.data, tables.part.table, row.id))
    }

    const cwdSlugs = readChangeSlugs(cwd)
    const projectSlugs = new Map()
    const projectAcc = new Map()
    const totalsAcc = emptyMetrics()
    const activeDays = new Set()
    let prompts = 0
    let toolFailed = 0
    let toolSucceeded = 0
    let toolUnfinished = 0
    let cacheWriteTotal = 0
    let hasCacheWrite = false

    for (const session of sessionRows) {
      const sessionId = String(session.id)
      const project = normalizeProject(session.directory)
      if (!projectSlugs.has(project)) {
        const merged = new Set([...readChangeSlugs(project === '(sin proyecto)' ? null : project), ...cwdSlugs])
        projectSlugs.set(project, [...merged])
      }
      const knownSlugs = projectSlugs.get(project)
      const change = attributeChange(session.title, knownSlugs)

      if (!projectAcc.has(project)) {
        projectAcc.set(project, {
          metrics: emptyMetrics(),
          changes: new Map(),
          unattributed: { sessions: 0, assistantTurns: 0, costUsd: 0 }
        })
      }
      const projectEntry = projectAcc.get(project)
      if (!projectEntry.changes.has(change)) {
        if (change) projectEntry.changes.set(change, emptyMetrics())
      }

      const sessionMetrics = emptyMetrics()
      const isChild = session.parent_id !== null && session.parent_id !== undefined && session.parent_id !== ''
      if (isChild) sessionMetrics.sessions.child += 1
      else sessionMetrics.sessions.root += 1

      const messages = messagesBySession.get(sessionId) || []
      for (const data of messages) {
        if (data.role === 'user') prompts += 1
        if (data.role !== 'assistant') continue
        sessionMetrics.assistantTurns += 1
        const tokens = tokensFromMessage(data)
        if (hasCacheWriteData(data)) hasCacheWrite = true
        cacheWriteTotal += tokens.cacheWrite
        addMessageToMetrics(sessionMetrics, tokens, data.cost, modelFromMessage(data))
      }
      const parts = partsBySession.get(sessionId) || []
      for (const data of parts) {
        if (data.type !== 'tool') continue
        sessionMetrics.toolCalls += 1
        const outcome = toolOutcome(data)
        if (outcome === 'succeeded') toolSucceeded += 1
        else if (outcome === 'failed') toolFailed += 1
        else toolUnfinished += 1
      }

      const timeCreated = toNumber(session.time_created)
      const timeUpdated = toNumber(session.time_updated)
      if (timeCreated > 0) activeDays.add(new Date(timeCreated).toISOString().slice(0, 10))
      if (timeUpdated > 0) activeDays.add(new Date(timeUpdated).toISOString().slice(0, 10))
      if (sessionMetrics.assistantTurns > 0) {
        const duration = Math.max(0, timeUpdated - timeCreated)
        sessionMetrics.durations.push(duration)
      }

      for (const target of [totalsAcc, projectEntry.metrics]) {
        target.sessions.root += sessionMetrics.sessions.root
        target.sessions.child += sessionMetrics.sessions.child
        target.assistantTurns += sessionMetrics.assistantTurns
        target.toolCalls += sessionMetrics.toolCalls
        target.tokens.input += sessionMetrics.tokens.input
        target.tokens.cacheRead += sessionMetrics.tokens.cacheRead
        target.tokens.output += sessionMetrics.tokens.output
        target.tokens.reasoning += sessionMetrics.tokens.reasoning
        target.costUsd += sessionMetrics.costUsd
        target.durations.push(...sessionMetrics.durations)
        for (const model of sessionMetrics.models) target.models.add(model)
      }
      if (change) {
        const changeMetrics = projectEntry.changes.get(change)
        changeMetrics.sessions.root += sessionMetrics.sessions.root
        changeMetrics.sessions.child += sessionMetrics.sessions.child
        changeMetrics.assistantTurns += sessionMetrics.assistantTurns
        changeMetrics.toolCalls += sessionMetrics.toolCalls
        changeMetrics.tokens.input += sessionMetrics.tokens.input
        changeMetrics.tokens.cacheRead += sessionMetrics.tokens.cacheRead
        changeMetrics.tokens.output += sessionMetrics.tokens.output
        changeMetrics.tokens.reasoning += sessionMetrics.tokens.reasoning
        changeMetrics.costUsd += sessionMetrics.costUsd
        changeMetrics.durations.push(...sessionMetrics.durations)
        for (const model of sessionMetrics.models) changeMetrics.models.add(model)
      } else {
        projectEntry.unattributed.sessions += sessionMetrics.sessions.root + sessionMetrics.sessions.child
        projectEntry.unattributed.assistantTurns += sessionMetrics.assistantTurns
        projectEntry.unattributed.costUsd += sessionMetrics.costUsd
      }
    }

    const projects = [...projectAcc.keys()].sort(compareCodePoint).map((project) => {
      const entry = projectAcc.get(project)
      const changeNames = [...entry.changes.keys()].sort(compareCodePoint)
      return {
        project,
        totals: finalizeMetrics(entry.metrics),
        changes: changeNames.map((change) => ({
          change,
          totals: finalizeMetrics(entry.changes.get(change))
        })),
        unattributed: {
          sessions: entry.unattributed.sessions,
          assistantTurns: entry.unattributed.assistantTurns,
          costUsd: round4(entry.unattributed.costUsd)
        },
        models: [...entry.metrics.models].sort(compareCodePoint)
      }
    })

    const reviewQueue = []
    for (const project of projects) {
      const entry = projectAcc.get(project.project)
      for (const change of project.changes) {
        const metrics = entry.changes.get(change.change)
        reviewQueue.push({
          change: change.change,
          project: project.project,
          sessions: metrics.sessions.root + metrics.sessions.child,
          turns: metrics.assistantTurns,
          toolCalls: metrics.toolCalls,
          tokens: {
            input: metrics.tokens.input,
            cacheRead: metrics.tokens.cacheRead,
            output: metrics.tokens.output,
            reasoning: metrics.tokens.reasoning
          },
          costUsd: round4(metrics.costUsd),
          models: [...metrics.models].sort(compareCodePoint)
        })
      }
    }
    reviewQueue.sort((a, b) => (
      (b.costUsd - a.costUsd) ||
      compareCodePoint(a.change, b.change) ||
      compareCodePoint(a.project, b.project)
    ))

    const memory = readMemoryTelemetry({ cwd, now, pruneDays })
    const globalMetrics = finalizeMetrics(totalsAcc)
    const casd = {
      baselineComparable: {
        range: `${sinceDays}d`,
        sessions: globalMetrics.sessions.root + globalMetrics.sessions.child,
        prompts,
        steps: globalMetrics.assistantTurns,
        activeDays: activeDays.size,
        tokens: {
          input: totalsAcc.tokens.input,
          output: totalsAcc.tokens.output,
          reasoning: totalsAcc.tokens.reasoning,
          cacheRead: totalsAcc.tokens.cacheRead,
          cacheWrite: hasCacheWrite ? cacheWriteTotal : null
        },
        cost: globalMetrics.costUsd,
        tools: {
          calls: globalMetrics.toolCalls,
          succeeded: globalMetrics.toolCalls > 0 ? toolSucceeded : null,
          failed: toolFailed,
          unfinished: globalMetrics.toolCalls > 0 ? toolUnfinished : null
        },
        modelsCount: totalsAcc.models.size
      },
      reviewQueue
    }

    return {
      ok: true,
      schemaVersion: TELEMETRY_SCHEMA_VERSION,
      scope: {
        since: `${sinceDays}d`,
        pruneDays,
        schema
      },
      totals: globalMetrics,
      projects,
      memory,
      casd
    }
  } catch (error) {
    if (error instanceof TelemetryError) throw error
    throw new TelemetryError('SQLITE_ERROR', `no se pudo leer la base de opencode: ${error?.message || error}`)
  } finally {
    handle.close()
  }
}
