import { archiveChange, ArchiveError } from '../../core/archive.js'

export const ARCHIVE_USAGE = `ancleto archive <slug> [--approve] [--allow-stale] [--json]

  Archiva el change en un solo comando determinista (sin turnos LLM ni red):
  merge de specs -> preflight (seed + keywords) -> extraccion read-only de
  candidatos de promocion desde proposal.md ## Decisiones -> move a
  aspec/changes/archive/YYYY-MM-DD-<slug>/. No escribe .ancleto/memory.db.

  --approve        Obligatorio; sin esta flag no se escribe nada
  --allow-stale    Exime solo el gate de frescura del seed y lo registra en el reporte
  --json           Salida JSON parseable con el reporte determinista
  --help, -h       Muestra esta ayuda sin ejecutar ni escribir`

function fail(message, code = 1) {
  console.error(`ancleto archive: ${message}`)
  process.exitCode = code
}

function printJson(value) {
  console.log(JSON.stringify(value, null, 2))
}

function printReport(report) {
  const lines = [
    `ancleto archive: ${report.archivedTo ? 'ARCHIVED' : 'NOT ARCHIVED'} (${report.change})`,
    `approved: ${report.approved}`,
    `allowStale: ${report.allowStale}`,
    `state: ${report.state}`,
    `archivedTo: ${report.archivedTo || '(ninguno)'}`
  ]
  if (Array.isArray(report.merged) && report.merged.length > 0) {
    lines.push(`merged: ${report.merged.map((item) => item.capability).join(', ')}`)
  }
  lines.push(`candidates: ${Array.isArray(report.candidates) ? report.candidates.length : 0}`)
  for (const candidate of report.candidates || []) {
    lines.push(`- ${candidate.memory_key} (${candidate.location})`)
  }
  for (const item of report.omitted || []) {
    lines.push(`- omitted ${item.memory_key || ''} (${item.location || 'proposal.md'}): ${item.reason}`)
  }
  console.log(lines.join('\n'))
}

export async function archiveCmd(args = []) {
  if (args.includes('--help') || args.includes('-h')) {
    console.log(ARCHIVE_USAGE)
    return
  }
  let slug = null
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i]
    if (arg === '--change') { i += 1; continue }
    if (arg.startsWith('-')) continue
    slug = arg
    break
  }
  if (!slug) {
    fail('uso: ancleto archive <slug> [--approve] [--allow-stale] [--json]', 2)
    return
  }
  const asJson = args.includes('--json')
  const rootDir = process.cwd()
  try {
    const report = archiveChange({
      rootDir,
      change: slug,
      approve: args.includes('--approve'),
      allowStale: args.includes('--allow-stale')
    })
    if (asJson) printJson(report)
    else printReport(report)
  } catch (error) {
    const report = error instanceof ArchiveError ? error.report : null
    const exitCode = error?.code === 'APPROVAL_REQUIRED' || error?.code === 'INVALID_CHANGE' ? 2 : 1
    if (report && asJson) {
      printJson({ ok: false, code: error.code || 'ARCHIVE_ERROR', message: error.message, ...report })
      process.exitCode = exitCode
    } else {
      fail(error?.message || String(error), exitCode)
    }
    if (report?.errors && !asJson) {
      for (const item of report.errors) {
        console.error(`- ${item.memory_key ? `${item.memory_key} ` : ''}(${item.location || 'proposal.md'}): ${item.reason}`)
      }
    }
  }
}
