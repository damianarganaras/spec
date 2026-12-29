// Scorer puro y determinista de riesgo por rutas cambiadas.
// Sin fs, git, red ni tiempo: solo clasifica rutas normalizadas.

const DOCS_ALLOWLIST = new Set([
  'README.md',
  'CHANGELOG.md',
  'CONTRIBUTING.md',
  'aspec/backlog.md'
])

const DOCS_MARKDOWN_RE = /^docs\/(?:.+\/)?[^/]+\.md$/

const HIGH_PREFIXES = [
  'src/',
  'agents/',
  'skills/',
  'commands/',
  'templates/',
  'plugins/',
  'scripts/',
  'aspec/specs/',
  'aspec/changes/',
  '.github/'
]

const HIGH_FILES = new Set(['package.json', 'package-lock.json'])

const CODE_EXT_RE = /\.(?:js|mjs|cjs|ts|json|yml|yaml|sh|ps1)$/i

function compareCode(a, b) {
  return a < b ? -1 : a > b ? 1 : 0
}

function makeSignal(id, level, path, reason) {
  return { id, level, path, reason }
}

function normalizeRiskPath(raw) {
  if (typeof raw !== 'string') {
    return { path: null, ambiguous: true, raw: String(raw ?? '') }
  }
  let value = raw.trim().replace(/\\/g, '/')
  if (!value) return { path: null, ambiguous: true, raw }
  if (value.startsWith('/') || /^[A-Za-z]:\//.test(value)) return { path: value, ambiguous: true, raw }
  while (value.startsWith('./')) value = value.slice(2)
  if (!value) return { path: null, ambiguous: true, raw }
  const segments = value.split('/')
  if (segments.some((segment) => segment === '' || segment === '.' || segment === '..')) {
    return { path: value, ambiguous: true, raw }
  }
  return { path: value, ambiguous: false, raw }
}

function classifyPath(path) {
  if (DOCS_ALLOWLIST.has(path)) {
    return makeSignal('docs-allowlist', 'low', path, 'ruta en allowlist documental')
  }
  if (DOCS_MARKDOWN_RE.test(path)) {
    return makeSignal('docs-allowlist', 'low', path, 'documentacion markdown bajo docs/')
  }
  if (HIGH_PREFIXES.some((prefix) => path.startsWith(prefix))) {
    return makeSignal('implementation-path', 'high', path, 'ruta de implementacion o contrato')
  }
  if (HIGH_FILES.has(path)) {
    return makeSignal('manifest-config', 'high', path, 'manifiesto de proyecto')
  }
  if (path.startsWith('test/')) {
    return makeSignal('test-path', 'medium', path, 'ruta de tests')
  }
  if (CODE_EXT_RE.test(path)) {
    return makeSignal('manifest-config', 'high', path, 'archivo de codigo o configuracion')
  }
  return makeSignal('unknown-path', 'medium', path, 'ruta no clasificada')
}

function sortSignals(signals) {
  return signals.sort((a, b) => {
    const byPath = compareCode(a.path ?? '', b.path ?? '')
    if (byPath !== 0) return byPath
    return compareCode(a.id, b.id)
  })
}

export function scoreRisk({ paths = [] } = {}) {
  const list = Array.isArray(paths) ? paths : []
  const signals = []
  const normalizedPaths = []
  const seen = new Set()

  for (const raw of list) {
    const normalized = normalizeRiskPath(raw)
    if (normalized.ambiguous) {
      const key = `ambiguous:${normalized.raw}`
      if (seen.has(key)) continue
      seen.add(key)
      signals.push(makeSignal('unknown-path', 'medium', normalized.path, 'ruta ambigua o no normalizable'))
      continue
    }
    if (seen.has(normalized.path)) continue
    seen.add(normalized.path)
    normalizedPaths.push(normalized.path)
    signals.push(classifyPath(normalized.path))
  }

  normalizedPaths.sort(compareCode)
  sortSignals(signals)

  if (signals.length === 0) {
    signals.push(makeSignal('no-paths', 'medium', null, 'sin rutas para evaluar'))
  }

  const levels = new Set(signals.map((signal) => signal.level))
  let risk = 'low'
  if (levels.has('high')) risk = 'high'
  else if (levels.has('medium')) risk = 'medium'

  return {
    risk,
    recommendedPath: risk === 'low' ? 'fast-lane' : 'spec-required',
    signals,
    normalizedPaths
  }
}
