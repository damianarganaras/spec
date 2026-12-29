import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import {
  TELEMETRY_SCHEMA_VERSION,
  TelemetryError,
  collectTelemetry,
  detectTelemetrySchema,
  resolveOpencodeDbPath
} from '../src/core/telemetry.js'
import { summarizeStats } from '../scripts/eval-baseline.mjs'
import {
  DAY_MS,
  TELEMETRY_NOW,
  buildOpencodeDatabase,
  createChangeDir,
  createMemoryDatabase,
  fileFingerprint,
  sampleTelemetryData,
  snapshotFiles,
  withTempDir
} from './support/telemetry-fixture.js'

const EXPECTED_TOTALS = {
  sessions: { root: 2, child: 1 },
  assistantTurns: 3,
  toolCalls: 3,
  tokens: { input: 350, cacheRead: 200, output: 130, reasoning: 30 },
  costUsd: 0.6123,
  durationMs: { p50: 2000, p90: 3000 },
  cacheHitRate: 0.3636
}

const EXPECTED_CHANGE_TOTALS = {
  sessions: { root: 1, child: 1 },
  assistantTurns: 2,
  toolCalls: 3,
  tokens: { input: 300, cacheRead: 200, output: 120, reasoning: 30 },
  costUsd: 0.5123,
  durationMs: { p50: 1000, p90: 3000 },
  cacheHitRate: 0.4
}

const EMPTY_MEMORY = {
  status: 'not-configured',
  active: 0,
  superseded: 0,
  rules: { active: 0, superseded: 0 },
  decisions: { active: 0, superseded: 0 },
  pruneCandidates: []
}

function normalizedProject(projectDir) {
  return projectDir.replace(/\\/g, '/')
}

function withIsolatedTmp(fn) {
  const root = mkdtempSync(join(tmpdir(), 'ancleto-telemetry-tmp-'))
  const saved = { TMPDIR: process.env.TMPDIR, TMP: process.env.TMP, TEMP: process.env.TEMP }
  process.env.TMPDIR = root
  process.env.TMP = root
  process.env.TEMP = root
  try {
    return fn(root)
  } finally {
    for (const key of ['TMPDIR', 'TMP', 'TEMP']) {
      if (saved[key] === undefined) delete process.env[key]
      else process.env[key] = saved[key]
    }
    try {
      rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
    } catch {
      // best effort
    }
  }
}

function setupFixture(dir, { schema = 'v2', wal = false, data = null } = {}) {
  const projectDir = join(dir, 'project')
  mkdirSync(projectDir, { recursive: true })
  createChangeDir(projectDir, 'demo-telemetry')
  const dbPath = join(dir, 'opencode.db')
  const fixtureData = data || sampleTelemetryData({ now: TELEMETRY_NOW, projectDir })
  const handle = buildOpencodeDatabase({ dbPath, schema, data: fixtureData, wal })
  if (!wal) handle.close()
  return { projectDir, dbPath, handle: wal ? handle : null }
}

function assertTelemetryError(fn, code) {
  assert.throws(fn, (error) => {
    assert.ok(error instanceof TelemetryError, 'debe ser TelemetryError')
    assert.equal(error.code, code)
    assert.ok(typeof error.message === 'string' && error.message.length > 0)
    return true
  })
}

describe('telemetria core — copia segura de opencode.db y agregacion', () => {
  it('resuelve la ruta por ANCLETO_OPENCODE_DB o el home por defecto', () => {
    assert.equal(
      resolveOpencodeDbPath({ env: { ANCLETO_OPENCODE_DB: '/tmp/fixture.db' }, home: '/home/user' }),
      '/tmp/fixture.db'
    )
    assert.equal(
      resolveOpencodeDbPath({ env: {}, home: '/home/user' }),
      join('/home/user', '.local', 'share', 'opencode', 'opencode.db')
    )
  })

  it('detecta esquema v2 y legacy y rechaza columnas faltantes', () => {
    withTempDir('ancleto-telemetry-schema-', (dir) => {
      const projectDir = join(dir, 'project')
      mkdirSync(projectDir, { recursive: true })
      const v2Path = join(dir, 'v2.db')
      const v2 = buildOpencodeDatabase({ dbPath: v2Path, schema: 'v2', data: { sessions: [] } })
      v2.close()
      const legacyPath = join(dir, 'legacy.db')
      const legacy = buildOpencodeDatabase({ dbPath: legacyPath, schema: 'legacy', data: { sessions: [] } })
      legacy.close()

      const check = (dbPath, expectedSchema) => {
        const db = new DatabaseSync(dbPath, { readOnly: true })
        try {
          const detected = detectTelemetrySchema(db)
          assert.equal(detected.schema, expectedSchema)
          assert.equal(typeof detected.tables.session.table, 'string')
        } finally {
          db.close()
        }
      }
      check(v2Path, 'v2')
      check(legacyPath, 'legacy')

      const brokenPath = join(dir, 'broken.db')
      const broken = new DatabaseSync(brokenPath)
      broken.exec('CREATE TABLE session_v2 (id TEXT, parent_id TEXT, title TEXT, time_created INTEGER, time_updated INTEGER)')
      broken.exec('CREATE TABLE session_message (id TEXT, session_id TEXT, data TEXT)')
      broken.exec('CREATE TABLE session_part (id TEXT, session_id TEXT, data TEXT, time_created INTEGER)')
      broken.close()
      const db = new DatabaseSync(brokenPath, { readOnly: true })
      try {
        assertTelemetryError(() => detectTelemetrySchema(db), 'SCHEMA_INVALID')
      } finally {
        db.close()
      }
    })
  })

  it('agrega metricas, proyecto, change, no atribuibles y bloque casd', () => {
    withTempDir('ancleto-telemetry-v2-', (dir) => {
      const { projectDir, dbPath, handle } = setupFixture(dir)
      try {
        withIsolatedTmp((tmpRoot) => {
          const result = collectTelemetry({
            dbPath,
            cwd: projectDir,
            sinceDays: 90,
            pruneDays: 30,
            now: TELEMETRY_NOW
          })
          const project = normalizedProject(projectDir)
          assert.equal(result.ok, true)
          assert.equal(result.schemaVersion, TELEMETRY_SCHEMA_VERSION)
          assert.equal(result.schemaVersion, 1)
          assert.deepEqual(result.scope, { since: '90d', pruneDays: 30, schema: 'v2' })
          assert.deepEqual(result.totals, EXPECTED_TOTALS)
          assert.equal(result.projects.length, 1)
          assert.equal(result.projects[0].project, project)
          assert.deepEqual(result.projects[0].totals, EXPECTED_TOTALS)
          assert.deepEqual(result.projects[0].changes, [
            { change: 'demo-telemetry', totals: EXPECTED_CHANGE_TOTALS }
          ])
          assert.deepEqual(result.projects[0].unattributed, {
            sessions: 1,
            assistantTurns: 1,
            costUsd: 0.1
          })
          assert.deepEqual(result.projects[0].models, ['prov/m1', 'prov/m2'])
          assert.deepEqual(result.memory, EMPTY_MEMORY)
          assert.deepEqual(result.casd.baselineComparable, {
            range: '90d',
            sessions: 3,
            prompts: 2,
            steps: 3,
            activeDays: 3,
            tokens: { input: 350, output: 130, reasoning: 30, cacheRead: 200, cacheWrite: 15 },
            cost: 0.6123,
            tools: { calls: 3, succeeded: 2, failed: 1, unfinished: 0 },
            modelsCount: 2
          })
          assert.equal(Object.hasOwn(result.totals.tokens, 'cacheWrite'), false)
          assert.equal(Object.hasOwn(result.projects[0].totals.tokens, 'cacheWrite'), false)
          assert.equal(
            Object.hasOwn(result.projects[0].changes[0].totals.tokens, 'cacheWrite'),
            false
          )
          assert.equal(Object.hasOwn(result.casd.reviewQueue[0].tokens, 'cacheWrite'), false)
          assert.deepEqual(result.casd.reviewQueue, [
            {
              change: 'demo-telemetry',
              project,
              sessions: 2,
              turns: 2,
              toolCalls: 3,
              tokens: { input: 300, cacheRead: 200, output: 120, reasoning: 30 },
              costUsd: 0.5123,
              models: ['prov/m1', 'prov/m2']
            }
          ])
          assert.deepEqual(readdirSync(tmpRoot), [], 'el temporal se limpia en exito')
        })
      } finally {
        if (handle) handle.close()
      }
    })
  })

  it('usa las mismas claves que summarizeStats de eval-baseline', () => {
    withTempDir('ancleto-telemetry-casd-', (dir) => {
      const { projectDir, dbPath, handle } = setupFixture(dir)
      try {
        const result = collectTelemetry({ dbPath, cwd: projectDir, now: TELEMETRY_NOW })
        const reference = summarizeStats({
          range: '90d',
          sessions: 1,
          prompts: 1,
          steps: 1,
          activeDays: 1,
          tokens: { input: 1, output: 1, reasoning: 1, cache: { read: 1, write: 1 } },
          cost: 1,
          tools: { totals: { calls: 1, succeeded: 1, failed: 1, unfinished: 1 } },
          models: { a: 1 }
        })
        assert.deepEqual(
          Object.keys(result.casd.baselineComparable).sort(),
          Object.keys(reference).sort()
        )
        assert.deepEqual(
          Object.keys(result.casd.baselineComparable.tokens).sort(),
          Object.keys(reference.tokens).sort()
        )
        assert.deepEqual(
          Object.keys(result.casd.baselineComparable.tools).sort(),
          Object.keys(reference.tools).sort()
        )
      } finally {
        if (handle) handle.close()
      }
    })
  })

  it('deriva cacheWrite y outcomes de tools; null solo cuando no hay datos derivables', () => {
    withTempDir('ancleto-telemetry-derived-', (dir) => {
      const projectDir = join(dir, 'project')
      mkdirSync(projectDir, { recursive: true })
      const created = TELEMETRY_NOW - DAY_MS
      const baseSession = {
        id: 's1',
        parent_id: null,
        title: 'trabajo',
        directory: projectDir,
        time_created: created,
        time_updated: created + 1000
      }
      const buildFixture = (name, data) => {
        const dbPath = join(dir, `${name}.db`)
        const db = buildOpencodeDatabase({ dbPath, schema: 'v2', data })
        db.close()
        return dbPath
      }

      const derivedPath = buildFixture('derived', {
        sessions: [baseSession],
        messages: [
          {
            id: 'm1',
            session_id: 's1',
            data: {
              role: 'assistant',
              tokens: { input: 10, output: 5, reasoning: 1, cache: { read: 2, write: 3 } },
              cost: 0
            }
          },
          {
            id: 'm2',
            session_id: 's1',
            data: {
              role: 'assistant',
              tokens_input: 10,
              tokens_output: 5,
              tokens_reasoning: 1,
              tokens_cache_read: 2,
              tokens_cache_write: 7,
              cost: 0
            }
          }
        ],
        parts: [
          { id: 'p1', session_id: 's1', data: { type: 'tool', state: { status: 'completed' } } },
          { id: 'p2', session_id: 's1', data: { type: 'tool', state: { status: 'error' } } },
          {
            id: 'p3',
            session_id: 's1',
            data: { type: 'tool', state: { status: 'completed', metadata: { exit: 2 } } }
          },
          { id: 'p4', session_id: 's1', data: { type: 'tool', state: { status: 'pending' } } },
          { id: 'p5', session_id: 's1', data: { type: 'tool', state: { status: 'running' } } },
          { id: 'p6', session_id: 's1', data: { type: 'text', text: 'ignorado' } }
        ]
      })
      const derived = collectTelemetry({
        dbPath: derivedPath,
        cwd: projectDir,
        now: TELEMETRY_NOW
      })
      assert.equal(derived.casd.baselineComparable.tokens.cacheWrite, 10)
      assert.deepEqual(derived.casd.baselineComparable.tools, {
        calls: 5,
        succeeded: 1,
        failed: 2,
        unfinished: 2
      })

      const barePath = buildFixture('bare', {
        sessions: [baseSession],
        messages: [
          {
            id: 'm1',
            session_id: 's1',
            data: {
              role: 'assistant',
              tokens: { input: 10, output: 5, reasoning: 1, cache: { read: 2 } },
              cost: 0
            }
          }
        ],
        parts: []
      })
      const bare = collectTelemetry({ dbPath: barePath, cwd: projectDir, now: TELEMETRY_NOW })
      assert.equal(bare.casd.baselineComparable.tokens.cacheWrite, null)
      assert.deepEqual(bare.casd.baselineComparable.tools, {
        calls: 0,
        succeeded: null,
        failed: 0,
        unfinished: null
      })

      const zeroPath = buildFixture('zero', {
        sessions: [baseSession],
        messages: [
          {
            id: 'm1',
            session_id: 's1',
            data: {
              role: 'assistant',
              tokens: { input: 10, output: 5, reasoning: 1, cache: { read: 2, write: 0 } },
              cost: 0
            }
          }
        ],
        parts: []
      })
      const zero = collectTelemetry({ dbPath: zeroPath, cwd: projectDir, now: TELEMETRY_NOW })
      assert.equal(zero.casd.baselineComparable.tokens.cacheWrite, 0)
      assert.equal(zero.casd.baselineComparable.tools.succeeded, null)
      assert.equal(zero.casd.baselineComparable.tools.unfinished, null)
    })
  })

  it('produce las mismas metricas con esquema legacy y v2 para datos equivalentes', () => {
    withTempDir('ancleto-telemetry-legacy-', (dir) => {
      const projectDir = join(dir, 'project')
      mkdirSync(projectDir, { recursive: true })
      createChangeDir(projectDir, 'demo-telemetry')
      const data = sampleTelemetryData({ now: TELEMETRY_NOW, projectDir })
      const v2Path = join(dir, 'v2.db')
      const legacyPath = join(dir, 'legacy.db')
      const v2Db = buildOpencodeDatabase({ dbPath: v2Path, schema: 'v2', data })
      v2Db.close()
      const legacyDb = buildOpencodeDatabase({ dbPath: legacyPath, schema: 'legacy', data })
      legacyDb.close()

      const v2Result = collectTelemetry({ dbPath: v2Path, cwd: projectDir, now: TELEMETRY_NOW })
      const legacyResult = collectTelemetry({ dbPath: legacyPath, cwd: projectDir, now: TELEMETRY_NOW })
      assert.equal(v2Result.scope.schema, 'v2')
      assert.equal(legacyResult.scope.schema, 'legacy')
      assert.deepEqual({ ...legacyResult, scope: { ...legacyResult.scope, schema: 'v2' } }, v2Result)
    })
  })

  it('la ventana --since excluye sesiones antiguas y las incluye al ampliarla', () => {
    withTempDir('ancleto-telemetry-since-', (dir) => {
      const { projectDir, dbPath, handle } = setupFixture(dir)
      try {
        const recent = collectTelemetry({ dbPath, cwd: projectDir, sinceDays: 90, now: TELEMETRY_NOW })
        assert.deepEqual(recent.totals.sessions, { root: 2, child: 1 })
        const wide = collectTelemetry({ dbPath, cwd: projectDir, sinceDays: 250, now: TELEMETRY_NOW })
        assert.deepEqual(wide.totals.sessions, { root: 3, child: 1 })
        assert.equal(wide.totals.assistantTurns, 4)
      } finally {
        if (handle) handle.close()
      }
    })
  })

  it('es determinista: dos corridas con el mismo reloj producen la misma salida', () => {
    withTempDir('ancleto-telemetry-determinism-', (dir) => {
      const { projectDir, dbPath, handle } = setupFixture(dir)
      try {
        const options = { dbPath, cwd: projectDir, sinceDays: 90, pruneDays: 30, now: TELEMETRY_NOW }
        const first = collectTelemetry(options)
        const second = collectTelemetry(options)
        assert.deepEqual(second, first)
        assert.equal(JSON.stringify(second), JSON.stringify(first))
      } finally {
        if (handle) handle.close()
      }
    })
  })

  it('no muta la base fuente ni deja temporales en exito', () => {
    withTempDir('ancleto-telemetry-readonly-', (dir) => {
      const { projectDir, dbPath, handle } = setupFixture(dir)
      try {
        const beforeDb = fileFingerprint(dbPath)
        withIsolatedTmp((tmpRoot) => {
          collectTelemetry({ dbPath, cwd: projectDir, now: TELEMETRY_NOW })
          assert.deepEqual(readdirSync(tmpRoot), [], 'sin temporales residuales')
        })
        assert.deepEqual(fileFingerprint(dbPath), beforeDb, 'hash y mtime del original intactos')
      } finally {
        if (handle) handle.close()
      }
    })
  })

  it('copia WAL/SHM junto a la base sin modificarlos y limpia el temporal', () => {
    withTempDir('ancleto-telemetry-wal-', (dir) => {
      const { projectDir, dbPath, handle } = setupFixture(dir, { wal: true })
      try {
        assert.ok(handle, 'fixture WAL abierto')
        const walPath = `${dbPath}-wal`
        const shmPath = `${dbPath}-shm`
        assert.equal(existsSync(walPath), true, 'el fixture WAL tiene -wal')
        assert.equal(existsSync(shmPath), true, 'el fixture WAL tiene -shm')
        const before = {
          db: fileFingerprint(dbPath),
          wal: fileFingerprint(walPath),
          shm: fileFingerprint(shmPath)
        }
        withIsolatedTmp((tmpRoot) => {
          const result = collectTelemetry({
            dbPath,
            cwd: projectDir,
            sinceDays: 90,
            pruneDays: 30,
            now: TELEMETRY_NOW
          })
          assert.deepEqual(result.totals, EXPECTED_TOTALS)
          assert.deepEqual(readdirSync(tmpRoot), [], 'el temporal WAL se limpia')
        })
        assert.deepEqual(fileFingerprint(dbPath), before.db)
        assert.deepEqual(fileFingerprint(walPath), before.wal)
        assert.deepEqual(fileFingerprint(shmPath), before.shm)
      } finally {
        if (handle) handle.close()
      }
    })
  })

  it('limpia el temporal ante error y falla cerrado sin base o con esquema invalido', () => {
    withTempDir('ancleto-telemetry-errors-', (dir) => {
      withIsolatedTmp((tmpRoot) => {
        const missing = join(dir, 'no-existe.db')
        assertTelemetryError(
          () => collectTelemetry({ dbPath: missing, cwd: dir, now: TELEMETRY_NOW }),
          'DB_NOT_FOUND'
        )
        assert.equal(existsSync(missing), false, 'no crea la base ausente')
        assert.deepEqual(readdirSync(tmpRoot), [], 'sin temporales tras DB_NOT_FOUND')

        const unsupportedPath = join(dir, 'unsupported.db')
        const unsupported = new DatabaseSync(unsupportedPath)
        unsupported.exec('CREATE TABLE otra (id INTEGER)')
        unsupported.close()
        assertTelemetryError(
          () => collectTelemetry({ dbPath: unsupportedPath, cwd: dir, now: TELEMETRY_NOW }),
          'SCHEMA_UNSUPPORTED'
        )
        assert.deepEqual(readdirSync(tmpRoot), [], 'sin temporales tras SCHEMA_UNSUPPORTED')

        const badJsonPath = join(dir, 'bad-json.db')
        const badData = {
          sessions: [
            {
              id: 's-root',
              parent_id: null,
              title: 'roto',
              directory: dir,
              time_created: TELEMETRY_NOW - DAY_MS,
              time_updated: TELEMETRY_NOW - DAY_MS + 1000
            }
          ],
          messages: [{ id: 'm-bad', session_id: 's-root', data: '{roto' }],
          parts: []
        }
        const badDb = buildOpencodeDatabase({ dbPath: badJsonPath, schema: 'v2', data: badData })
        badDb.close()
        assertTelemetryError(
          () => collectTelemetry({ dbPath: badJsonPath, cwd: dir, now: TELEMETRY_NOW }),
          'SCHEMA_INVALID'
        )
        assert.deepEqual(readdirSync(tmpRoot), [], 'sin temporales tras SCHEMA_INVALID')
      })
    })
  })
})

describe('telemetria core — mineria read-only de .ancleto/memory.db y casd', () => {
  it('reporta activos/superseded, candidatos de poda y no muta la base', () => {
    withTempDir('ancleto-telemetry-memory-', (dir) => {
      const { projectDir, dbPath, handle } = setupFixture(dir)
      const memoryPath = join(projectDir, '.ancleto', 'memory.db')
      const oldIso = new Date(TELEMETRY_NOW - 60 * DAY_MS).toISOString()
      const newIso = new Date(TELEMETRY_NOW - 5 * DAY_MS).toISOString()
      const rows = [
        { memory_key: 'rule-old-uncited', type: 'rule', status: 'active', content: 'contenido viejo', created_at: oldIso },
        { memory_key: 'rule-old-cited', type: 'rule', status: 'active', content: 'contenido citado', created_at: oldIso },
        { memory_key: 'rule-old-refs', type: 'rule', status: 'active', content: 'Refs: otra-cosa', created_at: oldIso },
        { memory_key: 'rule-new', type: 'rule', status: 'active', content: 'reciente', created_at: newIso },
        { memory_key: 'decision-old', type: 'decision', status: 'active', content: 'cita a rule-old-cited en su texto', created_at: oldIso },
        { memory_key: 'rule-superseded', type: 'rule', status: 'superseded', content: 'vieja', created_at: oldIso },
        { memory_key: 'decision-superseded', type: 'decision', status: 'superseded', content: 'vieja', created_at: oldIso }
      ]
      createMemoryDatabase({ memoryPath, rows })
      try {
        const before = fileFingerprint(memoryPath)
        const result = collectTelemetry({
          dbPath,
          cwd: projectDir,
          sinceDays: 90,
          pruneDays: 30,
          now: TELEMETRY_NOW
        })
        assert.deepEqual(result.memory, {
          status: 'ok',
          active: 5,
          superseded: 2,
          rules: { active: 4, superseded: 1 },
          decisions: { active: 1, superseded: 1 },
          pruneCandidates: [
            {
              memory_key: 'rule-old-uncited',
              type: 'rule',
              createdAt: oldIso,
              reason: 'sin-citas'
            }
          ]
        })
        assert.deepEqual(fileFingerprint(memoryPath), before, 'memory.db permanece sin cambios')

        const widePrune = collectTelemetry({
          dbPath,
          cwd: projectDir,
          sinceDays: 90,
          pruneDays: 90,
          now: TELEMETRY_NOW
        })
        assert.deepEqual(widePrune.memory.pruneCandidates, [])
        assert.equal(widePrune.memory.active, 5)
      } finally {
        if (handle) handle.close()
      }
    })
  })

  it('mina memory.db WAL cerrado sobre copia temporal sin crear sidecars junto a la fuente', () => {
    withTempDir('ancleto-telemetry-memory-wal-closed-', (dir) => {
      const { projectDir, dbPath, handle } = setupFixture(dir)
      const memoryPath = join(projectDir, '.ancleto', 'memory.db')
      const memoryDir = dirname(memoryPath)
      const oldIso = new Date(TELEMETRY_NOW - 60 * DAY_MS).toISOString()
      const rows = [
        { memory_key: 'rule-old', type: 'rule', status: 'active', content: 'vieja', created_at: oldIso }
      ]
      try {
        createMemoryDatabase({ memoryPath, rows, wal: true })
        const walPath = `${memoryPath}-wal`
        const shmPath = `${memoryPath}-shm`
        assert.equal(existsSync(walPath), false, 'el fixture WAL cerrado no deja -wal')
        assert.equal(existsSync(shmPath), false, 'el fixture WAL cerrado no deja -shm')
        const before = snapshotFiles(memoryDir)
        withIsolatedTmp((tmpRoot) => {
          const result = collectTelemetry({
            dbPath,
            cwd: projectDir,
            pruneDays: 30,
            now: TELEMETRY_NOW
          })
          assert.equal(result.memory.status, 'ok')
          assert.equal(result.memory.active, 1)
          assert.deepEqual(result.memory.pruneCandidates.map((c) => c.memory_key), ['rule-old'])
          assert.deepEqual(readdirSync(tmpRoot), [], 'limpia el temporal de memoria en exito')
        })
        assert.deepEqual(snapshotFiles(memoryDir), before, 'memory.db y su directorio quedan intactos')
        assert.equal(existsSync(walPath), false, 'no materializa -wal junto a la fuente')
        assert.equal(existsSync(shmPath), false, 'no materializa -shm junto a la fuente')
      } finally {
        if (handle) handle.close()
      }
    })
  })

  it('con memory.db WAL abierto y sidecars presentes conserva bytes y estado de la fuente', () => {
    withTempDir('ancleto-telemetry-memory-wal-open-', (dir) => {
      const { projectDir, dbPath, handle } = setupFixture(dir)
      const memoryPath = join(projectDir, '.ancleto', 'memory.db')
      const memoryDir = dirname(memoryPath)
      const oldIso = new Date(TELEMETRY_NOW - 60 * DAY_MS).toISOString()
      const rows = [
        { memory_key: 'rule-old', type: 'rule', status: 'active', content: 'vieja', created_at: oldIso }
      ]
      let memHandle = null
      try {
        memHandle = createMemoryDatabase({ memoryPath, rows, wal: true, keepOpen: true })
        const walPath = `${memoryPath}-wal`
        const shmPath = `${memoryPath}-shm`
        assert.equal(existsSync(walPath), true, 'el fixture WAL abierto tiene -wal')
        assert.equal(existsSync(shmPath), true, 'el fixture WAL abierto tiene -shm')
        const before = snapshotFiles(memoryDir)
        withIsolatedTmp((tmpRoot) => {
          const result = collectTelemetry({
            dbPath,
            cwd: projectDir,
            pruneDays: 30,
            now: TELEMETRY_NOW
          })
          assert.equal(result.memory.status, 'ok')
          assert.equal(result.memory.active, 1)
          assert.deepEqual(readdirSync(tmpRoot), [], 'limpia el temporal con sidecars presentes')
        })
        assert.deepEqual(snapshotFiles(memoryDir), before, 'memory.db, -wal y -shm sin cambios')
      } finally {
        try { if (memHandle) memHandle.close() } catch { /* conexion ya cerrada */ }
        if (handle) handle.close()
      }
    })
  })

  it('reporta memory.status error ante memoria corrupta o error de copia sin perder metricas', () => {
    withTempDir('ancleto-telemetry-memory-error-', (dir) => {
      const { projectDir, dbPath, handle } = setupFixture(dir)
      const memoryPath = join(projectDir, '.ancleto', 'memory.db')
      const memoryDir = dirname(memoryPath)
      mkdirSync(memoryDir, { recursive: true })
      writeFileSync(memoryPath, 'esto no es una base sqlite valida')
      try {
        const before = snapshotFiles(memoryDir)
        withIsolatedTmp((tmpRoot) => {
          const result = collectTelemetry({
            dbPath,
            cwd: projectDir,
            now: TELEMETRY_NOW
          })
          assert.equal(result.memory.status, 'error')
          assert.equal(typeof result.memory.error, 'string')
          assert.ok(result.memory.error.length > 0, 'memory.error no debe estar vacio')
          assert.equal(result.memory.active, 0)
          assert.equal(result.memory.superseded, 0)
          assert.deepEqual(result.memory.pruneCandidates, [])
          assert.deepEqual(result.totals, EXPECTED_TOTALS, 'las metricas de opencode se emiten igual')
          assert.deepEqual(readdirSync(tmpRoot), [], 'limpia el temporal tras error de memoria')
        })
        assert.deepEqual(snapshotFiles(memoryDir), before, 'la fuente corrupta queda intacta')
        assert.equal(existsSync(`${memoryPath}-wal`), false, 'sin -wal junto a la fuente')
        assert.equal(existsSync(`${memoryPath}-shm`), false, 'sin -shm junto a la fuente')
      } finally {
        if (handle) handle.close()
      }

      const copyErrorDir = join(dir, 'copy-error')
      mkdirSync(join(copyErrorDir, '.ancleto', 'memory.db'), { recursive: true })
      withIsolatedTmp((tmpRoot) => {
        const result = collectTelemetry({ dbPath, cwd: copyErrorDir, now: TELEMETRY_NOW })
        assert.equal(result.memory.status, 'error')
        assert.equal(typeof result.memory.error, 'string')
        assert.ok(result.memory.error.length > 0)
        assert.deepEqual(result.totals, EXPECTED_TOTALS)
        assert.deepEqual(readdirSync(tmpRoot), [])
      })
      assert.deepEqual(readdirSync(join(copyErrorDir, '.ancleto')), ['memory.db'])
    })
  })

  it('sin memory_nodes en .ancleto/memory.db reporta not-configured sin fallar', () => {
    withTempDir('ancleto-telemetry-memory-empty-', (dir) => {
      const { dbPath, handle } = setupFixture(dir)
      const noNodesDir = join(dir, 'no-nodes')
      mkdirSync(noNodesDir, { recursive: true })
      createMemoryDatabase({
        memoryPath: join(noNodesDir, '.ancleto', 'memory.db'),
        rows: [],
        createTable: false
      })
      try {
        const result = collectTelemetry({ dbPath, cwd: noNodesDir, now: TELEMETRY_NOW })
        assert.deepEqual(result.memory, EMPTY_MEMORY)
      } finally {
        if (handle) handle.close()
      }
    })
  })

  it('atribuye por slug mas largo y ordena reviewQueue por costo descendente con desempate estable', () => {
    withTempDir('ancleto-telemetry-review-', (dir) => {
      const projectDir = join(dir, 'project')
      mkdirSync(projectDir, { recursive: true })
      for (const slug of ['demo', 'demo-telemetry', 'alpha-change']) {
        createChangeDir(projectDir, slug)
      }
      const created = TELEMETRY_NOW - DAY_MS
      const makeAssistant = (id, sessionId, cost) => ({
        id,
        session_id: sessionId,
        data: {
          role: 'assistant',
          tokens: { input: 10, output: 5, reasoning: 0, cache: { read: 0, write: 0 } },
          cost,
          model: 'm1',
          providerID: 'prov'
        }
      })
      const data = {
        sessions: [
          {
            id: 's-longest',
            parent_id: null,
            title: 'trabajo demo-telemetry',
            directory: projectDir,
            time_created: created,
            time_updated: created + 1000
          },
          {
            id: 's-short',
            parent_id: null,
            title: 'trabajo demo',
            directory: projectDir,
            time_created: created,
            time_updated: created + 1000
          },
          {
            id: 's-alpha',
            parent_id: null,
            title: 'trabajo alpha-change',
            directory: projectDir,
            time_created: created,
            time_updated: created + 1000
          }
        ],
        messages: [
          makeAssistant('m-longest', 's-longest', 0.5),
          makeAssistant('m-short', 's-short', 0.5),
          makeAssistant('m-alpha', 's-alpha', 0.9)
        ],
        parts: []
      }
      const dbPath = join(dir, 'opencode.db')
      const db = buildOpencodeDatabase({ dbPath, schema: 'v2', data })
      db.close()
      const result = collectTelemetry({ dbPath, cwd: projectDir, now: TELEMETRY_NOW })
      const project = normalizedProject(projectDir)
      assert.equal(result.projects.length, 1)
      assert.deepEqual(
        result.projects[0].changes.map((entry) => entry.change),
        ['alpha-change', 'demo', 'demo-telemetry']
      )
      const byChange = Object.fromEntries(
        result.projects[0].changes.map((entry) => [entry.change, entry.totals])
      )
      assert.equal(byChange['demo-telemetry'].sessions.root, 1)
      assert.equal(byChange.demo.sessions.root, 1)
      assert.deepEqual(
        result.casd.reviewQueue.map((entry) => [entry.change, entry.costUsd]),
        [
          ['alpha-change', 0.9],
          ['demo', 0.5],
          ['demo-telemetry', 0.5]
        ]
      )
      assert.equal(result.casd.reviewQueue[0].project, project)
    })
  })
})
