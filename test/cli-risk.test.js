import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { run, withDir, snapshotTree } from './support/cli.js'
import { TIERS } from '../src/core/tier-models.js'

const GIT_PROBE = spawnSync('git', ['--version'], { encoding: 'utf8' })
const GIT_READY = !GIT_PROBE.error && GIT_PROBE.status === 0

function git(args, cwd) {
  return spawnSync('git', args, { cwd, encoding: 'utf8', windowsHide: true })
}

function skipWithoutGit(t) {
  if (GIT_READY) return false
  t.skip('git no disponible')
  return true
}

function initRepo(dir) {
  const runGit = (args) => {
    const result = git(args, dir)
    assert.equal(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`)
    return result
  }
  runGit(['init', '-q'])
  runGit(['config', 'user.email', 'test@example.com'])
  runGit(['config', 'user.name', 'Test'])
  runGit(['config', 'commit.gpgsign', 'false'])
  runGit(['config', 'core.autocrlf', 'false'])
  return runGit
}

describe('cli risk', () => {
  it('--files documentales con --json reporta low/fast-lane con la forma esperada', () => {
    withDir((dir) => {
      const before = snapshotTree(dir)
      const r = run(['risk', '--files', 'docs/guia.md,README.md', '--json'], dir)
      assert.equal(r.status, 0, r.stderr || r.stdout)
      const payload = JSON.parse(r.stdout)
      assert.deepEqual(payload, {
        ok: true,
        risk: 'low',
        recommendedPath: 'fast-lane',
        paths: ['README.md', 'docs/guia.md'],
        signals: [
          {
            id: 'docs-allowlist',
            level: 'low',
            path: 'README.md',
            reason: 'ruta en allowlist documental'
          },
          {
            id: 'docs-allowlist',
            level: 'low',
            path: 'docs/guia.md',
            reason: 'documentacion markdown bajo docs/'
          }
        ],
        routing: {
          tier: 1,
          step: 'general',
          risk: 'low',
          reason: 'tier-1-simple',
          models: TIERS.normal
        }
      })
      assert.deepEqual(snapshotTree(dir), before, 'risk es read-only')
    })
  })

  it('--files de codigo o config reporta high/spec-required', () => {
    withDir((dir) => {
      const r = run(['risk', '--files', 'src/core/state.js', '--json'], dir)
      assert.equal(r.status, 0, r.stderr || r.stdout)
      const payload = JSON.parse(r.stdout)
      assert.equal(payload.ok, true)
      assert.equal(payload.risk, 'high')
      assert.equal(payload.recommendedPath, 'spec-required')
      assert.deepEqual(payload.paths, ['src/core/state.js'])
      assert.equal(payload.signals[0].id, 'implementation-path')
      assert.equal(payload.signals[0].level, 'high')
      assert.deepEqual(payload.routing, {
        tier: 2,
        step: 'implementation',
        risk: 'high',
        reason: 'tier-2-default',
        models: TIERS.normal
      })

      const config = run(['risk', '--files=package.json', '--json'], dir)
      assert.equal(config.status, 0, config.stderr || config.stdout)
      assert.equal(JSON.parse(config.stdout).risk, 'high')
      assert.equal(JSON.parse(config.stdout).signals[0].id, 'manifest-config')
      assert.deepEqual(JSON.parse(config.stdout).routing, {
        tier: 2,
        step: 'implementation',
        risk: 'high',
        reason: 'tier-2-default',
        models: TIERS.normal
      })
    })
  })

  it('--files de tests, rutas vacias o ambiguas fallan cerrado a medium/spec-required', () => {
    withDir((dir) => {
      const testPath = run(['risk', '--files', 'test/state.test.js', '--json'], dir)
      assert.equal(testPath.status, 0, testPath.stderr || testPath.stdout)
      const testPayload = JSON.parse(testPath.stdout)
      assert.equal(testPayload.risk, 'medium')
      assert.equal(testPayload.recommendedPath, 'spec-required')
      assert.equal(testPayload.signals[0].id, 'test-path')
      assert.deepEqual(testPayload.routing, {
        tier: 2,
        step: 'implementation',
        risk: 'medium',
        reason: 'tier-2-default',
        models: TIERS.normal
      })

      const empty = run(['risk', '--files', ',', '--json'], dir)
      assert.equal(empty.status, 0, empty.stderr || empty.stdout)
      const emptyPayload = JSON.parse(empty.stdout)
      assert.equal(emptyPayload.risk, 'medium')
      assert.equal(emptyPayload.recommendedPath, 'spec-required')
      assert.deepEqual(emptyPayload.paths, [])
      assert.equal(emptyPayload.signals[0].id, 'no-paths')

      const ambiguous = run(['risk', '--files', '../fuera', '--json'], dir)
      assert.equal(ambiguous.status, 0, ambiguous.stderr || ambiguous.stdout)
      const ambiguousPayload = JSON.parse(ambiguous.stdout)
      assert.equal(ambiguousPayload.risk, 'medium')
      assert.equal(ambiguousPayload.recommendedPath, 'spec-required')
      assert.deepEqual(ambiguousPayload.paths, [])
      assert.equal(ambiguousPayload.signals[0].id, 'unknown-path')
    })
  })

  it('sin --files en un entorno no git falla cerrado con GIT_UNAVAILABLE exit 2', () => {
    withDir((dir) => {
      const before = snapshotTree(dir)
      const r = run(['risk', '--json'], dir)
      assert.equal(r.status, 2, r.stdout)
      const payload = JSON.parse(r.stdout)
      assert.equal(payload.ok, false)
      assert.equal(payload.error.code, 'GIT_UNAVAILABLE')
      assert.ok(payload.error.message.length > 0)
      assert.deepEqual(snapshotTree(dir), before)
    })
  })

  it('flags invalidos salen 2 con INVALID_ARGS', () => {
    withDir((dir) => {
      const missingValue = run(['risk', '--files', '--json'], dir)
      assert.equal(missingValue.status, 2, missingValue.stdout)
      assert.equal(JSON.parse(missingValue.stdout).error.code, 'INVALID_ARGS')

      const unknown = run(['risk', '--archivo', 'README.md', '--json'], dir)
      assert.equal(unknown.status, 2, unknown.stdout)
      assert.equal(JSON.parse(unknown.stdout).error.code, 'INVALID_ARGS')
    })
  })

  it('--help sale 0, imprime el uso y no escribe archivos', () => {
    withDir((dir) => {
      const before = snapshotTree(dir)
      const r = run(['risk', '--help'], dir)
      assert.equal(r.status, 0)
      assert.match(r.stdout, /ancleto risk \[--files <csv>\] \[--base <ref>\] \[--json\]/)
      assert.match(r.stdout, /--files/)
      assert.match(r.stdout, /--base/)
      assert.deepEqual(snapshotTree(dir), before)
    })
  })

  it('sin --files usa el diff de HEAD e incluye untracked: doc low + codigo untracked escala a high', (t) => {
    if (skipWithoutGit(t)) return
    withDir((dir) => {
      const runGit = initRepo(dir)
      writeFileSync(join(dir, 'README.md'), '# Demo\n')
      mkdirSync(join(dir, 'docs'), { recursive: true })
      writeFileSync(join(dir, 'docs', 'guia.md'), '# Guia\n')
      runGit(['add', '-A'])
      runGit(['commit', '-q', '-m', 'init'])

      // Solo una edicion documental rastreada: diff de HEAD -> low/fast-lane.
      writeFileSync(join(dir, 'docs', 'guia.md'), '# Guia v2\n')
      const lowRun = run(['risk', '--json'], dir)
      assert.equal(lowRun.status, 0, lowRun.stderr || lowRun.stdout)
      const low = JSON.parse(lowRun.stdout)
      assert.equal(low.ok, true)
      assert.equal(low.risk, 'low')
      assert.equal(low.recommendedPath, 'fast-lane')
      assert.deepEqual(low.paths, ['docs/guia.md'])

      // Edicion documental permitida + archivo untracked de codigo: high/spec-required.
      writeFileSync(join(dir, 'README.md'), '# Demo v2\n')
      mkdirSync(join(dir, 'src'), { recursive: true })
      writeFileSync(join(dir, 'src', 'nuevo.js'), 'export const x = 1\n')
      const highRun = run(['risk', '--json'], dir)
      assert.equal(highRun.status, 0, highRun.stderr || highRun.stdout)
      const high = JSON.parse(highRun.stdout)
      assert.equal(high.ok, true)
      assert.equal(high.risk, 'high')
      assert.equal(high.recommendedPath, 'spec-required')
      assert.deepEqual(high.paths, ['README.md', 'docs/guia.md', 'src/nuevo.js'])
      assert.ok(high.signals.some((signal) => signal.id === 'docs-allowlist' && signal.path === 'README.md'))
      assert.ok(
        high.signals.some((signal) => signal.id === 'implementation-path' && signal.path === 'src/nuevo.js')
      )
    })
  })

  it('--base <ref> compara contra la ref, suma untracked y falla cerrado con ref invalida', (t) => {
    if (skipWithoutGit(t)) return
    withDir((dir) => {
      const runGit = initRepo(dir)
      writeFileSync(join(dir, 'README.md'), '# v1\n')
      mkdirSync(join(dir, 'docs'), { recursive: true })
      writeFileSync(join(dir, 'docs', 'guia.md'), '# Guia v1\n')
      runGit(['add', '-A'])
      runGit(['commit', '-q', '-m', 'base'])
      const base = runGit(['rev-parse', 'HEAD']).stdout.trim()
      writeFileSync(join(dir, 'docs', 'guia.md'), '# Guia v2\n')
      runGit(['add', 'docs/guia.md'])
      runGit(['commit', '-q', '-m', 'doc'])

      const baseRun = run(['risk', '--base', base, '--json'], dir)
      assert.equal(baseRun.status, 0, baseRun.stderr || baseRun.stdout)
      const payload = JSON.parse(baseRun.stdout)
      assert.equal(payload.ok, true)
      assert.equal(payload.risk, 'low')
      assert.equal(payload.recommendedPath, 'fast-lane')
      assert.deepEqual(payload.paths, ['docs/guia.md'])

      // La union con untracked tambien aplica cuando se pasa --base.
      writeFileSync(join(dir, 'extra.json'), '{}\n')
      const combinedRun = run(['risk', '--base', base, '--json'], dir)
      assert.equal(combinedRun.status, 0, combinedRun.stderr || combinedRun.stdout)
      const combined = JSON.parse(combinedRun.stdout)
      assert.equal(combined.risk, 'high')
      assert.equal(combined.recommendedPath, 'spec-required')
      assert.deepEqual(combined.paths, ['docs/guia.md', 'extra.json'])
      assert.ok(combined.signals.some((signal) => signal.id === 'manifest-config' && signal.path === 'extra.json'))

      const invalidBase = run(['risk', '--base', 'ref-inexistente-xyz', '--json'], dir)
      assert.equal(invalidBase.status, 2, invalidBase.stdout)
      const invalidPayload = JSON.parse(invalidBase.stdout)
      assert.equal(invalidPayload.ok, false)
      assert.equal(invalidPayload.error.code, 'GIT_UNAVAILABLE')
    })
  })
})
