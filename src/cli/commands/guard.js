import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { join, dirname, relative, resolve, isAbsolute } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { flagValue } from '../lib/flags.js'
import { evaluateGuard } from '../../core/guard.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const CLI_ENTRY = join(HERE, '..', 'index.js')

export const GUARD_USAGE = `ancleto guard [--json] [opciones]
  Evalua las 5 reglas deterministas del guard (read-only, exit 0 pass / no-cero block):
  1. validacion declarativa (PRODUCT.md -> ## Project Commands, sin bypass silencioso)
  2. commit acotado / no-push / ramas protegidas (main, master) / file-set permitido
  3. comandos destructivos y borrado de specs o archivos protegidos
  4. idioma y keywords canonicos en artifacts SDD
  5. frescura del technical seed (READY o STALE minor pasan; MISSING o STALE material bloquean solo con --gate o en operaciones de cierre/archivo/release)

  ancleto guard --json            Salida JSON parseable (status global + detalle por regla)
  ancleto guard --gate            Gate bloqueante de frescura del seed
  ancleto guard --help            Muestra esta ayuda sin ejecutar ni escribir
  --change <nombre>               Change activo a evaluar (artifacts y alcance)
  --command <texto>               Comando a evaluar (git push/commit, rm -rf, etc.)
  --action <commit|push>          Accion explicita a evaluar
  --branch <nombre>               Rama (default: lectura read-only de .git/HEAD)
  --files <csv>                   Archivos del cambio
  --allowed <csv>                 Globs permitidos del file-set del change
  --delete <csv>                  Paths que se pretenden borrar
  --check <csv>                   Checks configurados que deben existir en PRODUCT.md
  --bypass <csv>                  Validaciones que se intentan saltar sin declarar
  --product <path>                PRODUCT.md alternativo (default: PRODUCT.md)
  --lang <codigo>                 Idioma de artifacts (default: .ancletorc language)
`

function splitCsv(value) {
  if (value === null || value === undefined) return null
  return String(value).split(',').map((s) => s.trim()).filter(Boolean)
}

function readText(path) {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return ''
  }
}

function readLanguage(cwd) {
  try {
    const rc = JSON.parse(readText(join(cwd, '.ancletorc')) || '{}')
    return typeof rc.language === 'string' && rc.language ? rc.language : 'auto'
  } catch {
    return 'auto'
  }
}

function readHeadBranch(gitDir) {
  const head = readText(join(gitDir, 'HEAD')).trim()
  const m = head.match(/^ref:\s+refs\/heads\/(.+)$/)
  return m ? m[1] : ''
}

function readBranch(cwd) {
  const dotGit = join(cwd, '.git')
  try {
    const stat = statSync(dotGit)
    if (stat.isFile()) {
      const match = readText(dotGit).match(/^gitdir:\s*(.+?)\s*$/m)
      if (!match) return ''
      const raw = match[1].trim()
      const gitDir = isAbsolute(raw) ? raw : resolve(cwd, raw)
      return readHeadBranch(gitDir)
    }
    if (stat.isDirectory()) return readHeadBranch(dotGit)
  } catch {
    return ''
  }
  return ''
}

function collectFiles(dir, out = []) {
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))
  } catch {
    return out
  }
  for (const entry of entries) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) collectFiles(full, out)
    else if (entry.isFile()) out.push(full)
  }
  return out
}

function collectArtifacts(cwd, changeName) {
  const base = join(cwd, 'aspec', 'changes')
  const dirs = []
  if (changeName) {
    dirs.push(join(base, changeName))
  } else if (existsSync(base)) {
    try {
      for (const entry of readdirSync(base, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        if (entry.isDirectory() && entry.name !== 'archive') dirs.push(join(base, entry.name))
      }
    } catch {
      // sin changes legibles: se reporta como listas vacias
    }
  }
  const artifacts = []
  for (const dir of dirs) {
    for (const name of ['proposal.md', 'design.md', 'tasks.md']) {
      const full = join(dir, name)
      if (existsSync(full)) {
        artifacts.push({ path: relative(cwd, full).replace(/\\/g, '/'), content: readText(full) })
      }
    }
    for (const full of collectFiles(join(dir, 'specs'))) {
      if (full.endsWith('.md')) {
        artifacts.push({ path: relative(cwd, full).replace(/\\/g, '/'), content: readText(full) })
      }
    }
  }
  return artifacts
}

function readSeed(cwd) {
  const res = spawnSync(process.execPath, [CLI_ENTRY, 'discovery', '--check'], {
    cwd,
    encoding: 'utf8'
  })
  if (res.error || typeof res.status !== 'number') {
    return { state: 'UNVERIFIED', impact: 'none' }
  }
  try {
    const parsed = JSON.parse(res.stdout || '{}')
    return { state: parsed.state || 'UNVERIFIED', impact: parsed.impact || 'none' }
  } catch {
    return { state: 'UNVERIFIED', impact: 'none' }
  }
}

function renderReport(report) {
  const lines = [`ancleto guard: ${report.status.toUpperCase()}`]
  for (const rule of report.rules) {
    lines.push(`${rule.rule}: ${rule.status.toUpperCase()}`)
    for (const f of rule.findings) {
      lines.push(`  - [${f.level}] ${f.message}`)
    }
  }
  return lines.join('\n')
}

export async function guardCmd(args = []) {
  if (args.includes('--help') || args.includes('-h')) {
    console.log(GUARD_USAGE)
    return
  }
  const cwd = process.cwd()
  const command = flagValue(args, '--command') || ''
  const actionFlag = flagValue(args, '--action')
  const inferredAction = /\bgit\s+push\b/i.test(command)
    ? 'push'
    : /\bgit\s+commit\b/i.test(command) ? 'commit' : ''
  const action = actionFlag || inferredAction
  const branch = flagValue(args, '--branch') ?? readBranch(cwd)
  const files = splitCsv(flagValue(args, '--files')) || []
  const allowedFiles = splitCsv(flagValue(args, '--allowed'))
  const deletePaths = splitCsv(flagValue(args, '--delete')) || []
  const configuredChecks = splitCsv(flagValue(args, '--check')) || []
  const bypass = splitCsv(flagValue(args, '--bypass')) || []
  const productPath = flagValue(args, '--product') || 'PRODUCT.md'
  const language = flagValue(args, '--lang') || readLanguage(cwd)
  const changeName = flagValue(args, '--change')
  const gate = args.includes('--gate')

  const input = {
    productText: readText(join(cwd, productPath)),
    configuredChecks,
    bypass,
    action,
    command,
    gate,
    branch,
    files,
    allowedFiles,
    deletePaths,
    artifacts: collectArtifacts(cwd, changeName),
    language,
    seed: readSeed(cwd)
  }
  const report = evaluateGuard(input)
  if (args.includes('--json')) console.log(JSON.stringify(report, null, 2))
  else console.log(renderReport(report))
  if (report.status !== 'pass') process.exitCode = 1
}
