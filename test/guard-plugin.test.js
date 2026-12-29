import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { run, withDir, readRc } from './support/cli.js'
import plugin, { evaluateCommand, extractCommand, resolveCliEntry, resolveNodeRunner } from '../plugins/opencode/ancleto-guard.js'

const FORBIDDEN_DIRECTIVE = 'eslint' + '-disable'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const PLUGIN_SRC_PATH = join(ROOT, 'plugins', 'opencode', 'ancleto-guard.js')
const PLUGIN_SRC = readFileSync(PLUGIN_SRC_PATH, 'utf8')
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

function isolatedEnv(dir) {
  return {
    ANCLETO_PROJECTS_FILE: join(dir, 'registry.json'),
    ANCLETO_SKIP_PLAYWRIGHT_INSTALL: '1'
  }
}

describe('plugin OpenCode — always-on cableado por config e install/upgrade/check', () => {
  it('la config del repositorio referencia el plugin y package.json publica plugins', () => {
    const cfg = JSON.parse(readFileSync(join(ROOT, 'opencode.json'), 'utf8'))
    assert.ok(Array.isArray(cfg.plugins), 'opencode.json declara plugins')
    assert.ok(cfg.plugins.includes('./plugins/opencode'), 'opencode.json referencia ./plugins/opencode')
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
    assert.ok(pkg.files.includes('plugins'), 'package.json publica plugins/')
  })

  it('install materializa el plugin para opencode de forma idempotente y lo registra', () => {
    withDir((dir) => {
      const env = isolatedEnv(dir)
      const first = run(['install', '--project', dir, '--no-mcp', '--tier', 'minimo'], dir, env)
      assert.equal(first.status, 0, first.stderr)
      const dest = join(dir, '.opencode', 'plugins', 'ancleto-guard.js')
      assert.equal(existsSync(dest), true, 'plugin materializado en .opencode/plugins')
      const bytes = readFileSync(dest)
      assert.equal(bytes.equals(readFileSync(PLUGIN_SRC_PATH)), true, 'bytes iguales al asset del paquete')
      const rc = readRc(dir)
      assert.deepEqual(rc.installedPaths.plugins, ['.opencode/plugins'])

      const second = run(['install', '--project', dir, '--no-mcp', '--tier', 'minimo'], dir, env)
      assert.equal(second.status, 0, second.stderr)
      assert.equal(readFileSync(dest).equals(bytes), true, 'segunda ejecucion no cambia bytes')
    })
  })

  it('upgrade materializa el plugin para opencode y lo registra en el manifiesto', () => {
    withDir((dir) => {
      const env = isolatedEnv(dir)
      const init = run(['init', '--agent', 'opencode'], dir, env)
      assert.equal(init.status, 0, init.stderr)
      const dest = join(dir, '.opencode', 'plugins', 'ancleto-guard.js')
      assert.equal(existsSync(dest), false, 'init no materializa el plugin hasta install/upgrade')
      const up = run(['upgrade', '--agent', 'opencode'], dir, env)
      assert.equal(up.status, 0, up.stderr)
      assert.equal(existsSync(dest), true)
      assert.equal(readFileSync(dest).equals(readFileSync(PLUGIN_SRC_PATH)), true)
      assert.deepEqual(readRc(dir).installedPaths.plugins, ['.opencode/plugins'])
    })
  })

  it('otros hosts no reciben el plugin', () => {
    withDir((dir) => {
      const env = isolatedEnv(dir)
      const r = run(['install', '--project', dir, '--no-mcp', '--tier', 'minimo', '--agent', 'claude'], dir, env)
      assert.equal(r.status, 0, r.stderr)
      assert.equal(existsSync(join(dir, '.opencode', 'plugins')), false)
      const rc = readRc(dir)
      assert.equal(rc.installedPaths.plugins, undefined)
    })
  })

  it('check reporta ausencia y drift de contenido del plugin materializado', () => {
    withDir((dir) => {
      const env = isolatedEnv(dir)
      assert.equal(run(['install', '--project', dir, '--no-mcp', '--tier', 'minimo'], dir, env).status, 0)
      const ok = run(['check'], dir, env)
      assert.equal(ok.status, 0, ok.stdout + ok.stderr)
      assert.match(ok.stdout, /✔ \.opencode\/plugins/)

      const dest = join(dir, '.opencode', 'plugins', 'ancleto-guard.js')
      writeFileSync(dest, 'DRIFT_SENTINEL\n')
      const drift = run(['check'], dir, env)
      assert.equal(drift.status, 0, 'el drift es warning, no faltante')
      assert.match(drift.stdout, /\.opencode\/plugins\/ancleto-guard\.js \(contenido diverge/)

      rmSync(dest)
      const missing = run(['check'], dir, env)
      assert.notEqual(missing.status, 0, 'falta el plugin => faltante')
      assert.match(missing.stdout, /\.opencode\/plugins\/ancleto-guard\.js \(faltante\)/)
    })
  })

  it('los README documentan guard y el plugin always-on con opt-out', () => {
    const readme = readFileSync(join(ROOT, 'README.md'), 'utf8')
    assert.match(readme, /ancleto guard/)
    assert.match(readme, /--json/)
    assert.match(readme, /--help/)
    assert.match(readme, /Exit codes/i)
    assert.match(readme, /plugins\/opencode\/README\.md/)
    assert.match(readme, /prompt cache/)
    assert.match(readme, /always-on/i)
    assert.doesNotMatch(readme, /opt-in.*plugin|plugin.*opt-in/i)
    assert.match(readme, /Deactivation/i)
    assert.match(readme, /options\.enabled: false/)

    const readmeEs = readFileSync(join(ROOT, 'README.es.md'), 'utf8')
    assert.match(readmeEs, /ancleto guard/)
    assert.match(readmeEs, /--json/)
    assert.match(readmeEs, /Exit codes/i)
    assert.match(readmeEs, /plugins\/opencode\/README\.md/)
    assert.match(readmeEs, /prompt cache/)
    assert.match(readmeEs, /always-on|siempre activo/i)
    assert.doesNotMatch(readmeEs, /opt-in.*plugin|plugin.*opt-in/i)
    assert.match(readmeEs, /Desactivaci[oó]n/i)
    assert.match(readmeEs, /options\.enabled: false/)

    assert.match(PLUGIN_README, /always-on/i)
    assert.match(PLUGIN_README, /"plugins":/)
    assert.match(PLUGIN_README, /\.\/plugins\/opencode/)
    assert.match(PLUGIN_README, /desactivarlo/i)
    assert.match(PLUGIN_README, /enabled.*false/)
    assert.match(PLUGIN_README, /prompt\/tools|prompt cache/i)
    assert.match(PLUGIN_README, /--json/)
    assert.match(PLUGIN_README, /Exit codes/i)
    assert.match(PLUGIN_README, /ANCLETO_NODE/)
    assert.match(PLUGIN_README, /fail-open/i)
  })
})

describe('plugin OpenCode — delega en ancleto guard sin duplicar reglas', () => {
  it('no reimplementa las reglas ni toca prompts/tools', () => {
    assert.doesNotMatch(PLUGIN_SRC, /rm\s+-rf|git\s+push|git\s+reset\s+--hard/)
    assert.doesNotMatch(PLUGIN_SRC, /PRODUCT\.md|Project Commands|SHA?LL/)
    assert.doesNotMatch(PLUGIN_SRC, /experimental\.chat\.system|tool\.definition|tool\.transform|chat\.message/)
    assert.match(PLUGIN_SRC, /spawn\(nodeRunner, \[cliEntry, 'guard', '--json', '--command'/)
    assert.match(PLUGIN_SRC, /shell: false/)
  })

  it('registra execute.before y execute.after sin transform de prompt/tools', async () => {
    const calls = []
    const ctx = {
      directory: ROOT,
      options: { spawn: () => ({ status: 0, stdout: '{"status":"pass"}' }) },
      tool: { hook: async (name, cb) => { calls.push({ name, cb }) } }
    }
    await plugin.setup(ctx)
    assert.deepEqual(calls.map((c) => c.name), ['execute.before', 'execute.after'])

    const hooks = await plugin.server({
      directory: ROOT,
      options: { spawn: () => ({ status: 0, stdout: '{"status":"pass"}' }) }
    })
    assert.deepEqual(Object.keys(hooks), ['tool.execute.before', 'tool.execute.after'])
  })

  it('bloquea la tool con error estructurado (reglas y comando) y propaga el motivo', async () => {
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
      (error) => {
        assert.match(error.message, /ancleto guard: git push bloqueado/)
        assert.equal(error.code, 'ANCLETO_GUARD_BLOCKED')
        assert.equal(error.command, 'git push origin main')
        assert.deepEqual(error.rules, [{ rule: 'commit-scope', messages: ['git push bloqueado: los agentes no hacen push'] }])
        assert.equal(error.report.status, 'block')
        return true
      }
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

  it('hook after registra resultado de comando declarado y es fail-open', async () => {
    const recorded = []
    const hooks = await plugin.server({
      directory: ROOT,
      options: {
        spawn: () => ({ status: 0, stdout: '{"status":"pass"}' }),
        record: async (payload) => { recorded.push(payload); return { recorded: true } }
      }
    })
    await hooks['tool.execute.after'](
      { tool: 'bash' },
      { args: { command: 'npm test' }, exitCode: 0 }
    )
    assert.deepEqual(recorded, [{ tool: 'bash', command: 'npm test', exitCode: 0, cwd: ROOT }])

    await hooks['tool.execute.after']({ tool: 'read' }, { args: { filePath: 'README.md' }, exitCode: 0 })
    assert.equal(recorded.length, 1)

    const failing = await plugin.server({
      directory: ROOT,
      options: {
        record: async () => { throw new Error('ledger roto') }
      }
    })
    const originalWarn = console.warn
    const warnings = []
    console.warn = (msg) => warnings.push(String(msg))
    try {
      await failing['tool.execute.after'](
        { tool: 'bash' },
        { args: { command: 'npm run lint' }, exitCode: 1 }
      )
    } finally {
      console.warn = originalWarn
    }
    assert.equal(warnings.length, 1)
    assert.match(warnings[0], /registro en ledger omitido/)
  })

  it('stateNext devuelve unavailable sin change activo y el estado del change en un proyecto temporal', () => {
    withDir((dir) => {
      const empty = plugin.stateNext({ cwd: dir, bin: join(ROOT, 'src', 'cli', 'index.js') })
      assert.equal(empty.available, false)
      mkdirSync(join(dir, 'aspec', 'changes', 'demo'), { recursive: true })
      writeFileSync(join(dir, 'aspec', 'changes', 'demo', 'proposal.md'), '# Proposal\n')
      const ok = plugin.stateNext({ cwd: dir, bin: join(ROOT, 'src', 'cli', 'index.js') })
      assert.equal(ok.state, 'proposed')
      assert.equal(ok.inferred, true)
      assert.equal(ok.next.event, 'approve-contract')
    })
  })

  it('options.enabled=false desactiva el plugin sin registrar hooks ni spawnear', async () => {
    const calls = []
    const hooks = { hook: async (name) => { calls.push(name) } }
    await plugin.setup({ directory: ROOT, options: { enabled: false }, tool: hooks })
    const serverHooks = await plugin.server({ directory: ROOT, options: { enabled: false } })
    assert.deepEqual(calls, [])
    assert.deepEqual(serverHooks, {})
  })

  it('evaluateCommand bloquea solo con exit 1 y payload JSON valido; salida invalida es fail-open', () => {
    const blocked = evaluateCommand({
      command: 'git push origin main',
      spawn: () => ({ status: 1, stdout: BLOCK_REPORT })
    })
    assert.equal(blocked.blocked, true)
    assert.equal(blocked.status, 1)
    assert.match(blocked.reason, /git push bloqueado/)
    assert.equal(blocked.rules[0].rule, 'commit-scope')

    const noJson = evaluateCommand({
      command: 'rm -rf /',
      spawn: () => ({ status: 1, stdout: 'no-json' })
    })
    assert.equal(noJson.blocked, false)
    assert.equal(noJson.unavailable, true)
    assert.match(noJson.error, /salida invalida/)

    const emptyRules = evaluateCommand({
      command: 'rm -rf /',
      spawn: () => ({ status: 1, stdout: JSON.stringify({ status: 'block', rules: [] }) })
    })
    assert.equal(emptyRules.blocked, false)
    assert.equal(emptyRules.unavailable, true)

    const otherExit = evaluateCommand({
      command: 'rm -rf /',
      spawn: () => ({ status: 2, stdout: BLOCK_REPORT })
    })
    assert.equal(otherExit.blocked, false)
    assert.equal(otherExit.unavailable, true)
    assert.match(otherExit.error, /exit 2/)
  })

  it('resolveNodeRunner usa process.execPath en Node y ANCLETO_NODE o node del PATH en Bun/compilados', () => {
    assert.equal(resolveNodeRunner({ env: {}, execPath: 'C:\\nodejs\\node.exe', versions: { node: '24.0.0' }, platform: 'win32' }), 'C:\\nodejs\\node.exe')
    assert.equal(resolveNodeRunner({ env: {}, execPath: '/usr/bin/node', versions: { node: '24.0.0' }, platform: 'linux' }), '/usr/bin/node')
    assert.equal(resolveNodeRunner({ env: {}, execPath: 'C:\\opencode\\opencode.exe', versions: { bun: '1.2.0' }, platform: 'win32' }), 'node.exe')
    assert.equal(resolveNodeRunner({ env: {}, execPath: '/opt/opencode/opencode', versions: { bun: '1.2.0' }, platform: 'linux' }), 'node')
    assert.equal(resolveNodeRunner({ env: { ANCLETO_NODE: 'C:\\custom\\node.exe' }, execPath: 'C:\\opencode\\opencode.exe', versions: { bun: '1.2.0' }, platform: 'win32' }), 'C:\\custom\\node.exe')
    assert.equal(resolveNodeRunner({ env: { ANCLETO_NODE: '/custom/node' }, execPath: 'C:\\opencode\\opencode.exe', versions: { bun: '1.2.0' }, platform: 'win32' }), '/custom/node')
  })

  it('evaluateCommand usa el runner resuelto (no process.execPath en hosts Bun/compilados)', () => {
    const calls = []
    const out = evaluateCommand({
      command: 'echo ok',
      env: {},
      execPath: 'C:\\opencode\\opencode.exe',
      versions: { bun: '1.2.0' },
      platform: 'win32',
      spawn: (bin, args) => {
        calls.push({ bin, args })
        return { status: 0, stdout: '{"status":"pass"}' }
      }
    })
    assert.equal(out.blocked, false)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].bin, 'node.exe')

    const custom = []
    evaluateCommand({
      command: 'echo ok',
      env: { ANCLETO_NODE: 'C:\\node24\\node.exe' },
      execPath: 'C:\\opencode\\opencode.exe',
      versions: { bun: '1.2.0' },
      platform: 'win32',
      spawn: (bin) => { custom.push(bin); return { status: 0, stdout: '{"status":"pass"}' } }
    })
    assert.deepEqual(custom, ['C:\\node24\\node.exe'])
  })

  it('fail-open cuando guard devuelve exit 1 con salida invalida (no bloquea)', async () => {
    const hooks = await plugin.server({
      directory: ROOT,
      options: { spawn: () => ({ status: 1, stdout: 'not-json' }) }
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
    assert.match(warnings[0], /evaluacion no disponible/)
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
      assert.equal(raw.blocked, false, 'comando de desarrollo no bloquea')
      assert.equal(raw.status, 0)

      const commit = evaluateCommand({ command: 'git commit -m demo', cwd: dir, env: {} })
      assert.equal(commit.report.rules.find((r) => r.rule === 'seed-freshness').status, 'pass')
      const tag = evaluateCommand({ command: 'git tag v1', cwd: dir, env: {} })
      assert.equal(tag.blocked, false)
      assert.equal(tag.status, 0)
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
