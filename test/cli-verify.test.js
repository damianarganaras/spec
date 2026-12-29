import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { run, withDir, snapshotTree } from './support/cli.js'

function makeProject(dir, { testsCommand = 'node -e "process.exit(0)"', declare = true } = {}) {
  const product = declare
    ? `# Producto\n\n## Project Commands\n\n- **Lint**: \`node --version\`\n- **Tests**: \`${testsCommand}\`\n`
    : '# Producto\n\n## Project Commands\n'
  writeFileSync(join(dir, 'PRODUCT.md'), product)
  mkdirSync(join(dir, 'aspec', 'changes', 'demo'), { recursive: true })
  writeFileSync(join(dir, 'aspec', 'changes', 'demo', 'proposal.md'), '# Proposal\n')
  mkdirSync(join(dir, 'test'), { recursive: true })
  writeFileSync(join(dir, 'test', 'demo.test.js'), 'console.log(1)\n')
  writeFileSync(join(dir, 'test', 'affected-tests.json'), JSON.stringify({ version: 1, always: [], couplings: [] }))
}

describe('CLI verify — ledger determinista', () => {
  it('verify --ledger --json con comandos declarados escribe el ledger y sale 0', () => {
    withDir((dir) => {
      makeProject(dir)
      const r = run(['verify', '--ledger', '--change', 'demo', '--json'], dir)
      assert.equal(r.status, 0, r.stdout + r.stderr)
      const ledger = JSON.parse(r.stdout)
      assert.equal(ledger.change, 'demo')
      assert.equal(ledger.status, 'pass')
      assert.deepEqual(ledger.commands.map((c) => c.name), ['Lint', 'Tests'])
      const file = join(dir, 'aspec', 'changes', 'demo', 'validation-ledger.json')
      assert.equal(existsSync(file), true)
      assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), ledger)
    })
  })

  it('comando declarado que falla deja el ledger en fail y sale no-cero', () => {
    withDir((dir) => {
      makeProject(dir, { testsCommand: 'node -e "process.exit(2)"' })
      const r = run(['verify', '--ledger', '--change', 'demo', '--json'], dir)
      assert.notEqual(r.status, 0)
      const ledger = JSON.parse(r.stdout)
      assert.equal(ledger.status, 'fail')
      const testsEntry = ledger.commands.find((c) => c.name === 'Tests')
      assert.equal(testsEntry.status, 'fail')
      assert.equal(testsEntry.exitCode, 2)
    })
  })

  it('verify sin --ledger es error de uso y no ejecuta ni escribe', () => {
    withDir((dir) => {
      makeProject(dir)
      const before = snapshotTree(dir)
      const r = run(['verify', '--change', 'demo'], dir)
      assert.equal(r.status, 2)
      assert.match(r.stderr + r.stdout, /--ledger es obligatorio/)
      assert.deepEqual(snapshotTree(dir), before)
    })
  })

  it('PRODUCT.md sin comandos declarados falla fail-closed', () => {
    withDir((dir) => {
      makeProject(dir, { declare: false })
      const before = snapshotTree(dir)
      const r = run(['verify', '--ledger', '--change', 'demo', '--json'], dir)
      assert.notEqual(r.status, 0)
      assert.match(r.stderr + r.stdout, /no declara comandos/)
      assert.deepEqual(snapshotTree(dir), before)
    })
  })

  it('--help sin escrituras', () => {
    withDir((dir) => {
      makeProject(dir)
      const before = snapshotTree(dir)
      const r = run(['verify', '--help'], dir)
      assert.equal(r.status, 0)
      assert.match(r.stdout, /verify --ledger/)
      assert.deepEqual(snapshotTree(dir), before)
    })
  })
})
