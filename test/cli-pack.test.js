import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { runEnv } from './support/cli.js'

const TEST_DIR = dirname(fileURLToPath(import.meta.url))
const ROOT = join(TEST_DIR, '..')
const CLI = join(ROOT, 'src', 'cli', 'index.js')

function run(args, cwd) {
  return spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', env: runEnv() })
}

function withTree(fn, files = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ancleto-cli-pack-'))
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

function snapshot(dir) {
  const out = {}
  const walk = (base, rel = '') => {
    for (const e of readdirSync(base, { withFileTypes: true })) {
      const child = rel ? `${rel}/${e.name}` : e.name
      if (e.isDirectory()) walk(join(base, e.name), child)
      else out[child] = readFileSync(join(base, e.name)).toString('base64')
    }
  }
  walk(dir)
  return out
}

const FIXTURE = {
  'PRODUCT.md': '# P\n\n## Project Commands\n\n- **Lint**: `npm run lint`\n- **Tests**: `npm test`\n',
  'src/a.js': 'export function alpha() {\n  return 1\n}\n',
  'aspec/specs/context-pack/spec.md': '### Requirement: Compilador de contexto determinista\n'
}

describe('CLI pack — contrato de flags y salida', () => {
  it('--help y -h imprimen uso y terminan 0 sin escribir archivos', () => {
    withTree((dir) => {
      const before = snapshot(dir)
      for (const flag of ['--help', '-h']) {
        const r = run(['pack', flag], dir)
        assert.equal(r.status, 0)
        assert.match(r.stdout, /ancleto pack --topic/)
        assert.match(r.stdout, /--budget/)
        assert.match(r.stdout, /--scope/)
      }
      assert.deepEqual(snapshot(dir), before)
    }, FIXTURE)
  })

  it('sin --topic falla con exit no-cero y uso en stderr sin escribir', () => {
    withTree((dir) => {
      const before = snapshot(dir)
      const r = run(['pack'], dir)
      assert.notEqual(r.status, 0)
      assert.match(r.stderr, /ancleto pack --topic/)
      assert.deepEqual(snapshot(dir), before)
    }, FIXTURE)
  })

  it('flags invalidos (--budget, --scope, desconocido) fallan explicitamente', () => {
    withTree((dir) => {
      for (const args of [
        ['pack', '--topic', 'x', '--budget', '-1'],
        ['pack', '--topic', 'x', '--budget', 'abc'],
        ['pack', '--topic', 'x', '--scope', 'nope'],
        ['pack', '--topic', 'x', '--unknown']
      ]) {
        const r = run(args, dir)
        assert.notEqual(r.status, 0, args.join(' '))
        assert.match(r.stderr, /ancleto pack:/)
      }
    }, FIXTURE)
  })

  it('--json emite JSON parseable con campos y secciones en orden fijo', () => {
    withTree((dir) => {
      const r = run(['pack', '--topic', 'context-pack', '--json'], dir)
      assert.equal(r.status, 0, r.stderr)
      const parsed = JSON.parse(r.stdout)
      assert.equal(parsed.topic, 'context-pack')
      assert.deepEqual(parsed.sections, ['state', 'specs', 'memory', 'env', 'diff', 'files', 'checks', 'seed'])
      assert.equal(typeof parsed.budget, 'number')
      assert.equal(typeof parsed.used, 'number')
      assert.equal(parsed.truncated, false)
      assert.ok(Array.isArray(parsed.omitted))
      assert.equal(typeof parsed.seed.state, 'string')
      assert.equal(typeof parsed.content, 'string')
      assert.equal(r.stdout.includes(dir), false, 'sin rutas absolutas')
    }, FIXTURE)
  })

  it('salida texto contiene encabezados de seccion y dos corridas son byte-identicas', () => {
    withTree((dir) => {
      const a = run(['pack', '--topic', 'context-pack'], dir)
      const b = run(['pack', '--topic', 'context-pack'], dir)
      assert.equal(a.status, 0, a.stderr)
      assert.equal(a.stdout, b.stdout)
      const order = ['STATE', 'SPECS', 'MEMORY', 'ENV', 'DIFF', 'FILES', 'CHECKS', 'SEED']
      let last = -1
      for (const name of order) {
        const idx = a.stdout.indexOf(`## ${name}\n`)
        assert.ok(idx > last, `${name} en orden`)
        last = idx
      }
      assert.equal(a.stdout.includes(dir), false)
    }, FIXTURE)
  })

  it('--scope restringe secciones y reporta las excluidas', () => {
    withTree((dir) => {
      const r = run(['pack', '--topic', 'context-pack', '--scope', 'specs,memory', '--json'], dir)
      assert.equal(r.status, 0, r.stderr)
      const parsed = JSON.parse(r.stdout)
      assert.deepEqual(parsed.sections, ['specs', 'memory'])
      assert.doesNotMatch(parsed.content, /## STATE/)
      assert.match(parsed.content, /## SPECS/)
      assert.ok(parsed.omitted.some((o) => o.reason === 'scope' && o.section === 'state'))
      assert.equal(parsed.truncated, false)
    }, FIXTURE)
  })

  it('presupuesto chico marca truncated, lista omitted y no excede el budget', () => {
    withTree((dir) => {
      const r = run(['pack', '--topic', 'context-pack', '--budget', '25', '--json'], dir)
      assert.equal(r.status, 0, r.stderr)
      const parsed = JSON.parse(r.stdout)
      assert.equal(parsed.truncated, true)
      assert.ok(parsed.omitted.some((o) => o.reason === 'budget'))
      assert.ok(parsed.used <= 25)
      assert.ok(parsed.content.length <= 25 * 4)
    }, FIXTURE)
  })

  it('--files muestra referencias file:line', () => {
    withTree((dir) => {
      const r = run(['pack', '--topic', 'a', '--files', 'src/a.js'], dir)
      assert.equal(r.status, 0, r.stderr)
      assert.match(r.stdout, /src\/a\.js:1 export function alpha\(\)/)
    }, FIXTURE)
  })

  it('--change con .state.json incluye estado, gates y proxima accion en STATE', () => {
    withTree((dir) => {
      const r = run(['pack', '--topic', 'context-pack', '--change', 'foo', '--json'], dir)
      assert.equal(r.status, 0, r.stderr)
      const parsed = JSON.parse(r.stdout)
      assert.match(parsed.content, /change: foo/)
      assert.match(parsed.content, /state: contracted/)
      assert.match(parsed.content, /pending gates: \(ninguna\)/)
      assert.match(parsed.content, /next: commit-checkpoint .*ancleto state transition commit-checkpoint --change foo/)
    }, {
      ...FIXTURE,
      'aspec/changes/foo/proposal.md': '# Proposal foo\n',
      'aspec/changes/foo/.state.json': JSON.stringify({
        schemaVersion: 1,
        change: 'foo',
        state: 'contracted',
        events: [{ event: 'approve-contract', from: 'proposed', to: 'contracted', approved: true }]
      })
    })
  })

  it('--change sin .state.json muestra estado inicial inferido sin escribir', () => {
    withTree((dir) => {
      const r = run(['pack', '--topic', 'context-pack', '--change', 'foo', '--json'], dir)
      assert.equal(r.status, 0, r.stderr)
      const parsed = JSON.parse(r.stdout)
      assert.match(parsed.content, /state: proposed \(inicial inferido\)/)
      assert.match(parsed.content, /pending gates: approve-contract/)
      assert.equal(existsSync(join(dir, 'aspec', 'changes', 'foo', '.state.json')), false)
    }, {
      ...FIXTURE,
      'aspec/changes/foo/proposal.md': '# Proposal foo\n'
    })
  })

  it('degrada sin git, memoria, env ni seed sin romper', () => {
    withTree((dir) => {
      const r = run(['pack', '--topic', 'vacio'], dir)
      assert.equal(r.status, 0, r.stderr)
      assert.match(r.stdout, /## STATE/)
      assert.match(r.stdout, /## SEED/)
      assert.match(r.stdout, /no disponible \(sin \.git\)/)
      assert.equal(existsSync(join(dir, '.opencode')), false)
    })
  })
})
