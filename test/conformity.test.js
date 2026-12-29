import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { withDir, snapshotTree } from './support/cli.js'
import { createConformityChange, ConformityError } from '../src/core/conformity.js'
import { parseSpecCitation, resolveSpecCitation, requirementTitles, CitationError } from '../src/core/spec-citations.js'
import { archiveChange, ArchiveError } from '../src/core/archive.js'

const CANON_SPEC = `# Spec: demo

## Purpose

Fixture de spec canonica para tests.

## Requirements

### Requirement: Accion siguiente determinista

El sistema SHALL exponer la accion siguiente de forma determinista.

#### Scenario: Consulta base

- **WHEN** se consulta el estado
- **THEN** responde la accion siguiente
`

const REF = 'spec:demo#Accion siguiente determinista'
const SEED_READY = () => ({ state: 'READY', impact: 'none' })

function makeRepo(dir, { capability = 'demo', spec = CANON_SPEC } = {}) {
  const specDir = join(dir, 'aspec', 'specs', capability)
  mkdirSync(specDir, { recursive: true })
  const specPath = join(specDir, 'spec.md')
  writeFileSync(specPath, spec)
  return specPath
}

describe('conformidad - resolvedor compartido de citas (spec-citations)', () => {
  it('parseSpecCitation extrae capability y requirement y falla cerrado ante gramatica invalida', () => {
    assert.deepEqual(parseSpecCitation(REF), {
      raw: REF,
      capability: 'demo',
      requirement: 'Accion siguiente determinista'
    })
    for (const raw of [
      '',
      'spec:',
      'spec:demo',
      'spec:#Accion',
      'spec:demo#',
      'spec:..#Req',
      'spec:a/b#Req',
      'otro:demo#Req',
      'spec:demo#   '
    ]) {
      assert.throws(
        () => parseSpecCitation(raw),
        (err) => err instanceof CitationError && err.code === 'INVALID_REF',
        `debe fallar con INVALID_REF: ${JSON.stringify(raw)}`
      )
    }
  })

  it('resolveSpecCitation resuelve titulo exacto y falla cerrado si falta capability o requirement', () => {
    withDir((dir) => {
      const specPath = makeRepo(dir)
      const resolved = resolveSpecCitation({ rootDir: dir, ref: REF })
      assert.equal(resolved.raw, REF)
      assert.equal(resolved.capability, 'demo')
      assert.equal(resolved.requirement, 'Accion siguiente determinista')
      assert.equal(resolved.specPath, specPath)
      assert.ok(resolved.titles instanceof Set)
      assert.ok(resolved.titles.has('Accion siguiente determinista'))
      assert.throws(
        () => resolveSpecCitation({ rootDir: dir, ref: 'spec:demo#Titulo inexistente' }),
        (err) => err instanceof CitationError && err.code === 'CITATION_NOT_FOUND'
      )
      assert.throws(
        () => resolveSpecCitation({ rootDir: dir, ref: 'spec:falta#Accion siguiente determinista' }),
        (err) => err instanceof CitationError && err.code === 'CITATION_NOT_FOUND'
      )
    })
  })

  it('requirementTitles reconoce solo headings ### Requirement:', () => {
    const titles = requirementTitles(CANON_SPEC)
    assert.deepEqual([...titles], ['Accion siguiente determinista'])
  })
})

describe('conformidad - generacion atomica del change', () => {
  it('genera proposal.md minima y .state.json proposed sin tocar specs ni specs/', () => {
    withDir((dir) => {
      const specPath = makeRepo(dir)
      const specBefore = readFileSync(specPath)
      const before = snapshotTree(dir)

      const result = createConformityChange({ rootDir: dir, ref: REF, slug: 'mi-slug' })

      assert.equal(result.ok, true)
      assert.equal(result.slug, 'mi-slug')
      assert.deepEqual(result.ref, {
        raw: REF,
        capability: 'demo',
        requirement: 'Accion siguiente determinista'
      })
      assert.deepEqual(result.files, [
        'aspec/changes/mi-slug/proposal.md',
        'aspec/changes/mi-slug/.state.json'
      ])

      const changeDir = join(dir, 'aspec', 'changes', 'mi-slug')
      assert.deepEqual(readdirSync(changeDir).sort(), ['.state.json', 'proposal.md'])
      assert.equal(existsSync(join(changeDir, 'specs')), false)

      const proposal = readFileSync(join(changeDir, 'proposal.md'), 'utf8')
      assert.match(proposal, /^# Proposal: mi-slug/)
      assert.match(proposal, /## Why/)
      assert.match(proposal, /## What Changes/)
      assert.match(proposal, /## Impact/)
      assert.ok(proposal.includes(`\`${REF}\``), 'la cita literal debe quedar en backticks')
      assert.doesNotMatch(proposal, /## Decisiones/)

      const stateText = readFileSync(join(changeDir, '.state.json'), 'utf8')
      assert.deepEqual(JSON.parse(stateText), {
        schemaVersion: 1,
        change: 'mi-slug',
        state: 'proposed',
        events: []
      })
      assert.equal(/\d{4}-\d{2}-\d{2}T/.test(stateText), false, 'sin timestamps')
      assert.equal(/[A-Za-z]:[\\/]/.test(stateText), false, 'sin rutas absolutas')

      assert.deepEqual(readFileSync(specPath), specBefore, 'la spec canonica no se modifica')

      const after = snapshotTree(dir)
      const added = Object.keys(after).filter((key) => !(key in before))
      assert.deepEqual(
        added
          .filter((key) => key !== 'aspec/changes/' && !key.startsWith('aspec/changes/mi-slug'))
          .sort(),
        [],
        'solo debe agregarse el change nuevo'
      )
    })
  })

  it('dos ejecuciones equivalentes producen el mismo proposal y .state.json deterministas', () => {
    withDir((dir) => {
      const a = join(dir, 'a')
      const b = join(dir, 'b')
      makeRepo(a)
      makeRepo(b)
      createConformityChange({ rootDir: a, ref: REF, slug: 'mismo-slug' })
      createConformityChange({ rootDir: b, ref: REF, slug: 'mismo-slug' })
      const proposalA = readFileSync(join(a, 'aspec', 'changes', 'mismo-slug', 'proposal.md'), 'utf8')
      const proposalB = readFileSync(join(b, 'aspec', 'changes', 'mismo-slug', 'proposal.md'), 'utf8')
      const stateA = readFileSync(join(a, 'aspec', 'changes', 'mismo-slug', '.state.json'), 'utf8')
      const stateB = readFileSync(join(b, 'aspec', 'changes', 'mismo-slug', '.state.json'), 'utf8')
      assert.equal(proposalA, proposalB)
      assert.equal(stateA, stateB)
    })
  })

  it('cualquier fallo de validacion es fail-closed y no escribe archivos', () => {
    const cases = [
      { label: 'slug invalido', slug: '../fuera', ref: REF, code: 'INVALID_SLUG' },
      { label: 'ref malformada', slug: 'demo', ref: 'spec:demo', code: 'INVALID_REF' },
      { label: 'capability inexistente', slug: 'demo', ref: 'spec:otra#Accion siguiente determinista', code: 'CITATION_NOT_FOUND' },
      { label: 'requirement inexistente', slug: 'demo', ref: 'spec:demo#Titulo inexistente', code: 'CITATION_NOT_FOUND' }
    ]
    for (const item of cases) {
      withDir((dir) => {
        makeRepo(dir)
        const before = snapshotTree(dir)
        assert.throws(
          () => createConformityChange({ rootDir: dir, ref: item.ref, slug: item.slug }),
          (err) => err instanceof ConformityError && err.code === item.code,
          item.label
        )
        assert.deepEqual(snapshotTree(dir), before, `${item.label} no debe escribir`)
      })
    }
  })

  it('falla cerrado cuando el change ya existe y preserva el directorio preexistente', () => {
    withDir((dir) => {
      makeRepo(dir)
      mkdirSync(join(dir, 'aspec', 'changes', 'existente'), { recursive: true })
      writeFileSync(join(dir, 'aspec', 'changes', 'existente', 'marca.txt'), 'ajeno')
      const before = snapshotTree(dir)
      assert.throws(
        () => createConformityChange({ rootDir: dir, ref: REF, slug: 'existente' }),
        (err) => err instanceof ConformityError && err.code === 'CHANGE_EXISTS'
      )
      assert.deepEqual(snapshotTree(dir), before)
      assert.equal(
        readFileSync(join(dir, 'aspec', 'changes', 'existente', 'marca.txt'), 'utf8'),
        'ajeno'
      )
      assert.equal(existsSync(join(dir, 'aspec', 'changes', 'existente', 'proposal.md')), false)
    })
  })

  it('un archivo preexistente en la ruta del slug es CHANGE_EXISTS y permanece intacto', () => {
    withDir((dir) => {
      makeRepo(dir)
      mkdirSync(join(dir, 'aspec', 'changes'), { recursive: true })
      writeFileSync(join(dir, 'aspec', 'changes', 'ocupado'), 'contenido-ajeno')
      const before = snapshotTree(dir)
      assert.throws(
        () => createConformityChange({ rootDir: dir, ref: REF, slug: 'ocupado' }),
        (err) => err instanceof ConformityError && err.code === 'CHANGE_EXISTS'
      )
      assert.deepEqual(snapshotTree(dir), before)
      assert.equal(readFileSync(join(dir, 'aspec', 'changes', 'ocupado'), 'utf8'), 'contenido-ajeno')
    })
  })

  it('un error de escritura reporta WRITE_FAILED sin dejar change parcial', () => {
    withDir((dir) => {
      makeRepo(dir)
      writeFileSync(join(dir, 'aspec', 'changes'), 'no-es-directorio')
      const before = snapshotTree(dir)
      assert.throws(
        () => createConformityChange({ rootDir: dir, ref: REF, slug: 'falla' }),
        (err) => err instanceof ConformityError && err.code === 'WRITE_FAILED'
      )
      assert.deepEqual(snapshotTree(dir), before)
    })
  })

  it('el rollback ante fallo de escritura no deja temporales ni borra un directorio preexistente', () => {
    withDir((dir) => {
      makeRepo(dir)
      mkdirSync(join(dir, 'aspec', 'changes', 'otro'), { recursive: true })
      writeFileSync(join(dir, 'aspec', 'changes', 'otro', 'archivo.txt'), 'ajeno')
      const before = snapshotTree(dir)
      assert.throws(
        () => createConformityChange({ rootDir: dir, ref: REF, slug: 'x\u0000y' }),
        (err) => err instanceof ConformityError && err.code === 'WRITE_FAILED'
      )
      assert.deepEqual(snapshotTree(dir), before)
      assert.equal(
        readFileSync(join(dir, 'aspec', 'changes', 'otro', 'archivo.txt'), 'utf8'),
        'ajeno'
      )
      assert.deepEqual(readdirSync(join(dir, 'aspec', 'changes')), ['otro'])
    })
  })

  it('la generacion en proceso entra en el objetivo < 50 ms', () => {
    withDir((dir) => {
      makeRepo(dir)
      const start = performance.now()
      const result = createConformityChange({ rootDir: dir, ref: REF, slug: 'perf' })
      const elapsed = performance.now() - start
      assert.equal(result.slug, 'perf')
      assert.ok(elapsed < 50, `latencia de conformity en proceso ${elapsed}ms >= 50ms`)
    })
  })
})

describe('conformidad - archive sin delta con resolvedor compartido', () => {
  it('archiva un change de conformidad sin delta ni tocar la spec canonica', () => {
    withDir((dir) => {
      const specPath = makeRepo(dir)
      const specBefore = readFileSync(specPath)
      createConformityChange({ rootDir: dir, ref: REF, slug: 'conf' })

      const report = archiveChange({
        rootDir: dir,
        change: 'conf',
        approve: true,
        date: '2026-12-28',
        deps: { readSeedStatus: SEED_READY }
      })

      assert.equal(report.state, 'archived')
      assert.equal(report.archivedTo, 'aspec/changes/archive/2026-12-28-conf')
      assert.equal(existsSync(join(dir, 'aspec', 'changes', 'conf')), false)
      assert.deepEqual(readFileSync(specPath), specBefore, 'sin delta no modifica la spec canonica')
      assert.ok(report.citations.includes(REF))
      const archivedState = JSON.parse(
        readFileSync(join(dir, report.archivedTo, '.state.json'), 'utf8')
      )
      assert.equal(archivedState.state, 'archived')
      assert.equal(archivedState.schemaVersion, 1)
    })
  })

  it('rechaza fail-closed una cita no resoluble y no escribe nada', () => {
    withDir((dir) => {
      makeRepo(dir)
      const changeDir = join(dir, 'aspec', 'changes', 'mala-cita')
      mkdirSync(changeDir, { recursive: true })
      writeFileSync(
        join(changeDir, 'proposal.md'),
        '# Proposal: mala-cita\n\n## Why\n\nRef `spec:demo#Titulo inexistente`.\n'
      )
      const before = snapshotTree(dir)
      assert.throws(
        () =>
          archiveChange({
            rootDir: dir,
            change: 'mala-cita',
            approve: true,
            date: '2026-12-28',
            deps: { readSeedStatus: SEED_READY }
          }),
        (err) => err instanceof ArchiveError && err.code === 'CITATION_UNRESOLVED'
      )
      assert.deepEqual(snapshotTree(dir), before)
    })
  })

  it('sin delta y sin cita resoluble tambien es error explicito (no archive silencioso)', () => {
    withDir((dir) => {
      makeRepo(dir)
      const changeDir = join(dir, 'aspec', 'changes', 'sin-cita')
      mkdirSync(changeDir, { recursive: true })
      writeFileSync(join(changeDir, 'proposal.md'), '# Proposal: sin-cita\n\n## Why\n\nSin cita.\n')
      const before = snapshotTree(dir)
      assert.throws(
        () =>
          archiveChange({
            rootDir: dir,
            change: 'sin-cita',
            approve: true,
            date: '2026-12-28',
            deps: { readSeedStatus: SEED_READY }
          }),
        (err) => err instanceof ArchiveError && err.code === 'CITATION_UNRESOLVED'
      )
      assert.deepEqual(snapshotTree(dir), before)
    })
  })
})
