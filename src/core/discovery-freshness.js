// Logica pura de frescura de discovery: materialidad, areas, impacto y
// normalizacion semantica del package.json raiz. Sin dependencias externas ni I/O.

// Archivos cuyo cambio altera la arquitectura (configs de runtime, entry points).
export const MATERIAL_FILE_RES = [
  /^package\.json$/,
  /^tsconfig(\..+)?\.json$/,
  /^jsconfig\.json$/,
  /^(vite|webpack|rollup|next|nuxt|astro|svelte|tailwind)\.config\.[cm]?[jt]s$/,
  /^docker-compose\.ya?ml$/,
  /^Dockerfile$/,
  /^index\.html$/,
  /^src\/(main|index)\.[cm]?[jt]sx?$/
]

export function isMaterialFile(rel) {
  return MATERIAL_FILE_RES.some((re) => re.test(rel))
}

// Area = directorio de primer nivel; los archivos raiz son su propia area.
export function areaOf(rel) {
  const i = rel.indexOf('/')
  return i === -1 ? rel : rel.slice(0, i)
}

// Directorios raiz derivados/config que no representan arquitectura por si solos.
const NON_STRUCTURAL_ROOT_DIRS = new Set(['docs'])

// Un area raiz que es archivo (sin descendientes `area/`) es estructural solo si
// el archivo es material. Un directorio raiz es estructural por defecto, salvo
// los directorios explicitamente no estructurales.
export function isStructuralArea(area, sources = []) {
  let isDirectory = false
  if (typeof sources === 'boolean') {
    isDirectory = sources
  } else {
    for (const rel of sources) {
      if (rel.startsWith(`${area}/`)) { isDirectory = true; break }
    }
  }
  if (isDirectory) return !NON_STRUCTURAL_ROOT_DIRS.has(area)
  return isMaterialFile(area)
}

// Rutas efimeras: el estado de memoria y el mapa de descubrimiento mutan con
// cualquier operacion, no son arquitectura. `documentation` y `audit logs` estan
// gitignored y sin archivos versionados, asi que no existen en un clon fresco y no
// deben participar de la frescura. Anclado a la ruta completa contra el literal de
// raiz o el prefijo `documentation/` / `audit logs/`: `docs/documentation/x.md`,
// `documentation-extra/x.md` y `src/documentation/x.js` NO son efimeros.
export function isEphemeralSource(rel) {
  return (
    rel === '.discovery-map.json' ||
    rel === '.ancleto' ||
    rel.startsWith('.ancleto/') ||
    rel === 'documentation' ||
    rel.startsWith('documentation/') ||
    rel === 'audit logs' ||
    rel.startsWith('audit logs/')
  )
}

export function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v)
}

// Un desvio de hash solo se excusa si el diff sobre los mapas completos detecta al
// menos una ruta cambiada y todas son efimeras. Cero rutas cambiadas nunca se excusa.
// La tolerancia de forma es explicita: un `fileHashes` no-mapa (string, array, numero)
// cae al camino legacy en vez de iterarse con `Object.entries`.
export function isEphemeralOnlyChange(storedFileHashes, currentFileHashes) {
  if (!isPlainObject(storedFileHashes) || !isPlainObject(currentFileHashes)) return false
  const changed = new Set()
  for (const [rel, h] of Object.entries(storedFileHashes)) {
    if (!Object.hasOwn(currentFileHashes, rel) || currentFileHashes[rel] !== h) changed.add(rel)
  }
  for (const rel of Object.keys(currentFileHashes)) {
    if (!Object.hasOwn(storedFileHashes, rel)) changed.add(rel)
  }
  if (changed.size === 0) return false
  for (const rel of changed) if (!isEphemeralSource(rel)) return false
  return true
}

export function computeImpact(stored, sources, fileHashes) {
  const storedList = new Set(stored.sources || [])
  const currentList = new Set(sources)
  const storedFiles = stored.fileHashes || null
  const changedAreas = new Set()
  const materialReasons = []
  const notes = []

  for (const rel of sources) {
    if (!storedList.has(rel)) {
      changedAreas.add(areaOf(rel))
      if (isMaterialFile(rel)) materialReasons.push(`archivo material nuevo: ${rel}`)
    }
  }
  for (const rel of storedList) {
    if (!currentList.has(rel)) {
      changedAreas.add(areaOf(rel))
      if (isMaterialFile(rel)) materialReasons.push(`archivo material eliminado: ${rel}`)
    }
  }
  if (storedFiles) {
    for (const rel of sources) {
      if (storedFiles[rel] && storedFiles[rel] !== fileHashes[rel]) {
        changedAreas.add(areaOf(rel))
        if (isMaterialFile(rel)) materialReasons.push(`archivo material modificado: ${rel}`)
      }
    }
  }

  const storedAreas = new Set([...storedList].map(areaOf))
  const currentAreas = new Set(sources.map(areaOf))
  for (const a of currentAreas) {
    if (!storedAreas.has(a) && isStructuralArea(a, currentList)) materialReasons.push(`area raiz nueva: ${a}`)
  }
  for (const a of storedAreas) {
    if (!currentAreas.has(a) && isStructuralArea(a, storedList)) materialReasons.push(`area raiz eliminada: ${a}`)
  }

  if (!storedFiles && changedAreas.size === 0) {
    notes.push('estado previo sin hashes por archivo: el cambio de contenido no se puede atribuir a un area')
  }

  const impact = materialReasons.length ? 'material' : changedAreas.size || notes.length ? 'minor' : 'none'
  return { impact, changedAreas: [...changedAreas].sort(), materialReasons, notes }
}

// Predicado unico del gate `discovery --check --gate`: bloquea solo MISSING o
// STALE con impact material. El guard (`src/core/guard.js`) aplica una regla
// mas estricta (solo READY o STALE minor pasan) y la evalua sin imports.
export function isSeedGateBlocking(state, impact = 'none') {
  const normalizedState = String(state || '').trim().toUpperCase()
  const normalizedImpact = String(impact || 'none').trim().toLowerCase()
  return normalizedState === 'MISSING' || (normalizedState === 'STALE' && normalizedImpact === 'material')
}

// seed-map.json lo escribe la skill al generar: cada documento → areas de
// primer nivel (o archivos raiz) de las que saco evidencia. Misma convencion que areaOf.
export function affectedDocsFor(seedMap, changedAreas) {
  if (!seedMap || !changedAreas.length) return []
  const out = new Set()
  for (const [doc, areas] of Object.entries(seedMap)) {
    if (Array.isArray(areas) && areas.some((a) => changedAreas.includes(a))) out.add(doc)
  }
  return [...out].sort()
}

// El valor de `version` de primer nivel del package.json de la raiz es metadata de
// release: se reemplaza por un centinela para que su bump no cuente como cambio de
// contenido. Byte-preserving: solo cambia el span del string de `version` de primer
// nivel; indentacion, orden de claves y `version` anidadas quedan intactas. Ante
// cualquier duda (JSON invalido, version no-string, span no localizado) devuelve
// null = contenido crudo.
export const PACKAGE_VERSION_SENTINEL = '__ancleto_package_version__'

function skipJsonWs(text, i) {
  while (i < text.length && /\s/.test(text[i])) i++
  return i
}

// `i` apunta a la comilla de apertura; devuelve el indice posterior a la de cierre.
function skipJsonString(text, i) {
  let j = i + 1
  while (j < text.length) {
    if (text[j] === '\\') { j += 2; continue }
    if (text[j] === '"') return j + 1
    j++
  }
  return text.length
}

function skipJsonValue(text, i) {
  const ch = text[i]
  if (ch === '"') return skipJsonString(text, i)
  if (ch === '{' || ch === '[') {
    const close = ch === '{' ? '}' : ']'
    let depth = 0
    let j = i
    while (j < text.length) {
      const c = text[j]
      if (c === '"') { j = skipJsonString(text, j); continue }
      if (c === ch) depth++
      else if (c === close) { depth--; if (depth === 0) return j + 1 }
      j++
    }
    return text.length
  }
  let j = i
  while (j < text.length && !/[\s,}\]]/.test(text[j])) j++
  return j
}

export function normalizeRootPackageJson(text) {
  let parsed
  try { parsed = JSON.parse(text) } catch { return null }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  if (typeof parsed.version !== 'string') return null

  let i = skipJsonWs(text, 0)
  if (text[i] !== '{') return null
  i++
  let versionSpan = null
  while (i < text.length) {
    i = skipJsonWs(text, i)
    if (text[i] === '}') break
    if (text[i] !== '"') return null
    const keyEnd = skipJsonString(text, i)
    let key
    try { key = JSON.parse(text.slice(i, keyEnd)) } catch { return null }
    i = skipJsonWs(text, keyEnd)
    if (text[i] !== ':') return null
    i = skipJsonWs(text, i + 1)
    const valueStart = i
    const valueEnd = skipJsonValue(text, i)
    if (key === 'version') {
      if (versionSpan !== null) return null // clave duplicada: direccion segura
      if (text[valueStart] !== '"') return null
      versionSpan = { start: valueStart, end: valueEnd }
    }
    i = skipJsonWs(text, valueEnd)
    if (text[i] === ',') { i++; continue }
    if (text[i] === '}') break
    return null
  }
  if (versionSpan === null) return null
  return text.slice(0, versionSpan.start) + '"' + PACKAGE_VERSION_SENTINEL + '"' + text.slice(versionSpan.end)
}
