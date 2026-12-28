import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SECTIONS, SECTION_PRIORITY, compileContextPack } from '../src/core/context-pack.js'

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
})
