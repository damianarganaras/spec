import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  QUALITY_REFERENCE,
  buildBaseline,
  collectOpencodeMetrics,
  collectRepoMetrics,
  measureFile,
  parseArgs,
  parseDebugPaths,
  parseDiscoveryCheck,
  parseSessionList,
  parseWorkingContext,
  renderMarkdown,
  summarizeStats
} from '../scripts/eval-baseline.mjs'

// Patron de test/working-context.test.js: node:test + mkdtempSync.
// La suite NO invoca el binario real `opencode`: inyecta runners falsos o
// aisla PATH para que el CLI no alcance OpenCode ni las DBs del repo.
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SCRIPT = join(ROOT, 'scripts', 'eval-baseline.mjs')

function withTempDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'ancleto-eval-baseline-'))
  try {
    return fn(dir)
  } finally {
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
    } catch {
      // best effort: en Windows los handles pueden tardar en liberarse
    }
  }
}

function writeFixture(root, rel, content) {
  const abs = join(root, rel)
  mkdirSync(dirname(abs), { recursive: true })
  writeFileSync(abs, content)
}

const ok = (stdout = '') => ({ status: 0, error: null, stdout, stderr: '' })
const failSpawn = (message = 'spawnSync opencode ENOENT') => ({
  status: null,
  error: new Error(message),
  stdout: '',
  stderr: ''
})

function makeRunner(handlers = {}) {
  const calls = []
  function runner(command, args = [], options = {}) {
    calls.push({ command, args: [...args], options })
    const handler = handlers[command]
    if (!handler) return failSpawn(`spawnSync ${command} ENOENT`)
    return handler(args, options)
  }
  return { runner, calls }
}

const STATS_PAYLOAD = {
  range: '30d',
  sessions: 4,
  prompts: 10,
  steps: 22,
  activeDays: 3,
  tokens: { input: 1000, output: 200, reasoning: 50, cache: { read: 300, write: 40 } },
  cost: 0.42,
  tools: { totals: { calls: 7, succeeded: 5, failed: 2, unfinished: 1 } },
  models: { 'm-a': {}, 'm-b': {} }
}

const STATS_SUMMARY = {
  range: '30d',
  sessions: 4,
  prompts: 10,
  steps: 22,
  activeDays: 3,
  tokens: { input: 1000, output: 200, reasoning: 50, cacheRead: 300, cacheWrite: 40 },
  cost: 0.42,
  tools: { calls: 7, succeeded: 5, failed: 2, unfinished: 1 },
  modelsCount: 2
}

function opencodeHandler(overrides = {}) {
  const stats = overrides.stats ?? ok(JSON.stringify(STATS_PAYLOAD))
  const sessions = overrides.sessions ?? ok('ses_a\nses_b\nnoise\n')
  const paths = overrides.paths ?? ok('data /tmp/data\nconfig /tmp/config\n')
  const version = overrides.version ?? ok('1.4.0\n')
  return (args) => {
    if (args[0] === '--version') return version
    if (args[0] === 'stats') return stats
    if (args[0] === 'session' && args[1] === 'list') return sessions
    if (args[0] === 'debug' && args[1] === 'paths') return paths
    return failSpawn(`argumentos inesperados: ${args.join(' ')}`)
  }
}

function gitSuccessHandler(args) {
  if (args[0] === 'rev-parse' && args[1] === 'HEAD') return ok('abc123\n')
  if (args[0] === 'branch' && args[1] === '--show-current') return ok('chore/test\n')
  if (args[0] === 'log') return ok('c1\nc2\n\n')
  return failSpawn(`git inesperado: ${args.join(' ')}`)
}

const DISCOVERY_OK = JSON.stringify({
  state: 'FRESH',
  impact: 'none',
  changedAreas: [],
  materialReasons: [],
  affectedDocs: [],
  message: 'seed al día'
})

const WC_BLOCK = '<ProjectMemoryRules>\n- [rule-a] contenido\n- [rule-b] contenido\n</ProjectMemoryRules>\n'

describe('eval-baseline — parseWorkingContext', () => {
  it('extrae reglas incluidas dentro de <ProjectMemoryRules> y mide bytes/lines', () => {
    const raw = '<ProjectMemoryRules>\n- [rule-a] contenido\n- [rule-b] contenido\n</ProjectMemoryRules>\n'
    assert.deepEqual(parseWorkingContext(raw), {
      path: '.ancleto/working-context.md',
      exists: true,
      bytes: Buffer.byteLength(raw, 'utf8'),
      lines: 4,
      rulesIncluded: 2,
      includedKeys: ['rule-a', 'rule-b'],
      rulesOmitted: 0,
      omittedKeys: [],
      truncated: false
    })
  })

  it('reporta truncation con conteo y claves omitidas del warning', () => {
    const raw = '<ProjectMemoryRules>\n- [rule-a] contenido\n</ProjectMemoryRules>\n' +
      '<ContextOverflowWarning>Context truncated due to size limits. 2 rules omitted. Omitted: rule-z, rule-y. Delegate one Recall to @memory-keeper</ContextOverflowWarning>\n'
    const parsed = parseWorkingContext(raw)
    assert.equal(parsed.truncated, true)
    assert.equal(parsed.rulesIncluded, 1)
    assert.deepEqual(parsed.includedKeys, ['rule-a'])
    assert.equal(parsed.rulesOmitted, 2)
    assert.deepEqual(parsed.omittedKeys, ['rule-z', 'rule-y'])
  })

  it('acepta conteo sin listado y usa el fallback de claves cuando falta el conteo', () => {
    const countOnly = '<ProjectMemoryRules>\n- [rule-a] contenido\n</ProjectMemoryRules>\n' +
      '<ContextOverflowWarning>3 rules omitted.</ContextOverflowWarning>\n'
    const onlyCount = parseWorkingContext(countOnly)
    assert.equal(onlyCount.truncated, true)
    assert.equal(onlyCount.rulesOmitted, 3)
    assert.deepEqual(onlyCount.omittedKeys, [])

    const listOnly = '<ProjectMemoryRules>\n- [rule-a] contenido\n</ProjectMemoryRules>\n' +
      '<ContextOverflowWarning>Context truncated due to size limits. Omitted: solo-key. Delegate one Recall to @memory-keeper</ContextOverflowWarning>\n'
    const onlyList = parseWorkingContext(listOnly)
    assert.equal(onlyList.truncated, true)
    assert.equal(onlyList.rulesOmitted, 1)
    assert.deepEqual(onlyList.omittedKeys, ['solo-key'])
  })

  it('sin bloque XML usa el texto completo como fuente de reglas', () => {
    const raw = '- [loose-a] texto\n- [loose-b] otro\n'
    const parsed = parseWorkingContext(raw)
    assert.deepEqual(parsed.includedKeys, ['loose-a', 'loose-b'])
    assert.equal(parsed.rulesIncluded, 2)
    assert.equal(parsed.lines, 2)
    assert.equal(parsed.truncated, false)
  })
})

describe('eval-baseline — parseDiscoveryCheck', () => {
  it('mapea el JSON valido de discovery --check', () => {
    const text = JSON.stringify({
      state: 'FRESH',
      impact: 'none',
      changedAreas: ['agents/a.md'],
      materialReasons: [{ reason: 'x' }],
      affectedDocs: ['docs/a.md'],
      message: 'ok'
    })
    assert.deepEqual(parseDiscoveryCheck(text), {
      ok: true,
      error: null,
      state: 'FRESH',
      impact: 'none',
      changedAreasCount: 1,
      changedAreas: ['agents/a.md'],
      materialReasons: [{ reason: 'x' }],
      affectedDocs: ['docs/a.md'],
      message: 'ok'
    })
  })

  it('JSON sin campos o null resuelve defaults sin lanzar', () => {
    assert.deepEqual(parseDiscoveryCheck('{}'), {
      ok: true,
      error: null,
      state: null,
      impact: null,
      changedAreasCount: 0,
      changedAreas: [],
      materialReasons: [],
      affectedDocs: [],
      message: null
    })
    const fromNull = parseDiscoveryCheck('null')
    assert.equal(fromNull.ok, true)
    assert.equal(fromNull.state, null)
    assert.equal(fromNull.changedAreasCount, 0)
  })

  it('JSON invalido devuelve ok:false con error de salida invalida', () => {
    const result = parseDiscoveryCheck('{ roto')
    assert.deepEqual(Object.keys(result).sort(), ['error', 'ok'])
    assert.equal(result.ok, false)
    assert.match(result.error, /^salida JSON inválida: /)
  })
})

describe('eval-baseline — summarizeStats', () => {
  it('mapea tokens, cache, herramientas, costo y modelos', () => {
    assert.deepEqual(summarizeStats(STATS_PAYLOAD), STATS_SUMMARY)
  })

  it('entrada ausente o no objeto devuelve null', () => {
    for (const value of [null, undefined, 'texto', 42]) {
      assert.equal(summarizeStats(value), null, String(value))
    }
  })

  it('objeto vacio o parcial completa con null y cuenta modelos', () => {
    assert.deepEqual(summarizeStats({}), {
      range: null,
      sessions: null,
      prompts: null,
      steps: null,
      activeDays: null,
      tokens: { input: null, output: null, reasoning: null, cacheRead: null, cacheWrite: null },
      cost: null,
      tools: { calls: null, succeeded: null, failed: null, unfinished: null },
      modelsCount: null
    })
    assert.equal(summarizeStats({ models: ['a', 'b', 'c'] }).modelsCount, 3)
    assert.equal(summarizeStats({ cost: '0.10' }).cost, null)
  })
})

describe('eval-baseline — parseDebugPaths, parseSessionList y measureFile', () => {
  it('parseDebugPaths separa clave y ruta ignorando lineas vacias', () => {
    assert.deepEqual(parseDebugPaths('data /a/b\nconfig /c d\n\n'), { data: '/a/b', config: '/c d' })
    assert.deepEqual(parseDebugPaths(''), {})
  })

  it('parseSessionList cuenta solo lineas que empiezan con ses_', () => {
    assert.equal(parseSessionList('ses_abc titulo\nnoise\n  ses_def otro\n'), 2)
    assert.equal(parseSessionList(''), 0)
  })

  it('measureFile mide archivos existentes y devuelve forma de ausente', () => {
    withTempDir((dir) => {
      const content = '# alpha\nline two\n'
      writeFixture(dir, 'agents/alpha.md', content)
      assert.deepEqual(measureFile(dir, 'agents/alpha.md'), {
        path: 'agents/alpha.md',
        exists: true,
        bytes: Buffer.byteLength(content, 'utf8'),
        lines: 2
      })
      assert.deepEqual(measureFile(dir, 'agents/nope.md'), {
        path: 'agents/nope.md',
        exists: false,
        bytes: null,
        lines: null
      })
    })
  })
})

describe('eval-baseline — collectOpencodeMetrics con runner inyectado', () => {
  it('recolecta version, stats, sesiones y debug paths', () => {
    const { runner, calls } = makeRunner({ opencode: opencodeHandler() })
    const metrics = collectOpencodeMetrics({ runner, cwd: 'sin-uso' })
    assert.deepEqual(metrics.binary, { ok: true, version: '1.4.0', error: null })
    for (const key of ['stats30d', 'stats7d', 'statsProject']) {
      assert.equal(metrics[key].ok, true, key)
      assert.equal(metrics[key].error, null, key)
      assert.deepEqual(metrics[key].summary, STATS_SUMMARY, key)
    }
    assert.deepEqual(metrics.sessions, { ok: true, status: 0, count: 2, error: null })
    assert.deepEqual(metrics.debugPaths, {
      ok: true,
      status: 0,
      paths: { data: '/tmp/data', config: '/tmp/config' },
      error: null
    })
    const statsCalls = calls
      .filter((call) => call.command === 'opencode' && call.args[0] === 'stats')
      .map((call) => call.args.join(' '))
    assert.deepEqual(statsCalls, [
      'stats --days 30 --models --tools --cost --json',
      'stats --days 7 --models --tools --cost --json',
      'stats --project . --models --tools --cost --json'
    ])
  })

  it('sin opencode disponible degrada cada metrica a ok:false', () => {
    const { runner } = makeRunner({})
    assert.deepEqual(collectOpencodeMetrics({ runner, cwd: 'sin-uso' }), {
      binary: { ok: false, version: null, error: 'spawnSync opencode ENOENT' },
      stats30d: { ok: false, status: null, error: 'spawnSync opencode ENOENT', summary: null, data: null },
      stats7d: { ok: false, status: null, error: 'spawnSync opencode ENOENT', summary: null, data: null },
      statsProject: { ok: false, status: null, error: 'spawnSync opencode ENOENT', summary: null, data: null },
      sessions: { ok: false, status: null, count: null, error: 'spawnSync opencode ENOENT' },
      debugPaths: { ok: false, status: null, paths: {}, error: 'spawnSync opencode ENOENT' }
    })
  })

  it('runner que lanza no propaga y stats con JSON invalido queda ok:false', () => {
    const throwing = collectOpencodeMetrics({ runner: () => { throw new Error('boom') }, cwd: 'sin-uso' })
    assert.equal(throwing.binary.ok, false)
    assert.equal(throwing.binary.error, 'boom')
    assert.equal(throwing.stats30d.ok, false)
    assert.equal(throwing.sessions.ok, false)
    assert.deepEqual(throwing.debugPaths.paths, {})

    const { runner } = makeRunner({
      opencode: (args) => {
        if (args[0] === '--version') return ok('1.4.0\n')
        if (args[0] === 'stats') return ok('no-es-json')
        return failSpawn()
      }
    })
    const invalid = collectOpencodeMetrics({ runner, cwd: 'sin-uso' })
    assert.equal(invalid.binary.ok, true)
    assert.equal(invalid.binary.version, '1.4.0')
    for (const key of ['stats30d', 'stats7d', 'statsProject']) {
      assert.equal(invalid[key].ok, false, key)
      assert.equal(invalid[key].summary, null, key)
      assert.equal(invalid[key].data, null, key)
      assert.match(invalid[key].error, /^salida JSON inválida:/, key)
    }
  })
})

describe('eval-baseline — collectRepoMetrics con fixture temporal', () => {
  const ALPHA = '# alpha\nline two\n'
  const BETA = '# beta\n'

  function seedRepo(dir, { withWorkingContext = true } = {}) {
    writeFixture(dir, 'aspec/specs/cap-a/spec.md', '# cap a\n')
    writeFixture(dir, 'aspec/specs/cap-b/spec.md', '# cap b\n')
    writeFixture(dir, 'aspec/changes/archive/old-one/proposal.md', '# old\n')
    writeFixture(dir, 'agents/alpha.md', ALPHA)
    writeFixture(dir, 'agents/beta.md', BETA)
    if (withWorkingContext) writeFixture(dir, '.ancleto/working-context.md', WC_BLOCK)
  }

  it('mide repo, tamaños, working-context, discovery y git', () => {
    withTempDir((dir) => {
      seedRepo(dir)
      const { runner } = makeRunner({
        node: () => ok(DISCOVERY_OK),
        git: gitSuccessHandler
      })
      const repo = collectRepoMetrics({ runner, cwd: dir })
      assert.deepEqual(repo.capabilities, { count: 2, names: ['cap-a', 'cap-b'] })
      assert.deepEqual(repo.archivedChanges, { count: 1, mostRecent: ['old-one'] })
      assert.deepEqual(repo.sizes.orchestrator, {
        path: 'agents/orchestrator.md',
        exists: false,
        bytes: null,
        lines: null
      })
      assert.equal(repo.sizes.agentsTotal.count, 2)
      assert.equal(repo.sizes.agentsTotal.bytes, Buffer.byteLength(ALPHA, 'utf8') + Buffer.byteLength(BETA, 'utf8'))
      assert.equal(repo.sizes.agentsTotal.lines, 3)
      assert.deepEqual(repo.sizes.agentsTotal.files.map((file) => file.path), ['agents/alpha.md', 'agents/beta.md'])
      assert.deepEqual(repo.sizes.workingContext, parseWorkingContext(WC_BLOCK))
      assert.deepEqual(repo.discoveryCheck, {
        ok: true,
        error: null,
        state: 'FRESH',
        impact: 'none',
        changedAreasCount: 0,
        changedAreas: [],
        materialReasons: [],
        affectedDocs: [],
        message: 'seed al día',
        exitCode: 0
      })
      assert.deepEqual(repo.qualityReference, QUALITY_REFERENCE)
      assert.deepEqual(repo.git, {
        head: 'abc123',
        branch: 'chore/test',
        commitsLast7Days: { ok: true, count: 2, error: null },
        commitsLast30Days: { ok: true, count: 2, error: null }
      })
    })
  })

  it('working-context ausente y discovery --check fallido quedan registrados sin lanzar', () => {
    withTempDir((dir) => {
      seedRepo(dir, { withWorkingContext: false })
      const { runner } = makeRunner({
        node: () => ({ status: 2, error: null, stdout: '', stderr: 'discovery fallo\n' }),
        git: gitSuccessHandler
      })
      const repo = collectRepoMetrics({ runner, cwd: dir })
      assert.deepEqual(repo.sizes.workingContext, {
        path: '.ancleto/working-context.md',
        exists: false,
        bytes: null,
        lines: null,
        rulesIncluded: 0,
        includedKeys: [],
        rulesOmitted: 0,
        omittedKeys: [],
        truncated: false
      })
      assert.deepEqual(repo.discoveryCheck, {
        ok: false,
        exitCode: 2,
        error: 'discovery fallo',
        state: null,
        impact: null,
        changedAreasCount: 0,
        changedAreas: [],
        materialReasons: [],
        affectedDocs: [],
        message: null
      })
    })
  })

  it('discovery --check con JSON roto marca ok:false conservando el exitCode', () => {
    withTempDir((dir) => {
      seedRepo(dir)
      const { runner } = makeRunner({
        node: () => ok('{ roto'),
        git: gitSuccessHandler
      })
      const repo = collectRepoMetrics({ runner, cwd: dir })
      assert.equal(repo.discoveryCheck.ok, false)
      assert.equal(repo.discoveryCheck.exitCode, 0)
      assert.match(repo.discoveryCheck.error, /^salida JSON inválida: /)
    })
  })

  it('capability ausente en el fixture reporta conteos en cero sin fallar', () => {
    withTempDir((dir) => {
      const { runner } = makeRunner({
        node: () => ok('{}'),
        git: gitSuccessHandler
      })
      const repo = collectRepoMetrics({ runner, cwd: dir })
      assert.deepEqual(repo.capabilities, { count: 0, names: [] })
      assert.deepEqual(repo.archivedChanges, { count: 0, mostRecent: [] })
      assert.equal(repo.sizes.agentsTotal.count, 0)
      assert.equal(repo.sizes.workingContext.exists, false)
      assert.equal(repo.discoveryCheck.ok, true)
    })
  })
})

describe('eval-baseline — buildBaseline y renderMarkdown', () => {
  const ALPHA = '# alpha\nline two\n'
  const BETA = '# beta\n'

  function seedRepo(dir, { withWorkingContext = true } = {}) {
    writeFixture(dir, 'aspec/specs/cap-a/spec.md', '# cap a\n')
    writeFixture(dir, 'aspec/specs/cap-b/spec.md', '# cap b\n')
    writeFixture(dir, 'aspec/changes/archive/old-one/proposal.md', '# old\n')
    writeFixture(dir, 'agents/alpha.md', ALPHA)
    writeFixture(dir, 'agents/beta.md', BETA)
    if (withWorkingContext) writeFixture(dir, '.ancleto/working-context.md', WC_BLOCK)
  }

  it('arma el snapshot esperado y el markdown con datos disponibles', () => {
    withTempDir((dir) => {
      seedRepo(dir)
      const { runner } = makeRunner({
        opencode: opencodeHandler(),
        node: () => ok(DISCOVERY_OK),
        git: gitSuccessHandler
      })
      const snapshot = buildBaseline({ cwd: dir, runner, now: new Date('2026-01-02T03:04:05.000Z') })
      assert.deepEqual(Object.keys(snapshot), ['schemaVersion', 'generatedAt', 'opencode', 'repo'])
      assert.equal(snapshot.schemaVersion, 1)
      assert.equal(snapshot.generatedAt, '2026-01-02T03:04:05.000Z')
      assert.equal(snapshot.opencode.binary.ok, true)
      assert.equal(snapshot.repo.discoveryCheck.ok, true)

      const md = renderMarkdown(snapshot)
      assert.match(md, /^# Baseline eval-driven T1\n/)
      assert.match(md, /- generatedAt: 2026-01-02T03:04:05\.000Z/)
      assert.match(md, /- schemaVersion: 1/)
      assert.match(md, /- git HEAD: abc123 \(branch: chore\/test\)/)
      assert.match(md, /- commits últimos 7d\/30d: 2 \/ 2/)
      assert.match(md, /- capabilities en `aspec\/specs\/`: 2/)
      assert.match(md, /- changes archivados en `aspec\/changes\/archive\/`: 1/)
      assert.match(md, /\| Archivo \| Líneas \| Bytes \|/)
      assert.match(md, /\| agents\/orchestrator\.md \| n\/d \| n\/d \|/)
      assert.match(md, new RegExp(`\\| agents/\\*\\.md \\(2 archivos, suma\\) \\| 3 \\| ${Buffer.byteLength(ALPHA, 'utf8') + Buffer.byteLength(BETA, 'utf8')} \\|`))
      assert.match(md, /- working-context: reglas incluidas=2, omitidas=0, truncated=false/)
      assert.match(md, /- state: FRESH/)
      assert.match(md, /- impact: none/)
      assert.match(md, /- changedAreas: 0/)
      assert.match(md, /- materialReasons: \(ninguna\)/)
      assert.match(md, /- affectedDocs: 0 \(\)/)
      assert.match(md, /- Q = \(1-RR\)\(1-escapes\) — baseline T0 \(2026-10-14\): RR=0\.1, escapes=0 → Q=0\.90/)
      assert.match(md, /- origen: .*token-budget\.q-metric-definition/)
      assert.match(md, /- versión: 1\.4\.0/)
      assert.match(md, /- \*\*stats 30d\*\*: sessions=4, prompts=10, steps=22, tokens\(in=1000, out=200, reasoning=50, cacheRead=300\), cost=0\.42, tools\(calls=7, failed=2\)/)
      assert.equal(md.match(/sessions=4, prompts=10/g).length, 3, 'stats 30d, 7d y proyecto')
      assert.match(md, /- session list: 2 sesiones/)
      assert.match(md, /- debug paths: data=\/tmp\/data, config=\/tmp\/config/)
      assert.match(md, /> Snapshot read-only: no muta `opencode\.db` ni `\.ancleto\/memory\.db`\./)
    })
  })

  it('sin opencode, sin git y sin working-context renderiza el fallback legible', () => {
    withTempDir((dir) => {
      seedRepo(dir, { withWorkingContext: false })
      const { runner } = makeRunner({})
      const snapshot = buildBaseline({ cwd: dir, runner, now: 'fixed' })
      assert.equal(snapshot.generatedAt, 'fixed')
      const md = renderMarkdown(snapshot)
      assert.match(md, /- git HEAD: n\/d \(branch: n\/d\)/)
      assert.match(md, /- commits últimos 7d\/30d: n\/d \/ n\/d/)
      assert.match(md, /- working-context: ausente en disco/)
      assert.match(md, /- no disponible: spawnSync node ENOENT/)
      assert.match(md, /- versión: no disponible/)
      assert.match(md, /- \*\*stats 30d\*\*: no disponible \(spawnSync opencode ENOENT\)/)
      assert.match(md, /- session list: no disponible \(spawnSync opencode ENOENT\)/)
      assert.match(md, /- debug paths: no disponible \(spawnSync opencode ENOENT\)/)
      assert.match(md, /\| src\/cli\/index\.js \| n\/d \| n\/d \|/)
      assert.match(md, /> Snapshot read-only: no muta `opencode\.db` ni `\.ancleto\/memory\.db`\./)
    })
  })
})

describe('eval-baseline — parseArgs', () => {
  it('sin argumentos devuelve ambos destinos en null', () => {
    assert.deepEqual(parseArgs([]), { out: null, markdownOut: null })
  })

  it('acepta --out y --markdown-out con sus valores', () => {
    assert.deepEqual(parseArgs(['--out', 'a.json']), { out: 'a.json', markdownOut: null })
    assert.deepEqual(parseArgs(['--markdown-out', 'b.md']), { out: null, markdownOut: 'b.md' })
    assert.deepEqual(
      parseArgs(['--out', 'a.json', '--markdown-out', 'b.md']),
      { out: 'a.json', markdownOut: 'b.md' }
    )
  })

  it('rechaza flag sin valor o desconocido devolviendo null', () => {
    for (const argv of [['--out'], ['--markdown-out'], ['--desconocido'], ['--out', 'a.json', 'extra']]) {
      assert.equal(parseArgs(argv), null, argv.join(' '))
    }
  })
})

describe('eval-baseline — CLI aislado de OpenCode', () => {
  // PATH apunta a un directorio vacio para que el runner por defecto no
  // encuentre `opencode`, `node` ni `git`: la salida debe seguir siendo JSON
  // valido (fallback gracioso) sin tocar OpenCode ni las DBs reales.
  function runCli(args, cwd, emptyPath) {
    return spawnSync(process.execPath, [SCRIPT, ...args], {
      cwd,
      env: { ...process.env, PATH: emptyPath },
      encoding: 'utf8',
      timeout: 30000
    })
  }

  it('sin flags imprime JSON valido por stdout y no escribe archivos', () => {
    withTempDir((dir) => {
      const emptyPath = join(dir, 'empty-bin')
      mkdirSync(emptyPath)
      const res = runCli([], dir, emptyPath)
      assert.equal(res.status, 0)
      const snapshot = JSON.parse(res.stdout)
      assert.equal(snapshot.schemaVersion, 1)
      assert.equal(Number.isNaN(Date.parse(snapshot.generatedAt)), false)
      assert.equal(snapshot.opencode.binary.ok, false)
      assert.equal(snapshot.repo.discoveryCheck.ok, false)
      assert.deepEqual(readdirSync(dir), ['empty-bin'])
    })
  })

  it('--out y --markdown-out escriben los archivos pedidos (creando directorios)', () => {
    withTempDir((dir) => {
      const emptyPath = join(dir, 'empty-bin')
      mkdirSync(emptyPath)
      const res = runCli(['--out', 'out/baseline.json', '--markdown-out', 'out/baseline.md'], dir, emptyPath)
      assert.equal(res.status, 0)
      assert.equal(res.stdout, '')
      const outJson = join(dir, 'out', 'baseline.json')
      const outMd = join(dir, 'out', 'baseline.md')
      assert.equal(existsSync(outJson), true)
      assert.equal(existsSync(outMd), true)
      assert.equal(JSON.parse(readFileSync(outJson, 'utf8')).schemaVersion, 1)
      const md = readFileSync(outMd, 'utf8')
      assert.match(md, /^# Baseline eval-driven T1/)
      assert.match(md, /## Repositorio/)
      assert.match(md, /## OpenCode local/)
      assert.match(md, /> Snapshot read-only/)
    })
  })

  it('--markdown-out sin --out mantiene el JSON por stdout', () => {
    withTempDir((dir) => {
      const emptyPath = join(dir, 'empty-bin')
      mkdirSync(emptyPath)
      const res = runCli(['--markdown-out', 'only.md'], dir, emptyPath)
      assert.equal(res.status, 0)
      assert.equal(JSON.parse(res.stdout).schemaVersion, 1)
      assert.match(readFileSync(join(dir, 'only.md'), 'utf8'), /^# Baseline eval-driven T1/)
    })
  })

  it('argumentos invalidos salen con codigo 1 y muestran el uso', () => {
    withTempDir((dir) => {
      const emptyPath = join(dir, 'empty-bin')
      mkdirSync(emptyPath)
      for (const args of [['--out'], ['--desconocido']]) {
        const res = runCli(args, dir, emptyPath)
        assert.equal(res.status, 1, args.join(' '))
        assert.equal(res.stdout, '', args.join(' '))
        assert.match(res.stderr, /uso: eval-baseline/)
      }
    })
  })
})
