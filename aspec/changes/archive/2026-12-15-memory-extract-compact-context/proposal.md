# Proposal: Ola 1 Bloque 2 — extraer `memory` (Strangler Fig), `working-context` compacto y CLI `memory search` / `record`

## Clasificación

**Funcional con delta `ADDED` + `MODIFIED`.** Se compacta el render público de `.ancleto/working-context.md`
(`buildWorkingContext` / `renderWorkingContextBlock`), se exponen por CLI dos operaciones ya existentes
del engine (`searchMemory`, `recordNode`) y se extrae el bloque `memory` del CLI a un módulo dedicado,
con tests aislados y mapeo en `test/affected-tests.json`.

## Intención

1. Sacar el bloque de comandos `memory` de `src/cli/index.js` a `src/cli/commands/memory.js` reutilizando
   `src/cli/lib/flags.js` (`flagValue`) y manteniendo **0 dependencias externas**, para reducir el
   monolito del CLI y aislar la suite de tests de memoria.
2. Eliminar el truncado silencioso de reglas activas del working-context: las reglas críticas
   (`memory.criticalKeys`) se renderizan en prosa completa y el resto de las reglas activas como
   índice compacto `- [key]` sin prosa, reduciendo el tamaño de `.ancleto/working-context.md`.
3. Exponer por CLI `ancleto memory search` y `ancleto memory record`, reutilizando las operaciones
   existentes del engine y manteniendo intacto el contrato del MCP `ancleto-memory` (3 tools:
   `searchMemory`, `recordRule`, `recordDecision`).

## Contexto

- `.ancleto/working-context.md` mide hoy ~16.188 B con 30 reglas omitidas por el presupuesto
  (`maxTokens` default 4000 → 16.000 caracteres). El render actual emite prosa completa por regla y
  corta las que no entran, dejando reglas activas fuera del bloque.
- `searchMemory` y `recordNode` ya existen en `src/core/memory/engine.js`; el MCP los expone vía
  `src/core/memory/tools.js`, pero el CLI no ofrece subcomandos para invocarlos.
- `src/cli/index.js` concentra el dispatch, la ayuda global y los handlers de `memory`; el bloque
  `memory` es candidato natural a la extracción Strangler Fig iniciada en el Bloque 1 (`discovery`).
- `test/support/cli.js` ya existe (Bloque 1) para helpers compartidos fuera del glob `test/*.test.js`.

## Alcance

### Entregable A — Extracción Strangler Fig del bloque `memory`

- `src/cli/commands/memory.js` es dueño de los handlers de `memory` y de `MEMORY_USAGE` (sin
  dependencias externas; sólo builtins de Node y módulos internos), reutilizando `flagValue` de
  `src/cli/lib/flags.js`.
- `src/cli/index.js` conserva dispatch y ayuda global; el guard central de `--help`/`-h` sigue
  aplicando a `memory --help` y `memory <subcomando> --help` sin ejecutar handlers.
- Los tests CLI de `memory` se mueven de `test/cli.test.js` a `test/cli-memory.test.js`, importando
  `test/support/cli.js`.
- `test/affected-tests.json` mapea `src/cli/commands/memory.js` y `src/cli/index.js` hacia
  `test/cli-memory.test.js`; `test/test-selection.test.js` y `test/linter-config.test.js` pasan sin
  directivas `eslint-disable`.

### Entregable B — `working-context.md` compacto + CLI `memory search` / `record`

- `buildWorkingContext` (sólo ese camino, con wrapper público `renderWorkingContextBlock`) mantiene
  la estructura XML, el orden determinístico y la política de refresh intactos.
- Las reglas críticas (`required`, derivadas de `memory.criticalKeys`) se renderizan en prosa
  completa y siguen siendo fail-closed (si faltan o no entran, la generación falla nombrando la
  `memory_key`).
- El resto de las reglas activas se renderizan como índice compacto `- [memory_key]` sin prosa,
  eliminando el truncado silencioso de reglas activas en presupuestos finitos normales.
- En límites extremos donde ni el índice compacto entra, se conserva el literal de
  `<ContextOverflowWarning>` (`${omitted} rules omitted.`) y la ausencia de `searchMemory` exigida
  por `test/content-guards.test.js`; el aviso sólo aplica a reglas no requeridas.
- `ancleto memory search` expone `searchMemory` (preview por defecto, `--expand`, `--keys`,
  `--required`, `--type`, `--limit`, `--json`) y es una superficie estrictamente read-only.
- `ancleto memory record` expone `recordNode` (`memory_key`, `--type`, `--content`, `--justification`,
  `--scope`, `--json`), con validación fail-closed de refs y refresh del working-context coherente
  con el camino de escritura vigente.
- `MEMORY_USAGE` documenta ambos subcomandos y su pin de texto en tests se actualiza.
- El MCP `ancleto-memory` conserva sus 3 tools y sus contratos sin cambios.

### Entregable C — Gates, métricas y cierre

- Gates post-última-edición: `npm run lint`, `node --test "test/*.test.js"` (pass/skipped/fail y
  duración ms exactos), `node src/cli/index.js check`, `node src/cli/index.js specs check` y
  `node src/cli/index.js discovery --check` (sólo observación, sin regenerar seed).
- Baseline read-only con `scripts/eval-baseline.mjs` a
  `C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola1-memory/baseline-t3-memory.json` y `.md`.
- Métricas de reducción vs T2 (`src/cli/index.js` 5.490 líneas, `test/cli.test.js` 8.449 líneas,
  `.ancleto/working-context.md` 16.188 B).
- Actualización de `aspec/backlog.md` con el cierre de Ola 1 Bloque 2.
- Revisión completa con `@reviewer` hasta `APPROVE`; sync/archive de specs y reporte/handoff.

## Requisitos

- El comportamiento existente de todos los subcomandos `memory` (args, flags, exit codes, stdout y
  stderr, guard de ayuda) se conserva tras la extracción.
- Los artifacts `specs/` del change documentan la compactación, los dos subcomandos nuevos, la
  compatibilidad MCP y la extracción modular/tests.
- `test/affected-tests.json` mantiene el esquema `{ "version": 1, "always": [...], "couplings": [...] }`
  y apunta al test correcto para los cambios en el módulo extraído y en el dispatch.

## No objetivos

- No migrar los 94 guards `C2` de `test/content-guards.test.js` (Ola 2 / próximo bloque). Sólo se
  toca el guard puntual acoplado a `working-context`/`memory` si fuera imprescindible y se documenta.
- No podar `agents/orchestrator.md`.
- No regenerar el technical seed (`docs/technical-discovery/`).
- No tocar `JEV` ni `aspec/changes/ancleto-vscode-extension/`.
- No agregar dependencias externas de runtime.
- No hacer `git push` ni release npm.

## Riesgos

- **Guards acoplados:** `test/content-guards.test.js` aserta el literal `${omitted} rules omitted.`
  en `engine.js` y ausencia de `searchMemory`; cualquier edición del template debe preservar ambos
  o se rompe el guard.
- **Tests semánticos acoplados:** `memory-engine`, `working-context`, `cli` y `repair-refs` pueden
  asumir prosa completa por regla; se actualizan junto con el render.
- **Delta `MODIFIED`:** `applyModified` reemplaza el bloque entero; cada requirement `MODIFIED` debe
  incluir cuerpo y todos sus escenarios completos.
- **Pin de `MEMORY_USAGE`:** el test pinea el texto exacto por stderr; agregar los subcomandos exige
  actualizar el pin en el mismo cambio.
- **Presupuesto extremo:** si el índice compacto tampoco entra, el aviso debe seguir siendo accionable
  y determinístico sin filtrar `searchMemory`.

## Autorización de paths

Permitidos para este change:

- `aspec/changes/memory-extract-compact-context/**`
- `src/cli/commands/memory.js` (nuevo)
- `src/cli/index.js`
- `src/core/memory/engine.js`
- `src/core/memory/working-context.js`
- `test/cli-memory.test.js` (nuevo)
- `test/cli.test.js`
- `test/support/cli.js` (reutilización; cambios mínimos si hiciera falta)
- `test/memory-engine.test.js`
- `test/mcp.test.js` (sólo la aserción acoplada al render compacto del working-context)
- `test/working-context.test.js`
- `test/repair-refs.test.js`
- `test/content-guards.test.js` (sólo el guard puntual acoplado, si aplica)
- `test/affected-tests.json`
- `test/test-selection.test.js` (sólo si un pin de selección lo requiere)
- `test/linter-config.test.js` (sólo si un pin lo requiere)
- `aspec/specs/**` (sólo vía sync/archive del delta)
- `aspec/backlog.md`

Fuera de autorización: `agents/orchestrator.md`, `docs/technical-discovery/**`, `JEV/**`,
`aspec/changes/ancleto-vscode-extension/**`, `package.json` (salvo que un gate lo exija y se
justifique), cualquier push o release.

## Decisiones

- **memory_key:** working-context-compact-index
  **Elección:** reglas críticas (`required`) en prosa completa y el resto de reglas activas como índice compacto `- [key]` sin prosa, dentro de la misma estructura XML y orden determinístico.
  **Descartado:** aumentar el presupuesto por defecto o seguir truncando reglas activas con el aviso.
  **Justificación:** elimina el truncado silencioso de reglas activas y reduce sustancialmente `.ancleto/working-context.md` sin perder el acceso recuperable por `memory search` ni relajar el fail-closed de las críticas.
  **Refs:** `spec:memory-engine#Conjunto crítico estable del working-context`, `path:src/core/memory/engine.js`, `path:test/working-context.test.js`
  **Estado:** propuesto

- **memory_key:** memory-cli-strangler-extraction
  **Elección:** extraer los handlers y `MEMORY_USAGE` de `memory` a `src/cli/commands/memory.js`, reutilizando `flagValue` de `src/cli/lib/flags.js`, con 0 dependencias externas.
  **Descartado:** mantener el bloque dentro de `src/cli/index.js` o introducir un framework de CLI.
  **Justificación:** reduce el tamaño del monolito siguiendo el patrón Strangler Fig del Bloque 1, aísla los tests de memoria y preserva el contrato de runtime sin dependencias.
  **Refs:** `path:src/cli/index.js`, `path:src/cli/lib/flags.js`, `path:test/support/cli.js`
  **Estado:** propuesto

- **memory_key:** memory-cli-search-record-surface
  **Elección:** exponer `ancleto memory search` y `ancleto memory record` como envoltorios finos de `searchMemory` y `recordNode`, con salida humana y `--json`.
  **Descartado:** crear operaciones nuevas en el engine o duplicar la lógica del MCP.
  **Justificación:** reutiliza el camino único del engine (incluida la validación de refs y el refresh del working-context) y mantiene compatibilidad total con el MCP `ancleto-memory`.
  **Refs:** `path:src/core/memory/engine.js`, `path:src/core/memory/tools.js`
  **Estado:** propuesto

- **memory_key:** overflow-warning-extreme-only
  **Elección:** conservar `<ContextOverflowWarning>` con el literal `${omitted} rules omitted.` y sin nombrar `searchMemory` sólo para límites extremos donde el índice compacto tampoco entra.
  **Descartado:** eliminar el template de aviso o cambiar su texto.
  **Justificación:** mantiene el fail-closed accionable y los guards de contenido vigentes sin romper contratos existentes.
  **Refs:** `spec:memory-engine#Aviso de overflow accionable para el orquestador`, `path:test/content-guards.test.js`
  **Estado:** propuesto
