import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, isAbsolute, join, relative, sep } from 'node:path'
import {
  hasExplicitProjectsFile,
  isWithinTmpdir,
  shouldAutoRegisterProject
} from '../src/core/projects-registry.js'
import { runEnv } from './support/cli.js'

function withTempRoot(fn) {
  const root = mkdtempSync(join(tmpdir(), 'ancleto-projects-registry-'))
  try {
    return fn(root)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

function isOutside(parent, target) {
  const rel = relative(parent, target)
  return rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)
}

describe('projects-registry: isWithinTmpdir', () => {
  it('tmpdir exacto, descendiente directo y anidado quedan dentro', () => {
    withTempRoot((root) => {
      const nested = join(root, 'a', 'b')
      mkdirSync(nested, { recursive: true })
      assert.equal(isWithinTmpdir(tmpdir()), true)
      assert.equal(isWithinTmpdir(root), true)
      assert.equal(isWithinTmpdir(join(root, 'proj')), true)
      assert.equal(isWithinTmpdir(nested), true)
    })
  })

  it('ruta fuera y ruta hermana con prefijo textual quedan fuera', () => {
    withTempRoot((root) => {
      const tmpRoot = join(root, 'tmp')
      const sibling = join(root, 'tmp-sibling', 'proj')
      const other = join(root, 'other')
      mkdirSync(tmpRoot, { recursive: true })
      mkdirSync(sibling, { recursive: true })
      mkdirSync(other, { recursive: true })
      assert.equal(isWithinTmpdir(tmpRoot, { tmpdirPath: tmpRoot }), true)
      assert.equal(isWithinTmpdir(sibling, { tmpdirPath: tmpRoot }), false)
      assert.equal(isWithinTmpdir(other, { tmpdirPath: tmpRoot }), false)
    })
  })

  it('un symlink/junction que resuelve dentro de tmpdir se trata como temporal', () => {
    withTempRoot((root) => {
      const tmpRoot = join(root, 'tmp')
      const realProj = join(tmpRoot, 'real-proj')
      const link = join(root, 'link-proj')
      mkdirSync(realProj, { recursive: true })
      symlinkSync(realProj, link, process.platform === 'win32' ? 'junction' : 'dir')
      assert.equal(realpathSync(link), realpathSync(realProj))
      assert.equal(isWithinTmpdir(link, { tmpdirPath: tmpRoot }), true)
    })
  })

  it('compara case-insensitive por segmento en Windows y respeta mayusculas en POSIX', () => {
    const winTmp = 'C:\\Ancleto\\TmpCase'
    assert.equal(isWithinTmpdir('c:\\ancleto\\tmpcase\\proj', { tmpdirPath: winTmp, platform: 'win32' }), true)
    assert.equal(isWithinTmpdir(winTmp, { tmpdirPath: winTmp.toLowerCase(), platform: 'win32' }), true)
    assert.equal(isWithinTmpdir('c:\\ancleto\\tmpcase-sibling\\proj', { tmpdirPath: winTmp, platform: 'win32' }), false)
    assert.equal(isWithinTmpdir('/tmp/Ancleto', { tmpdirPath: '/tmp/ancleto', platform: 'posix' }), false)
    assert.equal(isWithinTmpdir('/tmp/ancleto/sub', { tmpdirPath: '/tmp/ancleto', platform: 'posix' }), true)
  })
})

describe('projects-registry: hasExplicitProjectsFile', () => {
  it('solo es verdadero cuando esta definida y no vacia', () => {
    assert.equal(hasExplicitProjectsFile({ ANCLETO_PROJECTS_FILE: 'C:/reg.json' }), true)
    assert.equal(hasExplicitProjectsFile({ ANCLETO_PROJECTS_FILE: '' }), false)
    assert.equal(hasExplicitProjectsFile({ ANCLETO_PROJECTS_FILE: '   ' }), false)
    assert.equal(hasExplicitProjectsFile({ ANCLETO_PROJECTS_FILE: '\t\n' }), false)
    assert.equal(hasExplicitProjectsFile({ ANCLETO_PROJECTS_FILE: null }), false)
    assert.equal(hasExplicitProjectsFile({ ANCLETO_PROJECTS_FILE: undefined }), false)
    assert.equal(hasExplicitProjectsFile({}), false)
  })
})

describe('projects-registry: shouldAutoRegisterProject', () => {
  it('omite proyectos dentro de tmpdir sin override', () => {
    withTempRoot((root) => {
      const proj = join(root, 'proj')
      mkdirSync(proj, { recursive: true })
      assert.equal(shouldAutoRegisterProject(proj, { env: {}, tmpdirPath: tmpdir() }), false)
      assert.equal(shouldAutoRegisterProject(proj, { env: { ANCLETO_PROJECTS_FILE: '' }, tmpdirPath: tmpdir() }), false)
    })
  })

  it('permite el auto-registro en tmpdir con ANCLETO_PROJECTS_FILE no vacio', () => {
    withTempRoot((root) => {
      const proj = join(root, 'proj')
      mkdirSync(proj, { recursive: true })
      assert.equal(
        shouldAutoRegisterProject(proj, {
          env: { ANCLETO_PROJECTS_FILE: join(root, 'registry.json') },
          tmpdirPath: tmpdir()
        }),
        true
      )
    })
  })

  it('permite el registro explicito (projects scan) aunque este dentro de tmpdir', () => {
    withTempRoot((root) => {
      const proj = join(root, 'proj')
      mkdirSync(proj, { recursive: true })
      assert.equal(shouldAutoRegisterProject(proj, { env: {}, explicit: true, tmpdirPath: tmpdir() }), true)
    })
  })

  it('auto-registra proyectos fuera de tmpdir', () => {
    withTempRoot((root) => {
      const tmpRoot = join(root, 'tmp')
      const proj = join(root, 'proj')
      mkdirSync(tmpRoot, { recursive: true })
      mkdirSync(proj, { recursive: true })
      assert.equal(shouldAutoRegisterProject(proj, { env: {}, tmpdirPath: tmpRoot }), true)
    })
  })
})

describe('test/support/cli.js runEnv (aislamiento del registro)', () => {
  it('sin ANCLETO_PROJECTS_FILE inyecta un temporal fuera de cwd e ignora el del runner', () => {
    const cwd = join(tmpdir(), 'ancleto-cwd-sample')
    const sentinel = join(cwd, 'runner-sentinel.json')
    const env = runEnv({}, { PATH: 'x', ANCLETO_PROJECTS_FILE: sentinel, ancleto_projects_file: sentinel })
    const keys = Object.keys(env).filter((k) => k.toUpperCase() === 'ANCLETO_PROJECTS_FILE')
    assert.equal(keys.length, 1)
    assert.equal(basename(env.ANCLETO_PROJECTS_FILE), 'projects.json')
    assert.notEqual(env.ANCLETO_PROJECTS_FILE, sentinel)
    assert.equal(Object.values(env).includes(sentinel), false)
    assert.ok(isOutside(cwd, env.ANCLETO_PROJECTS_FILE), `debe quedar fuera de cwd: ${env.ANCLETO_PROJECTS_FILE}`)
  })

  it('un ANCLETO_PROJECTS_FILE explicito del test prevalece sobre el del runner', () => {
    const explicit = join(tmpdir(), 'ancleto-explicit-test.json')
    const sentinel = join(tmpdir(), 'ancleto-runner-sentinel.json')
    const env = runEnv({ ANCLETO_PROJECTS_FILE: explicit }, { ANCLETO_PROJECTS_FILE: sentinel })
    assert.equal(env.ANCLETO_PROJECTS_FILE, explicit)
    assert.equal(Object.values(env).includes(sentinel), false)
  })

  it('ANCLETO_PROJECTS_FILE vacio o whitespace inyecta el temporal aislado', () => {
    const cwd = join(tmpdir(), 'ancleto-cwd-sample')
    const sentinel = join(cwd, 'runner-sentinel.json')
    for (const value of ['', '   ', '\t\n']) {
      const env = runEnv({ ANCLETO_PROJECTS_FILE: value }, { ANCLETO_PROJECTS_FILE: sentinel })
      const keys = Object.keys(env).filter((k) => k.toUpperCase() === 'ANCLETO_PROJECTS_FILE')
      assert.equal(keys.length, 1)
      assert.equal(basename(env.ANCLETO_PROJECTS_FILE), 'projects.json')
      assert.notEqual(env.ANCLETO_PROJECTS_FILE.trim(), '')
      assert.notEqual(env.ANCLETO_PROJECTS_FILE, sentinel)
      assert.equal(Object.values(env).includes(sentinel), false)
      assert.ok(isOutside(cwd, env.ANCLETO_PROJECTS_FILE), `debe quedar fuera de cwd: ${env.ANCLETO_PROJECTS_FILE}`)
    }
  })

  it('null o undefined explicitos eliminan la variable para simular ausencia', () => {
    const sentinel = join(tmpdir(), 'ancleto-runner-sentinel.json')
    for (const value of [null, undefined]) {
      const env = runEnv({ ANCLETO_PROJECTS_FILE: value }, { ANCLETO_PROJECTS_FILE: sentinel })
      assert.equal(Object.keys(env).some((k) => k.toUpperCase() === 'ANCLETO_PROJECTS_FILE'), false)
      assert.equal(Object.values(env).includes(sentinel), false)
    }
  })

  it('conserva el resto del entorno del test y del runner', () => {
    const env = runEnv({ FOO: '1' }, { BAR: '2', ANCLETO_PROJECTS_FILE: 'runner.json' })
    assert.equal(env.FOO, '1')
    assert.equal(env.BAR, '2')
  })
})
