import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { createHash } from 'node:crypto'
import { run, withDir, snapshotTree } from './support/cli.js'

const DOCS = ['index.md', 'overview.md', 'setup.md', 'inventory.md', 'integrations.md', 'decisions.md', 'unknowns.md', 'units/_map.md']

const PRODUCT = `# Producto

## Project Commands

- **Lint**: \`npm run lint\` (\`eslint src/\`).
- **Tests**: \`npm test\` (\`node --test "test/*.test.js"\`).
- **Format**: not-configured.
- **Typecheck**: not-configured.
`

const PROPOSAL = `# Proposal: cambio de prueba

El cambio agrega una regla determinista que debe validarse en cada caso de prueba.
`

const SPEC = `# Spec delta

## ADDED Requirements

### Requirement: Regla determinista de prueba

El guard SHALL evaluar la regla.

#### Scenario: Caso feliz

- **WHEN** se ejecuta el guard
- **THEN** reporta el resultado
- **AND** no escribe archivos
`

function seedFixture(dir) {
  const files = {
    'PRODUCT.md': PRODUCT,
    'aspec/changes/demo/proposal.md': PROPOSAL,
    'aspec/changes/demo/specs/demo/spec.md': SPEC,
    'src/app.js': 'console.log(1)\n'
  }
  const docsDir = join(dir, 'docs', 'technical-discovery')
  mkdirSync(join(docsDir, 'units'), { recursive: true })
  for (const d of DOCS) writeFileSync(join(docsDir, d), '# doc\n')
  for (const [rel, content] of Object.entries(files)) {
    const p = join(dir, rel)
    mkdirSync(dirname(p), { recursive: true })
    writeFileSync(p, content)
  }
  writeFileSync(join(dir, '.ancletorc'), JSON.stringify({
    schemaVersion: 1,
    language: 'auto',
    discovery: { outputDir: 'docs/technical-discovery', exclude: [] }
  }, null, 2))
  const sources = ['.ancletorc', ...Object.keys(files)].sort()
  const h = createHash('sha256')
  const fileHashes = {}
  for (const rel of sources) {
    const content = readFileSync(join(dir, rel))
    fileHashes[rel] = createHash('sha256').update(content).digest('hex').slice(0, 16)
    h.update(rel)
    h.update('\0')
    h.update(String(content.length))
    h.update('\0')
    h.update(content)
    h.update('\n')
  }
  writeFileSync(join(docsDir, '.discovery-state.json'), JSON.stringify({
    version: 1,
    generatedAt: new Date().toISOString(),
    sources,
    fileHashes,
    hash: h.digest('hex'),
    packTokens: 1
  }, null, 2))
}

const PASS_ARGS = ['guard', '--json', '--branch', 'feat/demo', '--change', 'demo', '--command', 'echo ok']

function writeWorktreeGit(dir, branch) {
  const gitDir = join(dir, 'src', '.git-worktree')
  mkdirSync(gitDir, { recursive: true })
  writeFileSync(join(gitDir, 'HEAD'), branch
    ? `ref: refs/heads/${branch}\n`
    : '0123456789abcdef0123456789abcdef01234567\n')
  writeFileSync(join(dir, '.git'), 'gitdir: src/.git-worktree\n')
}

describe('CLI guard — contrato JSON y exit codes', () => {
  it('--json es parseable con status global y detalle por las 5 reglas', () => {
    withDir((dir) => {
      seedFixture(dir)
      const before = snapshotTree(dir)
      const r = run(PASS_ARGS, dir)
      assert.equal(r.status, 0, r.stderr)
      assert.deepEqual(snapshotTree(dir), before, 'guard no debe escribir archivos')
      const report = JSON.parse(r.stdout)
      assert.equal(report.version, 1)
      assert.equal(report.status, 'pass')
      assert.equal(report.rules.length, 5)
      assert.deepEqual(report.rules.map((x) => x.rule), [
        'declarative-validation',
        'commit-scope',
        'no-delete',
        'artifacts-language-keywords',
        'seed-freshness'
      ])
    })
  })

  it('dos ejecuciones sobre la misma entrada producen el mismo stdout y exit code', () => {
    withDir((dir) => {
      seedFixture(dir)
      const a = run(PASS_ARGS, dir)
      const b = run(PASS_ARGS, dir)
      assert.equal(a.status, b.status)
      assert.equal(a.stdout, b.stdout)
    })
  })

  it('exit code no-cero y regla bloqueante deterministas ante git push', () => {
    withDir((dir) => {
      seedFixture(dir)
      const args = ['guard', '--json', '--branch', 'feat/demo', '--command', 'git push origin feat/demo']
      const a = run(args, dir)
      const b = run(args, dir)
      assert.notEqual(a.status, 0)
      assert.equal(a.status, b.status)
      assert.equal(a.stdout, b.stdout)
      const report = JSON.parse(a.stdout)
      assert.equal(report.status, 'block')
      assert.equal(report.rules.find((x) => x.rule === 'commit-scope').status, 'block')
    })
  })

  it('seed MISSING no bloquea en desarrollo y bloquea con --gate o comando de cierre', () => {
    withDir((dir) => {
      const dev = run(['guard', '--json', '--branch', 'feat/demo'], dir)
      assert.equal(dev.status, 0, dev.stdout)
      const devReport = JSON.parse(dev.stdout)
      assert.equal(devReport.rules.find((x) => x.rule === 'seed-freshness').status, 'pass')

      const gate = run(['guard', '--json', '--branch', 'feat/demo', '--gate'], dir)
      assert.notEqual(gate.status, 0)
      const gateReport = JSON.parse(gate.stdout)
      const gateRule = gateReport.rules.find((x) => x.rule === 'seed-freshness')
      assert.equal(gateRule.status, 'block')
      assert.ok(gateRule.findings.some((f) => f.code === 'seed-missing'))

      const closing = run(['guard', '--json', '--branch', 'feat/demo', '--command', 'git push origin feat/demo'], dir)
      assert.notEqual(closing.status, 0)
      const closingReport = JSON.parse(closing.stdout)
      const closingRule = closingReport.rules.find((x) => x.rule === 'seed-freshness')
      assert.equal(closingRule.status, 'block')
      assert.ok(closingRule.findings.some((f) => f.code === 'seed-missing'))

      const devCommit = run(['guard', '--json', '--branch', 'feat/demo', '--command', 'git commit -m demo'], dir)
      assert.equal(devCommit.status, 0, devCommit.stdout + devCommit.stderr)
      const devCommitReport = JSON.parse(devCommit.stdout)
      assert.equal(devCommitReport.rules.find((x) => x.rule === 'seed-freshness').status, 'pass')
    })
  })

  it('un comando de otro ejecutable con texto archive/push/publish no infiere cierre ni bloquea el gate de seed', () => {
    withDir((dir) => {
      for (const command of [
        "orca orchestration send --body 'no ejecutar ancleto archive todavia'",
        "orca orchestration send --body 'git push'",
        "orca orchestration send --body 'npm publish'",
        'echo "npm publish"',
        'echo "git push"',
        'echo ancleto archive demo',
        "orca orchestration send --body 'git.exe push'",
        "orca orchestration send --body 'npm.cmd publish'",
        "orca orchestration send --body 'ancleto.cmd archive slug'"
      ]) {
        const r = run(['guard', '--json', '--branch', 'feat/demo', '--command', command], dir)
        assert.equal(r.status, 0, `${command}\n${r.stdout}\n${r.stderr}`)
        const report = JSON.parse(r.stdout)
        assert.equal(report.rules.find((x) => x.rule === 'seed-freshness').status, 'pass', command)
      }
      // Controles positivos: comandos reales de cierre siguen inferidos y bloqueando.
      for (const command of [
        'ancleto archive demo',
        'ancleto.cmd archive demo',
        'git push origin feat/demo',
        'git.exe push origin feat/demo',
        'GIT.EXE push origin feat/demo',
        'npm publish',
        'npm.cmd publish'
      ]) {
        const real = run(['guard', '--json', '--branch', 'feat/demo', '--command', command], dir)
        assert.notEqual(real.status, 0, `${command}\n${real.stdout}`)
        const realReport = JSON.parse(real.stdout)
        assert.equal(realReport.rules.find((x) => x.rule === 'seed-freshness').status, 'block', command)
      }
      // git commit sigue siendo desarrollo: no bloquea el gate de seed por cierre.
      const commit = run(['guard', '--json', '--branch', 'feat/demo', '--command', 'git commit -m demo'], dir)
      assert.equal(commit.status, 0, commit.stdout)
      assert.equal(JSON.parse(commit.stdout).rules.find((x) => x.rule === 'seed-freshness').status, 'pass')
    })
  })

  it('reporte legible sin --json muestra estado por regla', () => {
    withDir((dir) => {
      seedFixture(dir)
      const r = run(['guard', '--branch', 'feat/demo', '--change', 'demo'], dir)
      assert.equal(r.status, 0, r.stderr)
      assert.match(r.stdout, /ancleto guard: PASS/)
      assert.match(r.stdout, /declarative-validation: PASS/)
      assert.match(r.stdout, /seed-freshness: PASS/)
    })
  })
})

describe('CLI guard — worktree con .git file', () => {
  it('resuelve gitdir relativo y bloquea commit en rama protegida', () => {
    withDir((dir) => {
      seedFixture(dir)
      writeWorktreeGit(dir, 'main')
      const r = run(['guard', '--json', '--change', 'demo', '--command', 'git commit -m demo'], dir)
      assert.notEqual(r.status, 0)
      const report = JSON.parse(r.stdout)
      const commitRule = report.rules.find((x) => x.rule === 'commit-scope')
      assert.equal(commitRule.status, 'block')
      assert.ok(commitRule.findings.some((f) => f.code === 'protected-branch' && f.message.includes('main')))
    })
  })

  it('permite commit en rama no protegida resuelta desde gitdir', () => {
    withDir((dir) => {
      seedFixture(dir)
      writeWorktreeGit(dir, 'feat/demo')
      const r = run(['guard', '--json', '--change', 'demo', '--command', 'git commit -m demo'], dir)
      assert.equal(r.status, 0, r.stdout + r.stderr)
      const report = JSON.parse(r.stdout)
      assert.equal(report.rules.find((x) => x.rule === 'commit-scope').status, 'pass')
    })
  })

  it('HEAD detached bloquea commit con branch-unknown', () => {
    withDir((dir) => {
      seedFixture(dir)
      writeWorktreeGit(dir, null)
      const r = run(['guard', '--json', '--change', 'demo', '--command', 'git commit -m demo'], dir)
      assert.notEqual(r.status, 0)
      const report = JSON.parse(r.stdout)
      const commitRule = report.rules.find((x) => x.rule === 'commit-scope')
      assert.equal(commitRule.status, 'block')
      assert.ok(commitRule.findings.some((f) => f.code === 'branch-unknown' && f.level === 'block'))
    })
  })
})

describe('CLI guard — --help sin escrituras y read-only', () => {
  it('--help y -h muestran ayuda sin ejecutar ni escribir', () => {
    withDir((dir) => {
      seedFixture(dir)
      const before = snapshotTree(dir)
      for (const flag of ['--help', '-h']) {
        const r = run(['guard', flag], dir)
        assert.equal(r.status, 0, r.stderr)
        assert.match(r.stdout, /ancleto guard \[--json\]/)
        assert.match(r.stdout, /exit 0 pass \/ no-cero block/)
      }
      assert.deepEqual(snapshotTree(dir), before)
    })
  })

  it('no muta archivos ni ejecuta el comando destructivo evaluado', () => {
    withDir((dir) => {
      seedFixture(dir)
      writeFileSync(join(dir, 'probe.txt'), 'no borrar\n')
      const before = snapshotTree(dir)
      const r = run([
        'guard', '--json', '--branch', 'feat/demo',
        '--command', 'rm -rf probe.txt',
        '--delete', 'aspec/specs/demo/spec.md'
      ], dir)
      assert.notEqual(r.status, 0)
      const report = JSON.parse(r.stdout)
      assert.equal(report.rules.find((x) => x.rule === 'no-delete').status, 'block')
      assert.equal(existsSync(join(dir, 'probe.txt')), true)
      assert.deepEqual(snapshotTree(dir), before)
    })
  })
})
