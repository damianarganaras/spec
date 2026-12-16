import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync, writeFileSync, mkdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { createMemoryEngine } from '../src/core/memory/engine.js'
import { planTestSelection } from '../src/core/test-selection.js'
import { run, withDir } from './support/cli.js'

describe('CLI memory context día-cero (token-budget)', () => {
  const MAP = JSON.stringify({
    last_updated: '2020-01-01T00:00:00.000Z',
    total_files: 4,
    tree_summary: { src: 2, test: 2 },
    root_files: []
  }) + '\n'

  it('--out materializa la topología sin memory.db y crea .ancleto/ si falta', () => {
    withDir((dir) => {
      writeFileSync(join(dir, '.discovery-map.json'), MAP)
      assert.equal(existsSync(join(dir, '.ancleto')), false, 'no hay .ancleto/ de partida')

      const r = run(['memory', 'context', '--scope', 'project', '--out', '.ancleto/working-context.md'], dir)
      assert.equal(r.status, 0)
      assert.equal(existsSync(join(dir, '.ancleto', 'memory.db')), false, 'no se abre ni crea base de memoria')
      const wc = readFileSync(join(dir, '.ancleto', 'working-context.md'), 'utf8')
      assert.match(wc, /<ProjectTopology>/)
      assert.match(wc, /Total files: 4/)
      assert.match(wc, /- src: 2/)
      assert.equal(wc.endsWith('\n'), true)
    })
  })

  it('--out crea directorios anidados inexistentes', () => {
    withDir((dir) => {
      writeFileSync(join(dir, '.discovery-map.json'), MAP)
      const r = run(['memory', 'context', '--scope', 'project', '--out', 'out/nested/ctx.md'], dir)
      assert.equal(r.status, 0)
      assert.match(readFileSync(join(dir, 'out', 'nested', 'ctx.md'), 'utf8'), /<ProjectTopology>/)
    })
  })

  it('sin DB ni discovery-map deja el archivo vacío y avisa (no fabrica contenido)', () => {
    withDir((dir) => {
      const r = run(['memory', 'context', '--scope', 'project', '--out', '.ancleto/working-context.md'], dir)
      assert.equal(r.status, 0)
      assert.match(r.stderr, /sin reglas activas/)
      assert.doesNotMatch(r.stdout, /<ProjectTopology>/)
      assert.equal(readFileSync(join(dir, '.ancleto', 'working-context.md'), 'utf8'), '')
    })
  })

  it('sin DB imprime la topología día-cero a stdout', () => {
    withDir((dir) => {
      writeFileSync(join(dir, '.discovery-map.json'), MAP)
      const r = run(['memory', 'context', '--scope', 'project'], dir)
      assert.equal(r.status, 0)
      assert.match(r.stdout, /<ProjectTopology>/)
      assert.match(r.stdout, /Total files: 4/)
      assert.doesNotMatch(r.stderr, /sin reglas activas/)
    })
  })

  it('con memoria mantiene el bloque y el render compartido (stdout == --out)', () => {
    withDir((dir) => {
      mkdirSync(join(dir, '.ancleto'), { recursive: true })
      const engine = createMemoryEngine(join(dir, '.ancleto', 'memory.db'))
      engine.recordNode({ memory_key: 'ctx-rule', type: 'rule', scope: 'project', content: 'Regla de proyecto.' })
      engine.close()

      const stdout = run(['memory', 'context', '--scope', 'project'], dir)
      assert.equal(stdout.status, 0)
      assert.match(stdout.stdout, /<ProjectMemoryRules>/)
      assert.match(stdout.stdout, /- \[ctx-rule\]/)
      assert.equal(stdout.stdout.includes('Regla de proyecto.'), false)

      const out = run(['memory', 'context', '--scope', 'project', '--out', '.ancleto/working-context.md'], dir)
      assert.equal(out.status, 0)
      assert.equal(readFileSync(join(dir, '.ancleto', 'working-context.md'), 'utf8'), stdout.stdout)
    })
  })
})

describe('CLI memory context — conjunto critico (mem-05-critical-set)', () => {
  it('T10: falla con codigo no-cero, nombra la memory_key y no sobrescribe el --out previo', () => {
    withDir((dir) => {
      mkdirSync(join(dir, '.ancleto'), { recursive: true })
      const engine = createMemoryEngine(join(dir, '.ancleto', 'memory.db'))
      try {
        engine.recordNode({ memory_key: 'ctx-real', type: 'rule', scope: 'project', content: 'regla activa' })
      } finally {
        engine.close()
      }
      writeFileSync(join(dir, '.ancletorc'), JSON.stringify({ memory: { criticalKeys: ['ctx-fantasma'] } }) + '\n')
      writeFileSync(join(dir, 'ctx.md'), 'BLOQUE PREVIO\n')

      const r = run(['memory', 'context', '--scope', 'project', '--out', 'ctx.md'], dir)
      assert.notEqual(r.status, 0, 'la superficie explicita falla')
      assert.match(r.stderr, /ctx-fantasma/, 'el error nombra la memory_key')
      assert.equal(readFileSync(join(dir, 'ctx.md'), 'utf8'), 'BLOQUE PREVIO\n', 'el archivo previo no se sobrescribe')
      assert.doesNotMatch(r.stdout, /<ProjectMemoryRules>/, 'no emite un bloque parcial')
    })
  })
  it('un --scope sin valor falla como error de uso y no emite un bloque', () => {
    withDir((dir) => {
      const r = run(['memory', 'context', '--scope'], dir)
      assert.notEqual(r.status, 0, 'el --scope sin valor es un error de uso')
      assert.match(r.stderr, /--scope requiere un valor/)
      assert.doesNotMatch(r.stdout, /<ProjectMemoryRules>/, 'no emite un bloque')
    })
  })
  it('un --scope invalido falla como error de uso antes de renderizar', () => {
    withDir((dir) => {
      const r = run(['memory', 'context', '--scope', 'nope'], dir)
      assert.notEqual(r.status, 0, 'el scope invalido es un error de uso')
      assert.match(r.stderr, /--scope invalido: nope/)
      assert.doesNotMatch(r.stderr, /memory_key/, 'no llega al mensaje del engine')
    })
  })
})

describe('CLI working-context — fallo del refresh en superficies de escritura (mem-05-critical-set)', () => {
  it('memory merge sale != 0 con una clave critica fantasma y no reporta OK', () => {
    withDir((dir) => {
      mkdirSync(join(dir, '.ancleto'), { recursive: true })
      const engine = createMemoryEngine(join(dir, '.ancleto', 'memory.db'))
      try {
        engine.recordNode({ memory_key: 'mrg-target', type: 'rule', scope: 'project', content: 'target vigente' })
        engine.recordNode({ memory_key: 'mrg-src', type: 'rule', scope: 'project', content: 'source a superseder' })
      } finally {
        engine.close()
      }
      writeFileSync(join(dir, '.ancletorc'), JSON.stringify({ memory: { criticalKeys: ['mrg-fantasma'] } }) + '\n')

      const r = run(['memory', 'merge', '--target', 'mrg-target', '--sources', 'mrg-src'], dir)
      assert.notEqual(r.status, 0, 'el merge no se reporta como exito con el bloque derivado desactualizado')
      assert.match(r.stderr, /mrg-fantasma/, 'el error nombra la memory_key')
      assert.doesNotMatch(r.stdout, /merge OK/, 'no afirma exito')
    })
  })

  it('upgrade avisa la clave critica fantasma y no la reporta como "sin reglas activas"', () => {
    withDir((dir) => {
      const install = run(['install', '--project', dir, '--no-mcp', '--tier', 'gratis'], dir)
      assert.equal(install.status, 0, install.stderr)
      const engine = createMemoryEngine(join(dir, '.ancleto', 'memory.db'))
      try {
        engine.recordNode({ memory_key: 'up-rule', type: 'rule', scope: 'project', content: 'regla previa' })
      } finally {
        engine.close()
      }
      const rc = JSON.parse(readFileSync(join(dir, '.ancletorc'), 'utf8'))
      rc.memory = { criticalKeys: ['up-fantasma'] }
      writeFileSync(join(dir, '.ancletorc'), JSON.stringify(rc, null, 2) + '\n')

      const r = run(['upgrade'], dir)
      assert.equal(r.status, 0, 'el lifecycle no aborta por el refresh fallido')
      assert.match(r.stderr, /up-fantasma/, 'la advertencia nombra la memory_key')
      assert.doesNotMatch(r.stdout, /sin reglas activas \(vacio\)/, 'no reporta un bloque vacio inexistente')
      assert.match(r.stdout, /working-context\.md no refrescado/)
      assert.equal(existsSync(join(dir, '.ancleto', 'working-context.md')), false, 'no persiste un bloque degradado')
    })
  })
})

describe('CLI memory import refresca el working-context', () => {
  const entry = (over = {}) => ({
    memory_key: 'imp-rule',
    type: 'rule',
    scope: 'project',
    content: 'Regla importada por CLI.',
    createdAt: '2020-01-01T00:00:00.000Z',
    ...over
  })

  it('importar una rule de proyecto materializa e incluye la regla en el working-context', () => {
    withDir((dir) => {
      writeFileSync(join(dir, 'rules.json'), JSON.stringify([entry()]) + '\n')
      const r = run(['memory', 'import', 'rules.json'], dir)
      assert.equal(r.status, 0)
      assert.match(r.stdout, /import OK/)
      const out = join(dir, '.ancleto', 'working-context.md')
      assert.equal(existsSync(out), true)
      const wc = readFileSync(out, 'utf8')
      assert.match(wc, /<ProjectMemoryRules>/)
      assert.match(wc, /- \[imp-rule\]/)
      assert.equal(wc.includes('Regla importada por CLI.'), false)
    })
  })

  it('importar solo una decision no proyectada no crea el working-context', () => {
    withDir((dir) => {
      writeFileSync(
        join(dir, 'rules.json'),
        JSON.stringify([entry({ memory_key: 'imp-dec', type: 'decision', scope: 'feature' })]) + '\n'
      )
      const r = run(['memory', 'import', 'rules.json'], dir)
      assert.equal(r.status, 0)
      assert.match(r.stdout, /import OK/)
      assert.equal(existsSync(join(dir, '.ancleto', 'working-context.md')), false)
    })
  })

  it('si el refresh falla, la importación persiste y solo se avisa por stderr', () => {
    withDir((dir) => {
      // `.ancleto/working-context.md` como directorio: leer/escribir el artefacto falla
      mkdirSync(join(dir, '.ancleto', 'working-context.md'), { recursive: true })
      writeFileSync(join(dir, 'rules.json'), JSON.stringify([entry()]) + '\n')
      const r = run(['memory', 'import', 'rules.json'], dir)
      assert.equal(r.status, 0)
      assert.match(r.stdout, /import OK/)
      assert.match(r.stderr, /no se pudo refrescar el working-context/)
      const engine = createMemoryEngine(join(dir, '.ancleto', 'memory.db'))
      try {
        assert.equal(engine.listNodes({ scope: 'project' }).length, 1, 'el nodo queda persistido')
      } finally {
        engine.close()
      }
    })
  })

  it('memory doctor reporta staleness del working-context sin alterar el exit code', () => {
    withDir((dir) => {
      mkdirSync(join(dir, '.ancleto'), { recursive: true })
      const engine = createMemoryEngine(join(dir, '.ancleto', 'memory.db'))
      try {
        engine.recordNode({ memory_key: 'doc-rule', type: 'rule', scope: 'project', content: 'regla sin materializar' })
      } finally {
        engine.close()
      }
      const r = run(['memory', 'doctor'], dir)
      assert.equal(r.status, 0, 'el staleness es advisory: no rompe el exit code')
      assert.match(r.stdout, /Working-context: ausente/)
    })
  })
})

// ch-08: `memory import --dry-run` clasifica sin escribir. La DB vive en un CWD
// temporal; nunca se toca la memoria real del repositorio.
describe('CLI memory import --dry-run (ch-08)', () => {
  const fileEntry = (over = {}) => ({
    memory_key: 'dry-rule',
    type: 'rule',
    scope: 'project',
    content: 'contenido',
    justification: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...over
  })

  function states(dbPath) {
    const db = new DatabaseSync(dbPath)
    try {
      return db.prepare(`SELECT memory_key, status, superseded_by, content FROM memory_nodes ORDER BY memory_key`).all()
    } finally {
      db.close()
    }
  }

  function writeJson(dir, name, value) {
    const file = join(dir, name)
    writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value) + '\n')
    return file
  }

  // Estado con los cuatro buckets: activos identico/divergente (con createdAt
  // igual y mas nuevo) y una key que solo existe como historial superseded.
  function seedBuckets(dir) {
    const dbPath = join(dir, '.ancleto', 'memory.db')
    const engine = createMemoryEngine(dbPath)
    try {
      engine.recordNode({ memory_key: 'dry-ident', type: 'rule', scope: 'project', content: 'igual', justification: 'j', createdAt: '2026-01-01T00:00:00.000Z' })
      engine.recordNode({ memory_key: 'dry-ident-eq', type: 'rule', scope: 'project', content: 'igual eq', justification: 'j', createdAt: '2026-01-01T00:00:00.000Z' })
      engine.recordNode({ memory_key: 'dry-div', type: 'rule', scope: 'project', content: 'local', justification: '', createdAt: '2026-01-01T00:00:00.000Z' })
      engine.recordNode({ memory_key: 'dry-div-eq', type: 'rule', scope: 'project', content: 'local igual', justification: '', createdAt: '2026-01-01T00:00:00.000Z' })
    } finally {
      engine.close()
    }
    const db = new DatabaseSync(dbPath)
    try {
      db.prepare(`INSERT INTO memory_nodes (id, memory_key, type, scope, status, content, justification, source, confidence, created_at)
        VALUES ('dry-tomb-row', 'dry-tomb', 'rule', 'project', 'superseded', 'historia', '', 'test', 1, ?)`).run('2020-01-01T00:00:00.000Z')
    } finally {
      db.close()
    }
    return dbPath
  }

  it('--dry-run --json emite la forma exacta con los cuatro buckets', () => {
    withDir((dir) => {
      seedBuckets(dir)
      writeJson(dir, 'dry.json', [
        fileEntry({ memory_key: 'dry-new' }),
        fileEntry({ memory_key: 'dry-ident', content: 'igual', justification: 'j', createdAt: '2027-01-01T00:00:00.000Z' }),
        fileEntry({ memory_key: 'dry-div', content: 'remoto', createdAt: '2027-01-01T00:00:00.000Z' }),
        fileEntry({ memory_key: 'dry-tomb', createdAt: '2027-01-01T00:00:00.000Z' })
      ])

      const r = run(['memory', 'import', '--dry-run', '--json', 'dry.json'], dir)
      assert.equal(r.status, 0, r.stderr)
      const payload = JSON.parse(r.stdout)
      assert.equal(payload.dryRun, true)
      assert.equal(payload.databasePresent, true)
      assert.deepEqual(payload.summary, { nuevo: 1, identico: 1, divergente: 1, tombstone: 1 })
      assert.deepEqual(payload.entries, [
        { memory_key: 'dry-new', classification: 'nuevo', action: 'insert' },
        { memory_key: 'dry-ident', classification: 'identico', action: 'supersede' },
        { memory_key: 'dry-div', classification: 'divergente', action: 'supersede' },
        { memory_key: 'dry-tomb', classification: 'tombstone', action: 'skip' }
      ])
    })
  })

  it('la salida humana lista divergente y tombstone skip, pero no identico skip', () => {
    withDir((dir) => {
      seedBuckets(dir)
      writeJson(dir, 'dry.json', [
        fileEntry({ memory_key: 'dry-new' }),
        fileEntry({ memory_key: 'dry-ident-eq', content: 'igual eq', justification: 'j', createdAt: '2026-01-01T00:00:00.000Z' }),
        fileEntry({ memory_key: 'dry-div-eq', content: 'remoto igual', createdAt: '2026-01-01T00:00:00.000Z' }),
        fileEntry({ memory_key: 'dry-tomb', createdAt: '2027-01-01T00:00:00.000Z' })
      ])

      const r = run(['memory', 'import', '--dry-run', 'dry.json'], dir)
      assert.equal(r.status, 0, r.stderr)
      assert.match(r.stdout, /nuevo:1 identico:1 divergente:1 tombstone:1/)
      assert.match(r.stdout, /^dry-div-eq: divergente \(skip\)$/m)
      assert.match(r.stdout, /^dry-tomb: tombstone \(skip\)$/m)
      assert.doesNotMatch(r.stdout, /identico \(skip\)/, 'el skip identico no se lista')
      assert.doesNotMatch(r.stdout, /dry-ident-eq/, 'el skip identico queda invisible')
    })
  })

  it('sin base: databasePresent false; las keys únicas resultan nuevas/insert y no crea el archivo', () => {
    withDir((dir) => {
      writeJson(dir, 'dry.json', [fileEntry({ memory_key: 'dry-ausente-a' }), fileEntry({ memory_key: 'dry-ausente-b' })])
      const dbPath = join(dir, '.ancleto', 'memory.db')

      const r = run(['memory', 'import', '--dry-run', '--json', 'dry.json'], dir)
      assert.equal(r.status, 0, r.stderr)
      const payload = JSON.parse(r.stdout)
      assert.equal(payload.databasePresent, false)
      assert.deepEqual(payload.summary, { nuevo: 2, identico: 0, divergente: 0, tombstone: 0 })
      assert.deepEqual(payload.entries, [
        { memory_key: 'dry-ausente-a', classification: 'nuevo', action: 'insert' },
        { memory_key: 'dry-ausente-b', classification: 'nuevo', action: 'insert' }
      ])
      assert.equal(existsSync(dbPath), false, 'el dry-run no crea la base')
    })
  })

  // Regresion R1: con dos entradas de la misma key y sin base, el dry-run debe
  // simular el orden (1 insert + 1 supersede), no contar ambas como `nuevo`.
  it('sin base y con duplicados de la misma key predice nuevo/insert + divergente/supersede, y el import real lo confirma', () => {
    withDir((dir) => {
      writeJson(dir, 'dup.json', [
        fileEntry({ memory_key: 'dry-dup', content: 'primera', createdAt: '2026-01-01T00:00:00.000Z' }),
        fileEntry({ memory_key: 'dry-dup', content: 'segunda', createdAt: '2026-02-01T00:00:00.000Z' })
      ])
      const dbPath = join(dir, '.ancleto', 'memory.db')

      const dry = run(['memory', 'import', '--dry-run', '--json', 'dup.json'], dir)
      assert.equal(dry.status, 0, dry.stderr)
      const payload = JSON.parse(dry.stdout)
      assert.equal(payload.databasePresent, false)
      assert.deepEqual(payload.summary, { nuevo: 1, identico: 0, divergente: 1, tombstone: 0 })
      assert.deepEqual(payload.entries, [
        { memory_key: 'dry-dup', classification: 'nuevo', action: 'insert' },
        { memory_key: 'dry-dup', classification: 'divergente', action: 'supersede' }
      ])
      assert.equal(existsSync(dbPath), false, 'el dry-run no crea la base')

      const real = run(['memory', 'import', 'dup.json'], dir)
      assert.equal(real.status, 0, real.stderr)
      assert.match(real.stdout, /import OK -> insertados:1 actualizados:1 omitidos:0/)
      assert.equal(existsSync(dbPath), true, 'el import real crea la base')
    })
  })

  it('falla con exit 1 sin escribir: archivo faltante, inexistente, JSON roto o entrada invalida', () => {
    withDir((dir) => {
      const dbPath = seedBuckets(dir)
      const before = states(dbPath)

      const missingArg = run(['memory', 'import', '--dry-run'], dir)
      assert.equal(missingArg.status, 1)
      assert.match(missingArg.stderr, /uso: ancleto memory import/)

      const missingFile = run(['memory', 'import', '--dry-run', 'no-existe.json'], dir)
      assert.equal(missingFile.status, 1)
      assert.match(missingFile.stderr, /no existe el archivo/)

      writeJson(dir, 'roto.json', '{')
      const brokenJson = run(['memory', 'import', '--dry-run', 'roto.json'], dir)
      assert.equal(brokenJson.status, 1)
      assert.match(brokenJson.stderr, /no se pudo parsear/)

      writeJson(dir, 'invalido.json', [
        fileEntry({ memory_key: 'dry-invalido-ok' }),
        { type: 'rule', scope: 'project', content: 'sin key', createdAt: '2026-01-01T00:00:00.000Z' }
      ])
      const invalidEntry = run(['memory', 'import', '--dry-run', '--json', 'invalido.json'], dir)
      assert.equal(invalidEntry.status, 1)
      assert.match(invalidEntry.stderr, /import invalido: entry\[1\] invalida/)
      assert.equal(invalidEntry.stdout.trim(), '', 'no se emite clasificacion parcial')

      assert.deepEqual(states(dbPath), before, 'ningun intento fallido escribe la base')
    })
  })

  // memory-import-scope-string: el write y el dry-run comparten la validacion de
  // entrada, asi que un `scope` no-string aborta ambos con el mismo mensaje.
  it('scope no-string: write y dry-run abortan con import invalido y no mutan la base', () => {
    withDir((dir) => {
      const dbPath = seedBuckets(dir)
      const before = states(dbPath)
      writeJson(dir, 'scope.json', [
        fileEntry({ memory_key: 'dry-scope-ok' }),
        fileEntry({ memory_key: 'dry-scope-bad', scope: 42 })
      ])

      const dry = run(['memory', 'import', '--dry-run', '--json', 'scope.json'], dir)
      assert.equal(dry.status, 1)
      assert.match(dry.stderr, /import invalido: entry\[1\]\.scope invalido: 42/)
      assert.equal(dry.stdout.trim(), '', 'el dry-run no emite clasificacion parcial')

      const write = run(['memory', 'import', 'scope.json'], dir)
      assert.equal(write.status, 1)
      assert.match(write.stderr, /import invalido: entry\[1\]\.scope invalido: 42/)
      assert.equal(write.stderr, dry.stderr, 'mismo mensaje en ambos caminos')
      assert.doesNotMatch(write.stderr, /^\s+at /m, 'el write no filtra un stack trace')
      assert.equal(write.stdout.trim(), '', 'el write no reporta import OK')

      assert.deepEqual(states(dbPath), before, 'ningun intento fallido escribe la base')
    })
  })

  it('scope invalido en el write no crea la base si no existia', () => {
    withDir((dir) => {
      writeJson(dir, 'scope.json', [fileEntry({ memory_key: 'dry-scope-bad', scope: { project: true } })])
      const dbPath = join(dir, '.ancleto', 'memory.db')

      const write = run(['memory', 'import', 'scope.json'], dir)
      assert.equal(write.status, 1)
      assert.match(write.stderr, /import invalido: entry\[0\]\.scope invalido/)
      assert.equal(existsSync(dbPath), false, 'un archivo invalido no abre ni crea la base')
    })
  })

  // El dry-run sin base valida con `validateImportEntries` antes de simular, asi
  // que rechaza el archivo con el mismo mensaje y tampoco crea el archivo.
  it('scope invalido en el dry-run sin base aborta con el mismo mensaje y no crea la base', () => {
    withDir((dir) => {
      writeJson(dir, 'scope.json', [
        fileEntry({ memory_key: 'dry-scope-ok' }),
        fileEntry({ memory_key: 'dry-scope-bad', scope: 42 })
      ])
      const dbPath = join(dir, '.ancleto', 'memory.db')

      const dry = run(['memory', 'import', '--dry-run', '--json', 'scope.json'], dir)
      assert.equal(dry.status, 1)
      assert.match(dry.stderr, /import invalido: entry\[1\]\.scope invalido: 42/)
      assert.equal(dry.stdout.trim(), '', 'sin base tampoco se emite clasificacion parcial')
      assert.equal(existsSync(dbPath), false, 'el dry-run invalido no crea la base')
    })
  })

  // Regresion R1: la apertura read-only ya no escapa del manejo de errores. Una
  // base corrupta produce exit 1 con mensaje legible, sin stack trace.
  it('base existente pero invalida: exit 1 con mensaje legible y sin stack trace', () => {
    withDir((dir) => {
      mkdirSync(join(dir, '.ancleto'), { recursive: true })
      const dbPath = join(dir, '.ancleto', 'memory.db')
      writeFileSync(dbPath, 'esto no es una base sqlite')
      writeJson(dir, 'dry.json', [fileEntry({ memory_key: 'dry-corrupta' })])

      const r = run(['memory', 'import', '--dry-run', '--json', 'dry.json'], dir)
      assert.equal(r.status, 1)
      assert.match(r.stderr, /no se pudo leer la base de memoria/)
      assert.doesNotMatch(r.stderr, /^\s+at /m, 'no se filtra un stack trace')
      assert.equal(r.stdout.trim(), '', 'no se emite clasificacion')
      assert.equal(readFileSync(dbPath, 'utf8'), 'esto no es una base sqlite', 'el archivo invalido no se toca')
    })
  })

  it('no refresca el working-context, mientras el import real si lo hace', () => {
    withDir((dir) => {
      writeJson(dir, 'wc.json', [fileEntry({ memory_key: 'dry-wc', content: 'regla de proyecto' })])
      const ctx = join(dir, '.ancleto', 'working-context.md')

      const dry = run(['memory', 'import', '--dry-run', 'wc.json'], dir)
      assert.equal(dry.status, 0, dry.stderr)
      assert.equal(existsSync(ctx), false, 'el dry-run no materializa el working-context')

      const real = run(['memory', 'import', 'wc.json'], dir)
      assert.equal(real.status, 0, real.stderr)
      assert.equal(existsSync(ctx), true, 'el import real si refresca el working-context')
      const bytes = readFileSync(ctx)
      const mtimeMs = statSync(ctx).mtimeMs

      const again = run(['memory', 'import', '--dry-run', '--json', 'wc.json'], dir)
      assert.equal(again.status, 0, again.stderr)
      const againPayload = JSON.parse(again.stdout)
      assert.equal(againPayload.databasePresent, true)
      assert.deepEqual(againPayload.summary, { nuevo: 0, identico: 1, divergente: 0, tombstone: 0 })
      assert.deepEqual(againPayload.entries, [
        { memory_key: 'dry-wc', classification: 'identico', action: 'skip' }
      ])
      assert.deepEqual(readFileSync(ctx), bytes, 'el dry-run no cambia los bytes')
      assert.equal(statSync(ctx).mtimeMs, mtimeMs, 'el dry-run no toca el mtime')
    })
  })

  it('regresion: el import sin flags conserva el resumen y la escritura', () => {
    withDir((dir) => {
      writeJson(dir, 'real.json', [fileEntry({ memory_key: 'dry-real', content: 'regla real' })])
      const r = run(['memory', 'import', 'real.json'], dir)
      assert.equal(r.status, 0, r.stderr)
      assert.match(r.stdout, /import OK -> insertados:1 actualizados:0 omitidos:0/)

      const engine = createMemoryEngine(join(dir, '.ancleto', 'memory.db'))
      try {
        const nodes = engine.listNodes({ scope: 'project' })
        assert.equal(nodes.length, 1)
        assert.equal(nodes[0].memory_key, 'dry-real')
      } finally {
        engine.close()
      }
    })
  })

  it('la ayuda de memory documenta --dry-run y --json en import', () => {
    withDir((dir) => {
      const r = run(['memory', '--help'], dir)
      assert.equal(r.status, 0, r.stderr)
      assert.match(r.stdout, /ancleto memory import <archivo> \[--dry-run\] \[--json\]/)
    })
  })
})

// Guarda (Fase 7): la ayuda de `memory doctor` enumera el quinto check. Aserto
// estrecho sobre la mencion, no sobre la oracion completa.
describe('CLI memory doctor (MEM-04)', () => {
  it('la ayuda menciona el check "refs de nodos activos"', () => {
    withDir((dir) => {
      const r = run(['--help'], dir)
      assert.equal(r.status, 0)
      assert.match(r.stdout, /refs de nodos activos/i)
    })
  })
})

describe('CLI memory consolidate', () => {
  function states(dbPath) {
    const db = new DatabaseSync(dbPath)
    try {
      return db.prepare(`SELECT memory_key, status, superseded_by FROM memory_nodes ORDER BY memory_key`).all()
    } finally {
      db.close()
    }
  }

  function seedDuplicates(dir) {
    const dbPath = join(dir, '.ancleto', 'memory.db')
    const engine = createMemoryEngine(dbPath)
    engine.recordNode({ memory_key: 'cons-a', type: 'rule', scope: 'project', content: 'misma regla duplicada', createdAt: '2026-01-01T00:00:00.000Z' })
    engine.recordNode({ memory_key: 'cons-b', type: 'rule', scope: 'project', content: 'misma regla duplicada', createdAt: '2026-01-02T00:00:00.000Z' })
    engine.close()
    return dbPath
  }

  it('sin --apply es dry-run: no escribe la base ni el working-context y --json parsea', () => {
    withDir((dir) => {
      const dbPath = seedDuplicates(dir)
      const before = states(dbPath)
      const ctxPath = join(dir, '.ancleto', 'working-context.md')

      const r = run(['memory', 'consolidate', '--json'], dir)
      assert.equal(r.status, 0, r.stderr)
      const payload = JSON.parse(r.stdout)
      assert.equal(payload.dryRun, true)
      assert.equal(payload.exactGroups.length, 1)
      assert.equal(payload.exactGroups[0].canonical, 'cons-b')
      assert.deepEqual(payload.superseded, ['cons-a'])
      assert.deepEqual(states(dbPath), before)
      assert.equal(existsSync(ctxPath), false)
    })
  })

  it('--apply supersede los no canonicos y refresca el working-context bajo la DB', () => {
    withDir((dir) => {
      const dbPath = seedDuplicates(dir)
      const canonicalId = (() => {
        const db = new DatabaseSync(dbPath)
        try {
          return db.prepare(`SELECT id FROM memory_nodes WHERE memory_key = 'cons-b'`).get().id
        } finally {
          db.close()
        }
      })()

      const r = run(['memory', 'consolidate', '--apply', '--json'], dir)
      assert.equal(r.status, 0, r.stderr)
      const payload = JSON.parse(r.stdout)
      assert.equal(payload.dryRun, false)
      assert.deepEqual(payload.superseded, ['cons-a'])

      const rows = states(dbPath)
      const byKey = Object.fromEntries(rows.map((row) => [row.memory_key, row]))
      assert.equal(byKey['cons-b'].status, 'active')
      assert.equal(byKey['cons-a'].status, 'superseded')
      assert.equal(byKey['cons-a'].superseded_by, canonicalId)

      const ctxPath = join(dir, '.ancleto', 'working-context.md')
      assert.equal(existsSync(ctxPath), true)
      const ctx = readFileSync(ctxPath, 'utf8')
      assert.match(ctx, /\[cons-b\]/)
      assert.doesNotMatch(ctx, /\[cons-a\]/)
    })
  })

  it('--apply con una clave critica fantasma sale != 0 y no reporta OK', () => {
    withDir((dir) => {
      seedDuplicates(dir)
      writeFileSync(join(dir, '.ancletorc'), JSON.stringify({ memory: { criticalKeys: ['cons-fantasma'] } }) + '\n')

      const r = run(['memory', 'consolidate', '--apply'], dir)
      assert.notEqual(r.status, 0, 'la consolidacion no se reporta como exito con el bloque derivado desactualizado')
      assert.match(r.stderr, /cons-fantasma/, 'el error nombra la memory_key')
      assert.doesNotMatch(r.stdout, /consolidate OK/, 'no afirma exito')
    })
  })

  it('--dry-run y --apply juntos es un error de uso y no escribe', () => {
    withDir((dir) => {
      const dbPath = seedDuplicates(dir)
      const before = states(dbPath)
      const r = run(['memory', 'consolidate', '--dry-run', '--apply'], dir)
      assert.notEqual(r.status, 0)
      assert.match(r.stderr, /uso: ancleto memory consolidate/)
      assert.deepEqual(states(dbPath), before)
    })
  })

  it('sin base de memoria sale 1, igual que `memory merge`', () => {
    withDir((dir) => {
      assert.equal(existsSync(join(dir, '.ancleto', 'memory.db')), false)

      const consolidate = run(['memory', 'consolidate'], dir)
      assert.equal(consolidate.status, 1, consolidate.stderr)
      assert.match(consolidate.stderr, /no hay memoria en este repo/)

      const merge = run(['memory', 'merge', '--target', 'a', '--sources', 'b'], dir)
      assert.equal(merge.status, 1, merge.stderr)
      assert.match(merge.stderr, /no hay memoria en este repo/)

      assert.equal(existsSync(join(dir, '.ancleto', 'memory.db')), false)
      assert.equal(existsSync(join(dir, '.ancleto', 'working-context.md')), false, 'sin base no se crea el bloque derivado')
    })
  })
})

// ch-09a: puerta de criticidad en `memory consolidate` y `memory merge`. El
// conjunto sale de `.ancletorc` -> `memory.criticalKeys`; el dry-run solo
// reporta, el rechazo sale 2 sin escribir y `--force-critical` aplica.
describe('CLI memory criticality gate (ch-09a)', () => {
  const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')
  const ctxPath = (dir) => join(dir, '.ancleto', 'working-context.md')

  function states(dbPath) {
    const db = new DatabaseSync(dbPath)
    try {
      return db.prepare('SELECT memory_key, status, superseded_by FROM memory_nodes ORDER BY memory_key').all()
    } finally {
      db.close()
    }
  }

  function nodeId(dbPath, memoryKey) {
    const db = new DatabaseSync(dbPath)
    try {
      return db.prepare('SELECT id FROM memory_nodes WHERE memory_key = ?').get(memoryKey).id
    } finally {
      db.close()
    }
  }

  function declareCritical(dir, keys) {
    writeFileSync(join(dir, '.ancletorc'), JSON.stringify({ memory: { criticalKeys: keys } }) + '\n')
  }

  function seedConsolidate(dir) {
    const dbPath = join(dir, '.ancleto', 'memory.db')
    const eng = createMemoryEngine(dbPath)
    eng.recordNode({ memory_key: 'cons-a', type: 'rule', scope: 'project', content: 'misma regla duplicada', createdAt: '2026-01-01T00:00:00.000Z' })
    eng.recordNode({ memory_key: 'cons-b', type: 'rule', scope: 'project', content: 'misma regla duplicada', createdAt: '2026-01-02T00:00:00.000Z' })
    eng.close()
    return dbPath
  }

  function seedMerge(dir) {
    const dbPath = join(dir, '.ancleto', 'memory.db')
    const eng = createMemoryEngine(dbPath)
    eng.recordNode({ memory_key: 'mrg-target', type: 'rule', scope: 'project', content: 'target vigente' })
    eng.recordNode({ memory_key: 'mrg-src', type: 'rule', scope: 'project', content: 'source a superseder' })
    eng.close()
    return dbPath
  }

  it('consolidate dry-run reporta criticalAffected sin mutar la base ni el working-context', () => {
    withDir((dir) => {
      const dbPath = seedConsolidate(dir)
      declareCritical(dir, ['cons-a'])
      const beforeStates = states(dbPath)
      const before = sha(dbPath)

      const human = run(['memory', 'consolidate'], dir)
      assert.equal(human.status, 0, human.stderr)
      assert.match(human.stdout, /claves criticas afectadas: cons-a/)

      const json = run(['memory', 'consolidate', '--json'], dir)
      assert.equal(json.status, 0, json.stderr)
      const payload = JSON.parse(json.stdout)
      assert.equal(payload.dryRun, true)
      assert.deepEqual(payload.superseded, ['cons-a'])
      assert.deepEqual(payload.criticalAffected, ['cons-a'])

      assert.deepEqual(states(dbPath), beforeStates)
      assert.equal(sha(dbPath), before, 'el dry-run no muta el .db')
      assert.equal(existsSync(ctxPath(dir)), false, 'el dry-run no escribe el bloque derivado')
    })
  })

  it('consolidate --apply sin --force-critical sale 2, nombra la clave y no escribe', () => {
    withDir((dir) => {
      const dbPath = seedConsolidate(dir)
      declareCritical(dir, ['cons-a'])
      const beforeStates = states(dbPath)
      const before = sha(dbPath)

      const r = run(['memory', 'consolidate', '--apply'], dir)

      assert.equal(r.status, 2, r.stderr)
      assert.match(r.stderr, /cons-a/)
      assert.match(r.stderr, /--force-critical/)
      assert.doesNotMatch(r.stdout, /consolidate OK/)
      assert.deepEqual(states(dbPath), beforeStates)
      assert.equal(sha(dbPath), before, 'el rechazo no muta el .db')
      assert.equal(existsSync(ctxPath(dir)), false, 'el rechazo no refresca el bloque')
    })
  })

  it('consolidate --apply sin --force-critical --json emite el error en stdout', () => {
    withDir((dir) => {
      const dbPath = seedConsolidate(dir)
      declareCritical(dir, ['cons-a'])
      const before = sha(dbPath)

      const r = run(['memory', 'consolidate', '--apply', '--json'], dir)

      assert.equal(r.status, 2, r.stderr)
      assert.deepEqual(JSON.parse(r.stdout), { error: 'critical-key-gate', criticalAffected: ['cons-a'] })
      assert.equal(r.stderr.trim(), '', 'con --json el rechazo no escribe stderr')
      assert.equal(sha(dbPath), before)
    })
  })

  it('consolidate --apply --force-critical aplica y conserva el fallo documentado del refresh', () => {
    withDir((dir) => {
      const dbPath = seedConsolidate(dir)
      declareCritical(dir, ['cons-a'])
      const canonicalId = nodeId(dbPath, 'cons-b')

      const r = run(['memory', 'consolidate', '--apply', '--force-critical'], dir)

      // La rule critica ya no existe como activa: el refresh posterior falla con
      // exit 1 y la base queda mutada (riesgo residual documentado en el proposal).
      assert.equal(r.status, 1, r.stderr)
      assert.match(r.stderr, /SI se aplico en la base/)
      assert.match(r.stderr, /cons-a/)
      assert.doesNotMatch(r.stdout, /consolidate OK/, 'el refresh fallido no se reporta como exito')
      const rows = Object.fromEntries(states(dbPath).map((row) => [row.memory_key, row]))
      assert.equal(rows['cons-a'].status, 'superseded')
      assert.equal(rows['cons-a'].superseded_by, canonicalId)
      assert.equal(rows['cons-b'].status, 'active')
      assert.equal(existsSync(ctxPath(dir)), false, 'el refresh fallido no escribe el bloque')
    })
  })

  it('merge dry-run reporta criticalAffected en humano y JSON sin escribir', () => {
    withDir((dir) => {
      const dbPath = seedMerge(dir)
      declareCritical(dir, ['mrg-src'])
      const beforeStates = states(dbPath)
      const before = sha(dbPath)

      const human = run(['memory', 'merge', '--dry-run', '--target', 'mrg-target', '--sources', 'mrg-src'], dir)
      assert.equal(human.status, 0, human.stderr)
      assert.match(human.stdout, /claves criticas afectadas: mrg-src/)

      const json = run(['memory', 'merge', '--dry-run', '--target', 'mrg-target', '--sources', 'mrg-src', '--json'], dir)
      assert.equal(json.status, 0, json.stderr)
      const payload = JSON.parse(json.stdout)
      assert.equal(payload.dryRun, true)
      assert.deepEqual(payload.sources, ['mrg-src'])
      assert.deepEqual(payload.criticalAffected, ['mrg-src'])

      assert.deepEqual(states(dbPath), beforeStates)
      assert.equal(sha(dbPath), before, 'el dry-run no muta el .db')
      assert.equal(existsSync(ctxPath(dir)), false)
    })
  })

  it('merge real sin --force-critical sale 2 y no escribe ni refresca', () => {
    withDir((dir) => {
      const dbPath = seedMerge(dir)
      declareCritical(dir, ['mrg-src'])
      const beforeStates = states(dbPath)
      const before = sha(dbPath)

      const human = run(['memory', 'merge', '--target', 'mrg-target', '--sources', 'mrg-src'], dir)
      assert.equal(human.status, 2, human.stderr)
      assert.match(human.stderr, /mrg-src/)
      assert.match(human.stderr, /--force-critical/)
      assert.doesNotMatch(human.stdout, /merge OK/)

      const json = run(['memory', 'merge', '--target', 'mrg-target', '--sources', 'mrg-src', '--json'], dir)
      assert.equal(json.status, 2, json.stderr)
      assert.deepEqual(JSON.parse(json.stdout), { error: 'critical-key-gate', criticalAffected: ['mrg-src'] })
      assert.equal(json.stderr.trim(), '')

      assert.deepEqual(states(dbPath), beforeStates)
      assert.equal(sha(dbPath), before)
      assert.equal(existsSync(ctxPath(dir)), false, 'el rechazo no refresca el bloque')
    })
  })

  it('merge --force-critical aplica y conserva el fallo documentado del refresh', () => {
    withDir((dir) => {
      const dbPath = seedMerge(dir)
      declareCritical(dir, ['mrg-src'])
      const targetId = nodeId(dbPath, 'mrg-target')

      const r = run(['memory', 'merge', '--target', 'mrg-target', '--sources', 'mrg-src', '--force-critical'], dir)

      assert.equal(r.status, 1, r.stderr)
      assert.match(r.stderr, /SI se aplico en la base/)
      assert.match(r.stderr, /mrg-src/)
      const rows = Object.fromEntries(states(dbPath).map((row) => [row.memory_key, row]))
      assert.equal(rows['mrg-src'].status, 'superseded')
      assert.equal(rows['mrg-src'].superseded_by, targetId)
      assert.equal(rows['mrg-target'].status, 'active')
    })
  })

  it('sin claves criticas (ausente o []) el comportamiento previo se conserva', () => {
    withDir((dir) => {
      seedConsolidate(dir)
      const r = run(['memory', 'consolidate', '--apply', '--json'], dir)
      assert.equal(r.status, 0, r.stderr)
      const payload = JSON.parse(r.stdout)
      assert.equal(payload.dryRun, false)
      assert.deepEqual(payload.criticalAffected, [])
      assert.equal(existsSync(ctxPath(dir)), true, 'sin claves el refresh si escribe el bloque')
    })
    withDir((dir) => {
      const dbPath = seedMerge(dir)
      declareCritical(dir, [])
      const r = run(['memory', 'merge', '--target', 'mrg-target', '--sources', 'mrg-src', '--json'], dir)
      assert.equal(r.status, 0, r.stderr)
      assert.deepEqual(JSON.parse(r.stdout).criticalAffected, [])
      assert.equal(states(dbPath).find((row) => row.memory_key === 'mrg-src').status, 'superseded')
    })
  })

  it('regresion: una clave critica fantasma sigue saliendo 1, no 2', () => {
    withDir((dir) => {
      seedConsolidate(dir)
      declareCritical(dir, ['cons-fantasma'])
      const r = run(['memory', 'consolidate', '--apply'], dir)
      assert.equal(r.status, 1, 'la clave fantasma no esta entre los nodos afectados: la puerta no la captura')
      assert.match(r.stderr, /cons-fantasma/)
      assert.doesNotMatch(r.stdout, /consolidate OK/)
    })
    withDir((dir) => {
      seedMerge(dir)
      declareCritical(dir, ['mrg-fantasma'])
      const r = run(['memory', 'merge', '--target', 'mrg-target', '--sources', 'mrg-src'], dir)
      assert.equal(r.status, 1)
      assert.match(r.stderr, /mrg-fantasma/)
      assert.doesNotMatch(r.stdout, /merge OK/)
    })
  })
})

  // Pinea el texto completo de MEMORY_USAGE tal como sale por stderr: el guard de
  // `--help` reutiliza esta lista, así que un drift en una línea debe romper el test.
  it('MEMORY_USAGE conserva su texto exacto en stderr', () => {
    withDir((dir) => {
      const r = run(['memory', 'no-existe'], dir)
      assert.equal(r.status, 1)
      const expected = [
        'ancleto: subcomando de memory desconocido: no-existe',
        'ancleto: uso: ancleto memory context [--scope X] [--out file]',
        'ancleto: uso: ancleto memory search [consulta] [--query X] [--type rule|decision] [--limit N] [--expand] [--keys k1,k2,...] [--required k1,k2,...] [--json]',
        'ancleto: uso: ancleto memory record <memory_key> --type <rule|decision> --content <texto> [--justification <texto>] [--scope project|feature|task] [--json]',
        'ancleto: uso: ancleto memory list [--type X] [--scope X] [--all] [--json]',
        'ancleto: uso: ancleto memory doctor [--rebuild]',
        'ancleto: uso: ancleto memory export [--out <archivo>]',
        'ancleto: uso: ancleto memory import <archivo> [--dry-run] [--json]',
        'ancleto: uso: ancleto memory gc [--dry-run] [--days <n>]',
        'ancleto: uso: ancleto memory snapshot --out <archivo.db> [--force] [--json]',
        'ancleto: uso: ancleto memory merge --target <key> --sources <k1,k2,...> [--dry-run] [--force-critical] [--json]',
        'ancleto: uso: ancleto memory consolidate [--dry-run] [--apply] [--force-critical] [--json]',
        'ancleto: uso: ancleto memory repair refs --memory-key <key> [--apply] [--force-critical] [--json]',
        'ancleto: uso: ancleto memory curate [--json] [--strict]',
        'ancleto: uso: ancleto memory status [--json]'
      ]
      assert.deepEqual(r.stderr.split(/\r?\n/).filter(Boolean), expected)
    })
  })

describe('CLI memory search / memory record y read-only', () => {
  function seed(dir) {
    mkdirSync(join(dir, '.ancleto'), { recursive: true })
    const engine = createMemoryEngine(join(dir, '.ancleto', 'memory.db'))
    try {
      engine.recordNode({
        memory_key: 'search-rule',
        type: 'rule',
        scope: 'project',
        content: 'consulta de busqueda con texto largo ' + 'z'.repeat(300),
        createdAt: '2026-01-02T00:00:00.000Z'
      })
      engine.recordNode({
        memory_key: 'search-decision',
        type: 'decision',
        scope: 'feature',
        content: 'consulta de busqueda decision',
        justification: 'porque si',
        createdAt: '2026-01-01T00:00:00.000Z'
      })
    } finally {
      engine.close()
    }
  }

  it('search --json devuelve preview por defecto, respeta orden de searchMemory y no muta la base', () => {
    withDir((dir) => {
      seed(dir)
      const dbPath = join(dir, '.ancleto', 'memory.db')
      const before = createHash('sha256').update(readFileSync(dbPath)).digest('hex')
      const r = run(['memory', 'search', 'consulta', '--json'], dir)
      assert.equal(r.status, 0, r.stderr)
      const payload = JSON.parse(r.stdout)
      assert.equal(payload.length, 2)
      const rule = payload.find((n) => n.memory_key === 'search-rule')
      const decision = payload.find((n) => n.memory_key === 'search-decision')
      assert.equal(rule.content_truncated, true)
      assert.ok(rule.preview.length <= 240)
      assert.equal('content' in rule, false)
      assert.equal(decision.content_truncated, false)
      assert.equal(decision.preview, 'consulta de busqueda decision')
      assert.equal(createHash('sha256').update(readFileSync(dbPath)).digest('hex'), before, 'search no muta la base')
      const expected = (() => {
        const eng = createMemoryEngine(dbPath)
        try {
          return eng.searchMemory({ query: 'consulta' })
        } finally {
          eng.close()
        }
      })()
      assert.deepEqual(payload, expected)
    })
  })

  it('search sin --json muestra el preview por defecto, señala truncado y nunca undefined', () => {
    withDir((dir) => {
      seed(dir)
      const r = run(['memory', 'search', 'consulta'], dir)
      assert.equal(r.status, 0, r.stderr)
      assert.equal(r.stdout.includes('undefined'), false)
      assert.match(r.stdout, /- \[rule\/project\] search-rule: consulta de busqueda con texto largo/)
      assert.match(r.stdout, /truncado/)
      assert.match(r.stdout, /--expand/)
      assert.match(r.stdout, /- \[decision\/feature\] search-decision: consulta de busqueda decision/)
    })
  })

  it('search sin --json con --keys parcial muestra content de la pedida y preview de la otra', () => {
    withDir((dir) => {
      seed(dir)
      const r = run(['memory', 'search', 'consulta', '--keys', 'search-rule'], dir)
      assert.equal(r.status, 0, r.stderr)
      assert.equal(r.stdout.includes('undefined'), false)
      assert.match(r.stdout, /search-rule: consulta de busqueda con texto largo .*z{250,}/, 'la clave pedida muestra content completo')
      assert.doesNotMatch(r.stdout, /search-rule: .*truncado/, 'la clave expandida no señala truncado')
      assert.match(r.stdout, /search-decision: consulta de busqueda decision/)
    })
  })

  it('search --expand y --keys expanden el content solicitado', () => {
    withDir((dir) => {
      seed(dir)
      const expanded = run(['memory', 'search', '--query', 'consulta', '--expand', '--json'], dir)
      assert.equal(expanded.status, 0, expanded.stderr)
      const full = JSON.parse(expanded.stdout)
      assert.equal(full.find((n) => n.memory_key === 'search-rule').content, 'consulta de busqueda con texto largo ' + 'z'.repeat(300))
      const byKeys = run(['memory', 'search', 'consulta', '--keys', 'search-rule', '--json'], dir)
      assert.equal(byKeys.status, 0, byKeys.stderr)
      const keysPayload = JSON.parse(byKeys.stdout)
      const keysRule = keysPayload.find((n) => n.memory_key === 'search-rule')
      const keysDecision = keysPayload.find((n) => n.memory_key === 'search-decision')
      assert.equal(keysRule.content, 'consulta de busqueda con texto largo ' + 'z'.repeat(300))
      assert.equal(keysDecision.content_truncated, false)
      assert.equal('preview' in keysDecision, true)
      assert.equal('content' in keysDecision, false, 'solo se expande la clave pedida')
    })
  })

  it('search sobre un directorio sin base informa ausencia y no crea .ancleto', () => {
    withDir((dir) => {
      const r = run(['memory', 'search', 'consulta'], dir)
      assert.notEqual(r.status, 0)
      assert.match(r.stderr, /no hay memoria en este repo/)
      assert.doesNotMatch(r.stderr, /\n\s+at /, 'sin stack trace')
      assert.equal(existsSync(join(dir, '.ancleto')), false)
    })
  })

  it('search con --required inexistente falla nombrando la clave sin stack trace', () => {
    withDir((dir) => {
      seed(dir)
      const r = run(['memory', 'search', 'consulta', '--required', 'ghost-key', '--json'], dir)
      assert.notEqual(r.status, 0)
      assert.match(r.stderr, /ghost-key/)
      assert.doesNotMatch(r.stderr, /at file:/, 'sin stack trace')
    })
  })

  it('record persiste el nodo con source cli:record y refresca el working-context compacto', () => {
    withDir((dir) => {
      seed(dir)
      const r = run(
        ['memory', 'record', 'api-error-format', '--type', 'rule', '--scope', 'project', '--content', 'texto de la regla', '--json'],
        dir
      )
      assert.equal(r.status, 0, r.stderr)
      const payload = JSON.parse(r.stdout)
      assert.equal(payload.node.memory_key, 'api-error-format')
      assert.equal(payload.node.type, 'rule')
      assert.equal(payload.node.scope, 'project')

      const db = new DatabaseSync(join(dir, '.ancleto', 'memory.db'))
      try {
        const row = db.prepare("SELECT status, source, content FROM memory_nodes WHERE memory_key = 'api-error-format'").get()
        assert.equal(row.status, 'active')
        assert.equal(row.source, 'cli:record')
        assert.equal(row.content, 'texto de la regla')
      } finally {
        db.close()
      }

      const wc = readFileSync(join(dir, '.ancleto', 'working-context.md'), 'utf8')
      assert.match(wc, /- \[api-error-format\]/)
      assert.equal(wc.includes('texto de la regla'), false, 'el formato compacto no vuelca prosa no critica')
    })
  })

  it('record con refs invalidas falla cerrado, nombra clave y ref, y no persiste', () => {
    withDir((dir) => {
      seed(dir)
      const content = 'texto\nrefs:\n- spec:inexistente#Nada'
      const r = run(['memory', 'record', 'clave-x', '--type', 'rule', '--content', content], dir)
      assert.notEqual(r.status, 0)
      assert.match(r.stderr, /clave-x/)
      assert.match(r.stderr, /spec:inexistente/)
      const db = new DatabaseSync(join(dir, '.ancleto', 'memory.db'))
      try {
        const row = db.prepare("SELECT id FROM memory_nodes WHERE memory_key = 'clave-x'").get()
        assert.equal(row, undefined)
      } finally {
        db.close()
      }
    })
  })

  it('record sin flags faltantes o con tipo/scope invalido sale != 0 sin crear la base', () => {
    for (const { args, error } of [
      { args: ['memory', 'record'], error: /falta memory_key/ },
      { args: ['memory', 'record', 'k', '--type', 'rule'], error: /falta --content/ },
      { args: ['memory', 'record', 'k', '--content', 'texto'], error: /--type faltante o invalido/ },
      { args: ['memory', 'record', 'k', '--type', 'otro', '--content', 'texto'], error: /--type faltante o invalido/ },
      { args: ['memory', 'record', 'k', '--type', 'rule', '--content', 'texto', '--scope', 'invalido'], error: /--scope invalido/ },
      { args: ['memory', 'record', 'k', '--type', 'rule', '--content', 'texto', '--scope'], error: /falta valor para --scope/ }
    ]) {
      withDir((dir) => {
        const r = run(args, dir)
        assert.notEqual(r.status, 0, args.join(' '))
        assert.match(r.stderr, error, args.join(' '))
        assert.equal(existsSync(join(dir, '.ancleto', 'memory.db')), false, 'no crea la base')
      })
    }
  })

  it('memory search --help y memory record --help imprimen uso en stdout y salen 0', () => {
    withDir((dir) => {
      for (const sub of ['search', 'record']) {
        const r = run(['memory', sub, '--help'], dir)
        assert.equal(r.status, 0, r.stderr)
        assert.match(r.stdout, /ancleto memory <subcomando>/)
        assert.match(r.stdout, new RegExp(`ancleto memory ${sub}`))
        assert.equal(existsSync(join(dir, '.ancleto')), false, 'no escribe en el proyecto')
      }
    })
  })
})

describe('CLI memory modularidad y mapeo (cli-modularity)', () => {
  const ROOT = fileURLToPath(new URL('..', import.meta.url))

  it('src/cli/commands/memory.js sólo importa builtins de Node y módulos internos, reutiliza flagValue y no usa directivas de supresion', () => {
    const src = readFileSync(join(ROOT, 'src', 'cli', 'commands', 'memory.js'), 'utf8')
    const specifiers = [...src.matchAll(/(?:from|import)\s+['"]([^'"]+)['"]/g)].map((m) => m[1])
    assert.ok(specifiers.length > 0, 'detecta imports')
    for (const spec of specifiers) {
      assert.ok(spec.startsWith('node:') || spec.startsWith('.'), `import no permitido: ${spec}`)
    }
    assert.match(src, /import\s+\{[^}]*\bflagValue\b[^}]*\}\s+from\s+['"]\.\.\/lib\/flags\.js['"]/)
    assert.equal(src.includes('eslint' + '-disable'), false)
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
    assert.deepEqual(pkg.dependencies ?? {}, {}, 'sin dependencias externas de runtime')
  })

  it('src/cli/index.js delega el dispatch de memory sin duplicar handlers', () => {
    const src = readFileSync(join(ROOT, 'src', 'cli', 'index.js'), 'utf8')
    assert.match(src, /from\s+['"]\.\/commands\/memory\.js['"]/)
    assert.match(src, /import\s+\{[^}]*\bmemoryCmd\b[^}]*\}\s+from\s+['"]\.\/commands\/memory\.js['"]/)
    assert.doesNotMatch(src, /function\s+(?:memory[A-Z]\w*|\w*Memory\w*Cmd)\s*\(/)
    assert.doesNotMatch(src, /const\s+MEMORY_USAGE\s*=/)
  })

  it('el planificador selecciona test/cli-memory.test.js desde memory.js y desde index.js', () => {
    for (const seed of ['src/cli/commands/memory.js', 'src/cli/index.js']) {
      const plan = planTestSelection({ rootDir: ROOT, seeds: [seed] })
      assert.ok(plan.selected.includes('test/cli-memory.test.js'), `${seed} -> ${plan.selected.join(', ')}`)
    }
  })

  it('test/cli.test.js no conserva los tests de memory movidos', () => {
    const src = readFileSync(join(ROOT, 'test', 'cli.test.js'), 'utf8')
    assert.doesNotMatch(src, /describe\('CLI (?:memory|working-context)/)
  })
})
