import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, existsSync, readFileSync, rmSync } from 'node:fs'
import { join, basename } from 'node:path'
import { withDir, snapshotTree } from './support/cli.js'
import { archiveChange, ArchiveError, parseDecisionCandidates } from '../src/core/archive.js'
import { readState } from '../src/core/state.js'

const DELTA = `# Delta: demo

## ADDED Requirements

### Requirement: Nueva capacidad

El sistema SHALL hacer algo.

#### Scenario: Caso base

- **WHEN** se ejecuta
- **THEN** responde
`

const SEED_READY = () => ({ state: 'READY', impact: 'none' })

function makeChange(dir, slug = 'demo', { delta = DELTA, proposal = '# Proposal\n' } = {}) {
  const changeDir = join(dir, 'aspec', 'changes', slug)
  mkdirSync(join(changeDir, 'specs', 'demo'), { recursive: true })
  writeFileSync(join(changeDir, 'proposal.md'), proposal)
  if (delta !== null) writeFileSync(join(changeDir, 'specs', 'demo', 'spec.md'), delta)
  return changeDir
}

describe('archive — pipeline fail-closed', () => {
  it('sin --approve no escribe nada', () => {
    withDir((dir) => {
      makeChange(dir)
      const before = snapshotTree(dir)
      assert.throws(
        () => archiveChange({ rootDir: dir, change: 'demo', deps: { readSeedStatus: SEED_READY } }),
        (err) => err instanceof ArchiveError && err.code === 'APPROVAL_REQUIRED'
      )
      assert.deepEqual(snapshotTree(dir), before)
    })
  })

  it('aplica merge, preflight y move a archive/YYYY-MM-DD-<slug> dejando estado archived', () => {
    withDir((dir) => {
      makeChange(dir)
      const report = archiveChange({
        rootDir: dir,
        change: 'demo',
        approve: true,
        date: '2026-12-28',
        deps: { readSeedStatus: SEED_READY }
      })
      assert.equal(report.archivedTo, 'aspec/changes/archive/2026-12-28-demo')
      assert.equal(report.state, 'archived')
      assert.equal(report.preflight.ok, true)
      assert.equal(existsSync(join(dir, 'aspec', 'changes', 'demo')), false)
      const archived = join(dir, 'aspec', 'changes', 'archive', '2026-12-28-demo')
      assert.ok(existsSync(join(archived, '.state.json')))
      assert.equal(JSON.parse(readFileSync(join(archived, '.state.json'), 'utf8')).state, 'archived')
      const canonical = readFileSync(join(dir, 'aspec', 'specs', 'demo', 'spec.md'), 'utf8')
      assert.match(canonical, /### Requirement: Nueva capacidad/)
      assert.deepEqual(report.candidates, [])
    })
  })

  it('seed STALE material bloquea sin --allow-stale y se exime de forma registrada', () => {
    withDir((dir) => {
      makeChange(dir)
      const stale = () => ({ state: 'STALE', impact: 'material' })
      assert.throws(
        () => archiveChange({ rootDir: dir, change: 'demo', approve: true, date: '2026-12-28', deps: { readSeedStatus: stale } }),
        (err) => err instanceof ArchiveError && err.code === 'SEED_GATE' && err.report.preflight.seed.blocking === true
      )
      assert.equal(existsSync(join(dir, 'aspec', 'changes', 'demo', 'proposal.md')), true)
      const report = archiveChange({
        rootDir: dir,
        change: 'demo',
        approve: true,
        allowStale: true,
        date: '2026-12-28',
        deps: { readSeedStatus: stale }
      })
      assert.equal(report.allowStale, true)
      assert.equal(report.preflight.seed.allowed, true)
      assert.equal(report.state, 'archived')
    })
  })

  it('conflicto de merge fail-closed sin escribir specs ni mover el change', () => {
    withDir((dir) => {
      mkdirSync(join(dir, 'aspec', 'specs', 'demo'), { recursive: true })
      writeFileSync(join(dir, 'aspec', 'specs', 'demo', 'spec.md'), `# Spec: demo

## Purpose

Purpose.

## Requirements

### Requirement: Nueva capacidad

Otro cuerpo distinto.
`)
      makeChange(dir)
      const before = snapshotTree(dir)
      assert.throws(
        () => archiveChange({ rootDir: dir, change: 'demo', approve: true, date: '2026-12-28', deps: { readSeedStatus: SEED_READY } }),
        (err) => err instanceof ArchiveError && err.code === 'MERGE_CONFLICT'
      )
      assert.deepEqual(snapshotTree(dir), before)
    })
  })

  it('preflight de keywords canonicos falla sin archivar', () => {
    withDir((dir) => {
      makeChange(dir, 'demo', {
        delta: '## ADDED Requirements\n\n### Requirement: Rota\n\n#### Scenario: Sin keywords\n\n- texto\n'
      })
      assert.throws(
        () => archiveChange({ rootDir: dir, change: 'demo', approve: true, date: '2026-12-28', deps: { readSeedStatus: SEED_READY } }),
        (err) => err instanceof ArchiveError && err.code === 'SPEC_KEYWORDS'
      )
      assert.equal(existsSync(join(dir, 'aspec', 'changes', 'demo')), true)
    })
  })

  it('extrae candidatos aprobados de ## Decisiones y reporta omitidos con motivo', () => {
    withDir((dir) => {
      mkdirSync(join(dir, 'docs'), { recursive: true })
      writeFileSync(join(dir, 'docs', 'nota.md'), '# Nota\n')
      const proposal = `# Proposal

## Decisiones

- **memory_key:** promo-uno
  **Estado:** aprobado
  **Eleccion:** usar parser determinista
  **Descartado:** heuristicas LLM
  **Justificacion:** reproducible
  **Refs:** \`spec:demo#Nueva capacidad\` y \`path:docs/nota.md\`

- **memory_key:** promo-dos
  **Estado:** propuesto
  **Eleccion:** otra
  **Justificacion:** sin aprobar

- solo una linea | sin campos | aqui
`
      makeChange(dir, 'demo', { proposal })
      const report = archiveChange({
        rootDir: dir,
        change: 'demo',
        approve: true,
        date: '2026-12-28',
        deps: { readSeedStatus: SEED_READY }
      })
      assert.equal(report.candidates.length, 1)
      const candidate = report.candidates[0]
      assert.equal(candidate.memory_key, 'promo-uno')
      assert.equal(candidate.eleccion, 'usar parser determinista')
      assert.equal(candidate.descartado, 'heuristicas LLM')
      assert.equal(candidate.justificacion, 'reproducible')
      assert.deepEqual(candidate.refs, ['spec:demo#Nueva capacidad', 'path:docs/nota.md'])
      assert.match(candidate.location, /^proposal\.md:\d+$/)
      assert.equal(report.omitted.length, 2)
      assert.ok(report.omitted.some((o) => o.memory_key === 'promo-dos' && o.reason === 'estado: propuesto'))
      assert.ok(report.omitted.some((o) => o.reason.includes('forma de una linea')))
      assert.equal(existsSync(join(dir, 'docs', 'nota.md')), true)
      assert.equal(report.state, 'archived')
    })
  })

  it('parseDecisionCandidates devuelve vacio sin ## Decisiones y omitidos con ubicacion', () => {
    assert.deepEqual(parseDecisionCandidates('# Proposal\n\n## Scope\n\n- algo\n'), { candidates: [], omitted: [], errors: [] })
    const omitted = parseDecisionCandidates(`## Decisiones

- **memory_key:** d1
  **Estado:** descartado
  **Eleccion:** x
`)
    assert.deepEqual(omitted.candidates, [])
    assert.deepEqual(omitted.errors, [])
    assert.equal(omitted.omitted.length, 1)
    assert.equal(omitted.omitted[0].location, 'proposal.md:3')
    assert.equal(omitted.omitted[0].reason, 'estado: descartado')
  })

  it('preflight de candidatos invalido falla fail-closed sin escribir ni mover el change', () => {
    const invalidCases = [
      {
        name: 'memory_key faltante',
        proposal: `# Proposal

## Decisiones

- **Estado:** aprobado
  **Eleccion:** x
  **Refs:** \`spec:demo#Nueva capacidad\`
`,
        reason: /memory_key faltante/
      },
      {
        name: 'memory_key duplicada',
        proposal: `# Proposal

## Decisiones

- **memory_key:** dup
  **Estado:** aprobado
  **Refs:** \`spec:demo#Nueva capacidad\`

- **memory_key:** dup
  **Estado:** aprobado
  **Refs:** \`spec:demo#Nueva capacidad\`
`,
        reason: /memory_key duplicada/
      },
      {
        name: 'ref no resoluble',
        proposal: `# Proposal

## Decisiones

- **memory_key:** promo-x
  **Estado:** aprobado
  **Refs:** \`spec:demo#No existe\`
`,
        reason: /ref no resoluble/
      },
      {
        name: 'path dentro del change',
        proposal: `# Proposal

## Decisiones

- **memory_key:** promo-x
  **Estado:** aprobado
  **Refs:** \`path:aspec/changes/demo/notas.md\`
`,
        reason: /ref path dentro del change/
      },
      {
        name: 'candidato de sesion',
        proposal: `# Proposal

## Decisiones

- **memory_key:** session-notes
  **Estado:** aprobado
  **Refs:** \`spec:demo#Nueva capacidad\`
`,
        reason: /candidato de sesion/
      }
    ]
    for (const { name, proposal, reason } of invalidCases) {
      withDir((dir) => {
        makeChange(dir, 'demo', { proposal })
        const before = snapshotTree(dir)
        let captured = null
        try {
          archiveChange({
            rootDir: dir,
            change: 'demo',
            approve: true,
            date: '2026-12-28',
            deps: { readSeedStatus: SEED_READY }
          })
        } catch (error) {
          captured = error
        }
        assert.ok(captured instanceof ArchiveError, `${name}: debe lanzar ArchiveError`)
        assert.equal(captured.code, 'CANDIDATES_INVALID', `${name}: codigo fail-closed`)
        assert.ok(captured.report.errors.length > 0, `${name}: reporta errores`)
        assert.ok(captured.report.errors.every((e) => /^proposal\.md:\d+$/.test(e.location) && e.reason), `${name}: ubicacion y motivo`)
        assert.ok(captured.report.errors.some((e) => reason.test(e.reason)), `${name}: motivo esperado`)
        assert.deepEqual(captured.report.candidates, [])
        assert.deepEqual(snapshotTree(dir), before, `${name}: cero escrituras`)
        assert.equal(existsSync(join(dir, 'aspec', 'changes', 'demo', 'proposal.md')), true, `${name}: no se mueve el change`)
        assert.equal(existsSync(join(dir, 'aspec', 'specs', 'demo', 'spec.md')), false, `${name}: sin merge parcial`)
      })
    }
  })

  it('path containment rechaza un directorio hermano de prefijo comun y acepta un ref en-root', () => {
    withDir((dir) => {
      const sibling = `${dir}-otro`
      mkdirSync(sibling, { recursive: true })
      writeFileSync(join(sibling, 'seed.md'), '# sibling\n')
      try {
        const outsideRef = `path:../${basename(dir)}-otro/seed.md`
        makeChange(dir, 'demo', {
          proposal: `# Proposal

## Decisiones

- **memory_key:** promo-out
  **Estado:** aprobado
  **Refs:** \`${outsideRef}\`
`
        })
        const before = snapshotTree(dir)
        let captured = null
        try {
          archiveChange({
            rootDir: dir,
            change: 'demo',
            approve: true,
            date: '2026-12-28',
            deps: { readSeedStatus: SEED_READY }
          })
        } catch (error) {
          captured = error
        }
        assert.ok(captured instanceof ArchiveError)
        assert.equal(captured.code, 'CANDIDATES_INVALID')
        assert.ok(captured.report.errors.some((e) => e.reason === `ref no resoluble: ${outsideRef}`))
        assert.deepEqual(snapshotTree(dir), before, 'sibling fuera de root: cero escrituras')
        assert.equal(existsSync(join(dir, 'aspec', 'changes', 'demo', 'proposal.md')), true, 'no se mueve el change')
      } finally {
        rmSync(sibling, { recursive: true, force: true })
      }
    })

    withDir((dir) => {
      mkdirSync(join(dir, 'docs'), { recursive: true })
      writeFileSync(join(dir, 'docs', 'seed.md'), '# inside\n')
      makeChange(dir, 'demo', {
        proposal: `# Proposal

## Decisiones

- **memory_key:** promo-in
  **Estado:** aprobado
  **Refs:** \`path:docs/seed.md\`
`
      })
      const report = archiveChange({
        rootDir: dir,
        change: 'demo',
        approve: true,
        date: '2026-12-28',
        deps: { readSeedStatus: SEED_READY }
      })
      assert.equal(report.candidates.length, 1)
      assert.equal(report.candidates[0].memory_key, 'promo-in')
      assert.deepEqual(report.candidates[0].refs, ['path:docs/seed.md'])
      assert.equal(report.state, 'archived')
    })
  })

  it('sin candidatos aprobados continua con candidates vacio y omitidos', () => {
    withDir((dir) => {
      makeChange(dir, 'demo', {
        proposal: `# Proposal

## Decisiones

- **memory_key:** d1
  **Estado:** pendiente
  **Eleccion:** x
`
      })
      const report = archiveChange({
        rootDir: dir,
        change: 'demo',
        approve: true,
        date: '2026-12-28',
        deps: { readSeedStatus: SEED_READY }
      })
      assert.deepEqual(report.candidates, [])
      assert.equal(report.omitted.length, 1)
      assert.equal(report.omitted[0].reason, 'estado: pendiente')
      assert.equal(report.state, 'archived')
    })
  })

  it('target existente falla fail-closed y change inexistente es error', () => {
    withDir((dir) => {
      makeChange(dir)
      mkdirSync(join(dir, 'aspec', 'changes', 'archive', '2026-12-28-demo'), { recursive: true })
      assert.throws(
        () => archiveChange({ rootDir: dir, change: 'demo', approve: true, date: '2026-12-28', deps: { readSeedStatus: SEED_READY } }),
        (err) => err instanceof ArchiveError && err.code === 'TARGET_EXISTS'
      )
      assert.throws(
        () => archiveChange({ rootDir: dir, change: 'nope', approve: true, deps: { readSeedStatus: SEED_READY } }),
        (err) => err instanceof ArchiveError && err.code === 'CHANGE_NOT_FOUND'
      )
      assert.equal(readState({ rootDir: dir, change: 'demo' }).state, 'proposed')
    })
  })
})
