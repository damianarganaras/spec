// Resolvedor unico y fail-closed de citas `spec:<capability>#<requirement>`.
// Consumido por el preflight de `ancleto archive` y por `ancleto conformity`.

import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export class CitationError extends Error {
  constructor(message, code = 'CITATION_NOT_FOUND', details = {}) {
    super(message)
    this.name = 'CitationError'
    this.code = code
    this.capability = details.capability ?? null
    this.requirement = details.requirement ?? null
  }
}

export function isValidCapabilityName(capability) {
  if (typeof capability !== 'string') return false
  if (!capability || capability === '.' || capability === '..') return false
  return /^[A-Za-z0-9._-]+$/.test(capability)
}

export function requirementTitles(content) {
  const titles = new Set()
  const re = /^###\s+Requirement:\s*(.+?)\s*$/gm
  let match
  while ((match = re.exec(String(content))) !== null) titles.add(match[1].trim())
  return titles
}

export function parseSpecCitation(raw) {
  const text = String(raw ?? '')
  if (!text.startsWith('spec:')) {
    throw new CitationError(`cita malformada: ${text}`, 'INVALID_REF', { requirement: text })
  }
  const body = text.slice(5)
  const hash = body.indexOf('#')
  if (hash <= 0 || hash === body.length - 1) {
    throw new CitationError(`cita malformada: ${text}`, 'INVALID_REF', { requirement: body })
  }
  const capability = body.slice(0, hash).trim()
  const requirement = body.slice(hash + 1).trim()
  if (!isValidCapabilityName(capability) || !requirement) {
    throw new CitationError(`cita malformada: ${text}`, 'INVALID_REF', { capability: capability || null, requirement: requirement || body })
  }
  return { raw: text, capability, requirement }
}

export function resolveSpecCitation({ rootDir, ref, titlesByCapability = null } = {}) {
  const parsed = parseSpecCitation(ref)
  const mapped = titlesByCapability ? titlesByCapability[parsed.capability] : undefined
  let titles
  if (mapped instanceof Set) {
    titles = mapped
  } else if (typeof mapped === 'string') {
    titles = requirementTitles(mapped)
  } else {
    const specPath = join(rootDir, 'aspec', 'specs', parsed.capability, 'spec.md')
    if (!existsSync(specPath)) {
      throw new CitationError(`capability inexistente o spec.md ausente: ${parsed.capability}`, 'CITATION_NOT_FOUND', parsed)
    }
    titles = requirementTitles(readFileSync(specPath, 'utf8'))
  }
  if (!titles.has(parsed.requirement)) {
    throw new CitationError(`requirement inexistente en la spec: ${parsed.requirement}`, 'CITATION_NOT_FOUND', parsed)
  }
  const specPath = join(rootDir, 'aspec', 'specs', parsed.capability, 'spec.md')
  return { ...parsed, specPath, titles }
}
