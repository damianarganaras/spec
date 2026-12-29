// Validacion de keywords canonicos de specs (misma regla que `ancleto specs check`).
export function specIssues(content) {
  const missing = []
  if (!/^###\s+Requirement:/m.test(content)) missing.push('### Requirement:')
  if (/^####\s+Scenario:/m.test(content)) {
    if (!/\bWHEN\b/.test(content)) missing.push('WHEN')
    if (!/\bTHEN\b/.test(content)) missing.push('THEN')
  }
  const unexpected = []
  const re = /^####\s+(.+)$/gm
  let m
  while ((m = re.exec(content)) !== null) {
    if (!/^Scenario\b/.test(m[1])) unexpected.push(`#### ${m[1]}`)
  }
  return { missing, unexpected }
}
