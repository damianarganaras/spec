import { flagValue } from '../lib/flags.js'
import { resolveActiveChange, isValidChangeSlug } from '../../core/state.js'
import { buildValidationLedger } from '../../core/validation-ledger.js'

export const VERIFY_USAGE = `ancleto verify --ledger [--change <slug>] [--json]

  Compila el Validation Ledger determinista del change a partir de los comandos
  declarados en PRODUCT.md (## Project Commands), affected-set.js y
  test-selection.js, y lo escribe en aspec/changes/<slug>/validation-ledger.json sin ejecutar
  comandos de validacion.

  --ledger         Obligatorio; sin esta flag no ejecuta ni escribe
  --change <slug>  Change objetivo (default: unico change activo en aspec/changes/)
  --json           Salida JSON parseable igual al ledger escrito
  --help, -h       Muestra esta ayuda sin ejecutar ni escribir`

function fail(message, code = 1) {
  console.error(`ancleto verify: ${message}`)
  process.exitCode = code
}

function printText(ledger) {
  console.log(`ancleto verify: ${ledger.status.toUpperCase()} (${ledger.change})`)
  for (const entry of ledger.commands) {
    console.log(`- ${entry.name}: ${entry.status} (exit ${entry.exitCode}) [${entry.command}]`)
  }
}

export async function verifyCmd(args = []) {
  if (args.includes('--help') || args.includes('-h')) {
    console.log(VERIFY_USAGE)
    return
  }
  if (!args.includes('--ledger')) {
    fail('uso: ancleto verify --ledger [--change <slug>] [--json] (--ledger es obligatorio)', 2)
    return
  }
  const rootDir = process.cwd()
  const asJson = args.includes('--json')
  const changeFlag = flagValue(args, '--change')
  if (changeFlag !== null && !isValidChangeSlug(changeFlag)) {
    fail(`slug invalido: "${changeFlag}"`, 2)
    return
  }
  let change
  try {
    change = resolveActiveChange({ rootDir, change: changeFlag })
  } catch (error) {
    fail(error?.message || String(error), 2)
    return
  }
  try {
    const ledger = buildValidationLedger({ rootDir, change })
    if (asJson) console.log(JSON.stringify(ledger, null, 2))
    else printText(ledger)
    if (ledger.status === 'fail') process.exitCode = 1
  } catch (error) {
    fail(error?.message || String(error), 1)
  }
}
