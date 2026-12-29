import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { withDir } from './support/cli.js'
import {
  STATES,
  HUMAN_GATES,
  statePath,
  stateFileExists,
  readState,
  nextAction,
  transitionState,
  resolveActiveChange,
  isValidChangeSlug,
  finalizeArchivedInDir
} from '../src/core/state.js'

function makeChange(dir, slug) {
  const changeDir = join(dir, 'aspec', 'changes', slug)
  mkdirSync(changeDir, { recursive: true })
  writeFileSync(join(changeDir, 'proposal.md'), '# Proposal\n')
  return changeDir
}

describe('state — maquina de estados determinista', () => {
  it('sin .state.json infiere proposed sin crear archivo y expone el gate inicial', () => {
    withDir((dir) => {
      makeChange(dir, 'demo')
      assert.equal(stateFileExists({ rootDir: dir, change: 'demo' }), false)
      const view = nextAction({ change: 'demo', state: readState({ rootDir: dir, change: 'demo' }).state })
      assert.equal(view.state, 'proposed')
      assert.equal(view.next.event, 'approve-contract')
      assert.equal(view.next.gate, 'approve-contract')
      assert.deepEqual(view.pendingGates, ['approve-contract'])
      assert.match(view.next.suggestedCommand, /ancleto state transition approve-contract --change demo --approve/)
      assert.equal(existsSync(statePath({ rootDir: dir, change: 'demo' })), false)
    })
  })

  it('approve-contract y archive exigen --approve; sin el fallan fail-closed sin escribir', () => {
    withDir((dir) => {
      makeChange(dir, 'demo')
      assert.throws(
        () => transitionState({ rootDir: dir, change: 'demo', event: 'approve-contract' }),
        (err) => err.code === 'APPROVAL_REQUIRED' && err.requiresApproval === 'approve-contract'
      )
      assert.equal(stateFileExists({ rootDir: dir, change: 'demo' }), false)
      transitionState({ rootDir: dir, change: 'demo', event: 'approve-contract', approved: true })
      for (const event of ['commit-checkpoint', 'tester-pass', 'reviewer-verdict']) {
        transitionState({ rootDir: dir, change: 'demo', event })
      }
      assert.equal(readState({ rootDir: dir, change: 'demo' }).state, 'reviewing')
      assert.throws(
        () => transitionState({ rootDir: dir, change: 'demo', event: 'archive' }),
        (err) => err.code === 'APPROVAL_REQUIRED'
      )
    })
  })

  it('recorre todas las transiciones aprobadas y serializa determinista sin timestamps', () => {
    withDir((dir) => {
      makeChange(dir, 'demo')
      transitionState({ rootDir: dir, change: 'demo', event: 'approve-contract', approved: true })
      transitionState({ rootDir: dir, change: 'demo', event: 'commit-checkpoint' })
      transitionState({ rootDir: dir, change: 'demo', event: 'tester-pass' })
      transitionState({ rootDir: dir, change: 'demo', event: 'reviewer-verdict' })
      const result = transitionState({ rootDir: dir, change: 'demo', event: 'archive', approved: true })
      assert.equal(result.state, 'archiving')
      const text = readFileSync(statePath({ rootDir: dir, change: 'demo' }), 'utf8')
      assert.deepEqual(JSON.parse(text), {
        schemaVersion: 1,
        change: 'demo',
        state: 'archiving',
        events: [
          { event: 'approve-contract', from: 'proposed', to: 'contracted', approved: true },
          { event: 'commit-checkpoint', from: 'contracted', to: 'implementing', approved: false },
          { event: 'tester-pass', from: 'implementing', to: 'verifying', approved: false },
          { event: 'reviewer-verdict', from: 'verifying', to: 'reviewing', approved: false },
          { event: 'archive', from: 'reviewing', to: 'archiving', approved: true }
        ]
      })
      assert.equal(/\d{4}-\d{2}-\d{2}T/.test(text), false, 'sin timestamps')
      assert.equal(text.includes(dir), false, 'sin rutas absolutas')
    })
  })

  it('transicion invalida o evento desconocido fallan fail-closed', () => {
    withDir((dir) => {
      makeChange(dir, 'demo')
      assert.throws(
        () => transitionState({ rootDir: dir, change: 'demo', event: 'commit-checkpoint' }),
        (err) => err.code === 'INVALID_TRANSITION'
      )
      assert.throws(
        () => transitionState({ rootDir: dir, change: 'demo', event: 'nope' }),
        (err) => err.code === 'EVENT_UNKNOWN'
      )
    })
  })

  it('resolveActiveChange falla con 0 o >=2 changes activos y elige el unico', () => {
    withDir((dir) => {
      assert.throws(() => resolveActiveChange({ rootDir: dir }), (err) => err.code === 'NO_ACTIVE_CHANGE')
      makeChange(dir, 'b')
      makeChange(dir, 'a')
      assert.throws(
        () => resolveActiveChange({ rootDir: dir }),
        (err) => err.code === 'AMBIGUOUS_CHANGE' && err.message.includes('a, b')
      )
      assert.equal(resolveActiveChange({ rootDir: dir, change: 'a' }), 'a')
      assert.equal(isValidChangeSlug('../x'), false)
      assert.equal(isValidChangeSlug('demo'), true)
    })
  })

  it('finalizeArchivedInDir deja archived y registra el evento archive aprobado', () => {
    withDir((dir) => {
      const changeDir = makeChange(dir, 'demo')
      const doc = finalizeArchivedInDir({ dir: changeDir, change: 'demo', approved: true })
      assert.equal(doc.state, 'archived')
      assert.ok(doc.events.some((e) => e.event === 'archive' && e.to === 'archived' && e.approved === true))
      assert.equal(STATES.includes('archived'), true)
      assert.deepEqual(HUMAN_GATES, ['approve-contract', 'archive'])
    })
  })
})
