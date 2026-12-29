import { createConformityChange, ConformityError } from '../../core/conformity.js'

export const CONFORMITY_USAGE = `ancleto conformity --ref 'spec:<capability>#<requirement>' --slug <slug> [--json]
  Crea aspec/changes/<slug>/proposal.md minima + .state.json (state proposed) si la cita
  resuelve contra aspec/specs/<capability>/spec.md. Fail-closed sin escrituras si falla.

  --ref <ref>      Cita exacta spec:<capability>#<requirement>
  --slug <slug>    Slug valido de change (no debe existir en aspec/changes/)
  --json           Salida JSON determinista
  --help, -h       Muestra esta ayuda`

function parseConformityArgs(args = []) {
  const out = { ref: null, slug: null, json: args.includes('--json'), help: args.includes('--help') || args.includes('-h'), error: null }
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--json') out.json = true
    else if (arg === '--help' || arg === '-h') out.help = true
    else if (arg === '--ref') {
      const value = args[i + 1]
      if (value === undefined || value.startsWith('--')) {
        out.error = 'falta valor para --ref'
        return out
      }
      out.ref = value
      i++
    } else if (arg === '--slug') {
      const value = args[i + 1]
      if (value === undefined || value.startsWith('--')) {
        out.error = 'falta valor para --slug'
        return out
      }
      out.slug = value
      i++
    } else if (arg.startsWith('--ref=')) {
      out.ref = arg.slice('--ref='.length)
    } else if (arg.startsWith('--slug=')) {
      out.slug = arg.slice('--slug='.length)
    } else {
      out.error = `flag desconocido: ${arg}`
      return out
    }
  }
  if (out.help) return out
  if (!out.ref) out.error = 'falta --ref'
  else if (!out.slug) out.error = 'falta --slug'
  return out
}

function printJson(value) {
  console.log(JSON.stringify(value, null, 2))
}

function failWith(parsed, code, message, exitCode) {
  if (parsed.json) printJson({ ok: false, error: { code, message } })
  else console.error(`ancleto conformity: ${message}`)
  process.exitCode = exitCode
}

export async function conformityCmd(args = []) {
  const parsed = parseConformityArgs(args)
  if (parsed.help) {
    console.log(CONFORMITY_USAGE)
    return
  }
  if (parsed.error) {
    failWith(parsed, 'INVALID_ARGS', parsed.error, 2)
    return
  }
  const rootDir = process.cwd()
  try {
    const result = createConformityChange({ rootDir, ref: parsed.ref, slug: parsed.slug })
    if (parsed.json) {
      printJson(result)
    } else {
      console.log(`ancleto conformity: ${result.slug} creado (${result.files.join(', ')})`)
      console.log(`ref: ${result.ref.raw}`)
    }
  } catch (error) {
    if (error instanceof ConformityError) {
      failWith(parsed, error.code, error.message, error.code === 'WRITE_FAILED' ? 1 : 2)
      return
    }
    failWith(parsed, 'CONFORMITY_ERROR', error?.message || String(error), 1)
  }
}
