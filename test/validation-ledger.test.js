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

- **Lint**: \`npm run lint\`
- **Tests**: \`npm test\`
- **Typecheck**: no aplica.
`

function makeChange(dir, slug = 'demo') {
  const changeDir = join(dir, 'aspec', 'changes', slug)
  mkdirSync(changeDir, { recursive: true })
  writeFileSync(join(changeDir, 'proposal.md'), '# Proposal\n')
  return changeDir
}

describe('validation-ledger — compilacion determinista', () => {
  it('declaredValidationCommands respeta el orden de declaracion y omite not-configured', () => {
    const commands = declaredValidationCommands(PRODUCT)
    assert.deepEqual(commands.map((c) => c.command), ['npm run lint', 'npm test'])
  })

  it('compila en orden de declaracion con runner inyectado y persiste JSON determinista', () => {
    withDir((dir) => {
      writeFileSync(join(dir, 'PRODUCT.md'), PRODUCT)
      makeChange(dir)
      const calls = []
      const runner = (command) => {
        calls.push(command)
        return { exitCode: 0 }
      }
      const ledger = buildValidationLedger({
        rootDir: dir,
        change: 'demo',
        changedFiles: [],
        runner,
        deps: {
          computeAffectedSet: ({ seeds }) => ({ affected: [...seeds], unresolved: [] }),
          planTestSelection: () => ({ selected: ['test/x.test.js'], complete: true, reasons: [] })
        }
      })
      assert.deepEqual(calls, ['npm run lint', 'npm test'])
      assert.equal(ledger.status, 'pass')
      assert.deepEqual(ledger.commands.map((c) => c.name), ['Lint', 'Tests'])
      assert.deepEqual(ledger.commands[1].tests, ['test/x.test.js'])
      const first = readFileSync(ledgerPath({ rootDir: dir, change: 'demo' }), 'utf8')
      const again = buildValidationLedger({
        rootDir: dir,
        change: 'demo',
        changedFiles: [],
        runner,
        deps: {
          computeAffectedSet: ({ seeds }) => ({ affected: [...seeds], unresolved: [] }),
          planTestSelection: () => ({ selected: ['test/x.test.js'], complete: true, reasons: [] })
        }
      })
      const second = readFileSync(ledgerPath({ rootDir: dir, change: 'demo' }), 'utf8')
      assert.equal(first, second)
      assert.equal(/\d{4}-\d{2}-\d{2}T/.test(first), false, 'ledger sin timestamps')
      assert.deepEqual(readValidationLedger({ rootDir: dir, change: 'demo' }), again)
    })
  })

  it('comando fallido se registra con exit no-cero y deja status fail', () => {
    withDir((dir) => {
      writeFileSync(join(dir, 'PRODUCT.md'), PRODUCT)
      makeChange(dir)
      const ledger = buildValidationLedger({
        rootDir: dir,
        change: 'demo',
        changedFiles: [],
        runner: (command) => (command === 'npm test' ? { exitCode: 3 } : { exitCode: 0 }),
        deps: {
          computeAffectedSet: ({ seeds }) => ({ affected: [...seeds], unresolved: [] }),
          planTestSelection: () => ({ selected: [], complete: true, reasons: [] })
        }
      })
      assert.equal(ledger.status, 'fail')
      const testsEntry = ledger.commands.find((c) => c.name === 'Tests')
      assert.equal(testsEntry.status, 'fail')
      assert.equal(testsEntry.exitCode, 3)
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

  it('recordValidationResult solo registra comandos declarados y resuelve el change activo', () => {
    withDir((dir) => {
      writeFileSync(join(dir, 'PRODUCT.md'), PRODUCT)
      makeChange(dir)
      assert.deepEqual(recordValidationResult({ rootDir: dir, command: 'echo hola', exitCode: 0 }), { recorded: false, reason: 'not-declared' })
      const result = recordValidationResult({ rootDir: dir, command: 'npm test', exitCode: 0 })
      assert.equal(result.recorded, true)
      assert.equal(result.change, 'demo')
      const ledger = readValidationLedger({ rootDir: dir, change: 'demo' })
      assert.equal(ledger.commands.find((c) => c.name === 'Tests').status, 'pass')
      assert.equal(ledger.commands.find((c) => c.name === 'Lint').status, 'fail')
    })
  })
})
