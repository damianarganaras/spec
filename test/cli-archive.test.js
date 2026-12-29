import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { run, withDir, snapshotTree } from './support/cli.js'

const DELTA = `# Delta: demo

## ADDED Requirements

### Requirement: Nueva capacidad

El sistema SHALL hacer algo.

#### Scenario: Caso base

- **WHEN** se ejecuta
- **THEN** responde
`

function makeChange(dir, slug = 'demo') {
  const changeDir = join(dir, 'aspec', 'changes', slug)
  mkdirSync(join(changeDir, 'specs', 'demo'), { recursive: true })
  writeFileSync(join(changeDir, 'proposal.md'), '# Proposal\n')
  writeFileSync(join(changeDir, 'specs', 'demo', 'spec.md'), DELTA)
  return changeDir
}

describe('CLI archive — determinista y fail-closed', () => {
  it('archive <slug> --approve --allow-stale --json archiva y reporta', () => {
    withDir((dir) => {
      makeChange(dir)
      const r = run(['archive', 'demo', '--approve', '--allow-stale', '--json'], dir)
      assert.equal(r.status, 0, r.stdout + r.stderr)
      const report = JSON.parse(r.stdout)
      assert.equal(report.allowStale, true)
      assert.equal(report.state, 'archived')
      assert.match(report.archivedTo, /^aspec\/changes\/archive\/\d{4}-\d{2}-\d{2}-demo$/)
      assert.equal(existsSync(join(dir, 'aspec', 'changes', 'demo')), false)
      assert.equal(existsSync(join(dir, report.archivedTo, '.state.json')), true)
    })
  })

  it('sin --approve falla con exit no-cero y cero escrituras', () => {
    withDir((dir) => {
      makeChange(dir)
      const before = snapshotTree(dir)
      const r = run(['archive', 'demo'], dir)
      assert.notEqual(r.status, 0)
      assert.match(r.stderr + r.stdout, /--approve/)
      assert.deepEqual(snapshotTree(dir), before)
    })
  })

  it('seed STALE material bloquea sin --allow-stale con exit no-cero', () => {
    withDir((dir) => {
      makeChange(dir)
      const before = snapshotTree(dir)
      const r = run(['archive', 'demo', '--approve'], dir)
      assert.notEqual(r.status, 0)
      assert.match(r.stderr + r.stdout, /preflight de seed fallido/)
      assert.deepEqual(snapshotTree(dir), before)
    })
  })

  it('fallo con --json tambien sale con exit no-cero y JSON parseable', () => {
    withDir((dir) => {
      makeChange(dir)
      const r = run(['archive', 'demo', '--approve', '--json'], dir)
      assert.equal(JSON.parse(r.stdout).code, 'SEED_GATE')
      assert.notEqual(r.status, 0, 'un fallo de archive debe salir con exit no-cero aunque emita JSON')
    })
  })

  it('target existente falla fail-closed', () => {
    withDir((dir) => {
      makeChange(dir)
      const today = new Date().toISOString().slice(0, 10)
      mkdirSync(join(dir, 'aspec', 'changes', 'archive', `${today}-demo`), { recursive: true })
      const r = run(['archive', 'demo', '--approve', '--allow-stale'], dir)
      assert.notEqual(r.status, 0)
      assert.match(r.stderr + r.stdout, /ya existe/)
      assert.equal(existsSync(join(dir, 'aspec', 'changes', 'demo', 'proposal.md')), true)
    })
  })

  it('--help imprime uso y no escribe', () => {
    withDir((dir) => {
      makeChange(dir)
      const before = snapshotTree(dir)
      const r = run(['archive', '--help'], dir)
      assert.equal(r.status, 0)
      assert.match(r.stdout, /ancleto archive <slug>/)
      assert.deepEqual(snapshotTree(dir), before)
      assert.deepEqual(readdirSync(join(dir, 'aspec', 'changes')), ['demo'])
    })
  })
})
