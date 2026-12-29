import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { run, withDir, snapshotTree } from './support/cli.js'
import { readState, nextAction } from '../src/core/state.js'

function makeChange(dir, slug) {
  const changeDir = join(dir, 'aspec', 'changes', slug)
  mkdirSync(changeDir, { recursive: true })
  writeFileSync(join(changeDir, 'proposal.md'), '# Proposal\n')
  return changeDir
}

describe('CLI state — contrato JSON, transiciones y fail-closed', () => {
  it('state --json expone state y pendingGates sin crear .state.json', () => {
    withDir((dir) => {
      makeChange(dir, 'demo')
      const r = run(['state', '--change', 'demo', '--json'], dir)
      assert.equal(r.status, 0, r.stdout + r.stderr)
      const payload = JSON.parse(r.stdout)
      assert.equal(payload.change, 'demo')
      assert.equal(payload.state, 'proposed')
      assert.ok(payload.pendingGates.includes('approve-contract'))
      assert.equal(payload.inferred, true)
      assert.equal(existsSync(join(dir, 'aspec', 'changes', 'demo', '.state.json')), false)
    })
  })

  it('state next --json resuelve el unico change activo y sugiere el comando con --approve', () => {
    withDir((dir) => {
      makeChange(dir, 'demo')
      const r = run(['state', 'next', '--json'], dir)
      assert.equal(r.status, 0, r.stdout + r.stderr)
      const payload = JSON.parse(r.stdout)
      assert.equal(payload.next.event, 'approve-contract')
      assert.ok(payload.pendingGates.includes('approve-contract'))
      assert.match(payload.next.suggestedCommand, /ancleto state transition approve-contract/)
      assert.match(payload.next.suggestedCommand, /--approve/)
    })
  })

  it('state next alcanza el objetivo de latencia < 50 ms en la ruta en proceso', () => {
    withDir((dir) => {
      makeChange(dir, 'demo')
      const start = performance.now()
      const doc = readState({ rootDir: dir, change: 'demo' })
      const view = nextAction({ change: 'demo', state: doc.state })
      const elapsed = performance.now() - start
      assert.equal(view.next.event, 'approve-contract')
      assert.ok(elapsed < 50, `latencia de state next en proceso ${elapsed}ms >= 50ms`)
    })
  })

  it('state transition aprobado persiste .state.json determinista en el change', () => {
    withDir((dir) => {
      makeChange(dir, 'demo')
      const r = run(['state', 'transition', 'approve-contract', '--change', 'demo', '--approve', '--json'], dir)
      assert.equal(r.status, 0, r.stdout + r.stderr)
      const payload = JSON.parse(r.stdout)
      assert.equal(payload.state, 'contracted')
      assert.equal(payload.event, 'approve-contract')
      const file = join(dir, 'aspec', 'changes', 'demo', '.state.json')
      assert.equal(existsSync(file), true)
      const doc = JSON.parse(readFileSync(file, 'utf8'))
      assert.deepEqual(doc, {
        schemaVersion: 1,
        change: 'demo',
        state: 'contracted',
        events: [{ event: 'approve-contract', from: 'proposed', to: 'contracted', approved: true }]
      })
    })
  })

  it('state transition sin --approve falla con exit no-cero y no escribe estado', () => {
    withDir((dir) => {
      makeChange(dir, 'demo')
      const before = snapshotTree(dir)
      const r = run(['state', 'transition', 'approve-contract', '--change', 'demo'], dir)
      assert.notEqual(r.status, 0)
      assert.match(r.stderr + r.stdout, /--approve/)
      assert.deepEqual(snapshotTree(dir), before)
    })
  })

  it('change activo ambiguo falla fail-closed y exige --change', () => {
    withDir((dir) => {
      makeChange(dir, 'uno')
      makeChange(dir, 'dos')
      const r = run(['state', 'next', '--json'], dir)
      assert.notEqual(r.status, 0)
      assert.match(r.stderr + r.stdout, /falta --change/)
      const explicit = run(['state', '--change', 'dos', '--json'], dir)
      assert.equal(explicit.status, 0)
      assert.equal(JSON.parse(explicit.stdout).change, 'dos')
    })
  })

  it('--help sin escrituras y slug invalido rechazado', () => {
    withDir((dir) => {
      makeChange(dir, 'demo')
      const before = snapshotTree(dir)
      const help = run(['state', '--help'], dir)
      assert.equal(help.status, 0)
      assert.match(help.stdout, /ancleto state/)
      assert.deepEqual(snapshotTree(dir), before)
      const bad = run(['state', '--change', '../demo', '--json'], dir)
      assert.notEqual(bad.status, 0)
      assert.match(bad.stderr + bad.stdout, /slug invalido/)
    })
  })
})
