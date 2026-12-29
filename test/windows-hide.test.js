import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import plugin, { evaluateCommand, stateNext } from '../plugins/opencode/ancleto-guard.js'
import { createDefaultRunner } from '../scripts/eval-baseline.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const PURE_MODULES = ['model-catalog.js', 'tier-models.js', 'tier-routing.js', 'telemetry.js']
const SPAWN_CALL = /\b(spawn|spawnSync|execFile|execFileSync)\s*\(/g

function listSourceFiles(dir) {
  const out = []
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const entry of entries) {
    if (entry.name === 'node_modules') continue
    const abs = join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...listSourceFiles(abs))
    } else if (/\.(?:js|mjs|cjs)$/i.test(entry.name)) {
      out.push(abs)
    }
  }
  return out
}

// Encuentra el delimitador de cierre que balancea `openIndex`, ignorando strings y comentarios.
function findClosingDelimiter(source, openIndex, openChar, closeChar) {
  let depth = 0
  let quote = null
  for (let i = openIndex; i < source.length; i += 1) {
    const ch = source[i]
    if (quote) {
      if (ch === '\\') { i += 1; continue }
      if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue }
    if (ch === '/' && source[i + 1] === '/') {
      const nl = source.indexOf('\n', i)
      if (nl === -1) return -1
      i = nl
      continue
    }
    if (ch === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2)
      if (end === -1) return -1
      i = end + 1
      continue
    }
    if (ch === openChar) depth += 1
    if (ch === closeChar) {
      depth -= 1
      if (depth === 0) return i
    }
  }
  return -1
}

function findClosingParen(source, openIndex) {
  return findClosingDelimiter(source, openIndex, '(', ')')
}

function findClosingBrace(source, openIndex) {
  return findClosingDelimiter(source, openIndex, '{', '}')
}

function splitTopLevelArgs(text) {
  const args = []
  let start = 0
  let depth = 0
  let quote = null
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (quote) {
      if (ch === '\\') { i += 1; continue }
      if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue }
    if (ch === '(' || ch === '[' || ch === '{') depth += 1
    if (ch === ')' || ch === ']' || ch === '}') depth -= 1
    if (ch === ',' && depth === 0) {
      args.push(text.slice(start, i))
      start = i + 1
    }
  }
  args.push(text.slice(start))
  return args
}

function maskCommentsAndStrings(source) {
  const out = source.split('')
  let i = 0
  while (i < source.length) {
    const ch = source[i]
    if (ch === '/' && source[i + 1] === '/') {
      while (i < source.length && source[i] !== '\n') { out[i] = ' '; i += 1 }
      continue
    }
    if (ch === '/' && source[i + 1] === '*') {
      out[i] = ' '
      out[i + 1] = ' '
      i += 2
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] !== '\n') out[i] = ' '
        i += 1
      }
      if (i < source.length) { out[i] = ' '; out[i + 1] = ' '; i += 2 }
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch
      out[i] = ' '
      i += 1
      while (i < source.length) {
        const c = source[i]
        if (c === '\\') {
          out[i] = ' '
          if (i + 1 < source.length && source[i + 1] !== '\n') out[i + 1] = ' '
          i += 2
          continue
        }
        if (c === quote) { out[i] = ' '; i += 1; break }
        if (c !== '\n') out[i] = ' '
        i += 1
      }
      continue
    }
    i += 1
  }
  return out.join('')
}

function objectDeclarations(source, masked) {
  const declarations = new Map()
  const declRe = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*\{/g
  let match
  while ((match = declRe.exec(masked)) !== null) {
    const openIndex = masked.indexOf('{', match.index)
    const closeIndex = findClosingBrace(source, openIndex)
    if (closeIndex !== -1) declarations.set(match[1], source.slice(openIndex, closeIndex + 1))
  }
  return declarations
}

function countWindowsHide(text, declarations, seen = new Set()) {
  let count = (text.match(/\bwindowsHide\b/g) || []).length
  const spreadRe = /\.\.\.\s*([A-Za-z_$][\w$]*)/g
  let match
  while ((match = spreadRe.exec(text)) !== null) {
    const name = match[1]
    if (seen.has(name)) continue
    seen.add(name)
    const body = declarations.get(name)
    if (body) count += countWindowsHide(body, declarations, seen)
  }
  return count
}

function scanSpawnCallSites() {
  const roots = ['plugins', join('src'), join('scripts'), join('test', 'support')]
  const violations = []
  const callSites = []
  for (const rootRel of roots) {
    for (const file of listSourceFiles(join(ROOT, rootRel))) {
      const source = readFileSync(file, 'utf8')
      const masked = maskCommentsAndStrings(source)
      const declarations = objectDeclarations(source, masked)
      SPAWN_CALL.lastIndex = 0
      let match
      while ((match = SPAWN_CALL.exec(masked)) !== null) {
        const before = masked.slice(Math.max(0, match.index - 20), match.index)
        if (/function\s+$/.test(before)) continue
        const openIndex = source.indexOf('(', match.index)
        const closeIndex = findClosingParen(source, openIndex)
        const rel = relative(ROOT, file).replace(/\\/g, '/')
        const line = source.slice(0, match.index).split('\n').length
        const label = `${rel}:${line} ${match[1]}(${source.slice(openIndex + 1, Math.min(openIndex + 60, source.length))}...`
        callSites.push({ file: rel, line, fn: match[1] })
        if (closeIndex === -1) {
          violations.push(`${label}: no se pudo delimitar la llamada`)
          continue
        }
        const args = splitTopLevelArgs(source.slice(openIndex + 1, closeIndex))
        const options = args.length >= 3 ? args[args.length - 1] : ''
        if (args.length < 3) {
          violations.push(`${label}: falta el objeto de opciones`)
          continue
        }
        const hideCount = countWindowsHide(options, declarations)
        if (!/windowsHide\s*:\s*true/.test(options) || hideCount !== 1) {
          violations.push(
            `${label}: opciones deben incluir windowsHide: true exactamente una vez (encontradas ${hideCount}) -> ${options.trim()}`
          )
        }
      }
    }
  }
  return { callSites, violations }
}

describe('windowsHide en subprocesos hijos', () => {
  it('el plugin OpenCode reenvia windowsHide: true en evaluateCommand y stateNext', () => {
    let commandCall = null
    const commandOutcome = evaluateCommand({
      command: 'echo hola',
      cwd: ROOT,
      spawn: (bin, args, options) => {
        commandCall = { bin, args, options }
        return { status: 0, stdout: '', stderr: '' }
      }
    })
    assert.equal(commandOutcome.blocked, false)
    assert.ok(commandCall, 'spawn inyectado fue invocado')
    assert.equal(commandCall.options.windowsHide, true)
    assert.equal(commandCall.options.shell, false)
    assert.equal(commandCall.options.encoding, 'utf8')
    assert.equal(commandCall.options.cwd, ROOT)

    let stateCall = null
    const stateOutcome = stateNext({
      cwd: ROOT,
      spawn: (bin, args, options) => {
        stateCall = { bin, args, options }
        return { status: 0, stdout: '{"change":"demo","state":"proposed"}', stderr: '' }
      }
    })
    assert.equal(stateOutcome.change, 'demo')
    assert.equal(stateOutcome.state, 'proposed')
    assert.ok(stateCall, 'spawn inyectado fue invocado')
    assert.equal(stateCall.options.windowsHide, true)
    assert.equal(stateCall.options.shell, false)
    assert.equal(stateCall.options.encoding, 'utf8')
    assert.equal(stateCall.options.cwd, ROOT)
    assert.equal(stateCall.options.timeout, 5000)
  })

  it('el wrapper del plugin preserva windowsHide al reenviar el spawn inyectado', async () => {
    const captured = []
    const hooks = await plugin.server({
      directory: ROOT,
      options: {
        spawn: (bin, args, options) => {
          captured.push(options)
          return { status: 0, stdout: '{"status":"pass"}', stderr: '' }
        }
      }
    })
    await hooks['tool.execute.before']({ tool: 'bash' }, { args: { command: 'echo ok' } })
    assert.equal(captured.length, 1)
    assert.equal(captured[0].windowsHide, true)
  })

  it('el runner de eval-baseline reenvia windowsHide: true y conserva las demas opciones', () => {
    let captured = null
    const runner = createDefaultRunner({
      platform: process.platform,
      spawn: (command, args, options) => {
        captured = { command, args, options }
        return { status: 0, stdout: 'ok', stderr: '' }
      }
    })
    const result = runner('opencode', ['--version'], { cwd: ROOT, timeout: 1234 })
    assert.ok(captured)
    assert.equal(captured.options.windowsHide, true)
    assert.equal(captured.options.cwd, ROOT)
    assert.equal(captured.options.timeout, 1234)
    assert.equal(captured.options.encoding, 'utf8')
    assert.equal(captured.options.shell, process.platform === 'win32')
    assert.deepEqual(result, { status: 0, error: null, stdout: 'ok', stderr: '' })
  })

  it('todos los call sites de spawn/spawnSync/execFile/execFileSync incluyen windowsHide: true', () => {
    const { callSites, violations } = scanSpawnCallSites()
    assert.ok(callSites.length >= 15, `se esperaban call sites de subprocesos, encontrados: ${callSites.length}`)
    assert.deepEqual(violations, [], violations.join('\n'))
  })

  it('los modulos puros no importan node:child_process ni contienen llamadas de spawn', () => {
    for (const file of PURE_MODULES) {
      const source = readFileSync(join(ROOT, 'src', 'core', file), 'utf8')
      assert.equal(source.includes('child_process'), false, `${file} no importa child_process`)
      const calls = source.match(/\b(?:spawn|spawnSync|execFile|execFileSync)\s*\(/g) || []
      assert.deepEqual(calls, [], `${file} no contiene llamadas de spawn`)
    }
  })
})
