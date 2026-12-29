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
  parallelActionsFor,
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

describe('paralelismo DAG - parallelActions aditivo en state next', () => {
  const CONTRACTED_PARALLEL = [
    {
      id: 'coder-implementation',
      agent: 'coder',
      action: 'implement',
      scope: ['src/**'],
      event: null,
      readOnly: false
    },
    {
      id: 'tester-tests',
      agent: 'tester',
      action: 'write-tests',
      scope: ['test/**'],
      event: null,
      readOnly: false
    },
    {
      id: 'seed-check',
      agent: 'technical-discovery',
      action: 'seed-check',
      scope: ['docs/technical-discovery/**'],
      event: null,
      readOnly: true
    }
  ]

  it('parallelActionsFor devuelve las ramas canonicas por estado y [] en el resto', () => {
    assert.deepEqual(parallelActionsFor('contracted'), CONTRACTED_PARALLEL)
    assert.deepEqual(parallelActionsFor('implementing'), [
      ...CONTRACTED_PARALLEL,
      {
        id: 'reviewer-checkpoint',
        agent: 'reviewer',
        action: 'review-checkpoint',
        scope: ['affected-set'],
        event: null,
        readOnly: true
      }
    ])
    for (const state of ['proposed', 'verifying', 'reviewing', 'archiving', 'archived']) {
      assert.deepEqual(parallelActionsFor(state), [], state)
    }
  })

  it('parallelActions es determinista, de orden canonico y con scopes escribibles disjuntos', () => {
    const a = nextAction({ change: 'demo', state: 'implementing' })
    const b = nextAction({ change: 'demo', state: 'implementing' })
    assert.deepEqual(a, b)
    assert.equal(JSON.stringify(a), JSON.stringify(b))
    assert.deepEqual(
      a.parallelActions.map((action) => action.id),
      ['coder-implementation', 'tester-tests', 'seed-check', 'reviewer-checkpoint']
    )
    for (const action of a.parallelActions) {
      assert.deepEqual(Object.keys(action), ['id', 'agent', 'action', 'scope', 'event', 'readOnly'])
      assert.equal(action.event, null)
    }
    const writable = a.parallelActions.filter((action) => !action.readOnly)
    assert.deepEqual(
      writable.map((action) => action.scope).flat(),
      ['src/**', 'test/**']
    )
    for (let i = 0; i < writable.length; i += 1) {
      for (let j = i + 1; j < writable.length; j += 1) {
        const overlap = writable[i].scope.some((left) =>
          writable[j].scope.some(
            (right) => left === right || left.startsWith(right) || right.startsWith(left)
          )
        )
        assert.equal(overlap, false, `scopes escribibles solapados: ${writable[i].id} vs ${writable[j].id}`)
      }
    }
    // El retorno es fresco: mutar una copia no contamina siguientes llamadas.
    a.parallelActions[0].scope.push('otro/**')
    assert.deepEqual(
      nextAction({ change: 'demo', state: 'implementing' }).parallelActions[0].scope,
      ['src/**']
    )
  })

  it('nextAction conserva change, state, next y pendingGates y siempre expone parallelActions', () => {
    for (const state of STATES) {
      const view = nextAction({ change: 'demo', state })
      assert.equal(view.change, 'demo')
      assert.equal(view.state, state)
      assert.ok(Array.isArray(view.parallelActions), state)
      assert.ok(Array.isArray(view.pendingGates), state)
      assert.ok('next' in view, state)
    }
    const proposed = nextAction({ change: 'demo', state: 'proposed' })
    assert.deepEqual(proposed.parallelActions, [])
    assert.deepEqual(proposed.pendingGates, ['approve-contract'])
    assert.equal(proposed.next.event, 'approve-contract')

    const contracted = nextAction({ change: 'demo', state: 'contracted' })
    assert.equal(contracted.next.event, 'commit-checkpoint')
    assert.deepEqual(contracted.pendingGates, [])
    assert.equal(contracted.parallelActions.length, 3)

    const implementing = nextAction({ change: 'demo', state: 'implementing' })
    assert.equal(implementing.parallelActions.length, 4)

    const verifying = nextAction({ change: 'demo', state: 'verifying' })
    assert.deepEqual(verifying.parallelActions, [])
  })

  it('el .state.json persistido conserva schemaVersion 1 tras approve-contract', () => {
    withDir((dir) => {
      makeChange(dir, 'demo')
      assert.equal(readState({ rootDir: dir, change: 'demo' }).schemaVersion, 1)
      transitionState({ rootDir: dir, change: 'demo', event: 'approve-contract', approved: true })
      const doc = readState({ rootDir: dir, change: 'demo' })
      assert.equal(doc.schemaVersion, 1)
      assert.equal(doc.state, 'contracted')
      const persisted = JSON.parse(readFileSync(statePath({ rootDir: dir, change: 'demo' }), 'utf8'))
      assert.equal(persisted.schemaVersion, 1)
    })
  })
})
