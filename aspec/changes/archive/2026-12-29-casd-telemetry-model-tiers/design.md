# Design: Telemetría CASD, routing adaptativo por tiers y `windowsHide`

## 1. Resumen de arquitectura

El change se apoya en tres piezas nuevas y una modificación acotada, sin tocar el change activo
`ancleto-vscode-extension/` ni `jev-spec`:

| Archivo | Rol |
|---|---|
| `src/core/telemetry.js` (nuevo) | Dueño de ruta de `opencode.db`, copia a temporal, esquema, agregación, minería de memoria y CASD. Sin `node:child_process`; usa `node:fs`, `node:os`, `node:path`, `node:sqlite`. |
| `src/cli/commands/telemetry.js` (nuevo) | Parseo de flags, salida humana/`--json`, exit codes de `ancleto telemetry`. |
| `src/core/tier-routing.js` (nuevo) | Recomendación pura y determinista de tier 0..3 por riesgo + paso. Sin `TIERS`/`TIER_CHAINS` propios, sin `node:child_process`, sin fs. |
| `src/cli/index.js` | Registro del comando `telemetry` y su línea de ayuda; `opencodeDbPath()` delegado a `src/core/telemetry.js`; `windowsHide: true` en su spawn. |
| `src/cli/commands/risk.js`, `state.js` | Campo aditivo `routing` en `--json` (sin cambios en campos existentes). |
| `plugins/opencode/ancleto-guard.js` | `windowsHide: true` en sus dos spawns. |
| `src/cli/commands/{guard,discovery}.js`, `src/core/{context-pack,validation-ledger,machine-env}.js`, `scripts/{test-affected,refresh-model-catalog}.mjs`, `test/support/cli.js` | `windowsHide: true` en sus spawns. |
| `agents/{coder,tester,documenter}.md` | Allowlist `ancleto telemetry*`. `@technical-discovery` no cambia y sigue rechazándolo. |
| `test/*.test.js` y `test/affected-tests.json` | Tests nuevos/actualizados y mapeo de selección afectada. |

Invariantes transversales:

- Los módulos puros `model-catalog.js`, `tier-models.js`, `tier-routing.js` y `telemetry.js` NO
  importan `node:child_process`. `test/model-catalog.test.js` (línea ~382) y
  `test/model-catalog-discovery.test.js:696` siguen vigentes; se extiende el guard a los módulos
  nuevos.
- `tier-models.js` sigue siendo dueño único de `TIERS`, `TIER_CHAINS`, `resolveTierModels` y
  `declaredModelIds`; `tier-routing.js` sólo importa lo que necesita.
- `telemetry.js` nunca abre la base original (`opencode.db` ni la de `--db`): sólo trabaja sobre
  una copia temporal.
- La salida de `telemetry --json` y de `routing` es determinista y ordenada; los tests controlan
  `now` inyectándolo en el núcleo.

## 2. `windowsHide: true` (R1)

Se agrega la opción literal `windowsHide: true` al objeto de opciones de cada llamada real a
`spawn`, `spawnSync`, `execFile` o `execFileSync`, conservando las demás claves (`cwd`, `env`,
`encoding`, `shell`, `stdio`, `timeout`). No aplica a los módulos puros ni a procesos simulados;
un wrapper/mock que reenvíe opciones debe incluir `windowsHide` en lo que reenvía.

Call sites relevados en el árbol actual:

- `plugins/opencode/ancleto-guard.js`: `spawn` en `evaluateCommand` (~116) y en `stateNext` (~245).
- `src/cli/index.js`: `spawnSync` de `projects`/update (~551).
- `src/cli/commands/risk.js`: `spawnSync` de `git diff` (`--base`).
- `src/cli/commands/guard.js`: `spawnSync` de `ancleto discovery --check` (~128).
- `src/cli/commands/discovery.js`: `spawnSync` de repomix.
- `src/core/context-pack.js`: `spawnSync` de git (~39).
- `src/core/validation-ledger.js`: `spawnSync` de git (~47).
- `src/core/machine-env.js`: `spawnSync` de git (~44) y de probes de herramientas/comspec (~169, ~174).
- `scripts/test-affected.mjs` (~32) y `scripts/refresh-model-catalog.mjs` (~60).
- `scripts/eval-baseline.mjs`: ya pasa `windowsHide: true` (~62–68); se verifica, no se duplica.
- `test/support/cli.js` (~13): helper `run`; único helper en `test/support/**`.

Guards de regresión:

- `test/windows-hide.test.js` recorre `plugins/**`, `src/**`, `scripts/**` y `test/support/**`
  (`*.js`/`*.mjs`, excluyendo tests) y, con un escáner de paréntesis balanceado, verifica que toda
  llamada a `spawn`/`spawnSync`/`execFile`/`execFileSync` tenga `windowsHide: true` en su objeto
  de opciones. Además afirma que los módulos puros no importan `node:child_process`.
- Test dinámico del plugin con `spawn` inyectado: captura las opciones y exige
  `windowsHide === true` en `evaluateCommand` y `stateNext`, sin romper los mocks existentes que
  ignoran las opciones.

## 3. `ancleto telemetry` (R2)

### 3.1 Contrato CLI

```
ancleto telemetry [--since <N>d] [--db <path>] [--prune-days <N>] [--json] [--help]
```

- `--since` default `90d`; formato `^[1-9]\d*d$`; entrada inválida → mensaje de uso, exit 2.
- `--prune-days` default `30`; entero positivo; inválido → exit 2.
- `--db` override explícito del path de la base OpenCode; default `resolveOpencodeDbPath()` =
  `ANCLETO_OPENCODE_DB` o `~/.local/share/opencode/opencode.db`.
- `--json` emite JSON parseable con `schemaVersion: 1`; sin `--json` imprime un resumen humano
  legible (totales, tabla por proyecto/change, sección memoria, nota CASD).
- Exit codes: `0` ok (incluye `memory.status = "not-configured"`); `1` base opencode ausente,
  esquema no soportado/columnas faltantes, error de lectura SQLite o error real de minería de
  memoria (fail-closed); `2` uso inválido. Si falla la apertura/lectura de `opencode.db`, con
  `--json` se emite
  `{ "ok": false, "error": { "code": "DB_NOT_FOUND|SCHEMA_UNSUPPORTED|SCHEMA_INVALID|SQLITE_ERROR", "message": "..." } }`.
  Si el error es sólo de minería de memoria, la salida (humana/`--json`) se emite igual con las
  métricas de opencode ya calculadas, `memory.status = "error"` y `memory.error`, y el exit es `1`.
- `--help` imprime `TELEMETRY_USAGE` y sale 0.
- `src/cli/index.js` registra el subcomando en el dispatch y en la ayuda.

### 3.2 Copia segura y lectura

Flujo (mismo camino para default y `--db`):

1. Resolver path; si no existe → error `DB_NOT_FOUND`.
2. Crear directorio temporal propio con `mkdtempSync(join(tmpdir(), 'ancleto-telemetry-'))`.
3. Copiar el archivo principal con `copyFileSync`; si existen `<db>-wal` y `<db>-shm`, copiarlos
   al mismo nombre relativo del temporal (consistencia de lectura WAL).
4. Abrir la copia con `new DatabaseSync(copyPath, { readOnly: true })` y ejecutar
   `PRAGMA query_only = ON`.
5. Recolectar todo; cerrar la base.
6. En `finally`: cerrar si quedó abierta y `rmSync(tempDir, { recursive: true, force: true })`.
   El directorio temporal nunca sobrevive a la invocación, ni en éxito ni en error.

La base original nunca se abre ni se escribe (verificable comparando estado/bytes del fixture
antes y después en los tests). La llamada `opencodeDbPath()` de `src/cli/index.js` delega en
`resolveOpencodeDbPath()` de `src/core/telemetry.js` para no duplicar la resolución. El mismo
mecanismo de copia segura se usa para `.ancleto/memory.db` (§3.5): la fuente y su directorio nunca
se abren.

### 3.3 Detección de esquema y fail-closed

Se consulta `sqlite_master` (sólo lectura) y `PRAGMA table_info(<tabla>)`:

- **v2**: tablas `session_v2`, `session_message`, `session_part` presentes.
- **legacy**: tablas `session`, `message`, `part` presentes.
- Si existe v2 completo (o las tres tablas v2), se elige v2; si no, legacy; si ninguna está
  completa → `SCHEMA_UNSUPPORTED` con las tablas faltantes en el mensaje.
- Los nombres exactos de columnas v2 se confirman al implementar contra un fixture representativo
  (inspeccionando `PRAGMA table_info` de la copia de prueba o del esquema documentado; **nunca** la
  DB viva de Damián). El núcleo valida que cada columna requerida exista y que las filas tengan el
  shape esperado (`data` JSON parseable); una columna faltante o JSON inválido estructural →
  `SCHEMA_INVALID`/`SQLITE_ERROR` con exit 1. No se asumen columnas por defecto.

Columnas legacy conocidas (validadas por `test/stats-failures.test.js`): `session(id, parent_id,
title, directory, time_created, time_updated)`, `message(id, session_id, data)`,
`part(id, session_id, data, time_created)`. El mapeo semántico v2 a partir de las tablas
homónimas (`session_v2`, `session_message`, `session_part`) expone los mismos conceptos
(identidad, `parent_id`, `directory`, timestamps, `data` JSON) y se cubre con fixture propio.

### 3.4 Métricas y determinismo

Ventana: se incluyen sesiones con `time_created >= now - N*86400000` (`now` inyectable en el
núcleo; el CLI usa `Date.now()`).

Definiciones:

- `sessions.root`: sesiones con `parent_id` nulo o vacío; `sessions.child`: con `parent_id`.
- `assistantTurns`: filas de mensaje con `data.role === 'assistant'`.
- `toolCalls`: parts con `data.type === 'tool'`. Para `casd.baselineComparable`, un tool part con
  estado `completed` cuenta como `succeeded`, `error` o exit distinto de 0 como `failed`, y un
  estado no terminal presente (`pending`, `running`, etc.) como `unfinished`.
- Tokens: de `data.tokens` de mensajes assistant → `input`, `cacheRead` (`tokens.cache.read` o
  `tokens_cache_read` legacy), `output`, `reasoning`. `cacheWrite` (`tokens.cache.write` o
  `tokens_cache_write` legacy) NO se acumula en las métricas por sesión/proyecto/change: vive sólo
  en `casd.baselineComparable` (§3.6).
- `costUsd`: suma de `data.cost` de mensajes assistant (redondeo a 4 decimales).
- `durationMs`: por sesión, `max(0, time_updated - time_created)` para sesiones con al menos un
  turno assistant; `p50`/`p90` por rango más cercano (`ceil(p/100 * n)`-ésimo valor ordenado).
- `cacheHitRate`: `cacheRead / (input + cacheRead)` si el denominador > 0, si no `0`, redondeado
  a 4 decimales.
- Agrupación por proyecto: `directory` de la sesión normalizado a separadores `/`; las sesiones sin
  `directory` caen en `"(sin proyecto)"`.
- Atribución a change: si el `title` de la sesión contiene un slug conocido del proyecto (carpeta
  bajo `aspec/changes/` o `aspec/changes/archive/<fecha>-<slug>`), se atribuye al slug de match
  más largo; si no, va a la lista `unattributed` del proyecto (cantidad/totales) sin restarse de
  los totales del proyecto.
- Orden estable: `projects` por `project` ascendente (code-point), `changes` por `change`,
  `models` por id; sin `Date` en claves de orden ni valores no deterministas.

Contrato `--json` (aditivo y versionado):

```json
{
  "ok": true,
  "schemaVersion": 1,
  "scope": { "since": "90d", "pruneDays": 30, "schema": "v2" },
  "totals": {
    "sessions": { "root": 0, "child": 0 },
    "assistantTurns": 0,
    "toolCalls": 0,
    "tokens": { "input": 0, "cacheRead": 0, "output": 0, "reasoning": 0 },
    "costUsd": 0,
    "durationMs": { "p50": 0, "p90": 0 },
    "cacheHitRate": 0
  },
  "projects": [
    {
      "project": "D:/repo",
      "totals": { "sessions": { "root": 0, "child": 0 }, "assistantTurns": 0, "toolCalls": 0, "tokens": {}, "costUsd": 0, "durationMs": {}, "cacheHitRate": 0 },
      "changes": [{ "change": "slug", "totals": {} }],
      "unattributed": { "sessions": 0, "assistantTurns": 0, "costUsd": 0 },
      "models": ["provider/model"]
    }
  ],
  "memory": {
    "status": "ok|not-configured|error",
    "error": null,
    "active": 0,
    "superseded": 0,
    "rules": { "active": 0, "superseded": 0 },
    "decisions": { "active": 0, "superseded": 0 },
    "pruneCandidates": [{ "memory_key": "...", "type": "rule", "createdAt": "2026-01-01T00:00:00.000Z", "reason": "sin-citas" }]
  },
  "casd": {
    "baselineComparable": {
      "range": "90d",
      "sessions": 0,
      "prompts": 0,
      "steps": 0,
      "activeDays": 0,
      "tokens": { "input": 0, "output": 0, "reasoning": 0, "cacheRead": 0, "cacheWrite": 0 },
      "cost": 0,
      "tools": { "calls": 0, "succeeded": 0, "failed": 0, "unfinished": 0 },
      "modelsCount": 0
    },
    "reviewQueue": [{ "change": "slug", "project": "D:/repo", "sessions": 0, "turns": 0, "toolCalls": 0, "tokens": {}, "costUsd": 0, "models": [] }]
  }
}
```

`scope.db` no se expone con la ruta absoluta de origen para no filtrar el home en salidas
compartibles; si se quiere, se puede agregar `scope.dbName` (basename) cuando el contrato se
documente.

### 3.5 Minería de `.ancleto/memory.db`

`.ancleto/memory.db` es WAL persistente (`src/core/memory/database.js` fija `journal_mode = WAL`):
abrirla read-only directamente materializa `<db>-shm` y `<db>-wal` junto a la fuente. Por eso la
minería usa el MISMO camino de copia segura que `opencode.db`:

- Ruta fija: `join(process.cwd(), '.ancleto', 'memory.db')`, relativa al proyecto actual.
- Si no existe: `memory.status = "not-configured"` con conteos en 0 y `pruneCandidates: []`, sin
  fallar ni bajar el exit code.
- Si existe: copiar el archivo principal y, si existen, `<db>-wal` y `<db>-shm` a un directorio
  temporal propio; abrir la copia con `DatabaseSync(copyPath, { readOnly: true })`, ejecutar
  `PRAGMA query_only = ON` y `PRAGMA busy_timeout = 5000`; cerrar la copia y eliminar el temporal
  en `finally`. La base original y su directorio nunca se abren ni se tocan: no se crean sidecars
  nuevos junto a la fuente.
- Si la copia no contiene `memory_nodes`: `memory.status = "not-configured"` (sin fallar).
- Un error real de copia, apertura o consulta (p. ej. `SQLITE_BUSY`, archivo corrupto o lado WAL
  inconsistente) NO se reporta como `not-configured`: se emite `memory.status = "error"` con
  `memory.error` (mensaje), exit code `1` (fail-closed), y la salida humana/`--json` se emite igual
  con las métricas de opencode ya calculadas.
- Conteos: totales `active`/`superseded` y desglose `rules`/`decisions` por `type`/`status`.
- Candidatos de poda (`--prune-days`, default 30): nodos `type = 'rule'`, `status = 'active'`,
  `created_at` anterior a `now - pruneDays*86400000`, sin bloque `Refs:` en `content` y cuyo
  `memory_key` no aparece citado (por `memory_key` o `Refs:`) en el contenido de otro nodo activo.
  Ordenados por `memory_key`. Limitación documentada: la DB no registra accesos, así que "uso" se
  aproxima por citas de otros nodos activos; el resultado es una lista para revisión humana, nunca
  un borrado automático.

### 3.6 CASD y comparación con el baseline

El bloque `casd` no ejecuta LLM, no escribe en el proyecto (no toca `opencode.db`,
`.ancleto/memory.db` ni sus directorios; sólo usa temporales propios que elimina) ni aplica
cambios: prepara insumos para el loop offline (revisión → destilación → gate con
`scripts/eval-baseline.mjs`).

- `casd.baselineComparable` usa las mismas claves que `summarizeStats` de
  `scripts/eval-baseline.mjs` (`range`, `sessions`, `prompts`, `steps`, `activeDays`,
  `tokens.{input,output,reasoning,cacheRead,cacheWrite}`, `cost`, `tools.{calls,succeeded,failed,unfinished}`,
  `modelsCount`). `prompts` = mensajes con `data.role === 'user'`; `steps` = turnos assistant;
  `activeDays` = días UTC distintos con actividad; `tokens.cacheWrite` = suma de `tokens.cache.write`
  (v2) o `tokens_cache_write` (legacy) de mensajes assistant; `tools.succeeded` = tool parts
  `completed`; `tools.failed` = tool parts `error` o exit distinto de 0; `tools.unfinished` = tool
  parts en estado no terminal presente (`pending`, `running`, etc.). Se emite `null` sólo cuando la
  base realmente no puede derivar el campo (por ejemplo, ningún mensaje assistant expone cache
  write en la ventana o la base no tiene parts de tool); si el dato es derivable se emite su valor
  numérico, incluido `0`.
- Cómo comparar: correr `node scripts/eval-baseline.mjs --out baseline.json` (usa `opencode stats
  --days 30 --json` y `--project .`) y `ancleto telemetry --since 30d --json`; comparar campo a
  campo `baseline.statsProject.summary` (o `stats30d.summary` para toda la máquina) contra
  `casd.baselineComparable`. Las diferencias esperadas son de alcance: baseline incluye todo lo
  que cuenta `opencode stats`; telemetry agrupa por project/change sobre la DB y la ventana de
  sesiones creadas. La comparación es informativa para revisión humana, no un gate automático.
- `casd.reviewQueue`: candidatos ordenados de forma determinista (por `costUsd` descendente,
  desempate por `change` y `project`) con sus métricas para revisión/destilación offline.

## 4. Routing adaptativo por tiers (R3)

### 4.1 `src/core/tier-routing.js` (puro)

- No importa `node:child_process` ni fs; no declara `TIERS` ni `TIER_CHAINS`.
- Exporta `recommendTier({ risk, step })` → `{ tier, step, risk, reason }` y un resolvedor que
  delega en `resolveTierModels`/`model-catalog` (por ejemplo `resolveTierRouting({ risk, step,
  withModels })`), sin tocar tablas de modelos.
- `risk` válido: `low`, `medium`, `high`. Ausente o inválido se normaliza a `high` (fail-closed).
- Mapeo de pasos canónicos:
  - **Tier 0** (`state`, `pack`, `guard`, `verify`, `conformity`, `risk`, `archive`, `memory-fts`):
    siempre 0, sin modelo.
  - **Tier 1** (`triage`, `extract`, `summary`, `general`): 1 con riesgo `low`/`medium`; 2 con
    riesgo `high`.
  - **Tier 2** (`spec-authoring`, `implementation`, `tests`): 2 en cualquier riesgo.
  - **Tier 3** (`architecture-decision`, `seed-generation`): 3 siempre; `review`: 3 con riesgo
    `high` (incluido el default fail-closed), 2 con `low`/`medium`.
  - Desconocido: 3 con riesgo `high`, 2 con `low`/`medium`; nunca 0 ni 1.
- `reason` es un código determinista corto (p. ej. `tier-0-deterministic`, `tier-1-simple`,
  `tier-2-default`, `tier-3-high-risk-review`, `fail-closed-high-risk`, `fail-closed-unknown-step`).

### 4.2 Exposición aditiva

- `ancleto risk --json`: agrega `routing` al objeto existente. `step` derivado de
  `recommendedPath`: `fast-lane` → `general` (tier 1 con risk `low`); `spec-required` → `implementation`
  (tier 2 para `medium`/`high`). `risk` es el nivel calculado. Incluye `models` resuelto vía
  `resolveTierModels` para el tier resultante (best-effort: si la resolución falla o no hay
  catálogo, `models: null` y el resto del comando sigue igual). Todos los campos actuales
  (`ok`, `risk`, `recommendedPath`, `paths`, `signals`) mantienen nombre, tipo y valor.
- `ancleto state next --json`: agrega `routing` al objeto existente, con `risk` normalizado a
  `high` (fail-closed, `state` no conoce riesgo) y `step` derivado del próximo paso:
  `approve-contract` → `spec-authoring` (tier 2); `commit-checkpoint` → `implementation` (tier 2);
  `tester-pass` → `tests` (tier 2); `reviewer-verdict` → `review` (tier 3);
  `archive`/commits de cierre o `next: null` → `state`/`archive` (tier 0). Como el camino está
  medido en < 50 ms, `routing` en `state next` NO lee el catálogo y expone `models: null`.
  Se calcula en la capa CLI (`src/cli/commands/state.js`) para no tocar la firma pura de
  `nextAction`.
- Forma del campo nuevo:

```json
"routing": {
  "tier": 2,
  "step": "implementation",
  "risk": "medium",
  "reason": "tier-2-default",
  "models": null
}
```

Los tests exactos actuales (`test/cli-risk.test.js` con `deepEqual`, `test/cli-state.test.js`)
se actualizan agregando `routing` a la forma esperada sin alterar aserciones de campos
existentes; los payloads reales conservan sus campos actuales (en `risk`: `ok`, `risk`,
`recommendedPath`, `paths`, `signals`; en `state next`: `change`, `state`, `next`, `pendingGates`,
`parallelActions`, `events`, `inferred`) y ninguno agrega `schemaVersion`.

## 5. Allowlists y mirrors (R4)

- `agents/coder.md` y `agents/tester.md`: agregar `'ancleto telemetry*': allow` a su bloque bash
  junto a `ancleto risk*` / `conformity*`.
- `agents/documenter.md`: agregar `'ancleto telemetry*': allow` junto a sus allowlists actuales.
- `agents/technical-discovery.md` y `agents/technical-seed-writer.md`: no cambian;
  `@technical-discovery` sigue sin `ancleto risk*` ni `ancleto telemetry*`.
- No se editan los mirrors `.opencode/agents/*.md`: se regeneran con
  `node src/cli/index.js upgrade` y se verifica con `node src/cli/index.js check`.
- `test/content-guards.test.js` (expectativas de allowlists ~267–341) se actualiza para exigir
  `ancleto telemetry*` en coder/tester/documenter y su rechazo en `@technical-discovery`.
- `test/affected-tests.json` suma el mapeo de `src/core/telemetry.js` y
  `src/cli/commands/telemetry.js` a sus tests, `src/core/tier-routing.js` a
  `test/tier-routing.test.js` y los archivos con spawn a `test/windows-hide.test.js`.

## 6. Validación, archive y release 0.51.0

- Validaciones declaradas en `PRODUCT.md` → `## Project Commands`: `npm run lint` (eslint
  `src/ test/ scripts/`) y `npm test` (`node --test "test/*.test.js"`); no existe typecheck.
- Demostraciones: `node src/cli/index.js specs check`, `node src/cli/index.js check`,
  `npm pack --dry-run`, `node scripts/eval-baseline.mjs` (100% en verde).
- Release MINOR 0.51.0: `CHANGELOG.md`, `package.json` (`version`) y los dos campos root de
  `package-lock.json` (`version` y `packages[""].version`); sincronizar mirrors con
  `node src/cli/index.js upgrade`; verificar `check` sin drift.
- Promoción de decisiones: actualizar `Estado` a `aprobado` en `proposal.md ## Decisiones`
  (aprobación explícita de Damián en el brief) y archivar con
  `ancleto archive casd-telemetry-model-tiers --approve --allow-stale`. Los refs de las decisiones
  resuelven contra los titles de los deltas antes del merge y contra `aspec/specs/**` después.
- Commit final en la rama `feat/casd-telemetry-model-tiers`; sin `git push`, tags ni
  `npm publish`. JEV y `aspec/changes/ancleto-vscode-extension/` no se tocan.

## 7. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Copiar `opencode.db` (~18.5 GB) tarda y ocupa disco temporal | Copia única por invocación explícita; limpieza en `finally`; documentado en `--help`/mensaje; el comando no se llama automáticamente en otros comandos. |
| WAL inconsistente al copiar | Copiar `<db>-wal` y `<db>-shm` cuando existan; la apertura read-only falla cerrado (`SQLITE_ERROR`) si SQLite no puede resolverla. |
| Nombres de columnas v2 no relevados | Validación con `PRAGMA table_info` y fixture; si falta una columna requerida, fail-closed; nunca se abre la DB viva. |
| "Uso" de reglas no registrado en `.ancleto/memory.db` | Heurística determinista documentada (citas por otros nodos activos + antigüedad) y salida sólo como candidatos para revisión humana, nunca borrado. |
| `routing` aditivo rompe tests de forma exacta | Actualizar las expectativas `deepEqual` agregando el campo nuevo sin cambiar los campos existentes; los payloads conservan exactamente sus campos actuales. |
| `state next` excede 50 ms | `routing` es puro en CLI y no lee catálogo ni disco; modelos sólo se resuelven en `ancleto risk`. |
| `windowsHide` no se prueba visualmente en CI Linux | Guard estático sobre todos los call sites + test dinámico del plugin que captura opciones; opción inocua fuera de Windows. |
| Privacidad de telemetría | Todo es local, read-only sobre copia, sin red ni escritura; no se agrega telemetría remota. |
