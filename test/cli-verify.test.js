import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { run, withDir, snapshotTree } from './support/cli.js'

function makeProject(dir, { testsCommand = 'node -e "process.exit(0)"', declare = true, product: productOverride, extraProduct = '' } = {}) {
  const product = productOverride ?? (declare
    ? `# Producto\n\n## Project Commands\n\n- **Lint**: \`node --version\`\n- **Tests**: \`${testsCommand}\`\n- **Format**: no configurado (\`not-configured\`)\n- **Typecheck**: no aplica (paquete JS)\n- **CLI**: \`node src/cli/index.js <comando>\` — instalar con \`ancleto install --project .\`\n${extraProduct}`
    : '# Producto\n\n## Project Commands\n')
  writeFileSync(join(dir, 'PRODUCT.md'), product)
  mkdirSync(join(dir, 'aspec', 'changes', 'demo'), { recursive: true })
  writeFileSync(join(dir, 'aspec', 'changes', 'demo', 'proposal.md'), '# Proposal\n')
  mkdirSync(join(dir, 'test'), { recursive: true })
  writeFileSync(join(dir, 'test', 'demo.test.js'), 'console.log(1)\n')
  writeFileSync(join(dir, 'test', 'affected-tests.json'), JSON.stringify({ version: 1, always: [], couplings: [] }))
}

describe('CLI verify — ledger determinista', () => {
  it('verify --ledger --json compila pending, escribe el ledger y sale 0', () => {
    withDir((dir) => {
      makeProject(dir)
      const r = run(['verify', '--ledger', '--change', 'demo', '--json'], dir)
      assert.equal(r.status, 0, r.stdout + r.stderr)
      const ledger = JSON.parse(r.stdout)
      assert.equal(ledger.change, 'demo')
      assert.equal(ledger.status, 'pending')
      assert.deepEqual(ledger.commands.map((c) => c.name), ['Lint', 'Tests', 'Format', 'Typecheck'])
      assert.deepEqual(ledger.commands.map((c) => c.status), ['pending', 'pending', 'not-configured', 'not-configured'])
      assert.deepEqual(ledger.commands.map((c) => c.exitCode), [null, null, null, null])
      assert.equal(ledger.commands[0].command, 'node --version')
      assert.equal(ledger.commands[2].command, 'not-configured')
      const file = join(dir, 'aspec', 'changes', 'demo', 'validation-ledger.json')
      assert.equal(existsSync(file), true)
      assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), ledger)
    })
  })

  it('verify --ledger no ejecuta comandos declarados y deja pending con exit 0', () => {
    withDir((dir) => {
      makeProject(dir, { testsCommand: 'node -e "require(\'fs\').writeFileSync(\'marker.txt\',\'ran\')"' })
      const r = run(['verify', '--ledger', '--change', 'demo', '--json'], dir)
      assert.equal(r.status, 0, r.stdout + r.stderr)
      const ledger = JSON.parse(r.stdout)
      assert.equal(ledger.status, 'pending')
      const testsEntry = ledger.commands.find((c) => c.name === 'Tests')
      assert.equal(testsEntry.status, 'pending')
      assert.equal(testsEntry.exitCode, null)
      assert.equal(existsSync(join(dir, 'marker.txt')), false, 'verify --ledger no debe ejecutar el comando')
    })
  })

  it('ejemplos CLI y prosa de ## Project Commands no se emiten ni se ejecutan', () => {
    withDir((dir) => {
      const product = `# Producto

## Project Commands

- **Lint**: \`node --version\`
- **Tests**: \`node -e "require('fs').writeFileSync('marker-tests.txt','ran')"\`
- **Format**: no configurado (\`not-configured\`)
- **Typecheck**: no aplica
- **CLI**: \`node -e "require('fs').writeFileSync('marker-cli.txt','ran')"\` — instalar con \`ancleto install --project .\`

Ejemplo en prosa: \`node -e "require('fs').writeFileSync('marker-prose.txt','ran')"\` y \`ancleto install --project .\`.
`
      makeProject(dir, { product })
      const r = run(['verify', '--ledger', '--change', 'demo', '--json'], dir)
      assert.equal(r.status, 0, r.stdout + r.stderr)
      const ledger = JSON.parse(r.stdout)
      assert.deepEqual(ledger.commands.map((c) => c.name), ['Lint', 'Tests', 'Format', 'Typecheck'])
      assert.ok(ledger.commands.every((c) => !/marker-cli|ancleto install|marker-prose/.test(c.command)))
      assert.equal(ledger.commands.find((c) => c.name === 'Tests').command, `node -e "require('fs').writeFileSync('marker-tests.txt','ran')"`)
      assert.equal(ledger.status, 'pending')
      for (const marker of ['marker-tests.txt', 'marker-cli.txt', 'marker-prose.txt']) {
        assert.equal(existsSync(join(dir, marker)), false, `${marker} no debe ejecutarse`)
      }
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
