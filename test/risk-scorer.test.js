import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { scoreRisk } from '../src/core/risk-scorer.js'

describe('risk-scorer puro y determinista', () => {
  it('rutas documentales de la allowlist producen riesgo low y fast-lane', () => {
    for (const path of [
      'README.md',
      'CHANGELOG.md',
      'CONTRIBUTING.md',
      'docs/guia.md',
      'docs/a/b/deep.md',
      'aspec/backlog.md'
    ]) {
      const result = scoreRisk({ paths: [path] })
      assert.equal(result.risk, 'low', path)
      assert.equal(result.recommendedPath, 'fast-lane', path)
      assert.deepEqual(result.normalizedPaths, [path], path)
      assert.equal(result.signals.length, 1, path)
      assert.equal(result.signals[0].id, 'docs-allowlist', path)
      assert.equal(result.signals[0].level, 'low', path)
      assert.equal(result.signals[0].path, path, path)
    }
  })

  it('rutas de comportamiento, contrato o configuracion son high y spec-required', () => {
    const cases = [
      ['src/core/state.js', 'implementation-path'],
      ['agents/coder.md', 'implementation-path'],
      ['skills/ancleto-archive/SKILL.md', 'implementation-path'],
      ['commands/cleto-apply.md', 'implementation-path'],
      ['templates/AGENTS.md', 'implementation-path'],
      ['plugins/x/index.js', 'implementation-path'],
      ['scripts/eval-baseline.mjs', 'implementation-path'],
      ['aspec/specs/demo/spec.md', 'implementation-path'],
      ['aspec/changes/demo/proposal.md', 'implementation-path'],
      ['.github/workflows/publish.yml', 'implementation-path'],
      ['package.json', 'manifest-config'],
      ['package-lock.json', 'manifest-config'],
      ['tool/config.json', 'manifest-config'],
      ['deploy.sh', 'manifest-config'],
      ['tool.ps1', 'manifest-config'],
      ['ci.yml', 'manifest-config']
    ]
    for (const [path, id] of cases) {
      const result = scoreRisk({ paths: [path] })
      assert.equal(result.risk, 'high', path)
      assert.equal(result.recommendedPath, 'spec-required', path)
      assert.ok(
        result.signals.some((signal) => signal.id === id && signal.level === 'high'),
        `${path} debe reportar senal ${id}`
      )
    }
  })

  it('tests y rutas desconocidas son medium fail-closed', () => {
    const testResult = scoreRisk({ paths: ['test/state.test.js'] })
    assert.equal(testResult.risk, 'medium')
    assert.equal(testResult.recommendedPath, 'spec-required')
    assert.equal(testResult.signals[0].id, 'test-path')
    assert.equal(testResult.signals[0].level, 'medium')

    for (const path of ['notas.md', 'docs/guia.txt', 'bin/helper']) {
      const result = scoreRisk({ paths: [path] })
      assert.equal(result.risk, 'medium', path)
      assert.equal(result.recommendedPath, 'spec-required', path)
      assert.equal(result.signals[0].id, 'unknown-path', path)
      assert.equal(result.signals[0].level, 'medium', path)
    }
  })

  it('lista vacia, ausente o con entradas ambiguas falla cerrado a medium/spec-required', () => {
    for (const input of [undefined, {}, { paths: [] }]) {
      const result = scoreRisk(input)
      assert.equal(result.risk, 'medium')
      assert.equal(result.recommendedPath, 'spec-required')
      assert.deepEqual(result.normalizedPaths, [])
      assert.ok(result.signals.some((signal) => signal.id === 'no-paths' && signal.level === 'medium'))
    }
    for (const raw of ['', '.', '..', 'src/../x', 'a//b', '/abs/path', 'C:/abs/path', './']) {
      const result = scoreRisk({ paths: [raw] })
      assert.equal(result.risk, 'medium', JSON.stringify(raw))
      assert.equal(result.recommendedPath, 'spec-required', JSON.stringify(raw))
      assert.deepEqual(result.normalizedPaths, [], JSON.stringify(raw))
      assert.ok(
        result.signals.some((signal) => signal.id === 'unknown-path' && signal.level === 'medium'),
        JSON.stringify(raw)
      )
    }
    // Una ruta low no puede colar una ruta ambigua como fast-lane.
    const mixed = scoreRisk({ paths: ['README.md', '../fuera'] })
    assert.equal(mixed.risk, 'medium')
    assert.equal(mixed.recommendedPath, 'spec-required')
  })

  it('el nivel mas alto domina la clasificacion combinada', () => {
    assert.equal(scoreRisk({ paths: ['README.md', 'test/a.test.js'] }).risk, 'medium')
    assert.equal(scoreRisk({ paths: ['README.md', 'docs/guia.md'] }).risk, 'low')
    assert.equal(scoreRisk({ paths: ['README.md', 'src/core/state.js'] }).risk, 'high')
    assert.equal(scoreRisk({ paths: ['test/a.test.js', 'package.json'] }).risk, 'high')
  })

  it('normaliza separadores y prefijos, deduplica y ordena de forma estable', () => {
    const normalized = scoreRisk({ paths: ['./README.md', 'docs\\guia.md', ' README.md ', 'docs/guia.md'] })
    assert.deepEqual(normalized.normalizedPaths, ['README.md', 'docs/guia.md'])
    assert.equal(normalized.risk, 'low')
    assert.equal(normalized.recommendedPath, 'fast-lane')

    const a = scoreRisk({ paths: ['test/b.test.js', 'README.md', 'src/x.js', 'README.md'] })
    const b = scoreRisk({ paths: ['src/x.js', 'test/b.test.js', 'README.md'] })
    assert.deepEqual(a, b)
    assert.deepEqual(a.normalizedPaths, ['README.md', 'src/x.js', 'test/b.test.js'])
    assert.equal(a.risk, 'high')
    assert.deepEqual(a.signals.map((signal) => signal.path), ['README.md', 'src/x.js', 'test/b.test.js'])
  })

  it('es determinista: dos llamadas equivalentes producen el mismo resultado', () => {
    const paths = ['README.md', 'src/core/state.js', 'test/risk-scorer.test.js', 'notas.md']
    assert.deepEqual(scoreRisk({ paths }), scoreRisk({ paths: [...paths] }))
  })

  it('un cambio documental permitido no oculta un archivo nuevo de codigo o config (untracked)', () => {
    for (const untracked of ['tools/nuevo.json', 'src/nuevo.js', 'config.yml']) {
      const result = scoreRisk({ paths: ['README.md', untracked] })
      assert.equal(result.risk, 'high', untracked)
      assert.equal(result.recommendedPath, 'spec-required', untracked)
      assert.ok(result.signals.some((signal) => signal.level === 'high'), untracked)
      assert.ok(result.signals.some((signal) => signal.level === 'low'), untracked)
    }
    // test/** sigue siendo medium/test-path: no debe colapsar a fast-lane.
    const withTest = scoreRisk({ paths: ['README.md', 'test/nuevo.test.js'] })
    assert.equal(withTest.risk, 'medium')
    assert.equal(withTest.recommendedPath, 'spec-required')
    assert.equal(withTest.signals.find((signal) => signal.path === 'test/nuevo.test.js').id, 'test-path')
  })
})
