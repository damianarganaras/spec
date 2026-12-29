import { existsSync, readFileSync, writeFileSync, renameSync, readdirSync, statSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

// Maquina de estados determinista del control plane. Logica pura + persistencia
// atomica en `aspec/changes/<slug>/.state.json`, sin timestamps ni rutas absolutas.

export const STATES = ['proposed', 'contracted', 'implementing', 'verifying', 'reviewing', 'archiving', 'archived']

export const EVENTS = {
  'approve-contract': { from: 'proposed', to: 'contracted', gate: true },
  'commit-checkpoint': { from: 'contracted', to: 'implementing', gate: false },
  'tester-pass': { from: 'implementing', to: 'verifying', gate: false },
  'reviewer-verdict': { from: 'verifying', to: 'reviewing', gate: false },
  'archive': { from: 'reviewing', to: 'archiving', gate: true }
}

export const HUMAN_GATES = ['approve-contract', 'archive']

const CHANGE_ROOT = join('aspec', 'changes')

function stateError(message, code = 'STATE_ERROR') {
  const error = new Error(message)
  error.code = code
  return error
}

export function statePath({ rootDir, change }) {
  return join(rootDir, CHANGE_ROOT, change, '.state.json')
}

export function stateFileExists({ rootDir, change }) {
  return existsSync(statePath({ rootDir, change }))
}

export function createInitialState(change) {
  return {
    schemaVersion: 1,
    change,
    state: 'proposed',
    events: []
  }
}

export function parseStateText(text, change) {
  let data
  try {
    data = JSON.parse(String(text).replace(/^\uFEFF/, ''))
  } catch {
    throw stateError(`estado ilegible para el change "${change}": JSON invalido`, 'STATE_INVALID')
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw stateError(`estado ilegible para el change "${change}": se esperaba un objeto JSON`, 'STATE_INVALID')
  }
  if (!STATES.includes(data.state)) {
    throw stateError(`estado desconocido para el change "${change}": "${data.state}"`, 'STATE_UNKNOWN')
  }
  if (!Array.isArray(data.events)) {
    throw stateError(`estado ilegible para el change "${change}": events debe ser un arreglo`, 'STATE_INVALID')
  }
  if (data.change !== undefined && data.change !== change) {
    throw stateError(`estado inconsistente: el archivo declara change "${data.change}" y se esperaba "${change}"`, 'STATE_INVALID')
  }
  return {
    schemaVersion: data.schemaVersion ?? 1,
    change,
    state: data.state,
    events: data.events.map((entry) => ({ ...entry }))
  }
}

export function readState({ rootDir, change }) {
  const file = statePath({ rootDir, change })
  if (!existsSync(file)) return createInitialState(change)
  return parseStateText(readFileSync(file, 'utf8'), change)
}

function serializeState({ change, doc }) {
  return `${JSON.stringify({
    schemaVersion: doc.schemaVersion ?? 1,
    change,
    state: doc.state,
    events: doc.events
  }, null, 2)}\n`
}

export function writeState({ rootDir, change, doc }) {
  const dir = join(rootDir, CHANGE_ROOT, change)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  const file = statePath({ rootDir, change })
  const serialized = serializeState({ change, doc })
  const tmp = `${file}.tmp-${process.pid}`
  writeFileSync(tmp, serialized, 'utf8')
  renameSync(tmp, file)
  return { schemaVersion: doc.schemaVersion ?? 1, change, state: doc.state, events: doc.events }
}

// Escritura directa en un directorio de change ya movido (archive).
export function writeStateInDir({ dir, change, doc }) {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  const file = join(dir, '.state.json')
  const serialized = serializeState({ change, doc })
  const tmp = `${file}.tmp-${process.pid}`
  writeFileSync(tmp, serialized, 'utf8')
  renameSync(tmp, file)
  return { schemaVersion: doc.schemaVersion ?? 1, change, state: doc.state, events: doc.events }
}

function parallelAction(id, agent, action, scope, readOnly) {
  return { id, agent, action, scope: [...scope], event: null, readOnly }
}

export function parallelActionsFor(state) {
  if (state === 'contracted') {
    return [
      parallelAction('coder-implementation', 'coder', 'implement', ['src/**'], false),
      parallelAction('tester-tests', 'tester', 'write-tests', ['test/**'], false),
      parallelAction('seed-check', 'technical-discovery', 'seed-check', ['docs/technical-discovery/**'], true)
    ]
  }
  if (state === 'implementing') {
    return [
      ...parallelActionsFor('contracted'),
      parallelAction('reviewer-checkpoint', 'reviewer', 'review-checkpoint', ['affected-set'], true)
    ]
  }
  return []
}

export function nextAction({ change, state }) {
  if (!STATES.includes(state)) {
    throw stateError(`estado desconocido: "${state}"`, 'STATE_UNKNOWN')
  }
  const base = { change, state, next: null, pendingGates: [], parallelActions: parallelActionsFor(state) }
  if (state === 'proposed') {
    return {
      ...base,
      next: {
        action: 'approve-contract',
        event: 'approve-contract',
        gate: 'approve-contract',
        suggestedCommand: `ancleto state transition approve-contract --change ${change} --approve`,
        suggestedAgent: 'orchestrator'
      },
      pendingGates: ['approve-contract']
    }
  }
  if (state === 'contracted') {
    return {
      ...base,
      next: {
        action: 'commit-checkpoint',
        event: 'commit-checkpoint',
        gate: null,
        suggestedCommand: `ancleto state transition commit-checkpoint --change ${change}`,
        suggestedAgent: 'coder'
      }
    }
  }
  if (state === 'implementing') {
    return {
      ...base,
      next: {
        action: 'tester-pass',
        event: 'tester-pass',
        gate: null,
        suggestedCommand: `ancleto state transition tester-pass --change ${change}`,
        suggestedAgent: 'tester'
      }
    }
  }
  if (state === 'verifying') {
    return {
      ...base,
      next: {
        action: 'reviewer-verdict',
        event: 'reviewer-verdict',
        gate: null,
        suggestedCommand: `ancleto state transition reviewer-verdict --change ${change}`,
        suggestedAgent: 'reviewer'
      }
    }
  }
  if (state === 'reviewing') {
    return {
      ...base,
      next: {
        action: 'archive',
        event: 'archive',
        gate: 'archive',
        suggestedCommand: `ancleto archive ${change} --approve`,
        suggestedAgent: 'documenter'
      },
      pendingGates: ['archive']
    }
  }
  if (state === 'archiving') {
    return {
      ...base,
      next: {
        action: 'archive',
        event: 'archive',
        gate: null,
        suggestedCommand: `ancleto archive ${change} --approve`,
        suggestedAgent: 'documenter'
      }
    }
  }
  return base
}

export function transitionState({ rootDir, change, event, approved = false }) {
  const spec = EVENTS[event]
  if (!spec) {
    throw stateError(`evento desconocido: "${event}"`, 'EVENT_UNKNOWN')
  }
  const doc = readState({ rootDir, change })
  if (doc.state !== spec.from) {
    throw stateError(`transicion invalida "${event}" desde "${doc.state}" (requiere "${spec.from}")`, 'INVALID_TRANSITION')
  }
  if (spec.gate && approved !== true) {
    const error = stateError(`el evento "${event}" requiere aprobacion explicita (--approve)`, 'APPROVAL_REQUIRED')
    error.requiresApproval = event
    throw error
  }
  const record = { event, from: spec.from, to: spec.to, approved: approved === true }
  const nextDoc = {
    schemaVersion: doc.schemaVersion ?? 1,
    change,
    state: spec.to,
    events: [...doc.events, record]
  }
  writeState({ rootDir, change, doc: nextDoc })
  return { change, event, from: spec.from, to: spec.to, approved: approved === true, state: spec.to, events: nextDoc.events }
}

// Finalizacion del comando archive: deja el estado en `archived` registrando el
// evento archive aprobado. Llamado solo despues del move exitoso.
function buildArchivedDoc(doc, { change, approved }) {
  const events = [...doc.events]
  if (doc.state === 'reviewing') {
    events.push({ event: 'archive', from: 'reviewing', to: 'archiving', approved: approved === true })
  }
  if (doc.state === 'reviewing' || doc.state === 'archiving') {
    events.push({ event: 'archive', from: 'archiving', to: 'archived', approved: approved === true })
  } else {
    events.push({ event: 'archive', from: doc.state, to: 'archived', approved: approved === true })
  }
  return { schemaVersion: doc.schemaVersion ?? 1, change, state: 'archived', events }
}

export function finalizeArchived({ rootDir, change, approved = true }) {
  const doc = readState({ rootDir, change })
  if (doc.state === 'archived') return doc
  const nextDoc = buildArchivedDoc(doc, { change, approved })
  return writeState({ rootDir, change, doc: nextDoc })
}

// Finaliza el estado dentro del directorio ya movido a `aspec/changes/archive/`.
export function finalizeArchivedInDir({ dir, change, approved = true }) {
  const file = join(dir, '.state.json')
  const doc = existsSync(file)
    ? parseStateText(readFileSync(file, 'utf8'), change)
    : createInitialState(change)
  if (doc.state === 'archived') return doc
  const nextDoc = buildArchivedDoc(doc, { change, approved })
  return writeStateInDir({ dir, change, doc: nextDoc })
}

export function listActiveChanges({ rootDir }) {
  const dir = join(rootDir, CHANGE_ROOT)
  if (!existsSync(dir)) return []
  const names = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    if (entry.name === 'archive') continue
    if (!existsSync(join(dir, entry.name, 'proposal.md')) && !existsSync(join(dir, entry.name, 'tasks.md')) && !existsSync(join(dir, entry.name, 'specs'))) continue
    names.push(entry.name)
  }
  return names.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
}

// Resuelve el change activo de forma determinista; 0 o >=2 coincidencias => fail-closed.
export function resolveActiveChange({ rootDir, change }) {
  if (change) return change
  const active = listActiveChanges({ rootDir })
  if (active.length === 1) return active[0]
  if (active.length === 0) {
    throw stateError('no hay change activo en aspec/changes/', 'NO_ACTIVE_CHANGE')
  }
  throw stateError(`hay ${active.length} changes activos y falta --change: ${active.join(', ')}`, 'AMBIGUOUS_CHANGE')
}

export function isValidChangeSlug(slug) {
  return typeof slug === 'string' && slug.length > 0 && !slug.includes('/') && !slug.includes('\\') && slug !== '.' && slug !== '..'
}

export function changeDirFor({ rootDir, change }) {
  const dir = join(rootDir, CHANGE_ROOT, change)
  if (!isValidChangeSlug(change) || !existsSync(dir) || !statSync(dir).isDirectory()) {
    throw stateError(`no existe el change "${change}" en ${CHANGE_ROOT}/`, 'CHANGE_NOT_FOUND')
  }
  return dir
}
