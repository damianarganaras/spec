import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { run, withDir, snapshotTree } from './support/cli.js'
import {
  DAY_MS,
  buildOpencodeDatabase,
  createChangeDir,
  createMemoryDatabase,
  sampleTelemetryData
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

function setupCliFixture(dir, { schema = 'v2' } = {}) {
  createChangeDir(dir, 'demo-telemetry')
  const now = Date.now()
  const dbPath = join(dir, 'opencode.db')
  const db = buildOpencodeDatabase({
    dbPath,
    schema,
    data: sampleTelemetryData({ now, projectDir: dir })
  })
  db.close()
  const tmpRoot = join(dir, 'tmp')
  mkdirSync(tmpRoot, { recursive: true })
  const env = { TEMP: tmpRoot, TMP: tmpRoot, TMPDIR: tmpRoot }
  return { dbPath, tmpRoot, env }
}

describe('CLI telemetry — contrato JSON, salida humana y errores', () => {
  it('--db <fixture> --json devuelve metricas deterministas sin mutar archivos ni dejar temporales', () => {
    withDir((dir) => {
      const { env, tmpRoot } = setupCliFixture(dir)
      const before = snapshotTree(dir)
      const first = run(['telemetry', '--db', 'opencode.db', '--json'], dir, env)
      assert.equal(first.status, 0, first.stderr || first.stdout)
      const payload = JSON.parse(first.stdout)
      const project = dir.replace(/\\/g, '/')
      assert.deepEqual(Object.keys(payload), [
        'ok',
        'schemaVersion',
        'scope',
        'totals',
        'projects',
        'memory',
        'casd'
      ])
      assert.equal(payload.ok, true)
      assert.equal(payload.schemaVersion, 1)
      assert.deepEqual(payload.scope, { since: '90d', pruneDays: 30, schema: 'v2' })
      assert.deepEqual(payload.totals, EXPECTED_TOTALS)
      assert.equal(payload.projects.length, 1)
      assert.equal(payload.projects[0].project, project)
      assert.deepEqual(payload.projects[0].changes, [
        { change: 'demo-telemetry', totals: EXPECTED_CHANGE_TOTALS }
      ])
      assert.deepEqual(payload.memory, {
        status: 'not-configured',
        active: 0,
        superseded: 0,
        rules: { active: 0, superseded: 0 },
        decisions: { active: 0, superseded: 0 },
        pruneCandidates: []
      })
      assert.deepEqual(Object.keys(payload.casd), ['baselineComparable', 'reviewQueue'])
      assert.equal(payload.casd.baselineComparable.range, '90d')
      assert.equal(payload.casd.baselineComparable.sessions, 3)
      assert.equal(payload.casd.reviewQueue.length, 1)
      assert.deepEqual(snapshotTree(dir), before, 'telemetry es read-only')
      assert.deepEqual(readdirSync(tmpRoot), [], 'el temporal se limpia en exito')

      const second = run(['telemetry', '--db', 'opencode.db', '--json'], dir, env)
      assert.equal(second.status, 0, second.stderr || second.stdout)
      assert.equal(second.stdout, first.stdout, 'la salida JSON es determinista')
      assert.deepEqual(snapshotTree(dir), before)
    })
  })

  it('sin --json imprime un resumen humano legible', () => {
    withDir((dir) => {
      const { env } = setupCliFixture(dir)
      const before = snapshotTree(dir)
      const r = run(['telemetry', '--db', 'opencode.db'], dir, env)
      assert.equal(r.status, 0, r.stderr || r.stdout)
      assert.match(r.stdout, /ancleto: telemetry/)
      assert.match(r.stdout, /turnos 3/)
      assert.match(r.stdout, /cache hit/)
      assert.match(r.stdout, /memoria \(\.ancleto\/memory\.db\): not-configured/)
      assert.match(r.stdout, /casd: baseline comparable 90d/)
      assert.match(r.stdout, /review queue 1/)
      assert.deepEqual(snapshotTree(dir), before)
    })
  })

  it('--help imprime el uso y sale 0', () => {
    withDir((dir) => {
      const before = snapshotTree(dir)
      const r = run(['telemetry', '--help'], dir)
      assert.equal(r.status, 0, r.stderr || r.stdout)
      assert.match(r.stdout, /ancleto telemetry \[--since <N>d\] \[--db <path>\] \[--prune-days <N>\] \[--json\]/)
      assert.match(r.stdout, /--since/)
      assert.match(r.stdout, /--db/)
      assert.match(r.stdout, /--prune-days/)
      assert.match(r.stdout, /--json/)
      assert.deepEqual(snapshotTree(dir), before)
    })
  })

  it('flags invalidos salen con exit 2 y codigo INVALID_ARGS', () => {
    withDir((dir) => {
      setupCliFixture(dir)
      for (const args of [
        ['telemetry', '--json', '--since', '90'],
        ['telemetry', '--json', '--since', '0d'],
        ['telemetry', '--json', '--prune-days', '0'],
        ['telemetry', '--json', '--prune-days', 'abc'],
        ['telemetry', '--json', '--desconocido']
      ]) {
        const r = run(args, dir)
        assert.equal(r.status, 2, `${args.join(' ')}: ${r.stdout}${r.stderr}`)
        const payload = JSON.parse(r.stdout)
        assert.equal(payload.ok, false)
        assert.equal(payload.error.code, 'INVALID_ARGS')
        assert.ok(payload.error.message.length > 0)
      }
      const human = run(['telemetry', '--since', '90'], dir)
      assert.equal(human.status, 2)
      assert.match(human.stderr, /ancleto telemetry/)
      assert.match(human.stderr, /--since invalido/)
    })
  })

  it('--since filtra sesiones fuera de la ventana', () => {
    withDir((dir) => {
      const { env } = setupCliFixture(dir)
      const r = run(['telemetry', '--db', 'opencode.db', '--since', '1d', '--json'], dir, env)
      assert.equal(r.status, 0, r.stderr || r.stdout)
      const payload = JSON.parse(r.stdout)
      assert.equal(payload.scope.since, '1d')
      assert.deepEqual(payload.totals.sessions, { root: 1, child: 0 })
      assert.equal(payload.totals.assistantTurns, 1)
      assert.equal(payload.totals.toolCalls, 1)
      assert.equal(payload.casd.baselineComparable.range, '1d')
    })
  })

  it('base ausente sale 1 con DB_NOT_FOUND sin crear la base ni temporales', () => {
    withDir((dir) => {
      const tmpRoot = join(dir, 'tmp')
      mkdirSync(tmpRoot, { recursive: true })
      const env = { TEMP: tmpRoot, TMP: tmpRoot, TMPDIR: tmpRoot }
      const before = snapshotTree(dir)
      const r = run(['telemetry', '--db', 'no-existe.db', '--json'], dir, env)
      assert.equal(r.status, 1, r.stderr || r.stdout)
      const payload = JSON.parse(r.stdout)
      assert.equal(payload.ok, false)
      assert.equal(payload.error.code, 'DB_NOT_FOUND')
      assert.ok(payload.error.message.length > 0)
      assert.deepEqual(snapshotTree(dir), before)
      assert.deepEqual(readdirSync(tmpRoot), [])
    })
  })

  it('esquema no soportado y datos invalidos salen 1 sin metricas parciales', () => {
    withDir((dir) => {
      const tmpRoot = join(dir, 'tmp')
      mkdirSync(tmpRoot, { recursive: true })
      const env = { TEMP: tmpRoot, TMP: tmpRoot, TMPDIR: tmpRoot }

      const unsupportedPath = join(dir, 'unsupported.db')
      const unsupported = new DatabaseSync(unsupportedPath)
      unsupported.exec('CREATE TABLE otra (id INTEGER)')
      unsupported.close()
      const unsupportedRun = run(
        ['telemetry', '--db', 'unsupported.db', '--json'],
        dir,
        env
      )
      assert.equal(unsupportedRun.status, 1, unsupportedRun.stderr || unsupportedRun.stdout)
      const unsupportedPayload = JSON.parse(unsupportedRun.stdout)
      assert.equal(unsupportedPayload.ok, false)
      assert.equal(unsupportedPayload.error.code, 'SCHEMA_UNSUPPORTED')
      assert.equal(Object.hasOwn(unsupportedPayload, 'totals'), false)

      const badJsonPath = join(dir, 'bad-json.db')
      const badDb = buildOpencodeDatabase({
        dbPath: badJsonPath,
        schema: 'v2',
        data: {
          sessions: [
            {
              id: 's-root',
              parent_id: null,
              title: 'roto',
              directory: dir,
              time_created: Date.now() - DAY_MS,
              time_updated: Date.now() - DAY_MS + 1000
            }
          ],
          messages: [{ id: 'm-bad', session_id: 's-root', data: '{roto' }],
          parts: []
        }
      })
      badDb.close()
      const badRun = run(['telemetry', '--db', 'bad-json.db', '--json'], dir, env)
      assert.equal(badRun.status, 1, badRun.stderr || badRun.stdout)
      const badPayload = JSON.parse(badRun.stdout)
      assert.equal(badPayload.ok, false)
      assert.equal(badPayload.error.code, 'SCHEMA_INVALID')
      assert.equal(Object.hasOwn(badPayload, 'totals'), false)
      assert.deepEqual(readdirSync(tmpRoot), [], 'sin temporales tras errores')
    })
  })

  it('--prune-days controla los candidatos de poda de memory.db sin mutarla', () => {
    withDir((dir) => {
      const { env } = setupCliFixture(dir)
      const memoryPath = join(dir, '.ancleto', 'memory.db')
      const oldIso = new Date(Date.now() - 10 * DAY_MS).toISOString()
      createMemoryDatabase({
        memoryPath,
        rows: [
          {
            memory_key: 'rule-old',
            type: 'rule',
            status: 'active',
            content: 'contenido viejo',
            created_at: oldIso
          }
        ]
      })
      const before = snapshotTree(dir)
      const defaultRun = run(['telemetry', '--db', 'opencode.db', '--json'], dir, env)
      assert.equal(defaultRun.status, 0, defaultRun.stderr || defaultRun.stdout)
      const defaultPayload = JSON.parse(defaultRun.stdout)
      assert.equal(defaultPayload.memory.status, 'ok')
      assert.deepEqual(defaultPayload.memory.pruneCandidates, [])

      const prunedRun = run(
        ['telemetry', '--db', 'opencode.db', '--prune-days', '5', '--json'],
        dir,
        env
      )
      assert.equal(prunedRun.status, 0, prunedRun.stderr || prunedRun.stdout)
      const prunedPayload = JSON.parse(prunedRun.stdout)
      assert.equal(prunedPayload.scope.pruneDays, 5)
      assert.deepEqual(prunedPayload.memory.pruneCandidates, [
        {
          memory_key: 'rule-old',
          type: 'rule',
          createdAt: oldIso,
          reason: 'sin-citas'
        }
      ])
      assert.deepEqual(snapshotTree(dir), before, 'memory.db permanece sin cambios')
    })
  })

  it('acepta el esquema legacy con el mismo contrato de salida', () => {
    withDir((dir) => {
      const { env } = setupCliFixture(dir, { schema: 'legacy' })
      const r = run(['telemetry', '--db', 'opencode.db', '--json'], dir, env)
      assert.equal(r.status, 0, r.stderr || r.stdout)
      const payload = JSON.parse(r.stdout)
      assert.equal(payload.scope.schema, 'legacy')
      assert.deepEqual(payload.totals, EXPECTED_TOTALS)
    })
  })
})
