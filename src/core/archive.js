import { existsSync, readFileSync, writeFileSync, renameSync, mkdirSync, readdirSync } from 'node:fs'
import { join, isAbsolute, relative, resolve, sep } from 'node:path'
import { mergeSpecText, createCanonicalSpecText } from './specs-merge.js'
import { specIssues } from './spec-check.js'
import { isSeedGateBlocking } from './discovery-freshness.js'
import { readSeedStatus } from './context-pack.js'
import { readState, finalizeArchivedInDir, isValidChangeSlug } from './state.js'

// Pipeline fail-closed de `ancleto archive <slug> --approve`:
// merge de specs -> preflight (seed + keywords) -> candidatos de promocion
// (read-only) -> move a aspec/changes/archive/YYYY-MM-DD-<slug>/.
// No escribe `.ancleto/memory.db` ni invoca al modelo.

const CHANGE_ROOT = join('aspec', 'changes')

export class ArchiveError extends Error {
  constructor(message, code = 'ARCHIVE_ERROR', report = null) {
    super(message)
    this.name = 'ArchiveError'
    this.code = code
    this.report = report
  }
}

const toPosix = (value) => String(value).replace(/\\/g, '/')

function stripAccents(value) {
  return String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

function requirementTitles(content) {
  const titles = new Set()
  const re = /^###\s+Requirement:\s*(.+?)\s*$/gm
  let match
  while ((match = re.exec(String(content))) !== null) titles.add(match[1].trim())
  return titles
}

function parseDeltaCapabilities(changeDir) {
  const specsDir = join(changeDir, 'specs')
  if (!existsSync(specsDir)) return []
  const caps = []
  for (const entry of readdirSync(specsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const deltaPath = join(specsDir, entry.name, 'spec.md')
    if (existsSync(deltaPath)) caps.push({ capability: entry.name, deltaPath })
  }
  return caps.sort((a, b) => (a.capability < b.capability ? -1 : a.capability > b.capability ? 1 : 0))
}

function extractRefTokens(value) {
  const raw = String(value || '')
  const tokens = []
  const backticks = [...raw.matchAll(/`([^`]+)`/g)].map((m) => m[1].trim()).filter(Boolean)
  if (backticks.length > 0) {
    tokens.push(...backticks)
  } else {
    for (const part of raw.split(/[,;]+/)) {
      const token = part.trim()
      if (token) tokens.push(token)
    }
  }
  return tokens.map((token) => token.replace(/[.;]+$/, '').trim()).filter(Boolean)
}

function extractCitations(proposalText) {
  const text = String(proposalText || '')
  const refs = []
  const seen = new Set()
  const add = (token) => {
    const clean = token.replace(/[.;]+$/, '').trim()
    if (!clean) return
    if (!seen.has(clean)) {
      seen.add(clean)
      refs.push(clean)
    }
  }
  for (const match of text.matchAll(/`([^`]+)`/g)) {
    const inner = match[1].trim()
    if (inner.startsWith('spec:') || inner.startsWith('path:')) add(inner)
  }
  if (refs.length === 0) {
    for (const match of text.matchAll(/spec:[A-Za-z0-9._-]+#[^`\n,;]+/g)) add(match[0])
  }
  return refs
}

export function parseDecisionCandidates(proposalText, capabilitiesMap = {}) {
  const lines = String(proposalText || '').split(/\r?\n/)
  let start = -1
  for (let i = 0; i < lines.length; i += 1) {
    if (/^##\s+Decisiones\s*$/i.test(lines[i].trim())) { start = i + 1; break }
  }
  if (start < 0) return { candidates: [], omitted: [], errors: [] }
  let end = lines.length
  for (let i = start; i < lines.length; i += 1) {
    if (/^##\s+/.test(lines[i].trim())) { end = i; break }
  }
  const section = lines.slice(start, end)
  const blocks = []
  let current = null
  const flush = () => {
    if (current && current.lines.some((l) => l.trim())) blocks.push(current)
    current = null
  }
  for (let i = 0; i < section.length; i += 1) {
    const line = section[i]
    if (/^\s*[-*]\s+/.test(line)) {
      flush()
      current = { lines: [line], line: start + i + 1 }
      continue
    }
    if (!current) continue
    if (line.trim() === '') { flush(); continue }
    current.lines.push(line)
  }
  flush()

  const omitted = []
  const errors = []
  const candidates = []
  const byKey = new Map()
  for (const block of blocks) {
    const text = block.lines.join('\n')
    const fields = {}
    for (const line of block.lines) {
      const match = line.match(/^\s*(?:[-*]\s+)?\*\*([^*:]+):\*\*\s*(.*)$/)
      if (!match) continue
      const key = stripAccents(match[1]).trim().toLowerCase().replace(/\s+/g, '_')
      if (!(key in fields)) fields[key] = match[2].trim()
    }
    const hasFields = Object.keys(fields).length > 0
    if (!hasFields) {
      if (text.includes('|')) {
        omitted.push({ line: block.line, location: `proposal.md:${block.line}`, reason: 'forma de una linea sin memory_key ni Estado' })
      }
      continue
    }
    const states = String(fields.estado || '').trim()
    const memoryKey = String(fields.memory_key || '').trim()
    if (!memoryKey) {
      if (/^aprobado$/i.test(states)) {
        errors.push({ line: block.line, location: `proposal.md:${block.line}`, reason: 'memory_key faltante' })
      } else if (states) {
        omitted.push({ line: block.line, location: `proposal.md:${block.line}`, reason: `estado: ${states}` })
      } else if (text.includes('|')) {
        omitted.push({ line: block.line, location: `proposal.md:${block.line}`, reason: 'forma de una linea sin memory_key ni Estado' })
      }
      continue
    }
    if (!/^aprobado$/i.test(states)) {
      omitted.push({
        memory_key: memoryKey,
        line: block.line,
        location: `proposal.md:${block.line}`,
        reason: `estado: ${states || 'ausente'}`
      })
      continue
    }
    const textLower = stripAccents(text).toLowerCase()
    const hasSessionText = /(nota de sesion|resumen de sesion|transcripcion|estado transitorio de tareas)/.test(textLower)
    const hasSessionKey = /(^|[-_])(session|sesion)([-_]|$)/i.test(memoryKey)
    if (hasSessionText || hasSessionKey) {
      errors.push({ memory_key: memoryKey, line: block.line, location: `proposal.md:${block.line}`, reason: 'candidato de sesion' })
      continue
    }
    const refValue = String(fields.refs || '').trim()
    const refTokens = extractRefTokens(refValue)
    const refErrors = []
    if (refTokens.length === 0) refErrors.push('refs faltantes')
    for (const token of refTokens) {
      if (token.startsWith('spec:')) {
        const body = token.slice(5)
        const hash = body.indexOf('#')
        if (hash <= 0 || hash === body.length - 1) {
          refErrors.push(`ref no resoluble: ${token}`)
          continue
        }
        const capability = body.slice(0, hash).trim()
        const requirement = body.slice(hash + 1).trim()
        const mapped = capabilitiesMap[capability]
        let titles
        if (mapped instanceof Set) {
          titles = mapped
        } else if (typeof mapped === 'string') {
          titles = requirementTitles(mapped)
        } else if (capabilitiesMap.__rootDir) {
          const specPath = join(capabilitiesMap.__rootDir, 'aspec', 'specs', capability, 'spec.md')
          titles = existsSync(specPath) ? requirementTitles(readFileSync(specPath, 'utf8')) : new Set()
        } else {
          titles = new Set()
        }
        if (!titles.has(requirement)) refErrors.push(`ref no resoluble: ${token}`)
      } else if (token.startsWith('path:')) {
        const rawPath = token.slice(5).trim().replace(/:\d+(?::\d+)?$/, '')
        const normalized = toPosix(rawPath)
        const changeRel = `aspec/changes/${capabilitiesMap.__change || ''}`
        if (normalized.startsWith('aspec/changes/') && (normalized === changeRel || normalized.startsWith(`${changeRel}/`))) {
          refErrors.push(`ref path dentro del change: ${token}`)
          continue
        }
        const rootDir = capabilitiesMap.__rootDir
        const abs = resolve(rootDir || process.cwd(), normalized)
        const rel = rootDir ? relative(resolve(rootDir), abs) : ''
        const outsideRoot = !rel || isAbsolute(rel) || rel === '..' || rel.startsWith(`..${sep}`)
        if (!rootDir || outsideRoot || !existsSync(abs)) {
          refErrors.push(`ref no resoluble: ${token}`)
        }
      } else {
        refErrors.push(`ref no resoluble: ${token}`)
      }
    }
    for (const reason of refErrors) {
      errors.push({ memory_key: memoryKey, line: block.line, location: `proposal.md:${block.line}`, reason })
    }
    if (refErrors.length > 0) continue
    const candidate = {
      memory_key: memoryKey,
      eleccion: String(fields.eleccion || '').trim(),
      descartado: String(fields.descartado || '').trim(),
      justificacion: String(fields.justificacion || '').trim(),
      refs: refTokens,
      location: `proposal.md:${block.line}`
    }
    if (byKey.has(memoryKey)) {
      const previous = byKey.get(memoryKey)
      errors.push({ memory_key: memoryKey, line: previous.line, location: previous.location, reason: `memory_key duplicada en el lote: ${memoryKey}` })
      errors.push({ memory_key: memoryKey, line: candidate.line, location: candidate.location, reason: `memory_key duplicada en el lote: ${memoryKey}` })
      continue
    }
    byKey.set(memoryKey, candidate)
    candidates.push(candidate)
  }
  if (errors.length > 0) return { candidates: [], omitted, errors }
  return { candidates, omitted, errors: [] }
}

function collectSpecPreflightFindings({ plans, deltaTexts, citedSpecs = [] }) {
  const findings = []
  for (const plan of plans) {
    const issues = specIssues(plan.output)
    if (issues.missing.length > 0 || issues.unexpected.length > 0) {
      findings.push({ capability: plan.capability, target: plan.targetRel, missing: issues.missing, unexpected: issues.unexpected })
    }
    const deltaIssues = specIssues(deltaTexts.get(plan.capability) || '')
    if (deltaIssues.missing.length > 0 || deltaIssues.unexpected.length > 0) {
      findings.push({ capability: plan.capability, delta: `aspec/changes/${plan.change}/specs/${plan.capability}/spec.md`, missing: deltaIssues.missing, unexpected: deltaIssues.unexpected })
    }
  }
  for (const cited of citedSpecs) {
    const issues = specIssues(cited.content)
    if (issues.missing.length > 0 || issues.unexpected.length > 0) {
      findings.push({ capability: cited.capability, target: cited.target, missing: issues.missing, unexpected: issues.unexpected })
    }
  }
  return findings
}

export function archiveChange({
  rootDir,
  change,
  approve = false,
  allowStale = false,
  date,
  deps = {}
} = {}) {
  const baseReport = {
    change,
    approved: approve === true,
    allowStale: allowStale === true,
    merged: [],
    preflight: null,
    candidates: [],
    archivedTo: null,
    state: null
  }
  if (!isValidChangeSlug(change)) {
    throw new ArchiveError(`slug invalido: "${change || ''}"`, 'INVALID_CHANGE', baseReport)
  }
  const changeDir = join(rootDir, CHANGE_ROOT, change)
  if (!existsSync(changeDir)) {
    throw new ArchiveError(`no existe el change "${change}" en ${CHANGE_ROOT}/`, 'CHANGE_NOT_FOUND', baseReport)
  }
  if (approve !== true) {
    throw new ArchiveError('ancleto archive requiere --approve explicito; no se escribio nada', 'APPROVAL_REQUIRED', baseReport)
  }
  const currentState = readState({ rootDir, change })
  baseReport.state = currentState.state
  const day = date || deps.date || new Date().toISOString().slice(0, 10)
  const archiveContainer = join(rootDir, CHANGE_ROOT, 'archive')
  const targetDir = join(archiveContainer, `${day}-${change}`)
  const targetRel = toPosix(relative(rootDir, targetDir))
  if (existsSync(targetDir)) {
    throw new ArchiveError(`el destino ${targetRel} ya existe; archive fail-closed`, 'TARGET_EXISTS', baseReport)
  }

  // Fase 1: computar merge de specs en memoria (sin escribir nada aun).
  const deltaCaps = parseDeltaCapabilities(changeDir)
  const deltaTexts = new Map()
  const plans = []
  const mergeErrors = []
  const mergeSpec = deps.mergeSpecText || mergeSpecText
  const createSpec = deps.createCanonicalSpecText || createCanonicalSpecText
  const plannedSpecs = {}
  const citations = []
  const citedSpecs = []
  if (deltaCaps.length > 0) {
    for (const { capability, deltaPath } of deltaCaps) {
      const deltaText = readFileSync(deltaPath, 'utf8')
      deltaTexts.set(capability, deltaText)
      const target = join(rootDir, 'aspec', 'specs', capability, 'spec.md')
      const targetRelCap = toPosix(relative(rootDir, target))
      if (existsSync(target)) {
        const result = mergeSpec(deltaText, readFileSync(target, 'utf8'))
        if (result.errors && result.errors.length > 0) {
          for (const error of result.errors) {
            mergeErrors.push({ capability, requirement: error.requirement ?? null, reason: error.reason })
          }
          continue
        }
        plans.push({ capability, target, targetRel: targetRelCap, output: result.output, operations: result.operations, changed: result.changed, created: false, change })
        plannedSpecs[capability] = result.output
      } else {
        const created = createSpec(deltaText, capability)
        if (!created) {
          mergeErrors.push({ capability, requirement: null, reason: 'canonical spec not found' })
          continue
        }
        plans.push({ capability, target, targetRel: targetRelCap, output: created.output, operations: created.operations, changed: true, created: true, change })
        plannedSpecs[capability] = created.output
      }
    }
    if (mergeErrors.length > 0) {
      throw new ArchiveError('merge de specs conflictivo; no se escribio nada', 'MERGE_CONFLICT', { ...baseReport, mergeErrors })
    }
  } else {
    const proposalPath = join(changeDir, 'proposal.md')
    const proposalText = existsSync(proposalPath) ? readFileSync(proposalPath, 'utf8') : ''
    const found = extractCitations(proposalText)
    citations.push(...found)
    if (found.length === 0) {
      mergeErrors.push({ capability: null, requirement: null, reason: 'sin delta de specs y sin cita spec:<capability>#<requirement> en proposal.md' })
    } else {
      for (const citation of found) {
        if (!citation.startsWith('spec:')) {
          mergeErrors.push({ capability: null, requirement: citation, reason: `cita no resoluble: ${citation}` })
          continue
        }
        const body = citation.slice(5)
        const hash = body.indexOf('#')
        if (hash <= 0 || hash === body.length - 1) {
          mergeErrors.push({ capability: null, requirement: body, reason: `cita no resoluble: ${citation}` })
          continue
        }
        const capability = body.slice(0, hash).trim()
        const requirement = body.slice(hash + 1).trim()
        const specPath = join(rootDir, 'aspec', 'specs', capability, 'spec.md')
        const content = existsSync(specPath) ? readFileSync(specPath, 'utf8') : ''
        const titles = requirementTitles(content)
        if (!titles.has(requirement)) {
          mergeErrors.push({ capability, requirement, reason: `cita no resoluble: ${citation}` })
          continue
        }
        if (!citedSpecs.some((item) => item.capability === capability)) {
          citedSpecs.push({ capability, target: toPosix(relative(rootDir, specPath)), content })
        }
      }
    }
    if (mergeErrors.length > 0) {
      throw new ArchiveError('preflight de citas fallido; no se escribio nada', 'CITATION_UNRESOLVED', { ...baseReport, mergeErrors })
    }
  }

  // Capacidades resolubles para refs de candidatos: planificadas o canonicas existentes.
  const capabilitiesMap = { ...plannedSpecs, __change: change, __rootDir: rootDir }
  for (const capability of Object.keys(plannedSpecs)) {
    capabilitiesMap[capability] = requirementTitles(plannedSpecs[capability])
  }
  const resolveSpec = deps.readSpecTitles
  if (typeof resolveSpec === 'function') {
    for (const key of Object.keys(capabilitiesMap)) {
      if (key.startsWith('__')) continue
      const provided = resolveSpec(key)
      if (provided) {
        capabilitiesMap[key] = provided instanceof Set ? provided : requirementTitles(provided)
      } else if (!(capabilitiesMap[key] instanceof Set)) {
        const specPath = join(rootDir, 'aspec', 'specs', key, 'spec.md')
        if (existsSync(specPath)) capabilitiesMap[key] = requirementTitles(readFileSync(specPath, 'utf8'))
      }
    }
  }

  // Fase 2: preflight de seed y keywords canonicos.
  const seed = (deps.readSeedStatus || readSeedStatus)(rootDir)
  const seedBlocking = isSeedGateBlocking(seed.state, seed.impact)
  const seedAllowed = seedBlocking && allowStale === true
  if (seedBlocking && allowStale !== true) {
    const report = {
      ...baseReport,
      preflight: { ok: false, seed: { state: seed.state, impact: seed.impact, blocking: true, allowed: false } }
    }
    throw new ArchiveError(`preflight de seed fallido: state ${seed.state} impact ${seed.impact} (use --allow-stale para eximir solo este gate)`, 'SEED_GATE', report)
  }
  const keywordFindings = collectSpecPreflightFindings({ plans, deltaTexts, citedSpecs })
  if (keywordFindings.length > 0) {
    const report = {
      ...baseReport,
      preflight: {
        ok: false,
        seed: { state: seed.state, impact: seed.impact, blocking: seedBlocking, allowed: seedAllowed },
        specs: { ok: false, findings: keywordFindings }
      }
    }
    throw new ArchiveError('preflight de keywords canonicos fallido; no se escribio nada', 'SPEC_KEYWORDS', report)
  }

  // Fase 3: extraccion y preflight read-only de candidatos de promocion.
  const proposalPath = join(changeDir, 'proposal.md')
  const proposalText = existsSync(proposalPath) ? readFileSync(proposalPath, 'utf8') : ''
  const extraction = parseDecisionCandidates(proposalText, capabilitiesMap)
  if (extraction.errors.length > 0) {
    const report = {
      ...baseReport,
      preflight: {
        ok: false,
        seed: { state: seed.state, impact: seed.impact, blocking: seedBlocking, allowed: seedAllowed },
        specs: { ok: true, findings: [] },
        candidates: { ok: false, errors: extraction.errors }
      },
      candidates: [],
      omitted: extraction.omitted,
      errors: extraction.errors
    }
    throw new ArchiveError(`preflight de candidatos de promocion fallido; change no archivado, memoria pendiente`, 'CANDIDATES_INVALID', report)
  }

  const mergedReport = plans.map((plan) => ({
    capability: plan.capability,
    target: plan.targetRel,
    created: plan.created,
    changed: plan.changed === true,
    operations: (plan.operations || []).map((op) => ({ type: op.type, requirement: op.requirement ?? op.title ?? null }))
  }))

  // Fase 4: aplicar merge de specs.
  for (const plan of plans) {
    if (plan.changed === false && !plan.created) continue
    mkdirSync(join(plan.target, '..'), { recursive: true })
    writeFileSync(plan.target, plan.output, 'utf8')
  }

  // Fase 5: move del change y finalizacion del estado en el directorio movido.
  mkdirSync(archiveContainer, { recursive: true })
  try {
    renameSync(changeDir, targetDir)
  } catch (error) {
    const report = {
      ...baseReport,
      merged: mergedReport,
      preflight: {
        ok: true,
        seed: { state: seed.state, impact: seed.impact, blocking: seedBlocking, allowed: seedAllowed },
        specs: { ok: true, findings: [] },
        candidates: { ok: true, errors: [] }
      },
      candidates: extraction.candidates,
      omitted: extraction.omitted,
      archivedTo: null,
      state: currentState.state
    }
    throw new ArchiveError(`el move a ${targetRel} fallo (merge aplicado, no archivado): ${error?.message || error}`, 'MOVE_FAILED', report)
  }
  finalizeArchivedInDir({ dir: targetDir, change, approved: true })

  return {
    change,
    approved: true,
    allowStale: allowStale === true,
    merged: mergedReport,
    preflight: {
      ok: true,
      seed: { state: seed.state, impact: seed.impact, blocking: seedBlocking, allowed: seedAllowed },
      specs: { ok: true, findings: [] },
      candidates: { ok: true, errors: [] }
    },
    candidates: extraction.candidates,
    omitted: extraction.omitted,
    citations,
    archivedTo: targetRel,
    state: 'archived'
  }
}
