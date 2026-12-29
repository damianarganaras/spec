import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync
} from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { CLI, run, runEnv, withDir } from './support/cli.js'

function isolatedEnv(dir, extra = {}) {
  const home = join(dir, 'home')
  const xdg = join(dir, 'xdg')
  mkdirSync(home, { recursive: true })
  mkdirSync(xdg, { recursive: true })
  return {
    HOME: home,
    USERPROFILE: home,
    XDG_CONFIG_HOME: xdg,
    ANCLETO_PROJECTS_FILE: null,
    ...extra
  }
}

function defaultRegistry(dir) {
  return join(dir, 'xdg', 'ancleto', 'projects.json')
}

function fileState(file) {
  if (!existsSync(file)) return null
  const st = statSync(file)
  return { bytes: readFileSync(file).toString('base64'), mtimeMs: st.mtimeMs }
}

function seedRegistry(file) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify({ schemaVersion: 1, projects: { sentinel: { path: 'x' } } }))
  const past = new Date('2020-01-01T00:00:00.000Z')
  utimesSync(file, past, past)
}

function installArgs(proj) {
  return ['install', '--project', proj, '--no-mcp', '--tier', 'minimo']
}

function projectEntryPath(proj) {
  return resolve(proj).replace(/\\/g, '/')
}

function entryPaths(reg) {
  return Object.values(reg.projects || {}).map((entry) =>
    process.platform === 'win32' ? String(entry.path).toLowerCase() : String(entry.path)
  )
}

function expectProjectEntry(reg, proj) {
  const expected = projectEntryPath(proj)
  const normalized = process.platform === 'win32' ? expected.toLowerCase() : expected
  assert.ok(entryPaths(reg).includes(normalized), `falta la entrada de ${expected}`)
}

function isOutside(parent, target) {
  const rel = relative(parent, target)
  return rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)
}

function normalizeOutput(text, proj) {
  return text.split(proj).join('<PROJ>')
}

function runnerDefaultRegistry() {
  return process.env.XDG_CONFIG_HOME
    ? join(process.env.XDG_CONFIG_HOME, 'ancleto', 'projects.json')
    : join(homedir(), '.config', 'ancleto', 'projects.json')
}

describe('CLI: auto-registro omite os.tmpdir() sin override', () => {
  it('install en tmpdir sin ANCLETO_PROJECTS_FILE no toca el registro y conserva salida y exit code', () => {
    withDir((root) => {
      const dirA = join(root, 'a')
      const dirB = join(root, 'b')
      const projA = join(dirA, 'proj')
      const projB = join(dirB, 'proj')
      mkdirSync(projA, { recursive: true })
      mkdirSync(projB, { recursive: true })

      const rA = run(installArgs(projA), dirA, isolatedEnv(dirA))
      assert.equal(rA.status, 0)
      assert.equal(existsSync(defaultRegistry(dirA)), false)
      assert.ok(existsSync(join(projA, '.ancletorc')), 'install debe completar el layout')

      const explicit = join(dirB, 'explicit.json')
      const rB = run(installArgs(projB), dirB, isolatedEnv(dirB, { ANCLETO_PROJECTS_FILE: explicit }))
      assert.equal(rB.status, 0)
      assert.equal(existsSync(explicit), true)

      assert.equal(normalizeOutput(rA.stdout, projA), normalizeOutput(rB.stdout, projB))
      assert.equal(rA.stderr, rB.stderr)
    })
  })

  it('init en tmpdir sin override no crea el registro y conserva el exit code', () => {
    withDir((dir) => {
      const proj = join(dir, 'proj')
      mkdirSync(proj, { recursive: true })
      const r = run(['init', '--agent', 'opencode'], proj, isolatedEnv(dir))
      assert.equal(r.status, 0)
      assert.equal(existsSync(defaultRegistry(dir)), false)
      assert.ok(existsSync(join(proj, '.ancletorc')), 'init debe crear .ancletorc')
    })
  })

  it('un registro preexistente conserva exactamente bytes y mtime cuando el auto-registro se omite', () => {
    withDir((dir) => {
      const proj = join(dir, 'proj')
      mkdirSync(proj, { recursive: true })
      const regFile = defaultRegistry(dir)
      seedRegistry(regFile)
      const before = fileState(regFile)

      const r = run(installArgs(proj), dir, isolatedEnv(dir))
      assert.equal(r.status, 0)
      assert.deepEqual(fileState(regFile), before)
    })
  })

  it('ANCLETO_PROJECTS_FILE explicito permite el auto-registro en tmpdir sin tocar el registro default', () => {
    withDir((dir) => {
      const proj = join(dir, 'proj')
      mkdirSync(proj, { recursive: true })
      const regFile = defaultRegistry(dir)
      seedRegistry(regFile)
      const before = fileState(regFile)
      const explicit = join(dir, 'explicit.json')

      const r = run(installArgs(proj), dir, isolatedEnv(dir, { ANCLETO_PROJECTS_FILE: explicit }))
      assert.equal(r.status, 0)
      const reg = JSON.parse(readFileSync(explicit, 'utf8'))
      expectProjectEntry(reg, proj)
      assert.deepEqual(fileState(regFile), before)

      const list = run(['projects', 'list', '--json'], dir, { ANCLETO_PROJECTS_FILE: explicit })
      assert.equal(list.status, 0)
      const listed = JSON.parse(list.stdout)
      assert.equal(resolve(listed.registry), resolve(explicit))
      assert.equal(listed.count, 1)
    })
  })

  it('projects scan explicito registra proyectos temporales en el registro default y --dry-run no escribe', () => {
    withDir((dir) => {
      const root = join(dir, 'projects-root')
      const alpha = join(root, 'alpha')
      const beta = join(root, 'beta')
      for (const proj of [alpha, beta]) {
        mkdirSync(proj, { recursive: true })
        writeFileSync(join(proj, '.ancletorc'), JSON.stringify({ agent: 'opencode', language: 'auto', profile: 'general' }, null, 2))
      }
      const regFile = defaultRegistry(dir)
      const env = isolatedEnv(dir)

      const dry = run(['projects', 'scan', root, '--dry-run', '--json'], dir, env)
      assert.equal(dry.status, 0)
      const dryJson = JSON.parse(dry.stdout)
      assert.equal(dryJson.dryRun, true)
      assert.equal(dryJson.found, 2)
      assert.equal(dryJson.added.length, 2)
      assert.equal(existsSync(regFile), false)

      const real = run(['projects', 'scan', root, '--json'], dir, env)
      assert.equal(real.status, 0)
      const realJson = JSON.parse(real.stdout)
      assert.equal(realJson.added.length, 2)
      const reg = JSON.parse(readFileSync(regFile, 'utf8'))
      assert.equal(Object.keys(reg.projects).length, 2)
      expectProjectEntry(reg, alpha)
      expectProjectEntry(reg, beta)
    })
  })

  it('un proyecto fuera de tmpdir se sigue auto-registrando', () => {
    withDir((dir) => {
      const childTmp = join(dir, 'child-tmp')
      const proj = join(dir, 'proj')
      mkdirSync(childTmp, { recursive: true })
      mkdirSync(proj, { recursive: true })
      const env = isolatedEnv(dir, { TMPDIR: childTmp, TMP: childTmp, TEMP: childTmp })

      const r = run(installArgs(proj), dir, env)
      assert.equal(r.status, 0)
      const regFile = defaultRegistry(dir)
      assert.equal(existsSync(regFile), true)
      expectProjectEntry(JSON.parse(readFileSync(regFile, 'utf8')), proj)
    })
  })

  it('una ruta hermana que solo comparte el prefijo textual de tmpdir se auto-registra', () => {
    withDir((dir) => {
      const tmpRoot = join(dir, 'tmp')
      const proj = join(dir, 'tmp-sibling', 'proj')
      mkdirSync(tmpRoot, { recursive: true })
      mkdirSync(proj, { recursive: true })
      const env = isolatedEnv(dir, { TMPDIR: tmpRoot, TMP: tmpRoot, TEMP: tmpRoot })

      const r = run(installArgs(proj), dir, env)
      assert.equal(r.status, 0)
      const regFile = defaultRegistry(dir)
      assert.equal(existsSync(regFile), true)
      expectProjectEntry(JSON.parse(readFileSync(regFile, 'utf8')), proj)
    })
  })

  it('un symlink que resuelve dentro de tmpdir se omite del auto-registro', () => {
    withDir((dir) => {
      const tmpRoot = join(dir, 'tmp')
      const realProj = join(tmpRoot, 'real-proj')
      const linkProj = join(dir, 'link-proj')
      mkdirSync(realProj, { recursive: true })
      symlinkSync(realProj, linkProj, process.platform === 'win32' ? 'junction' : 'dir')
      const env = isolatedEnv(dir, { TMPDIR: tmpRoot, TMP: tmpRoot, TEMP: tmpRoot })

      const r = run(installArgs(linkProj), dir, env)
      assert.equal(r.status, 0)
      assert.equal(existsSync(defaultRegistry(dir)), false)
      assert.ok(existsSync(join(realProj, '.ancletorc')))
    })
  })

  it('una variante de mayusculas dentro de tmpdir se omite en Windows', { skip: process.platform !== 'win32' }, () => {
    withDir((dir) => {
      const tmpRoot = join(dir, 'CaseTmp')
      const proj = join(dir, 'casetmp', 'proj')
      mkdirSync(tmpRoot, { recursive: true })
      mkdirSync(proj, { recursive: true })
      const upperTmp = tmpRoot.toUpperCase()
      const env = isolatedEnv(dir, { TMPDIR: upperTmp, TMP: upperTmp, TEMP: upperTmp })

      const r = run(installArgs(proj), dir, env)
      assert.equal(r.status, 0)
      assert.equal(existsSync(defaultRegistry(dir)), false)
    })
  })
})

describe('CLI: aislamiento del registro en tests', () => {
  it('run() sin env inyecta un registro temporal fuera de cwd y no usa el default del runner', () => {
    withDir((dir) => {
      const r = run(['projects', 'list', '--json'], dir)
      assert.equal(r.status, 0)
      const parsed = JSON.parse(r.stdout)
      assert.ok(parsed.registry, 'projects list --json debe exponer el registro resuelto')
      assert.equal(basename(parsed.registry), 'projects.json')
      assert.ok(isOutside(dir, parsed.registry), `el registro inyectado debe quedar fuera de cwd: ${parsed.registry}`)
      assert.notEqual(resolve(parsed.registry), resolve(runnerDefaultRegistry()))
    })
  })

  it('run() ignora un ANCLETO_PROJECTS_FILE del entorno del runner', () => {
    withDir((dir) => {
      const sentinel = join(dir, 'runner-sentinel.json')
      const previous = process.env.ANCLETO_PROJECTS_FILE
      process.env.ANCLETO_PROJECTS_FILE = sentinel
      try {
        const list = run(['projects', 'list', '--json'], dir)
        assert.equal(list.status, 0)
        const parsed = JSON.parse(list.stdout)
        assert.notEqual(resolve(parsed.registry), resolve(sentinel))
        assert.ok(isOutside(dir, parsed.registry))
        assert.equal(existsSync(sentinel), false)

        const proj = join(dir, 'proj')
        mkdirSync(proj, { recursive: true })
        const inst = run(installArgs(proj), dir)
        assert.equal(inst.status, 0)
        assert.equal(existsSync(sentinel), false)
      } finally {
        if (previous === undefined) delete process.env.ANCLETO_PROJECTS_FILE
        else process.env.ANCLETO_PROJECTS_FILE = previous
      }
    })
  })

  it('run() preserva un ANCLETO_PROJECTS_FILE explicito del test', () => {
    withDir((dir) => {
      const explicit = join(dir, 'explicit-registry.json')
      const sentinel = join(dir, 'runner-sentinel.json')
      const previous = process.env.ANCLETO_PROJECTS_FILE
      process.env.ANCLETO_PROJECTS_FILE = sentinel
      try {
        const r = run(['projects', 'list', '--json'], dir, { ANCLETO_PROJECTS_FILE: explicit })
        assert.equal(r.status, 0)
        const parsed = JSON.parse(r.stdout)
        assert.equal(resolve(parsed.registry), resolve(explicit))
        assert.equal(existsSync(sentinel), false)
      } finally {
        if (previous === undefined) delete process.env.ANCLETO_PROJECTS_FILE
        else process.env.ANCLETO_PROJECTS_FILE = previous
      }
    })
  })

  it('una invocacion directa con spawnSync + runEnv queda aislada', () => {
    withDir((dir) => {
      const proj = join(dir, 'proj')
      mkdirSync(proj, { recursive: true })
      const inst = spawnSync(process.execPath, [CLI, ...installArgs(proj)], {
        cwd: dir,
        encoding: 'utf8',
        env: runEnv(),
        windowsHide: true
      })
      assert.equal(inst.status, 0)

      const list = spawnSync(process.execPath, [CLI, 'projects', 'list', '--json'], {
        cwd: dir,
        encoding: 'utf8',
        env: runEnv(),
        windowsHide: true
      })
      assert.equal(list.status, 0)
      const parsed = JSON.parse(list.stdout)
      assert.equal(basename(parsed.registry), 'projects.json')
      assert.ok(isOutside(dir, parsed.registry))
    })
  })
})
