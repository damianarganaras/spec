import { realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { win32, posix } from 'node:path'

// Canonicaliza con `realpath`; si la ruta no existe, cae a `resolve`.
function canonicalPath(value, api, platform) {
  const abs = api.resolve(value)
  // En un host distinto al `platform` simulado no tiene sentido consultar el FS real.
  if (platform !== process.platform) return abs
  try {
    return realpathSync(abs)
  } catch {
    return abs
  }
}

function pathApi(platform) {
  return platform === 'win32' ? win32 : posix
}

// ¿`projectDir` cae dentro de `tmpdirPath` (o es el mismo directorio)?
// Compara por segmento (`relative`), no por prefijo textual: una ruta hermana
// que solo comparte el prefijo de `os.tmpdir()` queda fuera. Case-insensitive
// solo en Windows.
export function isWithinTmpdir(projectDir, { tmpdirPath = tmpdir(), platform = process.platform } = {}) {
  const api = pathApi(platform)
  const fold = (value) => (platform === 'win32' ? value.toLowerCase() : value)
  const root = fold(canonicalPath(tmpdirPath, api, platform))
  const target = fold(canonicalPath(projectDir, api, platform))
  const rel = api.relative(root, target)
  if (rel === '') return true
  if (rel === '..' || rel.startsWith(`..${api.sep}`)) return false
  return !api.isAbsolute(rel)
}

// `ANCLETO_PROJECTS_FILE` definida y no vacía fuerza el uso del registro explícito.
export function hasExplicitProjectsFile(env = process.env) {
  const value = env?.ANCLETO_PROJECTS_FILE
  return typeof value === 'string' ? value.trim().length > 0 : Boolean(value)
}

// Decide si corresponde auto-registrar `projectDir` en el registro global.
// Se omite dentro de `os.tmpdir()` salvo override explícito por
// `ANCLETO_PROJECTS_FILE` o registro explícito (p. ej. `projects scan`).
export function shouldAutoRegisterProject(
  projectDir,
  { env = process.env, explicit = false, tmpdirPath = tmpdir(), platform = process.platform } = {}
) {
  if (explicit) return true
  if (hasExplicitProjectsFile(env)) return true
  return !isWithinTmpdir(projectDir, { tmpdirPath, platform })
}
