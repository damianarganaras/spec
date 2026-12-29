# Design: Control plane determinista y fix de `seed-stale-material`

## 1. Arquitectura general

```
CLI (src/cli/index.js) — dispatch + HELP + SUBCOMMAND_HELP
 ├── `guard`   → src/cli/commands/guard.js   ── src/core/guard.js (evaluateGuard, evaluateSeedFreshness, parseProjectCommands)
 ├── `state`   → src/cli/commands/state.js   ── src/core/state.js
 ├── `verify`  → src/cli/commands/verify.js  ── src/core/validation-ledger.js
 │                                                ├── src/core/guard.js (parseProjectCommands)
 │                                                ├── src/core/affected-set.js (computeAffectedSet)
 │                                                └── src/core/test-selection.js (planTestSelection)
 ├── `archive` → src/cli/commands/archive.js  ── src/core/archive.js
 │                                                ├── src/core/specs-merge.js
 │                                                ├── src/core/discovery-freshness.js
 │                                                ├── src/core/state.js
 │                                                └── parser determinístico de `proposal.md ## Decisiones`
 └── `pack`    → src/cli/commands/pack.js     ── src/core/context-pack.js (STATE incluye state.js)

plugins/opencode/ancleto-guard.js
 ├── tool.execute.before → ancleto guard --json --command <cmd>  (reglas existentes, seed acotado)
 └── hook de finalización (fail-open) → registro en ledger / state next sin mutar prompt cacheado
```

Reglas de diseño:

- Lógica pura y testeable en `src/core/*`; los `src/cli/commands/*` sólo parsean flags con
  `flagValue` (`src/cli/lib/flags.js`), renderizan texto/JSON y fijan exit codes.
- Cero dependencias de runtime nuevas (`package.json` sin cambios en `dependencies`), ESM puro
  Node 24, compatible PowerShell 5.1 (sin `rg`), sin spawnear LLM ni tocar red.
- Rutas siempre relativas POSIX al root del proyecto; orden de arrays y JSON estable; sin
  timestamps ni valores aleatorios en archivos deterministas.
- Todo comando tiene `--help`/`-h` (STDOUT, exit 0, sin escrituras) integrado en
  `SUBCOMMAND_HELP` de `src/cli/index.js` y `HELP`.

## 2. Fix de `seed-stale-material`

### 2.1 Clasificación

`src/core/guard.js` agrega una noción determinista de operación:

- `closing` si el comando/acción evaluada corresponde a release/archivo:
  `git push`, `npm publish`, `ancleto archive`, o
  `ancleto state transition archive` (también `--action push`).
- `gate` si el llamador pasa `--gate`.
- `development` en cualquier otro caso (incluye comando vacío y comandos de lectura/test/lint/build).

La regla `seed-stale-material` (y `seed-missing`/`seed-unverified`, misma familia) evalúa:

| Contexto | Seed `MISSING`/`STALE material` |
|---|---|
| `gate` (`--gate`) | hallazgo bloqueante |
| `closing` | hallazgo bloqueante |
| `development` | hallazgo **no bloqueante** (`level: info`/`warn`, regla satisfecha), reporta estado e impacto |

`READY` y `STALE minor` pasan siempre. El cálculo de frescura sigue reutilizando
`src/core/discovery-freshness.js` (`isSeedGateBlocking`, `computeImpact`) sin duplicar reglas ni
regenerar el seed.

### 2.2 Propagación

- `evaluateSeedFreshness(input)` acepta `{ seed, gate, closing }` (o `context`) con defaults
  compatibles: sin `gate` ni `closing` explícitos se deriva `closing` de `command`/`action`.
- `evaluateGuard(input)` propaga `gate` y el contexto a la regla 5 y conserva la forma del
  reporte (`version`, `status`, `rules[]`, `findings[]`).
- `src/cli/commands/guard.js`: nuevo flag `--gate` (booleano) y lectura de `--command`/`--action`
  ya existentes; `--gate` se documenta en `GUARD_USAGE` y en `HELP` de `src/cli/index.js`.
- El plugin no cambia su invocación de `tool.execute.before`: sigue delegando en
  `ancleto guard --json --command <cmd>` y hereda la clasificación (comandos de desarrollo pasan).

## 3. Máquina de estados `ancleto state`

### 3.1 Modelo

Archivo: `aspec/changes/<slug>/.state.json` (oculto, contenido en el directorio del change para
viajar con el `move` del archive).

Estados ordenados:

`proposed → contracted → implementing → verifying → reviewing → archiving → archived`

Transiciones:

| Evento | Desde | Hacia | Gate humano (`--approve`) |
|---|---|---|---|
| `approve-contract` | `proposed` | `contracted` | sí |
| `commit-checkpoint` | `contracted` | `implementing` | no |
| `tester-pass` | `implementing` | `verifying` | no |
| `reviewer-verdict` | `verifying` | `reviewing` | no |
| `archive` | `reviewing` | `archiving` | sí |
| (finalización de `ancleto archive`) | `archiving` | `archived` | la del comando archive |

Forma del archivo (sin timestamps):

```
{
  "schemaVersion": 1,
  "change": "<slug>",
  "state": "<estado>",
  "events": [ { "event": "<evento>", "from": "<estado>", "to": "<estado>", "approved": true|false } ]
}
```

- Lectura de `.state.json` ausente ⇒ estado inferido `proposed` (no se crea el archivo en comandos
  read-only).
- JSON inválido o estado desconocido ⇒ fail-closed con error explícito, nunca se sobrescribe.
- Escritura atómica (archivo temporal + rename) solo en transiciones válidas y en la finalización
  de archive; ante transición inválida o gate sin `--approve`, cero escrituras y exit no-cero.
- `ancleto state`/`state next` con `--change` omitido resuelven el change activo de forma
  determinista (mismo criterio que `specs merge`: 0 o ≥2 coincidencias ⇒ fail-closed con mensaje).

### 3.2 `ancleto state next`

Lógica pura en `src/core/state.js`: `nextAction({ change, state })` devuelve:
`{ change, state, next: { action, event, gate, suggestedCommand, suggestedAgent } | null,
  pendingGates: [...] }` en orden estable.

| Estado actual | `event`/acción | Gate pendiente | Comando sugerido | Agente sugerido |
|---|---|---|---|---|
| `proposed` | `approve-contract` | `approve-contract` | `ancleto state transition approve-contract --change <slug> --approve` | orchestrator |
| `contracted` | `commit-checkpoint` | — | `ancleto state transition commit-checkpoint --change <slug>` | coder |
| `implementing` | `tester-pass` | — | `ancleto state transition tester-pass --change <slug>` | tester |
| `verifying` | `reviewer-verdict` | — | `ancleto state transition reviewer-verdict --change <slug>` | reviewer |
| `reviewing` | `archive` | `archive` | `ancleto archive <slug> --approve` | documenter |
| `archiving` | finalización de archive | — | `ancleto archive <slug> --approve` | documenter |
| `archived` | — (`null`) | — | — | — |

Sin subprocesos LLM ni red; objetivo medido < 50 ms en el repo (declarado como objetivo de
rendimiento medido y verificado por test, no como promesa de latencia).

## 4. Validation Ledger `ancleto verify --ledger`

Archivo: `aspec/changes/<slug>/validation-ledger.json`.

Flujo determinista:

1. Resolver el change (`--change` o change activo único; 0/≥2 ⇒ fail-closed).
2. Parsear `PRODUCT.md` → `## Project Commands` con `parseProjectCommands` de `src/core/guard.js`,
   conservando sólo las claves de validación declaradas (`lint`, `tests`, `format`, `typecheck`,
   `build`) y mapeando las omitidas a `not-configured`. Sin comandos declarados ⇒ fail-closed (sin
   bypass silencioso, alineado con la regla 1 del guard).
3. Sembrar `computeAffectedSet` con los archivos cambiados del change (git status/diff del
   worktree limitado al file-set del change; rutas POSIX relativas) y derivar la selección de
   pruebas con `planTestSelection` sobre `test/affected-tests.json`.
4. No ejecutar ningún comando declarado: en la compilación compile-only las entradas declaradas
   quedan `status: pending, exitCode: null`; las claves omitidas quedan `status: not-configured,
   exitCode: null`. Los estados `pass`/`fail` los registra más tarde la etapa de tester/coder o el
   hook del plugin. En ningún caso se lanza como subproceso texto de `PRODUCT.md`.
5. Escribir el ledger con orden estable y sin timestamps ni rutas absolutas:

```
{
  "schemaVersion": 1,
  "change": "<slug>",
  "commands": [
    { "name": "lint", "command": "npm run lint", "status": "pending", "exitCode": null, "tests": [] },
    { "name": "tests", "command": "npm test", "status": "pending", "exitCode": null,
      "affected": ["src/core/guard.js"], "tests": ["test/guard.test.js"] }
  ],
  "status": "pending"
}
```

- `--ledger` es obligatorio para `ancleto verify`; sin la flag devuelve uso y exit no-cero sin
  escribir. `--json` emite el mismo objeto parseable; sin `--json`, reporte legible por comando.
- El `status` global es `fail` si alguna entrada está en `fail`, `pass` si todas están en `pass` o
  `not-configured`, y `pending` en caso contrario; el CLI devuelve exit no-cero sólo ante `fail`.
- Módulo puro `src/core/validation-ledger.js` con runner inyectable para tests (la CLI nunca lo
  invoca); CLI en `src/cli/commands/verify.js`.

## 5. Archive determinista `ancleto archive`

### 5.1 Pipeline (fail-closed antes de cada escritura)

1. **Validación de entrada:** slug válido, cambio activo existente, target
   `aspec/changes/archive/YYYY-MM-DD-<slug>/` inexistente. `--approve` obligatorio: sin la flag,
   no se escribe nada (ni merge ni move) y se devuelve exit no-cero con instrucción explícita.
2. **Merge/sync de specs:** si el change tiene delta (`specs/<capability>/spec.md`), aplica la
   misma lógica determinista de `specs merge` (`parseDeltaSpec`/`mergeSpecText`), fail-closed ante
   conflictos. Sin delta (change de conformidad), valida la citation
   `spec:<capability>#<requirement>` si existe y no modifica specs; si la cita no resuelve, falla
   cerrado.
3. **Preflight:**
   - Gate de frescura del seed: reutiliza `src/core/discovery-freshness.js`; seed `MISSING` o
     `STALE material` bloquea, salvo `--allow-stale` (queda registrado en el reporte). `--allow-stale`
     no exime ningún otro gate.
   - Keywords canónicos: reutiliza la validación de `specs check` sobre specs canónicos y deltas.
4. **Extracción y preflight de candidatos de promoción** (read-only, ver 5.2).
5. **Move:** mueve el directorio completo de `aspec/changes/<slug>/` a
   `aspec/changes/archive/YYYY-MM-DD-<slug>/` sin alterar sus archivos, salvo `.state.json`
   finalizado en `archived`. Crea `archive/` si falta. Si el move falla se reporta el estado
   parcial (merge aplicado pero no archivado) con exit no-cero, sin afirmar archivado.

Salida: texto legible o JSON parseable con `{ change, approved, allowStale, merged, preflight,
candidates, archivedTo, state }`. Exit 0 solo si todo completó.

### 5.2 Candidatos de promoción (`proposal.md ## Decisiones`)

Parser determinístico en `src/core/archive.js` que reutiliza las reglas vigentes de
`memory-ops#Promoción al archivar sólo de decisiones duraderas aprobadas`:

- Extrae los bloques de seis campos (`memory_key`, `Elección`, `Descartado`, `Justificación`,
  `Refs`, `Estado`).
- Es candidato sólo un bloque con `memory_key` propia y `Estado: aprobado`.
- Forma de una línea y estados distintos de `aprobado` (`propuesto`, `enmendado`, `descartado`)
  no son candidatos; se reportan como omitidos con motivo.
- Preflight del lote completo antes de mover: claves únicas en el lote, refs presentes y
  resolubles (`spec:<capability>#<requirement>` o `path:` existente fuera del change), sin `path:`
  dentro de `aspec/changes/<slug>/`, sin candidatos de sesión. Cualquier violación ⇒ cero
  candidatos válidos, change **no archivado**, reporte por bloque con ubicación y motivo, exit
  no-cero.
- Cero candidatos válidos ⇒ `candidates: []`, el archive continúa.
- El comando **no** escribe `.ancleto/memory.db` ni invoca al modelo.

### 5.3 Integración con estado

- `ancleto archive --approve` deja `.state.json` en `archived` dentro del directorio movido,
  registrando el evento `archive` aprobado (`reviewing → archiving → archived` o `archiving →
  archived` si ya estaba en `archiving`).
- Cualquier fallo previo al move deja `.state.json` sin cambios en su estado.

## 6. `ancleto pack` — sección `STATE`

`src/core/context-pack.js` importa `readState` de `src/core/state.js` (sin spawn) y en la sección
`STATE` agrega una línea estable con el change activo (o `--change`), su estado actual, gates
pendientes y la próxima acción sugerida. Sin `.state.json`, declara explícitamente `proposed`
inicial sin crear el archivo. El orden de secciones, presupuesto y salida byte a byte no cambian.

## 7. Plugin OpenCode no invasivo

- `setup`/`server` conservan `tool.execute.before` actual (delegación a `ancleto guard`).
- Se agrega un hook de finalización (en `server`: `tool.execute.after`; en `setup`: el hook
  equivalente si el runtime lo expone, registrado dentro de try/catch):
  - Si el comando ejecutado coincide con un comando de validación declarado en `PRODUCT.md` →
    `## Project Commands`, registra el resultado en el Validation Ledger vía CLI/core con
    timeout acotado y fail-open.
  - Expone `state next` (sólo lectura, vía CLI) cuando el host lo solicite, sin inyectar ese texto
    en el prefijo del system prompt.
- Garantías: cualquier error del hook after se ignora (`console.warn` opcional) y nunca bloquea ni
  modifica el resultado del comando; no muta archivos de prompt/tools/`opencode.json`; no agrega
  timestamps ni texto variable al contexto cacheado; `options.enabled === false` desactiva ambos
  hooks.
- `plugins/opencode/README.md` documenta el comportamiento y la medición; tests en
  `test/guard-plugin.test.js`.

## 8. Allowlists de agentes

Cambios en frontmatter de `agents/` (los mirrors `.opencode/agents/` los regenera
`ancleto upgrade`, nunca se editan a mano):

- `@coder`: `'ancleto state*': allow`, `'ancleto verify*': allow`.
- `@tester`: `'ancleto state*': allow`, `'ancleto verify*': allow`.
- `@documenter`: `'ancleto state*': allow`, `'ancleto archive*': allow`.
- `@technical-discovery`: solo `'ancleto state': allow` y `'ancleto state next*': allow`; se
  preservan `'*': deny` inicial y deny-lists de metacaracteres/encadenamiento
  (`*&&*`, `*;*`, `*|*`, `*>*`, `*<*`, `` *`* ``, `*$(*`) posteriores. No recibe `state transition`,
  `verify*` ni `archive*`.
- Todos los agentes con bash conservan sus deny-lists de `*git push*`, `*npm publish*`, `*az *`,
  `*rm -rf*` y ramas protegidas en orden last-match-wins.
- Agentes sin bash (`orchestrator`, `reviewer`, `spec-writer`, `memory-keeper`) no reciben
  allowlists.

## 9. Release `0.48.0` y mirrors

- `package.json` `version` y `package-lock.json` (solo `version` raíz y `packages[""].version`) a
  `0.48.0`; sección `## [0.48.0]` en `CHANGELOG.md`.
- Mirrors sincronizados con `node src/cli/index.js upgrade` (sin `--tier`) y verificados con
  `check` (sin drift). `README.md`, `README.es.md` y `plugins/opencode/README.md` documentan los
  comandos nuevos.
- Todo commiteado en `feat/deterministic-control-plane-state-archive`; sin `git push` ni
  `npm publish`.

## 10. Testing

- Suites unitarias por core (`test/state.test.js`, `test/validation-ledger.test.js`,
  `test/archive.test.js`, extensiones en `test/guard.test.js`, `test/context-pack.test.js`) con
  dependencias inyectadas (git, comandos, filesystem temporal).
- Suites de contrato CLI (`test/cli-state.test.js`, `test/cli-verify.test.js`,
  `test/cli-archive.test.js`, `test/cli-guard.test.js`) reutilizando `run` y `withDir` de
  `test/support/cli.js` por ruta relativa.
- `test/guard-plugin.test.js` cubre el hook after fail-open y la inmutabilidad de prompt/tools.
- `test/delta-spec-structure.test.js` y `specs check --change` validan los deltas.
- `test/affected-tests.json` agrega couplings para archivos y suites nuevos.
- E2E: no viable (herramienta CLI sin comportamiento web visible; no hay herramienta E2E
  declarada en `.ancletorc` ni en `PRODUCT.md ## Project Commands`).
