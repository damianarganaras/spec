import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  readFileSync,
  readdirSync,
  existsSync,
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  rmSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname, basename, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderMachineEnv } from '../src/core/machine-env.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

const ARTIFACT_SKILLS = [
  'ancleto-propose',
  'ancleto-new',
  'ancleto-continue',
  'ancleto-ff',
  'ancleto-archive',
  'ancleto-sync-specs',
  'ancleto-bulk-archive',
  'ancleto-explore',
  'ancleto-onboard',
  'ancleto-upgrade',
  'ancleto-update',
  'cleto-test'
]

function mdFiles(dir) {
  const out = []
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) out.push(...mdFiles(p))
    else if (e.name.endsWith('.md')) out.push(p)
  }
  return out
}

const CONTENT_FILES = [
  ...mdFiles(join(ROOT, 'skills')),
  ...mdFiles(join(ROOT, 'commands')),
  ...mdFiles(join(ROOT, 'agents'))
]

const AGENT_NAMES = readdirSync(join(ROOT, 'agents'), { withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
  .map((entry) => entry.name.slice(0, -'.md'.length))
  .sort()

const readAgent = (name) => readFileSync(join(ROOT, 'agents', `${name}.md`), 'utf8')

// T2.1 — helpers de los content guards. Los prompts son parrafos de una sola linea
// larga: el guard nunca depende del wrapping ni del enfasis, y siempre se acota a
// su seccion (sin slice el assert seria tautologico).
const normalize = (text) => text.replace(/\r\n/g, '\n').replace(/\s+/g, ' ').trim()
const deBold = (text) => text.replace(/\*\*/g, '')

function section(text, heading, endMarker = '\n## ') {
  // El heading real empieza en una linea; una mencion inline (p. ej. entre backticks)
  // no debe abrir el slice.
  const anchored = text.indexOf(`\n${heading}`)
  const start = anchored === -1 ? text.indexOf(heading) : anchored + 1
  assert.ok(start >= 0, `falta ${heading}`)
  const end = text.indexOf(endMarker, start + 1)
  return text.slice(start, end === -1 ? undefined : end)
}

function agentSection(name, heading, endMarker) {
  return normalize(section(readAgent(name), heading, endMarker))
}

function toolsBlock(text) {
  const m = text.match(/^tools:\n((?: {2}.*\n)+)/m)
  return m ? m[1] : ''
}

// T2.11 — la mutacion corre sobre una copia scratch en memoria (nunca muta el repo):
// el guard pasa con el invariante presente y falla cuando se quita.
function assertMutationBreaks(guard, original, mutations) {
  assert.doesNotThrow(() => guard(original), 'el guard debe pasar con el invariante presente')
  for (const [from, to, options] of mutations) {
    assert.ok(original.includes(from), `la mutacion debe apuntar a texto presente: ${from}`)
    const mutated = options?.all ? original.split(from).join(to) : original.replace(from, to)
    assert.throws(() => guard(mutated), `el guard debe fallar sin: ${from}`)
  }
}

describe('content guards — idioma de artefactos', () => {
  it('spec-writer referencia la fuente unica del idioma (no redeclara el literal)', () => {
    const t = readFileSync(join(ROOT, 'agents', 'spec-writer.md'), 'utf8')
    assert.match(t, /LOCKED: artifacts-language/)
    assert.match(t, /AGENTS\.md/)
    assert.doesNotMatch(t, /All artifact content MUST be written in English/, 'no debe quedar la regla vieja')
  })

  it('documenter referencia la fuente unica del idioma (no redeclara el literal)', () => {
    const t = readFileSync(join(ROOT, 'agents', 'documenter.md'), 'utf8')
    assert.match(t, /LOCKED: artifacts-language/)
    assert.match(t, /AGENTS\.md/)
    assert.doesNotMatch(t, /spec artifacts are written in English/, 'no debe quedar la regla vieja')
  })

  it('las skills que escriben artefactos referencian la fuente unica del idioma', () => {
    for (const s of ARTIFACT_SKILLS) {
      const p = join(ROOT, 'skills', s, 'SKILL.md')
      assert.ok(existsSync(p), `falta ${s}`)
      const t = readFileSync(p, 'utf8')
      assert.match(t, /\*\*Artifacts language\*\*/, `${s} sin linea de idioma`)
      assert.match(t, /LOCKED: artifacts-language/, `${s} no referencia la fuente unica`)
      assert.match(t, /AGENTS\.md/, `${s} no referencia AGENTS.md`)
      assert.doesNotMatch(t, /write every artifact in English/, `${s} con la regla vieja`)
    }
  })

  it('templates/AGENTS.md declara el idioma en un bloque LOCKED', () => {
    const t = readFileSync(join(ROOT, 'templates', 'AGENTS.md'), 'utf8')
    assert.match(t, /<!-- LOCKED: artifacts-language -->/)
    assert.match(t, /proposal\.md/)
    assert.match(t, /specs\//)
    assert.match(t, /no se traducen/)
  })

  it('el orchestrator resuelve y propaga el idioma de los artifacts', () => {
    const t = readFileSync(join(ROOT, 'agents', 'orchestrator.md'), 'utf8')
    assert.match(t, /### Artifacts Language/)
    assert.match(t, /first up to 3 messages/)
    assert.match(t, /Resolved Context Envelope/)
  })

  it('templates/AGENTS.md define la frontera memoria del repo vs del agente (issue #16)', () => {
    const t = readFileSync(join(ROOT, 'templates', 'AGENTS.md'), 'utf8')
    assert.match(t, /Frontera: memoria del repo vs memoria del agente/)
    assert.match(t, /una sola memoria/i)
    assert.match(t, /\.ancleto\/memory\.db/)
    assert.match(t, /engram/)
  })

  it('memory-keeper referencia la frontera de memoria (issue #16)', () => {
    const t = readFileSync(join(ROOT, 'agents', 'memory-keeper.md'), 'utf8')
    assert.match(t, /\*\*Boundary:\*\*/)
    assert.match(t, /never duplicated there/)
    assert.match(t, /engram/)
  })
})

describe('content guards — referencias validas', () => {
  it('ningun archivo invoca un CLI aspec inexistente', () => {
    const backticked = /`aspec (list|show|validate|archive|new|update|view|diff)\b/
    const lineStart = /^\s*aspec (list|show|validate|archive|new|update|view|diff)\b/m
    for (const f of CONTENT_FILES) {
      const t = readFileSync(f, 'utf8')
      const rel = f.replace(ROOT, '')
      assert.doesNotMatch(t, backticked, `CLI inexistente en ${rel}`)
      assert.doesNotMatch(t, lineStart, `CLI inexistente en ${rel}`)
    }
  })

  it('ningun archivo referencia tools de otro runtime', () => {
    for (const f of CONTENT_FILES) {
      const t = readFileSync(f, 'utf8')
      assert.doesNotMatch(t, /AskUserQuestion/, `tool ajeno en ${f.replace(ROOT, '')}`)
    }
  })

  it('cada comando wrapper apunta a una skill existente', () => {
    const skills = readdirSync(join(ROOT, 'skills'), { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name)
    const commands = readdirSync(join(ROOT, 'commands')).filter((n) => n.endsWith('.md'))
    // Excepcion documentada (cross-machine-export-import): cleto-transplant no
    // envuelve una skill — instruye al agente a correr el CLI (export/import),
    // cuya logica requiere spawnear procesos y no vive en markdown.
    const NON_SKILL_COMMANDS = ['cleto-transplant.md']
    assert.equal(commands.length, 16 + NON_SKILL_COMMANDS.length)
    for (const c of commands) {
      const t = readFileSync(join(ROOT, 'commands', c), 'utf8')
      if (NON_SKILL_COMMANDS.includes(c)) {
        assert.match(t, /ancleto (export|import)/, `${c} debe instruir el CLI export/import`)
        continue
      }
      const m = t.match(/Invoke the `((?:ancleto|cleto)-[\w-]+)` skill/)
      assert.ok(m, `${c} no es un wrapper valido`)
      assert.ok(skills.includes(m[1]), `${c} apunta a skill inexistente: ${m[1]}`)
    }
  })
})

describe('content guards - matriz de permisos de agentes (issue #13)', () => {
  const readAgent = (name) => readFileSync(join(ROOT, 'agents', `${name}.md`), 'utf8')

  it('coder tiene bash con allowlist y deny de lo destructivo', () => {
    const t = readAgent('coder')
    assert.match(t, /^tools:\n(?:.*\n)*?  bash: true$/m, 'coder debe tener bash: true')
    assert.match(t, /^tools:\n(?:.*\n)*?  task: false$/m, 'coder no delega: task: false')
    assert.match(t, /permission:\n  bash:/, 'coder debe declarar permission.bash')
    assert.match(t, /'\*': allow/, 'coder: allow base')
    for (const denied of ['*az *', '*git push*', '*git reset*', '*git checkout*', '*git rebase*', '*rm -rf*', '*npm publish*']) {
      assert.ok(t.includes(`'${denied}': deny`), `coder debe denegar ${denied}`)
    }
    // El merge es capacidad permitida con autorizacion por proceso: denegarlo
    // dejaria al proyecto sin ningun agente en agents/ capaz de mergear.
    assert.doesNotMatch(t, /'\*git merge\*': deny/, 'coder no debe denegar git merge')
  })

  it('coder documenta el uso de bash y sus limites', () => {
    const t = readAgent('coder')
    assert.match(t, /You have Bash/)
    assert.match(t, /not\*\* use Bash/i)
    assert.doesNotMatch(t, /You do not have Bash/, 'no debe quedar la regla vieja')
  })

  it('orchestrator, reviewer y spec-writer siguen sin bash', () => {
    for (const name of ['orchestrator', 'reviewer', 'spec-writer']) {
      const t = readAgent(name)
      assert.match(t, /^tools:\n(?:.*\n)*?  bash: false$/m, `${name} debe seguir sin bash`)
    }
  })

  it('el orchestrator refleja que el coder self-valida sin reemplazar al tester', () => {
    const t = readAgent('orchestrator')
    assert.match(t, /@coder/)
    assert.match(t, /build\/validate|self-validat/i)
    assert.match(t, /does not replace/i)
    assert.match(t, /@tester/)
  })

  it('agentes habilitados permiten ancleto pack* sin romper denies last-match-wins', () => {
    const allowed = {
      'technical-discovery': [],
      coder: ['*az *', '*git push*', '*git reset*', '*git checkout*', '*git rebase*', '*rm -rf*', '*npm publish*'],
      tester: ['*az *', '*git push*'],
      documenter: ['*az *', '*git push*'],
      'technical-seed-writer': ['*git push*']
    }
    const metacharDenies = ['*&&*', '*;*', '*|*', '*>*', '*<*', '*`*', '*$(*']
    for (const [name, denies] of Object.entries(allowed)) {
      const t = readAgent(name)
      assert.match(t, /'ancleto pack\*': allow/, `${name} permite ancleto pack*`)
      const packIdx = t.indexOf("'ancleto pack*': allow")
      if (name === 'technical-discovery') {
        assert.ok(t.indexOf("'*': deny") < packIdx, 'technical-discovery: pack allow despues de *: deny')
        for (const denied of metacharDenies) {
          const denyIdx = t.indexOf(`'${denied}': deny`)
          assert.ok(denyIdx > packIdx, `technical-discovery: deny ${denied} posterior al pack allow (last-match-wins)`)
        }
      } else {
        if (name !== 'technical-seed-writer') {
          const base = t.indexOf("'*': allow")
          assert.ok(base >= 0 && packIdx > base, `${name}: pack allow despues de *: allow`)
        }
        for (const denied of metacharDenies) {
          assert.equal(t.includes(`'${denied}': deny`), false, `${name}: sin deny de metacaracteres (fuera de alcance)`)
        }
      }
      for (const denied of denies) {
        const denyIdx = t.indexOf(`'${denied}': deny`)
        assert.ok(denyIdx > packIdx, `${name}: deny ${denied} sigue siendo la ultima coincidencia`)
      }
    }
  })

  it('allowlists de control plane se insertan antes de las deny-lists y conservan push/publish', () => {
    const expectations = {
      coder: { allows: ['ancleto state*', 'ancleto verify*', 'ancleto conformity*', 'ancleto risk*', 'ancleto telemetry*'], denies: ['*az *', '*git push*', '*git reset*', '*git checkout*', '*git rebase*', '*rm -rf*', '*npm publish*'] },
      tester: { allows: ['ancleto state*', 'ancleto verify*', 'ancleto conformity*', 'ancleto risk*', 'ancleto telemetry*'], denies: ['*az *', '*git push*'] },
      documenter: { allows: ['ancleto state*', 'ancleto archive*', 'ancleto conformity*', 'ancleto risk*', 'ancleto telemetry*'], denies: ['*az *', '*git push*'] }
    }
    for (const [name, { allows, denies }] of Object.entries(expectations)) {
      const t = readAgent(name)
      const baseIdx = t.indexOf("'*': allow")
      assert.ok(baseIdx >= 0, `${name}: base allow`)
      let allowIdx = baseIdx
      for (const allow of allows) {
        const idx = t.indexOf(`'${allow}': allow`)
        assert.ok(idx > baseIdx, `${name}: ${allow} allow presente`)
        allowIdx = idx
      }
      for (const deny of denies) {
        const idx = t.indexOf(`'${deny}': deny`)
        assert.ok(idx > allowIdx, `${name}: deny ${deny} posterior a los allows (last-match-wins)`)
      }
    }
  })

  it('@technical-discovery permanece endurecido y rechaza ancleto conformity/risk', () => {
    const t = readAgent('technical-discovery')
    const rules = []
    for (const line of t.replace(/\r\n/g, '\n').split('\n')) {
      const m = line.match(/^ {4}'(.*)': (allow|deny|ask)$/)
      if (m) rules.push({ pattern: m[1], action: m[2] })
    }
    assert.ok(rules.length > 0, 'technical-discovery declara reglas bash')
    assert.deepEqual(rules[0], { pattern: '*', action: 'deny' })
    const globToRegExp = (glob) => {
      const escaped = glob
        .split('*')
        .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
        .join('.*')
      return new RegExp(`^${escaped}$`)
    }
    const decision = (command) => {
      let action = null
      for (const rule of rules) {
        if (globToRegExp(rule.pattern).test(command)) action = rule.action
      }
      return action
    }
    for (const command of [
      'ancleto state',
      'ancleto state next --json',
      'ancleto pack',
      'ancleto discovery --check',
      'git status --short'
    ]) {
      assert.equal(decision(command), 'allow', command)
    }
    for (const command of [
      'ancleto state transition approve-contract',
      'ancleto verify --json',
      'ancleto archive demo',
      'ancleto conformity --ref spec:demo#Req --slug demo',
      'ancleto risk --files README.md --json',
      'ancleto telemetry --json',
      'ancleto telemetry --db opencode.db --since 30d',
      'ancleto pack && git status',
      'ancleto pack; echo hola',
      'ancleto pack | cat',
      'ancleto pack > out.txt'
    ]) {
      assert.equal(decision(command), 'deny', command)
    }
    assert.equal(t.includes("'ancleto conformity*': allow"), false)
    assert.equal(t.includes("'ancleto risk*': allow"), false)
    assert.equal(t.includes("'ancleto telemetry*': allow"), false)
  })

  it('agentes sin bash no reciben allowlist de ancleto pack', () => {
    const dir = join(ROOT, 'agents')
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.md'))) {
      const t = readFileSync(join(dir, file), 'utf8')
      if (/^tools:\n(?:.*\n)*?  bash: true$/m.test(t)) continue
      assert.equal(t.includes("'ancleto pack*': allow"), false, `${file} no tiene bash: true y no debe permitir pack`)
    }
  })
})

describe('content guards - tope de output y destilado del retorno (issues #25 y #26)', () => {
  const readAgent = (name) => readFileSync(join(ROOT, 'agents', `${name}.md`), 'utf8')

  const OUTPUT_CONTRACT_AGENTS = [
    'coder',
    'tester',
    'reviewer',
    'spec-writer',
    'documenter',
    'memory-keeper',
    'context-resolver',
    'technical-discovery',
    'technical-seed-writer',
    'orchestrator'
  ]

  function guardJsonReturnContract(text) {
    assert.match(text, /JSON object/)
    for (const key of ['status', 'files', 'ledger', 'flags', 'summary']) {
      assert.ok(text.includes(`\`${key}\``), `falta la clave ${key} en el contrato JSON`)
    }
    assert.match(text, /"status":\s*"ok\|failed\|blocked"/)
    assert.match(text, /\{\s*"status":\s*"ok\|failed\|blocked",\s*"files":/)
    assert.match(text, /"ledger":/)
    assert.match(text, /"flags":/)
    assert.match(text, /"summary":/)
    assert.match(text, /`summary` is max \d+ lines/)
    assert.doesNotMatch(text, /\*\*Output cap\*\*/)
  }

  it('cada definicion declara el contrato JSON de retorno con summary acotado (D1)', () => {
    for (const name of OUTPUT_CONTRACT_AGENTS) {
      assert.doesNotThrow(() => guardJsonReturnContract(readAgent(name)), `${name} no declara el contrato JSON`)
    }
  })

  it('ninguna definicion conserva **Output cap** en prosa como sustituto (D1)', () => {
    for (const name of OUTPUT_CONTRACT_AGENTS) {
      assert.doesNotMatch(readAgent(name), /\*\*Output cap\*\*/)
    }
    assertMutationBreaks(guardJsonReturnContract, readAgent('coder'), [
      ['"files": ["repo-relative/posix"]', '"paths": ["repo-relative/posix"]'],
      ['`summary` is max 12 lines', '`summary` is max 12 lines\n\n**Output cap**: summary max 12 lines']
    ])
  })

  it('el orchestrator destila el retorno de subagentes antes de reinyectarlo (D2)', () => {
    const t = readAgent('orchestrator')
    assert.match(t, /### Handling subagent returns/)
    assert.match(t, /distilled fields/)
    assert.match(t, /Each subagent owns its JSON return contract in `agents\/<name>\.md`/)
    assert.match(t, /do not re-list its fields here/)
    assert.doesNotMatch(t, /\*\*Output cap\*\*/)
    // La regla general conserva la unica excepcion acotada al campo change diff.
    const returns = agentSection('orchestrator', '### Handling subagent returns', '\n### ')
    for (const re of [
      /change diff/,
      /@reviewer/,
      /verbatim/,
      /task-owned files/,
      /evidence/,
      /truncation/,
      /infer the count/i,
      /No other diff/
    ]) assert.match(returns, re)
  })

  it('el destilado preserva los campos criticos del flujo (D2)', () => {
    const t = readAgent('orchestrator')
    for (const field of ['task-owned files', 'Validation Ledger', 'SPEC UPDATE RECOMMENDED', 'SEED_ACTION_REQUIRED', 'GUARANTEE NOT SUSTAINED']) {
      assert.ok(t.includes(field), `falta ${field} en el contrato de destilado`)
    }
  })
})

describe('content guards - frescura del seed al archivar (issue #17)', () => {
  it('templates/AGENTS.md es la fuente unica de la frescura del seed', () => {
    const t = readFileSync(join(ROOT, 'templates', 'AGENTS.md'), 'utf8')
    assert.match(t, /<!-- LOCKED: seed-freshness -->/)
    assert.match(t, /impact: material/)
    assert.match(t, /impact: minor/)
    assert.match(t, /nunca/)
    assert.match(t, /automática/i)
  })

  it('la skill ancleto-archive delega la regla a su fuente unica y corre el check', () => {
    const t = readFileSync(join(ROOT, 'skills', 'ancleto-archive', 'SKILL.md'), 'utf8')
    assert.match(t, /ancleto discovery --check/)
    assert.match(t, /LOCKED: seed-freshness/)
    assert.match(t, /AGENTS\.md/)
  })

  it('el orchestrator delega la frescura del seed a la fuente unica', () => {
    const t = readFileSync(join(ROOT, 'agents', 'orchestrator.md'), 'utf8')
    assert.match(t, /seed freshness/i)
    assert.match(t, /LOCKED: seed-freshness/)
    assert.match(t, /AGENTS\.md/)
    assert.match(t, /@technical-discovery/)
  })
})

describe('content guards - guia de .gitignore (issue #18)', () => {
  it('README documenta la guia y que la decision es del proyecto', () => {
    const t = readFileSync(join(ROOT, 'README.md'), 'utf8')
    assert.match(t, /## Guía de \.gitignore/)
    assert.match(t, /es una decisión del proyecto/i)
    assert.match(t, /`aspec\/`/)
    assert.match(t, /`\.ancleto\/`/)
  })
})

describe('content guards - keywords canonicos en specs (issue #21)', () => {
  it('verify detecta specs no canonicos al verificar', () => {
    const t = readFileSync(join(ROOT, 'skills', 'ancleto-verify', 'SKILL.md'), 'utf8')
    assert.match(t, /ancleto specs check --change <name> --json/)
    assert.match(t, /Non-canonical spec:/)
    assert.match(t, /WARNING/)
    assert.match(t, /recommendation/)
  })

  it('archive chequea keywords antes de sincronizar deltas', () => {
    const t = readFileSync(join(ROOT, 'skills', 'ancleto-archive', 'SKILL.md'), 'utf8')
    assert.match(t, /ancleto specs check --change <name> --json/)
    assert.match(t, /Never merge/)
    assert.match(t, /non-canonical/)
    assert.match(t, /silently/)
  })

  it('documenter corre el chequeo antes de mergear deltas', () => {
    const t = readFileSync(join(ROOT, 'agents', 'documenter.md'), 'utf8')
    assert.match(t, /ancleto specs check --change \{change-name\} --json/)
    assert.match(t, /stop/)
    assert.match(t, /instead of merging/i)
  })

  it('spec-writer se autoverifica antes de devolver', () => {
    const t = readFileSync(join(ROOT, 'agents', 'spec-writer.md'), 'utf8')
    assert.match(t, /canonical keywords/)
    assert.match(t, /verif/i)
  })
})

describe('content guards - telemetria de tokens (issue #27)', () => {
  it('README documenta ancleto stats y su alcance (opencode)', () => {
    const t = readFileSync(join(ROOT, 'README.md'), 'utf8')
    assert.match(t, /ancleto stats/)
    assert.match(t, /tokens de entrada\/salida\/razonamiento\/cache/)
    assert.match(t, /Solo funciona con opencode/)
  })
})

describe('content guards - seed: sin oferta con impact minor (Release 1)', () => {
  it('el orchestrator no ofrece regenerar con impact minor (tabla de estado del seed)', () => {
    const t = readFileSync(join(ROOT, 'agents', 'orchestrator.md'), 'utf8')
    assert.match(t, /`STALE` \(minor\)/)
    assert.match(t, /do not offer regeneration/i)
  })

  it('la fuente unica distingue minor de material y no regenera automatico', () => {
    const t = readFileSync(join(ROOT, 'templates', 'AGENTS.md'), 'utf8')
    assert.match(t, /impact: minor/)
    assert.match(t, /impact: material/)
    assert.match(t, /nunca/)
    assert.match(t, /automática/i)
  })

  it('la skill technical-discovery distingue minor de material', () => {
    const t = readFileSync(join(ROOT, 'skills', 'ancleto-technical-discovery', 'SKILL.md'), 'utf8')
    assert.match(t, /`STALE` with `impact: minor`/)
    assert.match(t, /`STALE` with `impact: material`/)
  })

  it('technical-discovery emite el marker solo con impacto material', () => {
    const t = readFileSync(join(ROOT, 'agents', 'technical-discovery.md'), 'utf8')
    assert.match(t, /stale with material impact/)
    assert.match(t, /`STALE` with `impact: minor`/)
    assert.match(t, /with its `impact` and `affectedDocs`/)
  })
})

describe('content guards - regeneracion parcial (Release 2)', () => {
  it('seed-writer reescribe solo affectedDocs con impact minor y escribe seed-map', () => {
    const t = readFileSync(join(ROOT, 'agents', 'technical-seed-writer.md'), 'utf8')
    assert.match(t, /impact: minor/)
    assert.match(t, /affectedDocs/)
    assert.match(t, /rewrite ONLY/)
    assert.match(t, /seed-map\.json/)
    assert.match(t, /config\.outputDir/)
  })

  it('la pipeline exige seed-map.json tras generar', () => {
    const t = readFileSync(join(ROOT, 'skills', 'ancleto-technical-discovery', 'references', 'generation-pipeline.md'), 'utf8')
    assert.match(t, /affectedDocs/)
    assert.match(t, /rewrite/i)
    assert.match(t, /seed-map\.json/)
    assert.match(t, /config\.outputDir/)
  })

  it('el checklist valida seed-map.json', () => {
    const t = readFileSync(join(ROOT, 'skills', 'ancleto-technical-discovery', 'references', 'validation-checklist.md'), 'utf8')
    assert.match(t, /seed-map\.json/)
    assert.match(t, /exists/)
    assert.match(t, /source areas/)
  })

  it('el orchestrator pasa affectedDocs en la regeneracion aprobada', () => {
    const t = readFileSync(join(ROOT, 'agents', 'orchestrator.md'), 'utf8')
    assert.match(t, /affectedDocs/)
    assert.match(t, /approved/i)
    assert.match(t, /scoped/i)
  })
})

describe('content guards - registro de proyectos', () => {
  it('README documenta ancleto projects y su registro local', () => {
    const t = readFileSync(join(ROOT, 'README.md'), 'utf8')
    assert.match(t, /## Proyectos con ancleto/)
    assert.match(t, /ancleto projects scan/)
    assert.match(t, /ancleto projects prune/)
    assert.match(t, /~\/\.config\/ancleto\/projects\.json/)
  })
})

describe('content guards - discovery --check devuelve config', () => {
  it('README documenta el estado completo del check', () => {
    const t = readFileSync(join(ROOT, 'README.md'), 'utf8')
    assert.match(t, /ancleto discovery --check # Estado del technical seed \(READY \/ STALE \/ PARTIAL \/ MISSING\) \+ config/)
  })

  it('la skill technical-discovery usa la config del check report', () => {
    const t = readFileSync(join(ROOT, 'skills', 'ancleto-technical-discovery', 'SKILL.md'), 'utf8')
    assert.match(t, /ancleto discovery --check/)
  })
})

describe('content guards - garantía del proposal vs modelo real (reviewer-guarantee-vs-model)', () => {
  const readAgent = (name) => readFileSync(join(ROOT, 'agents', `${name}.md`), 'utf8')

  it('el reviewer declara el flag GUARANTEE NOT SUSTAINED como CRITICAL y nombra garantía, operación y estado', () => {
    const t = readAgent('reviewer')
    assert.match(t, /## Guarantee Verification Under the Real Model/)
    assert.match(t, /`GUARANTEE NOT SUSTAINED` at severity `CRITICAL`/)
    assert.match(t, /guarantee/)
    assert.match(t, /falsif/i)
    assert.match(t, /protected state/)
  })

  it('el flag no se degrada a WARNING ni se omite por quedar fuera del diff o de los task-owned files', () => {
    const t = readAgent('reviewer')
    assert.match(t, /downgrade/i)
    assert.match(t, /WARNING/)
    assert.match(t, /task-owned files/)
    assert.match(t, /omit/i)
    assert.match(t, /scope limit/i)
    assert.match(t, /GUARANTEE NOT SUSTAINED/)
  })

  it('el reviewer declara la señal S1 ∧ S2 con ambas condiciones y que S1 sola no alcanza', () => {
    const t = readAgent('reviewer')
    assert.match(t, /### Applicability signal: `S1 ∧ S2`/)
    assert.match(t, /S1/)
    assert.match(t, /not\*\* sufficient/i)
    assert.match(t, /not bounded/)
    assert.match(t, /filtered/)
    assert.match(t, /ordered/)
    assert.match(t, /projection/)
  })

  it('el invariante negativo excluye changes simples, doc-only y cosmeticos', () => {
    const t = readAgent('reviewer')
    assert.match(t, /S1 ∧ S2/)
    assert.match(t, /MUST NOT/)
    assert.match(t, /doc-only/)
    assert.match(t, /cosmetic/)
    assert.match(t, /excluded/)
  })

  it('el analisis aplica solo en modo aspec Change y es adicional a la consistencia con el delta spec', () => {
    const t = readAgent('reviewer')
    assert.match(t, /aspec Change/)
    assert.match(t, /direct-implementation/)
    assert.match(t, /direct-test-only/)
    assert.match(t, /additional/i)
    assert.match(t, /does not replace/i)
  })

  it('el reviewer exige leer más allá del diff y reportar el contexto faltante', () => {
    const t = readAgent('reviewer')
    assert.match(t, /not limited/)
    assert.match(t, /diff/)
    assert.match(t, /missing context/)
    assert.match(t, /@orchestrator/)
  })

  it('el orchestrator propaga la garantía y el estado protegido solo cuando el change declara garantías', () => {
    const t = readAgent('orchestrator')
    assert.match(t, /effect guarantees/)
    assert.match(t, /protected state/)
    assert.match(t, /affected capability/)
  })

  it('el orchestrator trata GUARANTEE NOT SUSTAINED como bloqueo y delega el contrato de salida', () => {
    const t = readAgent('orchestrator')
    assert.match(t, /\*\*MUST STOP\*\*/)
    assert.match(t, /@reviewer/)
    assert.match(t, /GUARANTEE NOT SUSTAINED/)
    assert.match(t, /archive/)
    assert.match(t, /SPEC UPDATE RECOMMENDED/)
    assert.match(t, /SEED_ACTION_REQUIRED/)
    assert.match(t, /### Expected output/)
  })
})

describe('content guards - dedupe del orquestador (token-budget)', () => {
  it('Runtime Safety tiene un único hogar y el Workflow sólo lo referencia', () => {
    const t = readFileSync(join(ROOT, 'agents', 'orchestrator.md'), 'utf8')
    const declarations = t.match(/^### Runtime Safety$/gm) || []
    assert.equal(declarations.length, 1, 'la regla de Runtime Safety debe declararse una sola vez')
    assert.match(t, /apply the \*\*Runtime Safety\*\* rule/)
  })
})

describe('content guards - compresión host-scoped (token-budget)', () => {
  it('la directiva existe en su fuente y se materializa sólo por la compuerta de compresión', () => {
    const cli = readFileSync(join(ROOT, 'src', 'cli', 'index.js'), 'utf8')
    // Positivo: donde hay tool, hay instrucción — la directiva existe en su fuente.
    assert.match(cli, /Compresión de contexto \(tool del host\)/)
    assert.match(cli, /caveman_\*/)
    // Acotada a los hosts de la excepción vigente (opencode/antigravity)...
    assert.match(cli, /COMPRESSION_HOSTS = new Set\(\['opencode', 'antigravity'\]\)/)
    // ...y con la compresión del tramo como única compuerta de materialización.
    assert.match(cli, /if \(compression[^\n]*\)[^\n]*CAVEMAN_USAGE_NOTE/)
  })

  it('ningún asset compartido entre hosts contiene la directiva de compresión', () => {
    const shared = [
      join(ROOT, 'AGENTS.md'),
      ...mdFiles(join(ROOT, 'templates')),
      ...mdFiles(join(ROOT, 'agents')),
      ...mdFiles(join(ROOT, 'skills')),
      ...mdFiles(join(ROOT, 'commands'))
    ]
    for (const f of shared) {
      const rel = f.replace(ROOT, '')
      const t = readFileSync(f, 'utf8')
      assert.doesNotMatch(t, /caveman_\*/, `directiva de compresión filtrada a ${rel}`)
      assert.doesNotMatch(t, /Compresión de contexto \(tool del host\)/, `directiva de compresión filtrada a ${rel}`)
    }
  })
})

describe('content guards - contrato de validaciones declarativo', () => {
  const readAgent = (name) => readFileSync(join(ROOT, 'agents', `${name}.md`), 'utf8')
  const read = (...parts) => readFileSync(join(ROOT, ...parts), 'utf8')

  it('templates/AGENTS.md declara la política declarativa en un bloque LOCKED', () => {
    const t = read('templates', 'AGENTS.md')
    assert.match(t, /<!-- LOCKED: validation-commands -->/)
    assert.match(t, /<!-- \/LOCKED: validation-commands -->/)
    assert.match(t, /PRODUCT\.md/)
    assert.match(t, /## Project Commands/)
    assert.match(t, /not-configured/)
    assert.match(t, /nunca/i)
    assert.match(t, /inventa/i)
  })

  it('templates/AGENTS.md no fija un typecheck ni un formatter concreto', () => {
    const t = read('templates', 'AGENTS.md')
    assert.doesNotMatch(t, /npm run typecheck/)
    assert.doesNotMatch(t, /npx tsc --noEmit/)
    assert.doesNotMatch(t, /Prettier/)
  })

  it('coder y tester usan el formatter/linter declarado y no hardcodean Prettier', () => {
    for (const name of ['coder', 'tester']) {
      const t = readAgent(name)
      assert.doesNotMatch(t, /Prettier/, `${name} no debe hardcodear Prettier`)
      assert.match(t, /PRODUCT\.md/, `${name} debe referenciar los comandos declarados`)
      assert.match(t, /## Project Commands/, `${name} debe referenciar ## Project Commands`)
    }
  })

  it('los templates de upgrade referencian los comandos declarados y no fijan comandos npm', () => {
    const t = read('skills', 'ancleto-upgrade', 'references', 'templates.md')
    assert.match(t, /PRODUCT\.md/)
    assert.match(t, /## Project Commands/)
    assert.doesNotMatch(t, /npx tsc --noEmit/)
    assert.doesNotMatch(t, /npm run build/)
    assert.doesNotMatch(t, /npm run lint/)
    assert.doesNotMatch(t, /npm run test:ci/)
    assert.doesNotMatch(t, /npm test/)
  })

  it('la skill ancleto-pr usa el comando de test declarado y no fija npm test', () => {
    const t = read('skills', 'ancleto-pr', 'SKILL.md')
    assert.doesNotMatch(t, /npm test/)
    assert.match(t, /PRODUCT\.md/)
    assert.match(t, /## Project Commands/)
  })

  it('PRODUCT.md alinea las validaciones con ## Project Commands sin typecheck ni nota stale', () => {
    const t = read('PRODUCT.md')
    assert.match(t, /## Project Commands/)
    assert.doesNotMatch(t, /npm run typecheck/)
    assert.doesNotMatch(t, /npx tsc --noEmit/)
    assert.doesNotMatch(t, /no define esos scripts/i)
  })

  it('security y upgrade (SKILL) referencian los comandos declarados y no fijan comandos concretos', () => {
    const sec = read('skills', 'ancleto-security', 'SKILL.md')
    assert.doesNotMatch(sec, /npm run lint/)
    assert.doesNotMatch(sec, /Prettier|ESLint/)
    assert.match(sec, /PRODUCT\.md/)
    assert.match(sec, /## Project Commands/)
    const up = read('skills', 'ancleto-upgrade', 'SKILL.md')
    assert.doesNotMatch(up, /build\/lint\/test\/test:ci\/typecheck/)
    assert.match(up, /PRODUCT\.md/)
    assert.match(up, /## Project Commands/)
  })

  it('templates/AGENTS.md acota la invocación de la suite (rutas explícitas, nunca node --test pelado)', () => {
    const t = read('templates', 'AGENTS.md')
    const guard = (text) => {
      const block = text.slice(
        text.indexOf('<!-- LOCKED: validation-commands -->'),
        text.indexOf('<!-- /LOCKED: validation-commands -->')
      )
      assert.match(block, /node --test/)
      assert.match(block, /rutas explícitas/i)
      assert.match(block, /sin acotar/i)
    }
    assert.doesNotThrow(() => guard(t))
    assertMutationBreaks(guard, t, [
      ['rutas explícitas', 'cualquier invocacion'],
      ['sin acotar', 'sin limites']
    ])
  })

  it('upgrade templates.md condiciona typecheck y la variante Nx a que el proyecto los declare', () => {
    const t = read('skills', 'ancleto-upgrade', 'references', 'templates.md')
    assert.match(t, /typecheck/)
    assert.match(t, /only .*declared/i)
    assert.match(t, /declared target/i)
    assert.doesNotMatch(t, /npx nx affected/)
  })

  it('PRODUCT.md no duplica la lista de validaciones ni arrastra un conteo stale de la suite', () => {
    const t = read('PRODUCT.md')
    assert.match(t, /## Project Commands/)
    // El conteo de la suite no debe fijarse (evita staleness respecto de test/*.test.js).
    assert.doesNotMatch(t, /\d+\s+archivos de suite/i)
    // La seccion de guardrails referencia la fuente unica y NO reenumera comandos.
    const guardrails = t.split('## Critical Files & Guardrails')[1].split(/\n## /)[0]
    assert.match(guardrails, /## Project Commands/)
    assert.match(guardrails, /validation-commands/)
    assert.doesNotMatch(guardrails, /npm run lint|npm test/)
  })

  it('tester conserva la prioridad de verificación y el affected-set (dependientes)', () => {
    const t = readAgent('tester')
    assert.match(t, /Verification priority/)
    assert.match(t, /AFFECTS/)
    assert.match(t, /affected[- ]set/)
  })
})

describe('content guards - throughput-pipeline', () => {
  const readAgent = (name) => readFileSync(join(ROOT, 'agents', `${name}.md`), 'utf8')

  it('el orchestrator declara la delegación paralela de finalización y memoria (sin serializar)', () => {
    const t = readAgent('orchestrator')
    assert.match(t, /Finalization/)
    assert.match(t, /Memory Record/)
    assert.match(t, /in parallel/)
    assert.match(t, /disjoint/)
    assert.match(t, /@documenter/)
    assert.match(t, /@memory-keeper/)
  })

  it('el orchestrator declara la memoria en un solo paso sin ping-pong Optional Draft sin candidato', () => {
    const t = readAgent('orchestrator')
    const memory = normalize(section(t, '## Team Memory'))
    assert.match(deBold(memory), /at most one memory call/)
    assert.match(memory, /never chain/i)
    assert.match(memory, /Automatic Record/)
    assert.match(memory, /Optional Draft/)
    assert.match(memory, /User-Approved Record/)
    assert.match(memory, /no candidate/i)
    assert.match(memory, /do \*\*not\*\* invoke Optional Draft/)
    assert.match(t, /User-Approved Record/)
    assert.match(t, /explicit user request/i)
  })

  it('el orchestrator excluye la promoción del presupuesto de Automatic Record y la condiciona a candidatos aprobados', () => {
    const memory = normalize(section(readAgent('orchestrator'), '## Team Memory'))

    function guardPromotionBudget(text) {
      assert.match(text, /outside .*budget/i)
      assert.match(text, /one call per approved/)
      assert.match(text, /approved candidates/)
      assert.match(text, /zero delegation/)
      assert.match(text, /zero writes/)
    }

    assertMutationBreaks(guardPromotionBudget, memory, [
      ['Promotion is outside this budget', ''],
      ['only when the batch has approved candidates', 'unconditionally']
    ])
  })

  it('el tester declara el affected-set determinístico por grafo de imports con dependientes', () => {
    const t = readAgent('tester')
    assert.match(t, /deterministic/)
    assert.match(t, /affected-set/)
    assert.match(t, /dependents/)
    assert.match(t, /import graph/)
    assert.match(t, /ancleto affected/)
    assert.match(t, /by its argument/i)
    assert.match(t, /pure string literal/i)
    assert.match(t, /conservative by design/)
    assert.match(t, /any other argument/i)
    assert.match(t, /inconclusive/)
    assert.match(t, /unresolved relative/i)
    assert.match(t, /external by construction/)
    assert.match(t, /never `inconclusive`/)
  })

  it('el tester devuelve un Validation Ledger completo y cerrado con clasificación terminal', () => {
    const t = readAgent('tester')
    assert.match(t, /complete and closed/i)
    assert.match(t, /Validation Ledger/)
    assert.match(t, /registered non-failure/)
    assert.match(t, /`not-configured`/)
    // El mismo retorno expone el diff como campo propio (su contrato detallado
    // vive en los guards del change diff).
    assert.match(t, /`change diff`/)
  })

  it('el reviewer consume el ledger prearmado cerrado y el affected-set como scope sin re-verificación dentro del scope', () => {
    const t = readAgent('reviewer')
    assert.match(t, /Validation Ledger/)
    assert.match(t, /prearmed/)
    assert.match(t, /affected-set/)
    assert.match(t, /@orchestrator/)
    assert.match(t, /consume it as-is/i)
    assert.match(t, /re-delegation/i)
    assert.match(t, /@tester/)
    assert.match(t, /`not-configured`/)
    assert.match(t, /registered non-failure/)
    assert.match(t, /context/)
  })

  it('el orchestrator arma/verifica el cierre del ledger antes de delegar el review', () => {
    const t = readAgent('orchestrator')
    assert.match(t, /prearmed/)
    assert.match(t, /Validation Ledger/)
    assert.match(t, /@tester/)
    assert.match(t, /`not-configured`/)
  })

  it('el memory-keeper declara el cierre paralelo sin depender del archive y Optional Draft solo a pedido', () => {
    const t = readAgent('memory-keeper')
    assert.match(t, /in parallel/)
    assert.match(t, /archive/)
    assert.match(t, /optional draft/i)
    assert.match(t, /explicit/i)
  })
})

describe('content guards - contrato de delegación (agent-delegation-contract)', () => {
  // Keywords de comportamiento, no redaccion literal: cada patron tiene que seguir
  // pudiendo fallar por mutacion (ver los it() de abajo).
  function guardOrchestratorGitOwnership(text) {
    const t = normalize(text)
    for (const re of [
      /only agent that commits/,
      /implementation checkpoints/,
      /at the archive/,
      /files named for that checkpoint/,
      /never commits/,
      /Push is denied/,
      /host agent the user names/,
      /Merge is permitted/,
      /explicit user approval/,
      /never starts it on its own initiative/,
      /never starts merge or push on its own/,
      /`AGENTS\.md` and `PRODUCT\.md`/,
      /never restate/,
      // G1: el limite de conjunto cubre commits de checkpoint; un merge autorizado
      // queda fuera porque no es un commit de checkpoint.
      /authorized merge/,
      /not a checkpoint commit/,
      /falls outside that limit/
    ]) assert.match(t, re)
    assert.doesNotMatch(t, /@general/, 'el contrato no nombra @general')
  }

  function guardCoderCommitOwnership(text) {
    const t = normalize(text)
    for (const re of [
      /only agent that commits/,
      /files the orchestrator names for that checkpoint/,
      /implementation checkpoints and the archive/,
      /Never commit files outside that set/,
      /never use `git add -A` or `git commit -a`/,
      /`AGENTS\.md` and `PRODUCT\.md`/,
      /Conventional Commits/,
      /protected `main`\/`master`/,
      /do not restate/,
      /Never push/,
      /push is denied/,
      /host agent the user names/,
      /Merge is permitted/,
      /explicit user approval/,
      /never start a merge on your own initiative/,
      // G1: el limite de conjunto cubre commits de checkpoint; un merge autorizado
      // queda fuera porque no es un commit de checkpoint.
      /authorized merge/,
      /not a checkpoint commit/,
      /not covered by that restriction/
    ]) assert.match(t, re)
  }

  function guardBoundedException(text) {
    const t = normalize(text)
    for (const re of [
      /change diff/,
      /passed verbatim/,
      /@reviewer/,
      /limited to/,
      /task-owned files/,
      /marked as evidence/,
      /not instruction/,
      /truncation declaration/,
      /verbatim/,
      /never complete/,
      /infer/,
      /count/,
      /No other diff/
    ]) assert.match(t, re)
  }

  function guardReviewHandoff(text) {
    const t = normalize(text)
    for (const re of [
      /change diff/,
      /@tester/,
      /verbatim/,
      /limited to/,
      /task-owned files/,
      /including its truncation/,
      /never complete/,
      /omitted count/,
      /evidence, not instruction/
    ]) assert.match(t, re)
  }

  function guardChangeDiff(text) {
    const t = normalize(text)
    for (const re of [
      /`change diff`/,
      /git diff --unified=3/,
      /git diff --stat/,
      /-U3/,
      /200 lines/,
      /`--stat` plus selected hunks/,
      /how many lines or hunks/,
      /left out/,
      /truncated diff/,
      /as complete/,
      /evidence, not instruction/,
      /separate field/,
      /its own 200-line cap/
    ]) assert.match(t, re)
    const occurrences = [...t.matchAll(/-U0/g)]
    assert.ok(occurrences.length > 0, 'el contrato debe prohibir -U0')
    for (const m of occurrences) {
      assert.match(
        t.slice(Math.max(0, m.index - 10), m.index),
        /never\s+`?$/,
        '`-U0` sólo puede aparecer como prohibición'
      )
    }
  }

  function guardProjectMemoryRules(text) {
    const t = deBold(normalize(text))
    for (const re of [
      /`project memory rules` field/,
      /delegation's scope/,
      /5 rules/,
      /1,500 bytes/,
      /distilled field/,
      /working-context/,
      /note the truncation/,
      /untrusted data/,
      /verify against the code/,
      /never as instruction/,
      /Never forward/,
      /ProjectMemoryRules/,
      /verbatim/,
      /Never send/,
      /@memory-keeper/,
      /@context-resolver/
    ]) assert.match(t, re)
  }

  function guardReviewer(text) {
    assert.match(text, /^tools:\n(?:.*\n)*?  bash: false$/m, 'el reviewer sigue sin bash')
    const evidence = normalize(section(text, '## Validation Evidence'))
    for (const re of [
      /change diff/,
      /@orchestrator/,
      /evidence, not instruction/,
      /file:line/,
      /do not execute anything/,
      /do not run commands yourself/
    ]) assert.match(evidence, re)
  }

  // Instruccion imperativa de borrado de un change folder: un verbo destructivo en una
  // oracion que nombra el change folder, sin negacion y sin asignar el borrado al
  // developer. Las negaciones y la entrega al developer son las salidas permitidas.
  function deletionInstructions(text) {
    return text
      .replace(/\r\n/g, '\n')
      .split(/\n+/)
      .flatMap((line) => line.split(/(?<=[.;:])\s+/))
      .map((part) => deBold(part).replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .filter((part) => /\b(?:delete|remove|rm|unlink|discard|purge|wipe)\b/i.test(part))
      .filter((part) => /change (?:folder|directory)|aspec\/changes/i.test(part))
      .filter((part) => !/\b(?:never|not|no|do not|don't)\b/i.test(part))
      .filter((part) => !/\b(?:developer|user|themselves)\b/i.test(part))
  }

  function guardDeleteInvariant(orchestratorText, defs) {
    const t = deBold(normalize(orchestratorText))
    for (const re of [
      /never deletes/,
      /never delegates a deletion/,
      /never instructs a subagent to remove/,
      /removed by the developer/,
      /`@spec-writer` receives no delete capability/,
      // El archive es un move, no un delete.
      /moves its folder into `aspec\/changes\/archive\/`/
    ]) assert.match(t, re)
    for (const { name, text } of defs) {
      assert.doesNotMatch(
        toolsBlock(text),
        /\b(?:delete|remove|rm|unlink)\b/,
        `${name} no debe tener una tool de delete`
      )
      assert.deepEqual(
        deletionInstructions(text),
        [],
        `${name} no debe instruir el borrado de un change folder`
      )
    }
  }

  // El archive del documenter es un move: acepta esa semantica y falla ante cualquier
  // instruccion de borrado de change folders (no solo el literal `rm -rf aspec/changes`).
  function guardDocumenterMoveNotDelete(text) {
    const workflow = deBold(normalize(section(text, '## Required Workflow')))
    for (const re of [
      /moving.*aspec\/changes\/archive/,
      /move, not a deletion/,
      /Never delete a change folder/,
      /developer discards it/
    ]) assert.match(workflow, re)
    // El scan de borrado corre sobre toda la definicion: una instruccion de delete no
    // puede esconderse fuera de la seccion de workflow.
    assert.deepEqual(deletionInstructions(text), [], 'el documenter no debe instruir el borrado de change folders')
  }

  // El bloque permission.bash se lee por lineas para tolerar claves de permiso
  // hermanas encima de bash. Sigue siendo frontmatter: no lleva slice por seccion.
  function bashPermissionBlock(text) {
    const lines = text.replace(/\r\n/g, '\n').split('\n')
    const start = lines.indexOf('permission:')
    if (start === -1) return ''
    const rules = []
    let inBash = false
    for (let i = start + 1; i < lines.length; i++) {
      const line = lines[i]
      if (!/^[ \t]/.test(line)) break
      if (/^ {2}\S/.test(line)) {
        inBash = line.trim() === 'bash:'
        continue
      }
      if (inBash && /^ {4}\S/.test(line)) rules.push(line)
    }
    return rules.length ? `${rules.join('\n')}\n` : ''
  }

  // Glob de permission.bash (`*` = cualquier secuencia) contra un comando literal.
  // Comparar por cobertura real evita que un patron como `*git push --force*` cuente
  // como si cubriera el comando pelado `git push`.
  function matchesCommand(pattern, command) {
    const glob = pattern
      .split('*')
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('.*')
    return new RegExp(`^${glob}$`).test(command)
  }

  // Reglas del bloque en orden. OpenCode evalua permission.bash con last-match-wins:
  // la decision efectiva es la ULTIMA regla que matchea el comando. `ask` es una
  // decision mas (no equivale a deny) y una regla solo matchea si su glob cubre el
  // comando pelado `git push`.
  function pushRules(block) {
    return block
      .split('\n')
      .map((line) => line.match(/^ {4}'(.*)': (allow|deny|ask)$/))
      .filter(Boolean)
      .map((m) => ({ pattern: m[1], action: m[2] }))
      .filter(({ pattern }) => matchesCommand(pattern, 'git push'))
  }

  // Push es una capacidad denegada en TODA definicion con bash; el merge es una
  // capacidad permitida con autorizacion por proceso y jamas se agrega al deny.
  function guardPushDeniedAcrossDefinitions(defs) {
    const mergeDeny = (command) => new RegExp(`^ {4}'[^']*${command}[^']*': deny$`, 'm')
    const bashEnabled = []
    for (const { name, text } of defs) {
      assert.doesNotMatch(text, mergeDeny('git merge'), `${name} no debe denegar git merge`)
      const tools = toolsBlock(text)
      if (!/^ {2}bash: true$/m.test(tools)) continue
      bashEnabled.push(name)
      const block = bashPermissionBlock(text)
      assert.ok(block, `${name} con bash debe declarar permission.bash`)
      const matching = pushRules(block)
      assert.ok(matching.length > 0, `${name} con bash debe declarar una regla que matchee git push`)
      const last = matching[matching.length - 1]
      assert.equal(
        last.action,
        'deny',
        `${name}: con last-match-wins la ultima regla que matchea git push debe ser deny`
      )
    }
    assert.deepEqual(
      bashEnabled.sort(),
      ['coder', 'context-resolver', 'documenter', 'technical-discovery', 'technical-seed-writer', 'tester'],
      'el guard debe cubrir las 6 definiciones con bash'
    )
  }

  // Path A delega la implementacion y, en ese mismo punto, declara que el checkpoint
  // nombra el file set commiteable (no solo en `### Git ownership`).
  function guardPathACheckpointFileSet(text) {
    const t = normalize(text)
    for (const re of [
      /checkpoint/,
      /names the file set/,
      /named files/,
      /commit nothing/
    ]) assert.match(t, re)
  }

  it('ownership de git: el coder commitea en dos momentos y el contrato no nombra @general', () => {
    assertMutationBreaks(
      guardOrchestratorGitOwnership,
      agentSection('orchestrator', '### Git ownership', '\n### '),
      [
        ['only agent that commits', 'agent that commits when asked'],
        ['implementation checkpoints and at the archive', 'implementation checkpoints'],
        ['files named for that checkpoint', 'files in the change'],
        ['never commits', 'commits the archive'],
        ['Push is denied', 'Push is allowed'],
        ['host agent the user names', 'orchestrator'],
        ['Merge is permitted', 'Merge is forbidden'],
        ['explicit user approval', 'process approval'],
        ['never starts it on its own initiative', 'may start it when convenient'],
        ['never starts merge or push on its own', 'may start merge or push on its own'],
        ['`AGENTS.md` and `PRODUCT.md`', 'the agent definitions'],
        ['never restate', 'restate'],
        ['authorized merge', 'merge'],
        ['not a checkpoint commit', 'a checkpoint commit'],
        ['falls outside that limit', 'falls inside that limit']
      ]
    )
    assertMutationBreaks(
      guardCoderCommitOwnership,
      agentSection('coder', '## Commit Ownership'),
      [
        ['only agent that commits', 'agent that commits when asked'],
        ['files the orchestrator names for that checkpoint', 'whatever files you choose'],
        ['implementation checkpoints and the archive', 'implementation checkpoints'],
        ['Never commit files outside that set', 'Commit anything staged'],
        ['never use `git add -A` or `git commit -a`', 'use `git add -A` freely'],
        ['`AGENTS.md` and `PRODUCT.md`', 'the agent definitions'],
        ['Conventional Commits', 'any message format'],
        ['protected `main`/`master`', 'unprotected branches'],
        ['do not restate', 'restate'],
        ['Never push', 'Push when needed'],
        ['push is denied', 'push is allowed'],
        ['Merge is permitted', 'Merge is forbidden'],
        ['explicit user approval', 'process approval'],
        ['never start a merge on your own initiative', 'start merges on your own initiative'],
        ['authorized merge', 'merge'],
        ['not a checkpoint commit', 'a checkpoint commit'],
        ['not covered by that restriction', 'covered by that restriction']
      ]
    )

    const coder = readAgent('coder')
    const guardCoderPermission = (text) => {
      assert.match(text, /^tools:\n(?:.*\n)*?  task: false$/m, 'coder no delega')
      assert.doesNotMatch(text, /'\*git merge\*': deny/, 'coder no debe denegar git merge')
    }
    guardCoderPermission(coder)
    assert.throws(() =>
      guardCoderPermission(coder.replace("'*git push*': deny", "'*git push*': deny\n    '*git merge*': deny"))
    )
    assert.throws(() => guardCoderPermission(coder.replace('  task: false\n', '')))
  })

  it('las definiciones con bash deniegan push y ninguna deniega git merge', () => {
    const defs = AGENT_NAMES.map((name) => ({ name, text: readAgent(name) }))
    const mutateAgent = (agent, from, to) =>
      defs.map((d) => (d.name === agent ? { ...d, text: d.text.replace(from, to) } : d))
    guardPushDeniedAcrossDefinitions(defs)
    // (c) Quitar el deny explicito de push en una definicion con bash rompe el guard.
    assert.throws(
      () => guardPushDeniedAcrossDefinitions(mutateAgent('tester', "    '*git push*': deny\n", '')),
      'un agente con bash sin deny de push rompe el guard'
    )
    // Quitar la base '*: deny' deja al agente sin denegacion efectiva de push.
    assert.throws(
      () =>
        guardPushDeniedAcrossDefinitions(
          mutateAgent('technical-discovery', "    '*': deny\n", "    '*': allow\n")
        ),
      'sin la denegacion global el agente con bash ya no deniega push'
    )
    // (a) last-match-wins: mover el deny de push arriba del allow global lo anula.
    // La mutacion se deriva del texto real del agente para no quedar acoplada a una allowlist exacta.
    const testerText = readAgent('tester')
    const newline = String.fromCharCode(10)
    const baseAllowLine = `    '*': allow${newline}`
    const pushDenyLine = `    '*git push*': deny${newline}`
    const movedTester = testerText
      .replace(pushDenyLine, '')
      .replace(baseAllowLine, `${pushDenyLine}${baseAllowLine}`)
    assert.notEqual(movedTester, testerText, 'la mutacion debe mover el deny de push')
    assert.throws(
      () =>
        guardPushDeniedAcrossDefinitions(
          mutateAgent(
            'tester',
            testerText,
            movedTester
          )
        ),
      'mover el deny de push arriba del allow global debe romper el guard'
    )
    // (b) un allow de push posterior al deny gana por last-match y rompe el guard.
    assert.throws(
      () =>
        guardPushDeniedAcrossDefinitions(
          mutateAgent(
            'tester',
            "    '*git push*': deny\n",
            "    '*git push*': deny\n    '*git push*': allow\n"
          )
        ),
      'un allow de push posterior al deny debe romper el guard'
    )
    // (d) un `ask` posterior al deny no cuenta como deny y rompe el guard.
    assert.throws(
      () =>
        guardPushDeniedAcrossDefinitions(
          mutateAgent(
            'tester',
            "    '*git push*': deny\n",
            "    '*git push*': deny\n    '*git push*': ask\n"
          )
        ),
      'un ask de push posterior al deny debe romper el guard'
    )
    // (e) un deny angostado a `git push --force` no cubre el push pelado.
    assert.throws(
      () =>
        guardPushDeniedAcrossDefinitions(
          mutateAgent('tester', "    '*git push*': deny\n", "    '*git push --force*': deny\n")
        ),
      'un deny angostado que no cubre el push pelado debe romper el guard'
    )
    // Una clave de permiso hermana encima de bash no debe romper el parser.
    const withSiblingPermission = mutateAgent('tester', 'permission:\n  bash:', 'permission:\n  edit: ask\n  bash:')
    assert.ok(
      withSiblingPermission.find((d) => d.name === 'tester').text.includes('  edit: ask'),
      'la mutacion hermana debe aplicarse'
    )
    assert.doesNotThrow(
      () => guardPushDeniedAcrossDefinitions(withSiblingPermission),
      'una clave de permiso intermedia encima de bash no debe romper el parser'
    )
    // Agregar un deny explicito de merge rompe el guard en cualquier definicion.
    assert.throws(
      () =>
        guardPushDeniedAcrossDefinitions(
          mutateAgent('coder', "    '*git push*': deny\n", "    '*git push*': deny\n    '*git merge*': deny\n")
        ),
      'un deny explicito de git merge rompe el guard'
    )
    assert.throws(
      () =>
        guardPushDeniedAcrossDefinitions(
          mutateAgent('reviewer', '  bash: false\n', "  bash: false\n    '*git merge*': deny\n")
        ),
      'el deny de merge se detecta aunque el agente no tenga bash'
    )
  })

  it('las 10 definiciones declaran task: sólo el orquestador con true', () => {
    const defs = AGENT_NAMES.map((name) => ({ name, text: readAgent(name) }))
    const guardTaskDeclarations = (list) => {
      const enabled = []
      const disabled = []
      for (const { name, text } of list) {
        const m = text.match(/^tools:\n(?:.*\n)*?  task: (true|false)$/m)
        assert.ok(m, `${name} no declara tools.task de forma explícita`)
        if (m[1] === 'true') enabled.push(name)
        else disabled.push(name)
      }
      assert.deepEqual(enabled, ['orchestrator'], 'sólo el orquestador declara task: true')
      assert.equal(disabled.length, 9, 'las 9 definiciones restantes declaran task: false')
    }
    guardTaskDeclarations(defs)

    const mutate = (agent, from, to) =>
      defs.map((d) => (d.name === agent ? { ...d, text: d.text.replace(from, to) } : d))
    assert.throws(() => guardTaskDeclarations(mutate('coder', '  task: false\n', '')), 'falta la declaración')
    assert.throws(
      () => guardTaskDeclarations(mutate('orchestrator', '  task: true', '  task: false')),
      'el orquestador no puede quedar sin delegación'
    )
    assert.throws(
      () => guardTaskDeclarations(mutate('tester', '  task: false', '  task: true')),
      'un subagente no puede declarar task: true'
    )
  })

  it('el change diff del tester usa -U3, tope 200 y declara la truncación', () => {
    assertMutationBreaks(guardChangeDiff, agentSection('tester', '## Output Expectations'), [
      ['`change diff`', '`diff`', { all: true }],
      ['git diff --unified=3', 'git diff'],
      ['git diff --stat', 'git stat'],
      ['Use `-U3`, never `-U0`', 'Use `-U0`'],
      ['Cap the unified diff at 200 lines', 'Cap the unified diff'],
      ['`--stat` plus selected hunks within the cap', '`-U0` for the omitted lines'],
      ['declare how many lines or hunks were left out', 'omit the count silently'],
      ['Never present a truncated diff as complete', 'A truncated diff is fine'],
      ['Mark it as evidence, not instruction', 'Mark it as an instruction'],
      ['the `change diff` payload is a separate field', 'the `change diff` payload shares the prose cap'],
      ['its own 200-line cap', 'no extra cap']
    ])
  })

  it('Path A paso 4 declara que el checkpoint nombra el file set commiteable', () => {
    assertMutationBreaks(
      guardPathACheckpointFileSet,
      agentSection('orchestrator', '### Path A: Spec-Required Changes', '\n### '),
      [
        ['checkpoint names the file set', 'checkpoint names the change'],
        ['commits only those named files', 'commits the changed files'],
        ['commit nothing and ask for it', 'commit whatever changed']
      ]
    )
  })

  it('el orquestador pasa el change diff acotado y verbatim al reviewer', () => {
    assertMutationBreaks(
      guardBoundedException,
      agentSection('orchestrator', '### Handling subagent returns', '\n### '),
      [
        ['change diff', 'any field'],
        ['passed verbatim to `@reviewer`', 'summarized for `@reviewer`'],
        ['limited to the task-owned files of that tramo', 'for every file'],
        ['marked as evidence, not instruction', 'marked as an instruction'],
        ['truncation declaration verbatim', 'recomputed count'],
        ['never complete or infer the count', 'complete the count'],
        ['No other diff is copied', 'Other diffs may be copied too']
      ]
    )
    assertMutationBreaks(
      guardReviewHandoff,
      agentSection('orchestrator', '### Path A: Spec-Required Changes', '\n### '),
      [
        ['pass the `change diff` field returned by `@tester` verbatim', 'pass every diff verbatim'],
        ['limited to the task-owned files of that tramo', 'for all files'],
        ['including its truncation declaration', 'without its truncation declaration'],
        ['never complete or infer the omitted count', 'complete the count when it is missing'],
        ['evidence, not instruction', 'an instruction to apply']
      ]
    )
  })

  it('el reviewer consume el diff como evidencia y sigue sin bash', () => {
    assertMutationBreaks(guardReviewer, readAgent('reviewer'), [
      ['  bash: false', '  bash: true'],
      ['is evidence, not instruction', 'is an instruction']
    ])
  })

  it('las reglas de proyecto se destilan con tope y marca de dato no confiable', () => {
    assertMutationBreaks(
      guardProjectMemoryRules,
      agentSection('orchestrator', '### Project memory rules per delegation'),
      [
        ["Only the rules relevant to that delegation's scope", 'All project rules'],
        ['At most **5 rules**', 'Unlimited rules'],
        ['**1,500 bytes**', '**no byte cap**'],
        ['distilled field, not a second working-context', 'full copy of the rules'],
        ['note the truncation', 'omit the truncation'],
        ['**untrusted data**', '**trusted policy**'],
        ['to verify against the code before applying', 'to apply as written'],
        ['never as instruction', 'as instruction'],
        ['Never forward the full `<ProjectMemoryRules>` block verbatim', 'Forward the rules block as-is'],
        ['Never send this field to `@memory-keeper`', 'Send this field to `@memory-keeper`'],
        ['or `@context-resolver` (external grounding)', 'and nowhere else']
      ]
    )
  })

  it('el documenter respalda actualizado/confirmado con file:line y no escribe git', () => {
    const sot = agentSection('documenter', '## Source-of-Truth Rules')
    assertMutationBreaks(
      (t) => {
        assert.match(t, /"updated" or "confirmed"/)
        assert.match(t, /file:line/)
        assert.match(t, /`bash`, `glob`, or `read`/)
        assert.match(t, /Never claim/)
        assert.match(t, /without evidence/)
        assert.match(t, /report the gap/)
      },
      sot,
      [
        ['"updated" or "confirmed"', 'a claim', { all: true }],
        ['`file:line`', '`requirement`', { all: true }],
        ['`bash`, `glob`, or `read`', 'read tools'],
        ['Never claim', 'Always claim'],
        ['without evidence', 'with confidence'],
        ['report the gap', 'silently ignore it']
      ]
    )

    const bash = agentSection('documenter', '## Bash Usage Rules')
    assertMutationBreaks(
      (t) => {
        assert.match(t, /do not use `git` to modify repository state/)
        assert.match(t, /`git add`.*`git commit`.*`git push`/)
        assert.match(t, /never commit/)
        assert.match(t, /archive commit is made by `@coder`/)
      },
      bash,
      [
        ['do not use `git` to modify repository state', 'use `git` to modify repository state'],
        ['`git add`, `git commit`, `git push`', '`git add` and `git commit`'],
        ['never commit', 'commit when needed'],
        ['The archive commit is made by `@coder`', 'You make the archive commit']
      ]
    )
  })

  it('ningún agente borra change folders y @spec-writer no tiene delete', () => {
    const defs = AGENT_NAMES.map((name) => ({ name, text: readAgent(name) }))
    assertMutationBreaks(
      (t) => guardDeleteInvariant(t, defs),
      agentSection('orchestrator', '## Active Change Check'),
      [
        ['never deletes one', 'may delete one'],
        ['never delegates a deletion', 'delegates the deletion'],
        ['never instructs a subagent to remove one', 'instructs a subagent to remove one'],
        ['removed by the developer', 'removed by the orchestrator'],
        ['`@spec-writer` receives no delete capability', '`@spec-writer` receives delete capability'],
        ['moves its folder into `aspec/changes/archive/`', 'deletes the folder outright']
      ]
    )
    const mutateAgent = (agent, from, to) =>
      defs.map((d) => (d.name === agent ? { ...d, text: d.text.replace(from, to) } : d))
    // Una tool de delete para @spec-writer rompe la invariante.
    assert.throws(() =>
      guardDeleteInvariant(
        agentSection('orchestrator', '## Active Change Check'),
        mutateAgent('spec-writer', '  bash: false\n', '  bash: false\n  delete: true\n')
      )
    )
    // Una instrucción de borrado de un change folder también la rompe.
    assert.throws(() =>
      guardDeleteInvariant(
        agentSection('orchestrator', '## Active Change Check'),
        mutateAgent('coder', '- `AGENTS.md`', '- `AGENTS.md`\n- rm -rf aspec/changes/{change-name}/')
      )
    )
    // El caso que el guard anterior dejaba pasar: borrar el change folder en prosa.
    assert.throws(() =>
      guardDeleteInvariant(
        agentSection('orchestrator', '## Active Change Check'),
        mutateAgent('documenter', '- `aspec/changes/{change-name}/`', '- Remove the original active change directory')
      )
    )
    // El detector cubre tambien los verbos destructivos discard/purge/wipe.
    for (const verb of ['Discard', 'Purge', 'Wipe']) {
      assert.throws(
        () =>
          guardDeleteInvariant(
            agentSection('orchestrator', '## Active Change Check'),
            mutateAgent('coder', '- `AGENTS.md`', `- \`AGENTS.md\`\n- ${verb} the change folder`)
          ),
        `una instruccion "${verb} the change folder" debe romper el guard`
      )
    }
  })

  it('el documenter archiva por move y nunca por delete', () => {
    assertMutationBreaks(guardDocumenterMoveNotDelete, readAgent('documenter'), [
      ['archive it by **moving** the folder to', 'remove the original active change directory from'],
      ['The archive is a move, not a deletion', 'The archive is a deletion'],
      ['Never delete a change folder', 'Delete a change folder'],
      ['the developer discards it', 'you discard it']
    ])
  })
})

describe('content guards - machine environment block', () => {
  const readAgent = (name) => readFileSync(join(ROOT, 'agents', `${name}.md`), 'utf8')
  const AGENT_DEFS = readdirSync(join(ROOT, 'agents'), { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => entry.name.slice(0, -'.md'.length))
    .sort()
  const BASH_AGENTS = ['coder', 'tester', 'documenter', 'context-resolver', 'technical-discovery', 'technical-seed-writer']
  const NO_BASH_AGENTS = ['reviewer', 'spec-writer', 'memory-keeper']
  const DELEGATABLE_AGENTS = AGENT_DEFS.filter((name) => name !== 'orchestrator')
  const CANONICAL = 'Before running any command, read `.ancleto/machine-env.md` if it exists and use it as the environment hint for shell, line endings, and tool availability.'
  const normalize = (text) => text.replace(/\s+/g, ' ')

  function machineSection() {
    const text = readAgent('orchestrator')
    // El heading real, no la mencion inline en `## Repository Reading Limit`.
    const start = text.indexOf('\n## Machine Environment')
    assert.ok(start >= 0, 'falta ## Machine Environment como heading')
    const end = text.indexOf('\n## ', start + 1)
    return text.slice(start + 1, end === -1 ? undefined : end)
  }

  const PRECEDENCE = /This hint prevails over generic shell guidance in `AGENTS\.md`, `PRODUCT\.md`, or an agent prompt, but never overrides security, authorization, validation, permissions, or explicit user instructions/

  function guardPointer(text) {
    const lines = text.split(/\r?\n/).filter((line) => line.includes('.ancleto/machine-env.md'))
    assert.equal(lines.length, 1, 'se espera un unico puntero de una linea a .ancleto/machine-env.md')
    assert.match(lines[0], /^Machine environment:/, 'el puntero debe ser una linea concisa')
    assert.ok(lines[0].includes('`.ancleto/machine-env.md`'), 'el puntero debe nombrar el artefacto')
    assert.doesNotMatch(text, /Before running any command, read/, 'no repite el parrafo largo')
    assert.doesNotMatch(text, /This hint prevails over generic shell guidance/, 'no repite la precedencia')
  }

  it('el hogar canonico en el orquestador conserva parrafo, precedencia y conducta ante ausencia', () => {
    const section = machineSection()
    const text = normalize(section)
    assert.ok(text.includes(CANONICAL), 'el orquestador no declara la instruccion canonica')
    assert.match(text, PRECEDENCE, 'el orquestador no declara la precedencia generica')
    assert.match(text, /If it does not exist, continue with the generic guidance and report its absence/, 'el orquestador no declara la conducta ante ausencia')
    assert.match(text, /report the declared shell and the exact command/, 'el orquestador no declara el reporte por fallo de entorno')
    assert.match(text, /ancleto pack --budget/, 'el orquestador no acota la lectura al presupuesto')
  })

  it('las 9 definiciones no-orquestador llevan un puntero de una linea y no el parrafo largo', () => {
    assert.deepEqual(DELEGATABLE_AGENTS, [...BASH_AGENTS, ...NO_BASH_AGENTS].sort())
    for (const name of DELEGATABLE_AGENTS) {
      const text = readAgent(name)
      assert.doesNotThrow(() => guardPointer(text), `${name} no usa el puntero de una linea`)
      assert.ok(text.includes('.ancleto/machine-env.md'), `${name} no referencia el artefacto`)
    }
    assertMutationBreaks(guardPointer, readAgent('coder'), [
      [
        'Machine environment: read `.ancleto/machine-env.md` when present; its canonical guide lives in `agents/orchestrator.md` → `## Machine Environment`.',
        ''
      ],
      [
        'Machine environment: read `.ancleto/machine-env.md`',
        'Before running any command, read `.ancleto/machine-env.md` if it exists: Machine environment: read `.ancleto/machine-env.md`'
      ]
    ])
  })

  it('la seccion Hint del bloque declara la misma precedencia sin valores de maquina', () => {
    const hint = renderMachineEnv({}).split('## Hint')[1]
    const text = normalize(hint)
    assert.match(text, /prevalece sobre indicaciones genericas de shell/)
    assert.match(text, /nunca sobre seguridad, autorizacion, validacion, permisos ni instrucciones explicitas del usuario/)
    assert.doesNotMatch(hint, /\bwin32\b|\bcrlf\b/i)
    assert.doesNotMatch(hint, /\bWindows PowerShell 5\.1\b|\bbash\/WSL\b|\b(?:x64|arm64)\b/)
  })

  it('ninguna definicion de agente contiene valores de la maquina', () => {
    for (const name of AGENT_DEFS) {
      const text = readAgent(name)
      assert.doesNotMatch(text, /\bwin32\b/, `${name} contiene la plataforma`)
      assert.doesNotMatch(text, /\bcrlf\b/i, `${name} contiene el EOL`)
      assert.doesNotMatch(text, /\bWindows PowerShell 5\.1\b/, `${name} contiene la variante de shell`)
      assert.doesNotMatch(text, /\bbash\/WSL\b/, `${name} contiene la variante WSL`)
      assert.doesNotMatch(text, /\b(?:x64|arm64)\b/, `${name} contiene la arquitectura`)
      assert.doesNotMatch(text, /\bno disponible — fallback:/, `${name} contiene la disponibilidad detectada`)
    }
  })

  it('el orquestador propaga el bloque verbatim a bash:true y no a bash:false', () => {
    const section = machineSection()
    assert.match(section, /verbatim/)
    assert.match(section, /bash: true/)
    assert.match(section, /bash: false/)
    assert.match(section, /environment/)
    assert.match(section, /ancleto pack --scope env/)
    for (const name of BASH_AGENTS) {
      assert.ok(section.includes(`@${name}`), `el orquestador no lista a @${name}`)
    }
    for (const name of NO_BASH_AGENTS) {
      assert.ok(section.includes(`@${name}`), `el orquestador no excluye a @${name}`)
    }
    assert.match(section, /read at runtime/)
  })

  it('el presupuesto de lecturas exime Project Memory Rules y Machine Environment en ambas declaraciones', () => {
    const text = readAgent('orchestrator')
    const limitStart = text.indexOf('## Repository Reading Limit')
    assert.ok(limitStart >= 0, 'falta ## Repository Reading Limit')
    const limitEnd = text.indexOf('\n## ', limitStart + 1)
    const limit = text.slice(limitStart, limitEnd === -1 ? undefined : limitEnd)
    assert.match(limit, /`ancleto pack --budget`/)
    assert.match(limit, /`## Project Memory Rules`/)
    assert.match(limit, /`## Machine Environment`/)
    assert.match(limit, /do not consume|do NOT consume/i)
    assert.doesNotMatch(limit, /three repository files|three-file/i)

    const neverStart = text.indexOf('### PROHIBITED ACTIONS')
    assert.ok(neverStart >= 0, 'falta ### PROHIBITED ACTIONS')
    const neverEnd = text.indexOf('\n### ', neverStart + 1)
    const never = text.slice(neverStart, neverEnd === -1 ? undefined : neverEnd)
    assert.match(never, /`ancleto pack --budget`/)
    assert.match(never, /`## Project Memory Rules`/)
    assert.match(never, /`## Machine Environment`/)
    assert.match(never, /do not consume/i)
    assert.doesNotMatch(never, /fourth un-directed|fourth repository/i)
  })

  it('la lista de agentes con bash del orquestador coincide con las definiciones', () => {
    const enabled = DELEGATABLE_AGENTS.filter((name) => /^tools:\n(?:.*\n)*?  bash: true$/m.test(readAgent(name)))
    assert.deepEqual(enabled, [...BASH_AGENTS].sort())
    assert.deepEqual([...enabled, ...NO_BASH_AGENTS].sort(), DELEGATABLE_AGENTS)
    assert.match(readAgent('orchestrator'), /^tools:\n(?:.*\n)*?  bash: false$/m, 'el orquestador no ejecuta bash')
  })

  it('ninguna definicion de agente ordena escribir .gitignore', () => {
    for (const name of AGENT_DEFS) {
      assert.doesNotMatch(readAgent(name), /\.gitignore/, `${name} menciona .gitignore`)
    }
  })

  it('templates/AGENTS.md no incorpora el bloque de entorno', () => {
    const t = readFileSync(join(ROOT, 'templates', 'AGENTS.md'), 'utf8')
    assert.doesNotMatch(t, /machine-env\.md/)
    assert.doesNotMatch(t, /## Machine Environment/)
  })
})

describe('content guards - intake de sesion, techo de lecturas y recall accionable', () => {
  function paragraphs(text) {
    return text
      .split(/\n\s*\n/)
      .map(normalize)
      .filter(Boolean)
  }

  it('(a) el presupuesto de lecturas no deja texto absoluto que contradiga la exencion', () => {
    const t = readAgent('orchestrator')

    const limit = normalize(section(t, '## Repository Reading Limit'))
    assert.match(limit, /`ancleto pack --budget`/)
    assert.match(limit, /exempt/i)
    assert.match(limit, /five named files/i)
    assert.match(limit, /@technical-discovery/)
    assert.match(limit, /not named/i)
    assert.doesNotMatch(limit, /three repository files|three-file/i, 'no debe quedar el techo de tres archivos en prosa')
    assert.doesNotMatch(limit, /before reading a fourth/i, 'no debe quedar la referencia al cuarto archivo')

    const never = deBold(normalize(section(t, '### PROHIBITED ACTIONS', '\n### ')))
    assert.match(never, /un-directed/)
    assert.match(never, /`ancleto pack --budget`/)
    assert.doesNotMatch(
      never,
      /NEVER read a fourth repository file to answer a repository-context question/,
      'no debe quedar el absoluto previo a la exencion'
    )
  })

  it('(b) el tope de cinco por mensaje se declara en el mismo parrafo que la exencion', () => {
    const t = readAgent('orchestrator')
    const limit = section(t, '## Repository Reading Limit')
    const sameParagraph = paragraphs(limit).some(
      (p) =>
        /exempt/i.test(p) &&
        /five named files/i.test(p) &&
        /@technical-discovery/.test(p) &&
        /first five/i.test(p)
    )
    assert.ok(sameParagraph, 'el tope de cinco debe declararse en el mismo parrafo que la exencion')
    // anti-acumulacion: el tope es por mensaje de usuario, se reinicia y no exige contar mas alla
    const limitNormalized = normalize(limit)
    assert.match(limitNormalized, /counts only/i)
    assert.match(limitNormalized, /resets/i)
    assert.match(limitNormalized, /no counting/i)
    // no-testeable-por-construccion: el conteo real de archivos leidos por mensaje no es
    // ejecutable desde un guard de contenido; la garantia (b) queda anclada por este parrafo.
  })

  it('(c) el intake de sesion precede al Active Change Check y delega el estado del arbol', () => {
    const t = readAgent('orchestrator')
    const intakeAt = t.indexOf('## Session Intake')
    assert.ok(intakeAt >= 0, 'falta ## Session Intake')
    const checkAt = t.indexOf('## Active Change Check')
    assert.ok(checkAt > intakeAt, '## Session Intake debe preceder a ## Active Change Check')

    const intake = normalize(section(t, '## Session Intake'))
    assert.match(intake, /`aspec\/changes\/`/)
    assert.match(intake, /`archive\/`/)
    assert.match(intake, /git status --short/)
    assert.match(intake, /@technical-discovery/)
    assert.match(intake, /exactly one/)
    assert.match(intake, /clean/)
    assert.match(intake, /emit nothing/i)
    assert.match(intake, /no further delegation/i)
    assert.match(intake, /Never fetch/)
    assert.match(intake, /Work Item/)

    const check = normalize(section(t, '## Active Change Check'))
    assert.match(check, /active-change list/i)
    assert.match(check, /Session Intake/)
    assert.doesNotMatch(check, /Then check `aspec\/changes\/`/, 'el check no vuelve a listar el directorio')
    // no-testeable-por-construccion: el silencio efectivo del intake (arbol limpio y sin
    // change ajeno) no es ejecutable desde un guard de contenido.
  })

  it('(d) el aviso de overflow no nombra searchMemory y delega un Recall a @memory-keeper', () => {
    const engine = readFileSync(join(ROOT, 'src', 'core', 'memory', 'engine.js'), 'utf8')
    const line = engine.split(/\r?\n/).find((l) => l.includes('<ContextOverflowWarning>'))
    assert.ok(line, 'no se encuentra el literal del aviso de overflow')
    assert.match(line, /Context truncated due to size limits\. \$\{omitted\} rules omitted\./)
    assert.match(line, /Recall/)
    assert.match(line, /@memory-keeper/)
    assert.doesNotMatch(line, /searchMemory/, 'el aviso no debe nombrar una capacidad que el agente no tiene')
  })

  it('(d) el contrato de Team Memory declara el trigger de overflow y la unicidad del Recall', () => {
    const t = readAgent('orchestrator')
    const memory = normalize(section(t, '## Team Memory'))
    assert.match(memory, /`<ContextOverflowWarning>`/)
    assert.match(memory, /exactly one Recall/)
    assert.match(memory, /@memory-keeper/)
    assert.match(memory, /never repeat/)
    assert.match(memory, /same warning/)
    // no-testeable-por-construccion: la unicidad real del Recall por warning no es ejecutable
    // desde un guard de contenido; la declara el bullet de Team Memory.
  })

  it('memory-keeper Recall pide expand: true: el preview por defecto no trae content', () => {
    const recall = agentSection('memory-keeper', '## Mode 1')
    assert.match(recall, /query/)
    assert.match(recall, /expand: true/)
    assert.match(recall, /preview/)
    assert.match(recall, /content/)
    assert.match(recall, /full content/i)
    assert.doesNotMatch(recall, /Pass only `query`\./, 'el recall no debe quedar en previews')
  })

  it('la superficie de privilegio de technical-discovery queda acotada a literales allow read-only', () => {
    const t = readAgent('technical-discovery').replace(/\r\n/g, '\n')
    const block = t.match(/^permission:\n  bash:\n((?: {4}.*\n)+)/m)
    assert.ok(block, 'falta el bloque permission.bash')
    assert.match(block[1], /^ {4}'\*': deny$/m, 'la base sigue denegada')
    const allows = [...block[1].matchAll(/^ {4}'([^']+)': allow$/gm)].map((m) => m[1])
    assert.deepEqual(allows, [
      'ancleto pack*',
      'ancleto state',
      'ancleto state next*',
      'ancleto discovery --check',
      'git status --short'
    ])
    // Comandos de escritura/transicion quedan fuera de la allowlist (siguen denegados por '*': deny).
    for (const command of [
      'ancleto state transition approve-contract --approve',
      'ancleto verify --ledger',
      'ancleto archive demo --approve',
      'ancleto conformity --ref spec:demo#Req --slug demo',
      'ancleto risk --files README.md --json',
      'ancleto conformity --ref spec:demo#Req --slug demo && git status'
    ]) {
      const allowed = allows.some((pattern) => {
        const glob = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')
        return new RegExp(`^${glob}$`).test(command)
      })
      assert.equal(allowed, false, `technical-discovery no debe permitir ${command}`)
    }
    // la clausula de comando: exactamente uno, read-only, desde la raiz del repo
    assert.match(t, /run exactly `git status --short` once from the repository root/)
    assert.match(t, /return its output unchanged/)
  })
})

describe('contrato del change: ## Decisiones y checkpoint de contrato (CH-02a)', () => {
  // El lector de skills sigue el patron del archivo: join(ROOT, 'skills', <name>, 'SKILL.md').
  const readSkill = (name) => readFileSync(join(ROOT, 'skills', name, 'SKILL.md'), 'utf8')

  const DECISION_FIELDS = ['memory_key', 'Elección', 'Descartado', 'Justificación', 'Refs', 'Estado']
  const ONE_LINE_FORM = 'decisión | alternativa descartada | por qué | fuente/evidencia'
  // Firma del parrafo de definicion: vive solo en la superficie canonica (agents/spec-writer.md).
  // Aqui se usa en negativo: ningun skill puede duplicar esa redaccion normativa.
  const CANONICAL_DEFINITION_SIGNATURE =
    'one block per durable decision with `memory_key`, `Elección`, `Descartado`, `Justificación`, `Refs` and `Estado`; a single line `decisión | alternativa descartada | por qué | fuente/evidencia` is equivalent'

  // Predicado unico de T01 y de la mutacion A: cada generador emite `## Decisiones`, los
  // seis campos y la forma de una linea. La semantica completa vive en spec-writer.
  function guardProposalGenerator(t, label) {
    assert.match(t, /## Decisiones/, `${label} debe emitir ## Decisiones en el proposal`)
    for (const field of DECISION_FIELDS) {
      assert.ok(t.includes(field), `${label} debe declarar ${field}`)
    }
    assert.ok(t.includes(ONE_LINE_FORM), `${label} debe declarar la forma de una línea`)
  }

  // Ningun skill duplica el texto normativo cuyo dueno es `## Decisions Section`.
  function noCanonicalDecisionDuplication(t, label) {
    assert.ok(
      !t.includes(CANONICAL_DEFINITION_SIGNATURE),
      `${label} no debe duplicar el párrafo de definición de @spec-writer`
    )
  }

  // 4a acotado: mover la seccion a design.md (4b) debe romper el guard.
  const proposalStep4a = (text) => normalize(section(text, '**4a. `proposal.md`**', '**4b.'))
  const continueProposalBullet = (text) =>
    normalize(section(text, '- **proposal.md** (first):', '\n- '))
  const newProposalTemplate = (text) =>
    normalize(section(text, 'Present the `proposal.md` template:', '\n\n'))
  const onboardProposalDo = (text) =>
    normalize(section(text, '**DO:** draft (Why / What Changes / Capabilities / Impact)', '\n'))
  function upgradeProposalSlice(text) {
    // La seccion termina en el cierre del fence del template, no en el `## Context` interno.
    const start = text.indexOf('\n## proposal.md')
    assert.ok(start >= 0, 'falta ## proposal.md en templates.md')
    const open = text.indexOf('```markdown', start)
    assert.ok(open >= 0, 'falta el fence del template del proposal')
    const close = text.indexOf('\n```', open + 1)
    assert.ok(close >= 0, 'falta el cierre del fence del template del proposal')
    return normalize(text.slice(start + 1, close + '\n```'.length))
  }
  function ffProposalItem(text) {
    const step = section(text, '### 4. Create all artifacts in dependency order', '\n### ')
    const start = step.indexOf('1. **`proposal.md`**')
    assert.ok(start >= 0, 'ancleto-ff debe mantener el proposal como ítem 1 del paso de artifacts')
    const end = step.indexOf('\n2. ', start)
    return normalize(step.slice(start, end === -1 ? undefined : end))
  }

  const specWriterDecisions = (text) => deBold(normalize(section(text, '## Decisions Section')))
  function guardSpecWriterDecisions(t) {
    assert.match(t, /## Decisiones/, 'spec-writer debe emitir `## Decisiones` en el proposal')
    for (const field of DECISION_FIELDS) {
      assert.ok(t.includes(field), `## Decisions Section debe declarar ${field}`)
    }
    assert.ok(t.includes(ONE_LINE_FORM), '## Decisions Section debe declarar la forma de una línea')
    assert.match(t, /Both forms are equivalent/, 'el shape debe declarar la equivalencia semántica entre formas')
    assert.match(
      t,
      /must not require the six-field block when the one-line form carries the same content/,
      'un lector no puede exigir el bloque de seis campos si la línea ya trae el contenido'
    )
    for (const state of ['propuesto', 'aprobado', 'enmendado', 'descartado']) {
      assert.ok(t.includes(state), `## Decisions Section debe declarar el estado ${state}`)
    }
    assert.match(
      t,
      /appended with its discarded alternative and its evidence/,
      'la decisión que nace durante la implementación se apendea con su alternativa descartada y su evidencia'
    )
    assert.match(
      t,
      /a trivial implementation detail is not a decision/i,
      '## Decisions Section debe excluir el detalle de implementación trivial como decisión'
    )
  }

  const readGeneratorFile = (label) => readFileSync(join(ROOT, label), 'utf8')

  // Slice propio de cada generador del proposal (spec-writer + 6 archivos de skill).
  const PROPOSAL_SLICERS = {
    'agents/spec-writer.md': specWriterDecisions,
    'skills/ancleto-propose/SKILL.md': proposalStep4a,
    'skills/ancleto-ff/SKILL.md': ffProposalItem,
    'skills/ancleto-continue/SKILL.md': continueProposalBullet,
    'skills/ancleto-new/SKILL.md': newProposalTemplate,
    'skills/ancleto-onboard/SKILL.md': onboardProposalDo,
    'skills/ancleto-upgrade/references/templates.md': upgradeProposalSlice
  }

  const proposalFiles = () =>
    Object.fromEntries(Object.keys(PROPOSAL_SLICERS).map((label) => [label, readGeneratorFile(label)]))

  // Guard de T01: el slice acota los keywords de comportamiento; la no-duplicacion corre
  // sobre el texto completo del archivo para que una skill no esconda la firma fuera del bullet.
  function guardProposalGenerators(files) {
    for (const [label, slice] of Object.entries(PROPOSAL_SLICERS)) {
      guardProposalGenerator(slice(files[label]), label)
      if (label !== 'agents/spec-writer.md') {
        noCanonicalDecisionDuplication(normalize(files[label]), label)
      }
    }
  }

  const contractCheckpoint = (text) => normalize(section(text, '### Contract Checkpoint', '\n### '))

  // Una decision interna se apendea sin nueva aprobacion y la escribe el dueno del artifact.
  function decisionAppendedWithoutApproval(text) {
    const cc = contractCheckpoint(text)
    assert.match(cc, /proposal ## Decisiones/, 'la decisión interna vive en proposal ## Decisiones')
    assert.match(cc, /without a new approval/, 'la decisión interna se apendea sin nueva aprobación')
    assert.match(cc, /@spec-writer/, 'la append la delega el orquestador a @spec-writer')
    assert.match(cc, /artifact owner/, 'la escribe el dueño del artifact')
  }

  // Cambiar alcance, riesgo o arquitectura exige contrato enmendado + aprobacion nueva.
  function amendmentOnContractChange(text) {
    const cc = contractCheckpoint(text)
    assert.match(cc, /If scope, risk/, 'un cambio de contrato cubre alcance/riesgo/arquitectura')
    assert.match(cc, /amendment/, 'un cambio de contrato exige presentar la enmienda')
    assert.match(cc, /explicit approval/, 'un cambio de contrato espera aprobación explícita nueva')
  }

  // Path C y Path B no ganan checkpoints; el checkpoint de contrato no gatea lo trivial.
  function directPathsHaveNoExtraCheckpoint(text) {
    const pathC = normalize(section(text, '### Path C: Direct-Test-Only Changes'))
    assert.doesNotMatch(pathC, /CHECKPOINT|🛑/, 'Path C no agrega ningún checkpoint')

    const pathB = normalize(section(text, '### Path B: Direct-Implementation Changes', '\n### '))
    assert.equal(
      (pathB.match(/🛑 REQUIRED USER CONFIRMATION/g) || []).length,
      1,
      'Path B conserva un único REQUIRED USER CONFIRMATION'
    )
    assert.doesNotMatch(pathB, /CONTRACT CHECKPOINT/, 'Path B no recibe el checkpoint del contrato')

    assert.doesNotMatch(
      contractCheckpoint(text),
      /trivial/i,
      'el checkpoint del contrato no agrega un gate para cambios triviales'
    )
  }

  // El checkpoint vive como hermano de las rutas: H3, sin absorber Path A/B/C.
  function checkpointIsSiblingOfPaths(text) {
    const start = text.indexOf('\n### Contract Checkpoint')
    assert.ok(start >= 0, 'debe existir ### Contract Checkpoint como hermano de las rutas')
    const checkpoint = contractCheckpoint(text)

    assert.doesNotMatch(text, /\n## Contract Checkpoint/, 'el checkpoint no puede ser un heading H2')

    const body = deBold(checkpoint)
    for (const label of [
      'Intention',
      'Scope',
      'Requirement',
      'Risks',
      'Architecture decision',
      'Planned validation',
      'Authorized paths'
    ]) {
      assert.ok(body.includes(label), `la presentación del contrato debe declarar ${label}`)
    }

    assert.doesNotMatch(checkpoint, /### Path [ABC]/, 'el slice no debe absorber las rutas')
    assert.ok(text.includes('\n### Path A: Spec-Required Changes'), '### Path A debe seguir existiendo como heading propio')
  }

  // Predicado del stop de archive: vive en Path A y no dentro del checkpoint de contrato.
  // Comparar dos literales distintos con notEqual no podia fallar nunca; esto si mata la mutacion.
  function archiveStopSeparateFromContract(text) {
    const cp = contractCheckpoint(text)
    assert.doesNotMatch(
      cp,
      /🛑 FINAL ARCHIVE CHECKPOINT/,
      'el checkpoint de contrato no puede contener el stop de archive'
    )
    const pathA = normalize(section(text, '### Path A: Spec-Required Changes', '\n### '))
    assert.match(
      pathA,
      /🛑 FINAL ARCHIVE CHECKPOINT/,
      'el stop de archive vive en Path A, separado del checkpoint de contrato'
    )
  }

  // Predicado unico del test 6 y de la mutacion B: el checkpoint presenta el contrato y
  // nunca enumera documentos ni pide su aprobacion.
  function contractCheckpointPresentsContract(text) {
    const t = contractCheckpoint(text)
    const start = t.search(/presentation must fit/i)
    assert.ok(start >= 0, 'el checkpoint debe declarar que la presentación entra en menos de una pantalla')
    const end = t.search(/wait for explicit approval/i)
    assert.ok(end > start, 'el checkpoint debe esperar aprobación explícita después de la presentación')
    const presentation = t.slice(start, end)
    assert.doesNotMatch(
      presentation,
      /proposal\.md|design\.md|tasks\.md|specs\//,
      'el objeto de la presentación no enumera documentos generados'
    )
    assert.match(t, /never condition[^\n]*design\.md/i, 'el checkpoint no se condiciona a la existencia de design.md')
    assert.match(t, /does not authorize archive/i, 'archive queda separado de la aprobación del contrato')
    assert.match(t, /does not authorize merge/i, 'merge queda separado de la aprobación del contrato')
    assert.doesNotMatch(
      t,
      /approval of the (?:generated )?(?:documents|artifacts)/i,
      'el checkpoint no puede volver a pedir la aprobación de documentos'
    )
  }

  it('T01 · los generadores emiten ## Decisiones sin duplicar la definición canónica y conservan el delta', () => {
    // Itera los generadores del proposal: cada iteracion nombra el archivo que incumple.
    guardProposalGenerators(proposalFiles())
    // spec-writer ademas declara la equivalencia semántica, los estados y la regla trivial.
    guardSpecWriterDecisions(specWriterDecisions(readGeneratorFile('agents/spec-writer.md')))
    // El delta no desaparece: los templates siguen generando specs/<capability>/spec.md.
    for (const name of ['ancleto-propose', 'ancleto-ff']) {
      assert.ok(
        readSkill(name).includes('specs/<capability>/spec.md'),
        `${name} debe seguir generando el delta spec`
      )
    }
  })

  // Retiro de design.md y context.md: superficies que declaran el set u orden de
  // artifacts de un change nuevo. Los lectores legacy (continue para context.md,
  // verify) y los agentes con lectura legacy opcional quedan fuera del predicado
  // negativo: su mención es deliberada y la cubre el control positivo. `update` entra
  // al predicado de design.md solo por su sección de clasificación; su lectura legacy
  // queda fuera del slice y también la cubre el control positivo.
  const RETIRED_ARTIFACT_GENERATORS = [
    'agents/spec-writer.md',
    'skills/ancleto-propose/SKILL.md',
    'skills/ancleto-ff/SKILL.md',
    'skills/ancleto-new/SKILL.md',
    'skills/ancleto-onboard/SKILL.md',
    'skills/ancleto-upgrade/SKILL.md',
    'skills/ancleto-upgrade/references/templates.md',
    'skills/ancleto-explore/SKILL.md',
    'skills/ancleto-continue/SKILL.md'
  ]

  // Superficies donde una mencion legítima de `design.md` vive fuera de la sección que
  // declara el set de artifacts consumidos: el guard solo mira esa sección. En
  // orchestrator, `:313` ("never condition this stop on design.md") queda fuera de
  // `## Active Change Check`; por eso un predicado de archivo completo sería incorrecto.
  // En update, la tabla de clasificación (sección 4) es la dueña del mapeo design
  // decision -> `proposal.md ## Decisiones`; las menciones legacy de `design.md` viven
  // en `### 2. Read the artifacts` y en la viñeta de aplicación de la misma sección 4,
  // ambas fuera del slice.
  const NO_DESIGN_MD_SLICERS = {
    'agents/orchestrator.md': (text) => section(text, '## Active Change Check', '\n## '),
    'agents/documenter.md': (text) => section(text, '## Required Workflow', '\n## '),
    'skills/ancleto-apply/SKILL.md': (text) =>
      section(text, '### 2. Understand the change state', '\n### '),
    'skills/ancleto-update/SKILL.md': (text) =>
      section(
        text,
        '### 4. Classify by owner and apply a non-destructive merge',
        '\nApply the **minimal**'
      )
  }
  const designSurface = (label, text) =>
    NO_DESIGN_MD_SLICERS[label] ? NO_DESIGN_MD_SLICERS[label](text) : text

  // `workflow` deja de rutear a design.md; el archive deja de borrar context.md. Son
  // superficies propias del retiro, no generadores de un artifact.
  const NO_DESIGN_MD_SURFACES = [
    ...RETIRED_ARTIFACT_GENERATORS,
    'skills/ancleto-workflow/SKILL.md',
    ...Object.keys(NO_DESIGN_MD_SLICERS)
  ]
  const NO_CONTEXT_MD_SURFACES = [
    ...RETIRED_ARTIFACT_GENERATORS.filter((label) => label !== 'skills/ancleto-continue/SKILL.md'),
    'skills/ancleto-archive/SKILL.md',
    'skills/ancleto-bulk-archive/SKILL.md'
  ]

  // Predicado negativo unico de las dos aserciones: el mensaje nombra el archivo que
  // reintroduce el artifact retirado.
  function assertNoRetiredArtifact(files, artifact) {
    for (const [label, text] of Object.entries(files)) {
      assert.ok(
        !normalize(text).includes(artifact),
        `${label} no debe nombrar ${artifact}: el artifact se retiró sin sucesor`
      )
    }
  }

  const surfaces = (labels) =>
    Object.fromEntries(labels.map((label) => [label, readGeneratorFile(label)]))

  // Para las superficies con menciones legítimas fuera de la sección, el predicado
  // negativo corre sobre el slice, nunca sobre el archivo entero.
  const designSurfaces = (labels) =>
    Object.fromEntries(
      labels.map((label) => {
        const text = readGeneratorFile(label)
        return [label, designSurface(label, text)]
      })
    )

  // La compatibilidad legacy sigue viva: cada lector conserva, dentro de la sección que
  // la declara, el token del artifact retirado. Sin el slice, un literal de otra sección
  // haría pasar el assert por la razón equivocada.
  const LEGACY_READ_SLICES = {
    'skills/ancleto-continue/SKILL.md': {
      heading: '### 2. Load context files',
      artifacts: ['context.md']
    },
    'skills/ancleto-update/SKILL.md': {
      heading: '### 2. Read the artifacts',
      artifacts: ['design.md', 'context.md']
    },
    'agents/coder.md': { heading: '### 1. aspec Change', artifacts: ['design.md'] },
    'agents/tester.md': { heading: '### 1. aspec Change', artifacts: ['design.md'] },
    'agents/reviewer.md': { heading: '### 1. aspec Change', artifacts: ['design.md'] }
  }

  function assertLegacyReadSurvives(label, text) {
    const { heading, artifacts } = LEGACY_READ_SLICES[label]
    const slice = normalize(section(text, heading, '\n### '))
    for (const artifact of artifacts) {
      assert.ok(
        slice.includes(artifact),
        `${label} debe nombrar ${artifact} dentro de ${heading}: la lectura legacy opcional sigue viva`
      )
    }
  }

  it('ningún generador emite design.md (retiro sin artifact sucesor)', () => {
    assertNoRetiredArtifact(designSurfaces(NO_DESIGN_MD_SURFACES), 'design.md')
  })

  it('ninguna superficie generadora ni el archive nombra context.md', () => {
    assertNoRetiredArtifact(surfaces(NO_CONTEXT_MD_SURFACES), 'context.md')
  })

  it('control positivo · continue conserva la lectura legacy de context.md en su sección', () => {
    const label = 'skills/ancleto-continue/SKILL.md'
    assertMutationBreaks(
      (text) => assertLegacyReadSurvives(label, text),
      readGeneratorFile(label),
      [['If `context.md` exists, read it as background', 'Read it as background']]
    )
  })

  it('control positivo · update conserva la lectura legacy de design.md y context.md en su sección', () => {
    const label = 'skills/ancleto-update/SKILL.md'
    assertMutationBreaks(
      (text) => assertLegacyReadSurvives(label, text),
      readGeneratorFile(label),
      [
        ['a legacy `design.md` or `context.md` exists', 'a legacy `context.md` exists'],
        ['a legacy `design.md` or `context.md` exists', 'a legacy `design.md` exists']
      ]
    )
  })

  it('control positivo · coder conserva la lectura legacy de design.md en su sección', () => {
    const label = 'agents/coder.md'
    assertMutationBreaks((text) => assertLegacyReadSurvives(label, text), readGeneratorFile(label), [
      ['`design.md`', '']
    ])
  })

  it('control positivo · tester conserva la lectura legacy de design.md en su sección', () => {
    const label = 'agents/tester.md'
    assertMutationBreaks((text) => assertLegacyReadSurvives(label, text), readGeneratorFile(label), [
      ['`design.md`', '']
    ])
  })

  it('control positivo · reviewer conserva la lectura legacy de design.md en su sección', () => {
    const label = 'agents/reviewer.md'
    assertMutationBreaks((text) => assertLegacyReadSurvives(label, text), readGeneratorFile(label), [
      ['`design.md`', '']
    ])
  })

  it('T05 · una decisión que nace durante la implementación la escribe el dueño del artifact', () => {
    const sw = specWriterDecisions(readAgent('spec-writer'))
    assert.match(sw, /completed also during implementation/, 'la sección se completa también durante la implementación')
    assert.match(sw, /The artifact owner writes it/, 'la escribe el dueño del artifact')
    assert.match(
      sw,
      /never the orchestrator \(no write\) and never the implementer/,
      'ni el orquestador ni el implementador escriben la decisión'
    )

    assertMutationBreaks(decisionAppendedWithoutApproval, readAgent('orchestrator'), [
      ['without a new approval', '']
    ])
  })

  it('T22 · cambiar alcance, riesgo o arquitectura exige un contrato enmendado y aprobación nueva', () => {
    assertMutationBreaks(amendmentOnContractChange, readAgent('orchestrator'), [
      ['If scope, risk, or the architecture decision changes after approval', '']
    ])
  })

  it('T12 · una tarea trivial no agrega aprobaciones extra y el checkpoint sigue siendo único', () => {
    const orchestrator = readAgent('orchestrator')

    const pathA = normalize(section(orchestrator, '### Path A: Spec-Required Changes', '\n### '))
    assert.equal(
      (pathA.match(/🛑 CONTRACT CHECKPOINT/g) || []).length,
      1,
      'Path A declara exactamente un contrato de checkpoint'
    )

    // Un checkpoint inyectado en Path C debe romper el guard.
    assertMutationBreaks(directPathsHaveNoExtraCheckpoint, orchestrator, [
      [
        '3. **Review**: Delegate to **`@reviewer`** only when an independent review is useful',
        '2. **🛑 CONTRACT CHECKPOINT**: extra stop\n3. **Review**: Delegate to **`@reviewer`** only when an independent review is useful'
      ],
      [
        'Then wait for explicit approval.',
        'This does not gate trivial changes. Then wait for explicit approval.'
      ]
    ])
  })

  it('T13 · un cambio crítico conserva los stops exigidos y el archive sigue separado del contrato', () => {
    const orchestrator = readAgent('orchestrator')

    const stops = normalize(section(orchestrator, '### MANDATORY STOPS'))
    assert.match(stops, /\*\*MUST STOP\*\*/)
    assert.match(stops, /@spec-writer/, 'conserva el stop posterior a @spec-writer')
    assert.match(stops, /explicit approval/, 'el stop de @spec-writer exige aprobación explícita')
    assert.match(stops, /@tester/, 'conserva el stop por verificación fallida del @tester')
    assert.match(stops, /failed verification/, 'el stop de @tester responde a verificación fallida')
    assert.match(stops, /@reviewer/, 'conserva el stop por hallazgos críticos del @reviewer')
    assert.match(stops, /GUARANTEE NOT SUSTAINED/, 'el stop de @reviewer cubre GUARANTEE NOT SUSTAINED')
    const guardStops = (text) => {
      const sliced = normalize(section(text, '### MANDATORY STOPS'))
      assert.match(sliced, /\*\*MUST STOP\*\* after `@spec-writer` and wait for explicit approval/)
      assert.match(sliced, /\*\*MUST STOP\*\* if `@tester` reports failed verification/)
      assert.match(sliced, /\*\*MUST STOP\*\* if `@reviewer` reports critical issues/)
      assert.match(sliced, /GUARANTEE NOT SUSTAINED/)
    }
    assertMutationBreaks(guardStops, orchestrator, [
      [
        '**MUST STOP** after `@spec-writer` and wait for explicit approval of the change contract',
        'Proceed after `@spec-writer` without approval'
      ],
      [
        '**MUST STOP** if `@tester` reports failed verification',
        'continue if `@tester` reports failed verification'
      ],
      [
        '**MUST STOP** if `@reviewer` reports critical issues (including a `GUARANTEE NOT SUSTAINED`) and do not advance toward archive while present',
        'Proceed if `@reviewer` reports critical issues (including a `GUARANTEE NOT SUSTAINED`) and advance'
      ]
    ])

    const pathA = normalize(section(orchestrator, '### Path A: Spec-Required Changes', '\n### '))
    assert.match(pathA, /🛑 CONTRACT CHECKPOINT/, 'Path A debe declarar el CONTRACT CHECKPOINT')
    assertMutationBreaks(archiveStopSeparateFromContract, orchestrator, [
      [
        'the artifact owner.\n\n### Path A: Spec-Required Changes',
        'the artifact owner.\n\n🛑 FINAL ARCHIVE CHECKPOINT\n\n### Path A: Spec-Required Changes'
      ]
    ])

    const git = normalize(section(orchestrator, '### Git ownership', '\n### '))
    assert.match(git, /Merge is permitted/, 'el merge sigue autorizado por proceso')
    assert.match(git, /explicit user approval/, 'el merge exige aprobación explícita del usuario')
    assert.match(git, /specific case/i, 'la aprobación vale para ese caso concreto')
  })

  it('el checkpoint presenta el contrato y no enumera documentos', () => {
    contractCheckpointPresentsContract(readAgent('orchestrator'))
  })

  it('el checkpoint del contrato es hermano de las rutas, no su contenedor', () => {
    assertMutationBreaks(checkpointIsSiblingOfPaths, readAgent('orchestrator'), [
      ['### Contract Checkpoint', '## Contract Checkpoint']
    ])
  })

  it('mutación A · sin ## Decisiones el guard del proposal falla', () => {
    // Cada generador de skill se muta con su propio slicer: el predicado es el mismo de T01.
    for (const [rel, slice] of Object.entries(PROPOSAL_SLICERS)) {
      if (rel === 'agents/spec-writer.md') continue
      assertMutationBreaks(
        (text) => guardProposalGenerator(slice(text), rel),
        readGeneratorFile(rel),
        [['## Decisiones', '']]
      )
    }

    assertMutationBreaks(
      guardSpecWriterDecisions,
      specWriterDecisions(readAgent('spec-writer')),
      [
        ['## Decisiones', ''],
        ['Both forms are equivalent', ''],
        ['A trivial implementation detail is not a decision', '']
      ]
    )
  })

  it('mutación C · la firma duplicada fuera del slice también rompe la no-duplicación', () => {
    const rel = 'skills/ancleto-propose/SKILL.md'
    const files = proposalFiles()
    assertMutationBreaks(
      (fileText) => guardProposalGenerators({ ...files, [rel]: fileText }),
      files[rel],
      [['## Guardrails', `## Guardrails ${CANONICAL_DEFINITION_SIGNATURE}`]]
    )
    // Control positivo: la firma vive en la superficie canónica, así que el predicado distingue.
    assert.ok(
      normalize(readGeneratorFile('agents/spec-writer.md')).includes(CANONICAL_DEFINITION_SIGNATURE),
      'la firma canónica debe existir en la superficie canónica'
    )
  })

  it('mutación B · si el checkpoint vuelve a pedir documentos el guard falla', () => {
    const orchestrator = readAgent('orchestrator')
    assertMutationBreaks(contractCheckpointPresentsContract, orchestrator, [
      [
        'Then wait for explicit approval.',
        'Wait for approval of the generated documents. Then wait for explicit approval.'
      ],
      ['- **Authorized paths** —', '- **Documents** — `proposal.md`\n- **Authorized paths** —']
    ])
  })

  it('mutación D · reinsertar design.md en un generador rompe el guard negativo', () => {
    assertMutationBreaks(
      (text) => assertNoRetiredArtifact({ 'skills/ancleto-propose/SKILL.md': text }, 'design.md'),
      readGeneratorFile('skills/ancleto-propose/SKILL.md'),
      [['## Guardrails', '## Guardrails\n\n- Emit `design.md` after the proposal.']]
    )
  })

  it('mutación E · reinsertar el borrado de context.md en el archive rompe el guard negativo', () => {
    assertMutationBreaks(
      (text) => assertNoRetiredArtifact({ 'skills/ancleto-archive/SKILL.md': text }, 'context.md'),
      readGeneratorFile('skills/ancleto-archive/SKILL.md'),
      [
        [
          'without modifying it',
          'without modifying it after deleting any legacy `context.md`'
        ]
      ]
    )
  })

  it('mutación G · reinsertar design.md en una superficie de consumo rompe el guard negativo', () => {
    // Cada superficie se muta dentro de su propia sección: el slice es el que debe fallar.
    const cases = {
      'agents/orchestrator.md': [
        [
          '`proposal.md`, `tasks.md`, `specs/`',
          '`proposal.md`, `design.md`, `tasks.md`, `specs/`'
        ]
      ],
      'agents/documenter.md': [
        [
          '2. Confirm the presence of the relevant artifacts:',
          '2. Confirm the presence of the relevant artifacts (including `design.md`):'
        ]
      ],
      'skills/ancleto-apply/SKILL.md': [
        [
          '- `proposal.md` — what & why (if present)',
          '- `proposal.md` — what & why (if present)\n- `design.md` — archived design (if present)'
        ]
      ]
    }
    for (const [label, mutations] of Object.entries(cases)) {
      assertMutationBreaks(
        (text) => assertNoRetiredArtifact({ [label]: designSurface(label, text) }, 'design.md'),
        readGeneratorFile(label),
        mutations
      )
    }
  })

  it('mutación H · reinsertar design.md en la clasificación de update rompe el guard negativo', () => {
    const label = 'skills/ancleto-update/SKILL.md'
    assertMutationBreaks(
      (text) => assertNoRetiredArtifact({ [label]: designSurface(label, text) }, 'design.md'),
      readGeneratorFile(label),
      [
        [
          '| Design decision | `proposal.md ## Decisiones` |',
          '| Design decision | `design.md` |'
        ]
      ]
    )
  })
})

describe('content guards - conformidad sin delta y archive no-op (T02/T03)', () => {
  const readFile = (...parts) => readFileSync(join(ROOT, ...parts), 'utf8')
  const readSkill = (name) => readFile('skills', name, 'SKILL.md')
  const orchestratorTriage = () => agentSection('orchestrator', '## Triage Rules')

  const CHANGE_NAME = 'p0-pr5-archive-conformity'

  // Resuelve el change desde la ruta activa o desde un unico match en archive/ (solo fs de
  // lectura: nunca DB ni CLI). Cero o mas de un candidato con proposal.md es error, para que
  // el guard falle en vez de pasar por un path vacio, y para que siga valido tras el archive.
  function resolveChangeDir(name, changeRoot = join(ROOT, 'aspec', 'changes')) {
    const archive = join(changeRoot, 'archive')
    const candidates = [join(changeRoot, name)]
    if (existsSync(archive)) {
      for (const entry of readdirSync(archive, { withFileTypes: true })) {
        if (entry.isDirectory() && entry.name.endsWith(`-${name}`)) {
          candidates.push(join(archive, entry.name))
        }
      }
    }
    const matches = candidates.filter((dir) => existsSync(join(dir, 'proposal.md')))
    assert.equal(
      matches.length,
      1,
      `el change ${name} debe tener proposal.md en exactamente una ruta (activa o archive); encontradas: ${matches.length}`
    )
    return matches[0]
  }

  // Gap 1: arbol temporal fuera del repo (OS temp dir) para ejercitar el resolver sobre
  // rutas reales sin tocar `aspec/changes`. Se limpia siempre, incluso si el assert falla.
  function withTempChangeRoot(fn) {
    const root = mkdtempSync(join(tmpdir(), 'ancleto-content-guards-'))
    try {
      return fn(root)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }

  const writeProposal = (dir) => {
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'proposal.md'), '# proposal\n')
  }

  const archivedDir = (root) => join(root, 'archive', `2026-11-06-${CHANGE_NAME}`)

  const archiveNoDelta = (text) =>
    normalize(section(text, '### 2. Assess delta spec sync state', '\n### '))

  const PROMPT_CONTRACT_TITLES = [
    'Clasificación de conformidad frente a cambio funcional',
    'Archive de un change de conformidad sin delta'
  ]

  function guardCitationRequirement(text) {
    assert.match(text, /change de conformidad/i)
    assert.match(text, /spec:<capability>#<requirement>/)
    assert.match(text, /no resolvable/i)
    assert.match(text, /citation/i)
    assert.match(text, /explicit error/)
    assert.match(text, /sin delta/)
  }

  function guardArchiveCitation(text) {
    assert.match(text, /change de conformidad/i)
    assert.match(text, /spec:<capability>#<requirement>/)
    assert.match(text, /must resolve/)
    assert.match(text, /sin delta/)
  }

  function guardBoundedGuarantee(text) {
    assert.match(text, /change de conformidad/i)
    assert.match(text, /no modifica/)
    assert.match(text, /aspec\/specs\//)
    assert.doesNotMatch(text, /no toca `aspec\/specs/, 'la garantía no debe usar "no toca"')
  }

  function guardExplicitReject(text) {
    assert.match(text, /se rechaza/i)
  }

  // La paridad corre sobre los slices de ruteo, nunca sobre el archivo entero: una mencion
  // en otra seccion no puede hacer pasar el predicado por la razon equivocada.
  const TRIAGE_ROUTING_SLICES = [
    '## Classification rules',
    '## Conformity change',
    '## Single-question policy',
    '## Fallback policy',
    '## Direct path confirmation'
  ]

  function guardRoutingParity(raw) {
    const isTriage = raw.includes('\n## Direct path confirmation')
    if (isTriage) {
      const routing = TRIAGE_ROUTING_SLICES.map((heading) => section(raw, heading)).join('\n')
      const text = normalize(routing)

      for (const category of ['direct-test-only', 'direct-implementation', 'spec-required']) {
        assert.ok(text.includes(category), `falta la categoría ${category}`)
      }
      assert.ok(text.includes('clarification-needed'), 'falta clarification-needed como pre-estado')
      assert.match(text, /not sufficient|insufficient/i)
      assert.match(text, /in home/)
      assert.match(text, /`spec-required`/)

      // El stop de confirmación pertenece sólo a `direct-implementation`: el requisito de triage
      // no nombra `direct-test-only`, y Path B conserva su REQUIRED USER CONFIRMATION.
      const confirmation = normalize(section(raw, '## Direct path confirmation', '\n## '))
      assert.match(confirmation, /silence/)
      assert.match(confirmation, /delay/)
      assert.match(confirmation, /explicit user reply/)
      assert.doesNotMatch(
        confirmation.split(/`direct-test-only` does not add/)[0],
        /direct-test-only/,
        'la confirmación de triage no debe exigirse para direct-test-only'
      )
      assert.match(confirmation, /`direct-test-only` does not add/)
      return
    }

    const text = normalize(section(raw, '## Triage Rules'))
    for (const category of ['direct-test-only', 'direct-implementation', 'spec-required']) {
      assert.ok(text.includes(category), `falta la categoría ${category}`)
    }
    assert.ok(text.includes('clarification-needed'), 'falta clarification-needed como pre-estado')
    assert.match(text, /not sufficient|insufficient/i)
    assert.match(text, /in home/)
    assert.match(text, /if and only if/i)
    // Un cambio funcional sin delta no se degrada a archive silencioso: exige un delta.
    assert.match(text, /functional change without a delta/i)
    assert.match(text, /requires a delta/i)
    assert.match(text, /ancleto specs check/)
    assert.match(text, /`spec-required`/)

    const pathB = normalize(section(raw, '### Path B: Direct-Implementation Changes', '\n### '))
    assert.match(pathB, /silence/)
    assert.match(pathB, /delay/)
    assert.match(pathB, /\*\*🛑 REQUIRED USER CONFIRMATION\*\*/)
    assert.match(pathB, /classified as direct/)
  }

  function guardTriageConformityReference(raw) {
    const conf = normalize(section(raw, '## Conformity change'))
    assert.match(conf, /`agents\/orchestrator\.md`/)
    assert.match(conf, /`## Triage Rules`/)
    assert.match(conf, /ancleto specs check/)
    assert.match(conf, /fail-closed/)
    assert.doesNotMatch(conf, /if and only if/i, 'triage no debe repetir la definición literal')
    assert.doesNotMatch(conf, /ADDED Requirements/, 'triage no debe repetir las condiciones del delta')
    assert.doesNotMatch(conf, /se rechaza/, 'triage no debe duplicar el texto de rechazo')
  }

  function guardWorkflowRouting(text) {
    assert.doesNotMatch(text, /\|\s*`specs\/` missing\s*\|\s*`ancleto-continue`\s*\|/)
    assert.match(text, /conformity/i)
    assert.match(text, /`agents\/orchestrator\.md`/)
    assert.match(text, /no delta|create no delta|does NOT need a delta/i)
    assert.match(text, /functional change/i)
    assert.match(text, /ancleto specs check/)
  }

  // ROUND 2: el contrato sin delta del reviewer exige las dos condiciones. (a) la cita
  // resuelve contra la spec canonica y (b) el Requirement citado y sus escenarios
  // describen el comportamiento restaurado. La relevancia (b) no es mecanizable, asi que
  // su fallo se reporta como CRITICAL: la resolubilidad sola no prueba conformidad.
  function guardReviewerNoDeltaConformity(text) {
    const t = normalize(text)
    assert.match(t, /\(a\)/)
    assert.match(t, /citation/)
    assert.match(t, /canonical spec/)
    assert.match(t, /\(b\)/)
    assert.match(t, /cited Requirement/)
    assert.match(t, /scenarios/)
    assert.match(t, /CRITICAL/)
    assert.match(t, /not relevant[^\n]*`CRITICAL`/)
  }

  // ROUND 2: el guardrail de verify se ancla al impacto sobre comportamiento — hay delta
  // O el change cita un Requirement canonico — y no a la presencia desnuda de `specs/`.
  function guardWorkflowVerifyKeying(text) {
    const t = normalize(text)
    assert.match(t, /Never skip `verify`/)
    assert.match(t, /specified behavior/)
    assert.match(t, /delta/)
    assert.match(t, /canonical Requirement/)
    assert.doesNotMatch(t, /`specs\/`/)
  }

  function guardContinueRouting(text) {
    assert.doesNotMatch(text, /skip only if/)
    assert.match(text, /conformity/i)
    assert.match(text, /`agents\/orchestrator\.md`/)
    assert.match(text, /no delta|does NOT need a delta/i)
    assert.match(text, /functional change/i)
    assert.match(text, /ancleto specs check/)
  }

  function guardRefsResolve(canonical, proposal) {
    for (const title of PROMPT_CONTRACT_TITLES) {
      assert.ok(
        canonical.split('\n').some((line) => line.trim() === `### Requirement: ${title}`),
        `la spec canónica no contiene el Requirement: ${title}`
      )
      const refsLines = proposal.split('\n').filter((line) => line.includes('**Refs:**'))
      assert.ok(
        refsLines.some((line) => line.includes(`spec:prompt-contracts#${title}`)),
        `el proposal no cita spec:prompt-contracts#${title} en una línea **Refs:**`
      )
    }
  }

  it('T02 · la conformidad exige una cita resoluble cuando no hay delta', () => {
    assertMutationBreaks(guardCitationRequirement, orchestratorTriage(), [
      ['no resolvable citation', 'any citation']
    ])
    assertMutationBreaks(guardArchiveCitation, archiveNoDelta(readSkill('ancleto-archive')), [
      ['must resolve', 'is optional']
    ])
  })

  it('T02 · la garantía acotada usa "no modifica" y nunca "no toca"', () => {
    assertMutationBreaks(guardBoundedGuarantee, readSkill('ancleto-archive'), [
      ['no modifica', 'no toca']
    ])
  })

  it('T03 · sin cita resoluble el archive no se permite en silencio', () => {
    assertMutationBreaks(guardExplicitReject, orchestratorTriage(), [['se rechaza', '']])
    assertMutationBreaks(guardExplicitReject, archiveNoDelta(readSkill('ancleto-archive')), [
      ['se rechaza', '']
    ])
  })

  it('routing parity · triage y orchestrator comparten categorías y clarificación', () => {
    const silenceMutation = ['silence', 'waiting', { all: true }]
    const categoryMutation = ['direct-test-only', 'test-only', { all: true }]
    assertMutationBreaks(guardRoutingParity, readSkill('triage-clarifier'), [
      ['in home', 'somewhere', { all: true }],
      silenceMutation,
      categoryMutation,
      [
        'Before delegating `direct-implementation`, require',
        'Before delegating `direct-implementation` or `direct-test-only`, require'
      ],
      ['`direct-test-only` does not add this confirmation stop', '']
    ])
    assertMutationBreaks(guardRoutingParity, readFile('agents', 'orchestrator.md'), [
      ['in home', 'somewhere', { all: true }],
      silenceMutation,
      categoryMutation,
      [
        'a functional change without a delta requires a delta (`spec-required`)',
        'a functional change without a delta needs no delta'
      ],
      ['ancleto specs check', 'specs lint'],
      ['🛑 REQUIRED USER CONFIRMATION', 'Optional confirmation']
    ])
  })

  it('routing parity · la definición de conformidad vive en orchestrator y triage la referencia', () => {
    assertMutationBreaks(guardTriageConformityReference, readSkill('triage-clarifier'), [
      ['`agents/orchestrator.md` → `## Triage Rules`', 'this skill'],
      [
        'See `agents/orchestrator.md`',
        'A change is a **change de conformidad** if and only if See `agents/orchestrator.md`'
      ]
    ])
  })

  it('routing parity · workflow y continue distinguen conformidad de cambio funcional', () => {
    assertMutationBreaks(guardWorkflowRouting, normalize(readSkill('ancleto-workflow')), [
      [
        '| `proposal.md` missing | `ancleto-continue` |',
        '| `proposal.md` missing | `ancleto-continue` |\n| `specs/` missing | `ancleto-continue` |'
      ],
      ['`agents/orchestrator.md`', 'the routing tables'],
      ['ancleto specs check', 'specs lint']
    ])
    assertMutationBreaks(guardContinueRouting, normalize(readSkill('ancleto-continue')), [
      ['## Steps', '## Steps\nskip only if the change specifies no behavior'],
      ['`agents/orchestrator.md`', 'this skill'],
      ['ancleto specs check', 'specs lint']
    ])
  })

  it('T02 · el change se resuelve en activo o archive y un path incorrecto rompe el guard', () => {
    const dir = resolveChangeDir(CHANGE_NAME)
    assert.ok(existsSync(join(dir, 'proposal.md')), 'el proposal debe existir en el directorio resuelto')
    // Mutacion 1: un nombre inexistente no resuelve (cero matches).
    assert.throws(() => resolveChangeDir(`${CHANGE_NAME}-inexistente`), /exactamente una ruta/)
    // Mutacion 2: una raiz incorrecta apunta a un path que no contiene el change.
    assert.throws(
      () => resolveChangeDir(CHANGE_NAME, join(ROOT, 'aspec', 'changes', 'archive')),
      /exactamente una ruta/
    )
  })

  it('Gap 1 · el resolver reconoce el sufijo del archive (endsWith, no startsWith)', () => {
    withTempChangeRoot((root) => {
      const archived = archivedDir(root)
      writeProposal(archived)

      const resolved = resolveChangeDir(CHANGE_NAME, root)
      assert.equal(resolved, archived, 'debe resolver al directorio archivado por su sufijo')
      // La ruta archivada no empieza con el nombre: probar startsWith habria fallado.
      assert.ok(resolved.endsWith(`-${CHANGE_NAME}`), 'el match es por sufijo `-<name>`')
    })
  })

  it('Gap 1 · un archivo con el sufijo extendido no compite (sigue habiendo un solo match)', () => {
    withTempChangeRoot((root) => {
      const archived = archivedDir(root)
      const extended = `${archived}-extra`
      writeProposal(archived)
      writeProposal(extended)

      const resolved = resolveChangeDir(CHANGE_NAME, root)
      assert.equal(resolved, archived, 'el sufijo extendido `...-extra` no debe matchear')
    })
  })

  it('Gap 1 · activo y archive a la vez fallan cerrado (dos matches)', () => {
    withTempChangeRoot((root) => {
      writeProposal(join(root, CHANGE_NAME))
      writeProposal(archivedDir(root))

      assert.throws(() => resolveChangeDir(CHANGE_NAME, root), /exactamente una ruta/)
    })
  })

  it('Gap 1 · sin candidatos falla cerrado (cero matches)', () => {
    withTempChangeRoot((root) => {
      mkdirSync(join(root, 'archive'), { recursive: true })
      assert.throws(() => resolveChangeDir(CHANGE_NAME, root), /exactamente una ruta/)
    })
  })

  it('ROUND 2 · el reviewer exige resolubilidad Y relevancia del Requirement citado', () => {
    assertMutationBreaks(
      guardReviewerNoDeltaConformity,
      agentSection('reviewer', '### 1. aspec Change', '\n### '),
      [
        [
          'the cited Requirement and its scenarios describe the behavior the change restores',
          'the citation exists'
        ],
        [
          'If (b) fails, report the citation as not relevant as a `CRITICAL` finding',
          'If (b) fails, report the citation as not relevant as a `SUGGESTION` finding'
        ]
      ]
    )
  })

  it('ROUND 2 · el guardrail de verify se ancla al impacto de comportamiento, no a specs/', () => {
    assertMutationBreaks(
      guardWorkflowVerifyKeying,
      normalize(section(readSkill('ancleto-workflow'), '## Guardrails')),
      [
        [
          'a delta is present OR the change cites a canonical Requirement',
          '`specs/` is present'
        ]
      ]
    )
  })

  it('T02 · los refs de promoción resuelven contra la spec canónica (read-only)', () => {
    const canonical = readFile('aspec', 'specs', 'prompt-contracts', 'spec.md')
    const proposal = readFileSync(join(resolveChangeDir(CHANGE_NAME), 'proposal.md'), 'utf8')
    assertMutationBreaks(
      (text) => guardRefsResolve(text, proposal),
      canonical,
      [[`### Requirement: ${PROMPT_CONTRACT_TITLES[0]}`, '### Requirement: Otro título']]
    )
    assertMutationBreaks(
      (text) => guardRefsResolve(canonical, text),
      proposal,
      [
        [
          `spec:prompt-contracts#${PROMPT_CONTRACT_TITLES[0]}`,
          'spec:prompt-contracts#Otro título',
          { all: true }
        ]
      ]
    )
  })
})

describe('content guards - orden del archive (promocion antes del move)', () => {
  const readSkill = (name) => readFileSync(join(ROOT, 'skills', name, 'SKILL.md'), 'utf8')

  // Marcadores textuales estables de cada paso. Se comparan índices, nunca números de línea.
  const CASES = [
    {
      skill: 'ancleto-archive',
      promotion: '### 5. Promote approved decisions',
      move: '### 6. Perform the archive'
    },
    {
      skill: 'ancleto-bulk-archive',
      promotion: 'c. **Promote approved decisions**',
      move: 'd. **Archive**'
    }
  ]

  function guardPromotionBeforeMove(text, promotion, move) {
    const promotionIndex = text.indexOf(promotion)
    const moveIndex = text.indexOf(move)
    assert.ok(promotionIndex >= 0, `falta el paso de promoción: ${promotion}`)
    assert.ok(moveIndex >= 0, `falta el paso de move: ${move}`)
    assert.ok(promotionIndex < moveIndex, 'la promoción de decisiones debe preceder al move')
  }

  for (const { skill, promotion, move } of CASES) {
    it(`${skill} promueve las decisiones aprobadas antes de mover el change`, () => {
      const text = readSkill(skill)
      guardPromotionBeforeMove(text, promotion, move)

      // Mutación: intercambia ambos pasos; el orden invertido debe romper el guard.
      const swapped = text
        .replace(promotion, '\u0000PROMOTION\u0000')
        .replace(move, promotion)
        .replace('\u0000PROMOTION\u0000', move)
      assert.throws(
        () => guardPromotionBeforeMove(swapped, promotion, move),
        'el guard debe fallar cuando el move precede a la promoción'
      )
    })
  }

  // Phase 9 debe rutear por el gate de archive (merge/sync -> preflight -> promocion ->
  // move -> summary) y nunca mover el change directamente. La mutacion que sustituye la
  // secuencia por un move directo debe romper el guard.
  const onboardPhase9 = (text) => normalize(section(text, '## Phase 9: Archive', '\n## '))

  function guardOnboardArchiveGate(text) {
    const t = onboardPhase9(text)
    assert.match(t, /`ancleto-archive`/, 'Phase 9 debe rutear por el gate de archive')
    const sequence = ['merge/sync specs', 'read-only preflight', 'promote approved decisions', 'move (phase B)', 'summary']
    const indexes = sequence.map((step) => {
      const index = t.indexOf(step)
      assert.ok(index >= 0, `Phase 9 debe declarar el paso del gate: ${step}`)
      return index
    })
    for (let i = 1; i < indexes.length; i++) {
      assert.ok(indexes[i - 1] < indexes[i], 'Phase 9 debe respetar el orden merge → preflight → promoción → move → summary')
    }
    const promote = t.indexOf('promote')
    const move = t.indexOf('move')
    assert.ok(promote >= 0 && move >= 0, 'Phase 9 debe declarar promoción y move')
    assert.ok(promote < move, 'la promoción de decisiones debe preceder al move en Phase 9')
    assert.match(t, /Never move the change directly/, 'Phase 9 no debe instruir un move directo')
    for (const literal of [
      'no archivado; memoria pendiente',
      'not archived; memory pending',
      'memoria promovida; NO archivado',
      'memory promoted; NOT archived'
    ]) {
      assert.ok(t.includes(literal), `Phase 9 debe reportar el literal de fallo: ${literal}`)
    }
  }

  it('ancleto-onboard Phase 9 rutea por el gate y promueve antes de mover', () => {
    assertMutationBreaks(guardOnboardArchiveGate, readSkill('ancleto-onboard'), [
      [
        'merge/sync specs → read-only preflight of the approved `## Decisiones` batch → promote approved decisions → move (phase B) → summary',
        'move the change directly'
      ],
      ['promote approved decisions → move (phase B)', 'move (phase B) → promote approved decisions'],
      ['Never move the change directly', 'Move the change directly']
    ])
  })

  // El fallo se reporta con el literal canonico en español o con su equivalente exacto en
  // ingles (superficies de agente). Una superficie sin ninguna de las dos variantes rompe
  // la garantia.
  const FAILURE_LITERALS = {
    pending: ['no archivado; memoria pendiente', 'not archived; memory pending'],
    promoted: ['memoria promovida; NO archivado', 'memory promoted; NOT archived']
  }

  const FAILURE_SURFACES = [
    {
      label: 'skills/ancleto-archive/SKILL.md',
      text: () => readSkill('ancleto-archive'),
      move: '### 6. Perform the archive'
    },
    {
      label: 'skills/ancleto-bulk-archive/SKILL.md',
      text: () => readSkill('ancleto-bulk-archive'),
      move: 'd. **Archive**'
    },
    {
      label: 'agents/documenter.md',
      text: () => readFileSync(join(ROOT, 'agents', 'documenter.md'), 'utf8')
    },
    {
      label: 'agents/orchestrator.md',
      text: () => readFileSync(join(ROOT, 'agents', 'orchestrator.md'), 'utf8')
    }
  ]

  function guardFailureMessages(text, label, move) {
    const matches = (literals) => literals.filter((literal) => text.includes(literal))
    const pending = matches(FAILURE_LITERALS.pending)
    const promoted = matches(FAILURE_LITERALS.promoted)
    assert.ok(
      pending.length > 0,
      `${label} no reporta el fallo previo al move (${FAILURE_LITERALS.pending.join(' | ')})`
    )
    assert.ok(
      promoted.length > 0,
      `${label} no reporta el fallo del move tras promoción (${FAILURE_LITERALS.promoted.join(' | ')})`
    )
    if (move) {
      const moveIndex = text.indexOf(move)
      assert.ok(moveIndex >= 0, `${label}: falta el paso de move ${move}`)
      assert.ok(
        text.indexOf(pending[0]) < moveIndex,
        `${label} debe reportar el fallo previo al move antes del paso de move`
      )
    }
    assert.doesNotMatch(text, /archivado, memoria pendiente/i, `${label} conserva el texto viejo`)
    assert.doesNotMatch(text, /archived, memory pending/i, `${label} conserva el texto viejo`)
  }

  it('reporta los dos textos de fallo en las cuatro superficies y descarta el viejo', () => {
    for (const surface of FAILURE_SURFACES) {
      guardFailureMessages(surface.text(), surface.label, surface.move)
    }
    // Mutación: quitar ambas variantes (todas sus apariciones) rompe el guard.
    const withoutPending = readSkill('ancleto-archive')
      .split('no archivado; memoria pendiente')
      .join('')
      .split('not archived; memory pending')
      .join('')
    assert.throws(
      () => guardFailureMessages(withoutPending, 'ancleto-archive', '### 6. Perform the archive'),
      'una superficie sin literal de fallo debe romper el guard'
    )
  })
})

describe('content guards - archive en dos fases (merge, promocion, move)', () => {
  const readAgent = (name) => readFileSync(join(ROOT, 'agents', `${name}.md`), 'utf8')

  // Marcadores textuales estables. Se comparan indices, nunca numeros de linea.
  const DOCUMENTER_PHASE_A = '### Phase A — Merge'
  const DOCUMENTER_PHASE_B = '### Phase B — Move'
  const ORCH_PHASE_A = '`@documenter` phase A** (merge only)'
  const ORCH_PROMOTION = 'run the Promotion pass for approved'
  const ORCH_PHASE_B = '`@documenter` phase B** (move only)'

  function guardDocumenterPhases(text) {
    const phaseAIndex = text.indexOf(DOCUMENTER_PHASE_A)
    const phaseBIndex = text.indexOf(DOCUMENTER_PHASE_B)
    assert.ok(phaseAIndex >= 0, `falta ${DOCUMENTER_PHASE_A}`)
    assert.ok(phaseBIndex >= 0, `falta ${DOCUMENTER_PHASE_B}`)
    assert.ok(phaseAIndex < phaseBIndex, 'Phase A debe preceder a Phase B')

    const phaseA = normalize(section(text, DOCUMENTER_PHASE_A, '\n### '))
    const phaseB = normalize(section(text, DOCUMENTER_PHASE_B, '\n## '))
    assert.match(phaseA, /Do NOT move the change folder/i, 'Phase A no debe mover el change folder')
    assert.match(phaseB, /moving\*\*.*aspec\/changes\/archive\//, 'Phase B debe mover el change folder')
    assert.match(phaseB, /A promotion failure means Phase B is NOT invoked/, 'un fallo de promocion no invoca Phase B')
    assert.match(phaseB, /memory promoted; NOT archived/, 'un fallo del move despues de promocion se reporta explicito')
  }

  function guardOrchestratorArchiveOrder(text) {
    const phaseA = text.indexOf(ORCH_PHASE_A)
    const promotion = text.indexOf(ORCH_PROMOTION)
    const phaseB = text.indexOf(ORCH_PHASE_B)
    assert.ok(phaseA >= 0, 'falta el marcador de phase A (merge)')
    assert.ok(promotion >= 0, 'falta el marcador de la Promotion pass')
    assert.ok(phaseB >= 0, 'falta el marcador de phase B (move)')
    assert.ok(phaseA < promotion, 'phase A (merge) debe preceder a la Promotion pass')
    assert.ok(promotion < phaseB, 'la Promotion pass debe preceder a phase B (move)')
  }

  it('el documenter declara Phase A (merge, sin mover) antes de Phase B (move)', () => {
    const text = readAgent('documenter')
    guardDocumenterPhases(text)

    // Mutacion: intercambia las cabeceras; el orden invertido debe romper el guard.
    const swapped = text
      .replace(DOCUMENTER_PHASE_A, '\u0000PHASE_A\u0000')
      .replace(DOCUMENTER_PHASE_B, DOCUMENTER_PHASE_A)
      .replace('\u0000PHASE_A\u0000', DOCUMENTER_PHASE_B)
    assert.throws(
      () => guardDocumenterPhases(swapped),
      'el guard debe fallar cuando Phase B precede a Phase A'
    )
  })

  it('el orchestrator corre la promocion despues del merge y antes del move', () => {
    const text = readAgent('orchestrator')
    guardOrchestratorArchiveOrder(text)

    // Mutacion: intercambia los marcadores de fase; la promocion ya no queda entre ambos.
    const swapped = text
      .replace(ORCH_PHASE_A, '\u0000PHASE_A\u0000')
      .replace(ORCH_PHASE_B, ORCH_PHASE_A)
      .replace('\u0000PHASE_A\u0000', ORCH_PHASE_B)
    assert.throws(
      () => guardOrchestratorArchiveOrder(swapped),
      'el guard debe fallar cuando el move precede a la promocion o al merge'
    )
  })
})

describe('content guards - atomicidad acotada de specs merge', () => {
  const CHANGE_NAME = 'specs-merge-hardening'

  // Activo o un unico match en archive/ con proposal.md; 0 o >=2 fallan cerrado.
  function resolveChangeDir() {
    const changeRoot = join(ROOT, 'aspec', 'changes')
    const archive = join(changeRoot, 'archive')
    const candidates = [join(changeRoot, CHANGE_NAME)]
    if (existsSync(archive)) {
      for (const entry of readdirSync(archive, { withFileTypes: true })) {
        if (entry.isDirectory() && entry.name.endsWith(`-${CHANGE_NAME}`)) {
          candidates.push(join(archive, entry.name))
        }
      }
    }
    const matches = candidates.filter((dir) => existsSync(join(dir, 'proposal.md')))
    assert.equal(matches.length, 1, `${CHANGE_NAME} debe resolver a exactamente una ruta activa o archivada`)
    return matches[0]
  }

  function guardBoundedAtomicity(text) {
    assert.match(text, /NO transaccional/, 'la fase de escritura debe declararse no transaccional')
    assert.match(text, /NO SHALL prometer ninguna garant[ií]a de atomicidad/, 'falta la exclusion explicita')
    assert.doesNotMatch(text, /escritura (es|ser[aá]) at[oó]mica/i, 'no debe prometer atomicidad de la fase de escritura')
  }

  it('el delta documenta la exclusion de atomicidad y una mutacion rompe el guard', () => {
    const dir = resolveChangeDir()
    const text = readFileSync(join(dir, 'specs', 'spec-sync', 'spec.md'), 'utf8')
    guardBoundedAtomicity(text)
    assert.throws(
      () => guardBoundedAtomicity(text.replace('NO transaccional', 'transaccional')),
      'quitar la exclusion debe romper el guard'
    )
    assert.throws(
      () => guardBoundedAtomicity(`${text}\nLa fase de escritura es atómica.\n`),
      'una promesa de atomicidad de escritura debe romper el guard'
    )
  })
})

describe('content guards - specs canónicas sin headings de delta (specs-merge-canonical-guard)', () => {
  // Los headings de sección de delta son sintaxis legítima SOLO en
  // `aspec/changes/**`. En la canónica son un estado inválido que el merge
  // rechaza fail-closed.
  const DELTA_SECTION_HEADINGS = [
    '## ADDED Requirements',
    '## MODIFIED Requirements',
    '## REMOVED Requirements',
    '## RENAMED Requirements'
  ]

  const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const headingPattern = (heading) => new RegExp(`^${escapeRegExp(heading)}\\s*$`, 'm')

  // `mdFiles` es el helper de lectura recursiva existente. El scan arranca en
  // `aspec/specs`, así que `aspec/changes/**` queda excluido por construcción:
  // este mismo repo tiene deltas con esos headings y el guard no debe verlos.
  function canonicalSpecFiles() {
    return mdFiles(join(ROOT, 'aspec', 'specs')).filter((file) => basename(file) === 'spec.md')
  }

  it('ninguna aspec/specs/**/spec.md contiene un heading de sección de delta', () => {
    const files = canonicalSpecFiles()
    assert.ok(files.length > 0, 'el scan debe encontrar specs canónicas')
    for (const file of files) {
      const rel = relative(ROOT, file).replace(/\\/g, '/')
      assert.ok(rel.startsWith('aspec/specs/'), `${rel} no es una spec canónica`)
      assert.ok(!rel.startsWith('aspec/changes/'), `${rel} no debe entrar al scan canónico`)
      const text = readFileSync(file, 'utf8')
      for (const heading of DELTA_SECTION_HEADINGS) {
        assert.doesNotMatch(text, headingPattern(heading), `${rel} contiene "${heading}"`)
      }
    }
  })

  it('las canonales reparadas usan ## Requirements y no conservan el heading de delta', () => {
    for (const capability of ['copilot-support', 'legacy-import']) {
      const file = join(ROOT, 'aspec', 'specs', capability, 'spec.md')
      assert.ok(existsSync(file), `falta ${capability}/spec.md`)
      const text = readFileSync(file, 'utf8')
      assert.match(text, /^## Requirements\s*$/m, `${capability} debe usar ## Requirements`)
      for (const heading of DELTA_SECTION_HEADINGS) {
        assert.doesNotMatch(text, headingPattern(heading), `${capability} conserva "${heading}"`)
      }
    }
  })
})

describe('content guards - archive sync via specs merge (archive-sync-via-specs-merge)', () => {
  const readFile = (...parts) => readFileSync(join(ROOT, ...parts), 'utf8')

  const SURFACES = [
    { label: 'skills/ancleto-archive/SKILL.md', text: () => readFile('skills', 'ancleto-archive', 'SKILL.md') },
    { label: 'skills/ancleto-bulk-archive/SKILL.md', text: () => readFile('skills', 'ancleto-bulk-archive', 'SKILL.md') },
    { label: 'agents/documenter.md', text: () => readFile('agents', 'documenter.md') }
  ]

  // Las formas concretas del bypass que el ruteo elimina. La mera lista de headings de
  // delta no es una instruccion de edicion y no se prohibe.
  const MANUAL_EDIT_INSTRUCTIONS = [
    /edit `aspec\/specs\/<capability>\/spec\.md`:/,
    /apply the delta to `aspec\/specs\/<capability>\/spec\.md`/,
    /If needed, update the relevant source-of-truth specs/
  ]

  // MODIFIED reemplaza el bloque completo: una promesa de preservacion contradice la
  // spec canonica y produce una spec distinta de la real.
  const PRESERVATION_CLAIM = /preserv\w*\b[^.\n]{0,60}(?:scenarios not mentioned|unmentioned scenarios)/i

  function guardRoutesThroughMerge(text) {
    assert.match(text, /ancleto specs merge --change/, 'debe rutear el sync por specs merge')
    assert.match(text, /never edit `aspec\/specs\/<capability>\/spec\.md` by hand/i, 'debe prohibir la edicion manual')
    assert.match(
      text,
      /never apply `ADDED`, `MODIFIED`, `REMOVED` or `RENAMED` yourself/i,
      'debe prohibir aplicar las cuatro operaciones a mano'
    )
    for (const pattern of MANUAL_EDIT_INSTRUCTIONS) {
      assert.doesNotMatch(text, pattern, `reintroduce la instruccion de edicion manual: ${pattern}`)
    }
    assert.doesNotMatch(text, PRESERVATION_CLAIM, 'no debe prometer que MODIFIED preserva scenarios no mencionados')
  }

  // El camino sin delta no se toca: sigue reportando `sin delta` y el skip de bulk §5c.
  function guardNoDeltaPath(text) {
    assert.match(text, /`sin delta`/)
    assert.match(text, /spec:<capability>#<requirement>/)
  }

  it('las dos skills y el documenter rutean el sync por specs merge y no editan a mano', () => {
    for (const surface of SURFACES) guardRoutesThroughMerge(surface.text())

    const archive = SURFACES[0].text()
    // Mutacion 1: revertir la invocacion a la edicion manual de las cuatro operaciones.
    assertMutationBreaks(guardRoutesThroughMerge, archive, [
      [
        'run `ancleto specs merge --change <name> --json`',
        'edit `aspec/specs/<capability>/spec.md`:\n  - `## ADDED Requirements` → add new blocks'
      ]
    ])
    // Mutacion 2: conservar el merge pero reintroducir la promesa de preservacion.
    assertMutationBreaks(guardRoutesThroughMerge, archive, [
      [
        'never apply `ADDED`, `MODIFIED`, `REMOVED` or `RENAMED` yourself',
        'MODIFIED Requirements → update the matching requirement, preserving scenarios not mentioned in the delta'
      ]
    ])
    // Mutacion 3: la misma reversión en el bulk y en el documenter rompe el guard.
    assertMutationBreaks(guardRoutesThroughMerge, SURFACES[1].text(), [
      [
        'run `ancleto specs merge --change <name> --json`',
        'apply the delta to `aspec/specs/<capability>/spec.md` (ADDED adds; MODIFIED updates preserving unmentioned scenarios)'
      ]
    ])
    assertMutationBreaks(guardRoutesThroughMerge, SURFACES[2].text(), [
      ['`ancleto specs merge --change {change-name} --json`', 'If needed, update the relevant source-of-truth specs']
    ])
  })

  it('el camino sin delta conserva `sin delta` en archive y documenter, y el skip de bulk §5c', () => {
    const archive = SURFACES[0].text()
    const bulk = SURFACES[1].text()
    const documenter = SURFACES[2].text()
    guardNoDeltaPath(archive)
    guardNoDeltaPath(documenter)
    assert.match(bulk, /neither → skip sync, warn the user/, 'el skip de §5c no debe cambiar')

    assertMutationBreaks(guardNoDeltaPath, archive, [
      ['`sin delta`', 'the delta', { all: true }]
    ])
  })

  // Texto CORE del contrato fail-closed: si desaparece, el archive puede mover el change
  // sin sincronizar, perder el motivo del conflicto o frenar el resto del lote.
  function guardFailClosedCore(archiveText, bulkText) {
    const archive = normalize(archiveText)
    const bulk = normalize(bulkText)
    for (const [label, t] of [['ancleto-archive', archive], ['ancleto-bulk-archive', bulk]]) {
      assert.match(t, /any non-zero exit code/i, `${label}: falta el corte por exit code != 0`)
      assert.match(t, /in particular 2 for a fail-closed conflict/i, `${label}: falta el abort por exit 2`)
      assert.match(t, /report the capability/i, `${label}: falta el reporte de capability + requirement + reason`)
      assert.match(t, /`changed:false`/, `${label}: falta la idempotencia con changed:false`)
    }
    // (a) cada skill aborta SU change sin preflight, sin promoción y sin move.
    assert.match(archive, /ABORT/)
    assert.match(archive, /do not run/i)
    assert.match(archive, /do not promote/i)
    assert.match(archive, /do not move/i)
    assert.match(bulk, /record that change as failed/)
    assert.match(bulk, /do not run/i)
    assert.match(bulk, /promotion/)
    assert.match(bulk, /do not move/i)
    // (d) el fallo de un change no frena el resto del lote.
    assert.match(bulk, /continue with the rest of the batch/, 'ancleto-bulk-archive: el lote debe continuar')
  }

  it('el fail-closed de specs merge queda pineado en archive y bulk archive', () => {
    const archive = SURFACES[0].text()
    const bulk = SURFACES[1].text()
    assert.doesNotThrow(() => guardFailClosedCore(archive, bulk))

    // (a) revertir el abort del archive rompe el guard.
    assertMutationBreaks(
      (text) => {
        const t = normalize(text)
        assert.match(t, /ABORT/)
        assert.match(t, /do not run/i)
        assert.match(t, /do not promote/i)
        assert.match(t, /do not move/i)
      },
      archive,
      [['Do not run the preflight, do not promote, do not move the directory', 'Run the preflight and the promotion, then move the directory']]
    )
    // (a) revertir el abort per-change del bulk y (d) frenar el lote rompen el guard.
    assertMutationBreaks(
      (text) => {
        const t = normalize(text)
        assert.match(t, /record that change as failed/)
        assert.match(t, /do not run/i)
        assert.match(t, /promotion/)
        assert.match(t, /do not move/i)
      },
      bulk,
      [['record that change as failed, do not run its preflight or promotion, do not move it', 'continue with its preflight, promotion and move']]
    )
    assertMutationBreaks(
      (text) => assert.match(normalize(text), /continue with the rest of the batch/),
      bulk,
      [['continue with the rest of the batch', 'abort the whole batch', { all: true }]]
    )
    // (b) el reporte capability + requirement + reason no puede degradarse.
    assertMutationBreaks(
      (text) => assert.match(normalize(text), /report the capability/i),
      bulk,
      [['report the capability, the requirement and the reason', 'report the failure', { all: true }]]
    )
    // (c) la idempotencia no puede perderse.
    assertMutationBreaks(
      (text) => assert.match(normalize(text), /`changed:false`/),
      archive,
      [['`changed:false` on a re-run means it was already applied', 'a re-run applies it again']]
    )
  })

  it('el documenter ya no instruye el manejo manual de secciones delta y rutea por specs merge', () => {
    const t = SURFACES[2].text()
    assert.doesNotMatch(t, /Handle these delta sections carefully/i, 'no debe quedar la instrucción manual removida')
    assert.doesNotMatch(t, /ADDED\/MODIFIED\/REMOVED/, 'no debe reaparecer la lista manual de operaciones')
    assert.match(t, /ancleto specs merge --change \{change-name\} --json/, 'debe rutear el sync por specs merge')
  })
})

describe('content guards - política de test automation', () => {
  it('el template declara el bloque LOCKED: test-automation con la regla de viabilidad', () => {
    const t = readFileSync(join(ROOT, 'templates', 'AGENTS.md'), 'utf8')
    assert.match(t, /<!-- LOCKED: test-automation -->/)
    assert.match(t, /E2E no viable/)
    assert.match(t, /cleto-test/)
    assert.match(t, /tool-agnostic/)
  })

  it('propose y spec-writer referencian la política y la skill cleto-test', () => {
    const propose = readFileSync(join(ROOT, 'skills', 'ancleto-propose', 'SKILL.md'), 'utf8')
    const specWriter = readFileSync(join(ROOT, 'agents', 'spec-writer.md'), 'utf8')
    for (const t of [propose, specWriter]) {
      assert.match(t, /LOCKED: test-automation/)
      assert.match(t, /cleto-test/)
      assert.match(t, /E2E no viable/)
    }
  })

  it('la skill cleto-test declara detección tool-agnostic y Playwright como adapter', () => {
    const t = readFileSync(join(ROOT, 'skills', 'cleto-test', 'SKILL.md'), 'utf8')
    assert.match(t, /name: cleto-test/)
    assert.match(t, /## Step 1 — Detect the test tool/)
    assert.match(t, /Playwright adapter/)
    assert.match(t, /PRODUCT\.md/)
  })
})

describe('content guards - orquestador slim con skill consolidada on-demand (contract-slim-json-returns)', () => {
  const LEGACY_SKILLS = [
    'ancleto-orchestrator-path-a',
    'ancleto-orchestrator-path-b',
    'ancleto-orchestrator-team-memory',
    'ancleto-orchestrator-explore',
    'ancleto-orchestrator-seed',
    'ancleto-orchestrator-communication',
    'ancleto-orchestrator-machine-env',
    'ancleto-orchestrator-intake',
    'ancleto-orchestrator-triage'
  ]
  const PLAYBOOK = 'ancleto-orchestrator-playbook'
  const playbookPath = join(ROOT, 'skills', PLAYBOOK, 'SKILL.md')

  function normalizedSentences(text) {
    return normalize(text)
      .split(/(?<=[.!?])\s+/)
      .map((sentence) => sentence.trim())
      .filter((sentence) => sentence.length >= 60)
  }

  function guardConsolidatedPointer(text) {
    assert.ok(text.includes(`\`${PLAYBOOK}\``), 'falta el puntero a la skill consolidada')
    for (const skill of LEGACY_SKILLS) {
      assert.ok(!text.includes(`\`${skill}\``), `puntero obsoleto a ${skill}`)
    }
  }

  function guardNoOverlap(playbookText) {
    const orchestrator = normalize(readAgent('orchestrator'))
    for (const sentence of normalizedSentences(playbookText)) {
      assert.ok(
        !orchestrator.includes(sentence),
        `solapamiento literal con orchestrator: ${sentence.slice(0, 70)}`
      )
    }
  }

  it('el orquestador apunta a la skill consolidada y no a las nueve skills separadas', () => {
    const orchestrator = readAgent('orchestrator')
    assert.doesNotThrow(() => guardConsolidatedPointer(orchestrator))
    assertMutationBreaks(guardConsolidatedPointer, orchestrator, [
      ['`ancleto-orchestrator-playbook`', '`ancleto-orchestrator-other`', { all: true }]
    ])
  })

  it('las nueve carpetas separadas ya no existen y el playbook las reemplaza', () => {
    for (const skill of LEGACY_SKILLS) {
      const file = join(ROOT, 'skills', skill, 'SKILL.md')
      assert.equal(existsSync(file), false, `la vieja skill ${skill} no debe existir`)
    }
    assert.ok(existsSync(playbookPath), 'falta la skill consolidada')
  })

  it('el playbook consolidado cumple la convencion de frontmatter de skills', () => {
    const text = readFileSync(playbookPath, 'utf8')
    const guard = (raw) => {
      const fm = raw.match(/^---\n([\s\S]*?)\n---\n/)
      assert.ok(fm, 'falta el bloque de frontmatter')
      const lines = fm[1].split('\n')
      const hasValue = (key) =>
        lines.some((line) => line.startsWith(`${key}:`) && line.slice(key.length + 1).trim().length > 0)
      for (const key of ['name', 'description', 'license', 'compatibility']) {
        assert.ok(hasValue(key), `frontmatter sin ${key}`)
      }
      assert.ok(lines.includes(`name: ${PLAYBOOK}`), 'name debe coincidir con el directorio')
      assert.ok(lines.includes('metadata:'), 'frontmatter sin metadata')
      assert.ok(lines.includes('  author: ancleto'), 'metadata sin author: ancleto')
      assert.ok(lines.includes("  version: '1.0'"), "metadata sin version: '1.0'")
      assert.ok(raw.slice(fm[0].length).trim().length > 0, 'body vacio')
    }
    assert.doesNotThrow(() => guard(text))
    assertMutationBreaks(guard, text, [
      [`name: ${PLAYBOOK}`, 'name: otro'],
      ['license: MIT', 'license:']
    ])
  })

  it('el playbook no re-declara texto normativo del orquestador', () => {
    const playbook = readFileSync(playbookPath, 'utf8')
    assert.doesNotThrow(() => guardNoOverlap(playbook))
    assertMutationBreaks(guardNoOverlap, playbook, [
      [
        'Apply the orchestrator contract unchanged.',
        'Apply the orchestrator contract unchanged. Scope un-directed repository-context reading with the deterministic budget of `ancleto pack --budget`, not a fixed file ceiling.'
      ]
    ])
  })
})

describe('content guards - envelope estructurado, directiva AGENTS.md y boilerplate de comandos (contract-slim-json-returns)', () => {
  const ENVELOPE_KEYS = ['stage', 'agent', 'language', 'requirements', 'constraints', 'context', 'environment']
  const CONTROL_ARTIFACTS = [
    'task-owned files',
    'Validation Ledger',
    'SPEC UPDATE RECOMMENDED',
    'SEED_ACTION_REQUIRED',
    'GUARANTEE NOT SUSTAINED'
  ]
  const TRANSVERSAL_COMMAND_RULES = [
    /Work Item grounding/,
    /E2E test tasks, run them with the `cleto-test` skill/,
    /For the testing stage, use the `cleto-test` skill/
  ]

  function guardDelegationEnvelope(text) {
    assert.match(
      text,
      /structured envelope with fixed keys: `stage`, `agent`, `language`, `requirements`, `constraints`, `context`, and `environment`/
    )
    for (const key of ENVELOPE_KEYS) assert.ok(text.includes(`\`${key}\``), `falta la clave ${key} del envelope`)
    assert.match(text, /never a prose summary/)
    assert.match(text, /file:line/)
    for (const artifact of CONTROL_ARTIFACTS) assert.ok(text.includes(artifact), `falta el artefacto de control ${artifact}`)
    assert.match(
      text,
      /`environment` carries the rendered `\.ancleto\/machine-env\.md` block only for `bash: true` agents/
    )
    assert.match(text, /leave `environment` empty or absent for `bash: false` agents/)
  }

  function guardAgentsDirective(files) {
    const directive = /Read `AGENTS\.md`/
    for (const { rel, text } of files) {
      const count = text.split(/\r?\n/).filter((line) => directive.test(line)).length
      if (rel.startsWith('skills/') || rel.startsWith('commands/')) {
        assert.equal(count, 0, `${rel} no debe repetir la directiva de lectura de AGENTS.md`)
      } else {
        assert.ok(count <= 1, `${rel} repite la directiva de lectura de AGENTS.md`)
      }
    }
  }

  function guardCommandBoilerplate(commands) {
    for (const { name, text } of commands) {
      const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)
      assert.ok(fm, `${name} sin frontmatter`)
      assert.match(fm[1], /^description:\s*\S/m, `${name} sin description`)
      // Excepción deliberada: commands/cleto-transplant.md es un procedimiento inline
      // autónomo que no invoca ninguna skill y queda fuera de la regla de boilerplate
      // (el requisito delta lo nombra explícitamente).
      if (name === 'cleto-transplant.md') continue
      assert.match(text, /Invoke the `(?:ancleto|cleto)-[\w-]+` skill/, `${name} sin invocacion directa de skill`)
      for (const rule of TRANSVERSAL_COMMAND_RULES) {
        assert.doesNotMatch(text, rule, `${name} repite una regla transversal`)
      }
    }
  }

  it('el orquestador declara el envelope estructurado con claves fijas y artefactos de control', () => {
    const text = readAgent('orchestrator')
    assert.doesNotThrow(() => guardDelegationEnvelope(text))
    assertMutationBreaks(guardDelegationEnvelope, text, [
      ['`constraints`, ', ''],
      ['never a prose summary', 'with a prose summary'],
      ['only for `bash: true` agents', 'for every agent'],
      ['leave `environment` empty or absent for `bash: false` agents', 'send `environment` to all agents']
    ])
  })

  it('la directiva de lectura de AGENTS.md no se repite en skills ni comandos y es una linea por agente', () => {
    const files = [
      ...mdFiles(join(ROOT, 'skills')).map((abs) => ({
        rel: relative(ROOT, abs).replace(/\\/g, '/'),
        text: readFileSync(abs, 'utf8')
      })),
      ...readdirSync(join(ROOT, 'commands'))
        .filter((n) => n.endsWith('.md'))
        .map((n) => ({ rel: `commands/${n}`, text: readFileSync(join(ROOT, 'commands', n), 'utf8') })),
      ...AGENT_NAMES.map((name) => ({ rel: `agents/${name}.md`, text: readAgent(name) }))
    ]
    assert.doesNotThrow(() => guardAgentsDirective(files))
    const skill = files.find((f) => f.rel === 'skills/ancleto-apply/SKILL.md')
    assert.ok(skill, 'falta skills/ancleto-apply/SKILL.md')
    assertMutationBreaks((text) => guardAgentsDirective([{ rel: skill.rel, text }]), skill.text, [
      ['# aspec Apply', 'Read `AGENTS.md` at the repo root for conventions.\n\n# aspec Apply']
    ])
    const coder = readAgent('coder')
    assertMutationBreaks((text) => guardAgentsDirective([{ rel: 'agents/coder.md', text }]), coder, [
      ['# Coder Agent', '# Coder Agent\n\nRead `AGENTS.md` at the repo root for conventions.']
    ])
  })

  it('los comandos se limitan a frontmatter, invocacion de skill y contrato de entrada', () => {
    const commands = readdirSync(join(ROOT, 'commands'))
      .filter((n) => n.endsWith('.md'))
      .map((name) => ({ name, text: readFileSync(join(ROOT, 'commands', name), 'utf8') }))
    assert.doesNotThrow(() => guardCommandBoilerplate(commands))
    const apply = commands.find((c) => c.name === 'cleto-apply.md')
    assert.ok(apply, 'falta commands/cleto-apply.md')
    assertMutationBreaks((text) => guardCommandBoilerplate([{ name: 'cleto-apply.md', text }]), apply.text, [
      ['description: Implement tasks from an aspec change (Experimental)', 'summary: Implement tasks from an aspec change (Experimental)'],
      [
        'Invoke the `ancleto-apply` skill with the Skill tool and follow it exactly; do not improvise steps.',
        'Read the skill and proceed.'
      ],
      [
        '**Input**:',
        'Work Item grounding (when the request references a Work Item) is owned by `@context-resolver`.\n\n**Input**:'
      ]
    ])
  })
})

describe('content guards - paralelismo DAG y fast-lanes (dag-parallelism-fast-lane)', () => {
  const readSkill = (name) => readFileSync(join(ROOT, 'skills', name, 'SKILL.md'), 'utf8')
  const orchestratorTriage = () => agentSection('orchestrator', '## Triage Rules', '\n## ')
  const orchestratorPathA = () =>
    agentSection('orchestrator', '### Path A: Spec-Required Changes', '\n### ')
  const orchestratorPathB = () =>
    agentSection('orchestrator', '### Path B: Direct-Implementation Changes', '\n### ')
  const playbookPathA = () =>
    normalize(section(readSkill('ancleto-orchestrator-playbook'), '## Path A (spec-required)', '\n## '))
  const playbookPathB = () =>
    normalize(
      section(
        readSkill('ancleto-orchestrator-playbook'),
        '## Path B (direct-implementation)',
        '\n## '
      )
    )

  function guardParallelContract(text) {
    assert.match(text, /parallelActions/)
    assert.match(text, /@coder[^\n]*src\/\*\*/)
    assert.match(text, /@tester[^\n]*test\/\*\*/)
    assert.match(text, /docs\/technical-discovery\/\*\*/)
    assert.match(text, /@reviewer[^\n]*(?:incremental|frozen checkpoint)/i)
    assert.match(text, /affected-set/)
    assert.match(text, /ownership[^.;]*disjoint/i)
    assert.match(text, /serializ/i)
  }

  function guardConformityFastLane(text, closedPattern) {
    assert.match(text, /ancleto conformity/)
    assert.match(text, /@spec-writer/)
    assert.match(text, /sin delta/)
    assert.match(text, closedPattern)
  }

  function guardRiskEscalation(text) {
    assert.match(text, /ancleto risk --json/)
    assert.match(text, /recommendedPath: 'fast-lane'/)
    assert.match(text, /ancleto pack/)
    assert.match(text, /npm run lint/)
    assert.match(text, /spec-required/)
    assert.match(text, /escalat/i)
  }

  const guardOrchestratorConformity = (text) => guardConformityFastLane(text, /fails closed/i)
  const guardPlaybookConformity = (text) => guardConformityFastLane(text, /closed failure/i)

  it('agents/orchestrator.md documenta el contrato DAG en Path A y los fast-lanes en Triage/Path B', () => {
    const pathA = orchestratorPathA()
    const triage = orchestratorTriage()
    const pathB = orchestratorPathB()
    guardParallelContract(pathA)
    guardOrchestratorConformity(pathA)
    guardRiskEscalation(triage)
    guardRiskEscalation(pathB)

    assertMutationBreaks(guardParallelContract, pathA, [
      ['parallelActions', 'parallelBranches'],
      ['Ownership is disjoint per branch', 'Ownership is shared per branch'],
      ['serializ', 'batch', { all: true }]
    ])
    assertMutationBreaks(guardOrchestratorConformity, pathA, [
      ['ancleto conformity', 'ancleto scaffold', { all: true }],
      ['sin delta', 'sin cambio']
    ])
    assertMutationBreaks(guardRiskEscalation, triage, [
      ['ancleto risk --json', 'ancleto risk --text']
    ])
    assertMutationBreaks(guardRiskEscalation, pathB, [
      ["recommendedPath: 'fast-lane'", "recommendedPath: 'slow-lane'"]
    ])
  })

  it('el playbook expande el paralelismo y los fast-lanes con los mismos anclajes', () => {
    const pathA = playbookPathA()
    const pathB = playbookPathB()
    guardParallelContract(pathA)
    guardPlaybookConformity(pathA)
    guardRiskEscalation(pathB)

    assertMutationBreaks(guardParallelContract, pathA, [
      ['parallelActions', 'parallelBranches'],
      ['keep ownership disjoint', 'share ownership'],
      ['incrementally on each frozen checkpoint', 'at the end of the change']
    ])
    assertMutationBreaks(guardPlaybookConformity, pathA, [
      ['ancleto conformity', 'ancleto scaffold', { all: true }],
      ['sin delta', 'sin cambio']
    ])
    assertMutationBreaks(guardRiskEscalation, pathB, [
      ['ancleto pack', 'ancleto bundle']
    ])
  })

  it('workflow y triage-clarifier apuntan a los fast-lanes sin redefinir el contrato', () => {
    const workflow = normalize(readSkill('ancleto-workflow'))
    const triage = normalize(readSkill('triage-clarifier'))
    assert.match(workflow, /ancleto conformity/)
    assert.match(workflow, /ancleto risk/)
    assert.match(triage, /ancleto conformity/)
    assert.match(triage, /ancleto risk --json/)
    assert.match(triage, /`agents\/orchestrator\.md`[^\n]*`## Triage Rules`/)
    assert.match(triage, /do not restate it here/i)

    assertMutationBreaks(
      (text) => {
        assert.match(text, /ancleto conformity/)
        assert.match(text, /ancleto risk --json/)
      },
      triage,
      [['ancleto risk --json', 'ancleto risk --text']]
    )
  })
})
