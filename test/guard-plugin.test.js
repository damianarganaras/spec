import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { run, withDir } from './support/cli.js'
import plugin, { evaluateCommand, extractCommand, resolveCliEntry } from '../plugins/opencode/ancleto-guard.js'

const FORBIDDEN_DIRECTIVE = 'eslint' + '-disable'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const PLUGIN_SRC = readFileSync(join(ROOT, 'plugins', 'opencode', 'ancleto-guard.js'), 'utf8')
const PLUGIN_README = readFileSync(join(ROOT, 'plugins', 'opencode', 'README.md'), 'utf8')

const BLOCK_REPORT = JSON.stringify({
  version: 1,
  status: 'block',
  rules: [
    {
      rule: 'commit-scope',
      status: 'block',
      findings: [{ level: 'block', code: 'push-blocked', message: 'git push bloqueado: los agentes no hacen push' }]
    }
  ]
})

describe('plugin OpenCode — opt-in y sin activacion por defecto', () => {
  it('install/upgrade no referencian ni copian el piloto (ASSETS sin plugins)', () => {
    const index = readFileSync(join(ROOT, 'src', 'cli', 'index.js'), 'utf8')
    assert.match(index, /const ASSETS = \['agents', 'commands', 'skills'\]/)
    assert.doesNotMatch(index, /plugins\/opencode|ancleto-guard\.js/)
  })

  it('install en proyecto temporal no crea plugins ni activa el piloto', () => {
    withDir((dir) => {
      const r = run(['init', '--agent', 'opencode'], dir)
      assert.equal(r.status, 0, r.stderr)
      assert.equal(existsSync(join(dir, 'plugins')), false)
      assert.equal(existsSync(join(dir, '.opencode', 'plugins')), false)
    })
  })

  it('el README raiz documenta guard y el piloto opt-in no invasivo', () => {
    const readme = readFileSync(join(ROOT, 'README.md'), 'utf8')
    assert.match(readme, /ancleto guard/)
    assert.match(readme, /--json/)
    assert.match(readme, /--help/)
    assert.match(readme, /Exit codes/i)
    assert.match(readme, /plugins\/opencode\/README\.md/)
    assert.match(readme, /prompt cache/)
    assert.match(readme, /opt-in/i)
    assert.match(readme, /Desactivaci[oó]n/i)
  })

  it('el README del piloto documenta activacion explicita y como desactivarlo', () => {
    assert.match(PLUGIN_README, /opt-in/i)
    assert.match(PLUGIN_README, /"plugins":/)
    assert.match(PLUGIN_README, /\.\/plugins\/opencode/)
    assert.match(PLUGIN_README, /desactivarlo/i)
    assert.match(PLUGIN_README, /enabled.*false/)
    assert.match(PLUGIN_README, /prompt\/tools|prompt cache/i)
  })
})

describe('plugin OpenCode — delega en ancleto guard sin duplicar reglas', () => {
  it('no reimplementa las reglas ni toca prompts/tools', () => {
    assert.doesNotMatch(PLUGIN_SRC, /rm\s+-rf|git\s+push|git\s+reset\s+--hard/)
    assert.doesNotMatch(PLUGIN_SRC, /PRODUCT\.md|Project Commands|SHA?LL/)
    assert.doesNotMatch(PLUGIN_SRC, /experimental\.chat\.system|tool\.definition|tool\.transform|chat\.message/)
    assert.match(PLUGIN_SRC, /spawn\(process\.execPath, \[cliEntry, 'guard', '--json', '--command'/)
    assert.match(PLUGIN_SRC, /shell: false/)
  })

  it('solo registra el hook execute.before (sin transform de prompt/tools)', async () => {
    const calls = []
    const ctx = {
      directory: ROOT,
      options: { spawn: () => ({ status: 0, stdout: '{"status":"pass"}' }) },
      tool: { hook: async (name, cb) => { calls.push({ name, cb }) } }
    }
    await plugin.setup(ctx)
    assert.deepEqual(calls.map((c) => c.name), ['execute.before'])

    const hooks = await plugin.server({
      directory: ROOT,
      options: { spawn: () => ({ status: 0, stdout: '{"status":"pass"}' }) }
    })
    assert.deepEqual(Object.keys(hooks), ['tool.execute.before'])
  })

  it('bloquea la tool cuando guard devuelve block y propaga el motivo', async () => {
    const fakeSpawn = (bin, args, opts) => {
      assert.equal(bin, process.execPath)
      assert.match(args[0], /src[\\/]cli[\\/]index\.js$/)
      assert.deepEqual(args.slice(1, 4), ['guard', '--json', '--command'])
      assert.equal(args[4], 'git push origin main')
      assert.equal(opts.shell, false)
      return { status: 1, stdout: BLOCK_REPORT }
    }
    const hooks = await plugin.server({ directory: ROOT, options: { spawn: fakeSpawn } })
    const input = { tool: 'bash' }
    const output = { args: { command: 'git push origin main' } }
    const inputSnapshot = JSON.stringify(input)
    const outputSnapshot = JSON.stringify(output)
    await assert.rejects(
      () => hooks['tool.execute.before'](input, output),
      /ancleto guard: git push bloqueado/
    )
    assert.equal(JSON.stringify(input), inputSnapshot, 'no muta input')
    assert.equal(JSON.stringify(output), outputSnapshot, 'no muta args')
  })

  it('deja pasar cuando guard devuelve exit 0 o la tool no es shell', async () => {
    let calls = 0
    const hooks = await plugin.server({
      directory: ROOT,
      options: { spawn: () => { calls += 1; return { status: 0, stdout: '{"status":"pass"}' } } }
    })
    await hooks['tool.execute.before']({ tool: 'bash' }, { args: { command: 'echo hola' } })
    assert.equal(calls, 1)
    await hooks['tool.execute.before']({ tool: 'read' }, { args: { filePath: 'README.md' } })
    assert.equal(calls, 1)
  })

  it('fail-open cuando el CLI falla o no esta disponible', async () => {
    const hooks = await plugin.server({
      directory: ROOT,
      options: { spawn: () => ({ status: null, error: new Error('ENOENT') }) }
    })
    const originalWarn = console.warn
    const warnings = []
    console.warn = (msg) => warnings.push(String(msg))
    try {
      await hooks['tool.execute.before']({ tool: 'bash' }, { args: { command: 'echo ok' } })
    } finally {
      console.warn = originalWarn
    }
    assert.equal(warnings.length, 1)
    assert.match(warnings[0], /ancleto guard: evaluacion no disponible/)
  })

  it('options.enabled=false desactiva el piloto sin registrar hooks ni spawnear', async () => {
    const calls = []
    const hooks = { hook: async (name) => { calls.push(name) } }
    await plugin.setup({ directory: ROOT, options: { enabled: false }, tool: hooks })
    const serverHooks = await plugin.server({ directory: ROOT, options: { enabled: false } })
    assert.deepEqual(calls, [])
    assert.deepEqual(serverHooks, {})
  })

  it('evaluateCommand propaga el exit code bloqueante y tolera stdout no JSON', () => {
    const blocked = evaluateCommand({
      command: 'git push origin main',
      spawn: () => ({ status: 1, stdout: BLOCK_REPORT })
    })
    assert.equal(blocked.blocked, true)
    assert.equal(blocked.status, 1)
    assert.match(blocked.reason, /git push bloqueado/)
    const fallback = evaluateCommand({
      command: 'rm -rf /',
      spawn: () => ({ status: 2, stdout: 'no-json' })
    })
    assert.equal(fallback.blocked, true)
    assert.equal(fallback.status, 2)
    assert.match(fallback.reason, /exit 2/)
  })

  it('evaluateCommand informa unavailable sin lanzar y extractCommand solo aplica a bash/shell', () => {
    const out = evaluateCommand({ command: 'echo hola', spawn: () => { throw new Error('boom') } })
    assert.equal(out.blocked, false)
    assert.equal(out.unavailable, true)
    assert.equal(extractCommand({ tool: 'bash', input: { command: 'ls' } }), 'ls')
    assert.equal(extractCommand({ tool: 'edit', input: { command: 'ls' } }), '')
  })

  it('resolveCliEntry encuentra el entry JS del repo y respeta bin explicito', () => {
    assert.match(resolveCliEntry({ cwd: ROOT }), /src[\\/]cli[\\/]index\.js$/)
    const explicit = join(ROOT, 'src', 'cli', 'index.js')
    assert.equal(resolveCliEntry({ cwd: ROOT, bin: explicit, env: {} }), explicit)
  })

  it('spawn real (sin fake) evalua el comando completo y no ejecuta el string en un shell', () => {
    withDir((dir) => {
      const push = evaluateCommand({ command: 'git push origin main', cwd: dir, env: {} })
      assert.equal(push.blocked, true)
      const pushRule = push.report.rules.find((r) => r.rule === 'commit-scope')
      assert.equal(pushRule.status, 'block')
      assert.ok(pushRule.findings.some((f) => f.code === 'push-blocked'))

      const destructive = evaluateCommand({ command: 'rm -rf /', cwd: dir, env: {} })
      assert.equal(destructive.blocked, true)
      const deleteRule = destructive.report.rules.find((r) => r.rule === 'no-delete')
      assert.equal(deleteRule.status, 'block')
      assert.ok(deleteRule.findings.some((f) => f.code === 'destructive-command'))

      const raw = evaluateCommand({ command: 'git status & echo pwn > marker', cwd: dir, env: {} })
      assert.equal(existsSync(join(dir, 'marker')), false, 'el comando evaluado no debe ejecutarse')
      assert.equal(raw.report.rules.find((r) => r.rule === 'commit-scope').status, 'pass')
      assert.equal(raw.report.rules.find((r) => r.rule === 'no-delete').status, 'pass')
      assert.equal(raw.report.rules.find((r) => r.rule === 'seed-freshness').status, 'block')
    })
  })
})

describe(`plugin OpenCode — sin directivas ${FORBIDDEN_DIRECTIVE}`, () => {
  it(`modulos y tests de guard no contienen directivas ${FORBIDDEN_DIRECTIVE}`, () => {
    const forbidden = FORBIDDEN_DIRECTIVE
    const files = [
      'src/core/guard.js',
      'src/cli/commands/guard.js',
      'plugins/opencode/ancleto-guard.js',
      'test/guard.test.js',
      'test/cli-guard.test.js',
      'test/guard-plugin.test.js'
    ]
    for (const rel of files) {
      assert.equal(readFileSync(join(ROOT, rel), 'utf8').includes(forbidden), false, `${rel} contiene ${forbidden}`)
    }
  })
})
