import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export const DAY_MS = 24 * 60 * 60 * 1000
export const TELEMETRY_NOW = Date.UTC(2026, 5, 15, 12, 0, 0)

export const OPENCODE_TABLES = {
  v2: { session: 'session_v2', message: 'session_message', part: 'session_part' },
  legacy: { session: 'session', message: 'message', part: 'part' }
}

export function withTempDir(prefix, fn) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  try {
    return fn(dir)
  } finally {
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
    } catch {
      // best effort: en Windows los handles de SQLite pueden tardar en liberarse
    }
  }
}

export function createChangeDir(rootDir, slug) {
  const changeDir = join(rootDir, 'aspec', 'changes', slug)
  mkdirSync(changeDir, { recursive: true })
  writeFileSync(join(changeDir, 'proposal.md'), `# ${slug}\n`)
  return changeDir
}

export function fileFingerprint(filePath) {
  if (!filePath) return null
  let st
  try {
    st = statSync(filePath)
  } catch {
    return null
  }
  const hash = createHash('sha256').update(readFileSync(filePath)).digest('hex')
  return { size: st.size, mtimeMs: st.mtimeMs, hash }
}

export function snapshotFiles(dir) {
  const out = {}
  for (const name of readdirSync(dir).sort()) {
    const abs = join(dir, name)
    const st = statSync(abs)
    if (st.isDirectory()) {
      out[`${name}/`] = snapshotFiles(abs)
    } else {
      out[name] = fileFingerprint(abs)
    }
  }
  return out
}

// Crea una base opencode fixture con esquema v2 o legacy. Devuelve la conexion
// abierta para que el test decida si la cierra (los fixtures WAL deben quedar
// abiertos mientras collectTelemetry copia main+wal+shm).
export function buildOpencodeDatabase({ dbPath, schema = 'v2', data = {}, wal = false }) {
  mkdirSync(dirname(dbPath), { recursive: true })
  const tables = OPENCODE_TABLES[schema]
  if (!tables) throw new Error(`schema desconocido: ${schema}`)
  const db = new DatabaseSync(dbPath)
  try {
    if (wal) {
      db.exec('PRAGMA journal_mode = WAL')
      db.exec('PRAGMA wal_autocheckpoint = 0')
    }
    db.exec(`
      CREATE TABLE ${tables.session} (
        id TEXT PRIMARY KEY,
        parent_id TEXT,
        title TEXT,
        directory TEXT,
        time_created INTEGER,
        time_updated INTEGER
      )
    `)
    db.exec(`
      CREATE TABLE ${tables.message} (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        data TEXT NOT NULL
      )
    `)
    db.exec(`
      CREATE TABLE ${tables.part} (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        data TEXT NOT NULL,
        time_created INTEGER
      )
    `)
    const insertSession = db.prepare(
      `INSERT INTO ${tables.session} (id, parent_id, title, directory, time_created, time_updated) VALUES (?, ?, ?, ?, ?, ?)`
    )
    for (const session of data.sessions || []) {
      insertSession.run(
        session.id,
        session.parent_id ?? null,
        session.title ?? null,
        session.directory ?? null,
        session.time_created ?? 0,
        session.time_updated ?? 0
      )
    }
    const insertMessage = db.prepare(
      `INSERT INTO ${tables.message} (id, session_id, data) VALUES (?, ?, ?)`
    )
    for (const message of data.messages || []) {
      insertMessage.run(
        message.id,
        message.session_id,
        typeof message.data === 'string' ? message.data : JSON.stringify(message.data)
      )
    }
    const insertPart = db.prepare(
      `INSERT INTO ${tables.part} (id, session_id, data, time_created) VALUES (?, ?, ?, ?)`
    )
    for (const part of data.parts || []) {
      insertPart.run(
        part.id,
        part.session_id,
        typeof part.data === 'string' ? part.data : JSON.stringify(part.data),
        part.time_created ?? 0
      )
    }
    return db
  } catch (error) {
    try { db.close() } catch { /* conexion ya cerrada */ }
    throw error
  }
}

export function createMemoryDatabase({
  memoryPath,
  rows = [],
  createTable = true,
  wal = false,
  keepOpen = false
}) {
  mkdirSync(dirname(memoryPath), { recursive: true })
  const db = new DatabaseSync(memoryPath)
  try {
    if (wal) {
      db.exec('PRAGMA journal_mode = WAL')
      db.exec('PRAGMA wal_autocheckpoint = 0')
    }
    if (createTable) {
      db.exec(`
        CREATE TABLE memory_nodes (
          memory_key TEXT NOT NULL,
          type TEXT NOT NULL,
          status TEXT NOT NULL,
          content TEXT,
          created_at TEXT
        )
      `)
      const insert = db.prepare(
        'INSERT INTO memory_nodes (memory_key, type, status, content, created_at) VALUES (?, ?, ?, ?, ?)'
      )
      for (const row of rows) {
        insert.run(row.memory_key, row.type, row.status, row.content ?? '', row.created_at)
      }
    }
    if (keepOpen) return db
  } catch (error) {
    try { db.close() } catch { /* conexion ya cerrada */ }
    throw error
  } finally {
    if (!keepOpen) {
      try { db.close() } catch { /* conexion ya cerrada */ }
    }
  }
}

// Datos canonicos compartidos por los tests de telemetria. Todas las fechas son
// relativas a `now`; las sesiones viven en un unico proyecto con el change
// `demo-telemetry` registrado por el caller con createChangeDir.
export function sampleTelemetryData({ now, projectDir }) {
  return {
    sessions: [
      {
        id: 's-root',
        parent_id: null,
        title: 'trabajo demo-telemetry',
        directory: projectDir,
        time_created: now - 12 * 60 * 60 * 1000,
        time_updated: now - 12 * 60 * 60 * 1000 + 1000
      },
      {
        id: 's-child',
        parent_id: 's-root',
        title: 'subtask demo-telemetry',
        directory: projectDir,
        time_created: now - 2 * DAY_MS,
        time_updated: now - 2 * DAY_MS + 3000
      },
      {
        id: 's-plain',
        parent_id: null,
        title: 'sin slug conocido',
        directory: projectDir,
        time_created: now - 3 * DAY_MS,
        time_updated: now - 3 * DAY_MS + 2000
      },
      {
        id: 's-old',
        parent_id: null,
        title: 'archivo demo-telemetry',
        directory: projectDir,
        time_created: now - 200 * DAY_MS,
        time_updated: now - 200 * DAY_MS + 500
      }
    ],
    messages: [
      { id: 'm-root-user', session_id: 's-root', data: { role: 'user' } },
      {
        id: 'm-root-assistant',
        session_id: 's-root',
        data: {
          role: 'assistant',
          tokens: { input: 100, output: 40, reasoning: 10, cache: { read: 50, write: 5 } },
          cost: 0.0123,
          model: 'm1',
          providerID: 'prov'
        }
      },
      { id: 'm-child-user', session_id: 's-child', data: { role: 'user' } },
      {
        id: 'm-child-assistant',
        session_id: 's-child',
        data: {
          role: 'assistant',
          tokens: { input: 200, output: 80, reasoning: 20, cache: { read: 150, write: 10 } },
          cost: 0.5,
          model: 'm2',
          providerID: 'prov'
        }
      },
      {
        id: 'm-plain-assistant',
        session_id: 's-plain',
        data: {
          role: 'assistant',
          tokens_input: 50,
          tokens_output: 10,
          tokens_reasoning: 0,
          tokens_cache_read: 0,
          tokens_cache_write: 0,
          cost: 0.1,
          model_id: 'm1',
          provider_id: 'prov'
        }
      },
      {
        id: 'm-old-assistant',
        session_id: 's-old',
        data: {
          role: 'assistant',
          tokens: { input: 999, output: 999, reasoning: 999, cache: { read: 999, write: 999 } },
          cost: 9.99,
          model: 'm9',
          providerID: 'prov'
        }
      }
    ],
    parts: [
      { id: 'p-root-tool', session_id: 's-root', data: { type: 'tool', state: { status: 'completed' } } },
      { id: 'p-child-tool-error', session_id: 's-child', data: { type: 'tool', state: { status: 'error' } } },
      {
        id: 'p-child-tool-ok',
        session_id: 's-child',
        data: { type: 'tool', state: { status: 'completed', metadata: { exit: 0 } } }
      },
      { id: 'p-child-text', session_id: 's-child', data: { type: 'text', text: 'hola' } },
      { id: 'p-old-tool-error', session_id: 's-old', data: { type: 'tool', state: { status: 'error' } } }
    ]
  }
}
