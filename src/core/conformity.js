// Fast-lane de conformidad: valida cita + slug y genera de forma atomica
// `aspec/changes/<slug>/proposal.md` y `.state.json` en estado `proposed`.

import { mkdirSync, renameSync, rmdirSync, rmSync, writeFileSync } from 'node:fs'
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
  const changesRoot = join(rootDir, 'aspec', 'changes')
  const changeDir = join(changesRoot, slug)
  const proposalPath = join(changeDir, 'proposal.md')
  const tmpProposal = join(changeDir, '.proposal.md.tmp')
  const stateTmp = join(changeDir, `.state.json.tmp-${process.pid}`)
  const proposal = conformityProposal(slug, resolved)
  const doc = createInitialState(slug)
  let createdDir = false
  let proposalCreated = false
  try {
    mkdirSync(changesRoot, { recursive: true })
    try {
      mkdirSync(changeDir)
    } catch (error) {
      if (error?.code === 'EEXIST') {
        throw new ConformityError(`el change "${slug}" ya existe en aspec/changes/`, 'CHANGE_EXISTS')
      }
      throw error
    }
    createdDir = true
    writeFileSync(tmpProposal, proposal, 'utf8')
    renameSync(tmpProposal, proposalPath)
    proposalCreated = true
    writeState({ rootDir, change: slug, doc })
  } catch (error) {
    if (createdDir) {
      try {
        if (proposalCreated) rmSync(proposalPath, { force: true })
      } catch {
        // sin escritura parcial recuperable
      }
      try {
        rmSync(tmpProposal, { force: true })
      } catch {
        // sin escritura parcial recuperable
      }
      try {
        rmSync(stateTmp, { force: true })
      } catch {
        // sin escritura parcial recuperable
      }
      try {
        rmdirSync(changeDir)
      } catch {
        // el directorio conserva contenido ajeno
      }
    }
    if (error instanceof ConformityError) throw error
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
