import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SECTIONS, SECTION_PRIORITY, compileContextPack, readSeedStatus } from '../src/core/context-pack.js'
import { runEnv } from './support/cli.js'

function withTree(fn, files = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ancleto-pack-'))
  try {
    for (const [rel, content] of Object.entries(files)) {
      const full = join(dir, rel)
      mkdirSync(join(full, '..'), { recursive: true })
      writeFileSync(full, content)
    }
    return fn(dir)
  } finally {
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
    } catch {
      // best effort
    }
  }
}

const DEPS = {
  readSeed: () => ({ state: 'MISSING', impact: 'none' }),
  searchMemory: () => ({ available: false, items: [] })
}

function fixture() {
  return {
    'PRODUCT.md': '# Product\n\n## Project Commands\n\n- **Lint**: `npm run lint`\n- **Tests**: `npm test`\n- **Typecheck**: not-configured\n',
    'aspec/specs/guard/spec.md': '### Requirement: Regla de commit acotado\n\n#### Scenario: X\n',
    'aspec/specs/other/spec.md': '### Requirement: Otra cosa\n',
    'aspec/changes/foo/proposal.md': '# Proposal foo\n',
    'aspec/changes/foo/specs/context-pack/spec.md': '### Requirement: Requisito delta foo\n',
    '.ancleto/machine-env.md': '# Machine Environment\n- generated_at: 2026-12-16T19:27:02.419Z\n## Shell\n- shell: Windows PowerShell 5.1\n## Line endings\n- eol: lf\n## Tools\n- rg: no disponible\n- node: disponible\n',
    'src/a.js': 'export function alpha() {\n  return 1\n}\nexport const beta = 2\n'
  }
}

describe('context-pack — compilador determinista', () => {
  it('emite las 8 secciones en orden fijo y JSON con los campos del contrato', () => {
    withTree((dir) => {
      const pack = compileContextPack({ rootDir: dir, topic: 'guard', deps: DEPS })
      assert.deepEqual(pack.sections, SECTIONS)
      assert.deepEqual(SECTIONS, ['state', 'specs', 'memory', 'env', 'diff', 'files', 'checks', 'seed'])
      assert.deepEqual(SECTION_PRIORITY, ['state', 'seed', 'checks', 'env', 'specs', 'memory', 'diff', 'files'])
      for (const key of ['topic', 'sections', 'budget', 'used', 'truncated', 'omitted', 'seed', 'content']) {
        assert.ok(Object.hasOwn(pack, key), `campo ${key}`)
      }
      assert.equal(pack.topic, 'guard')
      assert.equal(pack.truncated, false)
      assert.deepEqual(pack.omitted, [])
      let last = -1
      for (const name of SECTIONS) {
        const idx = pack.content.indexOf(`## ${name.toUpperCase()}\n`)
        assert.ok(idx > last, `seccion ${name} presente y en orden`)
        last = idx
      }
    })
  },)

  it('dos ejecuciones sobre el mismo arbol son byte-identicas y sin timestamps ni rutas absolutas', () => {
    withTree((dir) => {
      const files = fixture()
      for (const [rel, content] of Object.entries(files)) {
        const full = join(dir, rel)
        mkdirSync(join(full, '..'), { recursive: true })
        writeFileSync(full, content)
      }
      const a = compileContextPack({ rootDir: dir, topic: 'guard', deps: DEPS })
      const b = compileContextPack({ rootDir: dir, topic: 'guard', deps: DEPS })
      assert.equal(a.content, b.content)
      assert.equal(JSON.stringify(a), JSON.stringify(b))
      assert.equal(a.content.includes(dir), false, 'sin rutas absolutas')
      assert.doesNotMatch(a.content, /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/, 'sin timestamps')
      assert.equal(a.content.includes('generated_at'), false)
    })
  })

  it('presupuesto: dentro del budget no trunca; al exceder marca truncated y lista omitted', () => {
    withTree((dir) => {
      writeFileSync(join(dir, 'src-a.js'), 'x')
      const small = compileContextPack({ rootDir: dir, topic: 'guard', budget: 20, deps: DEPS })
      assert.equal(small.truncated, true)
      assert.ok(small.omitted.some((o) => o.reason === 'budget'))
      assert.ok(small.used <= small.budget)
      assert.ok(small.content.length <= small.budget * 4)

      const big = compileContextPack({ rootDir: dir, topic: 'guard', budget: 5000, deps: DEPS })
      assert.equal(big.truncated, false)
      assert.deepEqual(big.omitted, [])
      assert.ok(big.used <= big.budget)
    })
  })

  it('--scope restringe secciones y reporta las excluidas con reason scope', () => {
    withTree((dir) => {
      const pack = compileContextPack({ rootDir: dir, topic: 'guard', scope: ['specs', 'memory'], deps: DEPS })
      assert.deepEqual(pack.sections, ['specs', 'memory'])
      assert.match(pack.content, /## SPECS/)
      assert.match(pack.content, /## MEMORY/)
      assert.doesNotMatch(pack.content, /## STATE/)
      assert.doesNotMatch(pack.content, /## SEED/)
      const scopeOmitted = pack.omitted.filter((o) => o.reason === 'scope').map((o) => o.section)
      for (const name of ['state', 'env', 'diff', 'files', 'checks', 'seed']) {
        assert.ok(scopeOmitted.includes(name), `omitted scope ${name}`)
      }
      assert.equal(pack.truncated, false)
    })
  })

  it('STATE incluye estado, gates pendientes y proxima accion desde .state.json sin spawnear', () => {
    withTree((dir) => {
      const files = {
        ...fixture(),
        'aspec/changes/foo/.state.json': JSON.stringify({
          schemaVersion: 1,
          change: 'foo',
          state: 'contracted',
          events: [{ event: 'approve-contract', from: 'proposed', to: 'contracted', approved: true }]
        })
      }
      for (const [rel, content] of Object.entries(files)) {
        const full = join(dir, rel)
        mkdirSync(join(full, '..'), { recursive: true })
        writeFileSync(full, content)
      }
      const pack = compileContextPack({ rootDir: dir, topic: 'guard', change: 'foo', deps: DEPS })
      assert.match(pack.content, /state: contracted/)
      assert.match(pack.content, /pending gates: \(ninguna\)/)
      assert.match(pack.content, /next: commit-checkpoint \(coder\) - ancleto state transition commit-checkpoint --change foo/)
      assert.equal(pack.content.includes('(inicial inferido)'), false)
    })
  })

  it('STATE infiere estado inicial cuando falta .state.json y no lo crea', () => {
    withTree((dir) => {
      for (const [rel, content] of Object.entries(fixture())) {
        const full = join(dir, rel)
        mkdirSync(join(full, '..'), { recursive: true })
        writeFileSync(full, content)
      }
      const pack = compileContextPack({ rootDir: dir, topic: 'guard', change: 'foo', deps: DEPS })
      assert.match(pack.content, /state: proposed \(inicial inferido\)/)
      assert.match(pack.content, /pending gates: approve-contract/)
      assert.match(pack.content, /ancleto state transition approve-contract --change foo --approve/)
      assert.equal(existsSync(join(dir, 'aspec', 'changes', 'foo', '.state.json')), false)
    })
  })

  it('degrada explicitamente sin git, memoria, env ni seed', () => {
    withTree((dir) => {
      const pack = compileContextPack({ rootDir: dir, topic: 'vacio', deps: DEPS })
      assert.deepEqual(pack.sections, SECTIONS)
      assert.match(pack.content, /branch: no disponible \(sin \.git\)/)
      assert.match(pack.content, /no disponible \(sin \.ancleto\/memory\.db\)/)
      assert.match(pack.content, /no disponible \(sin \.ancleto\/machine-env\.md\)/)
      assert.match(pack.content, /no disponible \(sin PRODUCT\.md\)/)
      assert.match(pack.content, /no disponible \(sin \.git\)/)
      assert.equal(pack.seed.state, 'MISSING')
    })
  })

  it('CHECKS usa parseProjectCommands, ENV resume machine-env y MEMORY ordena items', () => {
    withTree((dir) => {
      for (const [rel, content] of Object.entries(fixture())) {
        const full = join(dir, rel)
        mkdirSync(join(full, '..'), { recursive: true })
        writeFileSync(full, content)
      }
      const deps = {
        readSeed: () => ({ state: 'READY', impact: 'none' }),
        searchMemory: () => ({
          available: true,
          items: [
            { memory_key: 'z-key', type: 'rule', preview: 'ultimo' },
            { memory_key: 'a-key', type: 'decision', preview: 'primero' }
          ]
        })
      }
      const pack = compileContextPack({ rootDir: dir, topic: 'guard', deps })
      assert.match(pack.content, /Lint: npm run lint/)
      assert.match(pack.content, /Tests: npm test/)
      assert.match(pack.content, /Typecheck: \(not-configured\)/)
      assert.match(pack.content, /shell: Windows PowerShell 5\.1/)
      assert.match(pack.content, /eol: lf/)
      assert.match(pack.content, /node: disponible/)
      const a = pack.content.indexOf('a-key')
      const z = pack.content.indexOf('z-key')
      assert.ok(a >= 0 && z > a, 'items de MEMORY ordenados por memory_key')
      assert.match(pack.content, /aspec\/specs\/guard\/spec\.md/)
    })
  })

  it('FILES usa --files y muestra outline file:line', () => {
    withTree((dir) => {
      writeFileSync(join(dir, 'a.js'), 'export function alpha() {\n}\nexport const beta = 1\n')
      const pack = compileContextPack({ rootDir: dir, topic: 'x', files: ['a.js'], deps: DEPS })
      assert.match(pack.content, /a\.js:1 export function alpha\(\)/)
      assert.match(pack.content, /a\.js:3 export const beta/)
    })
  })

  it('SPECS incluye delta del change pedido con --change', () => {
    withTree((dir) => {
      for (const [rel, content] of Object.entries(fixture())) {
        const full = join(dir, rel)
        mkdirSync(join(full, '..'), { recursive: true })
        writeFileSync(full, content)
      }
      const pack = compileContextPack({ rootDir: dir, topic: 'sin-match', change: 'foo', deps: DEPS })
      assert.match(pack.content, /delta aspec\/changes\/foo\/specs\/context-pack\/spec\.md/)
      assert.match(pack.content, /Requisito delta foo/)
    })
  })

  it('SEED usa discovery-freshness en proceso sin spawnear discovery --check', () => {
    const src = readFileSync(new URL('../src/core/context-pack.js', import.meta.url), 'utf8')
    assert.match(src, /from '\.\/discovery-freshness\.js'/)
    assert.doesNotMatch(src, /'discovery',\s*'--check'/)
    withTree((dir) => {
      assert.deepEqual(readSeedStatus(dir), { state: 'MISSING', impact: 'none' })
      mkdirSync(join(dir, 'docs', 'technical-discovery'), { recursive: true })
      writeFileSync(join(dir, 'docs', 'technical-discovery', 'index.md'), '# index\n')
      assert.deepEqual(readSeedStatus(dir), { state: 'PARTIAL', impact: 'none' })
      const docs = ['index.md', 'overview.md', 'setup.md', 'inventory.md', 'integrations.md', 'decisions.md', 'unknowns.md', 'units/_map.md']
      for (const d of docs) {
        const full = join(dir, 'docs', 'technical-discovery', d)
        mkdirSync(join(full, '..'), { recursive: true })
        if (d !== 'index.md') writeFileSync(full, `# ${d}\n`)
      }
      assert.deepEqual(readSeedStatus(dir), { state: 'STALE', impact: 'material' })
    })
  })

  it('STATE/DIFF/FILES parsean git status --porcelain -z con renames y paths con espacios/no-ASCII', () => {
    withTree((dir) => {
      const git = (args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8', shell: false, windowsHide: true })
      assert.equal(git(['init', '-q']).status, 0)
      mkdirSync(join(dir, 'src'), { recursive: true })
      writeFileSync(join(dir, 'src', 'old.js'), 'export function oldFn() {\n  return 1\n}\n')
      writeFileSync(join(dir, 'src', 'mod.js'), 'export const mod = 1\n')
      assert.equal(git(['add', '-A']).status, 0)
      assert.equal(git(['-c', 'user.email=test@example.com', '-c', 'user.name=Test', 'commit', '-q', '-m', 'init']).status, 0)
      assert.equal(git(['mv', 'src/old.js', 'src/new file.js']).status, 0)
      writeFileSync(join(dir, 'src', 'café file.js'), 'export const cafe = 1\n')
      writeFileSync(join(dir, 'src', 'mod.js'), 'export const mod = 2\n')
      writeFileSync(join(dir, 'src', 'staged.js'), 'export const staged = 1\n')
      assert.equal(git(['add', 'src/staged.js']).status, 0)

      const pack = compileContextPack({ rootDir: dir, topic: 'x', budget: 20000, deps: { searchMemory: DEPS.searchMemory } })
      assert.match(pack.content, /status: R  src\/old\.js -> src\/new file\.js/)
      assert.match(pack.content, /status:  M src\/mod\.js/)
      assert.match(pack.content, /status: A  src\/staged\.js/)
      assert.match(pack.content, /changed: src\/old\.js/)
      assert.match(pack.content, /changed: src\/new file\.js/)
      assert.match(pack.content, /changed: src\/café file\.js/)
      assert.equal(pack.content.includes('"src/'), false, 'sin comillas de quotepath residuales')
      assert.match(pack.content, /src\/new file\.js:1 export function oldFn\(\)/)
      assert.match(pack.content, /src\/café file\.js:1 export const cafe = 1/)
    })
  })

  it('readSeedStatus coincide con discovery --check en el mismo fixture', () => {
    const cli = fileURLToPath(new URL('../src/cli/index.js', import.meta.url))
    const check = (dir) => {
      const res = spawnSync(process.execPath, [cli, 'discovery', '--check'], { cwd: dir, encoding: 'utf8', env: runEnv() })
      const parsed = JSON.parse(res.stdout)
      return { state: parsed.state, impact: parsed.impact }
    }
    withTree((dir) => {
      assert.deepEqual(readSeedStatus(dir), { state: 'MISSING', impact: 'none' })
      assert.deepEqual(readSeedStatus(dir), check(dir))
      const outDir = join(dir, 'docs', 'technical-discovery')
      mkdirSync(outDir, { recursive: true })
      writeFileSync(join(outDir, 'index.md'), '# index\n')
      assert.deepEqual(readSeedStatus(dir), { state: 'PARTIAL', impact: 'none' })
      assert.deepEqual(readSeedStatus(dir), check(dir))
      const docs = ['index.md', 'overview.md', 'setup.md', 'inventory.md', 'integrations.md', 'decisions.md', 'unknowns.md', 'units/_map.md']
      for (const d of docs) {
        const full = join(outDir, d)
        mkdirSync(join(full, '..'), { recursive: true })
        if (d !== 'index.md') writeFileSync(full, `# ${d}\n`)
      }
      assert.deepEqual(readSeedStatus(dir), { state: 'STALE', impact: 'material' })
      assert.deepEqual(readSeedStatus(dir), check(dir))
    })
  })
})
