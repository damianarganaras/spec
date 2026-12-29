import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, readFileSync, writeFileSync, mkdirSync, readdirSync, chmodSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname, delimiter } from 'node:path'
import { fileURLToPath } from 'node:url'

export const TEST_DIR = join(dirname(fileURLToPath(import.meta.url)), '..')
const ROOT = join(TEST_DIR, '..')
export const CLI = join(ROOT, 'src', 'cli', 'index.js')
export const PKG = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))

// Registro temporal aislado por proceso de test, fuera de cualquier `cwd`.
let isolatedProjectsFile = null
function defaultProjectsFile() {
  if (!isolatedProjectsFile) {
    const dir = mkdtempSync(join(tmpdir(), 'ancleto-test-registry-'))
    isolatedProjectsFile = join(dir, 'projects.json')
    process.once('exit', () => {
      try {
        rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
      } catch {
        // best effort
      }
    })
  }
  return isolatedProjectsFile
}

// Compone el entorno de un proceso hijo de la CLI:
// - por defecto inyecta `ANCLETO_PROJECTS_FILE` temporal aislado (ignora el del runner)
// - un `ANCLETO_PROJECTS_FILE` explícito del test prevalece
// - `null`/`undefined` explícitos lo eliminan para simular ausencia
export function runEnv(env = {}, base = process.env) {
  const next = {}
  for (const [k, v] of Object.entries(base || {})) {
    if (k.toUpperCase() === 'ANCLETO_PROJECTS_FILE') continue
    next[k] = v
  }
  for (const [k, v] of Object.entries(env || {})) {
    if (k.toUpperCase() === 'ANCLETO_PROJECTS_FILE') continue
    next[k] = v
  }
  const explicitKey = Object.keys(env || {}).find((k) => k.toUpperCase() === 'ANCLETO_PROJECTS_FILE')
  if (explicitKey === undefined) {
    next.ANCLETO_PROJECTS_FILE = defaultProjectsFile()
  } else if (env[explicitKey] !== null && env[explicitKey] !== undefined) {
    const explicitValue = String(env[explicitKey])
    // Un valor vacio o solo whitespace es ausencia para la CLI: no debe filtrar
    // el registro real del runner; se inyecta el temporal aislado.
    if (explicitValue.trim().length > 0) next[explicitKey] = env[explicitKey]
    else next.ANCLETO_PROJECTS_FILE = defaultProjectsFile()
  }
  return next
}

export function run(args, cwd, env = {}) {
  return spawnSync(process.execPath, [CLI, ...args], {
    cwd,
    encoding: 'utf8',
    env: runEnv(env),
    windowsHide: true
  })
}

export function withDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'ancleto-cli-'))
  try {
    return fn(dir)
  } finally {
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
    } catch {
      // best effort
    }
  }
}

// PATH aislado para las pruebas de la nota de compresión: un directorio temporal
// con el shim caveman (o vacio) y los binarios del sistema para `where`/`which`;
// el resolvedor (`where`/`which`). No depende del PATH real de la máquina.
export function compressionEnv(dir, { caveman = false } = {}) {
  const binDir = join(dir, 'fake-path')
  mkdirSync(binDir, { recursive: true })
  if (caveman) {
    const binFile = join(binDir, process.platform === 'win32' ? 'caveman-mcp.cmd' : 'caveman-mcp')
    writeFileSync(binFile, process.platform === 'win32' ? '@echo off\r\n' : '#!/bin/sh\n')
    if (process.platform !== 'win32') chmodSync(binFile, 0o755)
  }
  const systemDirs = process.platform === 'win32'
    ? [join(process.env.SystemRoot || 'C:\\Windows', 'System32')]
    : ['/usr/bin', '/bin']
  const pathKey = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') || 'PATH'
  // `buildDefaultMcp` también busca caveman en `~/.caveman/bin`: el HOME temporal
  // hace que "binario ausente" sea determinista y no dependa de la máquina.
  const homeDir = join(dir, 'home')
  mkdirSync(homeDir, { recursive: true })
  return {
    ANCLETO_PROJECTS_FILE: join(dir, 'registry.json'),
    HOME: homeDir,
    USERPROFILE: homeDir,
    [pathKey]: [binDir, ...systemDirs].join(delimiter)
  }
}

// Bundle mínimo de import: manifiesto portable con agent/tier y la intención MCP
// que el escenario declare. La config MCP real la escribe `repairProjectMcp`.
export function writeMcpBundle(dir, { agent = 'opencode', mcp = [], name = 'bundle' } = {}) {
  const bundle = join(dir, name)
  mkdirSync(bundle, { recursive: true })
  writeFileSync(join(bundle, '.ancletorc'), JSON.stringify({ agent, language: 'auto', profile: 'general' }, null, 2))
  writeFileSync(join(bundle, 'manifest.json'), JSON.stringify({
    format: 'ancleto-export/1',
    ancletoVersion: PKG.version,
    exportedAt: new Date().toISOString(),
    agent,
    tier: 'minimo',
    language: 'auto',
    profile: 'general',
    flags: { azure: false, engram: false },
    mcp
  }, null, 2))
  return bundle
}

export function readRc(dir) {
  return JSON.parse(readFileSync(join(dir, '.ancletorc'), 'utf8'))
}

// Único recorrido determinista para afirmar que `check`/`doctor`/`--help` no escriben:
// cada archivo se guarda por ruta relativa con `/`. `mode` elige la representación de
// hoja: base64 string (default), `{ bytes, mtimeMs }` ('mtime') o
// `${mtimeMs}:${base64}` ('mtimeMs').
export function snapshotTree(dir, mode = 'base64') {
  if (!['base64', 'mtime', 'mtimeMs'].includes(mode)) {
    throw new Error(`snapshotTree: modo desconocido "${mode}" (esperado: base64 | mtime | mtimeMs)`)
  }
  const files = {}
  const walk = (rel) => {
    for (const entry of readdirSync(join(dir, rel), { withFileTypes: true })) {
      const childRel = rel ? `${rel}/${entry.name}` : entry.name
      if (entry.isDirectory()) {
        files[`${childRel}/`] = '<dir>'
        walk(childRel)
      } else {
        const abs = join(dir, childRel)
        const bytes = readFileSync(abs).toString('base64')
        if (mode === 'mtime') files[childRel] = { bytes, mtimeMs: statSync(abs).mtimeMs }
        else if (mode === 'mtimeMs') files[childRel] = `${statSync(abs).mtimeMs}:${bytes}`
        else files[childRel] = bytes
      }
    }
  }
  walk('')
  return files
}

// Foto byte-only por defecto: conserva el contrato de los call sites existentes.
export function projectSnapshot(dir) {
  return snapshotTree(dir)
}
