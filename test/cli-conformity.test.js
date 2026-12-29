import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { run, withDir, snapshotTree } from './support/cli.js'
import { createConformityChange } from '../src/core/conformity.js'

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

function makeRepo(dir) {
  const specDir = join(dir, 'aspec', 'specs', 'demo')
  mkdirSync(specDir, { recursive: true })
  const specPath = join(specDir, 'spec.md')
  writeFileSync(specPath, CANON_SPEC)
  return specPath
}

describe('cli conformity', () => {
  it('con --json resuelve la cita, crea el change y reporta state proposed', () => {
    withDir((dir) => {
      const specPath = makeRepo(dir)
      const specBefore = readFileSync(specPath)

      const r = run(['conformity', '--ref', REF, '--slug', 'mi-slug', '--json'], dir)

      assert.equal(r.status, 0, r.stderr || r.stdout)
      const payload = JSON.parse(r.stdout)
      assert.equal(payload.ok, true)
      assert.equal(payload.slug, 'mi-slug')
      assert.deepEqual(payload.ref, {
        raw: REF,
        capability: 'demo',
        requirement: 'Accion siguiente determinista'
      })
      assert.deepEqual(payload.files, [
        'aspec/changes/mi-slug/proposal.md',
        'aspec/changes/mi-slug/.state.json'
      ])
      assert.equal(payload.state, 'proposed')

      const changeDir = join(dir, 'aspec', 'changes', 'mi-slug')
      assert.deepEqual(readdirSync(changeDir).sort(), ['.state.json', 'proposal.md'])
      assert.equal(existsSync(join(changeDir, 'specs')), false)
      const proposal = readFileSync(join(changeDir, 'proposal.md'), 'utf8')
      assert.ok(proposal.includes(`\`${REF}\``), 'la propuesta contiene la cita literal')
      const state = JSON.parse(readFileSync(join(changeDir, '.state.json'), 'utf8'))
      assert.deepEqual(state, {
        schemaVersion: 1,
        change: 'mi-slug',
        state: 'proposed',
        events: []
      })
      assert.deepEqual(readFileSync(specPath), specBefore, 'no se modifica aspec/specs/**/*.md')
    })
  })

  it('dos ejecuciones equivalentes con --json producen salida y archivos identicos', () => {
    withDir((dir) => {
      const a = join(dir, 'a')
      const b = join(dir, 'b')
      makeRepo(a)
      makeRepo(b)
      const first = run(['conformity', '--ref', REF, '--slug', 'det', '--json'], a)
      const second = run(['conformity', '--ref', REF, '--slug', 'det', '--json'], b)
      assert.equal(first.status, 0, first.stderr || first.stdout)
      assert.equal(second.status, 0, second.stderr || second.stdout)
      assert.equal(first.stdout, second.stdout)
      assert.equal(
        readFileSync(join(a, 'aspec', 'changes', 'det', 'proposal.md'), 'utf8'),
        readFileSync(join(b, 'aspec', 'changes', 'det', 'proposal.md'), 'utf8')
      )
      assert.equal(
        readFileSync(join(a, 'aspec', 'changes', 'det', '.state.json'), 'utf8'),
        readFileSync(join(b, 'aspec', 'changes', 'det', '.state.json'), 'utf8')
      )
    })
  })

  it('--help sale 0, imprime el uso y no escribe archivos', () => {
    withDir((dir) => {
      makeRepo(dir)
      const before = snapshotTree(dir)
      const r = run(['conformity', '--help'], dir)
      assert.equal(r.status, 0)
      assert.match(r.stdout, /ancleto conformity --ref 'spec:<capability>#<requirement>' --slug <slug>/)
      assert.match(r.stdout, /--json/)
      assert.deepEqual(snapshotTree(dir), before)
    })
  })

  it('cada error de validacion o resolucion hace fail-closed con exit 2 y sin escrituras', () => {
    const cases = [
      { label: 'falta --ref', args: ['conformity', '--slug', 'x', '--json'], code: 'INVALID_ARGS' },
      { label: 'falta --slug', args: ['conformity', '--ref', REF, '--json'], code: 'INVALID_ARGS' },
      {
        label: 'flag desconocido',
        args: ['conformity', '--ref', REF, '--slug', 'x', '--desconocido', '--json'],
        code: 'INVALID_ARGS'
      },
      {
        label: 'ref malformada',
        args: ['conformity', '--ref', 'spec:demo', '--slug', 'x', '--json'],
        code: 'INVALID_REF'
      },
      {
        label: 'capability inexistente',
        args: ['conformity', '--ref', 'spec:otra#Accion siguiente determinista', '--slug', 'x', '--json'],
        code: 'CITATION_NOT_FOUND'
      },
      {
        label: 'requirement inexistente',
        args: ['conformity', '--ref', 'spec:demo#Titulo inexistente', '--slug', 'x', '--json'],
        code: 'CITATION_NOT_FOUND'
      },
      {
        label: 'slug invalido',
        args: ['conformity', '--ref', REF, '--slug', '../fuera', '--json'],
        code: 'INVALID_SLUG'
      }
    ]
    for (const item of cases) {
      withDir((dir) => {
        makeRepo(dir)
        const before = snapshotTree(dir)
        const r = run(item.args, dir)
        assert.equal(r.status, 2, `${item.label}: ${r.stdout} ${r.stderr}`)
        const payload = JSON.parse(r.stdout)
        assert.equal(payload.ok, false, item.label)
        assert.equal(payload.error.code, item.code, item.label)
        assert.deepEqual(snapshotTree(dir), before, `${item.label} no debe escribir`)
      })
    }
  })

  it('un change existente falla cerrado con CHANGE_EXISTS sin sobrescribirlo ni borrarlo', () => {
    withDir((dir) => {
      makeRepo(dir)
      const changeDir = join(dir, 'aspec', 'changes', 'existente')
      mkdirSync(join(changeDir, 'anidado'), { recursive: true })
      writeFileSync(join(changeDir, 'proposal.md'), '# Proposal: existente\n')
      writeFileSync(join(changeDir, 'anidado', 'ajeno.txt'), 'contenido-ajeno')
      const before = snapshotTree(dir)
      const r = run(['conformity', '--ref', REF, '--slug', 'existente', '--json'], dir)
      assert.equal(r.status, 2, r.stdout)
      const payload = JSON.parse(r.stdout)
      assert.equal(payload.ok, false)
      assert.equal(payload.error.code, 'CHANGE_EXISTS')
      assert.deepEqual(snapshotTree(dir), before)
      assert.equal(readFileSync(join(changeDir, 'proposal.md'), 'utf8'), '# Proposal: existente\n')
      assert.equal(readFileSync(join(changeDir, 'anidado', 'ajeno.txt'), 'utf8'), 'contenido-ajeno')
      assert.equal(existsSync(join(changeDir, '.state.json')), false)
    })
  })

  it('un error de escritura sale 1 con WRITE_FAILED y sin change parcial', () => {
    withDir((dir) => {
      makeRepo(dir)
      writeFileSync(join(dir, 'aspec', 'changes'), 'no-es-directorio')
      const before = snapshotTree(dir)
      const r = run(['conformity', '--ref', REF, '--slug', 'falla', '--json'], dir)
      assert.equal(r.status, 1, r.stdout)
      const payload = JSON.parse(r.stdout)
      assert.equal(payload.ok, false)
      assert.equal(payload.error.code, 'WRITE_FAILED')
      assert.deepEqual(snapshotTree(dir), before)
    })
  })

  it('la ruta en proceso cumple el objetivo de latencia < 50 ms', () => {
    withDir((dir) => {
      makeRepo(dir)
      const start = performance.now()
      const result = createConformityChange({ rootDir: dir, ref: REF, slug: 'perf' })
      const elapsed = performance.now() - start
      assert.equal(result.slug, 'perf')
      assert.ok(elapsed < 50, `latencia de conformity en proceso ${elapsed}ms >= 50ms`)
    })
  })

  it('un change de conformidad generado se archiva sin delta y conserva la spec canonica', () => {
    withDir((dir) => {
      const specPath = makeRepo(dir)
      const specBefore = readFileSync(specPath)
      const created = run(['conformity', '--ref', REF, '--slug', 'conf', '--json'], dir)
      assert.equal(created.status, 0, created.stderr || created.stdout)

      const archived = run(['archive', 'conf', '--approve', '--allow-stale', '--json'], dir)
      assert.equal(archived.status, 0, archived.stderr || archived.stdout)
      const report = JSON.parse(archived.stdout)
      assert.equal(report.state, 'archived')
      assert.match(report.archivedTo, /^aspec[\\/]changes[\\/]archive[\\/]\d{4}-\d{2}-\d{2}-conf$/)
      assert.equal(existsSync(join(dir, 'aspec', 'changes', 'conf')), false)
      assert.deepEqual(readFileSync(specPath), specBefore)
      assert.ok(report.citations.includes(REF))
    })
  })
})
