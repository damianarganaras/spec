import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFile, writeFile, readdir, mkdir, access } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writeDiscoveryMap } from '../../core/discovery.js'
import { buildDiscoveryState, renderDiscoveryState } from '../../core/discovery-state.js'
import { matchesGlob } from '../../core/discovery-glob.js'
import { readProjectTier, buildRepomixArgs, tierTokenBudget } from '../../core/repomix-tier.js'
import {
  normalizeRootPackageJson,
  isEphemeralSource,
  isEphemeralOnlyChange,
  computeImpact,
  affectedDocsFor,
  isSeedGateBlocking
} from '../../core/discovery-freshness.js'
import { flagValue } from '../lib/flags.js'

const DEFAULT_IGNORES = ['node_modules', '.git', 'dist']
const EXPECTED_DOCS = ['index.md', 'overview.md', 'setup.md', 'inventory.md', 'integrations.md', 'decisions.md', 'unknowns.md', 'units/_map.md']

async function exists(p) {
  try { await access(p); return true } catch { return false }
}

async function loadDiscoveryConfig() {
  const rc = join(process.cwd(), '.ancletorc')
  const defaults = { outputDir: 'docs/technical-discovery', exclude: [] }
  if (!(await exists(rc))) return defaults
  try {
    const cfg = JSON.parse((await readFile(rc, 'utf8')).replace(/^\uFEFF/, ''))
    const d = cfg.discovery || {}
    return {
      outputDir: d.outputDir || defaults.outputDir,
      exclude: Array.isArray(d.exclude) ? d.exclude : []
    }
  } catch {
    return defaults
  }
}

function isIgnored(rel, exclude) {
  if (rel.split('/').some((seg) => DEFAULT_IGNORES.includes(seg))) return true
  return exclude.some((g) => matchesGlob(rel, g))
}

async function walk(dir, rel, exclude, out, outputDir) {
  const entries = await readdir(dir, { withFileTypes: true })
  for (const e of entries) {
    const relPath = rel ? `${rel}/${e.name}` : e.name
    if (relPath === outputDir) continue
    if (e.isDirectory()) {
      if (isIgnored(relPath, exclude)) continue
      await walk(join(dir, e.name), relPath, exclude, out, outputDir)
    } else if (e.isFile()) {
      if (isIgnored(relPath, exclude)) continue
      out.push(relPath)
    }
  }
}

async function computeSources() {
  const { outputDir, exclude } = await loadDiscoveryConfig()
  const sources = []
  await walk(process.cwd(), '', exclude, sources, outputDir)
  return sources.sort()
}

async function hashSources(sources) {
  const h = createHash('sha256')
  const semanticH = createHash('sha256')
  const fileHashes = {}
  const semanticFileHashes = {}
  for (const rel of sources) {
    try {
      const content = await readFile(join(process.cwd(), rel))
      const fileHash = createHash('sha256').update(content).digest('hex').slice(0, 16)
      fileHashes[rel] = fileHash
      h.update(rel)
      h.update('\0')
      h.update(String(content.length))
      h.update('\0')
      h.update(content)
      h.update('\n')

      let semanticContent = content
      if (rel === 'package.json') {
        const text = content.toString('utf8')
        // El round-trip utf8 debe reproducir los bytes exactos: si el buffer tiene
        // secuencias invalidas, re-encodear altera el contenido y puede enmascarar
        // un cambio real. Ante cualquier diferencia se hashea crudo (null = crudo).
        const normalized = Buffer.from(text, 'utf8').equals(content)
          ? normalizeRootPackageJson(text)
          : null
        if (normalized !== null) semanticContent = Buffer.from(normalized, 'utf8')
      }
      semanticH.update(rel)
      semanticH.update('\0')
      semanticH.update(String(semanticContent.length))
      semanticH.update('\0')
      semanticH.update(semanticContent)
      semanticH.update('\n')
      if (semanticContent !== content) {
        const semanticFileHash = createHash('sha256').update(semanticContent).digest('hex').slice(0, 16)
        if (semanticFileHash !== fileHash) semanticFileHashes[rel] = semanticFileHash
      }
    } catch {}
  }
  return {
    hash: h.digest('hex'),
    fileHashes,
    semantic: { hash: semanticH.digest('hex'), fileHashes: semanticFileHashes }
  }
}

async function readSeedMap(outputDir) {
  try {
    const raw = await readFile(join(outputDir, 'seed-map.json'), 'utf8')
    const parsed = JSON.parse(raw.replace(/^\uFEFF/, ''))
    if (!parsed || typeof parsed.docs !== 'object' || parsed.docs === null || Array.isArray(parsed.docs)) return null
    return parsed.docs
  } catch {
    return null
  }
}

function statePath(outputDir) {
  return join(outputDir, '.discovery-state.json')
}

async function presentDocs(outputDir) {
  const present = []
  for (const d of EXPECTED_DOCS) {
    if (await exists(join(outputDir, d))) present.push(d)
  }
  return present
}

async function checkDiscovery(flags = []) {
  const config = await loadDiscoveryConfig()
  const { outputDir } = config
  const tier = readProjectTier(process.cwd())
  const present = await presentDocs(outputDir)
  const seedMap = await readSeedMap(outputDir)
  const seedMapPresent = seedMap !== null
  let state, action, message, missingDocs, impact = 'none', changedAreas = [], materialReasons = [], notes = [], affectedDocs = []
  if (present.length === 0) {
    state = 'MISSING'
    action = 'generate'
    message = 'No technical seed documents found.'
    missingDocs = EXPECTED_DOCS
  } else if (present.length < EXPECTED_DOCS.length) {
    state = 'PARTIAL'
    action = 'complete'
    missingDocs = EXPECTED_DOCS.filter((d) => !present.includes(d))
    message = `Faltan ${missingDocs.length} documentos del seed.`
  } else {
    const sources = await computeSources()
    const { hash, fileHashes, semantic } = await hashSources(sources)
    let stored = null
    const sp = statePath(outputDir)
    if (await exists(sp)) {
      try {
        stored = JSON.parse((await readFile(sp, 'utf8')).replace(/^\uFEFF/, ''))
      } catch {}
    }
    // Vista efectiva: un estado `ruleVersion: 2` declara la regla normalizada; se
    // compara y se atribuye con `semantic`. La forma del bloque se valida completa
    // (hash string, fileHashes objeto): un `semantic` incompleto o malformado no es
    // producible por el writer, y usarlo perderia la semantica legacy de `notes`.
    // Cualquier otro estado (incluido legacy sin `ruleVersion`) usa los hashes
    // crudos, identico al comportamiento previo.
    const semanticState = Boolean(
      stored &&
      stored.ruleVersion === 2 &&
      stored.semantic &&
      typeof stored.semantic === 'object' &&
      !Array.isArray(stored.semantic) &&
      typeof stored.semantic.hash === 'string' &&
      stored.semantic.fileHashes &&
      typeof stored.semantic.fileHashes === 'object' &&
      !Array.isArray(stored.semantic.fileHashes)
    )
    const storedHash = semanticState ? stored.semantic.hash : stored?.hash
    const currentHash = semanticState ? semantic.hash : hash
    const storedFileHashes = semanticState
      ? { ...stored.fileHashes, ...stored.semantic.fileHashes }
      : stored?.fileHashes
    const currentFileHashes = semanticState ? { ...fileHashes, ...semantic.fileHashes } : fileHashes
    // Filtro simetrico antes de atribuir: ni altas ni bajas efimeras producen areas
    // ni razones. Los mapas de hashes quedan completos para poder excusar el desvio.
    const currentSources = sources.filter((rel) => !isEphemeralSource(rel))
    const storedSources = (Array.isArray(stored?.sources) ? stored.sources : []).filter((rel) => !isEphemeralSource(rel))
    if (!stored?.hash) {
      state = 'STALE'
      impact = 'material'
      action = 'regenerate'
      message = 'Seed completo pero sin estado registrado — frescura desconocida.'
    } else if (storedHash === currentHash || isEphemeralOnlyChange(storedFileHashes, currentFileHashes)) {
      state = 'READY'
      action = 'continue'
      message = 'El seed esta al dia.'
    } else {
      const diff = computeImpact({ ...stored, sources: storedSources, fileHashes: storedFileHashes }, currentSources, currentFileHashes)
      impact = diff.impact
      changedAreas = diff.changedAreas
      materialReasons = diff.materialReasons
      notes = diff.notes
      affectedDocs = affectedDocsFor(seedMap, changedAreas)
      state = 'STALE'
      if (impact === 'material') {
        action = 'regenerate'
        message = 'El repositorio cambio en areas materiales (config/entry points/estructura).'
      } else {
        action = 'continue'
        message = 'Cambios menores desde el ultimo pack; el seed sigue siendo util.'
      }
    }
    missingDocs = []
  }
  const gate = flags.includes('--gate')
  const allowStale = flags.includes('--allow-stale')
  const blocking = isSeedGateBlocking(state, impact)
  const acknowledged = gate && allowStale && blocking
  console.log(JSON.stringify({
    schemaVersion: 2,
    state,
    impact,
    recommendedAction: action,
    message,
    missingDocs,
    changedAreas,
    materialReasons,
    notes,
    affectedDocs,
    seedMapPresent,
    config: {
      outputDir,
      exclude: config.exclude,
      tier
    },
    ...(acknowledged ? { acknowledged: true } : {})
  }, null, 2))
  if (gate && blocking && !allowStale) process.exitCode = 1
}

async function runRepomix(flags, tmpFile, resolveBin) {
  const local = await resolveBin('repomix')
  const tier = readProjectTier(process.cwd())
  const { exclude } = await loadDiscoveryConfig()
  const args = []
  if (!local) args.push('-y', 'repomix@1.18.0')
  args.push('--output', tmpFile, ...buildRepomixArgs(flags, tier, exclude))
  const cmd = local || 'npx'
  const r = spawnSync(cmd, args, { encoding: 'utf8', cwd: process.cwd(), shell: true, windowsHide: true })
  if (r.error) {
    console.error(`ancleto: no se pudo ejecutar repomix: ${r.error.message}`)
    process.exit(1)
  }
  if (r.status !== 0) {
    console.error(`ancleto: repomix fallo (exit ${r.status}):`)
    console.error((r.stderr || r.stdout || '').trim())
    process.exit(1)
  }
  return r
}

async function packDiscovery(flags, resolveBin) {
  const { outputDir } = await loadDiscoveryConfig()
  try { writeDiscoveryMap(process.cwd()) } catch {}
  const tmpFile = join(tmpdir(), `ancleto-pack-${Date.now()}.txt`)
  await runRepomix(flags, tmpFile, resolveBin)
  let content = ''
  try { content = await readFile(tmpFile, 'utf8') } catch {}
  const tokens = Math.round(content.length / 4)
  const explicit = flagValue(flags, '--token-budget')
  const budget = explicit ? Number(explicit) : tierTokenBudget(readProjectTier(process.cwd()))
  if (budget && tokens > budget) {
    console.error(`ancleto: el pack supera el token-budget (${tokens} > ${budget})`)
    process.exit(1)
  }
  const sources = await computeSources()
  const { hash, fileHashes, semantic } = await hashSources(sources)
  await mkdir(outputDir, { recursive: true })
  const state = buildDiscoveryState({
    generatedAt: new Date().toISOString(),
    sources,
    fileHashes,
    hash,
    semantic,
    packTokens: tokens
  })
  await writeFile(statePath(outputDir), renderDiscoveryState(state))
  console.log(`ancleto: pack generado (${sources.length} archivos, ~${tokens} tokens)`)
  console.log(`ancleto: estado guardado en ${statePath(outputDir)}`)
  console.log(`ancleto: el seed lo genera la skill ancleto-technical-discovery a partir del pack`)
}

export async function discovery(flags, { resolveBin = () => null } = {}) {
  if (flags.includes('--check')) {
    await checkDiscovery(flags)
    return
  }
  if (flags.includes('--help') || flags.includes('-h')) {
    console.log(`ancleto discovery [--compress] [--include G] [--ignore G] [--token-budget N]
  Genera el pack Repomix del repo y guarda el estado del seed.

  --check           Estado del seed en JSON (READY/STALE/PARTIAL/MISSING) + config
  --gate            Con --check: exit code no-cero si el seed bloquea (MISSING o STALE material)
  --allow-stale     Con --check --gate: sale 0 y marca acknowledged:true si el estado bloquearia
  --compress        Pack comprimido (tree-sitter)
  --include <glob>  Incluir solo paths que matcheen
  --ignore <glob>   Excluir paths (ademas de los de .ancletorc)
  --token-budget N  Presupuesto de tokens del tier

  El seed en si lo genera la skill ancleto-technical-discovery a partir del pack.`)
    return
  }
  await packDiscovery(flags, resolveBin)
}
