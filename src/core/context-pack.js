import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { computeAffectedSet } from './affected-set.js'
import { parseProjectCommands } from './guard.js'
import { machineEnvPath } from './machine-env.js'
import { createReadonlyMemoryEngine, defaultMemoryDbPath } from './memory/engine.js'

export const CHARS_PER_TOKEN = 4
export const DEFAULT_BUDGET = 6000
export const SECTIONS = ['state', 'specs', 'memory', 'env', 'diff', 'files', 'checks', 'seed']
// Prioridad fija de asignacion de presupuesto (independiente del orden de render).
export const SECTION_PRIORITY = ['state', 'seed', 'checks', 'env', 'specs', 'memory', 'diff', 'files']

const HERE = dirname(fileURLToPath(import.meta.url))
const CLI_ENTRY = join(HERE, '..', 'cli', 'index.js')
const PREVIEW_CHARS = 240

const toPosix = (value) => String(value).replace(/\\/g, '/')
const sortStrings = (list) => [...list].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
const oneLine = (value) => String(value).replace(/\r?\n/g, ' | ').trim()

function tokenizeTopic(topic) {
  return [...new Set(
    String(topic || '')
      .toLowerCase()
      .split(/[^a-z0-9áéíóúñü_-]+/i)
      .map((s) => s.trim())
      .filter((s) => s.length >= 3)
  )].sort()
}

function defaultRunGit(rootDir) {
  return (args) => {
    const res = spawnSync('git', args, {
      cwd: rootDir,
      encoding: 'utf8',
      shell: false,
      windowsHide: true,
      maxBuffer: 10 * 1024 * 1024
    })
    if (res.error || typeof res.status !== 'number') {
      return { ok: false, stdout: '', stderr: String(res.error?.message || 'git no disponible') }
    }
    return { ok: res.status === 0, stdout: res.stdout || '', stderr: res.stderr || '' }
  }
}

function defaultReadSeed(rootDir) {
  const res = spawnSync(process.execPath, [CLI_ENTRY, 'discovery', '--check'], {
    cwd: rootDir,
    encoding: 'utf8',
    shell: false,
    windowsHide: true,
    maxBuffer: 10 * 1024 * 1024
  })
  if (res.error || typeof res.status !== 'number') {
    return { state: 'MISSING', impact: 'none' }
  }
  try {
    const parsed = JSON.parse(res.stdout || '{}')
    return { state: parsed.state || 'MISSING', impact: parsed.impact || 'none' }
  } catch {
    return { state: 'MISSING', impact: 'none' }
  }
}

function defaultSearchMemory(rootDir, query, limit) {
  const dbPath = defaultMemoryDbPath(rootDir)
  if (!existsSync(dbPath)) return { available: false, items: [] }
  let engine
  try {
    engine = createReadonlyMemoryEngine(dbPath)
    const items = engine.searchMemory({ query, limit }) || []
    return { available: true, items }
  } catch {
    return { available: false, items: [], error: true }
  } finally {
    try {
      engine?.close?.()
    } catch {
      // la DB ya puede estar cerrada
    }
  }
}

function readText(path) {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return ''
  }
}

function readActiveChanges(rootDir) {
  const base = join(rootDir, 'aspec', 'changes')
  if (!existsSync(base)) return { available: false, names: [] }
  let entries
  try {
    entries = readdirSync(base, { withFileTypes: true })
  } catch {
    return { available: false, names: [] }
  }
  const names = entries
    .filter((e) => e.isDirectory() && e.name !== 'archive')
    .filter((e) => existsSync(join(base, e.name, 'proposal.md')) || existsSync(join(base, e.name, 'tasks.md')))
    .map((e) => e.name)
  return { available: true, names: sortStrings(names) }
}

function readChangeArtifacts(rootDir, change) {
  const base = join(rootDir, 'aspec', 'changes', change)
  if (!existsSync(base)) return null
  const specsDir = join(base, 'specs')
  const specs = []
  if (existsSync(specsDir)) {
    let caps = []
    try {
      caps = readdirSync(specsDir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)
    } catch {
      caps = []
    }
    for (const cap of sortStrings(caps)) {
      const file = join(specsDir, cap, 'spec.md')
      if (!existsSync(file)) continue
      const reqs = readRequirementHeadings(readText(file))
      specs.push(`aspec/changes/${change}/specs/${cap}/spec.md: ${reqs.length ? reqs.join(' | ') : '(sin requirements)'}`)
    }
  }
  return { change, specs: sortStrings(specs), proposal: `aspec/changes/${change}/proposal.md` }
}

function readRequirementHeadings(text) {
  const out = []
  for (const line of String(text).split(/\r?\n/)) {
    const m = line.match(/^###\s+Requirement:\s+(.+?)\s*$/)
    if (m) out.push(m[1].trim())
  }
  return out
}

function collectState({ topic, change, changes, gitAvailable, runGit }) {
  const items = [`topic: ${oneLine(topic)}`]
  if (change) items.push(`change: ${oneLine(change)}`)
  if (!gitAvailable) {
    items.push('branch: no disponible (sin .git)', 'head: no disponible (sin .git)', 'status: no disponible (sin .git)')
  } else {
    const branch = runGit(['rev-parse', '--abbrev-ref', 'HEAD'])
    items.push(`branch: ${branch.ok ? oneLine(branch.stdout) || '(desconocida)' : 'no disponible'}`)
    const head = runGit(['rev-parse', '--short', 'HEAD'])
    items.push(`head: ${head.ok ? oneLine(head.stdout) || '(sin commits)' : 'no disponible'}`)
    const status = runGit(['status', '--short'])
    if (status.ok) {
      const lines = sortStrings(status.stdout.split(/\r?\n/).map((l) => l.trimEnd()).filter(Boolean))
      if (lines.length === 0) items.push('status: (limpio)')
      else items.push(...lines.map((l) => `status: ${l}`))
    } else {
      items.push('status: no disponible')
    }
  }
  if (!changes.available) {
    items.push('active changes: no disponible (sin aspec/changes)')
  } else if (changes.names.length === 0) {
    items.push('active changes: (ninguno)')
  } else {
    items.push(...changes.names.map((name) => `active change: ${name}`))
  }
  return items
}

function collectSpecs({ rootDir, topic, changeInfo }) {
  const tokens = tokenizeTopic(topic)
  const base = join(rootDir, 'aspec', 'specs')
  const items = []
  if (existsSync(base)) {
    let caps = []
    try {
      caps = readdirSync(base, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)
    } catch {
      caps = []
    }
    for (const cap of sortStrings(caps)) {
      const file = join(base, cap, 'spec.md')
      if (!existsSync(file)) continue
      const content = readText(file)
      const lower = `${cap}\n${content}`.toLowerCase()
      const relevant = tokens.length === 0 || tokens.some((t) => lower.includes(t))
      if (!relevant) continue
      const reqs = readRequirementHeadings(content)
      items.push(`aspec/specs/${cap}/spec.md: ${reqs.length ? reqs.join(' | ') : '(sin requirements)'}`)
    }
  }
  if (items.length === 0) items.push('(sin capacidades que coincidan con el topic)')
  if (changeInfo) {
    if (changeInfo.specs.length === 0) {
      items.push(`delta ${changeInfo.change}: (sin delta specs)`)
    } else {
      items.push(...changeInfo.specs.map((s) => `delta ${s}`))
    }
  }
  return items
}

function collectMemory({ rootDir, topic, searchMemory }) {
  const result = searchMemory(rootDir, topic, 5)
  if (!result.available) {
    return [result.error ? 'no disponible (memoria ilegible)' : 'no disponible (sin .ancleto/memory.db)']
  }
  if (!result.items.length) return ['(sin coincidencias para el topic)']
  const rows = result.items
    .map((item) => ({
      key: String(item.memory_key || item.key || ''),
      type: String(item.type || 'unknown'),
      preview: oneLine(String(item.preview ?? item.content ?? '')).slice(0, PREVIEW_CHARS)
    }))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  return rows.map((r) => `${r.key} [${r.type}]: ${r.preview}`)
}

function collectEnv({ rootDir }) {
  const path = machineEnvPath(rootDir)
  if (!existsSync(path)) return ['no disponible (sin .ancleto/machine-env.md)']
  const lines = readText(path).split(/\r?\n/)
  const pick = (label) => {
    const re = new RegExp(`^-\\s*${label}:\\s*(.*)$`, 'i')
    for (const line of lines) {
      const m = line.trim().match(re)
      if (m) return `${label}: ${m[1].trim()}`
    }
    return null
  }
  const shell = pick('shell')
  const eol = pick('eol')
  const tools = []
  for (const tool of ['rg', 'node', 'npm', 'git', 'python']) {
    const line = pick(tool)
    if (line) tools.push(line)
  }
  return [
    shell || 'shell: unknown',
    eol || 'eol: unknown',
    ...tools
  ]
}

function collectDiff({ gitAvailable, runGit }) {
  if (!gitAvailable) return ['no disponible (sin .git)']
  const items = []
  const status = runGit(['status', '--short'])
  if (status.ok) {
    const files = sortStrings(status.stdout.split(/\r?\n/).map((l) => l.slice(3).trim()).filter(Boolean))
    if (files.length) items.push(...files.map((f) => `changed: ${toPosix(f)}`))
  }
  const stat = runGit(['diff', '--stat', 'HEAD'])
  const fallback = stat.ok ? stat : runGit(['diff', '--stat'])
  if (fallback.ok) {
    const lines = fallback.stdout.split(/\r?\n/).map((l) => l.trimEnd()).filter(Boolean)
    if (lines.length === 0) items.push('(sin cambios sin commit)')
    else items.push(...lines.slice(0, 40).map((l) => `stat: ${l}`))
  }
  const diff = runGit(['diff', '--no-color', '--unified=0', 'HEAD'])
  if (diff.ok) {
    const lines = diff.stdout.split(/\r?\n/).filter((l) => l.length > 0)
    if (lines.length) {
      const bounded = lines.slice(0, 120)
      items.push(...bounded.map((l) => `diff: ${oneLine(l)}`))
      if (lines.length > bounded.length) items.push(`diff: (acotado a ${bounded.length} lineas)`)
    }
  }
  if (items.length === 0) items.push('(sin cambios sin commit)')
  return items
}

function collectFiles({ rootDir, files, gitAvailable, runGit, computeAffected }) {
  let paths = []
  if (Array.isArray(files) && files.length > 0) {
    paths = sortStrings([...new Set(files.map((f) => toPosix(f).trim()).filter(Boolean))])
  } else {
    const seeds = []
    if (gitAvailable) {
      const status = runGit(['status', '--short'])
      if (status.ok) {
        for (const line of status.stdout.split(/\r?\n/)) {
          const rel = line.slice(3).trim()
          if (rel) seeds.push(toPosix(rel))
        }
      }
    }
    try {
      const result = computeAffected({ rootDir, seeds })
      paths = sortStrings(result.affected || [])
    } catch {
      paths = sortStrings(seeds)
    }
  }
  if (paths.length === 0) return ['(sin archivos relevantes)']
  const items = []
  for (const rel of paths) {
    const abs = join(rootDir, rel)
    let content = ''
    try {
      if (existsSync(abs) && statSync(abs).isFile()) content = readText(abs)
    } catch {
      content = ''
    }
    const outline = []
    if (content) {
      const lines = content.split(/\r?\n/)
      for (let i = 0; i < lines.length && outline.length < 5; i += 1) {
        const line = lines[i]
        if (/^\s*(?:export\s+)?(?:async\s+)?(?:function|class|const|let|var)\s+[A-Za-z_$][\w$]*/.test(line)) {
          outline.push(`${rel}:${i + 1} ${oneLine(line).slice(0, 100)}`)
        }
      }
    }
    if (outline.length) items.push(...outline)
    else items.push(`${rel}:1`)
  }
  return items
}

function collectChecks({ rootDir }) {
  const path = join(rootDir, 'PRODUCT.md')
  if (!existsSync(path)) return ['no disponible (sin PRODUCT.md)']
  const entries = parseProjectCommands(readText(path))
  if (!entries.length) return ['(sin comandos declarados en PRODUCT.md)']
  return entries.map((entry) => {
    const cmds = entry.omitted ? '(not-configured)' : (entry.commands || []).join('; ') || '(sin comando)'
    return `${entry.name}: ${cmds}`
  })
}

function buildBlocks({ rootDir, topic, change, files, scope, deps }) {
  const runGit = deps.runGit || defaultRunGit(rootDir)
  const gitAvailable = existsSync(join(rootDir, '.git'))
  const changes = readActiveChanges(rootDir)
  let changeInfo = null
  if (change) {
    changeInfo = readChangeArtifacts(rootDir, change)
  } else if (changes.available) {
    const tokens = tokenizeTopic(topic)
    const matches = changes.names.filter((name) => {
      const lower = `${name}\n${readText(join(rootDir, 'aspec', 'changes', name, 'proposal.md'))}\n${readText(join(rootDir, 'aspec', 'changes', name, 'tasks.md'))}`.toLowerCase()
      return tokens.some((t) => lower.includes(t))
    })
    if (matches.length === 1) changeInfo = readChangeArtifacts(rootDir, matches[0])
  }
  const computeAffected = deps.computeAffectedSet || computeAffectedSet
  const searchMemory = deps.searchMemory || defaultSearchMemory
  const collectors = {
    state: () => collectState({ topic, change, changes, gitAvailable, runGit }),
    specs: () => collectSpecs({ rootDir, topic, changeInfo }),
    memory: () => collectMemory({ rootDir, topic, searchMemory }),
    env: () => collectEnv({ rootDir }),
    diff: () => collectDiff({ gitAvailable, runGit }),
    files: () => collectFiles({ rootDir, files, gitAvailable, runGit, computeAffected }),
    checks: () => collectChecks({ rootDir })
  }
  const rawSeed = (deps.readSeed || (() => defaultReadSeed(rootDir)))()
  const seed = { state: rawSeed?.state || 'MISSING', impact: rawSeed?.impact || 'none' }
  const blocks = new Map()
  for (const name of SECTIONS) {
    if (scope && !scope.includes(name)) continue
    let items
    try {
      items = name === 'seed'
        ? ['state: ' + seed.state, 'impact: ' + seed.impact]
        : collectors[name]()
    } catch {
      items = [`no disponible (error al leer la seccion ${name})`]
    }
    blocks.set(name, items.map(oneLine).filter((l) => l.length > 0))
  }
  return { blocks, seed }
}

export function compileContextPack({
  rootDir = process.cwd(),
  topic = '',
  change = null,
  files = null,
  budget = DEFAULT_BUDGET,
  scope = null,
  deps = {}
} = {}) {
  const budgetTokens = Number.isFinite(Number(budget)) ? Math.max(0, Math.floor(Number(budget))) : DEFAULT_BUDGET
  const scopeList = Array.isArray(scope)
    ? sortScope([...new Set(scope.map((s) => String(s).trim().toLowerCase()).filter(Boolean))])
    : null
  const { blocks, seed } = buildBlocks({ rootDir, topic, change, files, scope: scopeList, deps })

  const omitted = []
  for (const name of SECTIONS) {
    if (scopeList && !scopeList.includes(name)) {
      omitted.push({ section: name, item: 'seccion completa', reason: 'scope' })
    }
  }

  const maxChars = budgetTokens * CHARS_PER_TOKEN
  const richBlocks = new Map()
  let renderedCount = 0
  let usedChars = 0
  for (const name of SECTION_PRIORITY) {
    if (scopeList && !scopeList.includes(name)) continue
    const items = blocks.get(name) || []
    const header = `## ${name.toUpperCase()}\n`
    const separator = renderedCount > 0 ? 1 : 0
    if (usedChars + separator + header.length > maxChars) {
      if (items.length === 0) omitted.push({ section: name, item: 'seccion completa', reason: 'budget' })
      else for (const item of items) omitted.push({ section: name, item, reason: 'budget' })
      continue
    }
    usedChars += separator + header.length
    renderedCount += 1
    let block = header
    for (const item of items) {
      const line = `- ${item}\n`
      if (usedChars + line.length <= maxChars) {
        usedChars += line.length
        block += line
      } else {
        omitted.push({ section: name, item, reason: 'budget' })
      }
    }
    richBlocks.set(name, block)
  }

  const sections = SECTIONS.filter((name) => richBlocks.has(name))
  const content = sections.map((name) => richBlocks.get(name)).join('\n')
  const used = Math.ceil(content.length / CHARS_PER_TOKEN)
  const truncated = omitted.some((o) => o.reason === 'budget')
  return {
    topic: String(topic || ''),
    sections,
    budget: budgetTokens,
    used,
    truncated,
    omitted,
    seed,
    content
  }
}

function sortScope(list) {
  return SECTIONS.filter((name) => list.includes(name))
}
