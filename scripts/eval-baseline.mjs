#!/usr/bin/env node
/**
 * Baseline eval-driven read-only (T1).
 *
 * Recolecta métricas locales y del repositorio ANTES de recortar prompts/guards:
 *   - OpenCode local (stats 30d / 7d / proyecto, session list, debug paths), tolerante
 *     a fallos: si `opencode` no existe en CI, cada métrica queda `ok: false`.
 *   - Repositorio: capabilities, changes archivados, tamaños exactos de assets,
 *     reglas incluidas/omitidas en `.ancleto/working-context.md`, `discovery --check`
 *     read-only y referencia histórica de calidad Q = 0.90.
 *
 * Invariante: este script NO escribe en el repositorio ni en `.ancleto/*.db`
 * (`opencode.db` / `memory.db`). Sólo escribe si se pasan `--out` / `--markdown-out`.
 *
 * Uso:
 *   node scripts/eval-baseline.mjs
 *   node scripts/eval-baseline.mjs --out baseline-t1.json --markdown-out baseline-t1.md
 *
 * Testeable sin OpenCode: exporta el runner inyectable y las funciones puras de
 * parseo/colección (`buildBaseline`, `collectOpencodeMetrics`, `collectRepoMetrics`,
 * `parseDiscoveryCheck`, `parseWorkingContext`, `renderMarkdown`, etc.).
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

const DEFAULT_TIMEOUT = 60000

const SIZED_FILES = [
  ['orchestrator', 'agents/orchestrator.md'],
  ['cliIndex', 'src/cli/index.js'],
  ['cliTest', 'test/cli.test.js'],
  ['contentGuardsTest', 'test/content-guards.test.js']
]

// Referencia histórica de calidad documentada en el repo: T0 (2026-10-14)
// RR = 0.10 y escapes = 0.00 → Q = (1-RR)(1-escapes) = 0.90.
export const QUALITY_REFERENCE = {
  metric: 'Q = (1-RR)(1-escapes)',
  baseline: 'T0 (2026-10-14)',
  RR: 0.1,
  escapes: 0,
  Q: 0.9,
  origin: [
    'aspec/changes/archive/2026-10-15-throughput-pipeline/proposal.md',
    'aspec/changes/archive/2026-10-14-token-budget/proposal.md',
    'aspec/specs/prompt-contracts/spec.md',
    'memoria .ancleto/memory.db: token-budget.q-metric-definition'
  ]
}

/**
 * Runner por defecto sobre `spawnSync`. Mismo patrón que
 * `scripts/refresh-model-catalog.mjs` (shell sólo en win32 para resolver shims).
 * Devuelve la forma cruda `{ status, error, stdout, stderr }`.
 */
export function createDefaultRunner({ spawn = spawnSync, platform = process.platform } = {}) {
  return function runner(command, args = [], options = {}) {
    const result = spawn(command, args, {
      encoding: 'utf8',
      timeout: options.timeout ?? DEFAULT_TIMEOUT,
      cwd: options.cwd,
      shell: platform === 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true
    })
    return {
      status: result.status,
      error: result.error || null,
      stdout: String(result.stdout || ''),
      stderr: String(result.stderr || '')
    }
  }
}

function runSafe(runner, command, args, options = {}) {
  try {
    const res = runner(command, args, options) || {}
    const error = res.error ? (res.error.message || String(res.error)) : null
    const status = typeof res.status === 'number' ? res.status : null
    return {
      ok: !error && status === 0,
      status,
      error,
      stdout: String(res.stdout || ''),
      stderr: String(res.stderr || '')
    }
  } catch (error) {
    return { ok: false, status: null, error: error.message || String(error), stdout: '', stderr: '' }
  }
}

export function parseJson(text) {
  try {
    return { ok: true, value: JSON.parse(text), error: null }
  } catch (error) {
    return { ok: false, value: null, error: error.message || String(error) }
  }
}

export function summarizeStats(data) {
  if (!data || typeof data !== 'object') return null
  const tokens = data.tokens || {}
  const cache = tokens.cache || {}
  const tools = data.tools || {}
  const totals = tools.totals || {}
  const models = data.models
  return {
    range: data.range ?? null,
    sessions: data.sessions ?? null,
    prompts: data.prompts ?? null,
    steps: data.steps ?? null,
    activeDays: data.activeDays ?? null,
    tokens: {
      input: tokens.input ?? null,
      output: tokens.output ?? null,
      reasoning: tokens.reasoning ?? null,
      cacheRead: cache.read ?? null,
      cacheWrite: cache.write ?? null
    },
    cost: typeof data.cost === 'number' ? data.cost : null,
    tools: {
      calls: totals.calls ?? null,
      succeeded: totals.succeeded ?? null,
      failed: totals.failed ?? null,
      unfinished: totals.unfinished ?? null
    },
    modelsCount: Array.isArray(models) ? models.length : (models && typeof models === 'object' ? Object.keys(models).length : null)
  }
}

export function parseDebugPaths(text) {
  const paths = {}
  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue
    const match = /^(\S+)\s+(.+)$/.exec(line)
    if (match) paths[match[1]] = match[2].trim()
  }
  return paths
}

export function parseSessionList(text) {
  const lines = String(text || '').split(/\r?\n/)
  return lines.filter((line) => /^ses_\S+/.test(line.trim())).length
}

function statsMetric(runner, cwd, args) {
  const res = runSafe(runner, 'opencode', args, { cwd, timeout: 60000 })
  if (!res.ok) {
    return { ok: false, status: res.status, error: res.error || res.stderr.trim() || 'opencode no disponible', summary: null, data: null }
  }
  const parsed = parseJson(res.stdout)
  if (!parsed.ok) {
    return { ok: false, status: res.status, error: `salida JSON inválida: ${parsed.error}`, summary: null, data: null }
  }
  return { ok: true, status: res.status, error: null, summary: summarizeStats(parsed.value), data: parsed.value }
}

export function collectOpencodeMetrics({ runner, cwd }) {
  const versionRes = runSafe(runner, 'opencode', ['--version'], { cwd, timeout: 15000 })
  const version = versionRes.ok ? versionRes.stdout.trim() : null

  const stats30d = statsMetric(runner, cwd, ['stats', '--days', '30', '--models', '--tools', '--cost', '--json'])
  const stats7d = statsMetric(runner, cwd, ['stats', '--days', '7', '--models', '--tools', '--cost', '--json'])
  const statsProject = statsMetric(runner, cwd, ['stats', '--project', '.', '--models', '--tools', '--cost', '--json'])

  const sessionsRes = runSafe(runner, 'opencode', ['session', 'list'], { cwd, timeout: 30000 })
  const sessions = sessionsRes.ok
    ? { ok: true, status: sessionsRes.status, count: parseSessionList(sessionsRes.stdout), error: null }
    : { ok: false, status: sessionsRes.status, count: null, error: sessionsRes.error || sessionsRes.stderr.trim() || 'opencode no disponible' }

  const pathsRes = runSafe(runner, 'opencode', ['debug', 'paths'], { cwd, timeout: 15000 })
  const debugPaths = pathsRes.ok
    ? { ok: true, status: pathsRes.status, paths: parseDebugPaths(pathsRes.stdout), error: null }
    : { ok: false, status: pathsRes.status, paths: {}, error: pathsRes.error || pathsRes.stderr.trim() || 'opencode no disponible' }

  return {
    binary: { ok: versionRes.ok, version, error: versionRes.ok ? null : (versionRes.error || versionRes.stderr.trim() || 'opencode no disponible') },
    stats30d,
    stats7d,
    statsProject,
    sessions,
    debugPaths
  }
}

function measureText(text) {
  const bytes = Buffer.byteLength(text, 'utf8')
  if (text.length === 0) return { bytes, lines: 0 }
  const parts = text.split(/\r?\n/)
  const lines = parts.length - (text.endsWith('\n') ? 1 : 0)
  return { bytes, lines }
}

export function measureFile(cwd, relPath) {
  const abs = join(cwd, relPath)
  if (!existsSync(abs)) return { path: relPath, exists: false, bytes: null, lines: null }
  const text = readFileSync(abs, 'utf8')
  const { bytes, lines } = measureText(text)
  return { path: relPath, exists: true, bytes, lines }
}

export function parseWorkingContext(text) {
  const included = []
  const includedMatch = /<ProjectMemoryRules>([\s\S]*?)<\/ProjectMemoryRules>/.exec(text)
  const includedBlock = includedMatch ? includedMatch[1] : text
  for (const line of includedBlock.split(/\r?\n/)) {
    const match = /^- \[([^\]]+)\]\s/.exec(line.trim())
    if (match) included.push(match[1])
  }

  const omitted = []
  let omittedCount = 0
  let truncated = false
  const warningMatch = /<ContextOverflowWarning>([\s\S]*?)<\/ContextOverflowWarning>/.exec(text)
  if (warningMatch) {
    truncated = true
    const countMatch = /(\d+)\s+rules omitted\./.exec(warningMatch[1])
    if (countMatch) omittedCount = Number(countMatch[1])
    const listMatch = /Omitted:\s*([^<]+?)(?:\.\s*Delegate|\.?\s*$)/.exec(warningMatch[1])
    if (listMatch) {
      for (const item of listMatch[1].split(',')) {
        const key = item.trim()
        if (key) omitted.push(key)
      }
    }
    if (omittedCount === 0) omittedCount = omitted.length
  }

  const { bytes, lines } = measureText(text)
  return {
    path: '.ancleto/working-context.md',
    exists: true,
    bytes,
    lines,
    rulesIncluded: included.length,
    includedKeys: included,
    rulesOmitted: omittedCount,
    omittedKeys: omitted,
    truncated
  }
}

function listDirs(cwd, relDir) {
  const abs = join(cwd, relDir)
  if (!existsSync(abs)) return []
  return readdirSync(abs, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
}

export function parseDiscoveryCheck(text) {
  const parsed = parseJson(text)
  if (!parsed.ok) return { ok: false, error: `salida JSON inválida: ${parsed.error}` }
  const value = parsed.value || {}
  return {
    ok: true,
    error: null,
    state: value.state ?? null,
    impact: value.impact ?? null,
    changedAreasCount: Array.isArray(value.changedAreas) ? value.changedAreas.length : 0,
    changedAreas: Array.isArray(value.changedAreas) ? value.changedAreas : [],
    materialReasons: Array.isArray(value.materialReasons) ? value.materialReasons : [],
    affectedDocs: Array.isArray(value.affectedDocs) ? value.affectedDocs : [],
    message: value.message ?? null
  }
}

function countGitCommits(runner, cwd, since) {
  const res = runSafe(runner, 'git', ['log', `--since=${since}`, '--oneline'], { cwd, timeout: 15000 })
  if (!res.ok) return { ok: false, count: null, error: res.error || res.stderr.trim() }
  const count = res.stdout.split(/\r?\n/).filter((line) => line.trim().length > 0).length
  return { ok: true, count, error: null }
}

export function collectRepoMetrics({ runner, cwd }) {
  const capabilities = listDirs(cwd, 'aspec/specs')
  const archived = listDirs(cwd, 'aspec/changes/archive')

  const sizes = {}
  for (const [key, relPath] of SIZED_FILES) sizes[key] = measureFile(cwd, relPath)

  const agentsDir = join(cwd, 'agents')
  const agentFiles = existsSync(agentsDir)
    ? readdirSync(agentsDir).filter((name) => name.endsWith('.md')).sort()
    : []
  const agentsPerFile = agentFiles.map((name) => measureFile(cwd, `agents/${name}`))
  const agentsTotal = {
    count: agentsPerFile.filter((f) => f.exists).length,
    bytes: agentsPerFile.reduce((sum, f) => sum + (f.exists ? f.bytes : 0), 0),
    lines: agentsPerFile.reduce((sum, f) => sum + (f.exists ? f.lines : 0), 0),
    files: agentsPerFile
  }

  const wcAbs = join(cwd, '.ancleto/working-context.md')
  const workingContext = existsSync(wcAbs)
    ? parseWorkingContext(readFileSync(wcAbs, 'utf8'))
    : {
        path: '.ancleto/working-context.md',
        exists: false,
        bytes: null,
        lines: null,
        rulesIncluded: 0,
        includedKeys: [],
        rulesOmitted: 0,
        omittedKeys: [],
        truncated: false
      }

  const discoveryRes = runSafe(runner, 'node', ['src/cli/index.js', 'discovery', '--check'], { cwd, timeout: 60000 })
  const discoveryCheck = discoveryRes.ok
    ? { ...parseDiscoveryCheck(discoveryRes.stdout), exitCode: discoveryRes.status }
    : {
        ok: false,
        exitCode: discoveryRes.status,
        error: discoveryRes.error || discoveryRes.stderr.trim() || 'fallo discovery --check',
        state: null,
        impact: null,
        changedAreasCount: 0,
        changedAreas: [],
        materialReasons: [],
        affectedDocs: [],
        message: null
      }

  const headRes = runSafe(runner, 'git', ['rev-parse', 'HEAD'], { cwd, timeout: 10000 })
  const branchRes = runSafe(runner, 'git', ['branch', '--show-current'], { cwd, timeout: 10000 })
  const git = {
    head: headRes.ok ? headRes.stdout.trim() : null,
    branch: branchRes.ok ? branchRes.stdout.trim() : null,
    commitsLast7Days: countGitCommits(runner, cwd, '7.days'),
    commitsLast30Days: countGitCommits(runner, cwd, '30.days')
  }

  return {
    capabilities: { count: capabilities.length, names: capabilities },
    archivedChanges: {
      count: archived.length,
      mostRecent: archived.slice(-5)
    },
    sizes: {
      orchestrator: sizes.orchestrator,
      agentsTotal,
      workingContext,
      cliIndex: sizes.cliIndex,
      cliTest: sizes.cliTest,
      contentGuardsTest: sizes.contentGuardsTest
    },
    discoveryCheck,
    qualityReference: QUALITY_REFERENCE,
    git
  }
}

export function buildBaseline({ cwd = ROOT, runner = createDefaultRunner(), now = new Date() } = {}) {
  const root = resolve(cwd)
  return {
    schemaVersion: 1,
    generatedAt: now instanceof Date ? now.toISOString() : String(now),
    opencode: collectOpencodeMetrics({ runner, cwd: root }),
    repo: collectRepoMetrics({ runner, cwd: root })
  }
}

function statsMarkdown(label, metric) {
  if (!metric || !metric.ok || !metric.summary) {
    return `- **${label}**: no disponible (${metric?.error || 'sin datos'})`
  }
  const s = metric.summary
  const tokens = s.tokens || {}
  const tools = s.tools || {}
  return `- **${label}**: sessions=${s.sessions}, prompts=${s.prompts}, steps=${s.steps}, ` +
    `tokens(in=${tokens.input}, out=${tokens.output}, reasoning=${tokens.reasoning}, cacheRead=${tokens.cacheRead}), ` +
    `cost=${s.cost}, tools(calls=${tools.calls}, failed=${tools.failed})`
}

export function renderMarkdown(snapshot) {
  const { opencode, repo } = snapshot
  const lines = []
  lines.push('# Baseline eval-driven T1')
  lines.push('')
  lines.push(`- generatedAt: ${snapshot.generatedAt}`)
  lines.push(`- schemaVersion: ${snapshot.schemaVersion}`)
  lines.push(`- git HEAD: ${repo.git.head ?? 'n/d'} (branch: ${repo.git.branch || 'n/d'})`)
  lines.push(`- commits últimos 7d/30d: ${repo.git.commitsLast7Days.count ?? 'n/d'} / ${repo.git.commitsLast30Days.count ?? 'n/d'}`)
  lines.push('')

  lines.push('## Repositorio')
  lines.push('')
  lines.push(`- capabilities en \`aspec/specs/\`: ${repo.capabilities.count}`)
  lines.push(`- changes archivados en \`aspec/changes/archive/\`: ${repo.archivedChanges.count}`)
  lines.push('')
  lines.push('### Tamaños (líneas / bytes)')
  lines.push('')
  lines.push('| Archivo | Líneas | Bytes |')
  lines.push('|---|---:|---:|')
  const rows = [
    ['agents/orchestrator.md', repo.sizes.orchestrator],
    [`agents/*.md (${repo.sizes.agentsTotal.count} archivos, suma)`, repo.sizes.agentsTotal],
    ['.ancleto/working-context.md', repo.sizes.workingContext],
    ['src/cli/index.js', repo.sizes.cliIndex],
    ['test/cli.test.js', repo.sizes.cliTest],
    ['test/content-guards.test.js', repo.sizes.contentGuardsTest]
  ]
  for (const [label, item] of rows) {
    if (!item || item.exists === false) {
      lines.push(`| ${label} | n/d | n/d |`)
    } else {
      lines.push(`| ${label} | ${item.lines} | ${item.bytes} |`)
    }
  }
  lines.push('')
  const wc = repo.sizes.workingContext
  if (wc.exists) {
    lines.push(`- working-context: reglas incluidas=${wc.rulesIncluded}, omitidas=${wc.rulesOmitted}, truncated=${wc.truncated}`)
  } else {
    lines.push('- working-context: ausente en disco')
  }
  lines.push('')

  lines.push('### Discovery check (read-only)')
  lines.push('')
  const dc = repo.discoveryCheck
  if (dc.ok) {
    lines.push(`- state: ${dc.state}`)
    lines.push(`- impact: ${dc.impact}`)
    lines.push(`- changedAreas: ${dc.changedAreasCount}`)
    lines.push(`- materialReasons: ${dc.materialReasons.length ? dc.materialReasons.map((r) => JSON.stringify(r)).join(', ') : '(ninguna)'}`)
    lines.push(`- affectedDocs: ${dc.affectedDocs.length} (${dc.affectedDocs.join(', ')})`)
  } else {
    lines.push(`- no disponible: ${dc.error}`)
  }
  lines.push('')

  lines.push('### Referencia histórica de calidad')
  lines.push('')
  const q = repo.qualityReference
  lines.push(`- ${q.metric} — baseline ${q.baseline}: RR=${q.RR}, escapes=${q.escapes} → Q=${q.Q.toFixed(2)}`)
  lines.push(`- origen: ${q.origin.join('; ')}`)
  lines.push('')

  lines.push('## OpenCode local')
  lines.push('')
  lines.push(`- versión: ${opencode.binary.ok ? opencode.binary.version : 'no disponible'}`)
  lines.push(statsMarkdown('stats 30d', opencode.stats30d))
  lines.push(statsMarkdown('stats 7d', opencode.stats7d))
  lines.push(statsMarkdown('stats proyecto', opencode.statsProject))
  lines.push(`- session list: ${opencode.sessions.ok ? `${opencode.sessions.count} sesiones` : `no disponible (${opencode.sessions.error})`}`)
  if (opencode.debugPaths.ok) {
    const entries = Object.entries(opencode.debugPaths.paths).map(([k, v]) => `${k}=${v}`)
    lines.push(`- debug paths: ${entries.length ? entries.join(', ') : '(vacío)'}`)
  } else {
    lines.push(`- debug paths: no disponible (${opencode.debugPaths.error})`)
  }
  lines.push('')
  lines.push('> Snapshot read-only: no muta `opencode.db` ni `.ancleto/memory.db`.')
  lines.push('')
  return lines.join('\n')
}

export function parseArgs(argv) {
  const state = { out: null, markdownOut: null }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--out' || arg === '--markdown-out') {
      if (i + 1 >= argv.length) return null
      const value = argv[++i]
      if (arg === '--out') state.out = value
      else state.markdownOut = value
      continue
    }
    return null
  }
  return state
}

function writeTextFile(path, content) {
  const abs = resolve(path)
  mkdirSync(dirname(abs), { recursive: true })
  writeFileSync(abs, content, 'utf8')
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  if (options === null) {
    console.error('ancleto: eval-baseline: uso: eval-baseline [--out <archivo.json>] [--markdown-out <archivo.md>]')
    return 1
  }
  const snapshot = buildBaseline()
  const json = JSON.stringify(snapshot, null, 2)
  if (options.out) writeTextFile(options.out, `${json}\n`)
  else process.stdout.write(`${json}\n`)
  if (options.markdownOut) writeTextFile(options.markdownOut, renderMarkdown(snapshot))
  return 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = await main()
  } catch (error) {
    console.error(`ancleto: eval-baseline: ${error.message}`)
    process.exitCode = 1
  }
}
