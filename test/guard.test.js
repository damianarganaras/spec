import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  GUARD_RULES,
  parseProjectCommands,
  evaluateDeclarativeValidation,
  evaluateCommitScope,
  evaluateDestructive,
  evaluateArtifacts,
  evaluateSeedFreshness,
  evaluateGuard,
  isClosingOperation
} from '../src/core/guard.js'
import { isSeedGateBlocking } from '../src/core/discovery-freshness.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

const PRODUCT_OK = `# Producto

## Project Commands

- **Lint**: \`npm run lint\` (\`eslint src/\`; flat config \`eslint.config.js\`).
- **Tests**: \`npm test\` (\`node --test "test/*.test.js"\`).
- **Format**: not-configured.
- **Typecheck**: not-configured.

## Otra seccion
`

const SPEC_OK = `# Spec delta

## ADDED Requirements

### Requirement: Algo determinista

El sistema SHALL evaluar.

#### Scenario: Caso feliz

- **WHEN** se invoca
- **THEN** responde
- **AND** registra
`

describe('guard core — arquitectura determinista', () => {
  it('el CLI reutiliza flagValue y el dispatch delega sin duplicar reglas', () => {
    const cmd = readFileSync(join(ROOT, 'src', 'cli', 'commands', 'guard.js'), 'utf8')
    const index = readFileSync(join(ROOT, 'src', 'cli', 'index.js'), 'utf8')
    assert.match(cmd, /import\s*\{[^}]*\bflagValue\b[^}]*\}\s*from\s*'\.\.\/lib\/flags\.js'/)
    assert.match(index, /import\s*\{[^}]*\bguardCmd\b[^}]*\}\s*from\s*'\.\/commands\/guard\.js'/)
    assert.match(index, /case 'guard':\s*\n\s*await guardCmd\(rest\)/)
    assert.doesNotMatch(index, /evaluateGuard|parseProjectCommands/)
  })

  it('no importa nada ni accede a I/O', () => {
    const src = readFileSync(join(ROOT, 'src', 'core', 'guard.js'), 'utf8')
    assert.doesNotMatch(src, /^\s*import\s/m, 'guard.js no debe importar modulos externos')
    assert.doesNotMatch(src, /^\s*export\s+\*?\s*from\s/m, 'guard.js no debe reexportar modulos externos')
    assert.doesNotMatch(src, /node:fs|node:child_process|node:http|fetch\(/)
  })

  it('evaluateGuard devuelve las 5 reglas en orden fijo y es determinista', () => {
    const input = {
      productText: PRODUCT_OK,
      command: 'git push origin main',
      branch: 'main',
      files: ['src/a.js', 'secrets/key.pem'],
      allowedFiles: ['src/**'],
      artifacts: [{ path: 'aspec/specs/x/spec.md', content: SPEC_OK }],
      language: 'auto',
      seed: { state: 'READY', impact: 'none' }
    }
    const snapshot = JSON.stringify(input)
    const a = evaluateGuard(input)
    const b = evaluateGuard(input)
    assert.deepEqual(a, b)
    assert.deepEqual(a.rules.map((r) => r.rule), GUARD_RULES)
    assert.equal(a.status, 'block')
    assert.equal(JSON.stringify(input), snapshot, 'no muta la entrada')
  })
})

describe('guard core — regla 1: validaciones declarativas', () => {
  it('parsea ## Project Commands y reporta checks declarados', () => {
    const parsed = parseProjectCommands(PRODUCT_OK)
    assert.deepEqual(parsed.map((e) => e.key), ['lint', 'tests', 'format', 'typecheck'])
    assert.equal(parsed[0].commands[0], 'npm run lint')
    assert.equal(parsed[2].omitted, true)
  })

  it('pasa cuando los checks configurados existen y respeta no-configurados', () => {
    const r = evaluateDeclarativeValidation({ productText: PRODUCT_OK, configuredChecks: ['lint', 'tests'] })
    assert.equal(r.status, 'pass')
    assert.ok(r.findings.some((f) => f.code === 'validation-declared' && f.message.includes('Lint')))
    assert.ok(r.findings.some((f) => f.code === 'validation-declared-omitted' && f.message.includes('Format')))
  })

  it('bloquea check configurado ausente con motivo explicito', () => {
    const r = evaluateDeclarativeValidation({ productText: PRODUCT_OK, configuredChecks: ['lint', 'deploy'] })
    assert.equal(r.status, 'block')
    assert.ok(r.findings.some((f) => f.level === 'block' && /check configurado ausente: deploy/.test(f.message)))
  })

  it('bloquea bypass silencioso de validacion', () => {
    const r = evaluateDeclarativeValidation({ productText: PRODUCT_OK, bypass: ['--no-verify'] })
    assert.equal(r.status, 'block')
    assert.ok(r.findings.some((f) => f.code === 'bypass-not-declared' && f.message.includes('--no-verify')))
  })

  it('sin comandos declarados registra la omision y no inventa comandos', () => {
    const r = evaluateDeclarativeValidation({ productText: '# Proyecto sin seccion\n' })
    assert.equal(r.status, 'pass')
    assert.ok(r.findings.some((f) => f.code === 'validation-omitted' && /no se inventa/.test(f.message)))
  })
})

describe('guard core — regla 2: commit acotado / no-push / ramas / file-set', () => {
  it('bloquea git push por comando y por accion', () => {
    assert.equal(evaluateCommitScope({ command: 'git push origin feat/x' }).status, 'block')
    assert.equal(evaluateCommitScope({ action: 'push' }).status, 'block')
  })

  it('bloquea commit sobre main y master', () => {
    const main = evaluateCommitScope({ action: 'commit', branch: 'main' })
    const master = evaluateCommitScope({ action: 'commit', branch: 'master' })
    assert.equal(main.status, 'block')
    assert.equal(master.status, 'block')
    assert.ok(main.findings.some((f) => f.code === 'protected-branch'))
  })

  it('bloquea commit si la rama no se puede determinar', () => {
    const r = evaluateCommitScope({ action: 'commit' })
    assert.equal(r.status, 'block')
    assert.ok(r.findings.some((f) => f.code === 'branch-unknown' && f.level === 'block'))
  })

  it('bloquea archivos fuera del file-set permitido', () => {
    const r = evaluateCommitScope({
      action: 'commit',
      branch: 'feat/x',
      files: ['src/a.js', 'docs/otro.md'],
      allowedFiles: ['src/**']
    })
    assert.equal(r.status, 'block')
    assert.ok(r.findings.some((f) => f.code === 'file-set-outside' && f.message.includes('docs/otro.md')))
  })

  it('pasa commit en rama no protegida con archivos dentro del file-set', () => {
    const r = evaluateCommitScope({
      action: 'commit',
      branch: 'feat/x',
      files: ['src/core/guard.js', 'test/guard.test.js'],
      allowedFiles: ['src/**', 'test/**']
    })
    assert.equal(r.status, 'pass')
  })
})

describe('guard core — regla 3: destructivos y borrado protegido', () => {
  it('bloquea rm -rf, git reset --hard y git clean -fd', () => {
    for (const command of ['rm -rf tmp/build', 'git reset --hard HEAD~1', 'git clean -fd']) {
      const r = evaluateDestructive({ command })
      assert.equal(r.status, 'block', command)
      assert.ok(r.findings.some((f) => f.code === 'destructive-command'), command)
    }
  })

  it('detecta flags destructivos sin distinguir mayusculas', () => {
    for (const command of ['rm -Rf tmp/build', 'rm -RF tmp/build', 'git clean -Fd', 'git reset --HARD']) {
      const r = evaluateDestructive({ command })
      assert.equal(r.status, 'block', command)
      assert.ok(r.findings.some((f) => f.code === 'destructive-command'), command)
    }
  })

  it('bloquea borrado de specs canonicas o archivos protegidos', () => {
    const byPath = evaluateDestructive({ deletePaths: ['aspec/specs/guard/spec.md', 'tmp/ok.txt'] })
    const byCommand = evaluateDestructive({ command: 'rm aspec/specs/guard/spec.md' })
    assert.equal(byPath.status, 'block')
    assert.ok(byPath.findings.some((f) => f.code === 'protected-delete'))
    assert.equal(byCommand.status, 'block')
    assert.ok(byCommand.findings.some((f) => f.code === 'protected-delete'))
  })

  it('pasa comando no destructivo sobre archivo no protegido', () => {
    const r = evaluateDestructive({ command: 'rm tmp/build.log', deletePaths: ['tmp/build.log'] })
    assert.equal(r.status, 'pass')
  })
})

describe('guard core — regla 4: idioma y keywords de artifacts', () => {
  it('pasa artifacts SDD con keywords canonicos e idioma consistente', () => {
    const r = evaluateArtifacts({
      artifacts: [
        { path: 'aspec/changes/x/proposal.md', content: 'El cambio propone una regla determinista que debe ejecutarse y validarse con cada caso.' },
        { path: 'aspec/changes/x/specs/guard/spec.md', content: SPEC_OK }
      ],
      language: 'es'
    })
    assert.equal(r.status, 'pass')
  })

  it('bloquea keywords canonicos faltantes con el archivo afectado', () => {
    const r = evaluateArtifacts({
      artifacts: [{ path: 'aspec/changes/x/specs/guard/spec.md', content: '### Requirement: X\n\nSHALL algo\n\n#### Scenario: Y\n- **WHEN** algo\n' }],
      language: 'auto'
    })
    assert.equal(r.status, 'block')
    assert.ok(r.findings.some((f) => f.code === 'missing-keyword' && f.file === 'aspec/changes/x/specs/guard/spec.md' && f.message.includes('**THEN**')))
  })

  it('bloquea sinonimos traducidos de Requirement/Scenario/WHEN/THEN/SHALL', () => {
    const r = evaluateArtifacts({
      artifacts: [{ path: 'aspec/changes/x/specs/guard/spec.md', content: '# Spec\n\n### Requisito: X\n\n#### Escenario: Y\n- **CUANDO** algo\n- **ENTONCES** algo\n' }],
      language: 'auto'
    })
    assert.equal(r.status, 'block')
    assert.ok(r.findings.some((f) => f.code === 'translated-keyword' && f.file.includes('spec.md')))
  })

  it('bloquea delta sin encabezado canonico de seccion aunque tenga keywords validos', () => {
    const r = evaluateArtifacts({
      artifacts: [{
        path: 'aspec/changes/x/specs/guard/spec.md',
        content: '# Delta\n\n### Requirement: X\n\nEl sistema SHALL hacer.\n\n#### Scenario: Y\n- **WHEN** a\n- **THEN** b\n'
      }],
      language: 'auto'
    })
    assert.equal(r.status, 'block')
    assert.ok(r.findings.some((f) => f.code === 'missing-keyword' && f.file === 'aspec/changes/x/specs/guard/spec.md' && f.message.includes('ADDED/MODIFIED/REMOVED/RENAMED Requirements')))
  })

  it('bloquea encabezado traducido sin dos puntos', () => {
    const r = evaluateArtifacts({
      artifacts: [{
        path: 'aspec/changes/x/specs/guard/spec.md',
        content: '# Delta\n\n## Requisitos agregados\n\n### Requirement: X\n\nEl sistema SHALL hacer.\n\n#### Scenario: Y\n- **WHEN** a\n- **THEN** b\n'
      }],
      language: 'auto'
    })
    assert.equal(r.status, 'block')
    assert.ok(r.findings.some((f) => f.code === 'translated-keyword' && f.file === 'aspec/changes/x/specs/guard/spec.md'))
  })

  it('pasa delta valido con encabezado canonico', () => {
    const r = evaluateArtifacts({
      artifacts: [{ path: 'aspec/changes/x/specs/guard/spec.md', content: SPEC_OK }],
      language: 'auto'
    })
    assert.equal(r.status, 'pass')
  })

  it('no marca heading de prosa en espanol (Requisitos) en proposal como traducido', () => {
    const r = evaluateArtifacts({
      artifacts: [{
        path: 'aspec/changes/x/proposal.md',
        content: '# Proposal\n\n## Requisitos\n\nEl cambio agrega una regla determinista.\n'
      }],
      language: 'auto'
    })
    assert.equal(r.status, 'pass')
    assert.equal(r.findings.some((f) => f.code === 'translated-keyword'), false)
  })

  it('no exige encabezado de delta a specs no-delta', () => {
    const r = evaluateArtifacts({
      artifacts: [{
        path: 'aspec/specs/guard/spec.md',
        content: '# Guard\n\n### Requirement: X\n\nEl sistema SHALL hacer.\n\n#### Scenario: Y\n- **WHEN** a\n- **THEN** b\n'
      }],
      language: 'auto'
    })
    assert.equal(r.status, 'pass')
  })

  it('bloquea idioma inconsistente respecto de .ancletorc', () => {
    const englishProse = 'The change must add the guard rule and should validate that this artifact is not written in the configured language because it needs to block.'
    const r = evaluateArtifacts({
      artifacts: [{ path: 'aspec/changes/x/proposal.md', content: englishProse }],
      language: 'es'
    })
    assert.equal(r.status, 'block')
    assert.ok(r.findings.some((f) => f.code === 'language-mismatch'))
  })
})

describe('guard core — regla 5: frescura del seed', () => {
  it('permite READY y STALE minor', () => {
    assert.equal(evaluateSeedFreshness({ state: 'READY', impact: 'none' }).status, 'pass')
    assert.equal(evaluateSeedFreshness({ state: 'STALE', impact: 'minor' }).status, 'pass')
  })

  it('bloquea MISSING y STALE material solo en cierre o --gate; en desarrollo no bloquea', () => {
    const missingDev = evaluateSeedFreshness({ state: 'MISSING', impact: 'none' })
    assert.equal(missingDev.status, 'pass')
    assert.ok(missingDev.findings.some((f) => f.code === 'seed-missing' && f.level === 'info'))
    const missingGate = evaluateSeedFreshness({ state: 'MISSING', impact: 'none', gate: true })
    assert.equal(missingGate.status, 'block')
    assert.ok(missingGate.findings.some((f) => f.code === 'seed-missing' && f.level === 'block'))
    const missingDevCommit = evaluateSeedFreshness({ state: 'MISSING', impact: 'none', command: 'git commit -m demo' })
    assert.equal(missingDevCommit.status, 'pass')
    assert.ok(missingDevCommit.findings.some((f) => f.level === 'info'))
    const missingClose = evaluateSeedFreshness({ state: 'MISSING', impact: 'none', command: 'git push origin main' })
    assert.equal(missingClose.status, 'block')
    assert.ok(missingClose.findings.some((f) => f.code === 'seed-missing' && f.level === 'block'))
    const stale = evaluateSeedFreshness({ state: 'STALE', impact: 'material', command: 'ancleto archive demo' })
    assert.equal(stale.status, 'block')
    assert.ok(stale.findings.some((f) => f.code === 'seed-stale-material' && f.level === 'block'))
    const staleDev = evaluateSeedFreshness({ state: 'STALE', impact: 'material', command: 'npm test' })
    assert.equal(staleDev.status, 'pass')
    assert.ok(staleDev.findings.some((f) => f.code === 'seed-stale-material' && f.level === 'info'))
  })

  it('bloquea STALE con impact none o invalido en cierre/gate y lo reporta no bloqueante en desarrollo', () => {
    for (const impact of ['none', 'desconocido', '']) {
      const dev = evaluateSeedFreshness({ state: 'STALE', impact })
      assert.equal(dev.status, 'pass', impact)
      assert.ok(dev.findings.some((f) => f.code === 'seed-unverified' && f.level === 'info'), impact)
      const gate = evaluateSeedFreshness({ state: 'STALE', impact, gate: true })
      assert.equal(gate.status, 'block', impact)
      assert.ok(gate.findings.some((f) => f.code === 'seed-unverified' && f.level === 'block'), impact)
    }
  })

  it('no bloquea estado no verificable en desarrollo y si lo bloquea con --gate', () => {
    assert.equal(evaluateSeedFreshness({ state: 'UNVERIFIED', impact: 'none' }).status, 'pass')
    assert.equal(evaluateSeedFreshness({ state: 'UNVERIFIED', impact: 'none', gate: true }).status, 'block')
  })

  it('clasifica solo operaciones de release/archivo como closing; commit y tag son desarrollo', () => {
    assert.equal(isClosingOperation('git commit -m x'), false)
    assert.equal(isClosingOperation('git tag v1'), false)
    assert.equal(isClosingOperation('', 'commit'), false)
    assert.equal(isClosingOperation('', 'tag'), false)
    assert.equal(isClosingOperation('git push origin main'), true)
    assert.equal(isClosingOperation('npm publish'), true)
    assert.equal(isClosingOperation('ancleto archive demo'), true)
    assert.equal(isClosingOperation('ancleto state transition archive'), true)
    assert.equal(isClosingOperation('', 'push'), true)
    assert.equal(isClosingOperation('', 'publish'), true)
    assert.equal(isClosingOperation('', 'archive'), true)
    for (const command of ['node --version', 'npm test', 'npm run lint', 'git status --short', 'git commit -m x', 'git tag v1', 'ancleto discovery --check', 'ancleto state next']) {
      assert.equal(isClosingOperation(command), false, command)
    }
  })

  it('clasifica closing respetando comillas y segmentos encadenados', () => {
    for (const command of [
      'git commit -m "ancleto archive x"',
      'git tag -a v1 -m "npm publish"',
      'git commit -m "git push"',
      'git -c user.name=x commit -m "npm publish"'
    ]) {
      assert.equal(isClosingOperation(command), false, command)
      const dev = evaluateSeedFreshness({ state: 'STALE', impact: 'material', command })
      assert.equal(dev.status, 'pass', command)
      assert.ok(dev.findings.some((f) => f.level === 'info'), command)
    }
    for (const command of [
      'git commit -m x && git push',
      'git status; npm publish',
      'sh -c "git push"',
      'git commit -m x\ngit push'
    ]) {
      assert.equal(isClosingOperation(command), true, command)
      const blocked = evaluateSeedFreshness({ state: 'MISSING', impact: 'none', command })
      assert.equal(blocked.status, 'block', command)
      assert.ok(blocked.findings.some((f) => f.level === 'block'), command)
    }
  })

  it('predicado compartido del gate de discovery conserva su contrato', () => {
    assert.equal(isSeedGateBlocking('MISSING', 'none'), true)
    assert.equal(isSeedGateBlocking('STALE', 'material'), true)
    assert.equal(isSeedGateBlocking('READY', 'none'), false)
    assert.equal(isSeedGateBlocking('STALE', 'minor'), false)
    assert.equal(isSeedGateBlocking('STALE', 'none'), false)
    assert.equal(isSeedGateBlocking('PARTIAL', 'none'), false)
  })
})
