import { spawnSync } from 'node:child_process'
import { scoreRisk } from '../../core/risk-scorer.js'
import { resolveTierRouting } from '../../core/tier-routing.js'

export const RISK_USAGE = `ancleto risk [--files <csv>] [--base <ref>] [--json]
  Clasifica el riesgo de las rutas cambiadas para el ruteo determinista Path B.

  --files <csv>    Rutas repo-relative separadas por coma (evita invocar git)
  --base <ref>     Ref base para git diff (default: HEAD)
  --json           Salida JSON determinista
  --help, -h       Muestra esta ayuda`

function parseRiskArgs(args = []) {
  const out = { files: null, base: null, json: args.includes('--json'), help: args.includes('--help') || args.includes('-h'), error: null }
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--json') out.json = true
    else if (arg === '--help' || arg === '-h') out.help = true
    else if (arg === '--files') {
      const value = args[i + 1]
      if (value === undefined || value.startsWith('--')) {
        out.error = 'falta valor para --files'
        return out
      }
      out.files = value
      i++
    } else if (arg === '--base') {
      const value = args[i + 1]
      if (value === undefined || value.startsWith('-')) {
        out.error = 'falta valor para --base'
        return out
      }
      out.base = value
      i++
    } else if (arg.startsWith('--files=')) {
      out.files = arg.slice('--files='.length)
    } else if (arg.startsWith('--base=')) {
      out.base = arg.slice('--base='.length)
    } else {
      out.error = `flag desconocido: ${arg}`
      return out
    }
  }
  if (out.help) return out
  if (out.base !== null && (!out.base || out.base.startsWith('-'))) {
    out.error = 'valor invalido para --base'
  }
  return out
}

function printJson(value) {
  console.log(JSON.stringify(value, null, 2))
}

function failWith(parsed, code, message, exitCode) {
  if (parsed.json) printJson({ ok: false, error: { code, message } })
  else console.error(`ancleto risk: ${message}`)
  process.exitCode = exitCode
}

function runGit(args, label) {
  const result = spawnSync('git', args, { cwd: process.cwd(), encoding: 'utf8', windowsHide: true })
  if (result.error) return { ok: false, message: result.error.message }
  if (result.status !== 0) {
    const stderr = String(result.stderr || '').trim()
    return { ok: false, message: stderr || `${label} fallo (status ${result.status})` }
  }
  return {
    ok: true,
    paths: String(result.stdout || '')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
  }
}

function gitChangedPaths(base) {
  const diffArgs = base ? ['diff', '--name-only', base, '--'] : ['diff', '--name-only', 'HEAD', '--']
  const diff = runGit(diffArgs, 'git diff')
  if (!diff.ok) return diff
  const untracked = runGit(['ls-files', '--others', '--exclude-standard', '--full-name'], 'git ls-files')
  if (!untracked.ok) return untracked
  return { ok: true, paths: [...new Set([...diff.paths, ...untracked.paths])] }
}

export async function riskCmd(args = []) {
  const parsed = parseRiskArgs(args)
  if (parsed.help) {
    console.log(RISK_USAGE)
    return
  }
  if (parsed.error) {
    failWith(parsed, 'INVALID_ARGS', parsed.error, 2)
    return
  }
  let paths
  if (parsed.files !== null) {
    paths = parsed.files
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
  } else {
    const git = gitChangedPaths(parsed.base)
    if (!git.ok) {
      failWith(parsed, 'GIT_UNAVAILABLE', git.message, 2)
      return
    }
    paths = git.paths
  }
  const scored = scoreRisk({ paths })
  const step = scored.recommendedPath === 'fast-lane' ? 'general' : 'implementation'
  const routing = resolveTierRouting({ risk: scored.risk, step, withModels: true })
  if (parsed.json) {
    printJson({
      ok: true,
      risk: scored.risk,
      recommendedPath: scored.recommendedPath,
      paths: scored.normalizedPaths,
      signals: scored.signals,
      routing
    })
    return
  }
  console.log(`ancleto risk: ${scored.risk} -> ${scored.recommendedPath}`)
  console.log(`paths: ${scored.normalizedPaths.length}`)
  for (const signal of scored.signals) {
    console.log(`- ${signal.level} ${signal.id}${signal.path ? ` ${signal.path}` : ''}: ${signal.reason}`)
  }
}
