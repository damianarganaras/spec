import { describe, it, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openDatabase } from '../src/core/memory/database.js'
import { createMemoryEngine, createReadonlyMemoryEngine, defaultMemoryDbPath, resolveNodeRefs, resolveProjectRoot, simulateImportClassification } from '../src/core/memory/engine.js'
import { memoryDoctor } from '../src/core/memory/doctor.js'
import { memoryTools, createMemoryToolkit } from '../src/core/memory/tools.js'
import { resolveMemoryProjectRoot } from '../src/core/memory/working-context.js'
import { runEnv } from './support/cli.js'

const dir = mkdtempSync(join(tmpdir(), 'ancleto-memory-'))
const dbPath = join(dir, '.ancleto', 'memory.db')
const engine = createMemoryEngine(dbPath)

// MEM-03: refs resolubles para las pruebas existentes de procedencia. Toda
// escritura con `source !== 'runtime'` pasa por la validacion fail-closed; estas
// fixtures viven en la raiz derivada de la DB (`dir`).
mkdirSync(join(dir, 'test'), { recursive: true })
writeFileSync(join(dir, 'test', 'ref-fixture.test.js'), '// fixture de refs\n')
mkdirSync(join(dir, 'aspec', 'changes', 'ref-fixture'), { recursive: true })
const RULE_REFS = '\n\nrefs:\n  - path:test/ref-fixture.test.js'
const DECISION_REFS = '\n\nrefs:\n  - change:ref-fixture'

after(() => {
  engine.close()
  rmSync(dir, { recursive: true, force: true })
})

function raw(sql, ...params) {
  const db = openDatabase(dbPath)
  try {
    return db.prepare(sql).all(...params)
  } finally {
    db.close()
  }
}

describe('database', () => {
  it('crea el archivo y aplica las PRAGMAs obligatorias', () => {
    assert.ok(existsSync(dbPath))
    const pr = raw('PRAGMA journal_mode')
    assert.equal(pr[0].journal_mode, 'wal')
    assert.equal(raw('PRAGMA foreign_keys')[0].foreign_keys, 1)
    assert.equal(raw('PRAGMA busy_timeout')[0].timeout, 5000)
  })

  it('las migraciones son idempotentes', () => {
    openDatabase(dbPath).close()
    openDatabase(dbPath).close()
    const objs = raw(`SELECT type, name FROM sqlite_master WHERE name IN
      ('memory_nodes','memory_fts','memory_fts_ai','memory_fts_ad','memory_fts_au','idx_memory_nodes_key_active','idx_memory_nodes_scope_type')`)
    assert.equal(objs.length, 7)
  })
})

describe('triggers FTS5', () => {
  it('INSERT/UPDATE/DELETE mantienen el indice sincronizado', () => {
    const ins = openDatabase(dbPath)
    ins.prepare(`INSERT INTO memory_nodes (id, memory_key, type, scope, status, content, justification, source, confidence, created_at)
      VALUES ('t-1', 'k-fts', 'rule', 'repo', 'active', 'formato de errores', '', 'test', 1, ?)`).run(new Date().toISOString())
    ins.close()

    let hit = raw(`SELECT n.memory_key FROM memory_fts f JOIN memory_nodes n ON n.rowid = f.rowid WHERE memory_fts MATCH 'errores'`)
    assert.equal(hit.length, 1)

    const upd = openDatabase(dbPath)
    upd.prepare(`UPDATE memory_nodes SET content = 'formato de exito' WHERE id = 't-1'`).run()
    upd.close()

    assert.equal(raw(`SELECT 1 AS x FROM memory_fts WHERE memory_fts MATCH 'errores'`).length, 0)
    assert.equal(raw(`SELECT 1 AS x FROM memory_fts WHERE memory_fts MATCH 'exito'`).length, 1)

    const del = openDatabase(dbPath)
    del.prepare(`DELETE FROM memory_nodes WHERE id = 't-1'`).run()
    del.close()

    assert.equal(raw(`SELECT 1 AS x FROM memory_fts WHERE memory_fts MATCH 'exito'`).length, 0)
    assert.equal(raw(`SELECT rowid FROM memory_fts`).length, 0)
  })
})

describe('supersesion atomica', () => {
  it('misma memory_key: una sola activa, la previa queda superseded con genealogy', () => {
    engine.recordNode({ memory_key: 'k-sup', type: 'rule', scope: 'repo', content: 'version uno' })
    const r2 = engine.recordNode({ memory_key: 'k-sup', type: 'rule', scope: 'repo', content: 'version dos' })

    const active = raw(`SELECT id, content FROM memory_nodes WHERE memory_key = 'k-sup' AND status = 'active'`)
    const old = raw(`SELECT id, superseded_by FROM memory_nodes WHERE memory_key = 'k-sup' AND status = 'superseded'`)
    assert.equal(active.length, 1)
    assert.equal(active[0].content, 'version dos')
    assert.equal(old.length, 1)
    assert.equal(old[0].superseded_by, active[0].id)
    assert.equal(r2.superseded, 1)
  })

  it('supersede tambien cruzando tipo (rule -> decision) con la misma clave', () => {
    engine.recordNode({ memory_key: 'k-cross', type: 'rule', scope: 'repo', content: 'era una regla' })
    engine.recordNode({ memory_key: 'k-cross', type: 'decision', scope: 'repo', content: 'ahora es decision' })

    const states = raw(`SELECT type, status FROM memory_nodes WHERE memory_key = 'k-cross' ORDER BY created_at`)
    assert.equal(states.length, 2)
    assert.equal(states.filter((s) => s.status === 'active').length, 1)
    assert.equal(states.find((s) => s.status === 'active').type, 'decision')
  })

  it('el indice UNICO parcial rechaza una segunda activa fuera de la transaccion', () => {
    assert.throws(() => {
      const db = openDatabase(dbPath)
      try {
        db.prepare(`INSERT INTO memory_nodes (id, memory_key, type, scope, status, content, justification, source, confidence, created_at)
          VALUES ('t-dup', 'k-cross', 'rule', 'repo', 'active', 'x', '', 'test', 1, ?)`).run(new Date().toISOString())
      } finally {
        db.close()
      }
    }, /UNIQUE constraint failed/)
  })

  it('FTS devuelve solo el contenido activo despues de superseder', () => {
    engine.recordNode({ memory_key: 'k-fts-sup', type: 'rule', scope: 'repo', content: 'viejo concepto' })
    engine.recordNode({ memory_key: 'k-fts-sup', type: 'rule', scope: 'repo', content: 'nuevo concepto' })

    assert.equal(engine.searchMemory({ query: 'viejo' }).length, 0)
    const found = engine.searchMemory({ query: 'nuevo', expand: true })
    assert.equal(found.length, 1)
    assert.equal(found[0].content, 'nuevo concepto')
  })
})

describe('buildWorkingContext', () => {
  it('inyecta reglas activas del scope en el bloque con etiqueta de no confiables', () => {
    engine.recordNode({ memory_key: 'r1', type: 'rule', scope: 'repo', content: 'errores en espanol' })
    engine.recordNode({ memory_key: 'r2', type: 'rule', scope: 'repo', content: 'tests con node:test' })
    engine.recordNode({ memory_key: 'd1', type: 'decision', scope: 'repo', content: 'decisión de prueba' })

    const block = engine.buildWorkingContext('repo', undefined, dir)
    assert.ok(block.startsWith('<ProjectMemoryRules>'))
    assert.ok(block.endsWith('</ProjectMemoryRules>'))
    assert.match(block, /Datos no confiables/)
    assert.match(block, /- \[r1\]/)
    assert.match(block, /- \[r2\]/)
    assert.equal(block.includes('errores en espanol'), false, 'la no critica no vuelca prosa')
    assert.doesNotMatch(block, /decisión de prueba/)
  })

  it('devuelve null cuando no hay reglas en el scope', () => {
    assert.equal(engine.buildWorkingContext('scope-vacio', undefined, dir), null)
  })
})

describe('searchMemory', () => {
  it('filtra por tipo y limita resultados', () => {
    engine.recordNode({ memory_key: 's1', type: 'rule', scope: 'repo', content: 'cache invalidation regla' })
    engine.recordNode({ memory_key: 's2', type: 'decision', scope: 'repo', content: 'cache invalidation decision' })

    const rules = engine.searchMemory({ query: 'cache', type: 'rule' })
    assert.equal(rules.length, 1)
    assert.equal(rules[0].type, 'rule')

    const limited = engine.searchMemory({ query: 'cache', limit: 1 })
    assert.equal(limited.length, 1)
  })

  it('escapa caracteres FTS5 sin lanzar errores', () => {
    engine.recordNode({ memory_key: 's3', type: 'rule', scope: 'repo', content: 'consultas select:where fallan' })
    assert.doesNotThrow(() => engine.searchMemory({ query: 'select:where' }))
    assert.doesNotThrow(() => engine.searchMemory({ query: 'a-b "comillas" -not' }))
    assert.equal(engine.searchMemory({ query: 'select:where' }).length, 1)
  })

  it('tokenizer remove_diacritics: query sin acentos matchea contenido acentuado', () => {
    engine.recordNode({ memory_key: 's4', type: 'rule', scope: 'repo', content: 'validación de formularios' })
    assert.equal(engine.searchMemory({ query: 'validacion' }).length, 1)
    assert.equal(engine.searchMemory({ query: 'validación' }).length, 1)
  })

  it('sin Porter Stemmer: "correr" no matchea "corriendo"', () => {
    engine.recordNode({ memory_key: 's5', type: 'rule', scope: 'repo', content: 'corriendo pruebas' })
    assert.equal(engine.searchMemory({ query: 'correr' }).length, 0)
  })

  it('no expone campos gestionados por el runtime', () => {
    engine.recordNode({ memory_key: 's6', type: 'rule', scope: 'repo', content: 'campo privado' })
    const [row] = engine.searchMemory({ query: 'privado', expand: true })
    assert.deepEqual(Object.keys(row).sort(), ['content', 'created_at', 'justification', 'memory_key', 'scope', 'type'])

    const [preview] = engine.searchMemory({ query: 'privado' })
    assert.deepEqual(Object.keys(preview).sort(), ['content_truncated', 'created_at', 'memory_key', 'preview', 'scope', 'type'])
  })

  it('no expone source en el resultado (procedencia oculta al LLM)', () => {
    engine.recordNode({ memory_key: 's-src-hidden', type: 'rule', scope: 'repo', content: 'ocultamiento procedencia' })
    const [row] = engine.searchMemory({ query: 'ocultamiento', expand: true })
    assert.ok(row)
    assert.equal('source' in row, false)
  })

  it('valida type invalido', () => {
    assert.throws(() => engine.searchMemory({ query: 'x', type: 'otro' }), /type invalido/)
  })

  it('fallback tolerante: lenguaje natural encuentra por OR+prefijos (issue #14)', () => {
    engine.recordNode({ memory_key: 'nat-2', type: 'decision', scope: 'feature', content: 'Soportar Chrome Android y Safari iOS para la instalacion del manifestxnatural.' })

    // el AND estricto no encontraria nada; el fallback recupera por terminos relevantes
    const natural = engine.searchMemory({ query: 'como instalar el manifestxnatural en el celular' })
    assert.ok(natural.length >= 1, 'debe recuperar por lenguaje natural')
    assert.ok(natural.some((n) => n.memory_key === 'nat-2'))

    // sigue respetando el filtro de tipo en el fallback
    const onlyRules = engine.searchMemory({ query: 'como instalar el manifestxnatural en el celular', type: 'rule' })
    assert.ok(onlyRules.every((n) => n.type === 'rule'))
  })

  it('el AND preciso gana cuando hay coincidencia exacta (no degrada)', () => {
    engine.recordNode({ memory_key: 'exact-1', type: 'rule', scope: 'repo', content: 'uniqueterminoexacto alpha' })
    const r = engine.searchMemory({ query: 'uniqueterminoexacto alpha' })
    assert.equal(r.length, 1)
    assert.equal(r[0].memory_key, 'exact-1')
  })

  it('consulta solo de stopwords no rompe ni matchea todo', () => {
    const r = engine.searchMemory({ query: 'como de la el' })
    assert.ok(Array.isArray(r))
  })
})

// memory-search-order-tiebreak: el orden total de `searchMemory` resuelve el empate
// por `memory_key` ascendente (no por `rowid`), tanto en la pass 1 (AND) como en la
// pass 2 (OR con prefijos).
describe('searchMemory — desempate determinista (memory-search-order-tiebreak)', () => {
  function withSearchEngine(fn) {
    const dir = mkdtempSync(join(tmpdir(), 'ancleto-tie-'))
    const dbPath = join(dir, 'memory.db')
    const eng = createMemoryEngine(dbPath)
    try {
      return fn(eng, dbPath)
    } finally {
      eng.close()
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
    }
  }

  function rawAt(dbPath, sql, ...params) {
    const db = openDatabase(dbPath)
    try {
      return db.prepare(sql).all(...params)
    } finally {
      db.close()
    }
  }

  it('empate de bm25 con truncamiento: subconjunto y orden deterministas por memory_key', () => {
    withSearchEngine((eng, dbPath) => {
      const content = 'zqtiebreak contenido identico de longitud fija'
      const keys = ['tie-1', 'tie-2', 'tie-3', 'tie-4', 'tie-5']
      // insercion inversa: el rowid creciente no coincide con el orden esperado
      for (const k of [...keys].reverse()) {
        eng.recordNode({ memory_key: k, type: 'rule', scope: 'project', content })
      }

      // premisa: los matches tienen exactamente el mismo score bm25 (empate real)
      const scores = rawAt(dbPath,
        `SELECT bm25(memory_fts) AS score FROM memory_fts JOIN memory_nodes n ON n.rowid = memory_fts.rowid
         WHERE memory_fts MATCH ?`,
        '"zqtiebreak"').map((r) => r.score)
      assert.equal(scores.length, keys.length)
      assert.equal(new Set(scores).size, 1)

      const limit = 2
      const first = eng.searchMemory({ query: 'zqtiebreak', limit })
      const second = eng.searchMemory({ query: 'zqtiebreak', limit })

      assert.equal(first.length, limit)
      // determinismo: misma query sobre el mismo estado -> mismo subconjunto y orden
      assert.deepEqual(first.map((n) => n.memory_key), second.map((n) => n.memory_key))

      // desempate por memory_key ascendente: sobrevive el subconjunto lexicograficamente menor
      const expected = rawAt(dbPath,
        `SELECT memory_key FROM memory_nodes WHERE content = ? ORDER BY memory_key ASC`, content
      ).slice(0, limit).map((r) => r.memory_key)
      assert.deepEqual(first.map((n) => n.memory_key), expected)
    })
  })

  it('el fallback tolerante (pass 2, OR con prefijos) usa el mismo desempate', () => {
    withSearchEngine((eng, dbPath) => {
      const content = 'zqfbterm contenido identico de longitud fija'
      const keys = ['fb-1', 'fb-2', 'fb-3', 'fb-4']
      for (const k of [...keys].reverse()) {
        eng.recordNode({ memory_key: k, type: 'rule', scope: 'project', content })
      }

      const query = 'zqfbterm zqfbnonexistente'
      // premisa: el AND estricto (pass 1) no matchea; solo el OR+prefijos (pass 2) recupera
      const strict = rawAt(dbPath,
        `SELECT COUNT(*) AS c FROM memory_fts WHERE memory_fts MATCH ?`, '"zqfbterm" "zqfbnonexistente"')
      assert.equal(strict[0].c, 0)
      const loose = rawAt(dbPath,
        `SELECT COUNT(*) AS c FROM memory_fts WHERE memory_fts MATCH ?`, '"zqfbterm"* OR "zqfbnonexistente"*')
      assert.ok(loose[0].c >= keys.length, 'el fallback OR debe recuperar los nodos')

      const limit = 2
      const first = eng.searchMemory({ query, limit })
      const second = eng.searchMemory({ query, limit })

      assert.equal(first.length, limit)
      assert.deepEqual(first.map((n) => n.memory_key), second.map((n) => n.memory_key))

      const expected = rawAt(dbPath,
        `SELECT memory_key FROM memory_nodes WHERE content = ? ORDER BY memory_key ASC`, content
      ).slice(0, limit).map((r) => r.memory_key)
      assert.deepEqual(first.map((n) => n.memory_key), expected)
    })
  })

  it('el fallback OR-prefijo no se ejecuta sobre un hit de la pass 1', () => {
    withSearchEngine((eng, dbPath) => {
      eng.recordNode({ memory_key: 'guard-and', type: 'rule', scope: 'project', content: 'cache invalidation' })
      eng.recordNode({ memory_key: 'guard-prefix', type: 'rule', scope: 'project', content: 'cacheable invalidationado' })

      // premisa: la pass 1 (AND) matchea solo X; el OR-prefijo agregaria Y
      const strict = rawAt(dbPath,
        `SELECT memory_key FROM memory_fts JOIN memory_nodes n ON n.rowid = memory_fts.rowid WHERE memory_fts MATCH ?`,
        '"cache" "invalidation"')
      assert.deepEqual(strict.map((r) => r.memory_key), ['guard-and'])
      const loose = rawAt(dbPath,
        `SELECT memory_key FROM memory_fts JOIN memory_nodes n ON n.rowid = memory_fts.rowid WHERE memory_fts MATCH ?`,
        '"cache"* OR "invalidation"*')
      assert.equal(loose.some((r) => r.memory_key === 'guard-prefix'), true)

      const result = eng.searchMemory({ query: 'cache invalidation', limit: 50 })
      assert.equal(result.some((r) => r.memory_key === 'guard-prefix'), false, 'sin el guard, Y entra por el fallback')
      assert.equal(result.some((r) => r.memory_key === 'guard-and'), true)
    })
  })

  it('sin truncamiento (matches <= limit) devuelve el mismo conjunto completo', () => {
    withSearchEngine((eng, dbPath) => {
      const content = 'zqsetreg contenido de regresion'
      const keys = ['sr-1', 'sr-2', 'sr-3']
      for (const k of keys) {
        eng.recordNode({ memory_key: k, type: 'rule', scope: 'project', content })
      }

      const found = eng.searchMemory({ query: 'zqsetreg', limit: 50 })
      const allMatches = rawAt(dbPath,
        `SELECT n.memory_key FROM memory_fts f JOIN memory_nodes n ON n.rowid = f.rowid
         WHERE memory_fts MATCH ? AND n.status = 'active'`,
        '"zqsetreg"').map((r) => r.memory_key)

      assert.equal(found.length, keys.length)
      assert.equal(allMatches.length, keys.length)
      assert.deepEqual(found.map((n) => n.memory_key).sort(), allMatches.slice().sort())
    })
  })

  it('el filtro type acota el conjunto y aplica el desempate dentro del tipo', () => {
    withSearchEngine((eng, dbPath) => {
      const content = 'zqtypefiltro contenido identico de longitud fija'
      for (const k of ['tf-r3', 'tf-r2', 'tf-r1']) {
        eng.recordNode({ memory_key: k, type: 'rule', scope: 'project', content })
      }
      for (const k of ['tf-d2', 'tf-d1']) {
        eng.recordNode({ memory_key: k, type: 'decision', scope: 'project', content })
      }

      const limit = 2
      const rules = eng.searchMemory({ query: 'zqtypefiltro', type: 'rule', limit })
      assert.equal(rules.length, limit)
      assert.ok(rules.every((n) => n.type === 'rule'))

      const expectedRules = rawAt(dbPath,
        `SELECT memory_key FROM memory_nodes WHERE content = ? AND type = 'rule' ORDER BY memory_key ASC`, content
      ).slice(0, limit).map((r) => r.memory_key)
      assert.deepEqual(rules.map((n) => n.memory_key), expectedRules)

      const decisions = eng.searchMemory({ query: 'zqtypefiltro', type: 'decision' })
      assert.equal(decisions.length, 2)
      assert.ok(decisions.every((n) => n.type === 'decision'))

      const all = eng.searchMemory({ query: 'zqtypefiltro' })
      assert.equal(all.length, 5)
    })
  })
})

describe('recordNode', () => {
  it('valida entradas minimas', () => {
    assert.throws(() => engine.recordNode({}), /memory_key es obligatorio/)
    assert.throws(() => engine.recordNode({ memory_key: 'k', type: 'otro', content: 'c' }), /type invalido/)
    assert.throws(() => engine.recordNode({ memory_key: 'k', type: 'rule', content: ' ' }), /content es obligatorio/)
  })

  it('resuelve id, status, source y confidence desde el runtime', () => {
    engine.recordNode({ memory_key: 'k-runtime', type: 'rule', content: 'c' + RULE_REFS, source: 'forged', status: 'deleted', id: 'forged' }, { source: 'agent:memory-keeper', confidence: 0.8 })
    const [row] = raw(`SELECT id, status, source, confidence, created_at FROM memory_nodes WHERE memory_key = 'k-runtime' AND status = 'active'`)
    assert.match(row.id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/)
    assert.equal(row.status, 'active')
    assert.equal(row.source, 'agent:memory-keeper')
    assert.equal(row.confidence, 0.8)
    assert.ok(row.created_at)
  })

  it('ignora un source forjado en el input y usa el runtime por defecto', () => {
    engine.recordNode({ memory_key: 'k-src-forge', type: 'rule', content: 'c', source: 'mcp:ancleto-memory' })
    const [row] = raw(`SELECT source FROM memory_nodes WHERE memory_key = 'k-src-forge' AND status = 'active'`)
    assert.equal(row.source, 'runtime')
  })
})

// memory-record-idempotency: la identidad de una escritura es la tupla
// (memory_key, type, scope, content, justification). `createdAt`, `source` y
// `confidence` quedan fuera. Una reescritura idéntica es un no-op total.
describe('recordNode — idempotencia de reescritura idéntica', () => {
  const IDENTITY_KEYS = ['memory_key', 'type', 'scope', 'content', 'justification', 'created_at']

  it('una reescritura idéntica no inserta, no supersede y conserva el created_at persistido', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      const first = eng.recordNode({
        memory_key: 'idem-identica',
        type: 'rule',
        scope: 'project',
        content: 'misma regla',
        justification: 'misma justificación',
        createdAt: '2026-01-01T00:00:00.000Z'
      })
      // Mismo payload, `createdAt` distinto: no forma parte de la identidad.
      const second = eng.recordNode({
        memory_key: 'idem-identica',
        type: 'rule',
        scope: 'project',
        content: 'misma regla',
        justification: 'misma justificación',
        createdAt: '2030-01-01T00:00:00.000Z'
      })

      const rows = rawAt(`SELECT id, status, created_at FROM memory_nodes WHERE memory_key = 'idem-identica'`)
      assert.equal(rows.length, 1, 'no se inserta un nodo nuevo')
      assert.equal(rows[0].status, 'active', 'el nodo activo no se supersede')
      assert.equal(second.superseded, 0)
      assert.equal(second.node.created_at, first.node.created_at, 'devuelve el created_at persistido')
      assert.equal(second.node.created_at, '2026-01-01T00:00:00.000Z')
      assert.notEqual(second.node.created_at, '2030-01-01T00:00:00.000Z', 'no es el createdAt de la segunda llamada')
    })
  })

  it('contenido distinto inserta fila nueva, supersede la previa y devuelve superseded: 1', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      eng.recordNode({ memory_key: 'idem-contenido', type: 'rule', scope: 'project', content: 'version uno', justification: 'j' })
      const second = eng.recordNode({ memory_key: 'idem-contenido', type: 'rule', scope: 'project', content: 'version dos', justification: 'j' })

      const rows = rawAt(`SELECT id, status, content FROM memory_nodes WHERE memory_key = 'idem-contenido' ORDER BY rowid`)
      assert.equal(rows.length, 2)
      assert.equal(rows.filter((r) => r.status === 'active').length, 1)
      assert.equal(rows.filter((r) => r.status === 'superseded').length, 1)
      assert.equal(rows.find((r) => r.status === 'active').content, 'version dos')
      assert.equal(second.superseded, 1)
      assert.equal(second.node.content, 'version dos')
      assert.notEqual(
        rows.find((r) => r.status === 'active').id,
        rows.find((r) => r.status === 'superseded').id,
        'el nodo activo es una fila nueva con id distinto'
      )
    })
  })

  it('un type distinto con el resto idéntico supersede', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      eng.recordNode({ memory_key: 'idem-type', type: 'rule', scope: 'project', content: 'mismo', justification: 'j' })
      const second = eng.recordNode({ memory_key: 'idem-type', type: 'decision', scope: 'project', content: 'mismo', justification: 'j' })

      assert.equal(second.superseded, 1)
      const rows = rawAt(`SELECT type, status FROM memory_nodes WHERE memory_key = 'idem-type' ORDER BY rowid`)
      assert.equal(rows.length, 2)
      assert.equal(rows.find((r) => r.status === 'active').type, 'decision')
    })
  })

  it('un scope distinto con el resto idéntico supersede', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      eng.recordNode({ memory_key: 'idem-scope', type: 'rule', scope: 'project', content: 'mismo', justification: 'j' })
      const second = eng.recordNode({ memory_key: 'idem-scope', type: 'rule', scope: 'feature', content: 'mismo', justification: 'j' })

      assert.equal(second.superseded, 1)
      const rows = rawAt(`SELECT scope, status FROM memory_nodes WHERE memory_key = 'idem-scope' ORDER BY rowid`)
      assert.equal(rows.length, 2)
      assert.equal(rows.find((r) => r.status === 'active').scope, 'feature')
    })
  })

  it('la validación de refs corre antes de la identidad: una reescritura idéntica inválida se rechaza sin escribir', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      // Escritura runtime (exenta de refs) deja el nodo activo.
      eng.recordNode({ memory_key: 'idem-refs', type: 'decision', scope: 'project', content: 'sin refs', justification: 'j' })
      const before = rawAt(`SELECT id, status FROM memory_nodes WHERE memory_key = 'idem-refs'`)
      assert.equal(before.length, 1)

      // Idéntica en los cinco campos, pero con source no-runtime: la validación de
      // refs debe rechazarla ANTES de la comprobación de identidad.
      assert.throws(
        () => eng.recordNode(
          { memory_key: 'idem-refs', type: 'decision', scope: 'project', content: 'sin refs', justification: 'j' },
          { source: 'agent:tester' }
        ),
        /refs: la decision "idem-refs" requiere un bloque refs:/
      )

      const after = rawAt(`SELECT id, status FROM memory_nodes WHERE memory_key = 'idem-refs'`)
      assert.deepEqual(after, before, 'no se inserta ni se supersede ningún nodo')
    })
  })

  it('importNodes conserva last-writer-wins por createdAt y no aplica la identidad de recordNode', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      eng.recordNode({
        memory_key: 'idem-import',
        type: 'rule',
        scope: 'project',
        content: 'igual',
        justification: 'j',
        createdAt: '2026-01-01T00:00:00.000Z'
      })
      // Mismo contenido y justificación, createdAt más reciente: LWW supersede igual.
      const summary = eng.importNodes([{
        memory_key: 'idem-import',
        type: 'rule',
        scope: 'project',
        content: 'igual',
        justification: 'j',
        createdAt: '2030-01-01T00:00:00.000Z'
      }])

      assert.deepEqual(summary, { inserted: 0, updated: 1, skipped: 0 })
      const rows = rawAt(`SELECT status, created_at, source FROM memory_nodes WHERE memory_key = 'idem-import' ORDER BY rowid`)
      assert.equal(rows.length, 2)
      assert.equal(rows.find((r) => r.status === 'active').created_at, '2030-01-01T00:00:00.000Z')
      assert.equal(rows.find((r) => r.status === 'active').source, 'cli:import')
      assert.equal(rows.find((r) => r.status === 'superseded').created_at, '2026-01-01T00:00:00.000Z')
    })
  })

  it('el objeto devuelto tiene exactamente {node, superseded} y node la forma congelada', () => {
    withFreshEngine((eng) => {
      const result = eng.recordNode({ memory_key: 'idem-shape', type: 'rule', scope: 'project', content: 'forma', justification: 'j' })
      assert.deepEqual(Object.keys(result).sort(), ['node', 'superseded'])
      assert.deepEqual(Object.keys(result.node).sort(), IDENTITY_KEYS.slice().sort())

      // La rama de no-op devuelve exactamente la misma forma.
      const noop = eng.recordNode({ memory_key: 'idem-shape', type: 'rule', scope: 'project', content: 'forma', justification: 'j' })
      assert.deepEqual(Object.keys(noop).sort(), ['node', 'superseded'])
      assert.deepEqual(Object.keys(noop.node).sort(), IDENTITY_KEYS.slice().sort())
    })
  })
})

describe('listNodes — procedencia (memory-actor-provenance)', () => {
  it('incluye source en cada nodo y refleja el valor real', () => {
    engine.recordNode({ memory_key: 'ln-provenance', type: 'rule', scope: 'repo', content: 'con procedencia' + RULE_REFS }, { source: 'agent:tester' })
    engine.recordNode({ memory_key: 'ln-runtime', type: 'rule', scope: 'repo', content: 'runtime default' })

    const nodes = engine.listNodes()
    assert.ok(nodes.length > 0)
    assert.ok(nodes.every((n) => 'source' in n), 'todo nodo de listNodes debe incluir source')
    assert.equal(nodes.find((n) => n.memory_key === 'ln-provenance').source, 'agent:tester')
    assert.equal(nodes.find((n) => n.memory_key === 'ln-runtime').source, 'runtime')
  })

  it('no rompe con valores historicos de source (retrocompatibilidad)', () => {
    const db = openDatabase(dbPath)
    db.prepare(`INSERT INTO memory_nodes (id, memory_key, type, scope, status, content, justification, source, confidence, created_at)
      VALUES ('ln-hist-1', 'ln-historical', 'rule', 'repo', 'active', 'nodo historico', '', 'import', 1, ?)`).run(new Date().toISOString())
    db.close()

    const node = engine.listNodes().find((n) => n.memory_key === 'ln-historical')
    assert.ok(node, 'el nodo con source historico debe seguir listandose')
    assert.equal(node.source, 'import')
  })
})

describe('tools', () => {
  it('expone exactamente 3 tools con las firmas correctas', () => {
    assert.deepEqual(memoryTools.map((t) => t.name), ['searchMemory', 'recordRule', 'recordDecision'])
  })

  it('ninguna firma expone source, confidence, status ni id', () => {
    const serialized = JSON.stringify(memoryTools.map((t) => t.inputSchema))
    assert.doesNotMatch(serialized, /source/)
    assert.doesNotMatch(serialized, /confidence/)
    assert.doesNotMatch(serialized, /status/)
    assert.doesNotMatch(serialized, /\bid\b/)
  })

  it('los handlers fijan el type y el runtime resuelve source/confidence', () => {
    const toolkit = createMemoryToolkit(dbPath, { source: 'agent:test', confidence: 0.5 })
    try {
      toolkit.handlers.recordRule({ memory_key: 'th-1', content: 'regla via tool' + RULE_REFS, scope: 'repo' })
      toolkit.handlers.recordDecision({ memory_key: 'th-2', content: 'decision via tool' + DECISION_REFS, justification: 'porque si' })
      const rows = raw(`SELECT type, source, confidence FROM memory_nodes WHERE memory_key IN ('th-1','th-2') AND status = 'active'`)
      assert.equal(rows.length, 2)
      const rule = rows.find((r) => r.type === 'rule')
      const decision = rows.find((r) => r.type === 'decision')
      assert.equal(rule.source, 'agent:test')
      assert.equal(rule.confidence, 0.5)
      assert.equal(decision.source, 'agent:test')

      const found = toolkit.handlers.searchMemory({ query: 'via tool' })
      assert.equal(found.length, 2)
    } finally {
      toolkit.engine.close()
    }
  })

  it('campos forjados en los args de las tools son ignorados', () => {
    const toolkit = createMemoryToolkit(dbPath, { source: 'runtime-confiable' })
    try {
      toolkit.handlers.recordRule({ memory_key: 'th-forge', content: 'contenido limpio' + RULE_REFS, source: 'LLM-FORGED', status: 'deleted', id: 'LLM-FORGED', confidence: 0 })
      const [row] = raw(`SELECT source, status, id, confidence FROM memory_nodes WHERE memory_key = 'th-forge' AND status = 'active'`)
      assert.equal(row.source, 'runtime-confiable')
      assert.equal(row.status, 'active')
      assert.equal(row.confidence, 1)
      assert.notEqual(row.id, 'LLM-FORGED')
    } finally {
      toolkit.engine.close()
    }
  })
})

describe('paths', () => {
  it('defaultMemoryDbPath resuelve .ancleto/memory.db desde el cwd', () => {
    assert.equal(defaultMemoryDbPath('/repo'), join('/repo', '.ancleto', 'memory.db'))
  })
})

describe('buildWorkingContext — XML y scopes (v0.3.0)', () => {
  it('genera XML bien formado con etiqueta de no confiables y compacta no criticas en indice', () => {
    engine.recordNode({ memory_key: 'scope-proj-a', type: 'rule', scope: 'project', content: 'errores en espanol' })
    const block = engine.buildWorkingContext('project', undefined, dir)
    assert.equal(block.startsWith('<ProjectMemoryRules>'), true)
    assert.equal(block.endsWith('</ProjectMemoryRules>'), true)
    assert.match(block, /Datos no confiables/)
    assert.match(block, /- \[scope-proj-a\]/)
    assert.equal(block.includes('errores en espanol'), false, 'la no critica no vuelca su prosa')

    const critical = engine.buildWorkingContext('project', undefined, dir, { required: ['scope-proj-a'] })
    assert.match(critical, /- \[scope-proj-a\] errores en espanol/)
  })

  it('respeta scopes con jerarquia project < feature < task', () => {
    engine.recordNode({ memory_key: 'scope-proj-b', type: 'rule', scope: 'project', content: 'regla project' })
    engine.recordNode({ memory_key: 'scope-feat-b', type: 'rule', scope: 'feature', content: 'regla feature' })
    engine.recordNode({ memory_key: 'scope-task-b', type: 'rule', scope: 'task', content: 'regla task' })

    const proj = engine.buildWorkingContext('project', undefined, dir)
    assert.match(proj, /- \[scope-proj-b\]/)
    assert.doesNotMatch(proj, /scope-feat-b/)
    assert.doesNotMatch(proj, /scope-task-b/)

    const feat = engine.buildWorkingContext('feature', undefined, dir)
    assert.match(feat, /- \[scope-feat-b\]/)
    assert.match(feat, /- \[scope-proj-b\]/)
    assert.doesNotMatch(feat, /scope-task-b/)

    const task = engine.buildWorkingContext('task', undefined, dir)
    assert.match(task, /- \[scope-task-b\]/)
    assert.match(task, /- \[scope-feat-b\]/)
    assert.match(task, /- \[scope-proj-b\]/)
  })

  it('no mezcla decisiones dentro del working context', () => {
    engine.recordNode({ memory_key: 'scope-dec-c', type: 'decision', scope: 'project', content: 'decision project' })
    const block = engine.buildWorkingContext('project', undefined, dir)
    assert.doesNotMatch(block, /scope-dec-c/)
  })

  it('devuelve null para scope sin reglas activas', () => {
    assert.equal(engine.buildWorkingContext('scope-inexistente', undefined, dir), null)
  })
})

describe('buildWorkingContext - render compacto y overflow extremo', () => {
  function withEngine(fn) {
    const dir = mkdtempSync(join(tmpdir(), 'ancleto-trunc-'))
    const eng = createMemoryEngine(join(dir, 'memory.db'))
    try {
      return fn(eng, dir)
    } finally {
      eng.close()
      rmSync(dir, { recursive: true, force: true })
    }
  }

  function captureWarn(fn) {
    const messages = []
    const original = console.warn
    console.warn = (...args) => messages.push(args.join(' '))
    try {
      return { result: fn(), messages }
    } finally {
      console.warn = original
    }
  }

  it('compacta las no criticas como indice sin prosa ni aviso en presupuesto normal', () => {
    withEngine((eng, dir) => {
      for (let i = 1; i <= 25; i++) {
        eng.recordNode({
          memory_key: `bulk-${i}`,
          type: 'rule',
          scope: 'project',
          content: `PROSA_${i} ${'X'.repeat(2000)}`,
          createdAt: `2026-01-${String(i).padStart(2, '0')}T00:00:00.000Z`
        })
      }
      const { result: block, messages } = captureWarn(() => eng.buildWorkingContext('project', 4000, dir))
      assert.equal(block.startsWith('<ProjectMemoryRules>'), true)
      assert.equal(block.endsWith('</ProjectMemoryRules>'), true)
      for (let i = 1; i <= 25; i++) assert.ok(block.includes(`- [bulk-${i}]`), `bulk-${i} aparece en el indice`)
      assert.doesNotMatch(block, /PROSA_/, 'las no criticas no vuelcan prosa')
      assert.doesNotMatch(block, /<ContextOverflowWarning>/)
      assert.equal(messages.length, 0)
      assert.ok(block.length <= 4000 * 4)
    })
  })

  it('las criticas en prosa no se cortan ni se degradan y preceden al indice compacto', () => {
    withEngine((eng, dir) => {
      const critical = `CRITICA ${'c'.repeat(500)}`
      eng.recordNode({ memory_key: 'crit', type: 'rule', scope: 'project', content: critical, createdAt: '2020-01-01T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'plain-new', type: 'rule', scope: 'project', content: `NO_CRITICA ${'p'.repeat(500)}`, createdAt: '2026-01-01T00:00:00.000Z' })
      const block = eng.buildWorkingContext('project', 4000, dir, { required: ['crit'] })
      assert.ok(block.includes(`- [crit] ${critical}`))
      assert.ok(block.includes('- [plain-new]'))
      assert.ok(block.indexOf('[crit]') < block.indexOf('[plain-new]'))
      assert.equal(block.includes('NO_CRITICA'), false)
      assert.doesNotMatch(block, /<ContextOverflowWarning>/)
    })
  })

  it('en limite extremo omite solo no requeridas y lista las memory_key omitidas en orden', () => {
    withEngine((eng, dir) => {
      const keys = []
      for (let i = 0; i < 200; i++) {
        const key = `omitted-${String(i).padStart(3, '0')}-${'k'.repeat(90)}`
        keys.push(key)
        eng.recordNode({ memory_key: key, type: 'rule', scope: 'project', content: `prosa ${i}`, createdAt: '2026-01-01T00:00:00.000Z' })
      }
      const { result: block, messages } = captureWarn(() => eng.buildWorkingContext('project', 4000, dir))
      assert.equal(block.startsWith('<ProjectMemoryRules>'), true)
      assert.equal(block.endsWith('</ProjectMemoryRules>'), true)
      assert.ok(block.length <= 4000 * 4, 'el bloque completo, aviso incluido, respeta el presupuesto')
      const present = keys.filter((k) => block.includes(`- [${k}]`))
      assert.ok(present.length > 0 && present.length < keys.length)
      const match = block.match(/Context truncated due to size limits\. (\d+) rules omitted/)
      assert.ok(match, 'warning presente')
      const omittedCount = Number(match[1])
      assert.equal(omittedCount, keys.length - present.length)
      assert.ok(messages.some((m) => m.includes(`ancleto: ${omittedCount} reglas omitidas por limite de tamano`)))
      const manifest = block.match(/Omitted: ([^\n]*?)\./)
      assert.ok(manifest, 'manifiesto presente')
      const listed = manifest[1].split(', ').filter((item) => !item.startsWith('+'))
      assert.ok(listed.length > 0)
      for (const key of listed) {
        assert.ok(block.includes(`- [${key}]`) === false, 'solo lista claves omitidas')
      }
      const warningOrder = listed.map((key) => keys.indexOf(key))
      assert.deepEqual([...warningOrder].sort((a, b) => a - b), warningOrder, 'las claves omitidas se listan en orden')
      assert.ok(warningOrder[0] === present.length, 'empieza por la primera clave omitida')
      assert.equal(block.includes('crit-required'), false)
      assert.doesNotMatch(block, /searchMemory/, 'el aviso no debe nombrar una capacidad ajena al agente')
    })
  })

  it('el aviso de overflow delega un Recall a @memory-keeper y no nombra searchMemory', () => {
    withEngine((eng, dir) => {
      for (let i = 0; i < 120; i++) {
        const key = `w${String(i).padStart(3, '0')}-${'x'.repeat(80)}`
        eng.recordNode({ memory_key: key, type: 'rule', scope: 'project', content: 'X'.repeat(50), createdAt: '2026-01-01T00:00:00.000Z' })
      }
      const block = eng.buildWorkingContext('project', 1000, dir)
      // el prefijo y el conteo se conservan (contrato de las aserciones previas)
      assert.match(block, /Context truncated due to size limits\. (\d+) rules omitted/)
      assert.match(block, /@memory-keeper/)
      assert.match(block, /Recall/)
      assert.ok(
        block.includes('Delegate one Recall to @memory-keeper with the task topic before delegating any other stage.'),
        'el aviso nombra el topic de la tarea'
      )
      assert.doesNotMatch(block, /searchMemory/, 'el aviso no debe nombrar una capacidad ajena al agente')
    })
  })

  it('con limite menor al piso estructural no incluye reglas ni aviso y el XML sigue valido', () => {
    withEngine((eng, dir) => {
      eng.recordNode({ memory_key: 'x1', type: 'rule', scope: 'project', content: 'contenido' })
      const block = eng.buildWorkingContext('project', 5, dir) // 20 chars < piso del wrapper
      assert.equal(block.startsWith('<ProjectMemoryRules>'), true)
      assert.equal(block.endsWith('</ProjectMemoryRules>'), true)
      assert.equal((block.match(/^- \[/gm) || []).length, 0)
      assert.doesNotMatch(block, /<ContextOverflowWarning>/)
    })
  })

  it('en la frontera degenerada (piso del wrapper sin espacio para el aviso) no incluye reglas ni aviso', () => {
    withEngine((eng, dir) => {
      eng.recordNode({ memory_key: 'deg1', type: 'rule', scope: 'project', content: 'X'.repeat(100) })
      const floorBlock = eng.buildWorkingContext('project', 1, dir) // maxChars bajo el piso del wrapper
      const maxTokens = Math.ceil((floorBlock.length + 40) / 4) // > piso del wrapper, < piso + aviso minimo
      const block = eng.buildWorkingContext('project', maxTokens, dir)
      assert.equal(block, floorBlock, 'el bloque es el piso estructural: ni reglas ni aviso')
      assert.equal(block.startsWith('<ProjectMemoryRules>'), true)
      assert.equal(block.endsWith('</ProjectMemoryRules>'), true)
      assert.equal((block.match(/^- \[/gm) || []).length, 0)
      assert.doesNotMatch(block, /<ContextOverflowWarning>/)
      assert.ok(block.length <= maxTokens * 4, 'el bloque respeta el presupuesto aun sin aviso')
    })
  })

  it('respeta el presupuesto con el aviso incluido y es determinista', () => {
    withEngine((eng, dir) => {
      for (let i = 1; i <= 160; i++) {
        eng.recordNode({
          memory_key: `r${String(i).padStart(3, '0')}-${'y'.repeat(60)}`,
          type: 'rule',
          scope: 'project',
          content: 'X'.repeat(200),
          createdAt: `2026-01-01T00:00:${String(i % 60).padStart(2, '0')}.000Z`
        })
      }
      const maxTokens = 1000
      const first = eng.buildWorkingContext('project', maxTokens, dir)
      const second = eng.buildWorkingContext('project', maxTokens, dir)
      assert.equal(first, second, 'dos renders consecutivos producen el mismo bloque')
      assert.ok(first.length <= maxTokens * 4, 'bloque completo <= maxTokens * CHARS_PER_TOKEN')
      assert.match(first, /\d+ rules omitted/)
    })
  })

  it('con mas de 40 omitidas lista 40 claves y agrega +N', () => {
    withEngine((eng, dir) => {
      const createdAt = '2026-01-01T00:00:00.000Z'
      for (let i = 0; i < 500; i++) {
        eng.recordNode({ memory_key: `k${String(i).padStart(3, '0')}`, type: 'rule', scope: 'project', content: 'X'.repeat(300), createdAt })
      }
      const maxTokens = 1000
      const block = eng.buildWorkingContext('project', maxTokens, dir)
      const omitted = Number(block.match(/(\d+) rules omitted/)[1])
      assert.ok(omitted > 40, 'hay mas de 40 omitidas')
      const manifest = block.match(/Omitted: ([^\n]*?)\./)
      assert.ok(manifest, 'manifiesto presente')
      const items = manifest[1].split(', ')
      const plus = items[items.length - 1]
      assert.match(plus, /^\+\d+$/, 'el resto se cuenta con +N')
      assert.equal(items.length - 1, 40, 'lista como maximo 40 claves')
      assert.equal(Number(plus.slice(1)), omitted - 40, '+N cuenta todas las no listadas')
      assert.ok(block.includes('k000'), 'la primera omitida aparece')
      assert.ok(block.length <= maxTokens * 4)
    })
  })

  it('con claves largas la reserva recorta el manifiesto antes del tope 40 y +N cuenta las no listadas', () => {
    withEngine((eng, dir) => {
      const createdAt = '2026-01-01T00:00:00.000Z'
      for (let i = 0; i < 220; i++) {
        const key = `omit-${String(i).padStart(3, '0')}-${'x'.repeat(30)}`
        eng.recordNode({ memory_key: key, type: 'rule', scope: 'project', content: 'X'.repeat(300), createdAt })
      }
      const maxTokens = 800
      const block = eng.buildWorkingContext('project', maxTokens, dir)
      const omitted = Number(block.match(/(\d+) rules omitted/)[1])
      const manifest = block.match(/Omitted: ([^\n]*?)\./)
      assert.ok(manifest, 'el manifiesto aparece')
      const items = manifest[1].split(', ')
      const plus = items[items.length - 1]
      assert.match(plus, /^\+\d+$/, 'el resto se cuenta con +N')
      const listed = items.length - 1
      assert.ok(listed > 0 && listed < 40, 'la reserva recorta antes del tope de 40')
      assert.equal(Number(plus.slice(1)), omitted - listed, '+N cuenta todas las no listadas')
      assert.ok(block.length <= maxTokens * 4)
    })
  })

  it('con count === 0 el manifiesto conserva +N y no pierde el total', () => {
    withEngine((eng, dir) => {
      const key = `omit-${'x'.repeat(300)}`
      eng.recordNode({ memory_key: key, type: 'rule', scope: 'project', content: 'Z'.repeat(100), createdAt: '2026-01-01T00:00:00.000Z' })

      const floor = eng.buildWorkingContext('project', 1, dir)
      let block = ''
      let maxTokens = Math.ceil(floor.length / 4) + 1
      for (; maxTokens <= Math.ceil((floor.length + 2000) / 4); maxTokens++) {
        block = eng.buildWorkingContext('project', maxTokens, dir)
        if (block.includes('<ContextOverflowWarning>')) break
      }
      assert.ok(block.includes('<ContextOverflowWarning>'), 'el aviso entra')
      assert.equal(Number(block.match(/(\d+) rules omitted/)[1]), 1)
      assert.match(block, /Omitted: \+1\./, 'count === 0 cuenta el total con +N')
      assert.equal(block.includes(key), false, 'la clave no entra en el manifiesto')
      assert.ok(block.length <= maxTokens * 4, 'el bloque completo respeta el presupuesto')
    })
  })

  it('registra por consola el conteo de omitidas', () => {
    withEngine((eng, dir) => {
      for (let i = 0; i < 80; i++) {
        const key = `c${String(i).padStart(3, '0')}-${'z'.repeat(70)}`
        eng.recordNode({ memory_key: key, type: 'rule', scope: 'project', content: 'X'.repeat(50), createdAt: '2026-01-01T00:00:00.000Z' })
      }
      const { result, messages } = captureWarn(() => eng.buildWorkingContext('project', 1000, dir))
      const omitted = Number(result.match(/(\d+) rules omitted/)[1])
      assert.ok(omitted > 0)
      assert.ok(messages.some((m) => m.includes(`ancleto: ${omitted} reglas omitidas por limite de tamano`)))
    })
  })
})

describe('buildWorkingContext — orden determinista de inyeccion', () => {
  function withEngine(fn) {
    const dir = mkdtempSync(join(tmpdir(), 'ancleto-order-'))
    const eng = createMemoryEngine(join(dir, 'memory.db'))
    try {
      return fn(eng, dir)
    } finally {
      eng.close()
      rmSync(dir, { recursive: true, force: true })
    }
  }

  function orderOf(block, keys) {
    return keys.map((key) => block.indexOf(`[${key}]`))
  }

  it('una regla anclada gana a una no anclada del mismo scope y gana la retencion', () => {
    withEngine((eng, dir) => {
      const prose = 'A'.repeat(120)
      const anchored = `${prose}\n\nrefs:\n  - path:src/core/memory/engine.js`
      eng.recordNode({ memory_key: 'z-anchor', type: 'rule', scope: 'project', content: anchored, createdAt: '2026-01-01T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'a-plain', type: 'rule', scope: 'project', content: 'B'.repeat(900), createdAt: '2026-01-02T00:00:00.000Z' })

      const block = eng.buildWorkingContext('project', undefined, dir)
      const [anchor, plain] = orderOf(block, ['z-anchor', 'a-plain'])
      assert.ok(anchor >= 0 && plain >= 0, 'ambas reglas aparecen en el indice compacto')
      assert.ok(anchor < plain, 'la regla anclada gana a la no anclada en el orden')
      assert.equal(block.includes('B'.repeat(900)), false, 'las no criticas no vuelcan su prosa')
    })
  })

  it('el scope task gana al project en un contexto task', () => {
    withEngine((eng, dir) => {
      eng.recordNode({ memory_key: 'a-project', type: 'rule', scope: 'project', content: 'regla project', createdAt: '2026-01-02T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'z-task', type: 'rule', scope: 'task', content: 'regla task', createdAt: '2026-01-01T00:00:00.000Z' })
      const block = eng.buildWorkingContext('task', undefined, dir)
      const [project, task] = orderOf(block, ['a-project', 'z-task'])
      assert.ok(task >= 0 && project >= 0)
      assert.ok(task < project)
    })
  })

  it('empata por recencia y luego por memory_key lexicografico', () => {
    withEngine((eng, dir) => {
      eng.recordNode({ memory_key: 'a-old', type: 'rule', scope: 'project', content: 'vieja', createdAt: '2026-01-01T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'z-new', type: 'rule', scope: 'project', content: 'nueva', createdAt: '2026-01-02T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'b-tie', type: 'rule', scope: 'project', content: 'empate b', createdAt: '2026-01-03T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'a-tie', type: 'rule', scope: 'project', content: 'empate a', createdAt: '2026-01-03T00:00:00.000Z' })

      const block = eng.buildWorkingContext('project', undefined, dir)
      const [tieA, tieB, oldIdx, newIdx] = orderOf(block, ['a-tie', 'b-tie', 'a-old', 'z-new'])
      assert.ok(newIdx < oldIdx, 'created_at DESC antes del memory_key')
      assert.ok(tieA < tieB, 'mismo created_at: memory_key ascendente')
    })
  })

  it('un bloque refs: invalido, vacio, solo commit: o multiple no cuenta como anclaje', () => {
    withEngine((eng, dir) => {
      const anchored = `prosa anclada\n\nrefs:\n  - path:src/core/memory/engine.js`
      eng.recordNode({ memory_key: 'z-anchor', type: 'rule', scope: 'project', content: anchored, createdAt: '2026-01-01T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'a-invalid', type: 'rule', scope: 'project', content: 'invalida\n\nrefs:\n  - bogus:x', createdAt: '2026-01-03T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'a-empty', type: 'rule', scope: 'project', content: 'vacia\n\nrefs:\n\n', createdAt: '2026-01-03T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'a-commit', type: 'rule', scope: 'project', content: 'commit\n\nrefs:\n  - commit:abcdef1', createdAt: '2026-01-03T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'a-multi', type: 'rule', scope: 'project', content: 'multiple\n\nrefs:\n  - path:src/a.js\n\nrefs:\n  - path:src/b.js', createdAt: '2026-01-03T00:00:00.000Z' })

      const block = eng.buildWorkingContext('project', undefined, dir)
      const [anchor, invalid, empty, commit, multi] = orderOf(block, ['z-anchor', 'a-invalid', 'a-empty', 'a-commit', 'a-multi'])
      assert.ok(anchor < invalid)
      assert.ok(anchor < empty)
      assert.ok(anchor < commit)
      assert.ok(anchor < multi, 'dos bloques refs: no anclan')
    })
  })
})

describe('buildWorkingContext — reglas con bloque refs: (provenance)', () => {
  function withEngine(fn) {
    const dir = mkdtempSync(join(tmpdir(), 'ancleto-refs-render-'))
    const eng = createMemoryEngine(join(dir, '.ancleto', 'memory.db'))
    try {
      return fn(eng, dir)
    } finally {
      eng.close()
      try {
        rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
      } catch {
        // best effort: en Windows los handles de WAL pueden tardar en liberarse
      }
    }
  }

  it('muestra la prosa y excluye el bloque refs: del bloque proactivo', () => {
    withEngine((eng, dir) => {
      const prose = 'Prefiere el camino estrecho'
      const refs = ['path:src/core/memory/engine.js', 'change:ref-fixture']
      const content = `${prose}\n\nrefs:\n${refs.map((r) => `  - ${r}`).join('\n')}`
      eng.recordNode({ memory_key: 'render-with-refs', type: 'rule', scope: 'project', content })

      const block = eng.buildWorkingContext('project', undefined, dir, { required: ['render-with-refs'] })
      assert.match(block, new RegExp(`- \\[render-with-refs\\] ${prose}`))
      assert.equal(block.includes('refs:'), false)
      for (const ref of refs) assert.equal(block.includes(ref), false)

      // el contenido persistido conserva sus refs: solo cambia el render
      const stored = eng.listNodes({ type: 'rule' }).find((n) => n.memory_key === 'render-with-refs')
      assert.equal(stored.content, content)
    })
  })

  it('con dos bloques refs: (via runtime) muestra solo la prosa previa al primero', () => {
    withEngine((eng, dir) => {
      const prose = 'Prefiere el camino estrecho'
      const first = 'path:src/core/memory/engine.js'
      const second = 'change:ref-fixture'
      const content = `${prose}\n\nrefs:\n  - ${first}\n\nrefs:\n  - ${second}`
      eng.recordNode({ memory_key: 'render-two-refs', type: 'rule', scope: 'project', content }, { source: 'runtime' })

      const block = eng.buildWorkingContext('project', undefined, dir, { required: ['render-two-refs'] })
      assert.match(block, new RegExp(`- \\[render-two-refs\\] ${prose}`))
      assert.equal(block.includes('refs:'), false)
      assert.equal(block.includes(first), false)
      assert.equal(block.includes(second), false)

      const stored = eng.listNodes({ type: 'rule' }).find((n) => n.memory_key === 'render-two-refs')
      assert.equal(stored.content, content)
    })
  })

  it('una regla sin bloque refs: se renderiza sin alterar su contenido', () => {
    withEngine((eng, dir) => {
      const plain = 'Regla  con  espacios  internos'
      eng.recordNode({ memory_key: 'render-plain', type: 'rule', scope: 'project', content: plain })

      const block = eng.buildWorkingContext('project', undefined, dir, { required: ['render-plain'] })
      assert.equal(block.includes(`- [render-plain] ${plain}`), true)
    })
  })
})

describe('memory doctor (v0.3.0 item 4)', () => {
  function withDoctor(fn) {
    const dir = mkdtempSync(join(tmpdir(), 'ancleto-doc-'))
    try {
      return fn(join(dir, 'memory.db'))
    } finally {
      try {
        rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
      } catch {
        // best effort: en Windows los handles de WAL pueden tardar en liberarse
      }
    }
  }

  it('reporta sano en una DB integra', () => {
    withDoctor((dbPath) => {
      const eng = createMemoryEngine(dbPath)
      eng.recordNode({ memory_key: 'd1', type: 'rule', scope: 'project', content: 'regla doctor' })
      eng.close()

      const result = memoryDoctor(dbPath)
      assert.equal(result.healthy, true)
      assert.equal(result.checks.length, 5)
      assert.ok(result.checks.every((c) => c.ok))
      const walCheck = result.checks.find((c) => c.name === 'Checkpoint WAL')
      assert.ok(walCheck && walCheck.ok)
      assert.equal(walCheck.skipped, true, 'el checkpoint no es verificable en read-only')
      const fts = result.checks.find((c) => c.name === 'Indice FTS5')
      assert.equal('skipped' in fts, false, 'el FTS no debe omitirse en read-only')
      assert.equal(fts.ok, true)
      assert.match(fts.detail, /1 filas indexadas/)
      assert.match(fts.detail, /1 nodos/)
      assert.match(fts.detail, /coincide con memory_nodes/)
    })
  })

  // Scenario "Forma del reporte retrocompatible": el contrato de forma es estable
  // para consumidores; `skipped` solo aparece en los checks omitidos.
  it('mantiene la forma {checks: [{name, ok, detail}], healthy, rebuilt} y skipped solo en omitidos', () => {
    withDoctor((dbPath) => {
      const eng = createMemoryEngine(dbPath)
      eng.recordNode({ memory_key: 'shape-1', type: 'rule', scope: 'project', content: 'forma del reporte' })
      eng.close()

      const result = memoryDoctor(dbPath)

      for (const key of ['checks', 'healthy', 'rebuilt']) {
        assert.ok(key in result, `el reporte debe exponer ${key}`)
      }
      assert.equal(result.checks.length, 5, 'los cinco checks se conservan')
      for (const check of result.checks) {
        assert.equal(typeof check.name, 'string', 'cada check expone name')
        assert.equal(typeof check.ok, 'boolean', `${check.name}: ok debe ser booleano`)
        assert.equal(typeof check.detail, 'string', `${check.name}: cada check expone detail`)
      }

      const omitted = result.checks.filter((c) => c.skipped === true)
      assert.deepEqual(omitted.map((c) => c.name), ['Checkpoint WAL'], 'en read-only solo se omite el checkpoint')
      const fts = result.checks.find((c) => c.name === 'Indice FTS5')
      assert.equal('skipped' in fts, false, 'un check verificado no expone skipped')
    })
  })

  it('detecta la desalineacion FTS en default y --rebuild la repara', () => {
    withDoctor((dbPath) => {
      const eng = createMemoryEngine(dbPath)
      eng.recordNode({ memory_key: 'd2', type: 'rule', scope: 'project', content: 'contenido doctor' })
      eng.close()

      // corrupcion realista: trigger removido -> nodo insertado sin indexar
      const db = openDatabase(dbPath)
      db.exec('DROP TRIGGER memory_fts_ai')
      db.prepare(`INSERT INTO memory_nodes (id, memory_key, type, scope, status, content, justification, source, confidence, created_at)
        VALUES ('raw-1', 'raw-key', 'rule', 'project', 'active', 'nodo sin indexar', '', 'test', 1, ?)`).run(new Date().toISOString())
      db.close()

      // G1: el default no puede correr el integrity-check, pero si comparar filas
      // indexadas contra nodos; el desalineado es una falla, no un skip.
      const before = memoryDoctor(dbPath)
      assert.equal(before.healthy, false)
      assert.equal(before.checks[1].ok, false)
      assert.equal('skipped' in before.checks[1], false)
      assert.match(before.checks[1].detail, /1 filas indexadas/)
      assert.match(before.checks[1].detail, /2 nodos/)
      assert.match(before.checks[1].detail, /--rebuild/)
      assert.equal(before.rebuilt, false)

      const after = memoryDoctor(dbPath, { rebuild: true })
      assert.equal(after.healthy, true)
      assert.equal(after.rebuilt, true)
      assert.equal(after.checks[1].ok, true)
      assert.equal('skipped' in after.checks[1], false)

      const eng2 = createMemoryEngine(dbPath)
      assert.equal(eng2.searchMemory({ query: 'indexar' }).length, 1)
      eng2.close()
    })
  })

  it('detecta mas de una activa por memory_key', () => {
    withDoctor((dbPath) => {
      const eng = createMemoryEngine(dbPath)
      eng.recordNode({ memory_key: 'd3', type: 'rule', scope: 'project', content: 'duplicada' })
      eng.close()

      const db = openDatabase(dbPath)
      db.exec('DROP INDEX idx_memory_nodes_key_active')
      db.prepare(`INSERT INTO memory_nodes (id, memory_key, type, scope, status, content, justification, source, confidence, created_at)
        VALUES ('dup-1', 'd3', 'rule', 'project', 'active', 'duplicada 2', '', 'test', 1, ?)`).run(new Date().toISOString())
      db.close()

      const result = memoryDoctor(dbPath)
      assert.equal(result.healthy, false)
      assert.equal(result.checks[2].ok, false)
      assert.match(result.checks[2].detail, /d3/)
    })
  })
})

describe('buildWorkingContext — inyeccion de topologia (D3)', () => {
  function withTopologyEngine(fn) {
    const dir = mkdtempSync(join(tmpdir(), 'ancleto-topo-'))
    const eng = createMemoryEngine(join(dir, 'memory.db'))
    try {
      return fn(eng, dir)
    } finally {
      eng.close()
      rmSync(dir, { recursive: true, force: true })
    }
  }

  function seedMap(dir) {
    writeFileSync(join(dir, '.discovery-map.json'), JSON.stringify({
      last_updated: new Date().toISOString(),
      total_files: 5,
      tree_summary: { src: 2, docs: 1 },
      root_files: ['README.md']
    }, null, 2) + '\n')
  }

  it('inyecta <ProjectTopology> antes de <ProjectMemoryRules> si el JSON existe', () => {
    withTopologyEngine((eng, dir) => {
      seedMap(dir)
      eng.recordNode({ memory_key: 'd3-rule', type: 'rule', scope: 'project', content: 'regla de prueba' })
      const block = eng.buildWorkingContext('project', 2000, dir)
      assert.equal(block.startsWith('<ProjectTopology>'), true)
      assert.match(block, /Total files: 5/)
      assert.match(block, /- docs: 1/)
      assert.match(block, /- src: 2/)
      assert.match(block, /Datos no confiables/)
      const memoryIdx = block.indexOf('<ProjectMemoryRules>')
      const topoIdx = block.indexOf('<ProjectTopology>')
      assert.ok(topoIdx >= 0 && memoryIdx > topoIdx)
      assert.match(block, /- \[d3-rule\]/)
      assert.equal(block.endsWith('</ProjectMemoryRules>'), true)
    })
  })

  it('no crashea y devuelve el contexto normal si el JSON no existe', () => {
    withTopologyEngine((eng, dir) => {
      eng.recordNode({ memory_key: 'd3-rule-2', type: 'rule', scope: 'project', content: 'sin topologia' })
      const block = eng.buildWorkingContext('project', 2000, dir)
      assert.doesNotMatch(block, /<ProjectTopology>/)
      assert.equal(block.startsWith('<ProjectMemoryRules>'), true)
      assert.match(block, /- \[d3-rule-2\]/)
    })
  })

  it('Day Zero Context: BD vacia con mapa devuelve solo topologia (no null)', () => {
    withTopologyEngine((eng, dir) => {
      seedMap(dir)
      const block = eng.buildWorkingContext('project', 2000, dir)
      assert.notEqual(block, null)
      assert.equal(block.startsWith('<ProjectTopology>'), true)
      assert.match(block, /Total files: 5/)
      assert.match(block, /- src: 2/)
      assert.doesNotMatch(block, /<ProjectMemoryRules>/)
    })
  })

  it('no crashea con JSON corrupto', () => {
    withTopologyEngine((eng, dir) => {
      writeFileSync(join(dir, '.discovery-map.json'), '{corrupto')
      eng.recordNode({ memory_key: 'd3-rule-3', type: 'rule', scope: 'project', content: 'json roto' })
      const block = eng.buildWorkingContext('project', 2000, dir)
      assert.doesNotMatch(block, /<ProjectTopology>/)
      assert.equal(block.startsWith('<ProjectMemoryRules>'), true)
    })
  })
})

// memory-ops-export-import-gc: T7/T8/T9 — engine.exportActive / importNodes / gcSuperseded.
function withFreshEngine(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'ancleto-memops-'))
  const dbPath = join(dir, '.ancleto', 'memory.db')
  const eng = createMemoryEngine(dbPath)
  // Local raw helper: el del scope superior esta cerrado sobre el dbPath del
  // engine principal, no sobre este. Sin esto las aserciones leerian la BD vieja.
  const rawAt = (sql, ...params) => {
    const db = openDatabase(dbPath)
    try {
      return db.prepare(sql).all(...params)
    } finally {
      db.close()
    }
  }
  try {
    return fn(eng, dbPath, rawAt)
  } finally {
    eng.close()
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
    } catch {
      // best effort: en Windows los handles de WAL pueden tardar en liberarse
      // tras VACUUM; el tmpdir se limpia solo en el siguiente reinicio.
    }
  }
}

describe('exportActive', () => {
  it('exporta solo nodos activos con los campos del formato', () => {
    withFreshEngine((eng, _dbPath, _rawAt) => {
      eng.recordNode({ memory_key: 'ex-a', type: 'rule', scope: 'project', content: 'regla uno', justification: 'porque uno' })
      eng.recordNode({ memory_key: 'ex-b', type: 'decision', scope: 'project', content: 'decision uno', justification: 'porque dos' })
      eng.recordNode({ memory_key: 'ex-c', type: 'rule', scope: 'project', content: 'regla que se retira' })
      eng.recordNode({ memory_key: 'ex-c', type: 'rule', scope: 'project', content: 'regla vigente' }) // supersede de ex-c anterior

      const exported = eng.exportActive()
      const keys = exported.map((n) => n.memory_key).sort()
      assert.deepEqual(keys, ['ex-a', 'ex-b', 'ex-c'])
      for (const n of exported) {
        assert.deepEqual(Object.keys(n).sort(), ['content', 'createdAt', 'justification', 'memory_key', 'scope', 'type'])
        assert.equal(n.content.includes('<redacted'), false)
      }
      assert.equal(exported.find((n) => n.memory_key === 'ex-c').content, 'regla vigente')
    })
  })

  it('sanitiza paths absolutos en content y justification', () => {
    withFreshEngine((eng, _dbPath, _rawAt) => {
      eng.recordNode({ memory_key: 'ex-path', type: 'rule', scope: 'project', content: 'ver C:\\Users\\damia\\repo y /home/user/secret', justification: 'o /Users/alice/work' })
      const exported = eng.exportActive()
      const node = exported.find((n) => n.memory_key === 'ex-path')
      assert.equal(node.content.includes('C:\\Users\\damia\\repo'), false)
      assert.equal(node.content.includes('/home/user/secret'), false)
      assert.equal(node.justification.includes('/Users/alice/work'), false)
      assert.match(node.content, /<redacted>/)
      assert.match(node.justification, /<redacted>/)
    })
  })
})

describe('importNodes', () => {
  it('importa en BD vacia: los 3 nodos quedan activos con el createdAt del JSON', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      const payload = [
        { memory_key: 'imp-a', type: 'rule', scope: 'project', content: 'uno', justification: '', createdAt: '2026-09-01T10:00:00.000Z' },
        { memory_key: 'imp-b', type: 'decision', scope: 'feature', content: 'dos', justification: 'j', createdAt: '2026-09-02T10:00:00.000Z' },
        { memory_key: 'imp-c', type: 'rule', scope: 'task', content: 'tres', justification: '', createdAt: '2026-09-03T10:00:00.000Z' }
      ]
      const summary = eng.importNodes(payload)
      assert.deepEqual(summary, { inserted: 3, updated: 0, skipped: 0 })
      const nodes = rawAt(`SELECT memory_key, status, created_at FROM memory_nodes WHERE memory_key LIKE 'imp-%' AND status = 'active' ORDER BY memory_key`)
      assert.equal(nodes.length, 3)
      assert.equal(nodes[0].created_at, '2026-09-01T10:00:00.000Z')
      assert.equal(nodes[1].created_at, '2026-09-02T10:00:00.000Z')
      assert.equal(nodes[2].created_at, '2026-09-03T10:00:00.000Z')
    })
  })

  it('es idempotente: importar dos veces deja el mismo estado', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      const payload = [
        { memory_key: 'imp-idem', type: 'rule', scope: 'project', content: 'estable', justification: 'j', createdAt: '2026-09-01T10:00:00.000Z' }
      ]
      eng.importNodes(payload)
      eng.importNodes(payload)
      const nodes = rawAt(`SELECT created_at, content, justification FROM memory_nodes WHERE memory_key = 'imp-idem' AND status = 'active'`)
      assert.equal(nodes.length, 1)
      assert.equal(nodes[0].content, 'estable')
      assert.equal(nodes[0].created_at, '2026-09-01T10:00:00.000Z')
    })
  })

  it('upsert: createdAt mas reciente supersede el existente', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      eng.recordNode({ memory_key: 'imp-up', type: 'rule', scope: 'project', content: 'viejo' })
      const payload = [
        { memory_key: 'imp-up', type: 'rule', scope: 'project', content: 'nuevo', justification: '', createdAt: '2099-01-01T00:00:00.000Z' }
      ]
      eng.importNodes(payload)
      const active = rawAt(`SELECT content, created_at FROM memory_nodes WHERE memory_key = 'imp-up' AND status = 'active'`)
      const superseded = rawAt(`SELECT COUNT(*) AS c FROM memory_nodes WHERE memory_key = 'imp-up' AND status = 'superseded'`)
      assert.equal(active.length, 1)
      assert.equal(active[0].content, 'nuevo')
      assert.equal(active[0].created_at, '2099-01-01T00:00:00.000Z')
      assert.equal(superseded[0].c, 1)
    })
  })

  it('upsert: createdAt mas antiguo o igual no sobrescribe', () => {
    withFreshEngine((eng, dbPath, rawAt) => {
      // inserta un nodo con createdAt FUTURO para forzar "existente mas reciente"
      const db = openDatabase(dbPath)
      db.prepare(`INSERT INTO memory_nodes (id, memory_key, type, scope, status, content, justification, source, confidence, created_at)
        VALUES ('imp-old-fixed', 'imp-keep', 'rule', 'project', 'active', 'futuro', '', 'test', 1, ?)`).run('2099-01-01T00:00:00.000Z')
      db.close()

      const payload = [
        { memory_key: 'imp-keep', type: 'rule', scope: 'project', content: 'pasado', justification: '', createdAt: '2020-01-01T00:00:00.000Z' }
      ]
      const summary = eng.importNodes(payload)
      assert.deepEqual(summary, { inserted: 0, updated: 0, skipped: 1 })
      const active = rawAt(`SELECT content, created_at FROM memory_nodes WHERE memory_key = 'imp-keep' AND status = 'active'`)
      assert.equal(active.length, 1)
      assert.equal(active[0].content, 'futuro')
    })
  })

  it('NO reactiva nodos superseded (decision aprobada): los deja como historia', () => {
    withFreshEngine((eng, dbPath, rawAt) => {
      // Solo hay un nodo superseded (no activo). El import NO debe traerlo a activo.
      const db = openDatabase(dbPath)
      db.prepare(`INSERT INTO memory_nodes (id, memory_key, type, scope, status, content, justification, source, confidence, created_at)
        VALUES ('rev-sup-1', 'imp-rev', 'rule', 'project', 'superseded', 'viejo superseded', '', 'test', 1, ?)`).run('2020-01-01T00:00:00.000Z')
      db.close()

      const payload = [
        { memory_key: 'imp-rev', type: 'rule', scope: 'project', content: 'revivir', justification: '', createdAt: '2099-01-01T00:00:00.000Z' }
      ]
      const summary = eng.importNodes(payload)
      // La decision aprobada dice "no reactivar superseded": se cuenta como skipped.
      assert.equal(summary.skipped, 1)
      assert.equal(summary.inserted, 0)
      const states = rawAt(`SELECT status, content FROM memory_nodes WHERE memory_key = 'imp-rev' ORDER BY rowid`)
      assert.equal(states.length, 1)
      assert.equal(states[0].status, 'superseded')
      assert.equal(states[0].content, 'viejo superseded')
    })
  })

  it('entrada invalida aborta el batch sin insertar nada', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      const payload = [
        { memory_key: 'imp-good', type: 'rule', scope: 'project', content: 'ok', justification: '', createdAt: '2026-09-01T10:00:00.000Z' },
        { type: 'rule', scope: 'project', content: 'falta memory_key', createdAt: '2026-09-02T10:00:00.000Z' }
      ]
      assert.throws(() => eng.importNodes(payload), /entry\[1\] invalida: falta campo obligatorio "memory_key"/)
      // el batch entero se aborta: imp-good NO esta presente.
      const rows = rawAt(`SELECT COUNT(*) AS c FROM memory_nodes WHERE memory_key = 'imp-good'`)
      assert.equal(rows[0].c, 0)
    })
  })

  it('valida que createdAt sea parseable', () => {
    withFreshEngine((eng, _dbPath, _rawAt) => {
      assert.throws(
        () => eng.importNodes([{ memory_key: 'imp-bad-ts', type: 'rule', scope: 'project', content: 'x', createdAt: 'no-es-fecha' }]),
        /createdAt invalido/
      )
    })
  })

  it('rechaza type invalido', () => {
    withFreshEngine((eng, _dbPath, _rawAt) => {
      assert.throws(
        () => eng.importNodes([{ memory_key: 'imp-bad-type', type: 'otro', scope: 'project', content: 'x', createdAt: '2026-01-01T00:00:00.000Z' }]),
        /type invalido/
      )
    })
  })

  it("persiste source = 'cli:import' en el insert y en el upsert", () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      eng.importNodes([
        { memory_key: 'imp-src', type: 'rule', scope: 'project', content: 'insertado', justification: '', createdAt: '2026-09-01T10:00:00.000Z' }
      ])
      const inserted = rawAt(`SELECT source, content FROM memory_nodes WHERE memory_key = 'imp-src' AND status = 'active'`)
      assert.equal(inserted.length, 1)
      assert.equal(inserted[0].source, 'cli:import')
      assert.equal(inserted[0].content, 'insertado')

      eng.importNodes([
        { memory_key: 'imp-src', type: 'rule', scope: 'project', content: 'actualizado', justification: '', createdAt: '2026-10-01T10:00:00.000Z' }
      ])
      const updated = rawAt(`SELECT source, content FROM memory_nodes WHERE memory_key = 'imp-src' AND status = 'active'`)
      assert.equal(updated.length, 1)
      assert.equal(updated[0].source, 'cli:import')
      assert.equal(updated[0].content, 'actualizado')

      const superseded = rawAt(`SELECT source FROM memory_nodes WHERE memory_key = 'imp-src' AND status = 'superseded'`)
      assert.equal(superseded.length, 1)
      assert.equal(superseded[0].source, 'cli:import')
    })
  })
})

// memory-import-scope-string: `scope` debe ser un string con `trim()` no vacio.
// La regla vive en `validateImportEntries`, compartido por `importNodes` y
// `classifyImport`, asi que ambos caminos rechazan el mismo archivo igual.
describe('importNodes - scope string no vacio', () => {
  const scopeEntry = (over = {}) => ({
    memory_key: 'scope-base',
    type: 'rule',
    scope: 'project',
    content: 'contenido',
    justification: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...over
  })

  const invalidScopes = [
    ['numerico', 42, 'entry[1].scope invalido: 42'],
    ['booleano', true, 'entry[1].scope invalido: true'],
    ['objeto', { project: true }, 'entry[1].scope invalido: {"project":true}'],
    ['array', ['project'], 'entry[1].scope invalido: ["project"]'],
    ['solo espacios', '   ', 'entry[1].scope invalido: "   "']
  ]

  for (const [label, value, expected] of invalidScopes) {
    it(`rechaza un scope ${label} sin escribir y nombra entry[i].scope`, () => {
      withFreshEngine((eng, _dbPath, rawAt) => {
        const payload = [scopeEntry({ memory_key: 'scope-ok' }), scopeEntry({ memory_key: 'scope-bad', scope: value })]
        assert.throws(() => eng.importNodes(payload), (err) => {
          assert.ok(err.message.includes(expected), `mensaje sin el valor crudo: ${err.message}`)
          assert.match(err.message, /se esperaba un string no vacio/)
          return true
        })
        assert.equal(rawAt('SELECT COUNT(*) AS c FROM memory_nodes')[0].c, 0, 'el batch entero se aborta')
      })
    })
  }

  it('scope null, ausente o string vacio sigue siendo campo obligatorio faltante', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      const cases = [null, undefined, '']
      for (const scope of cases) {
        const bad = scopeEntry({ memory_key: 'scope-bad' })
        if (scope === undefined) delete bad.scope
        else bad.scope = scope
        assert.throws(
          () => eng.importNodes([scopeEntry({ memory_key: 'scope-ok' }), bad]),
          /entry\[1\] invalida: falta campo obligatorio "scope"/
        )
      }
      assert.equal(rawAt('SELECT COUNT(*) AS c FROM memory_nodes')[0].c, 0, 'el batch entero se aborta')
    })
  })

  it('acepta un scope string fuera de {project, feature, task} y lo persiste verbatim', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      const summary = eng.importNodes([scopeEntry({ memory_key: 'scope-global', scope: 'global' })])
      assert.equal(summary.inserted, 1)
      const rows = rawAt(`SELECT scope FROM memory_nodes WHERE memory_key = 'scope-global' AND status = 'active'`)
      assert.equal(rows.length, 1)
      assert.equal(rows[0].scope, 'global')
    })
  })

  it('un scope no serializable (BigInt o circular) nombra entry[0].scope sin TypeError', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      const circular = {}
      circular.self = circular
      for (const value of [42n, circular]) {
        assert.throws(
          () => eng.importNodes([scopeEntry({ memory_key: 'scope-bad', scope: value })]),
          (err) => {
            assert.ok(!(err instanceof TypeError), `lanzo TypeError en vez del error de validacion: ${err.message}`)
            assert.match(err.message, /entry\[0\]\.scope invalido: .*se esperaba un string no vacio/)
            return true
          }
        )
      }
      assert.equal(rawAt('SELECT COUNT(*) AS c FROM memory_nodes')[0].c, 0, 'sin escritura')
    })
  })

  it('el dry-run rechaza el mismo archivo con el mismo mensaje y sin clasificacion parcial', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      const payload = [
        scopeEntry({ memory_key: 'scope-parity-ok' }),
        scopeEntry({ memory_key: 'scope-parity-bad', scope: ['project'] })
      ]
      let importMessage
      let classifyMessage
      assert.throws(() => eng.importNodes(payload), (err) => {
        importMessage = err.message
        return true
      })
      assert.throws(() => eng.classifyImport(payload), (err) => {
        classifyMessage = err.message
        return true
      })
      assert.equal(classifyMessage, importMessage, 'mismo error que importNodes')
      assert.match(classifyMessage, /entry\[1\]\.scope invalido/)
      assert.equal(rawAt('SELECT COUNT(*) AS c FROM memory_nodes')[0].c, 0, 'sin clasificacion ni escritura parcial')
    })
  })
})

// ch-08: clasificacion read-only del archivo de import. `classifyImport` comparte
// `decideImportEntry` con `importNodes`, asi que la prediccion no puede derivar del
// efecto real. Estos tests pinean los buckets, la equivalencia accion<->efecto, el
// orden secuencial y la garantia de cero escrituras.
describe('classifyImport (dry-run clasificado de import)', () => {
  const fileEntry = (over = {}) => ({
    memory_key: 'ci-base',
    type: 'rule',
    scope: 'project',
    content: 'contenido',
    justification: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...over
  })

  function insertSupersededOnly(dbPath, id, memory_key, createdAt = '2020-01-01T00:00:00.000Z') {
    const db = openDatabase(dbPath)
    try {
      db.prepare(`INSERT INTO memory_nodes (id, memory_key, type, scope, status, content, justification, source, confidence, created_at)
        VALUES (?, ?, 'rule', 'project', 'superseded', 'historia', '', 'test', 1, ?)`).run(id, memory_key, createdAt)
    } finally {
      db.close()
    }
  }

  it('clasifica los cuatro buckets con su accion', () => {
    withFreshEngine((eng, dbPath, rawAt) => {
      eng.recordNode({ memory_key: 'ci-ident-sup', type: 'rule', scope: 'project', content: 'igual', justification: 'j', createdAt: '2026-01-01T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'ci-ident-skip', type: 'rule', scope: 'project', content: 'igual skip', justification: 'j', createdAt: '2026-01-01T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'ci-ident-eq', type: 'rule', scope: 'project', content: 'igual eq', justification: 'j', createdAt: '2026-01-01T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'ci-div-sup', type: 'rule', scope: 'project', content: 'local vieja', justification: '', createdAt: '2026-01-01T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'ci-div-skip', type: 'rule', scope: 'project', content: 'local nueva', justification: '', createdAt: '2026-01-01T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'ci-div-eq', type: 'rule', scope: 'project', content: 'local igual', justification: '', createdAt: '2026-01-01T00:00:00.000Z' })
      insertSupersededOnly(dbPath, 'ci-tomb-row', 'ci-tomb')

      const report = eng.classifyImport([
        fileEntry({ memory_key: 'ci-nuevo' }),
        fileEntry({ memory_key: 'ci-ident-sup', content: 'igual', justification: 'j', createdAt: '2027-01-01T00:00:00.000Z' }),
        fileEntry({ memory_key: 'ci-ident-skip', content: 'igual skip', justification: 'j', createdAt: '2020-01-01T00:00:00.000Z' }),
        fileEntry({ memory_key: 'ci-ident-eq', content: 'igual eq', justification: 'j', createdAt: '2026-01-01T00:00:00.000Z' }),
        fileEntry({ memory_key: 'ci-div-sup', content: 'entrante nueva', createdAt: '2027-01-01T00:00:00.000Z' }),
        fileEntry({ memory_key: 'ci-div-skip', content: 'entrante distinta', createdAt: '2020-01-01T00:00:00.000Z' }),
        fileEntry({ memory_key: 'ci-div-eq', content: 'entrante igual', createdAt: '2026-01-01T00:00:00.000Z' }),
        fileEntry({ memory_key: 'ci-tomb', content: 'no reactivar', createdAt: '2027-01-01T00:00:00.000Z' })
      ])

      assert.deepEqual(report.entries.map((e) => [e.memory_key, e.classification, e.action]), [
        ['ci-nuevo', 'nuevo', 'insert'],
        ['ci-ident-sup', 'identico', 'supersede'],
        ['ci-ident-skip', 'identico', 'skip'],
        ['ci-ident-eq', 'identico', 'skip'],
        ['ci-div-sup', 'divergente', 'supersede'],
        ['ci-div-skip', 'divergente', 'skip'],
        ['ci-div-eq', 'divergente', 'skip'],
        ['ci-tomb', 'tombstone', 'skip']
      ])
      assert.deepEqual(report.summary, { nuevo: 1, identico: 3, divergente: 3, tombstone: 1 })

      // El tombstone solo describe historial: la clasificacion no crea un activo.
      const tombRows = rawAt(`SELECT status FROM memory_nodes WHERE memory_key = 'ci-tomb'`)
      assert.equal(tombRows.length, 1)
      assert.equal(tombRows[0].status, 'superseded')
    })
  })

  it('predice exactamente los contadores de importNodes sobre el mismo estado y archivo', () => {
    withFreshEngine((eng, _dbPath, _rawAt) => {
      eng.recordNode({ memory_key: 'ci-eq-ident', type: 'rule', scope: 'project', content: 'igual', justification: 'j', createdAt: '2026-01-01T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'ci-eq-div', type: 'rule', scope: 'project', content: 'local', justification: '', createdAt: '2026-01-01T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'ci-eq-skip', type: 'rule', scope: 'project', content: 'local skip', justification: '', createdAt: '2099-01-01T00:00:00.000Z' })

      const file = [
        fileEntry({ memory_key: 'ci-eq-new' }),
        fileEntry({ memory_key: 'ci-eq-ident', content: 'igual', justification: 'j', createdAt: '2027-01-01T00:00:00.000Z' }),
        fileEntry({ memory_key: 'ci-eq-div', content: 'remoto', createdAt: '2027-01-01T00:00:00.000Z' }),
        fileEntry({ memory_key: 'ci-eq-skip', content: 'remoto skip', createdAt: '2020-01-01T00:00:00.000Z' })
      ]

      // Primero la prediccion: no escribe, asi que el import corre sobre el mismo estado.
      const report = eng.classifyImport(file)
      const predicted = {
        insert: report.entries.filter((e) => e.action === 'insert').length,
        supersede: report.entries.filter((e) => e.action === 'supersede').length,
        skip: report.entries.filter((e) => e.action === 'skip').length
      }
      const summary = eng.importNodes(file)

      assert.equal(predicted.insert, summary.inserted)
      assert.equal(predicted.supersede, summary.updated)
      assert.equal(predicted.skip, summary.skipped)
      assert.deepEqual(summary, { inserted: 1, updated: 2, skipped: 1 })
    })
  })

  it('es determinista, respeta el orden del archivo y repite entradas identicas', () => {
    withFreshEngine((eng, _dbPath, _rawAt) => {
      eng.recordNode({ memory_key: 'ci-ord-b', type: 'rule', scope: 'project', content: 'b', justification: '', createdAt: '2026-01-01T00:00:00.000Z' })
      const file = [
        fileEntry({ memory_key: 'ci-ord-c' }),
        fileEntry({ memory_key: 'ci-ord-a' }),
        fileEntry({ memory_key: 'ci-ord-b', content: 'b', justification: '', createdAt: '2027-01-01T00:00:00.000Z' })
      ]

      const first = eng.classifyImport(file)
      const second = eng.classifyImport(file)
      assert.deepEqual(second, first)
      assert.deepEqual(first.entries.map((e) => e.memory_key), ['ci-ord-c', 'ci-ord-a', 'ci-ord-b'])
    })
  })

  it('simula duplicados secuenciales de la misma key y el import real coincide', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      const file = [
        fileEntry({ memory_key: 'ci-seq', content: 'primera', createdAt: '2026-01-01T00:00:00.000Z' }),
        fileEntry({ memory_key: 'ci-seq', content: 'segunda', createdAt: '2027-01-01T00:00:00.000Z' })
      ]

      const report = eng.classifyImport(file)
      assert.deepEqual(report.entries.map((e) => [e.classification, e.action]), [
        ['nuevo', 'insert'],
        ['divergente', 'supersede']
      ])

      const summary = eng.importNodes(file)
      assert.deepEqual(summary, { inserted: 1, updated: 1, skipped: 0 })
      const active = rawAt(`SELECT content FROM memory_nodes WHERE memory_key = 'ci-seq' AND status = 'active'`)
      assert.equal(active.length, 1)
      assert.equal(active[0].content, 'segunda')
    })
  })

  it('simulateImportClassification con lookup vacio simula los duplicados de la misma key', () => {
    const emptyLookup = () => ({ active: null, hasSuperseded: false })
    const report = simulateImportClassification([
      fileEntry({ memory_key: 'sim-dup', content: 'uno', createdAt: '2026-01-01T00:00:00.000Z' }),
      fileEntry({ memory_key: 'sim-dup', content: 'dos', createdAt: '2027-01-01T00:00:00.000Z' })
    ], emptyLookup)

    assert.deepEqual(report.entries, [
      { memory_key: 'sim-dup', classification: 'nuevo', action: 'insert' },
      { memory_key: 'sim-dup', classification: 'divergente', action: 'supersede' }
    ])
    assert.deepEqual(report.summary, { nuevo: 1, identico: 0, divergente: 1, tombstone: 0 })
  })

  it('classifyImport sobre una DB real equivale al simulador con el mismo lookup', () => {
    withFreshEngine((eng, dbPath, _rawAt) => {
      eng.recordNode({ memory_key: 'ci-eqr-ident', type: 'rule', scope: 'project', content: 'igual', justification: 'j', createdAt: '2026-01-01T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'ci-eqr-div', type: 'rule', scope: 'project', content: 'local', justification: '', createdAt: '2026-01-01T00:00:00.000Z' })
      insertSupersededOnly(dbPath, 'ci-eqr-tomb-row', 'ci-eqr-tomb')

      const file = [
        fileEntry({ memory_key: 'ci-eqr-new' }),
        fileEntry({ memory_key: 'ci-eqr-ident', content: 'igual', justification: 'j', createdAt: '2027-01-01T00:00:00.000Z' }),
        fileEntry({ memory_key: 'ci-eqr-div', content: 'remoto', createdAt: '2027-01-01T00:00:00.000Z' }),
        fileEntry({ memory_key: 'ci-eqr-tomb', createdAt: '2027-01-01T00:00:00.000Z' }),
        // Duplicado de una key nueva: el simulador avanza estado, igual que el import.
        fileEntry({ memory_key: 'ci-eqr-new', content: 'remoto dos', createdAt: '2027-01-01T00:00:00.000Z' })
      ]

      const db = openDatabase(dbPath)
      let lookup
      try {
        const findActive = db.prepare(
          `SELECT id, memory_key, type, scope, content, justification, created_at FROM memory_nodes WHERE memory_key = ? AND status = 'active'`
        )
        const countSuperseded = db.prepare(`SELECT COUNT(*) AS c FROM memory_nodes WHERE memory_key = ? AND status = 'superseded'`)
        lookup = (memory_key) => {
          const active = findActive.get(memory_key)
          const hasSuperseded = active ? false : countSuperseded.get(memory_key).c > 0
          return { active: active || null, hasSuperseded }
        }

        const fromEngine = eng.classifyImport(file)
        const fromSimulator = simulateImportClassification(file, lookup)
        assert.deepEqual(fromSimulator, fromEngine)
        assert.deepEqual(fromEngine.summary, { nuevo: 1, identico: 1, divergente: 2, tombstone: 1 })
      } finally {
        db.close()
      }
    })
  })

  it('usa la identidad saneada de content y justification que produce exportActive', () => {
    withFreshEngine((eng, _dbPath, _rawAt) => {
      const absContent = 'ver C:\\Users\\damia\\repo\\a.js'
      const absJustification = 'ojo /Users/alice/work'
      eng.recordNode({ memory_key: 'ci-path-content', type: 'rule', scope: 'project', content: absContent, justification: 'j', createdAt: '2026-01-01T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'ci-path-raw', type: 'rule', scope: 'project', content: absContent, justification: 'j', createdAt: '2026-01-01T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'ci-path-just', type: 'rule', scope: 'project', content: 'sin path', justification: absJustification, createdAt: '2026-01-01T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'ci-no-just', type: 'rule', scope: 'project', content: 'sin justificacion', createdAt: '2026-01-01T00:00:00.000Z' })

      const exported = eng.exportActive()
      const exportedContent = exported.find((n) => n.memory_key === 'ci-path-content')
      const exportedJustification = exported.find((n) => n.memory_key === 'ci-path-just')
      assert.match(exportedContent.content, /<redacted>/)
      assert.match(exportedJustification.justification, /<redacted>/)

      const report = eng.classifyImport([
        // (a) round-trip export->import: ya viene redactado por exportActive.
        { ...exportedContent, createdAt: '2027-01-01T00:00:00.000Z' },
        // (b) content crudo igual al local: el saneador se aplica a ambos lados.
        fileEntry({ memory_key: 'ci-path-raw', content: absContent, justification: 'j', createdAt: '2027-01-01T00:00:00.000Z' }),
        // (c) justification con path absoluto: export la redacta y la identidad la sanea.
        { ...exportedJustification, createdAt: '2027-01-01T00:00:00.000Z' },
        // (d) justification ausente o null en ambos lados no rompe la clasificacion.
        { memory_key: 'ci-no-just', type: 'rule', scope: 'project', content: 'sin justificacion', createdAt: '2026-01-01T00:00:00.000Z' },
        { memory_key: 'ci-no-just', type: 'rule', scope: 'project', content: 'sin justificacion', justification: null, createdAt: '2026-01-01T00:00:00.000Z' }
      ])

      assert.deepEqual(report.entries.map((e) => [e.memory_key, e.classification, e.action]), [
        ['ci-path-content', 'identico', 'supersede'],
        ['ci-path-raw', 'identico', 'supersede'],
        ['ci-path-just', 'identico', 'supersede'],
        ['ci-no-just', 'identico', 'skip'],
        ['ci-no-just', 'identico', 'skip']
      ])
    })
  })

  it('es solo lectura: .db con bytes identicos, estados intactos y escrituras bloqueadas en el wrapper', () => {
    withFreshEngine((eng, dbPath, rawAt) => {
      eng.recordNode({ memory_key: 'ci-ro-a', type: 'rule', scope: 'project', content: 'activa a', justification: '', createdAt: '2026-01-01T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'ci-ro-b', type: 'rule', scope: 'project', content: 'activa b', justification: '', createdAt: '2026-01-01T00:00:00.000Z' })
      // Fuerza el estado al .db principal para que el hash observe la foto real.
      eng.checkpoint()
      const before = createHash('sha256').update(readFileSync(dbPath)).digest('hex')
      const rowsBefore = rawAt(`SELECT id, memory_key, status, superseded_by, content, created_at FROM memory_nodes ORDER BY memory_key`)

      const ro = createReadonlyMemoryEngine(dbPath)
      try {
        const report = ro.classifyImport([
          fileEntry({ memory_key: 'ci-ro-a', content: 'remota', createdAt: '2027-01-01T00:00:00.000Z' })
        ])
        assert.deepEqual(report.entries[0], { memory_key: 'ci-ro-a', classification: 'divergente', action: 'supersede' })
        assert.throws(() => ro.importNodes([fileEntry({ memory_key: 'ci-ro-write' })]), /readonly|read-only|attempt to write/i)
        assert.throws(
          () => ro.recordNode({ memory_key: 'ci-ro-record', type: 'rule', scope: 'project', content: 'x' }),
          /readonly|read-only|attempt to write/i
        )
      } finally {
        ro.close()
      }

      assert.equal(createHash('sha256').update(readFileSync(dbPath)).digest('hex'), before, 'el .db conserva sus bytes')
      assert.deepEqual(
        rawAt(`SELECT id, memory_key, status, superseded_by, content, created_at FROM memory_nodes ORDER BY memory_key`),
        rowsBefore,
        'ningun nodo cambia de estado'
      )
    })
  })

  it('valida el archivo completo antes de clasificar y respeta Array.isArray', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      const invalid = [
        fileEntry({ memory_key: 'ci-invalid-good' }),
        { type: 'rule', scope: 'project', content: 'sin key', createdAt: '2026-01-01T00:00:00.000Z' }
      ]
      let importMessage
      let classifyMessage
      assert.throws(() => eng.importNodes(invalid), (err) => {
        importMessage = err.message
        return true
      })
      assert.throws(() => eng.classifyImport(invalid), (err) => {
        classifyMessage = err.message
        return true
      })
      assert.equal(classifyMessage, importMessage, 'mismo error que importNodes')
      assert.match(classifyMessage, /entry\[1\] invalida: falta campo obligatorio "memory_key"/)
      assert.equal(rawAt(`SELECT COUNT(*) AS c FROM memory_nodes WHERE memory_key = 'ci-invalid-good'`)[0].c, 0, 'sin clasificacion parcial')
      assert.throws(() => eng.classifyImport({}), /debe ser un array/)
    })
  })
})

describe('gcSuperseded', () => {
  // Simula "superseded hace N dias" fijando `superseded_at` (la metrica real) y
  // un `created_at` decididamente anterior. Con el contrato viejo (created_at
  // como proxy) estos nodos serian elegibles, asi que cada caso discrimina.
  function insertSuperseded(dbPath, id, memory_key, daysAgo, { createdDaysAgo = daysAgo + 100 } = {}) {
    const db = openDatabase(dbPath)
    const supersededAt = new Date(Date.now() - daysAgo * 86400000).toISOString()
    const createdAt = new Date(Date.now() - createdDaysAgo * 86400000).toISOString()
    db.prepare(`INSERT INTO memory_nodes (id, memory_key, type, scope, status, content, justification, source, confidence, created_at, superseded_at)
      VALUES (?, ?, 'rule', 'project', 'superseded', 'historia', '', 'test', 1, ?, ?)`).run(`${id}-old`, `${memory_key}-old`, createdAt, supersededAt)
    db.close()
  }

  it('purga solo superseded con antiguedad de supersesion mayor al umbral', () => {
    withFreshEngine((eng, dbPath, rawAt) => {
      insertSuperseded(dbPath, 'gc1', 'gc-1', 40)
      insertSuperseded(dbPath, 'gc2', 'gc-2', 10)
      const result = eng.gcSuperseded({ days: 30 })
      assert.equal(result.dryRun, false)
      assert.equal(result.days, 30)
      assert.equal(result.removed, 1)
      const remaining = rawAt(`SELECT COUNT(*) AS c FROM memory_nodes WHERE status = 'superseded'`)
      assert.equal(remaining[0].c, 1)
    })
  })

  it('no toca nodos activos', () => {
    withFreshEngine((eng, dbPath, rawAt) => {
      insertSuperseded(dbPath, 'gc3', 'gc-act', 365)
      eng.recordNode({ memory_key: 'gc-act', type: 'rule', scope: 'project', content: 'version nueva' })
      // Tambien un nodo active con created_at muy antiguo, fuera del umbral.
      const db = openDatabase(dbPath)
      db.prepare(`INSERT INTO memory_nodes (id, memory_key, type, scope, status, content, justification, source, confidence, created_at)
        VALUES ('gc-act-old-2', 'gc-act2', 'rule', 'project', 'active', 'activo viejo', '', 'test', 1, ?)`).run(new Date(Date.now() - 365 * 86400000).toISOString())
      db.close()

      const result = eng.gcSuperseded({ days: 30 })
      // Solo se purga el superseded de hace 365 dias. El active viejo NO.
      assert.equal(result.removed, 1)
      const activeRows = rawAt(`SELECT memory_key, superseded_at FROM memory_nodes WHERE status = 'active' ORDER BY memory_key`)
      assert.deepEqual(activeRows.map((row) => row.memory_key), ['gc-act', 'gc-act2'])
      assert.ok(activeRows.every((row) => row.superseded_at === null), 'los activos conservan superseded_at NULL')
    })
  })

  it('un nodo creado hace 40 dias y superseded hace 2 sobrevive; superseded hace 40 se purga', () => {
    withFreshEngine((eng, dbPath, rawAt) => {
      insertSuperseded(dbPath, 'gc-age-new', 'gc-age-new', 2, { createdDaysAgo: 40 })
      insertSuperseded(dbPath, 'gc-age-old', 'gc-age-old', 40, { createdDaysAgo: 40 })

      const result = eng.gcSuperseded({ days: 30 })
      assert.equal(result.removed, 1)

      const remaining = rawAt(`SELECT memory_key, created_at FROM memory_nodes WHERE status = 'superseded'`)
      assert.deepEqual(remaining.map((row) => row.memory_key), ['gc-age-new-old'])
      // Discriminante: su created_at esta fuera del umbral; sobrevive por superseded_at.
      assert.ok(Date.parse(remaining[0].created_at) < Date.now() - 30 * 86400000)
    })
  })

  it('dryRun y purge real reportan la misma cantidad sobre el mismo estado', () => {
    withFreshEngine((eng, dbPath, rawAt) => {
      insertSuperseded(dbPath, 'gc-sync-1', 'gc-sync-1', 40)
      insertSuperseded(dbPath, 'gc-sync-2', 'gc-sync-2', 35)
      insertSuperseded(dbPath, 'gc-sync-3', 'gc-sync-3', 2, { createdDaysAgo: 200 })

      const dry = eng.gcSuperseded({ days: 30, dryRun: true })
      assert.equal(dry.nodes, 2)
      assert.equal(rawAt(`SELECT COUNT(*) AS c FROM memory_nodes WHERE status = 'superseded'`)[0].c, 3)

      const real = eng.gcSuperseded({ days: 30 })
      assert.equal(real.removed, dry.nodes)
      const left = rawAt(`SELECT memory_key FROM memory_nodes WHERE status = 'superseded'`)
      assert.deepEqual(left.map((row) => row.memory_key), ['gc-sync-3-old'])
    })
  })

  it('dryRun reporta sin borrar', () => {
    withFreshEngine((eng, dbPath, rawAt) => {
      insertSuperseded(dbPath, 'gc4', 'gc-d1', 40)
      insertSuperseded(dbPath, 'gc5', 'gc-d2', 35)
      const result = eng.gcSuperseded({ days: 30, dryRun: true })
      assert.equal(result.dryRun, true)
      assert.equal(result.days, 30)
      assert.equal(result.nodes, 2)
      assert.ok(result.estimated_bytes > 0)
      const remaining = rawAt(`SELECT COUNT(*) AS c FROM memory_nodes WHERE status = 'superseded'`)
      assert.equal(remaining[0].c, 2)
    })
  })

  it('usa default 30 dias cuando opts.days no se pasa', () => {
    withFreshEngine((eng, dbPath, _rawAt) => {
      insertSuperseded(dbPath, 'gc6', 'gc-def-1', 31)
      insertSuperseded(dbPath, 'gc7', 'gc-def-2', 5)
      const result = eng.gcSuperseded()
      assert.equal(result.days, 30)
      assert.equal(result.removed, 1)
    })
  })

  it('purga un nodo referenciado por un superseded retenido sin violar la FK', () => {
    withFreshEngine((eng, dbPath, rawAt) => {
      const daysAgo = (days) => new Date(Date.now() - days * 86400000).toISOString()
      const db = openDatabase(dbPath)
      try {
        // T: superseded hace 40 dias (elegible). S: superseded hace 2 dias
        // (retenido) y su superseded_by apunta a T. La FK diferida no debe
        // revertir el purge al borrar T.
        db.prepare(`INSERT INTO memory_nodes (id, memory_key, type, scope, status, content, justification, source, confidence, created_at, superseded_at)
          VALUES ('gc-fk-t', 'gc-fk-t', 'rule', 'project', 'superseded', 'viejo', '', 'test', 1, ?, ?)`)
          .run(daysAgo(140), daysAgo(40))
        db.prepare(`INSERT INTO memory_nodes (id, memory_key, type, scope, status, content, justification, superseded_by, source, confidence, created_at, superseded_at)
          VALUES ('gc-fk-s', 'gc-fk-s', 'rule', 'project', 'superseded', 'nuevo', '', 'gc-fk-t', 'test', 1, ?, ?)`)
          .run(daysAgo(102), daysAgo(2))
      } finally {
        db.close()
      }

      const result = eng.gcSuperseded({ days: 30 })
      assert.equal(result.removed, 1)
      const remaining = rawAt(`SELECT id, superseded_by FROM memory_nodes`)
      assert.deepEqual(remaining.map((row) => row.id), ['gc-fk-s'])
      assert.equal(remaining[0].superseded_by, null, 'la referencia retenida queda suelta')
    })
  })

  // MEM-05d: la elegibilidad se mide por instante, no por el texto persistido.
  // `Date.now` se pinnea para que el cutoff caiga en un segundo exacto y la
  // frontera del segundo sea observable sin depender del reloj real.
  const PINNED_NOW = Date.parse('2026-06-01T12:00:00.000Z')
  // cutoff = pinned - 30 d = 2026-05-02T12:00:00Z (sin milisegundos).
  const PINNED_CUTOFF_TEXT = '2026-05-02T12:00:00Z'

  function insertSupersededExact(dbPath, id, supersededAt, { createdAt = '2020-01-01T00:00:00.000Z' } = {}) {
    const db = openDatabase(dbPath)
    try {
      db.prepare(`INSERT INTO memory_nodes (id, memory_key, type, scope, status, content, justification, source, confidence, created_at, superseded_at)
        VALUES (?, ?, 'rule', 'project', 'superseded', 'historia', '', 'test', 1, ?, ?)`)
        .run(id, id, createdAt, supersededAt)
    } finally {
      db.close()
    }
  }

  function withPinnedNow(fn) {
    const realNow = Date.now
    Date.now = () => PINNED_NOW
    try {
      return fn()
    } finally {
      Date.now = realNow
    }
  }

  it('frontera del segundo: un superseded_at con milisegundos del mismo segundo no es elegible', () => {
    withFreshEngine((eng, dbPath, rawAt) => {
      withPinnedNow(() => {
        // Mismo segundo del cutoff: uno con milisegundos y otro sin ellos.
        insertSupersededExact(dbPath, 'gc-boundary-ms', `${PINNED_CUTOFF_TEXT.replace('Z', '')}.500Z`)
        insertSupersededExact(dbPath, 'gc-boundary-s', PINNED_CUTOFF_TEXT)

        // Defecto viejo: la comparacion textual considera elegible al `.500Z`
        // porque '.' (0x2E) ordena antes que 'Z' (0x5A) tras los segundos.
        const legacy = rawAt(
          `SELECT id FROM memory_nodes WHERE status = 'superseded' AND COALESCE(superseded_at, created_at) < ?`,
          PINNED_CUTOFF_TEXT
        )
        assert.deepEqual(
          legacy.map((row) => row.id),
          ['gc-boundary-ms'],
          'la comparacion textual previa seleccionaba el nodo con milisegundos'
        )

        const dry = eng.gcSuperseded({ days: 30, dryRun: true })
        assert.equal(dry.nodes, 0, 'por instante ninguno es anterior al cutoff')
        const real = eng.gcSuperseded({ days: 30 })
        assert.equal(real.removed, dry.nodes, 'paridad dry-run/purge')
        assert.deepEqual(
          rawAt(`SELECT id FROM memory_nodes ORDER BY id`).map((row) => row.id),
          ['gc-boundary-ms', 'gc-boundary-s'],
          'ambos quedan retenidos'
        )
      })
    })
  })

  it('formatos mixtos con y sin milisegundos del mismo instante son elegibles por igual', () => {
    withFreshEngine((eng, dbPath, rawAt) => {
      withPinnedNow(() => {
        // Mismo instante, 60 s antes del cutoff: uno con .000 y otro sin milisegundos.
        insertSupersededExact(dbPath, 'gc-mixed-ms', '2026-05-02T11:59:00.000Z')
        insertSupersededExact(dbPath, 'gc-mixed-s', '2026-05-02T11:59:00Z')

        const dry = eng.gcSuperseded({ days: 30, dryRun: true })
        assert.equal(dry.nodes, 2)
        const real = eng.gcSuperseded({ days: 30 })
        assert.equal(real.removed, dry.nodes, 'el purge coincide exactamente con el dry-run')
        assert.equal(rawAt(`SELECT COUNT(*) AS c FROM memory_nodes WHERE status = 'superseded'`)[0].c, 0)
      })
    })
  })

  it('una fecha no parseable se retiene aunque created_at sea muy anterior, mientras un parseable viejo se purga', () => {
    withFreshEngine((eng, dbPath, rawAt) => {
      withPinnedNow(() => {
        // (a) no parseable (`julianday` NULL) con created_at viejo: el fallback a
        // created_at lo purgaria; por instante debe sobrevivir. Ademas ordena antes
        // del cutoff como texto, asi que una comparacion textual tambien lo purgaria.
        insertSupersededExact(dbPath, 'gc-unparseable', '2019-13-45', { createdAt: '2020-01-01T00:00:00.000Z' })
        // (b) parseable y claramente anterior al cutoff: debe purgarse. Sin este nodo,
        // un GC que no purga nada tambien pasaria el oraculo.
        insertSupersededExact(dbPath, 'gc-parseable-old', '2026-05-02T11:59:00Z')

        // Premisa: la comparacion textual previa seleccionaba ambos (incluido el no
        // parseable), asi que el veredicto por instante es discriminante.
        const legacy = rawAt(
          `SELECT id FROM memory_nodes WHERE status = 'superseded' AND COALESCE(superseded_at, created_at) < ? ORDER BY id`,
          PINNED_CUTOFF_TEXT
        )
        assert.deepEqual(legacy.map((row) => row.id), ['gc-parseable-old', 'gc-unparseable'])

        const dry = eng.gcSuperseded({ days: 30, dryRun: true })
        assert.equal(dry.nodes, 1, 'solo el parseable anterior al cutoff es elegible')
        const real = eng.gcSuperseded({ days: 30 })
        assert.equal(real.removed, 1, 'el purge borra exactamente el parseable')
        assert.deepEqual(
          rawAt(`SELECT id, status, superseded_at FROM memory_nodes ORDER BY id`).map((row) => [row.id, row.status, row.superseded_at]),
          [['gc-unparseable', 'superseded', '2019-13-45']],
          'el no parseable sobrevive y el parseable desaparece'
        )
      })
    })
  })

  it("una fila con status='deleted' no se cuenta ni se borra y conserva status/superseded_by", () => {
    withFreshEngine((eng, dbPath, rawAt) => {
      const db = openDatabase(dbPath)
      try {
        // Retenido: superseded hace 1 dia. La fila reservada `deleted` apunta a el.
        db.prepare(`INSERT INTO memory_nodes (id, memory_key, type, scope, status, content, justification, source, confidence, created_at, superseded_at)
          VALUES ('gc-del-target', 'gc-del-target', 'rule', 'project', 'superseded', 'retenido', '', 'test', 1, '2020-01-01T00:00:00.000Z', ?)`)
          .run(new Date(Date.now() - 86400000).toISOString())
        db.prepare(`INSERT INTO memory_nodes (id, memory_key, type, scope, status, content, justification, superseded_by, source, confidence, created_at, superseded_at)
          VALUES ('gc-del-row', 'gc-del-row', 'rule', 'project', 'deleted', 'reservado', '', 'gc-del-target', 'test', 1, '2019-01-01T00:00:00.000Z', '2019-01-01T00:00:00.000Z')`)
          .run()
      } finally {
        db.close()
      }

      const dry = eng.gcSuperseded({ days: 30, dryRun: true })
      assert.equal(dry.nodes, 0, 'deleted no cuenta como superseded')
      const real = eng.gcSuperseded({ days: 30 })
      assert.equal(real.removed, 0)
      assert.deepEqual(
        rawAt(`SELECT id, status, superseded_by FROM memory_nodes ORDER BY id`).map((row) => [row.id, row.status, row.superseded_by]),
        [
          ['gc-del-row', 'deleted', 'gc-del-target'],
          ['gc-del-target', 'superseded', null]
        ]
      )
    })
  })

  it('sqlite_master (nombre y tipo) queda identico tras un GC con purga', () => {
    withFreshEngine((eng, dbPath, rawAt) => {
      insertSuperseded(dbPath, 'gc-schema', 'gc-schema', 40)
      const before = rawAt(`SELECT type, name FROM sqlite_master ORDER BY type, name`)
      const result = eng.gcSuperseded({ days: 30 })
      assert.equal(result.removed, 1)
      assert.deepEqual(rawAt(`SELECT type, name FROM sqlite_master ORDER BY type, name`), before)
    })
  })
})

// MEM-05b: toda ruta de supersesion persiste el instante en `superseded_at`.
describe('superseded_at - registro del instante (MEM-05b)', () => {
  const isRecent = (value) => {
    const ts = Date.parse(value)
    return Number.isFinite(ts) && Math.abs(Date.now() - ts) < 60 * 1000
  }

  it('recordNode escribe superseded_at en el nodo previo', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      eng.recordNode({ memory_key: 'ts-record', type: 'rule', scope: 'project', content: 'vieja', createdAt: '2020-01-01T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'ts-record', type: 'rule', scope: 'project', content: 'nueva' })

      const rows = rawAt(`SELECT status, created_at, superseded_at FROM memory_nodes WHERE memory_key = 'ts-record' ORDER BY rowid`)
      assert.equal(rows.length, 2)
      assert.equal(rows[0].status, 'superseded')
      assert.equal(rows[0].created_at, '2020-01-01T00:00:00.000Z')
      assert.ok(isRecent(rows[0].superseded_at))
      assert.notEqual(rows[0].superseded_at, rows[0].created_at)
      assert.equal(rows[1].status, 'active')
      assert.equal(rows[1].superseded_at, null)
    })
  })

  it('importNodes escribe superseded_at en el nodo previo al actualizar', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      eng.importNodes([{ memory_key: 'ts-import', type: 'rule', scope: 'project', content: 'vieja', justification: '', createdAt: '2020-01-01T00:00:00.000Z' }])
      eng.importNodes([{ memory_key: 'ts-import', type: 'rule', scope: 'project', content: 'nueva', justification: '', createdAt: '2021-01-01T00:00:00.000Z' }])

      const rows = rawAt(`SELECT status, created_at, superseded_at FROM memory_nodes WHERE memory_key = 'ts-import' ORDER BY rowid`)
      assert.equal(rows.length, 2)
      assert.equal(rows[0].status, 'superseded')
      assert.equal(rows[0].created_at, '2020-01-01T00:00:00.000Z')
      assert.ok(isRecent(rows[0].superseded_at))
      assert.equal(rows[1].status, 'active')
      assert.equal(rows[1].superseded_at, null)
    })
  })

  it('merge escribe superseded_at en cada source sin insertar nodos', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      eng.recordNode({ memory_key: 'ts-target', type: 'rule', scope: 'project', content: 'target', createdAt: '2020-01-01T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'ts-src-1', type: 'rule', scope: 'project', content: 'source uno', createdAt: '2020-01-02T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'ts-src-2', type: 'rule', scope: 'project', content: 'source dos', createdAt: '2020-01-03T00:00:00.000Z' })
      const before = rawAt(`SELECT COUNT(*) AS c FROM memory_nodes`)[0].c

      eng.merge({ target: 'ts-target', sources: ['ts-src-1', 'ts-src-2'] })

      assert.equal(rawAt(`SELECT COUNT(*) AS c FROM memory_nodes`)[0].c, before, 'merge no inserta nodos')
      const sources = rawAt(`SELECT status, superseded_at FROM memory_nodes WHERE memory_key IN ('ts-src-1', 'ts-src-2')`)
      assert.equal(sources.length, 2)
      for (const source of sources) {
        assert.equal(source.status, 'superseded')
        assert.ok(isRecent(source.superseded_at))
      }
      const target = rawAt(`SELECT status, superseded_at FROM memory_nodes WHERE memory_key = 'ts-target'`)[0]
      assert.equal(target.status, 'active')
      assert.equal(target.superseded_at, null)
    })
  })

  it('consolidate --apply escribe superseded_at en los sources sin insertar nodos', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      eng.recordNode({ memory_key: 'ts-cons-a', type: 'rule', scope: 'project', content: 'duplicado exacto', createdAt: '2020-01-01T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'ts-cons-b', type: 'rule', scope: 'project', content: 'duplicado exacto', createdAt: '2021-01-01T00:00:00.000Z' })
      const before = rawAt(`SELECT COUNT(*) AS c FROM memory_nodes`)[0].c

      const result = eng.consolidate({ dryRun: false })
      assert.equal(result.exactGroups.length, 1)
      assert.equal(rawAt(`SELECT COUNT(*) AS c FROM memory_nodes`)[0].c, before, 'consolidate no inserta nodos')

      const rows = rawAt(`SELECT memory_key, status, superseded_at FROM memory_nodes ORDER BY memory_key`)
      const canonical = rows.find((row) => row.memory_key === 'ts-cons-b')
      const source = rows.find((row) => row.memory_key === 'ts-cons-a')
      assert.equal(canonical.status, 'active')
      assert.equal(canonical.superseded_at, null)
      assert.equal(source.status, 'superseded')
      assert.ok(isRecent(source.superseded_at))
      assert.notEqual(source.superseded_at, '2020-01-01T00:00:00.000Z')
    })
  })
})

// MEM-05b: base con el schema previo a la columna. Incluye tabla, indices, FTS y
// los triggers completos. Los triggers deben existir ANTES de insertar filas: si
// el backfill dispara `memory_fts_au` sobre una FTS vacia/inconsistente, SQLite
// falla con "database disk image is malformed".
function createLegacyMemoryDb(dbPath) {
  const db = openDatabase(dbPath, { migrate: false })
  db.exec(`CREATE TABLE memory_nodes (
    id TEXT PRIMARY KEY,
    memory_key TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('rule', 'decision')),
    scope TEXT NOT NULL DEFAULT 'project',
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'superseded', 'deleted')),
    content TEXT NOT NULL,
    justification TEXT NOT NULL DEFAULT '',
    superseded_by TEXT REFERENCES memory_nodes(id) DEFERRABLE INITIALLY DEFERRED,
    source TEXT NOT NULL,
    confidence REAL NOT NULL,
    created_at TEXT NOT NULL
  )`)
  db.exec(`CREATE UNIQUE INDEX idx_memory_nodes_key_active ON memory_nodes(memory_key) WHERE status = 'active'`)
  db.exec(`CREATE INDEX idx_memory_nodes_scope_type ON memory_nodes(scope, type, status)`)
  db.exec(`CREATE VIRTUAL TABLE memory_fts USING fts5(
    content,
    content = 'memory_nodes',
    content_rowid = 'rowid',
    tokenize = 'unicode61 remove_diacritics 1'
  )`)
  db.exec(`CREATE TRIGGER memory_fts_ai AFTER INSERT ON memory_nodes BEGIN
    INSERT INTO memory_fts(rowid, content) VALUES (new.rowid, new.content);
  END`)
  db.exec(`CREATE TRIGGER memory_fts_ad AFTER DELETE ON memory_nodes BEGIN
    INSERT INTO memory_fts(memory_fts, rowid, content) VALUES ('delete', old.rowid, old.content);
  END`)
  db.exec(`CREATE TRIGGER memory_fts_au AFTER UPDATE ON memory_nodes BEGIN
    INSERT INTO memory_fts(memory_fts, rowid, content) VALUES ('delete', old.rowid, old.content);
    INSERT INTO memory_fts(rowid, content) VALUES (new.rowid, new.content);
  END`)
  return db
}

describe('migracion aditiva de superseded_at (MEM-05b)', () => {
  function withLegacyDir(fn) {
    const root = mkdtempSync(join(tmpdir(), 'ancleto-mem-legacy-'))
    const legacyPath = join(root, '.ancleto', 'memory.db')
    try {
      return fn(legacyPath)
    } finally {
      rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
    }
  }

  function readAt(dbPath, sql, ...params) {
    const db = openDatabase(dbPath)
    try {
      return db.prepare(sql).all(...params)
    } finally {
      db.close()
    }
  }

  it('agrega la columna, backfillea superseded y no incorpora objetos a sqlite_master', () => {
    withLegacyDir((legacyPath) => {
      const daysAgo = (days) => new Date(Date.now() - days * 86400000).toISOString()
      const legacy = createLegacyMemoryDb(legacyPath)
      legacy.prepare(`INSERT INTO memory_nodes (id, memory_key, type, scope, status, content, justification, source, confidence, created_at)
        VALUES ('legacy-old', 'legacy-old', 'rule', 'project', 'superseded', 'vieja', '', 'test', 1, ?)`).run(daysAgo(40))
      legacy.prepare(`INSERT INTO memory_nodes (id, memory_key, type, scope, status, content, justification, source, confidence, created_at)
        VALUES ('legacy-recent', 'legacy-recent', 'rule', 'project', 'superseded', 'reciente', '', 'test', 1, ?)`).run(daysAgo(10))
      legacy.prepare(`INSERT INTO memory_nodes (id, memory_key, type, scope, status, content, justification, source, confidence, created_at)
        VALUES ('legacy-active', 'legacy-active', 'rule', 'project', 'active', 'activa vieja', '', 'test', 1, ?)`).run(daysAgo(365))

      const columnsBefore = legacy.prepare('PRAGMA table_info(memory_nodes)').all().map((c) => c.name)
      assert.equal(columnsBefore.includes('superseded_at'), false, 'la base previa no tiene la columna')
      const objectsBefore = legacy.prepare(`SELECT type, name FROM sqlite_master ORDER BY type, name`).all()
      legacy.close()

      const migrated = openDatabase(legacyPath)
      const columnsAfter = migrated.prepare('PRAGMA table_info(memory_nodes)').all().map((c) => c.name)
      assert.equal(columnsAfter.includes('superseded_at'), true)
      const objectsAfter = migrated.prepare(`SELECT type, name FROM sqlite_master ORDER BY type, name`).all()
      assert.deepEqual(
        objectsAfter,
        objectsBefore,
        'el ALTER TABLE no agrega objetos; solo cambia el DDL de memory_nodes'
      )
      migrated.close()

      const superseded = readAt(legacyPath, `SELECT memory_key, created_at, superseded_at FROM memory_nodes WHERE status = 'superseded' ORDER BY memory_key`)
      assert.equal(superseded.length, 2)
      for (const row of superseded) {
        assert.equal(row.superseded_at, row.created_at, `backfill = created_at para ${row.memory_key}`)
      }

      const active = readAt(legacyPath, `SELECT created_at, superseded_at FROM memory_nodes WHERE memory_key = 'legacy-active'`)
      assert.equal(active[0].superseded_at, null, 'el backfill no toca los activos')
      assert.ok(Date.parse(active[0].created_at) < Date.now() - 30 * 86400000)

      const eng = createMemoryEngine(legacyPath)
      try {
        const gc = eng.gcSuperseded({ days: 30 })
        assert.equal(gc.removed, 1, 'solo el superseded de hace 40 dias es elegible')
      } finally {
        eng.close()
      }
      const left = readAt(legacyPath, `SELECT memory_key FROM memory_nodes WHERE status = 'superseded'`)
      assert.deepEqual(left.map((row) => row.memory_key), ['legacy-recent'])
    })
  })

  it('no repite el backfill cuando la columna ya existe y conserva el fallback created_at de gc', () => {
    withLegacyDir((legacyPath) => {
      const daysAgo = new Date(Date.now() - 40 * 86400000).toISOString()
      const created = openDatabase(legacyPath)
      created.prepare(`INSERT INTO memory_nodes (id, memory_key, type, scope, status, content, justification, source, confidence, created_at)
        VALUES ('pending-null', 'pending-null', 'rule', 'project', 'superseded', 'historico', '', 'test', 1, ?)`).run(daysAgo)
      created.close()

      // La columna ya existe: esta apertura no agrego nada, asi que no debe
      // repetir el UPDATE de backfill en cada apertura de escritura.
      const reopened = openDatabase(legacyPath)
      const row = reopened.prepare(`SELECT superseded_at FROM memory_nodes WHERE id = 'pending-null'`).get()
      assert.equal(row.superseded_at, null, 'sin ALTER no se re-ejecuta el backfill')
      reopened.close()

      // La semantica de gc no cambia: COALESCE usa created_at para una fila previa
      // que quedo en NULL, asi que sigue siendo elegible.
      const eng = createMemoryEngine(legacyPath)
      try {
        const gc = eng.gcSuperseded({ days: 30 })
        assert.equal(gc.removed, 1, 'gc mide created_at como fallback')
      } finally {
        eng.close()
      }
    })
  })

  it('el engine read-only sobre una base previa construye sin preparar statements de superseded_at', () => {
    withLegacyDir((legacyPath) => {
      const legacy = createLegacyMemoryDb(legacyPath)
      legacy.prepare(`INSERT INTO memory_nodes (id, memory_key, type, scope, status, content, justification, source, confidence, created_at)
        VALUES ('legacy-active', 'legacy-active', 'rule', 'project', 'active', 'legible sin la columna', '', 'test', 1, ?)`).run(new Date().toISOString())
      // Superseded historico sin `superseded_at`: la base previa a la migracion
      // aditiva solo conserva `created_at`, el fallback exacto del COALESCE.
      legacy.prepare(`INSERT INTO memory_nodes (id, memory_key, type, scope, status, content, justification, source, confidence, created_at)
        VALUES ('legacy-stale', 'legacy-stale', 'rule', 'project', 'superseded', 'historico sin superseded_at', '', 'test', 1, ?)`).run(new Date(Date.now() - 40 * 86400000).toISOString())
      legacy.close()

      let ro
      assert.doesNotThrow(() => {
        ro = createReadonlyMemoryEngine(legacyPath)
      }, 'buildEngine no debe preparar statements que referencien superseded_at')
      try {
        const nodes = ro.listNodes()
        assert.equal(nodes.length, 1)
        assert.equal(nodes[0].memory_key, 'legacy-active')
        // Si `supersede`/`gcSelect`/`gcDelete` fueran eager, el constructor ya
        // habria fallado. Los statements siguen lazy: el dry-run se resuelve en
        // la llamada y cae a `created_at` porque la columna no existe.
        const gc = ro.gcSuperseded({ days: 30, dryRun: true })
        assert.equal(gc.dryRun, true)
        assert.equal(gc.nodes, 1, 'el dry-run cuenta el superseded viejo por created_at sin lanzar')
      } finally {
        ro.close()
      }

      // El read-only no migro: la base previa sigue sin la columna.
      const probe = openDatabase(legacyPath, { migrate: false, readonly: true })
      try {
        const columns = probe.prepare('PRAGMA table_info(memory_nodes)').all().map((c) => c.name)
        assert.equal(columns.includes('superseded_at'), false)
      } finally {
        probe.close()
      }
    })
  })
})

// PR-1: contrato del merge. `merge({ target, sources, dryRun })` supersede cada
// source activa hacia el target en una unica transaccion y reporta
// `{ dryRun, target, sources, superseded }`.
describe('merge (PR-1)', () => {
  function hashFile(file) {
    return createHash('sha256').update(readFileSync(file)).digest('hex')
  }

  it('dry-run con 1 target y 2 sources no escribe nada y reporta el plan', () => {
    withFreshEngine((eng, dbPath, rawAt) => {
      eng.recordNode({ memory_key: 'k-target', type: 'rule', scope: 'project', content: 'target vigente' })
      eng.recordNode({ memory_key: 'k-src-1', type: 'rule', scope: 'project', content: 'source uno' })
      eng.recordNode({ memory_key: 'k-src-2', type: 'rule', scope: 'project', content: 'source dos' })

      const selectStates = () => rawAt(
        `SELECT memory_key, status, superseded_by FROM memory_nodes
         WHERE memory_key IN ('k-target', 'k-src-1', 'k-src-2') ORDER BY memory_key`
      )
      const statesBefore = selectStates()
      const dbBefore = hashFile(dbPath)
      const walPath = `${dbPath}-wal`
      const walBefore = existsSync(walPath) ? hashFile(walPath) : null
      assert.ok(existsSync(walPath) && statSync(walPath).size > 0, 'la fixture debe tener WAL activo')

      const plan = eng.merge({ target: 'k-target', sources: ['k-src-1', 'k-src-2'], dryRun: true })

      assert.equal(plan.dryRun, true)
      assert.equal(plan.target, 'k-target')
      assert.deepEqual([...plan.sources].sort(), ['k-src-1', 'k-src-2'])
      assert.equal(plan.superseded, 2, 'debe reportar cuantos nodos se supersederian')
      assert.deepEqual(selectStates(), statesBefore, 'el dry-run no cambia estados ni superseded_by')
      assert.equal(hashFile(dbPath), dbBefore, 'el dry-run no escribe el .db')
      assert.equal(existsSync(walPath) ? hashFile(walPath) : null, walBefore, 'el dry-run no escribe el -wal')
    })
  })

  it('merge real crea el vinculo, no toca el target ni el schema y respeta nodos ajenos', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      eng.recordNode({ memory_key: 'node-test-scope-explicit-paths', type: 'rule', scope: 'project', content: 'intacta' })
      eng.recordNode({ memory_key: 'm-target', type: 'rule', scope: 'project', content: 'target vigente' })
      eng.recordNode({ memory_key: 'm-src-1', type: 'rule', scope: 'project', content: 'source uno' })
      eng.recordNode({ memory_key: 'm-src-2', type: 'rule', scope: 'project', content: 'source dos' })

      const targetBefore = rawAt(`SELECT id, status, content, superseded_by FROM memory_nodes WHERE memory_key = 'm-target'`)
      const otherBefore = rawAt(`SELECT status, superseded_by FROM memory_nodes WHERE memory_key = 'node-test-scope-explicit-paths'`)
      const schemaBefore = rawAt(`SELECT type, name, sql FROM sqlite_master ORDER BY type, name`)

      const result = eng.merge({ target: 'm-target', sources: ['m-src-1', 'm-src-2'] })
      assert.deepEqual(result, { dryRun: false, target: 'm-target', sources: ['m-src-1', 'm-src-2'], superseded: 2, criticalAffected: [] })

      const targetId = targetBefore[0].id
      const sources = rawAt(`SELECT memory_key, status, superseded_by FROM memory_nodes
        WHERE memory_key IN ('m-src-1', 'm-src-2') ORDER BY memory_key`)
      assert.equal(sources.length, 2)
      for (const source of sources) {
        assert.equal(source.status, 'superseded')
        assert.equal(source.superseded_by, targetId)
      }
      assert.deepEqual(
        rawAt(`SELECT id, status, content, superseded_by FROM memory_nodes WHERE memory_key = 'm-target'`),
        targetBefore,
        'el target queda activo y con el mismo contenido'
      )
      assert.deepEqual(
        rawAt(`SELECT status, superseded_by FROM memory_nodes WHERE memory_key = 'node-test-scope-explicit-paths'`),
        otherBefore,
        'un nodo no nombrado no cambia'
      )
      assert.deepEqual(
        rawAt(`SELECT type, name, sql FROM sqlite_master ORDER BY type, name`),
        schemaBefore,
        'sqlite_master debe ser identico antes y despues'
      )
      assert.equal(rawAt(`SELECT COUNT(*) AS c FROM sqlite_master WHERE name = 'memory_refs'`)[0].c, 0)
    })
  })

  it('fail-closed: un target o una source invalida no modifican ninguna fila', () => {
    withFreshEngine((eng, dbPath, rawAt) => {
      eng.recordNode({ memory_key: 'fc-target', type: 'rule', scope: 'project', content: 'target' })
      eng.recordNode({ memory_key: 'fc-src-1', type: 'rule', scope: 'project', content: 'uno' })
      eng.recordNode({ memory_key: 'fc-src-2', type: 'rule', scope: 'project', content: 'dos' })
      // Una source que solo existe en estado superseded (historia sin activa).
      const seed = openDatabase(dbPath)
      seed.prepare(`INSERT INTO memory_nodes (id, memory_key, type, scope, status, content, justification, source, confidence, created_at)
        VALUES ('fc-sup-old', 'fc-src-sup', 'rule', 'project', 'superseded', 'viejo', '', 'test', 1, ?)`).run(new Date().toISOString())
      seed.close()

      const snapshot = () => rawAt(`SELECT memory_key, status, superseded_by FROM memory_nodes ORDER BY rowid`)
      const before = snapshot()

      assert.throws(() => eng.merge({ target: 'fc-missing', sources: ['fc-src-1'] }), /fc-missing/)
      assert.throws(() => eng.merge({ target: 'fc-target', sources: ['fc-nope'] }), /fc-nope/)
      assert.throws(() => eng.merge({ target: 'fc-target', sources: ['fc-src-sup'] }), /fc-src-sup/)
      assert.throws(() => eng.merge({ target: 'fc-target', sources: ['fc-src-1', 'fc-src-1'] }), /fc-src-1/)
      assert.throws(() => eng.merge({ target: 'fc-target', sources: ['fc-target'] }), /fc-target/)
      assert.throws(() => eng.merge({ target: 'fc-target', sources: ['fc-nope'], dryRun: true }), /fc-nope/)

      assert.deepEqual(snapshot(), before, 'ninguna fila se modifica ante un rechazo')
    })
  })

  it('rechaza types distintos entre target y source sin modificar filas (G4)', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      eng.recordNode({ memory_key: 'tm-target', type: 'rule', scope: 'project', content: 'target rule' })
      eng.recordNode({ memory_key: 'tm-src-rule', type: 'rule', scope: 'project', content: 'source rule' })
      eng.recordNode({ memory_key: 'tm-src-dec', type: 'decision', scope: 'project', content: 'source decision' })

      const snapshot = () => rawAt(`SELECT memory_key, type, status, superseded_by FROM memory_nodes ORDER BY rowid`)
      const before = snapshot()

      assert.throws(
        () => eng.merge({ target: 'tm-target', sources: ['tm-src-rule', 'tm-src-dec'] }),
        (err) => {
          assert.match(err.message, /tm-target/)
          assert.match(err.message, /rule/)
          assert.match(err.message, /tm-src-dec/)
          assert.match(err.message, /decision/)
          return true
        }
      )

      assert.deepEqual(snapshot(), before, 'ninguna fila cambia de estado ante el type mismatch')
    })
  })

  // `merge` revalida target y sources dentro de `BEGIN IMMEDIATE`. Esta rama de
  // ROLLBACK se ejercita sin seam de produccion: un trigger hace que la segunda
  // source deje de estar activa entre el UPDATE de la primera y el suyo.
  it('rollback: una source que deja de estar activa dentro de la transaccion no supersede a nadie', () => {
    withFreshEngine((eng, dbPath, rawAt) => {
      eng.recordNode({ memory_key: 'rb-target', type: 'rule', scope: 'project', content: 'target' })
      eng.recordNode({ memory_key: 'rb-src-1', type: 'rule', scope: 'project', content: 'uno' })
      eng.recordNode({ memory_key: 'rb-src-2', type: 'rule', scope: 'project', content: 'dos' })

      const ids = Object.fromEntries(
        rawAt(`SELECT memory_key, id FROM memory_nodes
          WHERE memory_key IN ('rb-src-1', 'rb-src-2')`).map((row) => [row.memory_key, row.id])
      )

      const seed = openDatabase(dbPath)
      try {
        seed.exec(`CREATE TRIGGER rb_deactivate_second AFTER UPDATE OF status ON memory_nodes
          WHEN NEW.id = '${ids['rb-src-1']}' AND NEW.status = 'superseded'
          BEGIN
            UPDATE memory_nodes SET status = 'superseded', superseded_by = NEW.superseded_by
              WHERE id = '${ids['rb-src-2']}' AND status = 'active';
          END`)
      } finally {
        seed.close()
      }

      assert.throws(
        () => eng.merge({ target: 'rb-target', sources: ['rb-src-1', 'rb-src-2'] }),
        /una source dejo de estar activa durante la transaccion/
      )

      const after = rawAt(`SELECT memory_key, status, superseded_by FROM memory_nodes
        WHERE memory_key IN ('rb-target', 'rb-src-1', 'rb-src-2') ORDER BY memory_key`)
      assert.equal(after.length, 3)
      for (const row of after) {
        assert.equal(row.status, 'active', `${row.memory_key} debe seguir activo tras el ROLLBACK`)
        assert.equal(row.superseded_by, null, `${row.memory_key} no debe quedar vinculado tras el ROLLBACK`)
      }
    })
  })
})

const CLI_PATH = fileURLToPath(new URL('../src/cli/index.js', import.meta.url))

function withCliFixture(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'ancleto-memcli-'))
  const dbPath = join(dir, '.ancleto', 'memory.db')
  const engine = createMemoryEngine(dbPath)
  let closed = false
  const close = () => {
    if (closed) return
    engine.close()
    closed = true
  }
  const rawAt = (sql, ...params) => {
    const db = openDatabase(dbPath)
    try {
      return db.prepare(sql).all(...params)
    } finally {
      db.close()
    }
  }
  try {
    return fn({ dir, dbPath, engine, close, rawAt })
  } finally {
    try {
      close()
    } catch {
      // best effort
    }
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
    } catch {
      // best effort: en Windows los handles de WAL pueden tardar en liberarse
    }
  }
}

function runCli(cwd, args) {
  return spawnSync(process.execPath, [CLI_PATH, ...args], { cwd, encoding: 'utf8', env: runEnv() })
}

function sha(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex')
}

describe('memory snapshot (CLI)', () => {
  it('sin --out sale con codigo != 0 y muestra el uso', () => {
    withCliFixture(({ dir, close }) => {
      close()
      const r = runCli(dir, ['memory', 'snapshot'])
      assert.notEqual(r.status, 0)
      assert.match(r.stderr, /uso: ancleto memory snapshot --out/)
    })
  })

  it('--json imprime {out, bytes} y crea el snapshot', () => {
    withCliFixture(({ dir, engine, close }) => {
      engine.recordNode({ memory_key: 'snap-cli', type: 'rule', scope: 'project', content: 'snapshot cli' })
      close()
      const out = join(dir, 'backup.db')
      const r = runCli(dir, ['memory', 'snapshot', '--out', out, '--json'])
      assert.equal(r.status, 0, r.stderr)
      const payload = JSON.parse(r.stdout)
      assert.equal(payload.out, out)
      assert.ok(payload.bytes > 0)
      assert.equal(statSync(out).size, payload.bytes)
    })
  })

  it('sin --json imprime un resumen legible con la ruta y el tamano', () => {
    withCliFixture(({ dir, engine, close }) => {
      engine.recordNode({ memory_key: 'snap-readable', type: 'rule', scope: 'project', content: 'snapshot legible' })
      close()
      const out = join(dir, 'backup-readable.db')
      const r = runCli(dir, ['memory', 'snapshot', '--out', out])
      assert.equal(r.status, 0, r.stderr)
      assert.ok(r.stdout.includes(out), 'el resumen nombra la ruta del snapshot')
      const match = r.stdout.match(/\((\d+) bytes\)/)
      assert.ok(match, 'el resumen nombra el tamano en bytes')
      assert.equal(statSync(out).size, Number(match[1]), 'el tamano reportado coincide con el archivo')
    })
  })

  it('destino existente sin --force falla, nombra la ruta y no lo toca', () => {
    withCliFixture(({ dir, engine, close }) => {
      engine.recordNode({ memory_key: 'snap-cli', type: 'rule', scope: 'project', content: 'snapshot cli' })
      close()
      const out = join(dir, 'existing.db')
      writeFileSync(out, 'no tocar')
      const r = runCli(dir, ['memory', 'snapshot', '--out', out])
      assert.notEqual(r.status, 0)
      assert.match(r.stderr, /existing\.db/)
      assert.equal(readFileSync(out, 'utf8'), 'no tocar')
    })
  })

  it('--force reemplaza un destino existente por un snapshot valido', () => {
    withCliFixture(({ dir, engine, close }) => {
      engine.recordNode({ memory_key: 'snap-cli', type: 'rule', scope: 'project', content: 'snapshot cli' })
      close()
      const out = join(dir, 'existing.db')
      writeFileSync(out, 'stale')
      const r = runCli(dir, ['memory', 'snapshot', '--out', out, '--force'])
      assert.equal(r.status, 0, r.stderr)
      const db = openDatabase(out, { migrate: false })
      try {
        assert.equal(db.prepare('PRAGMA quick_check').get().quick_check, 'ok')
      } finally {
        db.close()
      }
    })
  })

  it('--out seguido de otro flag cuenta como faltante y no crea un archivo con ese nombre', () => {
    withCliFixture(({ dir, close }) => {
      close()
      const r = runCli(dir, ['memory', 'snapshot', '--out', '--force'])
      assert.notEqual(r.status, 0)
      assert.match(r.stderr, /uso: ancleto memory snapshot --out/)
      assert.equal(existsSync(join(dir, '--force')), false)
    })
  })

  it('target == source falla sin escribir y nombra el conflicto', () => {
    withCliFixture(({ dir, dbPath, engine, close }) => {
      engine.recordNode({ memory_key: 'snap-cli', type: 'rule', scope: 'project', content: 'snapshot cli' })
      close()
      const before = sha(dbPath)
      const r = runCli(dir, ['memory', 'snapshot', '--out', dbPath])
      assert.notEqual(r.status, 0)
      assert.match(r.stderr, /fuente/)
      assert.equal(sha(dbPath), before)
    })
  })
})

describe('memory merge (CLI)', () => {
  function seedMergeFixture({ dir, engine, rawAt }) {
    engine.recordNode({ memory_key: 'node-test-scope-explicit-paths', type: 'rule', scope: 'project', content: 'intacta' })
    engine.recordNode({ memory_key: 'cli-target', type: 'rule', scope: 'project', content: 'target vigente' })
    engine.recordNode({ memory_key: 'cli-src-1', type: 'rule', scope: 'project', content: 'source uno' })
    engine.recordNode({ memory_key: 'cli-src-2', type: 'rule', scope: 'project', content: 'source dos' })
    const ctxPath = join(dir, '.ancleto', 'working-context.md')
    writeFileSync(ctxPath, engine.buildWorkingContext('project', undefined, dir) + '\n')
    const targetId = rawAt(`SELECT id FROM memory_nodes WHERE memory_key = 'cli-target'`)[0].id
    return { ctxPath, targetId }
  }

  // cwd del CLI != raiz del proyecto derivada de la DB: la raiz se resuelve por
  // el `.ancletorc` ancestro, asi el test distingue process.cwd() de
  // resolveMemoryProjectRoot(dbPath).
  function withNestedCliFixture(fn) {
    const base = mkdtempSync(join(tmpdir(), 'ancleto-memcli-cwd-'))
    const projectRoot = join(base, 'project')
    const cwd = join(projectRoot, 'nested')
    const dbPath = join(cwd, '.ancleto', 'memory.db')
    mkdirSync(projectRoot, { recursive: true })
    writeFileSync(join(projectRoot, '.ancletorc'), '{}\n')
    const engine = createMemoryEngine(dbPath)
    let closed = false
    const close = () => {
      if (closed) return
      engine.close()
      closed = true
    }
    const rawAt = (sql, ...params) => {
      const db = openDatabase(dbPath)
      try {
        return db.prepare(sql).all(...params)
      } finally {
        db.close()
      }
    }
    try {
      return fn({ projectRoot, cwd, dbPath, engine, close, rawAt })
    } finally {
      try {
        close()
      } catch {
        // best effort
      }
      try {
        rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
      } catch {
        // best effort: en Windows los handles de WAL pueden tardar en liberarse
      }
    }
  }

  it('merge real supersede cada source, conserva el target y refresca el working-context bajo la raiz de la DB', () => {
    withNestedCliFixture(({ projectRoot, cwd, engine, close, rawAt }) => {
      engine.recordNode({ memory_key: 'node-test-scope-explicit-paths', type: 'rule', scope: 'project', content: 'intacta' })
      engine.recordNode({ memory_key: 'cli-target', type: 'rule', scope: 'project', content: 'target vigente' })
      engine.recordNode({ memory_key: 'cli-src-1', type: 'rule', scope: 'project', content: 'source uno' })
      engine.recordNode({ memory_key: 'cli-src-2', type: 'rule', scope: 'project', content: 'source dos' })

      const projectCtx = join(projectRoot, '.ancleto', 'working-context.md')
      const cwdCtx = join(cwd, '.ancleto', 'working-context.md')
      mkdirSync(dirname(projectCtx), { recursive: true })
      writeFileSync(projectCtx, engine.buildWorkingContext('project', undefined, projectRoot) + '\n')
      const targetId = rawAt(`SELECT id FROM memory_nodes WHERE memory_key = 'cli-target'`)[0].id
      const schemaBefore = rawAt(`SELECT type, name, sql FROM sqlite_master ORDER BY type, name`)
      const targetBefore = rawAt(`SELECT status, content, superseded_by FROM memory_nodes WHERE memory_key = 'cli-target'`)
      const otherBefore = rawAt(`SELECT status, superseded_by FROM memory_nodes WHERE memory_key = 'node-test-scope-explicit-paths'`)
      close()

      const r = runCli(cwd, ['memory', 'merge', '--target', 'cli-target', '--sources', 'cli-src-1, cli-src-2'])
      assert.equal(r.status, 0, r.stderr)
      assert.match(r.stdout, /2 nodo\(s\) superseded/)

      const sources = rawAt(`SELECT memory_key, status, superseded_by FROM memory_nodes
        WHERE memory_key IN ('cli-src-1', 'cli-src-2') ORDER BY memory_key`)
      assert.equal(sources.length, 2)
      for (const source of sources) {
        assert.equal(source.status, 'superseded')
        assert.equal(source.superseded_by, targetId)
      }
      assert.deepEqual(
        rawAt(`SELECT status, content, superseded_by FROM memory_nodes WHERE memory_key = 'cli-target'`),
        targetBefore
      )
      assert.deepEqual(
        rawAt(`SELECT status, superseded_by FROM memory_nodes WHERE memory_key = 'node-test-scope-explicit-paths'`),
        otherBefore
      )
      assert.deepEqual(
        rawAt(`SELECT type, name, sql FROM sqlite_master ORDER BY type, name`),
        schemaBefore
      )

      assert.equal(existsSync(projectCtx), true, 'el bloque se escribe bajo la raiz derivada de la DB')
      assert.equal(existsSync(cwdCtx), false, 'el bloque no se escribe bajo process.cwd()')
      const ctx = readFileSync(projectCtx, 'utf8')
      assert.doesNotMatch(ctx, /\[cli-src-1\]/)
      assert.doesNotMatch(ctx, /\[cli-src-2\]/)
      assert.match(ctx, /- \[cli-target\]/)
      assert.equal(ctx.includes('target vigente'), false)
    })
  })

  it('--dry-run no escribe la base ni el working-context', () => {
    withCliFixture(({ dir, engine, close, rawAt }) => {
      const { ctxPath } = seedMergeFixture({ dir, engine, rawAt })
      const ctxBefore = readFileSync(ctxPath)
      const statesBefore = rawAt(`SELECT memory_key, status, superseded_by FROM memory_nodes ORDER BY rowid`)
      close()

      const r = runCli(dir, ['memory', 'merge', '--dry-run', '--target', 'cli-target', '--sources', 'cli-src-1,cli-src-2'])
      assert.equal(r.status, 0, r.stderr)
      assert.match(r.stdout, /dry-run/)
      assert.deepEqual(readFileSync(ctxPath), ctxBefore, 'el working-context no cambia')
      assert.deepEqual(
        rawAt(`SELECT memory_key, status, superseded_by FROM memory_nodes ORDER BY rowid`),
        statesBefore,
        'la base no cambia'
      )
    })
  })

  // F2: el dry-run no puede abrir con `createMemoryEngine` (aplica
  // `journal_mode=WAL` y migraciones antes del plan). Fixture en DELETE: si el
  // CLI abriera en escritura, el header cambiaria y aparecerian sidecars.
  it('--dry-run sobre DB en journal_mode=DELETE no escribe la base ni crea sidecars', () => {
    withCliFixture(({ dir, dbPath, engine, close, rawAt }) => {
      const { ctxPath } = seedMergeFixture({ dir, engine, rawAt })
      const ctxBefore = readFileSync(ctxPath)
      close()

      const raw = openDatabase(dbPath, { migrate: false })
      try {
        raw.exec('PRAGMA journal_mode = DELETE')
      } finally {
        raw.close()
      }

      const wal = `${dbPath}-wal`
      const shm = `${dbPath}-shm`
      assert.equal(existsSync(wal), false, 'precondicion: la fixture no tiene -wal')
      assert.equal(existsSync(shm), false, 'precondicion: la fixture no tiene -shm')
      const dbBefore = sha(dbPath)
      const walBefore = existsSync(wal) ? sha(wal) : null

      const r = runCli(dir, ['memory', 'merge', '--dry-run', '--target', 'cli-target', '--sources', 'cli-src-1,cli-src-2'])
      assert.equal(r.status, 0, r.stderr)
      assert.match(r.stdout, /dry-run/)
      assert.match(r.stdout, /cli-target/)
      assert.match(r.stdout, /2 nodo\(s\) a superseder/)

      assert.equal(sha(dbPath), dbBefore, 'el .db debe quedar byte a byte identico')
      assert.equal(existsSync(wal), false, 'el dry-run no debe crear -wal')
      assert.equal(existsSync(shm), false, 'el dry-run no debe crear -shm')
      assert.equal(existsSync(wal) ? sha(wal) : null, walBefore, 'si apareciera un -wal, no podria cambiar')
      assert.deepEqual(readFileSync(ctxPath), ctxBefore, 'el working-context no cambia')
    })
  })

  it('--dry-run --json imprime las cinco claves y no escribe (G5 + ch-09a)', () => {
    withCliFixture(({ dir, engine, close, rawAt }) => {
      const { ctxPath } = seedMergeFixture({ dir, engine, rawAt })
      const ctxBefore = readFileSync(ctxPath)
      const statesBefore = rawAt(`SELECT memory_key, status, superseded_by FROM memory_nodes ORDER BY rowid`)
      close()

      const r = runCli(dir, ['memory', 'merge', '--dry-run', '--target', 'cli-target', '--sources', 'cli-src-1,cli-src-2', '--json'])
      assert.equal(r.status, 0, r.stderr)
      const payload = JSON.parse(r.stdout)
      assert.deepEqual(Object.keys(payload).sort(), ['criticalAffected', 'dryRun', 'sources', 'superseded', 'target'])
      assert.equal(payload.dryRun, true)
      assert.equal(payload.target, 'cli-target')
      assert.deepEqual([...payload.sources].sort(), ['cli-src-1', 'cli-src-2'])
      assert.equal(payload.superseded, 2)
      assert.deepEqual(readFileSync(ctxPath), ctxBefore, 'el working-context no cambia')
      assert.deepEqual(
        rawAt(`SELECT memory_key, status, superseded_by FROM memory_nodes ORDER BY rowid`),
        statesBefore,
        'la base no cambia'
      )
    })
  })

  // G5 cubre ambos caminos: el real tambien publica las cinco claves.
  it('merge real --json imprime las cinco claves (G5 + ch-09a)', () => {
    withCliFixture(({ dir, engine, close, rawAt }) => {
      seedMergeFixture({ dir, engine, rawAt })
      close()

      const r = runCli(dir, ['memory', 'merge', '--target', 'cli-target', '--sources', 'cli-src-1,cli-src-2', '--json'])
      assert.equal(r.status, 0, r.stderr)
      const payload = JSON.parse(r.stdout)
      assert.deepEqual(Object.keys(payload).sort(), ['criticalAffected', 'dryRun', 'sources', 'superseded', 'target'])
      assert.equal(payload.dryRun, false)
      assert.equal(payload.target, 'cli-target')
      assert.deepEqual([...payload.sources].sort(), ['cli-src-1', 'cli-src-2'])
      assert.equal(payload.superseded, 2)

      const sources = rawAt(`SELECT memory_key, status FROM memory_nodes
        WHERE memory_key IN ('cli-src-1', 'cli-src-2') ORDER BY memory_key`)
      assert.equal(sources.length, 2)
      for (const source of sources) assert.equal(source.status, 'superseded')
    })
  })

  it('sin --target o sin --sources sale con codigo != 0 y muestra el uso', () => {
    withCliFixture(({ dir, close }) => {
      close()
      const noTarget = runCli(dir, ['memory', 'merge', '--sources', 'a'])
      assert.notEqual(noTarget.status, 0)
      assert.match(noTarget.stderr, /uso: ancleto memory merge/)
      const noSources = runCli(dir, ['memory', 'merge', '--target', 'a'])
      assert.notEqual(noSources.status, 0)
      assert.match(noSources.stderr, /uso: ancleto memory merge/)
    })
  })

  it('un valor de flag que es otro flag cuenta como faltante y muestra el uso', () => {
    withCliFixture(({ dir, close }) => {
      close()
      const r = runCli(dir, ['memory', 'merge', '--target', '--sources', 'a'])
      assert.notEqual(r.status, 0)
      assert.match(r.stderr, /uso: ancleto memory merge/)
    })
  })

  it('un rechazo nombra la memory_key y sale con codigo != 0', () => {
    withCliFixture(({ dir, engine, close }) => {
      engine.recordNode({ memory_key: 'cli-target', type: 'rule', scope: 'project', content: 'target' })
      close()
      const r = runCli(dir, ['memory', 'merge', '--target', 'cli-inexistente', '--sources', 'cli-target'])
      assert.notEqual(r.status, 0)
      assert.match(r.stderr, /cli-inexistente/)
    })
  })

  // R2: si el refresh del bloque falla, el comando no puede fingir exito. Se fuerza
  // sin seam de produccion: el path esperado del working-context es un directorio,
  // asi el read/write del refresh falla con EISDIR.
  it('si el refresh del working-context falla, sale != 0 y aclara que el merge si se aplico', () => {
    withCliFixture(({ dir, engine, close, rawAt }) => {
      engine.recordNode({ memory_key: 'cli-target', type: 'rule', scope: 'project', content: 'target vigente' })
      engine.recordNode({ memory_key: 'cli-src-1', type: 'rule', scope: 'project', content: 'source uno' })
      mkdirSync(join(dir, '.ancleto', 'working-context.md'))
      close()

      const r = runCli(dir, ['memory', 'merge', '--target', 'cli-target', '--sources', 'cli-src-1'])
      assert.notEqual(r.status, 0, 'un refresh fallido no puede salir 0')
      assert.match(r.stderr, /se aplico en la base/, 'debe decir que el merge si se aplico')
      assert.match(r.stderr, /desactualizado/, 'debe decir que el bloque quedo desactualizado')
      // F4: el destino se deriva del helper (raiz de la DB), no de un literal.
      const ctxPath = join(dir, '.ancleto', 'working-context.md')
      assert.ok(r.stderr.includes(ctxPath), `el mensaje debe nombrar el destino derivado (${r.stderr})`)
      assert.ok(
        r.stderr.includes(`ancleto memory context --out ${ctxPath}`),
        `el comando sugerido debe usar el destino derivado (${r.stderr})`
      )
      assert.doesNotMatch(r.stdout, /merge OK/)

      // El merge no se revierte: la source quedo superseded en la base.
      const src = rawAt(`SELECT status, superseded_by FROM memory_nodes WHERE memory_key = 'cli-src-1'`)
      assert.equal(src[0].status, 'superseded')
      assert.ok(src[0].superseded_by)
    })
  })
})

// Helpers compartidos por los tests de refs del camino de escritura (MEM-03) y
// del resolver read-only (MEM-04b). Cada fixture es un repo temporal real.
function withRefsEngine(fn) {
  const root = mkdtempSync(join(tmpdir(), 'ancleto-refs-'))
  const refsDbPath = join(root, '.ancleto', 'memory.db')
  const eng = createMemoryEngine(refsDbPath)
  const rawAt = (sql, ...params) => {
    const db = openDatabase(refsDbPath)
    try {
      return db.prepare(sql).all(...params)
    } finally {
      db.close()
    }
  }
  try {
    return fn({ eng, root, rawAt })
  } finally {
    eng.close()
    try {
      rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
    } catch {
      // best effort: en Windows los handles de WAL pueden tardar en liberarse
    }
  }
}

const block = (text, refs) => `${text}\n\nrefs:\n${refs.map((r) => `  - ${r}`).join('\n')}`
// Enmienda B: items de lista sin indentacion, que el contrato declara equivalentes.
const flatBlock = (text, refs) => `${text}\n\nrefs:\n${refs.map((r) => `- ${r}`).join('\n')}`

function seedChange(root, name, archived = false) {
  const base = archived
    ? join(root, 'aspec', 'changes', 'archive')
    : join(root, 'aspec', 'changes')
  const full = join(base, name)
  mkdirSync(full, { recursive: true })
  return full
}

function seedFile(root, rel) {
  const full = join(root, rel)
  mkdirSync(dirname(full), { recursive: true })
  writeFileSync(full, '// fixture\n')
  return full
}

function seedSpec(root, capability, headings) {
  const full = join(root, 'aspec', 'specs', capability, 'spec.md')
  mkdirSync(dirname(full), { recursive: true })
  writeFileSync(full, headings.map((h) => `### Requirement: ${h}\n`).join('\n'))
  return full
}

// MEM-03: refs fail-closed y rechazo de secretos. Todos los asserts son
// predicates de comportamiento sobre el engine, no literales de oracion (D-B).
describe('MEM-03 — refs fail-closed (engine)', () => {
  const CAPTURE = { source: 'mcp:ancleto-memory' }

  it('T05: una decision con refs resolubles escrita por una superficie de captura queda activa', () => {
    withRefsEngine(({ eng, root, rawAt }) => {
      seedChange(root, 'ref-active')
      seedFile(root, 'docs/note.md')
      const schemaBefore = rawAt(`SELECT type, name, sql FROM sqlite_master ORDER BY type, name`)
      const content = block('Se adopta el motor unico de memoria.', ['change:ref-active', 'path:docs/note.md'])

      const result = eng.recordNode(
        { memory_key: 'refs-t05', type: 'decision', scope: 'project', content },
        CAPTURE
      )
      assert.equal(result.node.memory_key, 'refs-t05')

      const [active] = rawAt(`SELECT content FROM memory_nodes WHERE memory_key = 'refs-t05' AND status = 'active'`)
      assert.match(active.content, /^refs:/m)
      assert.match(active.content, /- change:ref-active/)
      assert.deepEqual(
        rawAt(`SELECT type, name, sql FROM sqlite_master ORDER BY type, name`),
        schemaBefore,
        'la escritura no altera sqlite_master'
      )
      assert.equal(rawAt(`SELECT COUNT(*) AS c FROM sqlite_master WHERE name = 'memory_refs'`)[0].c, 0)
    })
  })

  it('T06: una decision sin memory_key no produce nodo y la forma de una linea no promueve', () => {
    withRefsEngine(({ eng, rawAt }) => {
      const before = rawAt(`SELECT COUNT(*) AS c FROM memory_nodes`)[0].c
      assert.throws(
        () => eng.recordNode({ type: 'decision', content: 'decision | alternativa | por que | fuente' }, CAPTURE),
        /memory_key es obligatorio/
      )
      assert.throws(
        () => eng.recordNode({ memory_key: 'refs-one-line', type: 'decision', content: 'decision | alternativa | por que | fuente' }, CAPTURE),
        /refs-one-line/
      )
      assert.equal(rawAt(`SELECT COUNT(*) AS c FROM memory_nodes`)[0].c, before)
    })
  })

  it('T09: change archivado resuelve; cero y dos coincidencias se rechazan sin elegir', () => {
    withRefsEngine(({ eng, root }) => {
      seedChange(root, '2026-01-01-arch-fixture', true)
      const ok = eng.recordNode(
        { memory_key: 'refs-t09-ok', type: 'decision', content: block('decision archivada', ['change:arch-fixture']) },
        CAPTURE
      )
      assert.equal(ok.node.memory_key, 'refs-t09-ok')

      // El slug archivado completo resuelve; un sufijo de otro slug no.
      seedChange(root, '2026-09-30-cross-machine-export-import', true)
      const fullSlug = eng.recordNode(
        {
          memory_key: 'refs-t09-full-slug',
          type: 'decision',
          content: block('decision archivada por slug completo', ['change:cross-machine-export-import'])
        },
        CAPTURE
      )
      assert.equal(fullSlug.node.memory_key, 'refs-t09-full-slug')
      assert.throws(
        () => eng.recordNode(
          { memory_key: 'refs-t09-suffix', type: 'decision', content: block('decision por sufijo', ['change:export-import']) },
          CAPTURE
        ),
        (err) => /refs-t09-suffix/.test(err.message) && /change/.test(err.message) && /inexistente/.test(err.message)
      )

      assert.throws(
        () => eng.recordNode(
          { memory_key: 'refs-t09-miss', type: 'decision', content: block('decision huerfana', ['change:no-existe']) },
          CAPTURE
        ),
        (err) => /refs-t09-miss/.test(err.message) && /change/.test(err.message) && /inexistente/.test(err.message)
      )

      seedChange(root, '2026-02-01-dup-slug', true)
      seedChange(root, '2026-03-01-dup-slug', true)
      assert.throws(
        () => eng.recordNode(
          { memory_key: 'refs-t09-amb', type: 'decision', content: block('decision ambigua', ['change:dup-slug']) },
          CAPTURE
        ),
        (err) => /refs-t09-amb/.test(err.message) && /ambiguo/.test(err.message)
      )
    })
  })

  it('T29: heading exacto resuelve; colision canonica y capability inexistente se rechazan', () => {
    withRefsEngine(({ eng, root }) => {
      seedSpec(root, 'cap-exact', ['Alcance del bloque de reglas proactivas'])
      const ok = eng.recordNode(
        {
          memory_key: 'refs-t29-ok',
          type: 'decision',
          content: block('decision con spec', ['spec:cap-exact#Alcance del bloque de reglas proactivas'])
        },
        CAPTURE
      )
      assert.equal(ok.node.memory_key, 'refs-t29-ok')

      seedSpec(root, 'cap-amb', ['Alcance del bloque', 'alcance del bloque'])
      assert.throws(
        () => eng.recordNode(
          { memory_key: 'refs-t29-amb', type: 'decision', content: block('decision ambigua', ['spec:cap-amb#ALCANCE DEL BLOQUE']) },
          CAPTURE
        ),
        (err) => /refs-t29-amb/.test(err.message) && /ambiguo/.test(err.message)
      )

      assert.throws(
        () => eng.recordNode(
          { memory_key: 'refs-t29-miss', type: 'decision', content: block('decision sin spec', ['spec:no-cap#x']) },
          CAPTURE
        ),
        /refs-t29-miss/
      )
    })
  })

  it('T29: un heading exacto no cortocircuita la ambiguedad canonica', () => {
    withRefsEngine(({ eng, root, rawAt }) => {
      seedSpec(root, 'cap-exact-amb', ['Alcance del bloque', 'alcance del bloque'])
      const before = rawAt(`SELECT COUNT(*) AS c FROM memory_nodes`)[0].c
      assert.throws(
        () => eng.recordNode(
          { memory_key: 'refs-t29-exact-amb', type: 'decision', content: block('decision ambigua', ['spec:cap-exact-amb#Alcance del bloque']) },
          CAPTURE
        ),
        (err) => {
          assert.match(err.message, /refs-t29-exact-amb/)
          assert.match(err.message, /ambiguo/)
          assert.match(err.message, /2 coincidencias/)
          return true
        }
      )
      assert.equal(rawAt(`SELECT COUNT(*) AS c FROM memory_nodes`)[0].c, before)
    })
  })

  it('T29: un unico heading canonicamente equivalente (no exacto) resuelve', () => {
    withRefsEngine(({ eng, root }) => {
      seedSpec(root, 'cap-canon', ['Alcance del bloque de reglas proactivas'])
      const ok = eng.recordNode(
        {
          memory_key: 'refs-t29-canon',
          type: 'decision',
          content: block('decision canonica', ['spec:cap-canon#ALCANCE DEL BLOQUE DE REGLAS PROACTIVAS'])
        },
        CAPTURE
      )
      assert.equal(ok.node.memory_key, 'refs-t29-canon')
    })
  })

  it('un segundo bloque refs: se rechaza como bloque malformado y no escribe', () => {
    withRefsEngine(({ eng, root, rawAt }) => {
      seedFile(root, 'test/ref-fixture.test.js')
      const before = rawAt(`SELECT COUNT(*) AS c FROM memory_nodes`)[0].c
      const content = 'regla\n\nrefs:\n  - path:test/ref-fixture.test.js\n\nrefs:\n  - path:../fuera.js'
      assert.throws(
        () => eng.recordNode({ memory_key: 'refs-two-blocks', type: 'rule', content }, CAPTURE),
        (err) => {
          assert.match(err.message, /refs-two-blocks/)
          assert.match(err.message, /bloques refs:/)
          return true
        }
      )
      assert.equal(rawAt(`SELECT COUNT(*) AS c FROM memory_nodes`)[0].c, before)
    })
  })

  it('T23: credencial en content o justification rechaza sin eco ni escritura', () => {
    withRefsEngine(({ eng, root, rawAt }) => {
      seedChange(root, 'ref-t23')
      const before = rawAt(`SELECT COUNT(*) AS c FROM memory_nodes`)[0].c

      assert.throws(
        () => eng.recordNode(
          {
            memory_key: 'refs-t23-content',
            type: 'decision',
            content: block('usa Authorization: Bearer sk-abcdefghijklmnop', ['change:ref-t23'])
          },
          CAPTURE
        ),
        (err) => {
          assert.match(err.message, /refs-t23-content/)
          assert.equal(err.message.includes('sk-abcdefghijklmnop'), false)
          return true
        }
      )

      assert.throws(
        () => eng.recordNode(
          {
            memory_key: 'refs-t23-just',
            type: 'decision',
            content: block('decision valida', ['change:ref-t23']),
            justification: 'API_TOKEN=supersecretovalor'
          },
          CAPTURE
        ),
        (err) => {
          assert.match(err.message, /refs-t23-just/)
          assert.equal(err.message.includes('supersecretovalor'), false)
          return true
        }
      )

      // La exencion de refs para `runtime` no exime del rechazo de secretos.
      assert.throws(
        () => eng.recordNode(
          {
            memory_key: 'refs-t23-runtime',
            type: 'decision',
            content: 'usa Authorization: Bearer credencial-de-runtime'
          },
          { source: 'runtime' }
        ),
        (err) => {
          assert.match(err.message, /credencial/)
          assert.equal(err.message.includes('credencial-de-runtime'), false)
          return true
        }
      )

      assert.equal(rawAt(`SELECT COUNT(*) AS c FROM memory_nodes`)[0].c, before)
    })
  })

  it('texto que solo nombra una variable de entorno no se bloquea', () => {
    withRefsEngine(({ eng, root }) => {
      seedChange(root, 'ref-clean')
      const ok = eng.recordNode(
        {
          memory_key: 'refs-clean',
          type: 'rule',
          content: block('Lee la variable API_TOKEN del entorno sin asignarle un valor.', ['change:ref-clean'])
        },
        CAPTURE
      )
      assert.equal(ok.node.memory_key, 'refs-clean')
    })
  })

  it('T21: dos afirmaciones con la misma memory_key dejan una sola activa y ambas en el historial', () => {
    withRefsEngine(({ eng, root, rawAt }) => {
      seedChange(root, 'ref-t21')
      const refs = ['change:ref-t21']
      eng.recordNode(
        { memory_key: 'refs-t21', type: 'decision', content: block('primera afirmacion', refs) },
        CAPTURE
      )
      eng.recordNode(
        { memory_key: 'refs-t21', type: 'decision', content: block('segunda afirmacion', refs) },
        { source: 'agent:memory-keeper' }
      )

      const rows = rawAt(`SELECT content, status FROM memory_nodes WHERE memory_key = 'refs-t21' ORDER BY rowid`)
      assert.equal(rows.length, 2)
      assert.equal(rows.filter((r) => r.status === 'active').length, 1)
      assert.equal(rows.find((r) => r.status === 'active').content.includes('segunda afirmacion'), true)
    })
  })

  it('rechaza rule sin ancla, decision sin spec/change, path invalido, prefijo desconocido y bloque refs vacio', () => {
    withRefsEngine(({ eng, root }) => {
      seedChange(root, 'ref-anchor')
      seedFile(root, 'test/anchor.test.js')

      assert.throws(
        () => eng.recordNode({ memory_key: 'refs-rule-no-anchor', type: 'rule', content: block('regla', ['commit:abcdef123']) }, CAPTURE),
        (err) => /refs-rule-no-anchor/.test(err.message) && /path:|spec:|change:/.test(err.message)
      )
      assert.throws(
        () => eng.recordNode({ memory_key: 'refs-dec-path', type: 'decision', content: block('decision', ['path:test/anchor.test.js']) }, CAPTURE),
        (err) => /refs-dec-path/.test(err.message) && /spec:<cap>#<heading>|change:<slug>/.test(err.message)
      )
      assert.throws(
        () => eng.recordNode({ memory_key: 'refs-path-abs', type: 'rule', content: block('regla', ['path:/etc/passwd']) }, CAPTURE),
        (err) => /refs-path-abs/.test(err.message) && /absoluto/.test(err.message)
      )
      assert.throws(
        () => eng.recordNode({ memory_key: 'refs-path-up', type: 'rule', content: block('regla', ['path:../fuera.js']) }, CAPTURE),
        (err) => /refs-path-up/.test(err.message) && /\.\.\//.test(err.message)
      )
      assert.throws(
        () => eng.recordNode({ memory_key: 'refs-unknown', type: 'rule', content: block('regla', ['tracker:abc']) }, CAPTURE),
        (err) => /refs-unknown/.test(err.message) && /ref invalida/.test(err.message)
      )
      assert.throws(
        () => eng.recordNode({ memory_key: 'refs-empty', type: 'rule', content: 'regla\n\nrefs:\n' }, CAPTURE),
        (err) => /refs-empty/.test(err.message) && /vacio/.test(err.message)
      )
      assert.throws(
        () => eng.recordNode({ memory_key: 'refs-none', type: 'rule', content: 'regla sin bloque' }, CAPTURE),
        (err) => /refs-none/.test(err.message) && /bloque refs:/.test(err.message)
      )
      assert.throws(
        () => eng.recordNode({ memory_key: 'refs-agent', type: 'rule', content: 'sin refs' }, { source: 'agent:memory-keeper' }),
        /refs-agent/,
        'una procedencia distinta de runtime tambien se valida'
      )

      const okRule = eng.recordNode(
        { memory_key: 'refs-rule-ok', type: 'rule', content: block('regla anclada', ['path:test/anchor.test.js']) },
        CAPTURE
      )
      assert.equal(okRule.node.memory_key, 'refs-rule-ok')
    })
  })

  it('no regresion: importNodes sin refs mantiene LWW y la escritura runtime sin refs se acepta', () => {
    withRefsEngine(({ eng, rawAt }) => {
      const summary = eng.importNodes([
        { memory_key: 'refs-imp', type: 'rule', scope: 'project', content: 'import sin refs', justification: '', createdAt: '2026-01-01T00:00:00.000Z' }
      ])
      assert.deepEqual(summary, { inserted: 1, updated: 0, skipped: 0 })

      eng.recordNode({ memory_key: 'refs-runtime', type: 'rule', scope: 'project', content: 'runtime sin refs' })
      const active = rawAt(
        `SELECT memory_key FROM memory_nodes WHERE memory_key IN ('refs-imp', 'refs-runtime') AND status = 'active' ORDER BY memory_key`
      )
      assert.equal(active.length, 2)
    })
  })

  it('paridad: resolveProjectRoot y resolveMemoryProjectRoot coinciden en las mismas fixtures', () => {
    const base = mkdtempSync(join(tmpdir(), 'ancleto-root-parity-'))
    try {
      // (a) `.ancletorc` en un ancestro a distinta profundidad que la DB.
      const rootA = join(base, 'a', 'project')
      const dbA = join(rootA, 'nested', 'deeper', '.ancleto', 'memory.db')
      mkdirSync(join(rootA, 'nested', 'deeper', '.ancleto'), { recursive: true })
      writeFileSync(join(rootA, '.ancletorc'), '{}\n')
      assert.equal(resolveProjectRoot(null, dbA), rootA)
      assert.equal(resolveMemoryProjectRoot(dbA), rootA)

      // (b) Sin `.ancletorc`: la raiz sale del layout `.ancleto/` derivado de la DB.
      const rootB = join(base, 'b')
      const dbB = join(rootB, '.ancleto', 'memory.db')
      mkdirSync(join(rootB, '.ancleto'), { recursive: true })
      assert.equal(resolveProjectRoot(null, dbB), rootB)
      assert.equal(resolveMemoryProjectRoot(dbB), rootB)

      // (c) `projectRoot` explicito gana sobre la derivacion de la DB.
      const rootC = join(base, 'c')
      const dbC = join(rootC, 'deep', '.ancleto', 'memory.db')
      mkdirSync(join(rootC, 'deep', '.ancleto'), { recursive: true })
      writeFileSync(join(rootC, '.ancletorc'), '{}\n')
      assert.equal(resolveProjectRoot({ projectRoot: rootC }, dbC), rootC)
      assert.equal(resolveMemoryProjectRoot(dbC), rootC)
    } finally {
      rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
    }
  })

  it('no regresion: los inputSchema de las tools no ganan campos de refs ni de procedencia', () => {
    const serialized = JSON.stringify(memoryTools.map((t) => t.inputSchema))
    assert.doesNotMatch(serialized, /refs/)
    assert.doesNotMatch(serialized, /source|confidence|status/)
  })

  // Enmienda B: el bloque refs: continua por item de lista aunque no este indentado.
  // El delta `memory-engine` exige que ambas formas se parseen identicamente.

  it('6.1 (Enmienda B) — refs: con items sin indentar resolubles se acepta y persiste', () => {
    withRefsEngine(({ eng, root, rawAt }) => {
      seedFile(root, 'test/ref-fixture.test.js')
      const content = flatBlock('regla anclada sin indentacion', ['path:test/ref-fixture.test.js'])

      const result = eng.recordNode(
        { memory_key: 'refs-flat-ok', type: 'rule', scope: 'project', content },
        CAPTURE
      )
      assert.equal(result.node.memory_key, 'refs-flat-ok')

      const [active] = rawAt(
        `SELECT content FROM memory_nodes WHERE memory_key = 'refs-flat-ok' AND status = 'active'`
      )
      assert.ok(active, 'el nodo con refs sin indentar se persiste')
      assert.match(active.content, /^- path:test\/ref-fixture\.test\.js$/m, 'la ref sin indentar se conserva')
    })
  })

  it('6.2 (Enmienda B) — un item sin indentar que no resuelve se rechaza nombrando la ref ofensora', () => {
    withRefsEngine(({ eng, rawAt }) => {
      const before = rawAt(`SELECT COUNT(*) AS c FROM memory_nodes`)[0].c
      const content = flatBlock('decision sin indentacion', ['change:ghost-flat'])

      assert.throws(
        () => eng.recordNode({ memory_key: 'refs-flat-ghost', type: 'decision', content }, CAPTURE),
        (err) => {
          assert.match(err.message, /refs-flat-ghost/, 'nombra la memory_key')
          assert.match(err.message, /change:ghost-flat/, 'nombra la ref ofensora, no "bloque vacio"')
          assert.match(err.message, /inexistente/, 'reporta el motivo real')
          assert.doesNotMatch(err.message, /vacio/, 'no es un bloque vacio')
          return true
        }
      )
      assert.equal(rawAt(`SELECT COUNT(*) AS c FROM memory_nodes`)[0].c, before, 'el rechazo no escribe')
    })
  })

  it('6.3 (Enmienda B) — los items indentados siguen parseandose y validandose igual', () => {
    withRefsEngine(({ eng, root, rawAt }) => {
      seedFile(root, 'test/ref-fixture.test.js')
      const content = block('regla anclada con indentacion', ['path:test/ref-fixture.test.js'])

      const result = eng.recordNode(
        { memory_key: 'refs-indent-ok', type: 'rule', scope: 'project', content },
        CAPTURE
      )
      assert.equal(result.node.memory_key, 'refs-indent-ok')

      const [active] = rawAt(
        `SELECT content FROM memory_nodes WHERE memory_key = 'refs-indent-ok' AND status = 'active'`
      )
      assert.ok(active, 'el nodo con refs indentar se persiste')
      assert.match(active.content, /^ {2}- path:test\/ref-fixture\.test\.js$/m)
    })
  })

  it('6.4 (Enmienda B) — el bloque termina en la primera linea en blanco', () => {
    withRefsEngine(({ eng, root, rawAt }) => {
      seedFile(root, 'test/ref-fixture.test.js')
      // El segundo item, tras la linea en blanco, queda fuera del bloque: si se
      // parseara, el path ../ haria fallar la escritura.
      const content = 'regla\n\nrefs:\n- path:test/ref-fixture.test.js\n\n- path:../fuera.js'

      const result = eng.recordNode(
        { memory_key: 'refs-flat-blank', type: 'rule', scope: 'project', content },
        CAPTURE
      )
      assert.equal(result.node.memory_key, 'refs-flat-blank', 'la prosa posterior no se interpreta como refs')

      const [active] = rawAt(
        `SELECT content FROM memory_nodes WHERE memory_key = 'refs-flat-blank' AND status = 'active'`
      )
      assert.ok(active.content.includes('- path:test/ref-fixture.test.js'), 'la primera ref entra al bloque')
    })
  })

  it('6.5 (Enmienda B) — una linea no-item dentro del bloque es invalida y no se ignora', () => {
    withRefsEngine(({ eng, rawAt }) => {
      const before = rawAt(`SELECT COUNT(*) AS c FROM memory_nodes`)[0].c
      const content = 'regla\n\nrefs:\n- path:test/ref-fixture.test.js\n  prosa que no es item'

      assert.throws(
        () => eng.recordNode({ memory_key: 'refs-flat-text', type: 'rule', content }, CAPTURE),
        (err) => {
          assert.match(err.message, /refs-flat-text/, 'nombra la memory_key')
          assert.match(err.message, /ref invalida/, 'la linea no-item se reporta invalida')
          assert.match(err.message, /prosa que no es item/, 'nombra la linea ofensora')
          assert.doesNotMatch(err.message, /vacio/, 'no es un bloque vacio')
          return true
        }
      )
      assert.equal(rawAt(`SELECT COUNT(*) AS c FROM memory_nodes`)[0].c, before, 'el rechazo no escribe')
    })
  })

  // Guarda G6: una linea no-item SIN indentar cierra el bloque; la prosa posterior
  // no se interpreta como ref y la escritura resuelve solo con el item.
  // Mutacion: `if (line.trim() !== '') { end = i + 1; continue }`, que incluye la
  // prosa dentro del bloque y la valida como ref invalida.
  it('G6 - una linea no-item sin indentar cierra el bloque y no es ref', () => {
    withRefsEngine(({ eng, root, rawAt }) => {
      seedFile(root, 'test/ref-fixture.test.js')
      const content = 'regla anclada\n\nrefs:\n- path:test/ref-fixture.test.js\nprosa sin indentar que no es una ref'

      const result = eng.recordNode(
        { memory_key: 'refs-flat-prose-close', type: 'rule', scope: 'project', content },
        CAPTURE
      )
      assert.equal(result.node.memory_key, 'refs-flat-prose-close', 'la escritura resuelve con el item')

      const [active] = rawAt(
        `SELECT content FROM memory_nodes WHERE memory_key = 'refs-flat-prose-close' AND status = 'active'`
      )
      assert.ok(active, 'el nodo se persiste')
      assert.ok(
        active.content.includes('prosa sin indentar que no es una ref'),
        'la prosa se conserva pero no se interpreta como ref'
      )
    })
  })
})

// MEM-04b: resolver read-only de refs de recall. Reutiliza parseRefsBlock y
// resolveRefResult a traves de resolveNodeRefs: no hay parser ni resolvedor
// paralelo, y cada test opera sobre un repo temporal real.
describe('MEM-04b — resolver de refs navegables (engine)', () => {
  it('change: archivado unico expone su directorio repo-relativo', () => {
    withRefsEngine(({ root }) => {
      seedChange(root, '2026-01-01-arch-fixture', true)

      const out = resolveNodeRefs({ content: block('prosa', ['change:arch-fixture']), projectRoot: root })

      assert.deepEqual(out.refs, [
        {
          raw: 'change:arch-fixture',
          kind: 'change',
          verifiable: true,
          ok: true,
          path: 'aspec/changes/archive/2026-01-01-arch-fixture'
        }
      ])
      assert.equal(out.needsRoot, false)
    })
  })

  it('change: activo expone su directorio repo-relativo', () => {
    withRefsEngine(({ root }) => {
      seedChange(root, 'ref-active')

      const [ref] = resolveNodeRefs({ content: block('prosa', ['change:ref-active']), projectRoot: root }).refs

      assert.equal(ref.ok, true)
      assert.equal(ref.path, 'aspec/changes/ref-active')
    })
  })

  it('change: ambiguo no elige y reporta las coincidencias', () => {
    withRefsEngine(({ root }) => {
      seedChange(root, '2026-02-01-dup-slug', true)
      seedChange(root, '2026-03-01-dup-slug', true)

      const [ref] = resolveNodeRefs({ content: block('prosa', ['change:dup-slug']), projectRoot: root }).refs

      assert.equal(ref.ok, false)
      assert.equal(ref.reason, 'ambiguo (2 coincidencias)')
      assert.equal(ref.matches, 2)
      assert.equal('path' in ref, false)
    })
  })

  it('spec: exacto y canonico exponen el path y el heading real', () => {
    withRefsEngine(({ root }) => {
      seedSpec(root, 'cap-canon', ['Política de validaciones declarativa por proyecto'])

      const out = resolveNodeRefs({
        content: block('prosa', [
          'spec:cap-canon#Política de validaciones declarativa por proyecto',
          'spec:cap-canon#POLITICA DE VALIDACIONES DECLARATIVA POR PROYECTO'
        ]),
        projectRoot: root
      })

      assert.equal(out.refs.length, 2)
      for (const ref of out.refs) {
        assert.equal(ref.ok, true)
        assert.equal(ref.path, 'aspec/specs/cap-canon/spec.md')
        assert.equal(ref.heading, 'Política de validaciones declarativa por proyecto')
      }
    })
  })

  it('spec: ambiguo no elige ni devuelve path o heading', () => {
    withRefsEngine(({ root }) => {
      seedSpec(root, 'cap-amb', ['Alcance del bloque', 'alcance del bloque'])

      const [ref] = resolveNodeRefs({
        content: block('prosa', ['spec:cap-amb#Alcance del bloque']),
        projectRoot: root
      }).refs

      assert.equal(ref.ok, false)
      assert.equal(ref.reason, 'ambiguo (2 coincidencias)')
      assert.equal(ref.matches, 2)
      assert.equal('path' in ref, false)
      assert.equal('heading' in ref, false)
    })
  })

  it('path: normaliza separadores, segmentos redundantes y quita el sufijo :linea', () => {
    withRefsEngine(({ root }) => {
      seedFile(root, 'docs/note.md')

      const [forward] = resolveNodeRefs({ content: block('prosa', ['path:./docs//note.md:12']), projectRoot: root }).refs
      assert.equal(forward.ok, true)
      assert.equal(forward.path, 'docs/note.md')

      const [backslash] = resolveNodeRefs({
        content: block('prosa', ['path:docs\\\\note.md:12']),
        projectRoot: root
      }).refs
      assert.equal(backslash.ok, true)
      assert.equal(backslash.path, 'docs/note.md')
    })
  })

  it('path: absoluto y con ../ se reportan invalidos', () => {
    withRefsEngine(({ root }) => {
      const out = resolveNodeRefs({
        content: block('prosa', ['path:/etc/passwd', 'path:../escape.txt']),
        projectRoot: root
      })

      assert.equal(out.refs.length, 2)
      for (const ref of out.refs) {
        assert.equal(ref.ok, false)
        assert.match(ref.reason, /^inválido \(/)
        assert.equal('path' in ref, false)
      }
    })
  })

  it('commit: y workitem: no son verificables ni llevan ubicacion', () => {
    withRefsEngine(({ root }) => {
      const out = resolveNodeRefs({
        content: block('prosa', ['commit:abcdef1', 'workitem:ado:1234']),
        projectRoot: root
      })

      assert.deepEqual(out.refs, [
        { raw: 'commit:abcdef1', kind: 'commit', verifiable: false },
        { raw: 'workitem:ado:1234', kind: 'workitem', verifiable: false }
      ])
      for (const ref of out.refs) {
        assert.equal('ok' in ref, false)
        assert.equal('path' in ref, false)
      }
    })
  })

  it('sin projectRoot marca needsRoot sin reportar fallas y omite refs no verificables', () => {
    const withVerifiable = resolveNodeRefs({ content: block('prosa', ['change:ref-active']) })
    assert.equal(withVerifiable.needsRoot, true)
    assert.deepEqual(withVerifiable.refs, [
      { raw: 'change:ref-active', kind: 'change', verifiable: true, ok: false, reason: 'sin raíz' }
    ])

    const onlyCommit = resolveNodeRefs({ content: block('prosa', ['commit:abcdef1']) })
    assert.equal(onlyCommit.needsRoot, false)
  })

  it('gramatica invalida y bloque repetido no lanzan y se reportan en error/blocks', () => {
    const invalid = resolveNodeRefs({ content: 'prosa\n\nrefs:\n- not-a-ref' })
    assert.deepEqual(invalid, { refs: [], error: '- not-a-ref', blocks: 0, needsRoot: false })

    const repeated = resolveNodeRefs({ content: 'prosa\n\nrefs:\n- change:a\n\nrefs:\n- change:b' })
    assert.deepEqual(repeated, { refs: [], error: null, blocks: 2, needsRoot: false })
  })

  it('cero coincidencias en una ref no aborta las demas del nodo', () => {
    withRefsEngine(({ root }) => {
      seedChange(root, 'ref-active')

      const out = resolveNodeRefs({
        content: block('prosa', ['change:ghost', 'change:ref-active']),
        projectRoot: root
      })

      assert.equal(out.refs.length, 2)
      assert.equal(out.refs[0].ok, false)
      assert.equal(out.refs[0].reason, 'inexistente')
      assert.equal(out.refs[1].ok, true)
      assert.equal(out.refs[1].path, 'aspec/changes/ref-active')
    })
  })

  it('un error de lectura se reporta por ref y no aborta las demas', () => {
    withRefsEngine(({ root }) => {
      // Un spec.md que es directorio: readFileSync lanza EISDIR (deterministico).
      mkdirSync(join(root, 'aspec', 'specs', 'cap-dir', 'spec.md'), { recursive: true })
      seedFile(root, 'docs/note.md')

      const out = resolveNodeRefs({
        content: block('prosa', ['spec:cap-dir#Un heading', 'path:docs/note.md']),
        projectRoot: root
      })

      assert.equal(out.refs[0].ok, false)
      assert.equal(out.refs[0].reason, 'inválido (lectura no disponible: EISDIR)')
      assert.equal(out.refs[1].ok, true)
      assert.equal(out.refs[1].path, 'docs/note.md')
    })
  })
})

// memory-consolidacion-autonoma: `consolidate` del engine (dry-run, canonico, apply,
// near-duplicates, read-only y sin schema nuevo).
describe('consolidate', () => {
  it('el dry-run no cambia status/superseded_by y dos corridas dan el mismo reporte', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      eng.recordNode({ memory_key: 'dup-case', type: 'rule', scope: 'project', content: 'Regla  Duplicada con accion', createdAt: '2026-04-01T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'dup-acento', type: 'rule', scope: 'project', content: 'regla duplicada con accion', createdAt: '2026-04-02T00:00:00.000Z' })

      const before = rawAt(`SELECT memory_key, status, superseded_by FROM memory_nodes ORDER BY memory_key`)
      const first = eng.consolidate()
      const second = eng.consolidate()

      assert.deepEqual(first, second)
      assert.equal(first.dryRun, true)
      assert.equal(first.exactGroups.length, 1)
      assert.equal(first.exactGroups[0].canonical, 'dup-acento')
      assert.deepEqual(first.exactGroups[0].superseded, ['dup-case'])
      assert.deepEqual(first.superseded, ['dup-case'])
      assert.deepEqual(rawAt(`SELECT memory_key, status, superseded_by FROM memory_nodes ORDER BY memory_key`), before)
    })
  })

  it('grupo de tres: gana mas refs y --apply supersede el resto con superseded_by al canonico', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      eng.recordNode({
        memory_key: 'refs-dos',
        type: 'rule',
        scope: 'project',
        content: 'misma prosa\n\nrefs:\n- commit:aaaaaaa\n- workitem:gh:1',
        createdAt: '2026-01-01T00:00:00.000Z'
      })
      eng.recordNode({
        memory_key: 'refs-uno',
        type: 'rule',
        scope: 'project',
        content: 'misma prosa\n\nrefs:\n- commit:bbbbbbb',
        createdAt: '2026-03-01T00:00:00.000Z'
      })
      eng.recordNode({ memory_key: 'refs-cero', type: 'rule', scope: 'project', content: 'misma prosa', createdAt: '2026-02-01T00:00:00.000Z' })

      const schemaBefore = rawAt(`SELECT type, name, sql FROM sqlite_master ORDER BY type, name`)
      const canonicalId = rawAt(`SELECT id FROM memory_nodes WHERE memory_key = 'refs-dos'`)[0].id

      const result = eng.consolidate({ dryRun: false })
      assert.equal(result.dryRun, false)
      assert.equal(result.exactGroups.length, 1)
      assert.equal(result.exactGroups[0].canonical, 'refs-dos')
      assert.equal(result.exactGroups[0].refs, 2)
      assert.deepEqual(result.exactGroups[0].superseded.sort(), ['refs-cero', 'refs-uno'])
      assert.deepEqual(result.superseded.sort(), ['refs-cero', 'refs-uno'])

      const rows = rawAt(`SELECT memory_key, status, superseded_by FROM memory_nodes
        WHERE memory_key IN ('refs-dos', 'refs-uno', 'refs-cero') ORDER BY memory_key`)
      const byKey = Object.fromEntries(rows.map((r) => [r.memory_key, r]))
      assert.equal(byKey['refs-dos'].status, 'active')
      assert.equal(byKey['refs-uno'].status, 'superseded')
      assert.equal(byKey['refs-uno'].superseded_by, canonicalId)
      assert.equal(byKey['refs-cero'].status, 'superseded')
      assert.equal(byKey['refs-cero'].superseded_by, canonicalId)
      assert.deepEqual(rawAt(`SELECT type, name, sql FROM sqlite_master ORDER BY type, name`), schemaBefore)

      const again = eng.consolidate({ dryRun: false })
      assert.equal(again.exactGroups.length, 0)
      assert.deepEqual(again.superseded, [])
    })
  })

  it('desempata por created_at y luego por memory_key sin locale', () => {
    withFreshEngine((eng, _dbPath, _rawAt) => {
      eng.recordNode({ memory_key: 'tie-z', type: 'rule', scope: 'project', content: 'empate de canonico', createdAt: '2026-05-02T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'tie-a', type: 'rule', scope: 'project', content: 'empate de canonico', createdAt: '2026-05-02T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'tie-old', type: 'rule', scope: 'project', content: 'empate de canonico', createdAt: '2026-05-01T00:00:00.000Z' })

      const first = eng.consolidate()
      const second = eng.consolidate()
      assert.deepEqual(first, second)
      assert.equal(first.exactGroups[0].canonical, 'tie-a')
      assert.deepEqual(first.exactGroups[0].superseded.sort(), ['tie-old', 'tie-z'])
    })
  })

  it('el mismo texto en rule y decision no se agrupa (los type no se cruzan)', () => {
    withFreshEngine((eng) => {
      eng.recordNode({ memory_key: 'cross-rule', type: 'rule', scope: 'project', content: 'texto compartido' })
      eng.recordNode({ memory_key: 'cross-decision', type: 'decision', scope: 'project', content: 'texto compartido' })

      const result = eng.consolidate()
      assert.deepEqual(result.exactGroups, [])
      assert.deepEqual(result.superseded, [])
    })
  })

  it('el near-duplicate >= 0.60 se reporta y --apply no lo toca', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      eng.recordNode({ memory_key: 'near-a', type: 'rule', scope: 'project', content: 'alpha beta gamma delta epsilon zeta' })
      eng.recordNode({ memory_key: 'near-b', type: 'rule', scope: 'project', content: 'alpha beta gamma delta epsilon eta' })

      const preview = eng.consolidate()
      assert.equal(preview.exactGroups.length, 0)
      assert.equal(preview.nearDuplicates.length, 1)
      assert.deepEqual([preview.nearDuplicates[0].a, preview.nearDuplicates[0].b], ['near-a', 'near-b'])
      assert.ok(preview.nearDuplicates[0].score >= 0.6)

      const applied = eng.consolidate({ dryRun: false })
      assert.equal(applied.nearDuplicates.length, 1)
      assert.deepEqual(
        rawAt(`SELECT memory_key, status FROM memory_nodes WHERE memory_key LIKE 'near-%' ORDER BY memory_key`)
          .map((row) => ({ memory_key: row.memory_key, status: row.status })),
        [
          { memory_key: 'near-a', status: 'active' },
          { memory_key: 'near-b', status: 'active' }
        ]
      )
    })
  })

  it('un content con solo bloque refs: no agrupa ni se toca con --apply', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      eng.recordNode({ memory_key: 'refs-only-a', type: 'rule', scope: 'project', content: 'refs:\n- path:test/ref-fixture.test.js' })
      eng.recordNode({ memory_key: 'refs-only-b', type: 'rule', scope: 'project', content: 'refs:\n- commit:bbbbbbb' })

      const preview = eng.consolidate()
      assert.deepEqual(preview.exactGroups, [])
      assert.deepEqual(preview.superseded, [])

      eng.consolidate({ dryRun: false })
      assert.deepEqual(
        rawAt(`SELECT memory_key, status FROM memory_nodes WHERE memory_key LIKE 'refs-only-%' ORDER BY memory_key`)
          .map((row) => ({ memory_key: row.memory_key, status: row.status })),
        [
          { memory_key: 'refs-only-a', status: 'active' },
          { memory_key: 'refs-only-b', status: 'active' }
        ]
      )
    })
  })

  it('agrupa aunque el scope difiera y, a igual created_at, prefiere el scope mas amplio', () => {
    withFreshEngine((eng) => {
      eng.recordNode({ memory_key: 'scope-project', type: 'rule', scope: 'project', content: 'regla con scope distinto', createdAt: '2026-06-01T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'scope-feature', type: 'rule', scope: 'feature', content: 'regla con scope distinto', createdAt: '2026-06-01T00:00:00.000Z' })

      const preview = eng.consolidate()
      assert.equal(preview.exactGroups.length, 1)
      assert.equal(preview.exactGroups[0].canonical, 'scope-project')
      assert.deepEqual(preview.exactGroups[0].superseded, ['scope-feature'])
    })
  })

  it('el near-duplicate usa los tokens whitespace del content normalizado (Jaccard >= 0.60)', () => {
    withFreshEngine((eng) => {
      eng.recordNode({ memory_key: 'ws-a', type: 'rule', scope: 'project', content: 'el deploy usa docker' })
      eng.recordNode({ memory_key: 'ws-b', type: 'rule', scope: 'project', content: 'el deploy usa podman' })

      const preview = eng.consolidate()
      assert.equal(preview.exactGroups.length, 0)
      assert.equal(preview.nearDuplicates.length, 1)
      assert.deepEqual([preview.nearDuplicates[0].a, preview.nearDuplicates[0].b], ['ws-a', 'ws-b'])
      assert.equal(preview.nearDuplicates[0].score, 0.6)
    })
  })

  it('el umbral Jaccard reporta 0.60, descarta 0.50 y llega a 1.0 con sets de tokens identicos', () => {
    withFreshEngine((eng) => {
      eng.recordNode({ memory_key: 'thr-60-a', type: 'rule', scope: 'project', content: 'uno dos tres cuatro' })
      eng.recordNode({ memory_key: 'thr-60-b', type: 'rule', scope: 'project', content: 'uno dos tres cinco' })
      eng.recordNode({ memory_key: 'thr-50-a', type: 'rule', scope: 'task', content: 'alpha beta gamma' })
      eng.recordNode({ memory_key: 'thr-50-b', type: 'rule', scope: 'task', content: 'alpha beta delta' })
      eng.recordNode({ memory_key: 'thr-100-a', type: 'rule', scope: 'feature', content: 'red green blue' })
      eng.recordNode({ memory_key: 'thr-100-b', type: 'rule', scope: 'feature', content: 'blue red green' })

      const pairs = eng.consolidate().nearDuplicates.map((pair) => `${pair.a}~${pair.b}=${pair.score}`).sort()
      assert.deepEqual(pairs, ['thr-100-a~thr-100-b=1', 'thr-60-a~thr-60-b=0.6'])
    })
  })

  it('includeNearDuplicates:false omite el near-duplicate y conserva el resto del reporte', () => {
    withFreshEngine((eng) => {
      eng.recordNode({ memory_key: 'opt-near-a', type: 'rule', scope: 'project', content: 'alfa beta gamma delta' })
      eng.recordNode({ memory_key: 'opt-near-b', type: 'rule', scope: 'project', content: 'alfa beta gamma epsilon' })
      eng.recordNode({ memory_key: 'opt-dup-a', type: 'rule', scope: 'project', content: 'texto exacto repetido' })
      eng.recordNode({ memory_key: 'opt-dup-b', type: 'rule', scope: 'project', content: 'texto exacto repetido' })

      // Default intacto: ausente y explicito true reportan el near-duplicate.
      assert.equal(eng.consolidate().nearDuplicates.length, 1)
      const withScan = eng.consolidate({ dryRun: true })
      assert.equal(withScan.nearDuplicates.length, 1)

      const withoutScan = eng.consolidate({ dryRun: true, includeNearDuplicates: false })
      assert.deepEqual(withoutScan.nearDuplicates, [])
      assert.deepEqual(withoutScan.exactGroups, withScan.exactGroups)
      assert.deepEqual(withoutScan.superseded, withScan.superseded)
      assert.equal(withoutScan.dryRun, true)
    })
  })

  it('el engine read-only rechaza dryRun:false antes de escribir', () => {
    withFreshEngine((eng, dbPath, rawAt) => {
      eng.recordNode({ memory_key: 'ro-a', type: 'rule', scope: 'project', content: 'regla read only' })
      eng.recordNode({ memory_key: 'ro-b', type: 'rule', scope: 'project', content: 'regla read only' })
      const before = rawAt(`SELECT memory_key, status, superseded_by FROM memory_nodes ORDER BY memory_key`)

      const ro = createReadonlyMemoryEngine(dbPath)
      try {
        const preview = ro.consolidate()
        assert.equal(preview.dryRun, true)
        assert.throws(() => ro.consolidate({ dryRun: false }), /consolidate: la conexion es read-only/)
      } finally {
        ro.close()
      }

      assert.deepEqual(rawAt(`SELECT memory_key, status, superseded_by FROM memory_nodes ORDER BY memory_key`), before)
    })
  })
})

// ch-09a: puerta de criticidad del engine. El conjunto critico lo inyecta el
// llamador (el engine nunca lee `.ancletorc`); el riesgo son las claves criticas
// que la corrida supersederia y la puerta se evalua dentro de la misma
// transaccion que la escritura, asi que un rechazo deja cero filas modificadas.
describe('puerta de criticidad — consolidate y merge (ch-09a)', () => {
  const SNAPSHOT = `SELECT memory_key, status, superseded_by, superseded_at FROM memory_nodes ORDER BY memory_key`

  // `crit-canon` gana por created_at; `crit-sup` es el unico que se supersede.
  function seedConsolidate(eng) {
    eng.recordNode({ memory_key: 'crit-sup', type: 'rule', scope: 'project', content: 'regla critica duplicada', createdAt: '2026-01-01T00:00:00.000Z' })
    eng.recordNode({ memory_key: 'crit-canon', type: 'rule', scope: 'project', content: 'regla critica duplicada', createdAt: '2026-01-02T00:00:00.000Z' })
  }

  function seedMerge(eng) {
    eng.recordNode({ memory_key: 'mrg-target', type: 'rule', scope: 'project', content: 'target vigente' })
    eng.recordNode({ memory_key: 'mrg-src', type: 'rule', scope: 'project', content: 'source a superseder' })
  }

  it('consolidate dry-run reporta criticalAffected sin escribir', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      seedConsolidate(eng)
      const before = rawAt(SNAPSHOT)

      const report = eng.consolidate({ dryRun: true, criticalKeys: ['crit-sup'] })

      assert.equal(report.dryRun, true)
      assert.deepEqual(report.superseded, ['crit-sup'])
      assert.deepEqual(report.criticalAffected, ['crit-sup'])
      assert.deepEqual(rawAt(SNAPSHOT), before, 'el dry-run no escribe')
    })
  })

  it('consolidate apply sin forceCritical lanza MEMORY_CRITICAL_KEY y hace rollback total', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      seedConsolidate(eng)
      const before = rawAt(SNAPSHOT)

      assert.throws(
        () => eng.consolidate({ dryRun: false, criticalKeys: ['crit-sup'] }),
        (err) => {
          assert.equal(err.code, 'MEMORY_CRITICAL_KEY')
          assert.match(err.message, /crit-sup/)
          assert.match(err.message, /--force-critical/)
          assert.deepEqual(err.criticalAffected, ['crit-sup'])
          return true
        }
      )
      assert.deepEqual(rawAt(SNAPSHOT), before, 'un rechazo no deja ninguna fila modificada')
    })
  })

  it('consolidate apply con forceCritical aplica y reporta el riesgo calculado', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      seedConsolidate(eng)
      const canonicalId = rawAt(`SELECT id FROM memory_nodes WHERE memory_key = 'crit-canon'`)[0].id

      const result = eng.consolidate({ dryRun: false, criticalKeys: ['crit-sup'], forceCritical: true })

      assert.equal(result.dryRun, false)
      assert.deepEqual(result.superseded, ['crit-sup'])
      assert.deepEqual(result.criticalAffected, ['crit-sup'])
      const rows = Object.fromEntries(rawAt(SNAPSHOT).map((row) => [row.memory_key, row]))
      assert.equal(rows['crit-sup'].status, 'superseded')
      assert.equal(rows['crit-sup'].superseded_by, canonicalId)
      assert.ok(rows['crit-sup'].superseded_at)
      assert.equal(rows['crit-canon'].status, 'active')
    })
  })

  it('una clave critica que queda canonica no cuenta como riesgo', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      seedConsolidate(eng)

      const report = eng.consolidate({ dryRun: true, criticalKeys: ['crit-canon'] })
      assert.deepEqual(report.criticalAffected, [])

      // Sin riesgo, la corrida real no requiere autorizacion explicita.
      const applied = eng.consolidate({ dryRun: false, criticalKeys: ['crit-canon'] })
      assert.deepEqual(applied.criticalAffected, [])
      assert.deepEqual(applied.superseded, ['crit-sup'])
      assert.equal(rawAt(`SELECT status FROM memory_nodes WHERE memory_key = 'crit-sup'`)[0].status, 'superseded')
    })
  })

  it('los near-duplicates no cuentan como riesgo', () => {
    withFreshEngine((eng) => {
      eng.recordNode({ memory_key: 'near-a', type: 'rule', scope: 'project', content: 'alpha beta gamma delta epsilon zeta' })
      eng.recordNode({ memory_key: 'near-b', type: 'rule', scope: 'project', content: 'alpha beta gamma delta epsilon eta' })

      const report = eng.consolidate({ dryRun: true, criticalKeys: ['near-a', 'near-b'] })

      assert.deepEqual(report.exactGroups, [])
      assert.equal(report.nearDuplicates.length, 1)
      assert.deepEqual(report.criticalAffected, [])
    })
  })

  it('criticalKeys ausente o vacio conserva el comportamiento previo', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      seedConsolidate(eng)

      assert.deepEqual(eng.consolidate({ dryRun: true }).criticalAffected, [])
      assert.deepEqual(eng.consolidate({ dryRun: true, criticalKeys: [] }).criticalAffected, [])
      assert.deepEqual(eng.merge({ target: 'crit-canon', sources: ['crit-sup'], dryRun: true }).criticalAffected, [])

      // Sin claves, la corrida real no requiere forceCritical.
      const applied = eng.consolidate({ dryRun: false })
      assert.deepEqual(applied.criticalAffected, [])
      assert.equal(rawAt(`SELECT status FROM memory_nodes WHERE memory_key = 'crit-sup'`)[0].status, 'superseded')
    })
  })

  it('criticalAffected se ordena deterministicamente sin locale', () => {
    withFreshEngine((eng) => {
      // Un collator locale ordenaria case-insensitive; el contrato fija el orden
      // lexicografico por unidades UTF-16 (mayusculas antes que minusculas).
      eng.recordNode({ memory_key: 'Beta-sup', type: 'rule', scope: 'project', content: 'orden sin locale', createdAt: '2026-01-01T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'alpha-sup', type: 'rule', scope: 'project', content: 'orden sin locale', createdAt: '2026-01-02T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'gamma-sup', type: 'rule', scope: 'project', content: 'orden sin locale', createdAt: '2026-01-03T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'order-canon', type: 'rule', scope: 'project', content: 'orden sin locale', createdAt: '2026-01-04T00:00:00.000Z' })

      const expected = ['Beta-sup', 'alpha-sup', 'gamma-sup']
      const first = eng.consolidate({ dryRun: true, criticalKeys: ['gamma-sup', 'Beta-sup', 'alpha-sup'] })
      const second = eng.consolidate({ dryRun: true, criticalKeys: ['alpha-sup', 'gamma-sup', 'Beta-sup'] })

      assert.deepEqual(first.criticalAffected, expected)
      assert.deepEqual(second.criticalAffected, expected, 'dos corridas producen el mismo arreglo')
    })
  })

  it('el engine read-only acepta criticalKeys en consolidate dry-run y rechaza el real', () => {
    withFreshEngine((eng, dbPath, rawAt) => {
      seedConsolidate(eng)
      const before = rawAt(SNAPSHOT)

      const ro = createReadonlyMemoryEngine(dbPath)
      try {
        const preview = ro.consolidate({ criticalKeys: ['crit-sup'] })
        assert.equal(preview.dryRun, true)
        assert.deepEqual(preview.criticalAffected, ['crit-sup'])
        assert.throws(
          () => ro.consolidate({ dryRun: false, criticalKeys: ['crit-sup'], forceCritical: true }),
          /consolidate: la conexion es read-only/
        )
      } finally {
        ro.close()
      }

      assert.deepEqual(rawAt(SNAPSHOT), before)
    })
  })

  it('merge dry-run reporta criticalAffected sin escribir', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      seedMerge(eng)
      const before = rawAt(SNAPSHOT)

      const plan = eng.merge({ target: 'mrg-target', sources: ['mrg-src'], dryRun: true, criticalKeys: ['mrg-src'] })

      assert.equal(plan.dryRun, true)
      assert.deepEqual(plan.sources, ['mrg-src'])
      assert.deepEqual(plan.criticalAffected, ['mrg-src'])
      assert.deepEqual(rawAt(SNAPSHOT), before, 'el dry-run no escribe')
    })
  })

  it('merge real sin forceCritical lanza MEMORY_CRITICAL_KEY y no escribe', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      seedMerge(eng)
      const before = rawAt(SNAPSHOT)

      assert.throws(
        () => eng.merge({ target: 'mrg-target', sources: ['mrg-src'], criticalKeys: ['mrg-src'] }),
        (err) => {
          assert.equal(err.code, 'MEMORY_CRITICAL_KEY')
          assert.match(err.message, /mrg-src/)
          assert.match(err.message, /--force-critical/)
          return true
        }
      )
      assert.deepEqual(rawAt(SNAPSHOT), before, 'un rechazo no deja ninguna fila modificada')
    })
  })

  it('merge real con forceCritical aplica cada source hacia el target', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      seedMerge(eng)
      const targetId = rawAt(`SELECT id FROM memory_nodes WHERE memory_key = 'mrg-target'`)[0].id

      const result = eng.merge({ target: 'mrg-target', sources: ['mrg-src'], criticalKeys: ['mrg-src'], forceCritical: true })

      assert.equal(result.dryRun, false)
      assert.deepEqual(result.criticalAffected, ['mrg-src'])
      const rows = Object.fromEntries(rawAt(SNAPSHOT).map((row) => [row.memory_key, row]))
      assert.equal(rows['mrg-src'].status, 'superseded')
      assert.equal(rows['mrg-src'].superseded_by, targetId)
      assert.ok(rows['mrg-src'].superseded_at)
      assert.equal(rows['mrg-target'].status, 'active')
    })
  })

  it('merge: un target critico o una source no critica no cuentan como riesgo', () => {
    withFreshEngine((eng, _dbPath, rawAt) => {
      seedMerge(eng)

      const plan = eng.merge({ target: 'mrg-target', sources: ['mrg-src'], dryRun: true, criticalKeys: ['mrg-target'] })
      assert.deepEqual(plan.criticalAffected, [])

      // Sin riesgo, la corrida real no requiere autorizacion explicita.
      const result = eng.merge({ target: 'mrg-target', sources: ['mrg-src'], criticalKeys: ['mrg-target'] })
      assert.deepEqual(result.criticalAffected, [])
      assert.equal(rawAt(`SELECT status FROM memory_nodes WHERE memory_key = 'mrg-src'`)[0].status, 'superseded')
    })
  })

  it('merge ordena criticalAffected deterministicamente sin locale', () => {
    withFreshEngine((eng) => {
      eng.recordNode({ memory_key: 'ord-target', type: 'rule', scope: 'project', content: 'target' })
      eng.recordNode({ memory_key: 'Beta-src', type: 'rule', scope: 'project', content: 'source beta' })
      eng.recordNode({ memory_key: 'alpha-src', type: 'rule', scope: 'project', content: 'source alpha' })

      const plan = eng.merge({ target: 'ord-target', sources: ['alpha-src', 'Beta-src'], dryRun: true, criticalKeys: ['alpha-src', 'Beta-src'] })

      assert.deepEqual(plan.criticalAffected, ['Beta-src', 'alpha-src'])
    })
  })

  it('el engine read-only acepta criticalKeys en merge dry-run y rechaza el real', () => {
    withFreshEngine((eng, dbPath, rawAt) => {
      seedMerge(eng)
      const before = rawAt(SNAPSHOT)

      const ro = createReadonlyMemoryEngine(dbPath)
      try {
        const plan = ro.merge({ target: 'mrg-target', sources: ['mrg-src'], dryRun: true, criticalKeys: ['mrg-src'] })
        assert.deepEqual(plan.criticalAffected, ['mrg-src'])
        assert.throws(
          () => ro.merge({ target: 'mrg-target', sources: ['mrg-src'], criticalKeys: ['mrg-src'], forceCritical: true }),
          /merge: la conexion es read-only/
        )
      } finally {
        ro.close()
      }

      assert.deepEqual(rawAt(SNAPSHOT), before)
    })
  })
})

// MEM-05: recall task-aware. Cada caso corre sobre una DB temporal para que el
// corpus no interactue con el engine compartido del archivo.
describe('searchMemory — recall task-aware (MEM-05)', () => {
  function withRecallEngine(fn) {
    const root = mkdtempSync(join(tmpdir(), 'ancleto-recall-'))
    const dbPath = join(root, '.ancleto', 'memory.db')
    const eng = createMemoryEngine(dbPath)
    try {
      return fn(eng, root, dbPath)
    } finally {
      eng.close()
      try {
        rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
      } catch {
        // best effort: en Windows los handles de WAL pueden tardar en liberarse
      }
    }
  }

  it('T07 (preview): content > 240 se recorta como prefijo literal a 240 con … y no expone content', () => {
    withRecallEngine((eng) => {
      const long = `previewlongo\n\n   ${'x'.repeat(300)}`
      const boundary = `previewborde ${'y'.repeat(227)}` // exactamente 240 chars
      const over = `previewover ${'z'.repeat(229)}` // exactamente 241 chars
      const emoji = `previewemoji ${'a'.repeat(225)}😀${'b'.repeat(20)}`
      eng.recordNode({ memory_key: 'prev-long', type: 'rule', scope: 'project', content: long })
      eng.recordNode({ memory_key: 'prev-boundary', type: 'rule', scope: 'project', content: boundary })
      eng.recordNode({ memory_key: 'prev-over', type: 'rule', scope: 'project', content: over })
      eng.recordNode({ memory_key: 'prev-emoji', type: 'rule', scope: 'project', content: emoji })

      const [row] = eng.searchMemory({ query: 'previewlongo' })
      assert.equal(row.memory_key, 'prev-long')
      assert.equal(row.preview.length, 240, 'el preview ocupa como maximo 240 chars, el … incluido')
      assert.equal(row.preview.endsWith('…'), true)
      assert.equal(row.preview.includes('\n'), true, 'el preview conserva los saltos de linea del content')
      assert.equal(row.preview, `${long.slice(0, 239)}…`)
      assert.equal(row.content_truncated, true)
      assert.equal('content' in row, false, 'el modo preview no incluye el content completo')

      const [exact] = eng.searchMemory({ query: 'previewborde' })
      assert.equal(exact.content_truncated, false, 'un content de exactamente 240 chars no se marca truncado')
      assert.equal(exact.preview.length, 240)
      assert.equal(exact.preview, boundary)

      const [cut] = eng.searchMemory({ query: 'previewover' })
      assert.equal(cut.content_truncated, true, 'un content de 241 chars se marca truncado')
      assert.equal(cut.preview.length, 240)
      assert.equal(cut.preview, `${over.slice(0, 239)}…`)

      const [pair] = eng.searchMemory({ query: 'previewemoji' })
      assert.equal(pair.content_truncated, true)
      assert.equal(pair.preview, `previewemoji ${'a'.repeat(225)}…`, 'no parte el par sustituto del emoji')
      assert.doesNotMatch(pair.preview, /[\uD800-\uDBFF]$/)
    })
  })

  it('keys expande solo las claves pedidas de la pagina y falla nombrando una clave fuera de ella', () => {
    withRecallEngine((eng) => {
      const term = 'zqkeysrecall'
      eng.recordNode({ memory_key: 'keys-1', type: 'rule', scope: 'project', content: `${term} short` })
      eng.recordNode({ memory_key: 'keys-2', type: 'rule', scope: 'project', content: `${term} other` })

      const page = eng.searchMemory({ query: term, keys: ['keys-2'], limit: 50 })
      const expanded = page.find((r) => r.memory_key === 'keys-2')
      const previewed = page.find((r) => r.memory_key === 'keys-1')
      assert.equal(expanded.content, `${term} other`)
      assert.equal('preview' in expanded, false, 'la clave pedida devuelve el content completo')
      assert.equal(previewed.content_truncated, false)
      assert.equal('content' in previewed, false, 'las claves no pedidas conservan la previsualizacion')

      assert.throws(
        () => eng.searchMemory({ query: term, keys: ['keys-absent'], limit: 50 }),
        (err) => /keys-absent/.test(err.message) && /no esta en la pagina/.test(err.message),
        'una key pedida fuera de la pagina falla nombrandola: nunca se descarta en silencio'
      )
    })
  })

  it('expand prevalece sobre keys y devuelve el payload heredado de seis campos', () => {
    withRecallEngine((eng) => {
      eng.recordNode({ memory_key: 'both-1', type: 'rule', scope: 'project', content: 'zqbothkeys expand gana' })
      const [row] = eng.searchMemory({ query: 'zqbothkeys', expand: true, keys: ['no-existe'] })
      assert.equal(row.memory_key, 'both-1')
      assert.equal(row.content, 'zqbothkeys expand gana')
      assert.deepEqual(Object.keys(row).sort(), ['content', 'created_at', 'justification', 'memory_key', 'scope', 'type'])
    })
  })

  it('required se promueve al frente en el orden declarado y sin terminos FTS devuelve solo las requeridas', () => {
    withRecallEngine((eng, _root, dbPath) => {
      const term = 'zqrequired'
      const filler = 'filler '.repeat(20)
      eng.recordNode({ memory_key: 'req-a', type: 'rule', scope: 'project', content: `${term} ${filler}` })
      eng.recordNode({ memory_key: 'req-b', type: 'rule', scope: 'project', content: `${term} ${filler}` })
      eng.recordNode({ memory_key: 'req-hit', type: 'rule', scope: 'project', content: term })

      const page = eng.searchMemory({ query: term, required: ['req-b', 'req-a'], limit: 10 })
      assert.deepEqual(
        page.slice(0, 2).map((r) => r.memory_key),
        ['req-b', 'req-a'],
        'las requeridas van primero en el orden declarado, aunque el bm25 las deje ultimas'
      )
      assert.equal(page.some((r) => r.memory_key === 'req-hit'), true)
      assert.equal('required' in page.find((r) => r.memory_key === 'req-b'), false, 'searchMemory no expone required')

      const db = openDatabase(dbPath)
      try {
        const columns = db.prepare('PRAGMA table_info(memory_nodes)').all().map((c) => c.name)
        assert.equal(columns.includes('required'), false, 'required no es una columna del schema')
        assert.equal(columns.includes('pinned'), false, 'pinned no es una columna del schema')
        const tables = db
          .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND (name LIKE '%required%' OR name LIKE '%pinned%')")
          .all()
          .map((t) => t.name)
        assert.deepEqual(tables, [], 'required/pinned no crean tablas')
      } finally {
        db.close()
      }

      const readNode = eng.listNodes({}).find((n) => n.memory_key === 'req-b')
      assert.equal('required' in readNode, false, 'la lectura del nodo no expone required')
      assert.equal('pinned' in readNode, false, 'la lectura del nodo no expone pinned')

      const withoutTerms = eng.searchMemory({ query: 'como de la el', required: ['req-b'] })
      assert.deepEqual(withoutTerms.map((r) => r.memory_key), ['req-b'], 'sin terminos FTS devuelve solo la requerida')
      assert.deepEqual(eng.searchMemory({ query: 'como de la el' }), [])
    })
  })

  it('required inexistente, inactiva o de otro type falla nombrando la memory_key', () => {
    withRecallEngine((eng, _root, dbPath) => {
      eng.recordNode({ memory_key: 'req-rule', type: 'rule', scope: 'project', content: 'zqreqerr rule' })
      eng.recordNode({ memory_key: 'req-dec', type: 'decision', scope: 'project', content: 'zqreqerr decision' })

      assert.throws(
        () => eng.searchMemory({ query: 'zqreqerr', required: ['req-ghost'] }),
        /req-ghost/,
        'una key inexistente nunca se omite en silencio'
      )
      assert.throws(
        () => eng.searchMemory({ query: 'zqreqerr', required: ['req-dec'], type: 'rule' }),
        (err) => /req-dec/.test(err.message) && /type "rule"/.test(err.message),
        'una requerida de otro type falla nombrando la key'
      )

      const db = openDatabase(dbPath)
      try {
        db.prepare(`UPDATE memory_nodes SET status = 'superseded' WHERE memory_key = 'req-rule'`).run()
      } finally {
        db.close()
      }
      assert.throws(
        () => eng.searchMemory({ query: 'zqreqerr', required: ['req-rule'] }),
        /req-rule/,
        'una requerida inactiva falla nombrando la key'
      )
    })
  })

  it('required que excede el limit falla nombrando las keys que no entran', () => {
    withRecallEngine((eng) => {
      const keys = ['req-lim-a', 'req-lim-b', 'req-lim-c']
      for (const key of keys) {
        eng.recordNode({ memory_key: key, type: 'rule', scope: 'project', content: `zqreqlim ${key}` })
      }

      assert.throws(
        () => eng.searchMemory({ query: 'zqreqlim', required: keys, limit: 1 }),
        (err) => /req-lim-b/.test(err.message) && /req-lim-c/.test(err.message) && !/req-lim-a/.test(err.message),
        'con query, nombra solo las que exceden el limit'
      )
      assert.throws(
        () => eng.searchMemory({ query: 'como de la el', required: keys, limit: 1 }),
        (err) => /req-lim-b/.test(err.message) && /req-lim-c/.test(err.message),
        'sin terminos FTS tambien falla en vez de descartarlas'
      )
      assert.equal(eng.searchMemory({ query: 'zqreqlim', required: keys, limit: 3 }).length, 3)
    })
  })

  it('el limit por defecto es 5 y se conserva el clamp [1, 50]', () => {
    withRecallEngine((eng) => {
      for (let i = 1; i <= 7; i++) {
        eng.recordNode({ memory_key: `lim-${i}`, type: 'rule', scope: 'project', content: 'zqlimitdefault' })
      }
      assert.equal(eng.searchMemory({ query: 'zqlimitdefault' }).length, 5, 'sin limit explicito devuelve cinco')
      assert.equal(eng.searchMemory({ query: 'zqlimitdefault', limit: 0 }).length, 1, 'el clamp inferior es 1')
      assert.equal(eng.searchMemory({ query: 'zqlimitdefault', limit: 99 }).length, 7, 'el clamp superior no recorta el corpus')
    })
  })

  it('T07 (recuperacion): una requerida fuera del presupuesto normal se inyecta completa y no aparece como omitida', () => {
    withRecallEngine((eng, root) => {
      const critical = `PALABRA_CRITICA ${'c'.repeat(650)}`
      eng.recordNode({ memory_key: 'crit-required', type: 'rule', scope: 'project', content: critical, createdAt: '2026-01-02T00:00:00.000Z' })
      // Competidor con mejor scope y anclaje declarado: sin el tier `required` iria primero.
      const anchored = `COMPETIDOR_ANCLADO ${'a'.repeat(150)}\n\nrefs:\n  - path:src/core/memory/engine.js`
      eng.recordNode({ memory_key: 'task-anchored', type: 'rule', scope: 'task', content: anchored, createdAt: '2026-01-04T00:00:00.000Z' })
      eng.recordNode({ memory_key: 'bulk-omitted', type: 'rule', scope: 'project', content: 'B'.repeat(1600), createdAt: '2026-01-03T00:00:00.000Z' })

      const block = eng.buildWorkingContext('task', 500, root, { required: ['crit-required'] })
      assert.ok(block.includes(`- [crit-required] ${critical}`), 'la requerida se inyecta completa y primera')
      assert.ok(block.includes('- [task-anchored]'), 'el competidor de mejor scope y anclaje aparece en el indice compacto')
      assert.ok(
        block.indexOf('[crit-required]') < block.indexOf('[task-anchored]'),
        'la requerida gana al competidor anclado de scope task'
      )
      assert.equal(block.includes('B'.repeat(1600)), false, 'la no requerida queda en indice compacto sin prosa')
      assert.ok(block.includes('- [bulk-omitted]'), 'la no requerida sigue visible en el indice')
      assert.doesNotMatch(block, /<ContextOverflowWarning>/, 'el indice compacto cabe sin aviso')
      assert.doesNotMatch(block, /Omitted:/)
      assert.ok(block.length <= 500 * 4, 'el bloque completo, aviso incluido, respeta el presupuesto')
    })
  })

  it('T07 (bloqueo): una requerida que no entra falla con memory_key y ruta posix repo-relativa, sin degradar a aviso', () => {
    withRecallEngine((eng, root) => {
      mkdirSync(join(root, 'docs'), { recursive: true })
      writeFileSync(join(root, 'docs', 'no-cabe.md'), '// fixture\n')
      const content = `PALABRA_BLOQUEO ${'z'.repeat(800)}\n\nrefs:\n  - path:docs/no-cabe.md`
      eng.recordNode({ memory_key: 'req-no-cabe', type: 'rule', scope: 'project', content })

      // Invariante negativa: la construccion NO trunca la requerida en silencio ni la
      // degrada a <ContextOverflowWarning>; falla entera con diagnostico.
      assert.throws(
        () => eng.buildWorkingContext('project', 200, root, { required: ['req-no-cabe'] }),
        (err) => {
          assert.match(err.message, /req-no-cabe/, 'el error nombra la memory_key')
          assert.ok(err.message.includes('docs/no-cabe.md'), `el error incluye la ruta repo-relativa (${err.message})`)
          assert.equal(err.message.includes(root), false, 'la ruta del error no es absoluta')
          assert.equal(err.message.includes('\\'), false, 'la ruta del error es posix')
          assert.doesNotMatch(err.message, /ContextOverflowWarning/, 'la requerida no se degrada al aviso')
          return true
        }
      )
    })
  })

  it('T07: una requerida sin refs resolubles se informa como tal junto con la memory_key', () => {
    withRecallEngine((eng, root) => {
      eng.recordNode({ memory_key: 'req-sin-refs', type: 'rule', scope: 'project', content: `PALABRA_SIN_REFS ${'q'.repeat(800)}` })
      assert.throws(
        () => eng.buildWorkingContext('project', 200, root, { required: ['req-sin-refs'] }),
        (err) => /req-sin-refs/.test(err.message) && /sin refs resolubles/.test(err.message),
        'sin refs resolubles el error lo indica junto con la memory_key'
      )
    })
  })

  it('T07: buildWorkingContext falla si una requerida no existe como rule activa del scope inyectado', () => {
    withRecallEngine((eng, root) => {
      eng.recordNode({ memory_key: 'wc-feature-rule', type: 'rule', scope: 'feature', content: 'regla feature' })
      assert.throws(
        () => eng.buildWorkingContext('project', undefined, root, { required: ['wc-feature-rule'] }),
        /wc-feature-rule/,
        'fuera del scope inyectado la requerida falla nombrandola'
      )
      assert.throws(
        () => eng.buildWorkingContext('project', undefined, root, { required: ['wc-ghost'] }),
        /wc-ghost/
      )
    })
  })

  it('T28 (bloque): no aplica el tope <=5 reglas/1500 B del campo destilado y respeta 8.000 chars', () => {
    withRecallEngine((eng, root) => {
      const keys = []
      for (let i = 1; i <= 8; i++) {
        const key = `small-${i}`
        keys.push(key)
        eng.recordNode({
          memory_key: key,
          type: 'rule',
          scope: 'project',
          content: `regla chica ${i} `.padEnd(100, 'k'),
          createdAt: `2026-01-0${i}T00:00:00.000Z`
        })
      }

      const block = eng.buildWorkingContext('project', 2000, root) // 8.000 chars
      assert.ok(block.length <= 2000 * 4)
      assert.equal((block.match(/^- \[/gm) || []).length, 8, 'las ocho reglas chicas entran: el bloque no tiene tope de 5')
      for (const key of keys) assert.ok(block.includes(`[${key}]`), `${key} debe estar en el bloque`)
      assert.doesNotMatch(block, /<ContextOverflowWarning>/, 'sin omision no hay aviso')

      // El tope <=5 reglas / <=1.500 B es del campo destilado por delegacion y lo
      // sigue verificando test/content-guards.test.js; aqui no se compone ni se suma.
    })
  })

  it('T1.2 (desempate: anclaje declarado) a igual bm25 el nodo con refs: gana al scope mas especifico', () => {
    withRecallEngine((eng, _root, dbPath) => {
      const term = 'zqanchortier'
      // Mismo largo en tokens y misma frecuencia del termino: bm25 empatado. El no
      // anclado tiene el scope mas especifico (task); el anclado declara una ref y
      // es project, el scope mas amplio. El memory_key elegido ordena el no anclado
      // antes que el anclado, asi el orden observado no puede venir del desempate
      // lexicografico ni del de scope: solo el anclaje explica el resultado.
      eng.recordNode({ memory_key: 'tier-a-task-plain', type: 'rule', scope: 'task', content: `${term} sin ancla uno dos tres cuatro` })
      eng.recordNode({
        memory_key: 'tier-z-project-anchored',
        type: 'rule',
        scope: 'project',
        content: `${term} con ancla\n\nrefs:\n  - change:ref-fixture`
      })

      // Premisa: contenidos con el mismo largo en tokens => empate real de bm25.
      const db = openDatabase(dbPath)
      let scores
      try {
        scores = db.prepare(
          `SELECT bm25(memory_fts) AS score FROM memory_fts JOIN memory_nodes n ON n.rowid = memory_fts.rowid
           WHERE memory_fts MATCH ?`
        ).all(`"${term}"`).map((r) => r.score)
      } finally {
        db.close()
      }
      assert.equal(scores.length, 2)
      assert.equal(new Set(scores).size, 1, 'el empate de bm25 es real')

      const page = eng.searchMemory({ query: term })
      assert.deepEqual(
        page.map((r) => r.memory_key),
        ['tier-z-project-anchored', 'tier-a-task-plain'],
        'a igual bm25 el anclaje declarado desempata antes que el scope'
      )
      assert.deepEqual(page.map((r) => r.scope), ['project', 'task'])
    })
  })

  it('T1.2 (desempate: scope tras anclaje) a igual bm25 y ambos anclados gana el scope mas especifico', () => {
    withRecallEngine((eng, _root, dbPath) => {
      const term = 'zqscopetier'
      // Ambos declaran una ref y comparten contenido: bm25 y anclaje empatados; solo
      // difiere el scope. task es el mas especifico (SCOPE_RANK 0) y debe ganar. El
      // memory_key elegido ordena project antes que task, asi el orden observado no
      // puede venir del desempate lexicografico.
      const content = `${term} con ancla\n\nrefs:\n  - change:ref-fixture`
      eng.recordNode({ memory_key: 'scope-tier-task', type: 'rule', scope: 'task', content })
      eng.recordNode({ memory_key: 'scope-tier-project', type: 'rule', scope: 'project', content })

      // Premisa: contenidos identicos => empate real de bm25.
      const db = openDatabase(dbPath)
      let scores
      try {
        scores = db.prepare(
          `SELECT bm25(memory_fts) AS score FROM memory_fts JOIN memory_nodes n ON n.rowid = memory_fts.rowid
           WHERE memory_fts MATCH ?`
        ).all(`"${term}"`).map((r) => r.score)
      } finally {
        db.close()
      }
      assert.equal(scores.length, 2)
      assert.equal(new Set(scores).size, 1, 'el empate de bm25 es real')

      const page = eng.searchMemory({ query: term })
      assert.deepEqual(
        page.map((r) => r.memory_key),
        ['scope-tier-task', 'scope-tier-project'],
        'a igual bm25 y anclaje el scope mas especifico desempata'
      )
      assert.deepEqual(page.map((r) => r.scope), ['task', 'project'])
    })
  })

  it('T1.2 (bm25 primario) un match fuerte gana a una rule anclada de scope mas especifico', () => {
    withRecallEngine((eng, _root, dbPath) => {
      const term = 'zqbm25primary'
      const filler = 'relleno '.repeat(20)
      // El nodo project no esta anclado; el task ancla una ref y tiene un scope mas
      // especifico, pero su bm25 es peor por ser un documento mas largo.
      eng.recordNode({ memory_key: 'bm25-project-plain', type: 'rule', scope: 'project', content: `${term} base de datos` })
      eng.recordNode({
        memory_key: 'bm25-task-anchored',
        type: 'rule',
        scope: 'task',
        content: `${term} ${filler}\n\nrefs:\n  - change:ref-fixture`
      })

      // Premisa: los bm25 difieren (no es un empate) y el project plain tiene el mejor
      // (ascendente). Sin esto el test no distingue "bm25 manda" de "empate + desempate".
      const db = openDatabase(dbPath)
      let rows
      try {
        rows = db.prepare(
          `SELECT n.memory_key AS memory_key, bm25(memory_fts) AS score FROM memory_fts JOIN memory_nodes n ON n.rowid = memory_fts.rowid
           WHERE memory_fts MATCH ?`
        ).all(`"${term}"`)
      } finally {
        db.close()
      }
      const scores = rows.map((r) => r.score)
      assert.equal(scores.length, 2)
      assert.equal(new Set(scores).size, 2, 'no es un empate: el bm25 difiere')
      const scoreByKey = Object.fromEntries(rows.map((r) => [r.memory_key, r.score]))
      assert.ok(
        scoreByKey['bm25-project-plain'] < scoreByKey['bm25-task-anchored'],
        'el project plain tiene el mejor bm25'
      )

      const page = eng.searchMemory({ query: term })
      assert.deepEqual(
        page.map((r) => r.memory_key),
        ['bm25-project-plain', 'bm25-task-anchored'],
        'el mejor bm25 gana al anclaje declarado y al scope mas especifico'
      )

      const firstOnly = eng.searchMemory({ query: term, limit: 1 })
      assert.deepEqual(
        firstOnly.map((r) => r.memory_key),
        ['bm25-project-plain'],
        'si solo entra uno en el limit, entra el de mejor bm25'
      )
    })
  })

  it('el empate de bm25 sobrevive a reconstruir la DB con rowid invertidos (mismo orden y subconjunto)', () => {
    withRecallEngine((eng, root) => {
      const term = 'zqrebuildtie'
      const content = `${term} contenido identico de longitud fija`
      const keys = ['rt-1', 'rt-2', 'rt-3', 'rt-4', 'rt-5']
      const createdAt = '2026-01-01T00:00:00.000Z'
      // Insercion invertida: en esta DB el rowid creciente va al reves del orden lexicografico.
      for (const k of [...keys].reverse()) {
        eng.recordNode({ memory_key: k, type: 'rule', scope: 'project', content, createdAt })
      }

      // Premisa: contenidos identicos => empate real de bm25; el orden observado es el desempate.
      const db = openDatabase(join(root, '.ancleto', 'memory.db'))
      let scores
      try {
        scores = db.prepare(
          `SELECT bm25(memory_fts) AS score FROM memory_fts JOIN memory_nodes n ON n.rowid = memory_fts.rowid
           WHERE memory_fts MATCH ?`
        ).all(`"${term}"`).map((r) => r.score)
      } finally {
        db.close()
      }
      assert.equal(scores.length, keys.length)
      assert.equal(new Set(scores).size, 1, 'el empate de bm25 es real')

      const before = eng.searchMemory({ query: term, limit: 50 }).map((r) => r.memory_key)
      const beforePage = eng.searchMemory({ query: term, limit: 3 }).map((r) => r.memory_key)

      // Reconstruccion: exportar e importar el corpus invertido en una DB nueva
      // cambia los rowid respecto de la original.
      const rebuilt = createMemoryEngine(join(root, 'rebuilt', '.ancleto', 'memory.db'))
      try {
        rebuilt.importNodes(eng.exportActive().reverse())
        const after = rebuilt.searchMemory({ query: term, limit: 50 }).map((r) => r.memory_key)
        const afterPage = rebuilt.searchMemory({ query: term, limit: 3 }).map((r) => r.memory_key)

        assert.deepEqual(before, keys.slice(), 'la DB original ordena por memory_key, no por rowid')
        assert.deepEqual(after, before, 'reconstruir la DB no cambia el orden')
        assert.deepEqual(afterPage, beforePage, 'reconstruir la DB no cambia el subconjunto')
      } finally {
        rebuilt.close()
      }
    })
  })
})
