import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, appendFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { TEST_DIR, run, withDir } from './support/cli.js'

const DRIFT_SUFFIX = "(contenido diverge de la fuente canónica; corré 'ancleto upgrade' para regenerarlo)"
const driftLine = (route) => `⚠ ${route} ${DRIFT_SUFFIX}`

function seedProject(dir, tier = 'minimo') {
  const r = run(['install', '--project', dir, '--no-mcp', '--tier', tier], dir)
  assert.equal(r.status, 0, `install base: ${r.stderr}`)
}

describe('CLI check — drift de contenido en mirrors .opencode (mirrors-check)', () => {
  it('detecta drift de contenido en agents, commands y skills con el aviso exacto (exit 0)', () => {
    withDir((dir) => {
      seedProject(dir)
      const agentFile = join(dir, '.opencode', 'agents', 'coder.md')
      const commandFile = join(dir, '.opencode', 'commands', 'cleto-apply.md')
      const skillFile = join(dir, '.opencode', 'skills', 'ancleto-technical-discovery', 'references', 'output-contract.md')
      appendFileSync(agentFile, '\ndrift manual\n')
      appendFileSync(commandFile, '\ndrift manual\n')
      appendFileSync(skillFile, '\ndrift manual\n')

      const r = run(['check'], dir)
      assert.equal(r.status, 0, r.stdout + r.stderr)
      assert.ok(r.stdout.includes(driftLine('.opencode/agents/coder.md')), r.stdout)
      assert.ok(r.stdout.includes(driftLine('.opencode/commands/cleto-apply.md')), r.stdout)
      assert.ok(
        r.stdout.includes(driftLine('.opencode/skills/ancleto-technical-discovery/references/output-contract.md')),
        r.stdout
      )
      assert.equal((r.stdout.match(/contenido diverge/g) || []).length, 3, r.stdout)
    })
  })

  it('mirrors sincronizados: check en verde sin avisos de drift', () => {
    withDir((dir) => {
      seedProject(dir)
      const r = run(['check'], dir)
      assert.equal(r.status, 0, r.stdout + r.stderr)
      assert.doesNotMatch(r.stdout, /contenido diverge/)
      assert.doesNotMatch(r.stdout, /frontmatter diverge del adaptador/)
      assert.match(r.stdout, /0 faltantes, 0 huerfanos/)
    })
  })

  it('acepta adaptación de host y sustitución de model del tier sin falso positivo', () => {
    withDir((dir) => {
      seedProject(dir, 'gratis')
      assert.ok(existsSync(join(dir, '.opencode', '.ancleto-tier')), 'install persiste .opencode/.ancleto-tier')

      const canonical = readFileSync(join(TEST_DIR, '..', 'agents', 'coder.md'), 'utf8')
      const mirror = readFileSync(join(dir, '.opencode', 'agents', 'coder.md'), 'utf8')
      assert.notEqual(mirror, canonical, 'el mirror está transformado (host/tier), no es copia literal')
      assert.notEqual(
        mirror.match(/^model: (.+)$/m)?.[1],
        canonical.match(/^model: (.+)$/m)?.[1],
        'el tier sustituyó model: en el mirror'
      )

      const r = run(['check'], dir)
      assert.equal(r.status, 0, r.stdout + r.stderr)
      assert.doesNotMatch(r.stdout, /contenido diverge/)
      assert.doesNotMatch(r.stdout, /frontmatter diverge del adaptador/)
    })
  })

  it('preserva el exit code: drift no bloquea y un faltante sigue devolviendo exit 1', () => {
    withDir((dir) => {
      seedProject(dir)
      appendFileSync(join(dir, '.opencode', 'commands', 'cleto-apply.md'), '\ndrift manual\n')

      const soloDrift = run(['check'], dir)
      assert.equal(soloDrift.status, 0, soloDrift.stdout + soloDrift.stderr)
      assert.ok(soloDrift.stdout.includes(driftLine('.opencode/commands/cleto-apply.md')), soloDrift.stdout)

      rmSync(join(dir, '.opencode', 'commands', 'cleto-new.md'))
      const conFaltante = run(['check'], dir)
      assert.equal(conFaltante.status, 1, conFaltante.stdout + conFaltante.stderr)
      assert.match(conFaltante.stdout, /\.opencode\/commands\/cleto-new\.md \(faltante\)/)
      assert.ok(conFaltante.stdout.includes(driftLine('.opencode/commands/cleto-apply.md')), conFaltante.stdout)
    })
  })

  it('huérfanos y archivos sin fuente canónica comparable no se reportan como drift', () => {
    withDir((dir) => {
      seedProject(dir)
      writeFileSync(
        join(dir, '.opencode', 'commands', 'huerfano-extra.md'),
        '---\ndescription: extra local\n---\n\nno esta en el catalogo canonico\n'
      )
      const ghostSkill = join(dir, '.opencode', 'skills', 'ghost')
      mkdirSync(ghostSkill, { recursive: true })
      writeFileSync(join(ghostSkill, 'SKILL.md'), '---\nname: ghost\n---\n\nskill sin fuente canonica\n')
      writeFileSync(
        join(dir, '.opencode', 'skills', 'ancleto-technical-discovery', 'references', 'extra-local.md'),
        'referencia local sin fuente canonica\n'
      )

      const r = run(['check'], dir)
      assert.equal(r.status, 0, r.stdout + r.stderr)
      assert.ok(r.stdout.includes('.opencode/commands/huerfano-extra.md (huerfano)'), r.stdout)
      assert.ok(r.stdout.includes('.opencode/skills/ghost (huerfano)'), r.stdout)
      assert.doesNotMatch(r.stdout, /contenido diverge/)
    })
  })
})
