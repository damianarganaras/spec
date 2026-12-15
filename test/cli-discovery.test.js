import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { rmSync, readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { createHash } from 'node:crypto'
import { normalizeRootPackageJson } from '../src/core/discovery-freshness.js'
import { run, withDir, snapshotTree, projectSnapshot } from './support/cli.js'

describe('CLI discovery --help y --check config', () => {
  it('discovery --help muestra ayuda y NO genera pack', () => {
    withDir((dir) => {
      run(['init', '--agent', 'opencode'], dir)
      const r = run(['discovery', '--help'], dir)
      assert.equal(r.status, 0)
      assert.match(r.stdout, /ancleto discovery/)
      assert.match(r.stdout, /--check/)
      assert.match(r.stdout, /El seed en si lo genera la skill/)
      assert.doesNotMatch(r.stdout, /pack generado/)
    })
  })

  it('discovery --check devuelve config (outputDir, exclude, tier)', () => {
    withDir((dir) => {
      run(['init', '--agent', 'opencode'], dir)
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.schemaVersion, 2)
      assert.ok(j.state)
      assert.equal(j.config.outputDir, 'docs/technical-discovery')
      assert.deepEqual(j.config.exclude, [])
      assert.ok('tier' in j.config)
    })
  })

  it('--check respeta outputDir de .ancletorc', () => {
    withDir((dir) => {
      run(['init', '--agent', 'opencode'], dir)
      const rcPath = join(dir, '.ancletorc')
      const rc = JSON.parse(readFileSync(rcPath, 'utf8'))
      rc.discovery = { outputDir: 'docs/seed-custom', exclude: ['tmp/**'] }
      writeFileSync(rcPath, JSON.stringify(rc, null, 2))
      const r = run(['discovery', '--check'], dir)
      const j = JSON.parse(r.stdout)
      assert.equal(j.config.outputDir, 'docs/seed-custom')
      assert.deepEqual(j.config.exclude, ['tmp/**'])
    })
  })
})

describe('CLI discovery --check impact (minor vs material)', () => {
  const DOCS = ['index.md', 'overview.md', 'setup.md', 'inventory.md', 'integrations.md', 'decisions.md', 'unknowns.md', 'units/_map.md']

  // `exclude` fija los globs de `.ancletorc` antes de hashear (el archivo es una
  // fuente mas). `stateSources` declara el `sources` que el writer habria persistido:
  // permite representar un estado generado con los globs ya aplicados sin duplicar el
  // matcher en el fixture.
  function seedFixture(dir, files, { withHashes = true, hash = null, seedMap = null, ruleVersion = null, exclude = [], stateSources = null } = {}) {
    const docsDir = join(dir, 'docs', 'technical-discovery')
    mkdirSync(join(docsDir, 'units'), { recursive: true })
    for (const d of DOCS) writeFileSync(join(docsDir, d), '# doc\n')
    writeFileSync(join(dir, '.ancletorc'), JSON.stringify({ schemaVersion: 1, discovery: { outputDir: 'docs/technical-discovery', exclude } }, null, 2))
    for (const [rel, content] of Object.entries(files)) {
      const p = join(dir, rel)
      mkdirSync(dirname(p), { recursive: true })
      writeFileSync(p, content)
    }
    const sources = stateSources ? [...stateSources].sort() : ['.ancletorc', ...Object.keys(files)].sort()
    const h = createHash('sha256')
    const fileHashes = {}
    for (const rel of sources) {
      const content = readFileSync(join(dir, rel))
      fileHashes[rel] = createHash('sha256').update(content).digest('hex').slice(0, 16)
      h.update(rel)
      h.update('\0')
      h.update(String(content.length))
      h.update('\0')
      h.update(content)
      h.update('\n')
    }
    const state = {
      version: 1,
      generatedAt: new Date().toISOString(),
      sources,
      hash: hash || h.digest('hex'),
      packTokens: 1
    }
    if (withHashes) state.fileHashes = fileHashes
    if (ruleVersion === 2) {
      const semanticH = createHash('sha256')
      const semanticFileHashes = {}
      for (const rel of sources) {
        const raw = readFileSync(join(dir, rel))
        let content = raw
        if (rel === 'package.json') {
          const text = raw.toString('utf8')
          const normalized = Buffer.from(text, 'utf8').equals(raw)
            ? normalizeRootPackageJson(text)
            : null
          if (normalized !== null) content = Buffer.from(normalized, 'utf8')
        }
        semanticH.update(rel)
        semanticH.update('\0')
        semanticH.update(String(content.length))
        semanticH.update('\0')
        semanticH.update(content)
        semanticH.update('\n')
        if (content !== raw) {
          const semanticFileHash = createHash('sha256').update(content).digest('hex').slice(0, 16)
          if (semanticFileHash !== fileHashes[rel]) semanticFileHashes[rel] = semanticFileHash
        }
      }
      state.ruleVersion = 2
      state.semantic = { hash: semanticH.digest('hex'), fileHashes: semanticFileHashes }
    }
    writeFileSync(join(docsDir, '.discovery-state.json'), JSON.stringify(state, null, 2))
    if (seedMap) writeFileSync(join(docsDir, 'seed-map.json'), typeof seedMap === 'string' ? seedMap : JSON.stringify(seedMap, null, 2))
    return docsDir
  }

  // Reescribe el estado persistido sin pasar por el writer, para simular estados
  // que el CLI nunca produce y verificar el fallback a crudo.
  function editState(docsDir, mutate) {
    const p = join(docsDir, '.discovery-state.json')
    const state = JSON.parse(readFileSync(p, 'utf8'))
    mutate(state)
    writeFileSync(p, JSON.stringify(state, null, 2))
  }

  // Snapshot de bytes + mtime por archivo para afirmar que `discovery --check`
  // no escribe nada (incluido el seed, el estado y el seed-map.json).
  function snapshotWithMtime(dir) {
    return snapshotTree(dir, 'mtime')
  }

  const BASE = { 'src/app.js': 'console.log(1)\n', 'package.json': '{"name":"x"}\n' }

  it('sin cambios: READY, impact none', () => {
    withDir((dir) => {
      seedFixture(dir, BASE)
      const r = run(['discovery', '--check'], dir)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'READY')
      assert.equal(j.impact, 'none')
      assert.equal(j.recommendedAction, 'continue')
    })
  })

  it('cambio de contenido en src: STALE minor, no ofrece regenerar', () => {
    withDir((dir) => {
      seedFixture(dir, BASE)
      writeFileSync(join(dir, 'src', 'app.js'), 'console.log(2)\n')
      const r = run(['discovery', '--check'], dir)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'minor')
      assert.deepEqual(j.changedAreas, ['src'])
      assert.equal(j.recommendedAction, 'continue')
    })
  })

  it('package.json modificado: STALE material', () => {
    withDir((dir) => {
      seedFixture(dir, BASE)
      writeFileSync(join(dir, 'package.json'), '{"name":"x","version":"1.0.0"}\n')
      const r = run(['discovery', '--check'], dir)
      const j = JSON.parse(r.stdout)
      assert.equal(j.impact, 'material')
      assert.equal(j.recommendedAction, 'regenerate')
      assert.ok(j.materialReasons.some((m) => m.includes('package.json')))
    })
  })

  it('directorio raiz nuevo: STALE material', () => {
    withDir((dir) => {
      seedFixture(dir, BASE)
      mkdirSync(join(dir, 'tools'), { recursive: true })
      writeFileSync(join(dir, 'tools', 'x.js'), 'x\n')
      const r = run(['discovery', '--check'], dir)
      const j = JSON.parse(r.stdout)
      assert.equal(j.impact, 'material')
      assert.ok(j.materialReasons.some((m) => m.includes('area raiz nueva: tools')))
    })
  })

  it('archivo nuevo dentro de un area existente: minor', () => {
    withDir((dir) => {
      seedFixture(dir, BASE)
      writeFileSync(join(dir, 'src', 'util.js'), 'x\n')
      const r = run(['discovery', '--check'], dir)
      const j = JSON.parse(r.stdout)
      assert.equal(j.impact, 'minor')
      assert.deepEqual(j.changedAreas, ['src'])
    })
  })

  it('estado viejo sin fileHashes: minor con nota, no material', () => {
    withDir((dir) => {
      seedFixture(dir, BASE, { withHashes: false, hash: 'deadbeef' })
      writeFileSync(join(dir, 'src', 'app.js'), 'console.log(3)\n')
      const r = run(['discovery', '--check'], dir)
      const j = JSON.parse(r.stdout)
      assert.equal(j.impact, 'minor')
      assert.equal(j.recommendedAction, 'continue')
      assert.ok(j.notes.some((n) => n.includes('sin hashes por archivo')))
    })
  })

  it('con seed-map: affectedDocs cruza areas cambiadas con documentos', () => {
    withDir((dir) => {
      seedFixture(dir, BASE, {
        seedMap: { version: 1, generatedAt: 'x', docs: { 'overview.md': ['src', 'package.json'], 'units/palette.md': ['src'], 'setup.md': ['package.json'] } }
      })
      writeFileSync(join(dir, 'src', 'app.js'), 'console.log(2)\n')
      const r = run(['discovery', '--check'], dir)
      const j = JSON.parse(r.stdout)
      assert.equal(j.impact, 'minor')
      assert.equal(j.seedMapPresent, true)
      assert.deepEqual(j.affectedDocs, ['overview.md', 'units/palette.md'])
      assert.equal(j.recommendedAction, 'continue')
    })
  })

  it('sin seed-map: affectedDocs vacio', () => {
    withDir((dir) => {
      seedFixture(dir, BASE)
      writeFileSync(join(dir, 'src', 'app.js'), 'console.log(2)\n')
      const r = run(['discovery', '--check'], dir)
      const j = JSON.parse(r.stdout)
      assert.equal(j.seedMapPresent, false)
      assert.deepEqual(j.affectedDocs, [])
    })
  })

  it('seed-map malformado: se ignora sin romper el check', () => {
    withDir((dir) => {
      seedFixture(dir, BASE, { seedMap: 'esto no es json{' })
      writeFileSync(join(dir, 'src', 'app.js'), 'console.log(2)\n')
      const before = projectSnapshot(dir)
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.seedMapPresent, false)
      assert.deepEqual(j.affectedDocs, [])
      assert.deepEqual(projectSnapshot(dir), before, 'discovery --check no escribe')
    })
  })

  it('READY con seed-map valido: seedMapPresent true sin affectedDocs', () => {
    withDir((dir) => {
      seedFixture(dir, BASE, {
        seedMap: { version: 1, generatedAt: 'x', docs: { 'overview.md': ['src'], 'setup.md': ['package.json'] } }
      })
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'READY')
      assert.equal(j.impact, 'none')
      assert.equal(j.recommendedAction, 'continue')
      assert.equal(j.seedMapPresent, true)
      assert.deepEqual(j.affectedDocs, [])
    })
  })

  it('READY sin seed-map: seedMapPresent false', () => {
    withDir((dir) => {
      seedFixture(dir, BASE)
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'READY')
      assert.equal(j.seedMapPresent, false)
      assert.deepEqual(j.affectedDocs, [])
    })
  })

  it('seed-map con docs array: se ignora y seedMapPresent false', () => {
    withDir((dir) => {
      seedFixture(dir, BASE, { seedMap: { version: 1, docs: [] } })
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'READY')
      assert.equal(j.seedMapPresent, false)
      assert.deepEqual(j.affectedDocs, [])
    })
  })

  it('seed-map con docs null: se ignora y seedMapPresent false', () => {
    withDir((dir) => {
      seedFixture(dir, BASE, { seedMap: { version: 1, docs: null } })
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'READY')
      assert.equal(j.seedMapPresent, false)
      assert.deepEqual(j.affectedDocs, [])
    })
  })

  // MISSING/PARTIAL: `recommendedAction` ya es canónico (spec alineado al código):
  // generate para MISSING y complete para PARTIAL, aun con impact: none. Se afirma abajo.
  it('PARTIAL con seed-map valido: seedMapPresent true sin affectedDocs', () => {
    withDir((dir) => {
      const docsDir = seedFixture(dir, BASE, {
        seedMap: { version: 1, generatedAt: 'x', docs: { 'overview.md': ['src'] } }
      })
      rmSync(join(docsDir, 'unknowns.md'))
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'PARTIAL')
      assert.equal(j.impact, 'none')
      assert.equal(j.recommendedAction, 'complete')
      assert.equal(j.seedMapPresent, true)
      assert.deepEqual(j.changedAreas, [])
      assert.deepEqual(j.materialReasons, [])
      assert.deepEqual(j.notes, [])
      assert.deepEqual(j.affectedDocs, [])
    })
  })

  it('MISSING con seed-map valido: seedMapPresent true sin affectedDocs', () => {
    withDir((dir) => {
      const docsDir = seedFixture(dir, BASE, {
        seedMap: { version: 1, generatedAt: 'x', docs: { 'overview.md': ['src'] } }
      })
      for (const d of DOCS) rmSync(join(docsDir, d))
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'MISSING')
      assert.equal(j.impact, 'none')
      assert.equal(j.recommendedAction, 'generate')
      assert.equal(j.seedMapPresent, true)
      assert.deepEqual(j.changedAreas, [])
      assert.deepEqual(j.materialReasons, [])
      assert.deepEqual(j.notes, [])
      assert.deepEqual(j.affectedDocs, [])
    })
  })

  it('STALE sin estado previo con seed-map: seedMapPresent true y affectedDocs vacio', () => {
    withDir((dir) => {
      const docsDir = seedFixture(dir, BASE, {
        seedMap: { version: 1, generatedAt: 'x', docs: { 'overview.md': ['src'] } }
      })
      rmSync(join(docsDir, '.discovery-state.json'))
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'material')
      assert.equal(j.seedMapPresent, true)
      assert.deepEqual(j.affectedDocs, [])
    })
  })

  it('STALE material con seed-map: seedMapPresent true y affectedDocs de la interseccion', () => {
    withDir((dir) => {
      seedFixture(dir, BASE, {
        seedMap: { version: 1, generatedAt: 'x', docs: { 'setup.md': ['package.json'], 'overview.md': ['src'] } }
      })
      writeFileSync(join(dir, 'package.json'), '{"name":"x","version":"1.0.0"}\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'material')
      assert.equal(j.seedMapPresent, true)
      assert.deepEqual(j.affectedDocs, ['setup.md'])
    })
  })

  // Pines del Requirement "Clasificación determinista de frescura del seed en
  // discovery --check": cada caso afirma state/impact/recommendedAction y los
  // arreglos, no sólo impact.

  it('pin: cambio no material en area existente (package-lock.json raiz) es minor', () => {
    withDir((dir) => {
      seedFixture(dir, { 'src/app.js': 'console.log(1)\n', 'package-lock.json': '{"lockfileVersion":3}\n' })
      writeFileSync(join(dir, 'package-lock.json'), '{"lockfileVersion":3,"packages":{}}\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'minor')
      assert.equal(j.recommendedAction, 'continue')
      assert.deepEqual(j.materialReasons, [])
      assert.deepEqual(j.changedAreas, ['package-lock.json'])
      assert.deepEqual(j.notes, [])
    })
  })

  it('pin: archivo material nuevo src/index.ts es material con la razon exacta', () => {
    withDir((dir) => {
      seedFixture(dir, BASE)
      writeFileSync(join(dir, 'src', 'index.ts'), 'export const x = 1\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'material')
      assert.equal(j.recommendedAction, 'regenerate')
      assert.ok(j.materialReasons.includes('archivo material nuevo: src/index.ts'))
      assert.deepEqual(j.changedAreas, ['src'])
    })
  })

  it('pin: package.json raiz modificado es material con la razon exacta', () => {
    withDir((dir) => {
      seedFixture(dir, BASE)
      writeFileSync(join(dir, 'package.json'), '{"name":"x","version":"1.0.0"}\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'material')
      assert.equal(j.recommendedAction, 'regenerate')
      assert.ok(j.materialReasons.includes('archivo material modificado: package.json'))
      assert.deepEqual(j.changedAreas, ['package.json'])
    })
  })

  it('pin: Dockerfile raiz eliminado es material (archivo + area raiz)', () => {
    withDir((dir) => {
      seedFixture(dir, { ...BASE, Dockerfile: 'FROM node:20\n' })
      rmSync(join(dir, 'Dockerfile'))
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'material')
      assert.equal(j.recommendedAction, 'regenerate')
      assert.ok(j.materialReasons.includes('archivo material eliminado: Dockerfile'))
      assert.ok(j.materialReasons.includes('area raiz eliminada: Dockerfile'))
    })
  })

  it('pin: area raiz nueva por archivo no material (NOTES.md) es minor', () => {
    withDir((dir) => {
      seedFixture(dir, BASE)
      writeFileSync(join(dir, 'NOTES.md'), '# notas\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'minor')
      assert.equal(j.recommendedAction, 'continue')
      assert.deepEqual(j.materialReasons, [])
      assert.ok(j.changedAreas.includes('NOTES.md'))
    })
  })

  it('pin: archivo no material nuevo dentro de un area existente (src/util.js) es minor', () => {
    withDir((dir) => {
      seedFixture(dir, BASE)
      writeFileSync(join(dir, 'src', 'util.js'), 'export const y = 2\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'minor')
      assert.equal(j.recommendedAction, 'continue')
      assert.deepEqual(j.materialReasons, [])
      assert.deepEqual(j.changedAreas, ['src'])
      assert.deepEqual(j.notes, [])
    })
  })

  it('pin: area raiz eliminada al borrar el ultimo archivo (lib/x.js) es material', () => {
    withDir((dir) => {
      seedFixture(dir, { ...BASE, 'lib/x.js': 'module.exports = 1\n' })
      rmSync(join(dir, 'lib', 'x.js'))
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'material')
      assert.equal(j.recommendedAction, 'regenerate')
      assert.ok(j.materialReasons.includes('area raiz eliminada: lib'))
    })
  })

  it('pin: archivo ignorado dist/x.js no afecta el estado (READY none)', () => {
    withDir((dir) => {
      seedFixture(dir, BASE)
      mkdirSync(join(dir, 'dist'), { recursive: true })
      writeFileSync(join(dir, 'dist', 'x.js'), 'x\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'READY')
      assert.equal(j.impact, 'none')
      assert.equal(j.recommendedAction, 'continue')
      assert.deepEqual(j.changedAreas, [])
      assert.deepEqual(j.materialReasons, [])
      assert.deepEqual(j.notes, [])
    })
  })

  it('pin: archivo dentro del outputDir no afecta el estado (READY none)', () => {
    withDir((dir) => {
      const docsDir = seedFixture(dir, BASE)
      writeFileSync(join(docsDir, 'extra.md'), '# extra\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'READY')
      assert.equal(j.impact, 'none')
      assert.equal(j.recommendedAction, 'continue')
      assert.deepEqual(j.changedAreas, [])
      assert.deepEqual(j.materialReasons, [])
      assert.deepEqual(j.notes, [])
    })
  })

  it('pin: sin .discovery-state.json es STALE material con arreglos vacios', () => {
    withDir((dir) => {
      const docsDir = seedFixture(dir, BASE)
      rmSync(join(docsDir, '.discovery-state.json'))
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'material')
      assert.equal(j.recommendedAction, 'regenerate')
      assert.deepEqual(j.changedAreas, [])
      assert.deepEqual(j.materialReasons, [])
      assert.deepEqual(j.notes, [])
      assert.deepEqual(j.affectedDocs, [])
    })
  })

  // El estado existe pero no declara `hash`: rama `!stored?.hash` (spec.md:677-682),
  // distinta de "archivo ausente" y de "sin fileHashes". `seedFixture` convierte
  // `hash: null`/`undefined` en un hash real, así que se omite la clave.
  it('pin: estado existente sin hash es STALE material con arreglos vacios', () => {
    withDir((dir) => {
      const docsDir = seedFixture(dir, BASE)
      const statePath = join(docsDir, '.discovery-state.json')
      const state = JSON.parse(readFileSync(statePath, 'utf8'))
      delete state.hash
      writeFileSync(statePath, JSON.stringify(state, null, 2))
      assert.equal(existsSync(statePath), true, 'el estado debe existir en disco')
      assert.equal(Object.hasOwn(JSON.parse(readFileSync(statePath, 'utf8')), 'hash'), false, 'el estado no declara hash')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'material')
      assert.equal(j.recommendedAction, 'regenerate')
      assert.deepEqual(j.changedAreas, [])
      assert.deepEqual(j.materialReasons, [])
      assert.deepEqual(j.notes, [])
      assert.deepEqual(j.affectedDocs, [])
    })
  })

  // `hash` desincronizado pero `sources` y `fileHashes` coinciden con el arbol actual:
  // el estado queda STALE por el hash, pero `computeImpact` no ve cambios y devuelve
  // `none`, asi que el seed sigue util y la accion es `continue` (no `regenerate`).
  it('pin: hash desincronizado con sources y fileHashes vigentes es STALE none con continue', () => {
    withDir((dir) => {
      const docsDir = seedFixture(dir, BASE)
      const statePath = join(docsDir, '.discovery-state.json')
      const state = JSON.parse(readFileSync(statePath, 'utf8'))
      state.hash = 'deadbeefdeadbeef'
      writeFileSync(statePath, JSON.stringify(state, null, 2))
      const tampered = JSON.parse(readFileSync(statePath, 'utf8'))
      assert.equal(tampered.hash, 'deadbeefdeadbeef', 'el hash quedo desincronizado')
      assert.ok(Array.isArray(tampered.sources) && tampered.sources.length, 'sources intacto')
      assert.ok(tampered.fileHashes && Object.keys(tampered.fileHashes).length, 'fileHashes intacto')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'none')
      assert.equal(j.recommendedAction, 'continue')
      assert.deepEqual(j.changedAreas, [])
      assert.deepEqual(j.materialReasons, [])
      assert.deepEqual(j.notes, [])
      assert.deepEqual(j.affectedDocs, [])
    })
  })

  it('pin: estado sin fileHashes y contenido cambiado es minor con la nota exacta', () => {
    withDir((dir) => {
      seedFixture(dir, BASE, { withHashes: false, hash: 'deadbeef' })
      writeFileSync(join(dir, 'src', 'app.js'), 'console.log(9)\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'minor')
      assert.equal(j.recommendedAction, 'continue')
      assert.deepEqual(j.changedAreas, [])
      assert.deepEqual(j.materialReasons, [])
      assert.ok(j.notes.includes('estado previo sin hashes por archivo: el cambio de contenido no se puede atribuir a un area'))
    })
  })

  it('pin: affectedDocs es la interseccion en STALE y [] en READY', () => {
    const seedMap = {
      version: 1,
      generatedAt: 'x',
      docs: {
        'overview.md': ['src', 'package.json'],
        'units/palette.md': ['src'],
        'setup.md': ['package.json']
      }
    }
    withDir((dir) => {
      seedFixture(dir, BASE, { seedMap })
      writeFileSync(join(dir, 'src', 'app.js'), 'console.log(2)\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.seedMapPresent, true)
      assert.deepEqual(j.affectedDocs, ['overview.md', 'units/palette.md'])
    })
    withDir((dir) => {
      seedFixture(dir, BASE, { seedMap })
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'READY')
      assert.deepEqual(j.affectedDocs, [])
    })
  })

  it('pin: discovery --check es read-only en caso material (bytes + mtime)', () => {
    withDir((dir) => {
      seedFixture(dir, BASE)
      writeFileSync(join(dir, 'package.json'), '{"name":"x","version":"1.0.0"}\n')
      const before = snapshotWithMtime(dir)
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.schemaVersion, 2)
      assert.deepEqual(snapshotWithMtime(dir), before)
    })
  })

  it('pin: discovery --check es read-only sin estado persistido (bytes + mtime)', () => {
    withDir((dir) => {
      const docsDir = seedFixture(dir, BASE)
      rmSync(join(docsDir, '.discovery-state.json'))
      const before = snapshotWithMtime(dir)
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.schemaVersion, 2)
      assert.deepEqual(snapshotWithMtime(dir), before)
    })
  })

  // Pines discriminantes de la regla normalizada (`ruleVersion: 2`): el estado se
  // construye como lo escribiria el pack (hash crudo + semantic), y el CLI decide.
  const PKG_WITH_VERSION = JSON.stringify({ name: 'x', version: '1.0.0' }, null, 2) + '\n'

  it('pin rv2: bump de version con lock y CHANGELOG es minor sin materialidad', () => {
    withDir((dir) => {
      seedFixture(dir, {
        'src/app.js': 'console.log(1)\n',
        'package.json': PKG_WITH_VERSION,
        'package-lock.json': JSON.stringify({ name: 'x', version: '1.0.0', lockfileVersion: 3 }, null, 2) + '\n',
        'CHANGELOG.md': '# 1.0.0\n'
      }, { ruleVersion: 2 })
      writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.1' }, null, 2) + '\n')
      writeFileSync(join(dir, 'package-lock.json'), JSON.stringify({ name: 'x', version: '1.0.1', lockfileVersion: 3 }, null, 2) + '\n')
      writeFileSync(join(dir, 'CHANGELOG.md'), '# 1.0.1\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'minor')
      assert.equal(j.recommendedAction, 'continue')
      assert.deepEqual(j.materialReasons, [])
      assert.deepEqual(j.changedAreas, ['CHANGELOG.md', 'package-lock.json'])
    })
  })

  it('pin rv2: bump de version como unico cambio deja READY', () => {
    withDir((dir) => {
      seedFixture(dir, { 'src/app.js': 'console.log(1)\n', 'package.json': PKG_WITH_VERSION }, { ruleVersion: 2 })
      writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.1' }, null, 2) + '\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'READY')
      assert.equal(j.impact, 'none')
      assert.equal(j.recommendedAction, 'continue')
      assert.deepEqual(j.changedAreas, [])
      assert.deepEqual(j.materialReasons, [])
      assert.deepEqual(j.notes, [])
    })
  })

  it('pin rv2: cambio real en dependencies es material con la razon exacta', () => {
    withDir((dir) => {
      seedFixture(dir, {
        'src/app.js': 'console.log(1)\n',
        'package.json': JSON.stringify({ name: 'x', version: '1.0.0', dependencies: { a: '1.0.0' } }, null, 2) + '\n'
      }, { ruleVersion: 2 })
      writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.0', dependencies: { a: '2.0.0' } }, null, 2) + '\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'material')
      assert.equal(j.recommendedAction, 'regenerate')
      assert.ok(j.materialReasons.includes('archivo material modificado: package.json'))
      assert.deepEqual(j.changedAreas, ['package.json'])
    })
  })

  it('pin rv2: bump de version junto con un cambio real sigue siendo material', () => {
    withDir((dir) => {
      seedFixture(dir, {
        'src/app.js': 'console.log(1)\n',
        'package.json': JSON.stringify({ name: 'x', version: '1.0.0', scripts: { test: 'node test' } }, null, 2) + '\n'
      }, { ruleVersion: 2 })
      writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.1', scripts: { test: 'node test2' } }, null, 2) + '\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'material')
      assert.equal(j.recommendedAction, 'regenerate')
      assert.ok(j.materialReasons.includes('archivo material modificado: package.json'))
    })
  })

  it('pin rv2: reformateo de 2 a 4 espacios sin cambiar version es material', () => {
    withDir((dir) => {
      seedFixture(dir, {
        'src/app.js': 'console.log(1)\n',
        'package.json': JSON.stringify({ name: 'x', version: '1.0.0' }, null, 2) + '\n'
      }, { ruleVersion: 2 })
      writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.0' }, null, 4) + '\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'material')
      assert.equal(j.recommendedAction, 'regenerate')
      assert.ok(j.materialReasons.includes('archivo material modificado: package.json'))
    })
  })

  it('pin rv2: cambio en una version anidada es material', () => {
    withDir((dir) => {
      seedFixture(dir, {
        'src/app.js': 'console.log(1)\n',
        'package.json': JSON.stringify({ name: 'x', version: '1.0.0', config: { version: 'a' } }, null, 2) + '\n'
      }, { ruleVersion: 2 })
      writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.0', config: { version: 'b' } }, null, 2) + '\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'material')
      assert.equal(j.recommendedAction, 'regenerate')
      assert.ok(j.materialReasons.includes('archivo material modificado: package.json'))
    })
  })

  it('pin rv2: un valor string "version" en otra clave no confunde al normalizador', () => {
    withDir((dir) => {
      seedFixture(dir, {
        'src/app.js': 'console.log(1)\n',
        'package.json': JSON.stringify({ name: 'version', version: '1.0.0' }, null, 2) + '\n'
      }, { ruleVersion: 2 })
      writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'version', version: '1.0.1' }, null, 2) + '\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'READY')
      assert.equal(j.impact, 'none')
      assert.deepEqual(j.materialReasons, [])
    })
  })

  it('pin rv2: version no-string se hashea crudo y un cambio es material', () => {
    withDir((dir) => {
      seedFixture(dir, {
        'src/app.js': 'console.log(1)\n',
        'package.json': JSON.stringify({ name: 'x', version: 1 }, null, 2) + '\n'
      }, { ruleVersion: 2 })
      writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', version: 2 }, null, 2) + '\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'material')
      assert.equal(j.recommendedAction, 'regenerate')
      assert.ok(j.materialReasons.includes('archivo material modificado: package.json'))
    })
  })

  it('pin rv2: JSON invalido se hashea crudo y un cambio es material', () => {
    withDir((dir) => {
      seedFixture(dir, {
        'src/app.js': 'console.log(1)\n',
        'package.json': '{ no es json'
      }, { ruleVersion: 2 })
      writeFileSync(join(dir, 'package.json'), '{ tampoco es json')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'material')
      assert.equal(j.recommendedAction, 'regenerate')
      assert.ok(j.materialReasons.includes('archivo material modificado: package.json'))
    })
  })

  it('pin rv2: bytes UTF-8 invalidos se hashean crudos y un cambio real sigue material', () => {
    withDir((dir) => {
      // 0x80 suelto dentro de un string JSON: decodifica a U+FFFD, asi que un
      // round-trip utf8 lo reencodea distinto y colapsaria 0x80 y 0x81 al mismo
      // contenido: sin el guard, ese cambio real quedaria enmascarado (READY).
      const pkg = (byte, dep) => Buffer.concat([
        Buffer.from('{"name":"x'),
        Buffer.from([byte]),
        Buffer.from(`","version":"1.0.0","dependencies":{"a":"${dep}"}}\n`)
      ])
      seedFixture(dir, {
        'src/app.js': 'console.log(1)\n',
        'package.json': pkg(0x80, '1.0.0')
      }, { ruleVersion: 2 })
      writeFileSync(join(dir, 'package.json'), pkg(0x81, '1.0.0'))
      let r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      let j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'material')
      assert.equal(j.recommendedAction, 'regenerate')
      assert.ok(j.materialReasons.includes('archivo material modificado: package.json'))
      // Un cambio visible adicional tampoco se enmascara.
      writeFileSync(join(dir, 'package.json'), pkg(0x81, '2.0.0'))
      r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'material')
      assert.equal(j.recommendedAction, 'regenerate')
    })
  })

  // `ruleVersion: 2` con `semantic` incompleto o malformado no es producible por el
  // writer: se cae a los hashes crudos, igual que el comportamiento legacy (incluida
  // la nota de "sin hashes por archivo", que un `storedFiles` vacio perderia).
  for (const [label, semantic] of [
    ['semantic vacio', {}],
    ['hash no-string', { hash: 42, fileHashes: {} }],
    ['fileHashes array', { hash: 'abc', fileHashes: [] }],
    ['semantic array', []]
  ]) {
    it(`pin semantic invalido (${label}): cae a crudo como legacy`, () => {
      withDir((dir) => {
        const docsDir = seedFixture(dir, {
          'src/app.js': 'console.log(1)\n',
          'package.json': PKG_WITH_VERSION
        }, { withHashes: false, ruleVersion: 2 })
        editState(docsDir, (state) => { state.semantic = semantic })
        writeFileSync(join(dir, 'src', 'app.js'), 'console.log(2)\n')
        const r = run(['discovery', '--check'], dir)
        assert.equal(r.status, 0)
        const j = JSON.parse(r.stdout)
        assert.equal(j.state, 'STALE')
        assert.equal(j.impact, 'minor')
        assert.equal(j.recommendedAction, 'continue')
        assert.deepEqual(j.changedAreas, [])
        assert.equal(j.notes.length, 1)
      })
    })
  }

  it('pin legacy: estado sin ruleVersion con bump de version sigue siendo material', () => {
    withDir((dir) => {
      seedFixture(dir, { 'src/app.js': 'console.log(1)\n', 'package.json': PKG_WITH_VERSION })
      writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.1' }, null, 2) + '\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'material')
      assert.equal(j.recommendedAction, 'regenerate')
      assert.ok(j.materialReasons.includes('archivo material modificado: package.json'))
      assert.deepEqual(j.changedAreas, ['package.json'])
    })
  })

  it('pin rv2: discovery --check es read-only con bump (bytes + mtime)', () => {
    withDir((dir) => {
      seedFixture(dir, { 'src/app.js': 'console.log(1)\n', 'package.json': PKG_WITH_VERSION }, { ruleVersion: 2 })
      writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.1' }, null, 2) + '\n')
      const before = snapshotWithMtime(dir)
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'READY')
      assert.deepEqual(snapshotWithMtime(dir), before)
    })
  })

  // Rutas efimeras (`.ancleto/**` y `.discovery-map.json` raiz): mutan con cualquier
  // operacion de memoria y no deben excusar ni atribuir frescura. El lector las filtra
  // simetricamente y solo concede READY cuando TODO cambio del diff es efimero.

  const EPHEMERAL_HEALTHY = {
    ...BASE,
    '.ancleto/memory.db': 'db-1\n',
    '.ancleto/memory.db-wal': 'wal-1\n',
    '.discovery-map.json': '{"areas":[]}\n'
  }

  it('pin efimeras rv2: churn solo en .ancleto es READY sin escrituras', () => {
    withDir((dir) => {
      seedFixture(dir, EPHEMERAL_HEALTHY, { ruleVersion: 2 })
      writeFileSync(join(dir, '.ancleto', 'memory.db'), 'db-2\n')
      const before = snapshotWithMtime(dir)
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'READY')
      assert.equal(j.impact, 'none')
      assert.equal(j.recommendedAction, 'continue')
      assert.deepEqual(j.changedAreas, [])
      assert.deepEqual(j.materialReasons, [])
      assert.deepEqual(j.notes, [])
      assert.deepEqual(j.affectedDocs, [])
      assert.deepEqual(snapshotWithMtime(dir), before, 'discovery --check no escribe')
    })
  })

  it('pin efimeras rv2: churn efimero + cambio real en src es minor con area src', () => {
    withDir((dir) => {
      seedFixture(dir, EPHEMERAL_HEALTHY, { ruleVersion: 2 })
      writeFileSync(join(dir, '.ancleto', 'memory.db'), 'db-2\n')
      writeFileSync(join(dir, 'src', 'app.js'), 'console.log(2)\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'minor')
      assert.equal(j.recommendedAction, 'continue')
      assert.deepEqual(j.changedAreas, ['src'])
      assert.deepEqual(j.materialReasons, [])
    })
  })

  it('pin efimeras: archivo efimero nuevo .ancleto/memory.db-wal deja READY', () => {
    withDir((dir) => {
      seedFixture(dir, { ...BASE, '.ancleto/memory.db': 'db-1\n' }, { ruleVersion: 2 })
      writeFileSync(join(dir, '.ancleto', 'memory.db-wal'), 'wal-1\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'READY')
      assert.equal(j.impact, 'none')
      assert.equal(j.recommendedAction, 'continue')
      assert.deepEqual(j.changedAreas, [])
      assert.deepEqual(j.materialReasons, [])
      assert.deepEqual(j.notes, [])
      assert.deepEqual(j.affectedDocs, [])
    })
  })

  it('pin efimeras: eliminar el area .ancleto completa deja READY sin areas eliminadas', () => {
    withDir((dir) => {
      seedFixture(dir, EPHEMERAL_HEALTHY, { ruleVersion: 2 })
      rmSync(join(dir, '.ancleto'), { recursive: true, force: true })
      rmSync(join(dir, '.discovery-map.json'))
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'READY')
      assert.equal(j.impact, 'none')
      assert.equal(j.recommendedAction, 'continue')
      assert.deepEqual(j.changedAreas, [])
      assert.deepEqual(j.materialReasons, [])
    })
  })

  it('pin efimeras legacy: sin fileHashes y churn solo efimero sigue minor con la nota exacta', () => {
    withDir((dir) => {
      seedFixture(dir, { ...BASE, '.ancleto/memory.db': 'db-1\n' }, { withHashes: false, hash: 'deadbeef' })
      writeFileSync(join(dir, '.ancleto', 'memory.db'), 'db-2\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'minor')
      assert.equal(j.recommendedAction, 'continue')
      assert.deepEqual(j.changedAreas, [])
      assert.deepEqual(j.materialReasons, [])
      assert.deepEqual(j.notes, ['estado previo sin hashes por archivo: el cambio de contenido no se puede atribuir a un area'])
    })
  })

  it('pin forma: fileHashes no-mapa con hash desviado no lanza y cae al camino legacy', () => {
    withDir((dir) => {
      seedFixture(dir, BASE, { hash: 'deadbeef' })
      const sp = join(dir, 'docs', 'technical-discovery', '.discovery-state.json')
      const state = JSON.parse(readFileSync(sp, 'utf8'))
      state.fileHashes = 'not-an-object'
      writeFileSync(sp, JSON.stringify(state, null, 2))
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'none')
      assert.equal(j.recommendedAction, 'continue')
      assert.deepEqual(j.changedAreas, [])
      assert.deepEqual(j.materialReasons, [])
    })
  })

  it('pin anclaje: .ancleto-notes.md no es efimera', () => {
    withDir((dir) => {
      seedFixture(dir, { ...BASE, '.ancleto-notes.md': 'notas\n' })
      writeFileSync(join(dir, '.ancleto-notes.md'), 'notas 2\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'minor')
      assert.equal(j.recommendedAction, 'continue')
      assert.ok(j.changedAreas.includes('.ancleto-notes.md'))
    })
  })

  it('pin anclaje: src/ancleto/x.js no es efimera y reporta el area src', () => {
    withDir((dir) => {
      seedFixture(dir, { ...BASE, 'src/ancleto/x.js': 'x\n' })
      writeFileSync(join(dir, 'src', 'ancleto', 'x.js'), 'x 2\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'minor')
      assert.equal(j.recommendedAction, 'continue')
      assert.deepEqual(j.changedAreas, ['src'])
    })
  })

  it('pin anclaje: .ancletorc no es efimera (cambio benigno)', () => {
    withDir((dir) => {
      seedFixture(dir, BASE)
      const rc = JSON.parse(readFileSync(join(dir, '.ancletorc'), 'utf8'))
      rc.note = 'x'
      writeFileSync(join(dir, '.ancletorc'), JSON.stringify(rc, null, 2))
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'minor')
      assert.equal(j.recommendedAction, 'continue')
      assert.ok(j.changedAreas.includes('.ancletorc'))
    })
  })

  it('pin efimeras: Dockerfile eliminado con churn efimero sigue material', () => {
    withDir((dir) => {
      seedFixture(dir, { ...BASE, Dockerfile: 'FROM node:20\n', '.ancleto/memory.db': 'db-1\n' }, { ruleVersion: 2 })
      writeFileSync(join(dir, '.ancleto', 'memory.db'), 'db-2\n')
      rmSync(join(dir, 'Dockerfile'))
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'material')
      assert.equal(j.recommendedAction, 'regenerate')
      assert.ok(j.materialReasons.includes('archivo material eliminado: Dockerfile'))
    })
  })

  // Escenario del delta: con rutas efimeras presentes, el bump de version normalizado
  // sigue siendo READY (la presencia de efimeras no altera la comparacion semantica).
  it('pin efimeras rv2: bump de version con rutas efimeras presentes sigue READY', () => {
    withDir((dir) => {
      seedFixture(dir, { ...EPHEMERAL_HEALTHY, 'package.json': PKG_WITH_VERSION }, { ruleVersion: 2 })
      writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.1' }, null, 2) + '\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'READY')
      assert.equal(j.impact, 'none')
      assert.equal(j.recommendedAction, 'continue')
      assert.deepEqual(j.changedAreas, [])
      assert.deepEqual(j.materialReasons, [])
      assert.deepEqual(j.notes, [])
      assert.deepEqual(j.affectedDocs, [])
    })
  })

  // Escenario del delta: un seed-map cuyos documentos mapean a areas efimeras conserva
  // `seedMapPresent` y deja `affectedDocs` vacio cuando el unico cambio es efimero.
  it('pin efimeras: seed-map con areas efimeras conserva seedMapPresent y affectedDocs vacio', () => {
    withDir((dir) => {
      seedFixture(dir, EPHEMERAL_HEALTHY, {
        ruleVersion: 2,
        seedMap: { version: 1, generatedAt: 'x', docs: { 'overview.md': ['.ancleto', '.discovery-map.json'] } }
      })
      writeFileSync(join(dir, '.ancleto', 'memory.db'), 'db-2\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'READY')
      assert.equal(j.impact, 'none')
      assert.equal(j.recommendedAction, 'continue')
      assert.equal(j.seedMapPresent, true)
      assert.deepEqual(j.affectedDocs, [])
      assert.deepEqual(j.changedAreas, [])
    })
  })

  // Areas gitignored sin archivos versionados (`documentation/**`, `audit logs/**`):
  // no existen en un clon fresco, asi que su churn y su ausencia no deben atribuir
  // areas ni materialidad. El anclaje es a la raiz: los lookalikes siguen contando.
  const IGNORED_AREAS = {
    ...BASE,
    'documentation/guide.md': '# guia v1\n',
    'audit logs/run.log': 'log v1\n'
  }

  it('pin ignoradas: cambio de contenido bajo documentation es READY', () => {
    withDir((dir) => {
      seedFixture(dir, IGNORED_AREAS, {
        ruleVersion: 2,
        seedMap: { version: 1, generatedAt: 'x', docs: { 'overview.md': ['documentation', 'audit logs'] } }
      })
      writeFileSync(join(dir, 'documentation', 'guide.md'), '# guia v2\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'READY')
      assert.equal(j.impact, 'none')
      assert.equal(j.recommendedAction, 'continue')
      assert.equal(j.seedMapPresent, true)
      assert.deepEqual(j.changedAreas, [])
      assert.deepEqual(j.materialReasons, [])
      assert.deepEqual(j.notes, [])
      assert.deepEqual(j.affectedDocs, [])
    })
  })

  it('pin ignoradas: ausencia completa de documentation no es area raiz eliminada', () => {
    withDir((dir) => {
      seedFixture(dir, IGNORED_AREAS, { ruleVersion: 2 })
      rmSync(join(dir, 'documentation'), { recursive: true, force: true })
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'READY')
      assert.equal(j.impact, 'none')
      assert.equal(j.recommendedAction, 'continue')
      assert.deepEqual(j.changedAreas, [])
      assert.deepEqual(j.materialReasons, [])
      assert.ok(!j.materialReasons.includes('area raiz eliminada: documentation'))
      assert.deepEqual(j.notes, [])
      assert.deepEqual(j.affectedDocs, [])
    })
  })

  it('pin ignoradas: cambio de contenido bajo audit logs es READY', () => {
    withDir((dir) => {
      seedFixture(dir, IGNORED_AREAS, { ruleVersion: 2 })
      writeFileSync(join(dir, 'audit logs', 'run.log'), 'log v2\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'READY')
      assert.equal(j.impact, 'none')
      assert.equal(j.recommendedAction, 'continue')
      assert.deepEqual(j.changedAreas, [])
      assert.deepEqual(j.materialReasons, [])
      assert.deepEqual(j.notes, [])
      assert.deepEqual(j.affectedDocs, [])
    })
  })

  it('pin ignoradas: ausencia completa de audit logs no es area raiz eliminada', () => {
    withDir((dir) => {
      seedFixture(dir, IGNORED_AREAS, { ruleVersion: 2 })
      rmSync(join(dir, 'audit logs'), { recursive: true, force: true })
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'READY')
      assert.equal(j.impact, 'none')
      assert.equal(j.recommendedAction, 'continue')
      assert.deepEqual(j.changedAreas, [])
      assert.deepEqual(j.materialReasons, [])
      assert.ok(!j.materialReasons.includes('area raiz eliminada: audit logs'))
      assert.deepEqual(j.notes, [])
      assert.deepEqual(j.affectedDocs, [])
    })
  })

  for (const [rel, area] of [
    ['docs/documentation/x.md', 'docs'],
    ['documentation-extra/x.md', 'documentation-extra'],
    ['src/documentation/x.js', 'src'],
    ['docs/audit logs/x.log', 'docs'],
    ['audit logs-extra/x.log', 'audit logs-extra']
  ]) {
    it(`pin anclaje ignoradas: ${rel} no es efimera (area ${area})`, () => {
      withDir((dir) => {
        seedFixture(dir, { ...BASE, [rel]: 'v1\n' }, { ruleVersion: 2 })
        writeFileSync(join(dir, rel), 'v2\n')
        const r = run(['discovery', '--check'], dir)
        assert.equal(r.status, 0)
        const j = JSON.parse(r.stdout)
        assert.equal(j.state, 'STALE')
        assert.equal(j.impact, 'minor')
        assert.equal(j.recommendedAction, 'continue')
        assert.deepEqual(j.changedAreas, [area])
        assert.deepEqual(j.materialReasons, [])
      })
    })
  }

  it('pin ignoradas: cambio real en src con churn de documentation y audit logs es minor con area src', () => {
    withDir((dir) => {
      seedFixture(dir, IGNORED_AREAS, { ruleVersion: 2 })
      writeFileSync(join(dir, 'src', 'app.js'), 'console.log(2)\n')
      writeFileSync(join(dir, 'documentation', 'guide.md'), '# guia v2\n')
      writeFileSync(join(dir, 'audit logs', 'run.log'), 'log v2\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'minor')
      assert.equal(j.recommendedAction, 'continue')
      assert.deepEqual(j.changedAreas, ['src'])
      assert.deepEqual(j.materialReasons, [])
    })
  })

  for (const [rel, area] of [['docs/guide.md', 'docs'], ['aspec/change.md', 'aspec']]) {
    it(`pin ignoradas: cambio de contenido en ${area} sigue contando`, () => {
      withDir((dir) => {
        seedFixture(dir, { ...BASE, [rel]: 'v1\n' }, { ruleVersion: 2 })
        writeFileSync(join(dir, rel), 'v2\n')
        const r = run(['discovery', '--check'], dir)
        assert.equal(r.status, 0)
        const j = JSON.parse(r.stdout)
        assert.equal(j.state, 'STALE')
        assert.equal(j.impact, 'minor')
        assert.equal(j.recommendedAction, 'continue')
        assert.deepEqual(j.changedAreas, [area])
        assert.deepEqual(j.materialReasons, [])
      })
    })
  }

  it('pin ignoradas: el estado conserva documentation y audit logs y --check no lo reescribe', () => {
    withDir((dir) => {
      const docsDir = seedFixture(dir, IGNORED_AREAS, { ruleVersion: 2 })
      const statePath = join(docsDir, '.discovery-state.json')
      writeFileSync(join(dir, 'documentation', 'guide.md'), '# guia v2\n')
      const before = snapshotWithMtime(dir)
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'READY')
      const state = JSON.parse(readFileSync(statePath, 'utf8'))
      assert.ok(state.sources.includes('documentation/guide.md'))
      assert.ok(state.sources.includes('audit logs/run.log'))
      assert.ok(Object.hasOwn(state.fileHashes, 'documentation/guide.md'))
      assert.ok(Object.hasOwn(state.fileHashes, 'audit logs/run.log'))
      assert.equal(state.ruleVersion, 2)
      assert.deepEqual(snapshotWithMtime(dir), before, 'discovery --check no reescribe el estado')
    })
  })

  // Los pins del matcher de `discovery.exclude` van por `discovery --check`: si el
  // estado persistido coincide exactamente con lo que `computeSources` produce hoy, la
  // salida es READY. Cualquier decision de match equivocada aparece como alta o baja de
  // una ruta y rompe el READY. Ejercita el matcher real: no se duplica el regex.
  function expectReady(dir) {
    const r = run(['discovery', '--check'], dir)
    assert.equal(r.status, 0, `exit inesperado: ${r.stderr}`)
    const j = JSON.parse(r.stdout)
    assert.equal(j.state, 'READY', `esperado READY, salida: ${r.stdout}${r.stderr}`)
    assert.equal(j.impact, 'none')
    assert.deepEqual(j.changedAreas, [])
    assert.deepEqual(j.materialReasons, [])
    return j
  }

  it('exclude glob: **/*.test.* y **/*.spec.* excluyen raiz y anidado', () => {
    withDir((dir) => {
      seedFixture(dir, {
        'a.test.js': 'x\n',
        'test/specs-merge.test.js': 'x\n',
        'src/foo.test.js': 'x\n',
        'src/foo.js': 'x\n',
        'a.spec.js': 'x\n',
        'src/nested/b.spec.ts': 'x\n',
        'src/spec-utils.js': 'x\n',
        'src/foo.tests.js': 'x\n',
        'src/foo.testjs': 'x\n'
      }, {
        exclude: ['**/*.test.*', '**/*.spec.*'],
        stateSources: ['.ancletorc', 'src/foo.js', 'src/spec-utils.js', 'src/foo.tests.js', 'src/foo.testjs']
      })
      expectReady(dir)
    })
  })

  it('exclude glob: **/__tests__/** excluye raiz y anidado sin tocar el lookalike', () => {
    withDir((dir) => {
      seedFixture(dir, {
        '__tests__/x.js': 'x\n',
        'src/__tests__/b.js': 'x\n',
        'src/__tests__-extra/c.js': 'x\n',
        'src/app.js': 'x\n'
      }, {
        exclude: ['**/__tests__/**'],
        stateSources: ['.ancletorc', 'src/__tests__-extra/c.js', 'src/app.js']
      })
      expectReady(dir)
    })
  })

  it('exclude glob: **/*.png sigue excluyendo raiz y anidado', () => {
    withDir((dir) => {
      seedFixture(dir, {
        'logo.png': 'x\n',
        'assets/icon.png': 'x\n',
        'src/a/b/deep.png': 'x\n',
        'assets/icon.png.bak': 'x\n',
        'src/app.js': 'x\n'
      }, {
        exclude: ['**/*.png'],
        stateSources: ['.ancletorc', 'assets/icon.png.bak', 'src/app.js']
      })
      expectReady(dir)
    })
  })

  it('exclude glob: los patrones sin ** anclan a raiz y los lookalikes no matchean', () => {
    withDir((dir) => {
      seedFixture(dir, {
        'public/index.html': 'x\n',
        'public-x/index.html': 'x\n',
        'package-lock.json': 'x\n',
        'src/package-lock.json': 'x\n',
        'documentation-extra/x.md': 'x\n',
        'src/documentation/x.js': 'x\n',
        '__tests__-extra/y.js': 'x\n',
        'src/app.js': 'x\n'
      }, {
        exclude: ['public', 'package-lock.json', 'documentation', '**/__tests__/**'],
        stateSources: ['.ancletorc', 'public-x/index.html', 'src/package-lock.json', 'documentation-extra/x.md', 'src/documentation/x.js', '__tests__-extra/y.js', 'src/app.js']
      })
      expectReady(dir)
    })
  })

  it('exclude glob: * no cruza /, lockfiles de raiz y metacaracteres literales', () => {
    withDir((dir) => {
      seedFixture(dir, {
        'src/a.js': 'x\n',
        'src/nested/a.js': 'x\n',
        'yarn.lock': 'x\n',
        'src/yarn.lock': 'x\n',
        'pnpm-lock.yaml': 'x\n',
        'assets/(v1)+x.bin': 'x\n',
        'assets/v1x.bin': 'x\n'
      }, {
        exclude: ['src/*.js', 'yarn.lock', 'pnpm-lock.yaml', 'assets/(v1)+x.bin'],
        stateSources: ['.ancletorc', 'src/nested/a.js', 'src/yarn.lock', 'assets/v1x.bin']
      })
      expectReady(dir)
    })
  })

  it('exclude glob: ? matchea un solo caracter, no cruza / y no lanza', () => {
    withDir((dir) => {
      seedFixture(dir, {
        'src/a.js': 'x\n',
        'src/ab.js': 'x\n',
        'src/nested/a.js': 'x\n'
      }, {
        exclude: ['src/?.js'],
        stateSources: ['.ancletorc', 'src/ab.js', 'src/nested/a.js']
      })
      expectReady(dir)
    })
  })

  it('exclude glob: ** intermedio cruza cero o mas segmentos', () => {
    withDir((dir) => {
      seedFixture(dir, {
        'build/x.js': 'x\n',
        'build/a/b/x.js': 'x\n',
        'src/x.js': 'x\n'
      }, {
        exclude: ['build/**/x.js'],
        stateSources: ['.ancletorc', 'src/x.js']
      })
      expectReady(dir)
    })
  })

  it('exclude glob: un test-only no produce el area test con el estado regenerado', () => {
    withDir((dir) => {
      seedFixture(dir, {
        'src/app.js': 'console.log(1)\n',
        'test/new-case.test.js': 'x\n'
      }, {
        exclude: ['**/*.test.*'],
        stateSources: ['.ancletorc', 'src/app.js']
      })
      const j = expectReady(dir)
      assert.equal(j.recommendedAction, 'continue')
      assert.equal(j.changedAreas.includes('test'), false)
    })
  })

  it('exclude glob: un estado previo queda STALE/minor una vez y READY tras regenerar', () => {
    withDir((dir) => {
      const files = { 'src/app.js': 'console.log(1)\n', 'src/foo.test.js': 'x\n' }
      const docsDir = seedFixture(dir, files, { exclude: ['**/*.test.*'] })
      const statePath = join(docsDir, '.discovery-state.json')
      const before = readFileSync(statePath, 'utf8')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const stale = JSON.parse(r.stdout)
      assert.equal(stale.state, 'STALE')
      assert.equal(stale.impact, 'minor')
      assert.equal(stale.recommendedAction, 'continue')
      assert.deepEqual(stale.changedAreas, ['src'])
      assert.deepEqual(stale.materialReasons, [])
      assert.equal(readFileSync(statePath, 'utf8'), before, 'el estado persistido no se reescribe')
      seedFixture(dir, files, { exclude: ['**/*.test.*'], stateSources: ['.ancletorc', 'src/app.js'] })
      expectReady(dir)
    })
  })

  it('pin: directorio raiz no estructural nuevo (docs) es minor sin razon de area', () => {
    withDir((dir) => {
      seedFixture(dir, BASE)
      mkdirSync(join(dir, 'docs'), { recursive: true })
      writeFileSync(join(dir, 'docs', 'guia.md'), '# guia\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'minor')
      assert.equal(j.recommendedAction, 'continue')
      assert.deepEqual(j.materialReasons, [])
      assert.deepEqual(j.changedAreas, ['docs'])
    })
  })

  it('pin: directorio raiz estructural nuevo (aspec) sigue siendo material', () => {
    withDir((dir) => {
      seedFixture(dir, BASE)
      mkdirSync(join(dir, 'aspec'), { recursive: true })
      writeFileSync(join(dir, 'aspec', 'nota.md'), '# nota\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'material')
      assert.equal(j.recommendedAction, 'regenerate')
      assert.ok(j.materialReasons.includes('area raiz nueva: aspec'))
    })
  })

  it('gate: sin --gate un estado material sale 0 y no marca acknowledged', () => {
    withDir((dir) => {
      seedFixture(dir, BASE)
      writeFileSync(join(dir, 'package.json'), '{"name":"x","dependencies":{}}\n')
      const r = run(['discovery', '--check'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.impact, 'material')
      assert.equal('acknowledged' in j, false)
    })
  })

  it('gate: --gate en STALE material sale != 0 y la salida JSON es igual', () => {
    withDir((dir) => {
      seedFixture(dir, BASE)
      writeFileSync(join(dir, 'package.json'), '{"name":"x","dependencies":{}}\n')
      const plain = run(['discovery', '--check'], dir)
      const gated = run(['discovery', '--check', '--gate'], dir)
      assert.notEqual(gated.status, 0)
      assert.deepEqual(JSON.parse(gated.stdout), JSON.parse(plain.stdout))
      assert.equal('acknowledged' in JSON.parse(gated.stdout), false)
    })
  })

  it('gate: --gate --allow-stale en material sale 0 con acknowledged true', () => {
    withDir((dir) => {
      seedFixture(dir, BASE)
      writeFileSync(join(dir, 'package.json'), '{"name":"x","dependencies":{}}\n')
      const r = run(['discovery', '--check', '--gate', '--allow-stale'], dir)
      assert.equal(r.status, 0)
      const j = JSON.parse(r.stdout)
      assert.equal(j.state, 'STALE')
      assert.equal(j.impact, 'material')
      assert.equal(j.acknowledged, true)
    })
  })

  it('gate: --allow-stale sin --gate no altera exit ni salida', () => {
    withDir((dir) => {
      seedFixture(dir, BASE)
      writeFileSync(join(dir, 'package.json'), '{"name":"x","dependencies":{}}\n')
      const plain = run(['discovery', '--check'], dir)
      const allowed = run(['discovery', '--check', '--allow-stale'], dir)
      assert.equal(allowed.status, 0)
      assert.deepEqual(JSON.parse(allowed.stdout), JSON.parse(plain.stdout))
    })
  })

  it('gate: --gate no bloquea en READY ni en STALE minor ni en PARTIAL', () => {
    withDir((dir) => {
      seedFixture(dir, BASE)
      const ready = run(['discovery', '--check', '--gate'], dir)
      assert.equal(ready.status, 0)
      assert.equal(JSON.parse(ready.stdout).state, 'READY')
      assert.equal('acknowledged' in JSON.parse(ready.stdout), false)

      writeFileSync(join(dir, 'src', 'app.js'), 'console.log(2)\n')
      const minor = run(['discovery', '--check', '--gate'], dir)
      assert.equal(minor.status, 0)
      assert.equal(JSON.parse(minor.stdout).impact, 'minor')

      rmSync(join(dir, 'docs', 'technical-discovery', 'index.md'))
      const partial = run(['discovery', '--check', '--gate'], dir)
      assert.equal(partial.status, 0)
      assert.equal(JSON.parse(partial.stdout).state, 'PARTIAL')
    })
  })

  it('gate: --gate --allow-stale no marca acknowledged cuando el estado no bloquea', () => {
    withDir((dir) => {
      seedFixture(dir, BASE)
      const ready = run(['discovery', '--check', '--gate', '--allow-stale'], dir)
      assert.equal(ready.status, 0)
      assert.equal(JSON.parse(ready.stdout).state, 'READY')
      assert.equal('acknowledged' in JSON.parse(ready.stdout), false)

      rmSync(join(dir, 'docs', 'technical-discovery', 'index.md'))
      const partial = run(['discovery', '--check', '--gate', '--allow-stale'], dir)
      assert.equal(partial.status, 0)
      assert.equal(JSON.parse(partial.stdout).state, 'PARTIAL')
      assert.equal('acknowledged' in JSON.parse(partial.stdout), false)
    })
  })

  it('gate: --gate en MISSING sale != 0 y --gate --allow-stale sale 0 acknowledged', () => {
    withDir((dir) => {
      const blocked = run(['discovery', '--check', '--gate'], dir)
      assert.notEqual(blocked.status, 0)
      assert.equal(JSON.parse(blocked.stdout).state, 'MISSING')
      const allowed = run(['discovery', '--check', '--gate', '--allow-stale'], dir)
      assert.equal(allowed.status, 0)
      assert.equal(JSON.parse(allowed.stdout).acknowledged, true)
    })
  })
})
