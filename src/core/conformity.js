// Fast-lane de conformidad: valida cita + slug y genera de forma atomica
// `aspec/changes/<slug>/proposal.md` y `.state.json` en estado `proposed`.

import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInitialState, isValidChangeSlug, writeState } from './state.js'
import { CitationError, resolveSpecCitation } from './spec-citations.js'

export class ConformityError extends Error {
  constructor(message, code = 'CONFORMITY_ERROR') {
    super(message)
    this.name = 'ConformityError'
    this.code = code
  }
}

export function conformityProposal(slug, { capability, requirement }) {
  const citation = `\`spec:${capability}#${requirement}\``
  return [
    `# Proposal: ${slug}`,
    '',
    '## Why',
    '',
    `Conformidad con ${citation}.`,
    '',
    '## What Changes',
    '',
    `- Alinear el comportamiento con ${citation}.`,
    '',
    '## Impact',
    '',
    '- Change de conformidad generado por `ancleto conformity`; sin delta de specs.',
    ''
  ].join('\n')
}

export function createConformityChange({ rootDir, ref, slug } = {}) {
  if (typeof slug !== 'string' || !isValidChangeSlug(slug)) {
    throw new ConformityError(`slug invalido: "${slug ?? ''}"`, 'INVALID_SLUG')
  }
  let resolved
  try {
    resolved = resolveSpecCitation({ rootDir, ref })
  } catch (error) {
    if (error instanceof CitationError) throw new ConformityError(error.message, error.code)
    throw error
  }
  const changeDir = join(rootDir, 'aspec', 'changes', slug)
  if (existsSync(changeDir)) {
    throw new ConformityError(`el change "${slug}" ya existe en aspec/changes/`, 'CHANGE_EXISTS')
  }
  const proposal = conformityProposal(slug, resolved)
  const doc = createInitialState(slug)
  try {
    mkdirSync(changeDir, { recursive: true })
    const tmpProposal = join(changeDir, '.proposal.md.tmp')
    writeFileSync(tmpProposal, proposal, 'utf8')
    renameSync(tmpProposal, join(changeDir, 'proposal.md'))
    writeState({ rootDir, change: slug, doc })
  } catch (error) {
    try {
      rmSync(changeDir, { recursive: true, force: true })
    } catch {
      // sin escritura parcial recuperable
    }
    throw new ConformityError(`no se pudo escribir el change: ${error?.message || error}`, 'WRITE_FAILED')
  }
  return {
    ok: true,
    slug,
    state: 'proposed',
    ref: {
      raw: resolved.raw,
      capability: resolved.capability,
      requirement: resolved.requirement
    },
    files: [
      `aspec/changes/${slug}/proposal.md`,
      `aspec/changes/${slug}/.state.json`
    ]
  }
}
