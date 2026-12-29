import { loadModelCatalog, resolveTierModels } from './tier-models.js'

const VALID_RISKS = new Set(['low', 'medium', 'high'])

const DETERMINISTIC_STEPS = new Set([
  'state',
  'pack',
  'guard',
  'verify',
  'conformity',
  'risk',
  'archive',
  'memory-fts'
])
const SIMPLE_STEPS = new Set(['triage', 'extract', 'summary', 'general'])
const DEFAULT_STEPS = new Set(['spec-authoring', 'implementation', 'tests'])
const DEEP_STEPS = new Set(['architecture-decision', 'seed-generation'])

export function normalizeRisk(risk) {
  return VALID_RISKS.has(risk) ? risk : 'high'
}

export function recommendTier({ risk, step } = {}) {
  const normalizedRisk = normalizeRisk(risk)
  const stepName = typeof step === 'string' && step.trim() ? step : 'unknown'

  if (DETERMINISTIC_STEPS.has(stepName)) {
    return { tier: 0, step: stepName, risk: normalizedRisk, reason: 'tier-0-deterministic' }
  }
  if (SIMPLE_STEPS.has(stepName)) {
    if (normalizedRisk === 'high') {
      return { tier: 2, step: stepName, risk: normalizedRisk, reason: 'tier-2-risk-escalation' }
    }
    return { tier: 1, step: stepName, risk: normalizedRisk, reason: 'tier-1-simple' }
  }
  if (DEFAULT_STEPS.has(stepName)) {
    return { tier: 2, step: stepName, risk: normalizedRisk, reason: 'tier-2-default' }
  }
  if (DEEP_STEPS.has(stepName)) {
    return { tier: 3, step: stepName, risk: normalizedRisk, reason: 'tier-3-deep' }
  }
  if (stepName === 'review') {
    if (normalizedRisk === 'high') {
      return { tier: 3, step: stepName, risk: normalizedRisk, reason: 'tier-3-high-risk-review' }
    }
    return { tier: 2, step: stepName, risk: normalizedRisk, reason: 'tier-2-default' }
  }
  if (normalizedRisk === 'high') {
    return { tier: 3, step: stepName, risk: normalizedRisk, reason: 'fail-closed-high-risk' }
  }
  return { tier: 2, step: stepName, risk: normalizedRisk, reason: 'fail-closed-unknown-step' }
}

export function resolveTierRouting({
  risk,
  step,
  withModels = false,
  profile = 'normal',
  catalog = null,
  loadCatalog = loadModelCatalog
} = {}) {
  const recommendation = recommendTier({ risk, step })
  if (!withModels) return { ...recommendation, models: null }
  let models = null
  try {
    let snapshot = catalog
    if (snapshot === null || snapshot === undefined) {
      try {
        snapshot = loadCatalog()
      } catch {
        snapshot = null
      }
    }
    const resolved = resolveTierModels(profile, snapshot, { allowUnresolved: true })
    models = resolved.models || null
  } catch {
    models = null
  }
  return { ...recommendation, models }
}
