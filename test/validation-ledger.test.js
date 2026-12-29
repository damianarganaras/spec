import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { withDir } from './support/cli.js'
import {
  declaredValidationCommands,
  buildValidationLedger,
  readValidationLedger,
  recordValidationResult,
  ledgerPath
} from '../src/core/validation-ledger.js'

const PRODUCT = `# Producto

## Project Commands

Comandos declarados de este repositorio (fuente unica):

- **Lint**: \`npm run lint\` (\`eslint src/\`).
- **Tests**: \`npm test\` (\`node --test "test/*.test.js"\`).
- **Format**: no configurado (\`not-configured\`).
- **Typecheck**: no aplica (paquete JS).
- **CLI**: \`node src/cli/index.js <comando>\` — ejemplo \`ancleto install --project .\`.
`

const REGRESSION_PRODUCT = `# Producto

## Project Commands

- **Lint**: \`node --version\`
- **Tests**: \`node -e "require('fs').writeFileSync('marker-tests.txt','ran')"\`
- **Format**: no configurado (\`not-configured\`)
- **Typecheck**: no aplica
- **CLI**: \`node -e "require('fs').writeFileSync('marker-cli.txt','ran')"\` — instalar con \`ancleto install --project .\`

Prosa con ejemplo \`node -e "require('fs').writeFileSync('marker-prose.txt','ran')"\`.
`

function makeChange(dir, slug = 'demo') {
  const changeDir = join(dir, 'aspec', 'changes', slug)
  mkdirSync(changeDir, { recursive: true })
  writeFileSync(join(changeDir, 'proposal.md'), '# Proposal\n')
  return changeDir
}

describe('validation-ledger — compilacion determinista', () => {
  it('declaredValidationCommands respeta orden, mapea omitidos a not-configured y descarta CLI/prosa', () => {
    const commands = declaredValidationCommands(PRODUCT)
    assert.deepEqual(commands, [
      { name: 'Lint', key: 'lint', command: 'npm run lint' },
      { name: 'Tests', key: 'tests', command: 'npm test' },
      { name: 'Format', key: 'format', command: 'not-configured' },
      { name: 'Typecheck', key: 'typecheck', command: 'not-configured' }
    ])
    assert.ok(commands.every((c) => !/ancleto install|node src\/cli|eslint src\/|node --test/.test(c.command)))
  })

  it('compila en modo compile-only con status pending y persiste JSON determinista sin ejecutar', () => {
    withDir((dir) => {
      writeFileSync(join(dir, 'PRODUCT.md'), PRODUCT)
      makeChange(dir)
      const deps = {
        computeAffectedSet: ({ seeds }) => ({ affected: [...seeds], unresolved: [] }),
        planTestSelection: () => ({ selected: ['test/x.test.js'], complete: true, reasons: [] })
      }
      const ledger = buildValidationLedger({ rootDir: dir, change: 'demo', changedFiles: [], deps })
      assert.equal(ledger.status, 'pending')
      assert.deepEqual(ledger.commands.map((c) => c.name), ['Lint', 'Tests', 'Format', 'Typecheck'])
      assert.deepEqual(ledger.commands.map((c) => c.status), ['pending', 'pending', 'not-configured', 'not-configured'])
      assert.deepEqual(ledger.commands.map((c) => c.exitCode), [null, null, null, null])
      assert.equal(ledger.commands[2].command, 'not-configured')
      assert.deepEqual(ledger.commands[1].tests, ['test/x.test.js'])
      const first = readFileSync(ledgerPath({ rootDir: dir, change: 'demo' }), 'utf8')
      const again = buildValidationLedger({ rootDir: dir, change: 'demo', changedFiles: [], deps })
      const second = readFileSync(ledgerPath({ rootDir: dir, change: 'demo' }), 'utf8')
      assert.equal(first, second)
      assert.equal(/\d{4}-\d{2}-\d{2}T/.test(first), false, 'ledger sin timestamps')
      assert.deepEqual(readValidationLedger({ rootDir: dir, change: 'demo' }), again)
    })
  })

  it('runner inyectado es solo seam explicit: recibe solo comandos ejecutables y respeta fail', () => {
    withDir((dir) => {
      writeFileSync(join(dir, 'PRODUCT.md'), PRODUCT)
      makeChange(dir)
      const calls = []
      const runner = (command, options) => {
        calls.push({ command, options })
        return { exitCode: command === 'npm test' ? 3 : 0 }
      }
      const ledger = buildValidationLedger({
        rootDir: dir,
        change: 'demo',
        changedFiles: [],
        runner,
        deps: {
          computeAffectedSet: ({ seeds }) => ({ affected: [...seeds], unresolved: [] }),
          planTestSelection: () => ({ selected: [], complete: true, reasons: [] })
        }
      })
      assert.deepEqual(calls.map((c) => c.command), ['npm run lint', 'npm test'])
      assert.deepEqual(calls.map((c) => c.options.cwd), [dir, dir])
      assert.equal(ledger.status, 'fail')
      assert.equal(ledger.commands.find((c) => c.name === 'Lint').status, 'pass')
      const testsEntry = ledger.commands.find((c) => c.name === 'Tests')
      assert.equal(testsEntry.status, 'fail')
      assert.equal(testsEntry.exitCode, 3)
      assert.equal(ledger.commands.find((c) => c.name === 'Format').status, 'not-configured')
    })
  })

  it('ejemplos CLI/prosa de ## Project Commands nunca se emiten ni se ejecutan', () => {
    withDir((dir) => {
      writeFileSync(join(dir, 'PRODUCT.md'), REGRESSION_PRODUCT)
      makeChange(dir)
      const deps = {
        computeAffectedSet: ({ seeds }) => ({ affected: [...seeds], unresolved: [] }),
        planTestSelection: () => ({ selected: [], complete: true, reasons: [] })
      }
      const ledger = buildValidationLedger({ rootDir: dir, change: 'demo', changedFiles: [], deps })
      assert.deepEqual(ledger.commands.map((c) => c.name), ['Lint', 'Tests', 'Format', 'Typecheck'])
      const commands = ledger.commands.map((c) => c.command)
      assert.deepEqual(commands, ['node --version', `node -e "require('fs').writeFileSync('marker-tests.txt','ran')"`, 'not-configured', 'not-configured'])
      assert.ok(ledger.commands.every((c) => !/marker-cli|marker-prose|ancleto install/.test(c.command)))
      assert.equal(ledger.status, 'pending')
      assert.equal(existsSync(join(dir, 'marker-tests.txt')), false, 'compile-only no ejecuta el comando Tests')
      assert.equal(existsSync(join(dir, 'marker-cli.txt')), false, 'el ejemplo CLI no se ejecuta')
      assert.equal(existsSync(join(dir, 'marker-prose.txt')), false, 'la prosa con codigo no se ejecuta')
    })
  })

  it('sin comandos declarados falla fail-closed y no escribe ledger', () => {
    withDir((dir) => {
      writeFileSync(join(dir, 'PRODUCT.md'), '# Producto\n\n## Project Commands\n')
      makeChange(dir)
      assert.throws(
        () => buildValidationLedger({ rootDir: dir, change: 'demo', changedFiles: [], runner: () => ({ exitCode: 0 }) }),
        (err) => err.code === 'NO_DECLARED_COMMANDS'
      )
      assert.equal(existsSync(ledgerPath({ rootDir: dir, change: 'demo' })), false)
    })
  })

  it('selecciona tests con affected-set y test-selection reales del proyecto temporal', () => {
    withDir((dir) => {
      writeFileSync(join(dir, 'PRODUCT.md'), PRODUCT)
      makeChange(dir)
      mkdirSync(join(dir, 'src'), { recursive: true })
      mkdirSync(join(dir, 'test'), { recursive: true })
      writeFileSync(join(dir, 'src', 'a.js'), 'export const a = 1\n')
      writeFileSync(join(dir, 'test', 'a.test.js'), "import { a } from '../src/a.js'\nconsole.log(a)\n")
      writeFileSync(join(dir, 'test', 'affected-tests.json'), JSON.stringify({
        version: 1,
        always: [],
        couplings: [{ trigger: ['src/a.js'], tests: ['test/a.test.js'], reason: 'test de a' }]
      }))
      const ledger = buildValidationLedger({
        rootDir: dir,
        change: 'demo',
        changedFiles: ['src/a.js'],
        runner: () => ({ exitCode: 0 })
      })
      const testsEntry = ledger.commands.find((c) => c.name === 'Tests')
      assert.ok(testsEntry.affected.includes('src/a.js'))
      assert.ok(testsEntry.tests.includes('test/a.test.js'))
    })
  })

  it('seleccion vacia es explicita cuando no hay archivos cambiados ni couplings', () => {
    withDir((dir) => {
      writeFileSync(join(dir, 'PRODUCT.md'), PRODUCT)
      makeChange(dir)
      mkdirSync(join(dir, 'test'), { recursive: true })
      writeFileSync(join(dir, 'test', 'x.test.js'), 'console.log(1)\n')
      writeFileSync(join(dir, 'test', 'affected-tests.json'), JSON.stringify({ version: 1, always: [], couplings: [] }))
      const ledger = buildValidationLedger({
        rootDir: dir,
        change: 'demo',
        changedFiles: [],
        runner: () => ({ exitCode: 0 })
      })
      const testsEntry = ledger.commands.find((c) => c.name === 'Tests')
      assert.deepEqual(testsEntry.affected, [])
      assert.deepEqual(testsEntry.tests, [])
    })
  })

  it('recordValidationResult registra solo declarados, marca pass/fail con exitCode real y conserva pending/not-configured', () => {
    withDir((dir) => {
      writeFileSync(join(dir, 'PRODUCT.md'), PRODUCT)
      makeChange(dir)
      assert.deepEqual(recordValidationResult({ rootDir: dir, command: 'echo hola', exitCode: 0 }), { recorded: false, reason: 'not-declared' })
      const result = recordValidationResult({ rootDir: dir, command: 'npm test', exitCode: 0 })
      assert.equal(result.recorded, true)
      assert.equal(result.change, 'demo')
      let ledger = readValidationLedger({ rootDir: dir, change: 'demo' })
      const testsEntry = ledger.commands.find((c) => c.name === 'Tests')
      assert.equal(testsEntry.status, 'pass')
      assert.equal(testsEntry.exitCode, 0)
      const lintEntry = ledger.commands.find((c) => c.name === 'Lint')
      assert.equal(lintEntry.status, 'pending')
      assert.equal(lintEntry.exitCode, null)
      for (const name of ['Format', 'Typecheck']) {
        const entry = ledger.commands.find((c) => c.name === name)
        assert.equal(entry.status, 'not-configured')
        assert.equal(entry.exitCode, null)
      }
      assert.equal(ledger.status, 'pending')

      recordValidationResult({ rootDir: dir, command: 'npm run lint', exitCode: 2 })
      ledger = readValidationLedger({ rootDir: dir, change: 'demo' })
      const lintFail = ledger.commands.find((c) => c.name === 'Lint')
      assert.equal(lintFail.status, 'fail')
      assert.equal(lintFail.exitCode, 2)
      assert.equal(ledger.commands.find((c) => c.name === 'Tests').status, 'pass')
      assert.equal(ledger.commands.find((c) => c.name === 'Format').status, 'not-configured')
      assert.equal(ledger.status, 'fail')
    })
  })

  it('recordValidationResult sin status ni exitCode deja pending y no toca not-configured', () => {
    withDir((dir) => {
      writeFileSync(join(dir, 'PRODUCT.md'), PRODUCT)
      makeChange(dir)
      buildValidationLedger({
        rootDir: dir,
        change: 'demo',
        changedFiles: [],
        deps: {
          computeAffectedSet: ({ seeds }) => ({ affected: [...seeds], unresolved: [] }),
          planTestSelection: () => ({ selected: [], complete: true, reasons: [] })
        }
      })
      const result = recordValidationResult({ rootDir: dir, command: 'npm test' })
      assert.equal(result.recorded, true)
      const ledger = readValidationLedger({ rootDir: dir, change: 'demo' })
      const testsEntry = ledger.commands.find((c) => c.name === 'Tests')
      assert.equal(testsEntry.status, 'pending')
      assert.equal(testsEntry.exitCode, null)
      assert.equal(ledger.commands.find((c) => c.name === 'Lint').status, 'pending')
      assert.equal(ledger.status, 'pending')

      recordValidationResult({ rootDir: dir, command: 'not-configured', exitCode: 0 })
      const after = readValidationLedger({ rootDir: dir, change: 'demo' })
      for (const name of ['Format', 'Typecheck']) {
        const entry = after.commands.find((c) => c.name === name)
        assert.equal(entry.status, 'not-configured')
        assert.equal(entry.exitCode, null)
      }
      assert.equal(after.status, 'pending')
    })
  })

  it('recordValidationResult con solo status deriva exitCode 0/1', () => {
    withDir((dir) => {
      writeFileSync(join(dir, 'PRODUCT.md'), PRODUCT)
      makeChange(dir)
      recordValidationResult({ rootDir: dir, command: 'npm test', status: 'pass' })
      const passLedger = readValidationLedger({ rootDir: dir, change: 'demo' })
      const testsEntry = passLedger.commands.find((c) => c.name === 'Tests')
      assert.equal(testsEntry.status, 'pass')
      assert.equal(testsEntry.exitCode, 0)

      recordValidationResult({ rootDir: dir, command: 'npm run lint', status: 'fail' })
      const failLedger = readValidationLedger({ rootDir: dir, change: 'demo' })
      const lintEntry = failLedger.commands.find((c) => c.name === 'Lint')
      assert.equal(lintEntry.status, 'fail')
      assert.equal(lintEntry.exitCode, 1)
      assert.equal(failLedger.status, 'fail')
    })
  })
})
