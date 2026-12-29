// Evaluacion pura y determinista de las reglas de `ancleto guard`.
// Sin dependencias externas, sin I/O y sin mutar la entrada: cada regla es
// unit-testable aislando su input normalizado.

export const GUARD_RULES = [
  'declarative-validation',
  'commit-scope',
  'no-delete',
  'artifacts-language-keywords',
  'seed-freshness'
]

export const PROTECTED_BRANCHES = ['main', 'master']

const PROTECTED_PREFIXES = [
  'aspec/specs/',
  'aspec/changes/',
  '.ancleto/',
  '.opencode/agents/',
  '.opencode/commands/',
  '.opencode/skills/',
  'agents/',
  'commands/',
  'skills/',
  'templates/'
]

const PROTECTED_BASENAMES = new Set(['spec.md', 'AGENTS.md', 'PRODUCT.md', '.ancletorc'])

function toPosix(p) {
  return String(p || '').replace(/\\/g, '/').replace(/^\.\//, '').trim()
}

function globToRegExp(pattern) {
  const glob = toPosix(pattern)
  let re = ''
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]
    if (c === '*') {
      if (glob[i + 1] === '*') {
        if (glob[i + 2] === '/') {
          re += '(?:.*/)?'
          i += 2
        } else {
          re += '.*'
          i += 1
        }
      } else {
        re += '[^/]*'
      }
    } else if (c === '?') {
      re += '[^/]'
    } else if ('\\^$+?.()|{}[]'.includes(c)) {
      re += `\\${c}`
    } else {
      re += c
    }
  }
  return new RegExp(`^${re}$`)
}

export function matchesAllowedPath(file, patterns = []) {
  const normalized = toPosix(file)
  return patterns.some((pattern) => globToRegExp(pattern).test(normalized))
}

export function isProtectedPath(file) {
  const normalized = toPosix(file)
  if (!normalized) return false
  if (PROTECTED_BASENAMES.has(normalized.split('/').pop())) return true
  if (normalized.endsWith('/spec.md')) return true
  return PROTECTED_PREFIXES.some((prefix) => normalized.startsWith(prefix))
}

function finding(level, code, message, extra = {}) {
  return { level, code, message, ...extra }
}

function result(rule, findings) {
  const blocked = findings.some((f) => f.level === 'block')
  return { rule, status: blocked ? 'block' : 'pass', findings }
}

function normalizeCheckKey(name) {
  const key = String(name || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  if (key === 'test') return 'tests'
  if (key === 'linter') return 'lint'
  if (key === 'type-check' || key === 'typechecking') return 'typecheck'
  if (key === 'formatter' || key === 'formatting') return 'format'
  return key
}

export function parseProjectCommands(productText = '') {
  const lines = String(productText || '').split(/\r?\n/)
  let inSection = false
  const entries = []
  for (const line of lines) {
    if (/^##\s+Project Commands\s*$/i.test(line.trim())) {
      inSection = true
      continue
    }
    if (inSection && /^##\s+/.test(line.trim())) break
    if (!inSection) continue
    const m = line.match(/^\s*-\s+\*\*(.+?)\*\*:\s*(.*)$/)
    if (!m) continue
    const name = m[1].trim()
    const rest = m[2].trim()
    const commands = [...rest.matchAll(/`([^`]+)`/g)].map((x) => x[1].trim()).filter(Boolean)
    const omitted = /\b(no configurado|no configurada|not-configured|no aplica|n\/a)\b/i.test(rest)
    entries.push({ name, key: normalizeCheckKey(name), commands, omitted, text: rest })
  }
  return entries
}

export function evaluateDeclarativeValidation(input = {}) {
  const productText = String(input.productText || '')
  const bypass = input.bypass === undefined ? [] : [].concat(input.bypass).map((b) => String(b)).filter(Boolean)
  const configuredChecks = (input.configuredChecks || []).map((c) => String(c)).filter(Boolean)
  const findings = []
  const declared = input.declared || parseProjectCommands(productText)

  for (const b of bypass) {
    findings.push(finding('block', 'bypass-not-declared', `bypass no declarado: ${b}`))
  }

  if (declared.length === 0) {
    findings.push(finding('info', 'validation-omitted',
      'validacion no declarada: PRODUCT.md no declara ## Project Commands; se registra la omision y no se inventa runner, linter, formatter ni typechecker'))
  }

  for (const entry of declared) {
    if (entry.omitted) {
      findings.push(finding('info', 'validation-declared-omitted',
        `validacion declarada como no configurada: ${entry.name}`))
    } else if (!entry.commands || entry.commands.length === 0) {
      findings.push(finding('block', 'validation-missing-command',
        `check configurado ausente: ${entry.name} no declara comando en ## Project Commands`))
    } else {
      findings.push(finding('info', 'validation-declared',
        `check declarado: ${entry.name} -> ${entry.commands.join(' | ')}`))
    }
  }

  for (const check of configuredChecks) {
    const key = normalizeCheckKey(check)
    const match = declared.find((e) => e.key === key || normalizeCheckKey(e.name) === key)
    if (!match) {
      findings.push(finding('block', 'validation-check-missing',
        `check configurado ausente: ${check} no esta declarado en PRODUCT.md ## Project Commands`))
    } else if (match.omitted) {
      findings.push(finding('block', 'validation-check-omitted',
        `check configurado ausente: ${check} figura como no configurado en PRODUCT.md`))
    } else if (!match.commands || match.commands.length === 0) {
      findings.push(finding('block', 'validation-check-missing-command',
        `check configurado ausente: ${check} no declara comando ejecutable`))
    }
  }

  if (configuredChecks.length === 0 && declared.length > 0) {
    const declaredKeys = new Set(declared.map((e) => e.key))
    for (const standard of ['lint', 'tests', 'format', 'typecheck']) {
      if (!declaredKeys.has(standard)) {
        findings.push(finding('info', 'validation-not-declared',
          `validacion no declarada: ${standard} se registra como omitida (no se inventa comando)`))
      }
    }
  }

  return result('declarative-validation', findings)
}

export function evaluateCommitScope(input = {}) {
  const action = String(input.action || '').trim().toLowerCase()
  const command = String(input.command || '')
  const branch = String(input.branch || '').trim().toLowerCase()
  const protectedBranches = (input.protectedBranches || PROTECTED_BRANCHES).map((b) => String(b).toLowerCase())
  const files = Array.isArray(input.files) ? input.files.map(toPosix).filter(Boolean) : []
  const hasAllowed = Array.isArray(input.allowedFiles)
  const findings = []
  const inferredAction = inferCommandAction(command)

  const isPushCommand = inferredAction === 'push'
  if (action === 'push' || isPushCommand) {
    findings.push(finding('block', 'push-blocked', 'git push bloqueado: los agentes no hacen push'))
  }

  const isCommit = action === 'commit' || inferredAction === 'commit'
  if (isCommit) {
    if (!branch) {
      findings.push(finding('block', 'branch-unknown',
        'commit bloqueado: rama no determinable; no se puede verificar que no sea protegida'))
    } else if (protectedBranches.includes(branch)) {
      findings.push(finding('block', 'protected-branch',
        `commit bloqueado sobre rama protegida: ${branch}`))
    }
  }

  if (hasAllowed) {
    const outside = files.filter((file) => !matchesAllowedPath(file, input.allowedFiles))
    if (outside.length > 0) {
      findings.push(finding('block', 'file-set-outside',
        `archivos fuera del file-set permitido: ${outside.join(', ')}`, { files: outside }))
    }
  }

  return result('commit-scope', findings)
}

function detectDestructiveCommand(command) {
  const hits = []
  if (/\bgit\s+reset\s+--hard\b/i.test(command)) hits.push('git reset --hard')
  if (/\bgit\s+clean\b[^\n;&|]*/gi.test(command)) {
    for (const m of command.matchAll(/\bgit\s+clean\b([^\n;&|]*)/gi)) {
      const flags = m[1].split(/\s+/).filter((t) => t.startsWith('-')).map((f) => f.toLowerCase())
      const letters = flags.filter((f) => !f.startsWith('--')).join('')
      const hasForce = letters.includes('f') || flags.includes('--force')
      const hasDirs = letters.includes('d')
      if (hasForce && hasDirs) hits.push('git clean -fd')
    }
  }
  for (const m of command.matchAll(/\brm\b([^\n;&|]*)/gi)) {
    const tokens = m[1].trim().split(/\s+/).filter(Boolean)
    const flags = tokens.filter((t) => t.startsWith('-')).map((f) => f.toLowerCase())
    const letters = flags.filter((f) => !f.startsWith('--')).join('')
    const recursive = letters.includes('r') || flags.includes('--recursive')
    const force = letters.includes('f') || flags.includes('--force')
    if (recursive && force) hits.push('rm -rf')
  }
  return [...new Set(hits)]
}

function protectedPathsInCommand(command) {
  const found = []
  for (const m of command.matchAll(/\b(?:rm|git\s+rm)\b([^\n;&|]*)/gi)) {
    const tokens = m[1].trim().split(/\s+/).filter((t) => t && !t.startsWith('-'))
    for (const token of tokens) {
      const path = token.replace(/^['"]|['"]$/g, '')
      if (isProtectedPath(path)) found.push(toPosix(path))
    }
  }
  return [...new Set(found)]
}

export function evaluateDestructive(input = {}) {
  const command = String(input.command || '')
  const deletePaths = (input.deletePaths || []).map(toPosix).filter(Boolean)
  const findings = []

  for (const hit of detectDestructiveCommand(command)) {
    findings.push(finding('block', 'destructive-command', `comando destructivo bloqueado: ${hit}`))
  }

  const protectedDeleted = new Set([
    ...deletePaths.filter((p) => isProtectedPath(p)),
    ...protectedPathsInCommand(command)
  ])
  for (const p of [...protectedDeleted].sort()) {
    findings.push(finding('block', 'protected-delete', `borrado de archivo protegido bloqueado: ${p}`, { path: p }))
  }

  return result('no-delete', findings)
}

const TRANSLATED_PATTERNS = [
  { re: /^#{1,6}\s*(?:Requisitos?\s+(?:agregados|modificados|eliminados|renombrados)|(?:Requisitos?|Escenarios?)\s*:)/im, label: 'heading traducido (Requirement/Scenario)' },
  { re: /\*\*\s*(?:CUANDO|ENTONCES|MIENTRAS|DEBE(?:R[AÁ])?|NO\s+DEBE|PUEDE)\s*\*\*/i, label: 'keyword traducido (WHEN/THEN/SHALL)' }
]

const DELTA_PATH_RE = /(^|\/)aspec\/changes\/(?:.*\/)?specs\/(?:.*\/)?spec\.md$/i
const DELTA_HEADING_RE = /^##\s+(?:ADDED|MODIFIED|REMOVED|RENAMED)\s+Requirements\s*$/m

const EN_STOPWORDS = new Set(['the', 'and', 'with', 'that', 'this', 'from', 'for', 'are', 'is', 'be', 'must', 'not', 'when', 'then', 'shall', 'of', 'to', 'in', 'on', 'by', 'as', 'it', 'or', 'an', 'a', 'should', 'will'])
const ES_STOPWORDS = new Set(['el', 'la', 'los', 'las', 'de', 'del', 'que', 'y', 'en', 'un', 'una', 'por', 'para', 'con', 'no', 'se', 'como', 'cuando', 'entonces', 'debe', 'ser', 'este', 'esta', 'son', 'al', 'lo', 'su', 'sus', 'o', 'pero', 'más', 'mas', 'cada', 'solo', 'sólo'])

function languageScores(content) {
  const prose = String(content || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
  let en = 0
  let es = 0
  for (const raw of prose.matchAll(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+/g)) {
    const word = raw[0].toLowerCase()
    if (EN_STOPWORDS.has(word)) en += 1
    if (ES_STOPWORDS.has(word)) es += 1
  }
  return { en, es }
}

function analyzeArtifact(artifact, language) {
  const path = toPosix(artifact.path)
  const content = String(artifact.content || '')
  const findings = []
  for (const { re, label } of TRANSLATED_PATTERNS) {
    const m = content.match(re)
    if (m) {
      findings.push(finding('block', 'translated-keyword',
        `archivo ${path}: ${label} '${m[0].trim()}'; los keywords SDD son literales en ingles`, { file: path }))
    }
  }
  const isSpec = /(^|\/)spec\.md$/i.test(path) || /(^|\/)specs\/.*\.md$/i.test(path)
  if (isSpec) {
    const isDelta = DELTA_PATH_RE.test(path)
    const required = ['### Requirement:', '#### Scenario:', '**WHEN**', '**THEN**', 'SHALL']
    for (const keyword of required) {
      if (!content.includes(keyword)) {
        findings.push(finding('block', 'missing-keyword',
          `archivo ${path}: falta keyword canonico '${keyword}'`, { file: path }))
      }
    }
    if (isDelta && !DELTA_HEADING_RE.test(content)) {
      findings.push(finding('block', 'missing-keyword',
        `archivo ${path}: delta sin encabezado '## ADDED/MODIFIED/REMOVED/RENAMED Requirements'`, { file: path }))
    }
  }
  const lang = String(language || 'auto').toLowerCase()
  if ((lang === 'en' || lang === 'es') && content.trim()) {
    const { en, es } = languageScores(content)
    const target = lang === 'en' ? en : es
    const other = lang === 'en' ? es : en
    if (other >= 5 && other > target * 2) {
      findings.push(finding('block', 'language-mismatch',
        `archivo ${path}: idioma inconsistente (configurado ${lang}, detectado ${lang === 'en' ? 'es' : 'en'})`, { file: path }))
    }
  }
  return findings
}

export function evaluateArtifacts(input = {}) {
  const artifacts = Array.isArray(input.artifacts) ? input.artifacts : []
  const language = input.language || 'auto'
  const findings = []
  for (const artifact of artifacts) {
    findings.push(...analyzeArtifact(artifact, language))
  }
  return result('artifacts-language-keywords', findings)
}

// Operacion de release/archivo que hace bloqueante la frescura del seed.
// `git commit` y `git tag` son operaciones de desarrollo y no se bloquean.
// Se parte por operadores de shell (respetando comillas) para no leer el
// texto del mensaje (`-m`) como si fuera un comando encadenado.
function splitCommandSegments(command) {
  const segments = []
  let current = ''
  let quote = null
  for (let i = 0; i < command.length; i++) {
    const c = command[i]
    if (quote) {
      current += c
      if (c === '\\' && quote !== "'" && i + 1 < command.length) {
        current += command[++i]
      } else if (c === quote) {
        quote = null
      }
      continue
    }
    if (c === '"' || c === "'") {
      quote = c
      current += c
      continue
    }
    if (c === '\n' || c === '\r' || c === ';' || c === '|') {
      if (c === '|' && command[i + 1] === '|') i++
      segments.push(current)
      current = ''
      continue
    }
    if (c === '&') {
      if (command[i + 1] === '&') i++
      segments.push(current)
      current = ''
      continue
    }
    current += c
  }
  segments.push(current)
  return segments.map((s) => s.trim()).filter(Boolean)
}

const GIT_VALUE_OPTIONS = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace', '--config-env'])

function tokenizeCommandSegment(segment) {
  const text = String(segment || '')
  const tokens = []
  let current = ''
  let quote = null
  let hasToken = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quote) {
      if (c === '\\' && quote !== "'" && i + 1 < text.length) {
        current += text[++i]
      } else if (c === quote) {
        quote = null
      } else {
        current += c
      }
      continue
    }
    if (c === '"' || c === "'") {
      quote = c
      hasToken = true
      continue
    }
    if (/\s/.test(c)) {
      if (hasToken || current) {
        tokens.push(current)
        current = ''
        hasToken = false
      }
      continue
    }
    if (c === '\\' && i + 1 < text.length) {
      current += text[++i]
      hasToken = true
      continue
    }
    current += c
    hasToken = true
  }
  if (hasToken || current) tokens.push(current)
  return tokens
}

function segmentCommand(segment) {
  const tokens = tokenizeCommandSegment(segment)
  let i = 0
  while (i < tokens.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[i])) i++
  if (i >= tokens.length) return null
  const basename = tokens[i].split(/[\\/]/).pop().toLowerCase()
  const executable = basename.replace(/\.(?:exe|cmd|bat)$/i, '')
  return { executable, args: tokens.slice(i + 1) }
}

function gitSubcommand(args) {
  let i = 0
  while (i < args.length && args[i].startsWith('-')) {
    i += GIT_VALUE_OPTIONS.has(args[i]) ? 2 : 1
  }
  return (args[i] || '').toLowerCase()
}

function classifySegment(segment, depth = 0) {
  const command = segmentCommand(segment)
  if (!command) return { closing: false, action: '' }
  const { executable, args } = command
  if (executable === 'sh' || executable === 'bash') {
    for (let i = 0; i < args.length; i++) {
      const arg = args[i]
      if (arg === '--') break
      if (/^-[A-Za-z]*c[A-Za-z]*$/.test(arg)) {
        const payload = args[i + 1]
        if (payload === undefined) return { closing: false, action: '' }
        return classifyCommand(payload, depth + 1)
      }
    }
    return { closing: false, action: '' }
  }
  if (executable === 'ancleto') {
    const sub = (args[0] || '').toLowerCase()
    if (sub === 'archive') return { closing: true, action: 'archive' }
    if (sub === 'state' && (args[1] || '').toLowerCase() === 'transition' && (args[2] || '').toLowerCase() === 'archive') {
      return { closing: true, action: 'archive' }
    }
    return { closing: false, action: '' }
  }
  if (executable === 'npm') {
    const sub = args.find((arg) => !arg.startsWith('-')) || ''
    return sub.toLowerCase() === 'publish'
      ? { closing: true, action: 'publish' }
      : { closing: false, action: '' }
  }
  if (executable === 'git') {
    const sub = gitSubcommand(args)
    if (sub === 'push') return { closing: true, action: 'push' }
    if (sub === 'commit') return { closing: false, action: 'commit' }
    return { closing: false, action: '' }
  }
  return { closing: false, action: '' }
}

function classifyCommand(command, depth = 0) {
  if (depth > 5) return { closing: false, action: '' }
  let firstAction = ''
  for (const segment of splitCommandSegments(command)) {
    const { closing, action } = classifySegment(segment, depth)
    if (closing) return { closing: true, action: action || firstAction }
    if (action && !firstAction) firstAction = action
  }
  return { closing: false, action: firstAction }
}

export function inferCommandAction(command = '') {
  return classifyCommand(String(command || '')).action
}

export function isClosingOperation(command = '', action = '') {
  const cmd = String(command || '')
  const act = String(action || '').trim().toLowerCase()
  if (['push', 'publish', 'archive'].includes(act)) return true
  return classifyCommand(cmd).closing
}

// La regla del guard es mas estricta que el gate de `discovery --check --gate`
// (`isSeedGateBlocking` en discovery-freshness): aqui solo pasan READY o
// STALE con impact minor; cualquier otro estado o impact es bloqueante solo en
// contexto `gate` (--gate) o `closing` (cierre/archivo/release). En desarrollo
// reporta estado e impacto como hallazgo no bloqueante. Se evalua localmente
// para mantener este modulo puro sin imports; el estado e impact se calculan
// reutilizando `src/core/discovery-freshness.js` via el comando CLI.
export function evaluateSeedFreshness(input = {}) {
  const seedInput = input.seed && typeof input.seed === 'object' ? input.seed : input
  const state = String(seedInput.state || '').trim().toUpperCase()
  const impact = String(seedInput.impact || '').trim().toLowerCase()
  const context = typeof input.context === 'string' ? input.context.trim().toLowerCase() : ''
  const gate = input.gate === true || seedInput.gate === true || context === 'gate'
  const explicitClosing = typeof input.closing === 'boolean'
    ? input.closing
    : typeof seedInput.closing === 'boolean' ? seedInput.closing : undefined
  let closing
  if (explicitClosing !== undefined) closing = explicitClosing
  else if (context === 'closing') closing = true
  else closing = isClosingOperation(input.command ?? seedInput.command, input.action ?? seedInput.action)
  const blocking = gate || closing
  const level = blocking ? 'block' : 'info'
  const suffix = blocking ? '' : ' (no bloqueante en desarrollo)'
  const findings = []
  if (state === 'READY') {
    findings.push(finding('info', 'seed-ready', 'seed READY'))
  } else if (state === 'STALE' && impact === 'minor') {
    findings.push(finding('info', 'seed-stale-minor', `seed STALE con impact: ${impact}; se permite continuar`))
  } else if (state === 'MISSING') {
    findings.push(finding(level, 'seed-missing', `seed MISSING: se requiere technical seed antes de continuar${suffix}`))
  } else if (state === 'STALE' && impact === 'material') {
    findings.push(finding(level, 'seed-stale-material', `seed STALE con impact: material: se requiere regenerar (aprobacion explicita)${suffix}`))
  } else if (state === 'STALE') {
    findings.push(finding(level, 'seed-unverified', `seed STALE con impact no verificable: '${impact || 'desconocido'}'${suffix}`))
  } else {
    findings.push(finding(level, 'seed-unverified', `seed no verificable: estado '${state || 'desconocido'}'${suffix}`))
  }
  return result('seed-freshness', findings)
}

export function evaluateGuard(input = {}) {
  const seed = { ...(input.seed || {}) }
  if (input.gate === true) seed.gate = true
  if (typeof input.context === 'string') seed.context = input.context
  if (typeof input.closing === 'boolean') seed.closing = input.closing
  if (seed.command === undefined && input.command !== undefined) seed.command = input.command
  if (seed.action === undefined && input.action !== undefined) seed.action = input.action
  const rules = [
    evaluateDeclarativeValidation(input),
    evaluateCommitScope(input),
    evaluateDestructive(input),
    evaluateArtifacts(input),
    evaluateSeedFreshness(seed)
  ]
  const blocked = rules.some((r) => r.status === 'block')
  return {
    version: 1,
    status: blocked ? 'block' : 'pass',
    rules
  }
}
