import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const WORKFLOW_PATH = join(ROOT, '.github', 'workflows', 'publish.yml')
const SETUP_PATH = join(ROOT, 'docs', 'technical-discovery', 'setup.md')
const INTEGRATIONS_PATH = join(ROOT, 'docs', 'technical-discovery', 'integrations.md')

function lines(text) {
  return text.replace(/\r\n/g, '\n').split('\n')
}

function indentOf(line) {
  return line.match(/^ */)[0].length
}

function unquote(value) {
  return value.replace(/^['"]|['"]$/g, '')
}

// Bloque de primer nivel (p. ej. `permissions:` u `on:`): la linea de la clave
// y todas las siguientes con mayor indentacion hasta la proxima clave de nivel 0.
function topLevelBlock(text, key) {
  const all = lines(text)
  const start = all.findIndex((line) => line.startsWith(`${key}:`))
  if (start === -1) return null
  const body = []
  for (let i = start + 1; i < all.length; i++) {
    const line = all[i]
    if (line.trim() === '' || line.trim().startsWith('#')) {
      body.push(line)
      continue
    }
    if (!/^\s/.test(line)) break
    body.push(line)
  }
  return { header: all[start], body: body.join('\n') }
}

function mappingEntries(body, indent) {
  const entries = {}
  for (const line of lines(body)) {
    const trimmed = line.trim()
    if (trimmed === '' || trimmed.startsWith('#')) continue
    if (indentOf(line) !== indent) continue
    const match = trimmed.match(/^([A-Za-z0-9_-]+):\s*(.*)$/)
    if (match) entries[match[1]] = match[2].trim()
  }
  return entries
}

// Items del bloque `steps:` bajo su indentacion de lista.
function parseSteps(text) {
  const all = lines(text)
  const start = all.findIndex((line) => /^\s*steps:\s*$/.test(line))
  assert.notEqual(start, -1, 'publish.yml declara steps:')
  const stepsIndent = indentOf(all[start])
  const body = []
  for (let i = start + 1; i < all.length; i++) {
    const line = all[i]
    if (line.trim() === '' || line.trim().startsWith('#')) {
      body.push(line)
      continue
    }
    if (indentOf(line) <= stepsIndent) break
    body.push(line)
  }
  const itemLines = body.filter((line) => /^\s*-\s/.test(line))
  if (itemLines.length === 0) return []
  const itemIndent = Math.min(...itemLines.map(indentOf))
  const steps = []
  let current = null
  for (const line of body) {
    if (/^\s*-\s/.test(line) && indentOf(line) === itemIndent) {
      if (current) steps.push(current.join('\n'))
      current = [line]
    } else if (current) {
      current.push(line)
    }
  }
  if (current) steps.push(current.join('\n'))
  return steps
}

function stepValue(step, key) {
  for (const line of lines(step)) {
    const match = line.trim().match(new RegExp(`^(?:-\\s+)?${key}:\\s*(.+)$`))
    if (match) return match[1].trim()
  }
  return null
}

function withEntries(step) {
  const all = lines(step)
  const start = all.findIndex((line) => /^\s+with:\s*$/.test(line))
  if (start === -1) return {}
  const baseIndent = indentOf(all[start])
  const body = []
  for (let i = start + 1; i < all.length; i++) {
    const line = all[i]
    if (line.trim() === '') {
      body.push(line)
      continue
    }
    if (indentOf(line) <= baseIndent) break
    body.push(line)
  }
  const entries = {}
  for (const line of body) {
    const match = line.trim().match(/^([A-Za-z0-9_-]+):\s*(.*)$/)
    if (match) entries[match[1]] = match[2].trim()
  }
  return entries
}

function runBlock(step) {
  const all = lines(step)
  const start = all.findIndex((line) => /^\s*(?:-\s+)?run:\s*\|?\s*$/.test(line))
  if (start === -1) {
    const inline = stepValue(step, 'run')
    assert.equal(typeof inline, 'string', 'step declara run')
    return inline
  }
  const baseIndent = indentOf(all[start])
  const body = []
  for (let i = start + 1; i < all.length; i++) {
    const line = all[i]
    if (line.trim() === '') {
      body.push('')
      continue
    }
    if (indentOf(line) <= baseIndent) break
    body.push(line)
  }
  return body.join('\n')
}

function loadWorkflow() {
  const text = readFileSync(WORKFLOW_PATH, 'utf8')
  const steps = parseSteps(text)
  const setupNode = steps.find((step) => stepValue(step, 'uses') === 'actions/setup-node@v5')
  const publish = steps.find((step) => (stepValue(step, 'name') || '').startsWith('Publish to npm'))
  return { text, steps, setupNode, publish }
}

describe('publish.yml — Trusted Publishing OIDC (npm-publishing)', () => {
  it('declara permissions con contents: write e id-token: write', () => {
    const { text } = loadWorkflow()
    const block = topLevelBlock(text, 'permissions')
    assert.ok(block, 'publish.yml declara permissions:')
    const entries = mappingEntries(block.body, 2)
    assert.equal(entries.contents, 'write', 'permissions.contents')
    assert.equal(entries['id-token'], 'write', 'permissions.id-token')
  })

  it('setup-node@v5 usa node-version 24, package-manager-cache false y sin registry-url', () => {
    const { setupNode } = loadWorkflow()
    assert.ok(setupNode, 'publish.yml declara actions/setup-node@v5')
    const entries = withEntries(setupNode)
    assert.equal(unquote(entries['node-version']), '24', 'setup-node.node-version')
    assert.equal(unquote(entries['package-manager-cache']), 'false', 'setup-node.package-manager-cache')
    assert.equal(Object.hasOwn(entries, 'registry-url'), false, 'setup-node no declara registry-url')
  })

  it('el paso de publicacion no declara token npm en ningun paso del job', () => {
    const { text, publish } = loadWorkflow()
    assert.ok(publish, 'publish.yml declara el step Publish to npm')
    assert.doesNotMatch(publish, /NODE_AUTH_TOKEN/, 'Publish to npm no usa NODE_AUTH_TOKEN')
    assert.doesNotMatch(publish, /NPM_TOKEN/, 'Publish to npm no usa NPM_TOKEN')
    assert.doesNotMatch(text, /NODE_AUTH_TOKEN/, 'ningun step usa NODE_AUTH_TOKEN')
    assert.doesNotMatch(text, /secrets\.NPM_TOKEN/, 'ningun step referencia secrets.NPM_TOKEN')
  })

  it('conserva el guard de idempotencia y publica sin --provenance', () => {
    const { publish } = loadWorkflow()
    assert.ok(publish, 'publish.yml declara el step Publish to npm')
    const run = runBlock(publish)
    const guard = 'npm view "@ancleto/spec@${PKG_VERSION}" version'
    const publishCmd = 'npm publish --access public'
    assert.ok(run.includes(guard), 'el step conserva el guard npm view')
    assert.ok(run.includes(publishCmd), 'el step ejecuta npm publish --access public')
    assert.ok(run.indexOf(guard) < run.indexOf(publishCmd), 'el guard corre antes de publicar')
    assert.doesNotMatch(run, /--provenance/, 'npm publish no agrega --provenance')
  })

  it('solo se dispara por push de tags v* o workflow_dispatch', () => {
    const { text } = loadWorkflow()
    const block = topLevelBlock(text, 'on')
    assert.ok(block, 'publish.yml declara on:')
    assert.match(block.body, /^  push:\s*$/m, 'on.push')
    assert.match(block.body, /^\s+-\s+['"]?v\*['"]?\s*$/m, 'push.tags incluye v*')
    assert.match(block.body, /^  workflow_dispatch:\s*$/m, 'on.workflow_dispatch')
    assert.doesNotMatch(block.body, /pull_request:/, 'sin pull_request')
    assert.doesNotMatch(block.body, /branches:/, 'sin filtro de branches (un merge a main no publica)')
  })
})

describe('documentacion — publicacion con Trusted Publishing/OIDC', () => {
  for (const [label, path] of [
    ['setup.md', SETUP_PATH],
    ['integrations.md', INTEGRATIONS_PATH]
  ]) {
    it(`${label} describe Trusted Publishing/OIDC sin token de npm como credencial`, () => {
      const doc = readFileSync(path, 'utf8')
      assert.match(doc, /Trusted Publishing/i, `${label} menciona Trusted Publishing`)
      assert.match(doc, /\bOIDC\b/, `${label} menciona OIDC`)
      assert.doesNotMatch(doc, /NODE_AUTH_TOKEN/, `${label} no declara NODE_AUTH_TOKEN`)
      assert.doesNotMatch(doc, /NPM_TOKEN/, `${label} no declara NPM_TOKEN`)
    })
  }
})
