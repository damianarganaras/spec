import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  MATERIAL_FILE_RES,
  PACKAGE_VERSION_SENTINEL,
  isMaterialFile,
  areaOf,
  isStructuralArea,
  isEphemeralSource,
  isEphemeralOnlyChange,
  normalizeRootPackageJson,
  computeImpact,
  affectedDocsFor
} from '../src/core/discovery-freshness.js'

describe('discovery-freshness: isMaterialFile', () => {
  it('reconoce configs de runtime y entry points anclados', () => {
    for (const rel of [
      'package.json',
      'tsconfig.json',
      'tsconfig.build.json',
      'jsconfig.json',
      'vite.config.ts',
      'webpack.config.cjs',
      'next.config.mjs',
      'docker-compose.yml',
      'docker-compose.yaml',
      'Dockerfile',
      'index.html',
      'src/index.ts',
      'src/main.jsx'
    ]) {
      assert.equal(isMaterialFile(rel), true, rel)
    }
  })

  it('no marca archivos no materiales ni patrones fuera de la raiz', () => {
    for (const rel of [
      'package-lock.json',
      'NOTES.md',
      'README.md',
      'lib/package.json',
      'src/a/index.ts',
      'src/index.tsx.bak',
      'docs/Dockerfile',
      'src/config/vite.config.ts'
    ]) {
      assert.equal(isMaterialFile(rel), false, rel)
    }
  })

  it('MATERIAL_FILE_RES es un array de regex exportado', () => {
    assert.ok(Array.isArray(MATERIAL_FILE_RES))
    assert.ok(MATERIAL_FILE_RES.every((re) => re instanceof RegExp))
  })
})

describe('discovery-freshness: areaOf', () => {
  it('usa el primer segmento como area y el archivo raiz como area propia', () => {
    assert.equal(areaOf('src/cli/index.js'), 'src')
    assert.equal(areaOf('docs/units/a.md'), 'docs')
    assert.equal(areaOf('NOTES.md'), 'NOTES.md')
    assert.equal(areaOf('Dockerfile'), 'Dockerfile')
  })
})

describe('discovery-freshness: isStructuralArea', () => {
  it('archivo raiz es estructural solo si es material', () => {
    assert.equal(isStructuralArea('Dockerfile', ['Dockerfile']), true)
    assert.equal(isStructuralArea('package.json', ['package.json']), true)
    assert.equal(isStructuralArea('NOTES.md', ['NOTES.md']), false)
    assert.equal(isStructuralArea('package-lock.json', ['package-lock.json']), false)
  })

  it('directorio raiz es estructural por defecto salvo el set no estructural', () => {
    assert.equal(isStructuralArea('src', ['src/app.js']), true)
    assert.equal(isStructuralArea('tools', ['tools/x.js']), true)
    assert.equal(isStructuralArea('lib', ['lib/x.js']), true)
    assert.equal(isStructuralArea('aspec', ['aspec/change.md']), true)
    assert.equal(isStructuralArea('docs', ['docs/guide.md']), false)
  })

  it('acepta el fallback booleano de directorio (true) o archivo raiz (false)', () => {
    assert.equal(isStructuralArea('src', true), true)
    assert.equal(isStructuralArea('docs', true), false)
    assert.equal(isStructuralArea('Dockerfile', false), true)
    assert.equal(isStructuralArea('package.json', false), true)
    assert.equal(isStructuralArea('NOTES.md', false), false)
    assert.equal(isStructuralArea('package-lock.json', false), false)
  })
})

describe('discovery-freshness: isEphemeralSource', () => {
  it('ancla los literales de raiz y prefijos exactos', () => {
    for (const rel of [
      '.discovery-map.json',
      '.ancleto',
      '.ancleto/memory.db',
      '.ancleto/working-context.md',
      'documentation',
      'documentation/x.md',
      'audit logs',
      'audit logs/x.log'
    ]) {
      assert.equal(isEphemeralSource(rel), true, rel)
    }
    for (const rel of [
      'docs/.discovery-map.json',
      'sub/.discovery-map.json',
      '.ancleto-notes.md',
      'src/ancleto/x.js',
      'docs/documentation/x.md',
      'documentation-extra/x.md',
      'src/documentation/x.js',
      'docs/audit logs/x.log',
      'audit logs-extra/x.log'
    ]) {
      assert.equal(isEphemeralSource(rel), false, rel)
    }
  })
})

describe('discovery-freshness: computeImpact', () => {
  const base = { sources: ['src/app.js', 'package.json'], fileHashes: { 'src/app.js': 'a', 'package.json': 'p' } }

  it('archivo no material nuevo en la raiz es minor con el area en changedAreas', () => {
    const r = computeImpact(base, [...base.sources, 'NOTES.md'], { ...base.fileHashes, 'NOTES.md': 'n' })
    assert.equal(r.impact, 'minor')
    assert.deepEqual(r.materialReasons, [])
    assert.deepEqual(r.changedAreas, ['NOTES.md'])
  })

  it('directorio raiz no estructural nuevo (docs) es minor sin razon de area', () => {
    const r = computeImpact(base, [...base.sources, 'docs/guide.md'], { ...base.fileHashes, 'docs/guide.md': 'g' })
    assert.equal(r.impact, 'minor')
    assert.deepEqual(r.materialReasons, [])
    assert.deepEqual(r.changedAreas, ['docs'])
  })

  it('directorio raiz estructural nuevo sigue siendo material', () => {
    const r = computeImpact(base, [...base.sources, 'tools/x.js'], { ...base.fileHashes, 'tools/x.js': 'x' })
    assert.equal(r.impact, 'material')
    assert.deepEqual(r.materialReasons, ['area raiz nueva: tools'])
    assert.deepEqual(r.changedAreas, ['tools'])
  })

  it('area raiz no estructural eliminada (docs) es minor', () => {
    const stored = {
      sources: ['docs/guide.md', 'src/app.js'],
      fileHashes: { 'docs/guide.md': 'g', 'src/app.js': 'a' }
    }
    const r = computeImpact(stored, ['src/app.js'], { 'src/app.js': 'a' })
    assert.equal(r.impact, 'minor')
    assert.deepEqual(r.materialReasons, [])
    assert.deepEqual(r.changedAreas, ['docs'])
  })

  it('area raiz estructural eliminada (lib) es material', () => {
    const stored = {
      sources: ['lib/x.js', 'src/app.js'],
      fileHashes: { 'lib/x.js': 'l', 'src/app.js': 'a' }
    }
    const r = computeImpact(stored, ['src/app.js'], { 'src/app.js': 'a' })
    assert.equal(r.impact, 'material')
    assert.deepEqual(r.materialReasons, ['area raiz eliminada: lib'])
  })

  it('materialidad por archivo sigue aplicando dentro de areas no estructurales', () => {
    const stored = { sources: ['docs/vite.config.ts'], fileHashes: { 'docs/vite.config.ts': 'v' } }
    // vite.config.ts esta anclado a la raiz: no es material dentro de docs.
    const doc = computeImpact(stored, [...stored.sources, 'docs/package.json'], { ...stored.fileHashes, 'docs/package.json': 'p' })
    assert.equal(doc.impact, 'minor')

    const root = computeImpact(base, [...base.sources, 'tsconfig.json'], { ...base.fileHashes, 'tsconfig.json': 't' })
    assert.equal(root.impact, 'material')
    assert.ok(root.materialReasons.includes('archivo material nuevo: tsconfig.json'))
  })

  it('modificar archivo material existente agrega la razon exacta', () => {
    const r = computeImpact(base, base.sources, { 'src/app.js': 'a', 'package.json': 'b' })
    assert.equal(r.impact, 'material')
    assert.deepEqual(r.materialReasons, ['archivo material modificado: package.json'])
    assert.deepEqual(r.changedAreas, ['package.json'])
  })

  it('sin fileHashes previos agrega la nota exacta y no atribuye cambios de contenido', () => {
    const r = computeImpact({ sources: base.sources }, base.sources, {})
    assert.equal(r.impact, 'minor')
    assert.deepEqual(r.notes, ['estado previo sin hashes por archivo: el cambio de contenido no se puede atribuir a un area'])
  })

  it('sin cambios es none con arreglos vacios', () => {
    const r = computeImpact(base, base.sources, { 'src/app.js': 'a', 'package.json': 'p' })
    assert.equal(r.impact, 'none')
    assert.deepEqual(r.changedAreas, [])
    assert.deepEqual(r.materialReasons, [])
    assert.deepEqual(r.notes, [])
  })
})

describe('discovery-freshness: isEphemeralOnlyChange y affectedDocsFor', () => {
  it('excusa solo desvios con al menos una ruta cambiada y todas efimeras', () => {
    assert.equal(isEphemeralOnlyChange({ a: '1' }, { a: '1' }), false)
    assert.equal(isEphemeralOnlyChange({ '.ancleto/x': '1' }, { '.ancleto/x': '2' }), true)
    assert.equal(isEphemeralOnlyChange({ '.ancleto/x': '1', 'src/a.js': '1' }, { '.ancleto/x': '2', 'src/a.js': '1' }), true)
    assert.equal(isEphemeralOnlyChange({ '.ancleto/x': '1', 'src/a.js': '1' }, { '.ancleto/x': '2', 'src/a.js': '2' }), false)
    assert.equal(isEphemeralOnlyChange('no-mapa', { a: '1' }), false)
  })

  it('affectedDocsFor cruza areas cambiadas con documentos y ordena', () => {
    const seedMap = { 'setup.md': ['package.json'], 'overview.md': ['src'], 'units/a.md': ['src', 'docs'] }
    assert.deepEqual(affectedDocsFor(seedMap, ['src']), ['overview.md', 'units/a.md'])
    assert.deepEqual(affectedDocsFor(seedMap, ['unknown']), [])
    assert.deepEqual(affectedDocsFor(null, ['src']), [])
  })
})

describe('discovery-freshness: normalizeRootPackageJson', () => {
  it('reemplaza solo el valor de version de primer nivel preservando formato', () => {
    const text = '{\n  "name": "x",\n  "version": "1.2.3",\n  "nested": { "version": "9.9.9" }\n}\n'
    const out = normalizeRootPackageJson(text)
    assert.equal(
      out,
      '{\n  "name": "x",\n  "version": "' + PACKAGE_VERSION_SENTINEL + '",\n  "nested": { "version": "9.9.9" }\n}\n'
    )
  })

  it('no altera la indentacion ni el orden de claves', () => {
    const compact = '{"version":"1.0.0","name":"x"}'
    assert.equal(normalizeRootPackageJson(compact), '{"version":"' + PACKAGE_VERSION_SENTINEL + '","name":"x"}')
  })

  it('devuelve null ante JSON invalido, sin version top-level o version no string', () => {
    assert.equal(normalizeRootPackageJson('{'), null)
    assert.equal(normalizeRootPackageJson('{"name":"x"}'), null)
    assert.equal(normalizeRootPackageJson('{"version":1}'), null)
    assert.equal(normalizeRootPackageJson('{"nested":{"version":"1.0.0"}}'), null)
    assert.equal(normalizeRootPackageJson('[]'), null)
  })

  it('devuelve null ante clave version duplicada', () => {
    assert.equal(normalizeRootPackageJson('{"version":"1.0.0","version":"2.0.0"}'), null)
  })
})
