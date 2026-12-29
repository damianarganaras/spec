import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  normalizeRisk,
  recommendTier,
  resolveTierRouting
} from '../src/core/tier-routing.js'
import {
  TIERS,
  loadModelCatalog,
  resolveTierModels
} from '../src/core/tier-models.js'
import { run, withDir } from './support/cli.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DETERMINISTIC_STEPS = [
  'state',
  'pack',
  'guard',
  'verify',
  'conformity',
  'risk',
  'archive',
  'memory-fts'
]
const SIMPLE_STEPS = ['triage', 'extract', 'summary', 'general']
const DEFAULT_STEPS = ['spec-authoring', 'implementation', 'tests']
const DEEP_STEPS = ['architecture-decision', 'seed-generation']

function makeChange(dir, slug) {
  const changeDir = join(dir, 'aspec', 'changes', slug)
  mkdirSync(changeDir, { recursive: true })
  writeFileSync(join(changeDir, 'proposal.md'), '# Proposal\n')
  return changeDir
}

describe('tier-routing — recomendacion pura de tier', () => {
  it('normaliza riesgo ausente o invalido a high (fail-closed)', () => {
    assert.equal(normalizeRisk('low'), 'low')
    assert.equal(normalizeRisk('medium'), 'medium')
    assert.equal(normalizeRisk('high'), 'high')
    for (const invalid of [undefined, null, '', 'LOW', 'critico', 3]) {
      assert.equal(normalizeRisk(invalid), 'high', String(invalid))
    }
  })

  it('los pasos deterministas quedan en tier 0 en cualquier riesgo', () => {
    for (const step of DETERMINISTIC_STEPS) {
      for (const risk of ['low', 'medium', 'high']) {
        assert.deepEqual(recommendTier({ risk, step }), {
          tier: 0,
          step,
          risk,
          reason: 'tier-0-deterministic'
        })
      }
    }
  })

  it('mapea pasos simples, default y profundos segun riesgo', () => {
    for (const step of SIMPLE_STEPS) {
      for (const risk of ['low', 'medium']) {
        assert.deepEqual(recommendTier({ risk, step }), {
          tier: 1,
          step,
          risk,
          reason: 'tier-1-simple'
        })
      }
      assert.deepEqual(recommendTier({ risk: 'high', step }), {
        tier: 2,
        step,
        risk: 'high',
        reason: 'tier-2-risk-escalation'
      })
    }
    for (const step of DEFAULT_STEPS) {
      for (const risk of ['low', 'medium', 'high']) {
        assert.deepEqual(recommendTier({ risk, step }), {
          tier: 2,
          step,
          risk,
          reason: 'tier-2-default'
        })
      }
      assert.deepEqual(recommendTier({ step }), {
        tier: 2,
        step,
        risk: 'high',
        reason: 'tier-2-default'
      })
    }
    for (const step of DEEP_STEPS) {
      for (const risk of ['low', 'medium', 'high']) {
        assert.deepEqual(recommendTier({ risk, step }), {
          tier: 3,
          step,
          risk,
          reason: 'tier-3-deep'
        })
      }
    }
  })

  it('review escala por riesgo y el default es fail-closed', () => {
    for (const risk of ['low', 'medium']) {
      assert.deepEqual(recommendTier({ risk, step: 'review' }), {
        tier: 2,
        step: 'review',
        risk,
        reason: 'tier-2-default'
      })
    }
    assert.deepEqual(recommendTier({ risk: 'high', step: 'review' }), {
      tier: 3,
      step: 'review',
      risk: 'high',
      reason: 'tier-3-high-risk-review'
    })
    for (const risk of [undefined, null, 'invalido']) {
      assert.deepEqual(recommendTier({ risk, step: 'review' }), {
        tier: 3,
        step: 'review',
        risk: 'high',
        reason: 'tier-3-high-risk-review'
      })
    }

    for (const risk of ['low', 'medium']) {
      assert.deepEqual(recommendTier({ risk, step: 'desconocido' }), {
        tier: 2,
        step: 'desconocido',
        risk,
        reason: 'fail-closed-unknown-step'
      })
    }
    for (const risk of ['high', undefined, 'invalido']) {
      assert.deepEqual(recommendTier({ risk, step: 'desconocido' }), {
        tier: 3,
        step: 'desconocido',
        risk: 'high',
        reason: 'fail-closed-high-risk'
      })
    }
    assert.deepEqual(recommendTier({ risk: 'low' }), {
      tier: 2,
      step: 'unknown',
      risk: 'low',
      reason: 'fail-closed-unknown-step'
    })
    assert.deepEqual(recommendTier({}), {
      tier: 3,
      step: 'unknown',
      risk: 'high',
      reason: 'fail-closed-high-risk'
    })
  })

  it('es determinista y no comparte ni muta el resultado', () => {
    const input = { risk: 'low', step: 'general' }
    const first = recommendTier(input)
    const second = recommendTier(input)
    assert.deepEqual(first, second)
    assert.notEqual(first, second)
    first.tier = 3
    assert.equal(second.tier, 1)
    assert.equal(recommendTier(input).tier, 1)
    assert.deepEqual(input, { risk: 'low', step: 'general' })
    assert.deepEqual(
      Object.keys(second).sort(),
      ['reason', 'risk', 'step', 'tier']
    )
  })

  it('resuelve modelos delegando en resolveTierModels/model-catalog sin duplicar tablas', () => {
    const source = readFileSync(join(ROOT, 'src', 'core', 'tier-routing.js'), 'utf8')
    assert.doesNotMatch(source, /\b(?:const|let|var)\s+(?:TIERS|TIER_CHAINS)\b/)
    assert.doesNotMatch(source, /child_process/)
    assert.doesNotMatch(source, /\b(?:spawn|spawnSync|execFile|execFileSync)\s*\(/)
    assert.doesNotMatch(source, /node:fs|readFileSync/)
    assert.match(source, /resolveTierModels/)
    assert.match(source, /loadModelCatalog/)

    const withoutModels = resolveTierRouting({ risk: 'low', step: 'general' })
    assert.deepEqual(withoutModels, {
      tier: 1,
      step: 'general',
      risk: 'low',
      reason: 'tier-1-simple',
      models: null
    })

    const realCatalog = loadModelCatalog()
    const expectedNormal = resolveTierModels('normal', realCatalog).models
    const withModels = resolveTierRouting({
      risk: 'low',
      step: 'general',
      withModels: true
    })
    assert.deepEqual(withModels.models, TIERS.normal)
    assert.deepEqual(withModels.models, expectedNormal)

    let loadCalls = 0
    const injectedCatalog = {
      providers: {
        'opencode-go': [{ id: 'opencode-go/deepseek-v4.1-flash' }]
      }
    }
    const inmuto = resolveTierRouting({
      risk: 'low',
      step: 'general',
      withModels: true,
      profile: 'minimo',
      catalog: injectedCatalog,
      loadCatalog: () => {
        loadCalls += 1
        throw new Error('no debe cargar catalogo si se inyecta snapshot')
      }
    })
    assert.equal(loadCalls, 0)
    const expectedMinimo = Object.fromEntries(
      Object.keys(TIERS.minimo).map((agent) => [agent, 'opencode-go/deepseek-v4.1-flash'])
    )
    assert.deepEqual(inmuto.models, expectedMinimo)

    const fallback = resolveTierRouting({
      risk: 'high',
      step: 'implementation',
      withModels: true,
      profile: 'inexistente',
      loadCatalog: () => {
        throw new Error('catalogo no disponible')
      }
    })
    assert.equal(fallback.tier, 2)
    assert.equal(fallback.step, 'implementation')
    assert.equal(fallback.models, null)

    let defaultLoadCalls = 0
    resolveTierRouting({
      risk: 'low',
      step: 'general',
      withModels: true,
      catalog: null,
      profile: 'minimo',
      loadCatalog: () => {
        defaultLoadCalls += 1
        return injectedCatalog
      }
    })
    assert.equal(defaultLoadCalls, 1)
  })
})

describe('tier-routing — exposicion aditiva en risk y state next', () => {
  it('risk --json agrega routing conservando la forma existente', () => {
    withDir((dir) => {
      const lowRun = run(['risk', '--files', 'README.md', '--json'], dir)
      assert.equal(lowRun.status, 0, lowRun.stderr || lowRun.stdout)
      const low = JSON.parse(lowRun.stdout)
      assert.deepEqual(Object.keys(low), ['ok', 'risk', 'recommendedPath', 'paths', 'signals', 'routing'])
      assert.equal(low.ok, true)
      assert.equal(low.risk, 'low')
      assert.equal(low.recommendedPath, 'fast-lane')
      assert.deepEqual(low.paths, ['README.md'])
      assert.equal(low.signals.length, 1)
      assert.deepEqual(low.routing, {
        tier: 1,
        step: 'general',
        risk: 'low',
        reason: 'tier-1-simple',
        models: TIERS.normal
      })

      const highRun = run(['risk', '--files', 'src/core/state.js', '--json'], dir)
      assert.equal(highRun.status, 0, highRun.stderr || highRun.stdout)
      const high = JSON.parse(highRun.stdout)
      assert.equal(high.risk, 'high')
      assert.equal(high.recommendedPath, 'spec-required')
      assert.deepEqual(high.paths, ['src/core/state.js'])
      assert.deepEqual(high.routing, {
        tier: 2,
        step: 'implementation',
        risk: 'high',
        reason: 'tier-2-default',
        models: TIERS.normal
      })
    })
  })

  it('state next --json agrega routing por proximo paso con riesgo high y models null', () => {
    withDir((dir) => {
      makeChange(dir, 'demo')
      const readNext = () => {
        const r = run(['state', 'next', '--json'], dir)
        assert.equal(r.status, 0, r.stderr || r.stdout)
        return JSON.parse(r.stdout)
      }
      const transition = (event, extra = []) => {
        const r = run(['state', 'transition', event, '--change', 'demo', '--json', ...extra], dir)
        assert.equal(r.status, 0, r.stderr || r.stdout)
        return JSON.parse(r.stdout)
      }

      const proposed = readNext()
      assert.deepEqual(Object.keys(proposed).sort(), [
        'change',
        'events',
        'inferred',
        'next',
        'parallelActions',
        'pendingGates',
        'routing',
        'state'
      ])
      assert.equal(proposed.state, 'proposed')
      assert.deepEqual(proposed.routing, {
        tier: 2,
        step: 'spec-authoring',
        risk: 'high',
        reason: 'tier-2-default',
        models: null
      })

      transition('approve-contract', ['--approve'])
      const contracted = readNext()
      assert.equal(contracted.state, 'contracted')
      assert.equal(contracted.next.action, 'commit-checkpoint')
      assert.deepEqual(contracted.routing, {
        tier: 2,
        step: 'implementation',
        risk: 'high',
        reason: 'tier-2-default',
        models: null
      })

      transition('commit-checkpoint')
      const implementing = readNext()
      assert.equal(implementing.state, 'implementing')
      assert.equal(implementing.next.action, 'tester-pass')
      assert.deepEqual(implementing.routing, {
        tier: 2,
        step: 'tests',
        risk: 'high',
        reason: 'tier-2-default',
        models: null
      })

      transition('tester-pass')
      const verifying = readNext()
      assert.equal(verifying.state, 'verifying')
      assert.equal(verifying.next.action, 'reviewer-verdict')
      assert.deepEqual(verifying.routing, {
        tier: 3,
        step: 'review',
        risk: 'high',
        reason: 'tier-3-high-risk-review',
        models: null
      })

      transition('reviewer-verdict')
      const reviewing = readNext()
      assert.equal(reviewing.state, 'reviewing')
      assert.equal(reviewing.next.action, 'archive')
      assert.deepEqual(reviewing.routing, {
        tier: 0,
        step: 'archive',
        risk: 'high',
        reason: 'tier-0-deterministic',
        models: null
      })
    })
  })

  it('state --json (sin next) tambien expone routing coherente con el proximo paso', () => {
    withDir((dir) => {
      makeChange(dir, 'demo')
      const r = run(['state', '--change', 'demo', '--json'], dir)
      assert.equal(r.status, 0, r.stderr || r.stdout)
      const payload = JSON.parse(r.stdout)
      assert.equal(payload.state, 'proposed')
      assert.deepEqual(payload.routing, {
        tier: 2,
        step: 'spec-authoring',
        risk: 'high',
        reason: 'tier-2-default',
        models: null
      })
    })
  })
})
