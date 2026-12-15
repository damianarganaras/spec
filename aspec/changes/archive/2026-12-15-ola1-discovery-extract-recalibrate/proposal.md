# Proposal: Ola 1 Bloque 1 — extraer `discovery` (Strangler Fig) y recalibrar `discovery --check`

## Clasificación

**Funcional con delta `MODIFIED`.** Se modifica el comportamiento público de `ancleto discovery --check`
(clasificación estructural de áreas raíz y flags opt-in `--gate` / `--allow-stale`) y la ayuda de
`discovery --help`, además de una extracción arquitectural sin cambio de contrato persistido.

## Problema

- `src/cli/index.js` concentra el bloque completo de `discovery` (walk de sources, normalización
  semántica, `computeImpact`, `checkDiscovery`, renderizado y parsing de flags), con `flagValue`
  acoplado a `memory`, `stats` y `judge`. `test/cli.test.js` duplica el algoritmo de normalización
  del `package.json` y concentra helpers y pruebas de discovery.
- `computeImpact` marca como material cualquier área raíz nueva o eliminada, aunque el área sea un
  archivo raíz no material (`.ancleto-writer.json`, `package-lock.json`, `CHANGELOG.md`, `README.md`,
  `NOTES.md`, `.ancletorc`) o un directorio no estructural (`docs`). Sobre este checkout eso produce
  falsos positivos `materialReasons` y `impact: material`.
- `discovery --check` es sólo advisory (siempre exit code 0) y no ofrece un modo opt-in para usarlo
  como gate en CI sin cambiar el comportamiento por defecto.

## Propuesta

### Entregable A — extracción Strangler Fig

- Lógica pura de frescura, impacto, clasificación estructural y normalización semántica en
  `src/core/discovery-freshness.js` (`isMaterialFile`, `MATERIAL_FILE_RES`, `areaOf`,
  `isStructuralArea`, `computeImpact`, `affectedDocsFor` y normalización del `package.json` raíz),
  con 0 dependencias externas y exports testeables por unidad.
- Comando CLI extraído a `src/cli/commands/discovery.js`.
- Helper compartido `flagValue` en `src/cli/lib/flags.js`, reutilizado por `memory`, `stats`,
  `judge` y `discovery` sin romper sus invocaciones actuales.
- Helpers de test CLI centralizados en `test/support/cli.js` (fuera del glob `test/*.test.js`),
  preservando el aislamiento de `ANCLETO_PROJECTS_FILE` y `HOME` para ejecución paralela segura.
- Tests de discovery movidos de `test/cli.test.js` a `test/cli-discovery.test.js`; tests unitarios
  directos de la lógica pura en `test/discovery-freshness.test.js`; eliminación de la duplicación
  del algoritmo de normalización en el fixture de `test/cli.test.js`.
- `test/affected-tests.json` actualizado con el coupling de `src/cli/commands/discovery.js`,
  `src/cli/index.js` y `src/core/discovery-freshness.js` hacia `test/cli-discovery.test.js` y
  `test/discovery-freshness.test.js`, verificando `test/test-selection.test.js` y
  `test/linter-config.test.js`.

### Entregable B — recalibración de `discovery --check`

- `isStructuralArea` distingue áreas estructurales de derivadas/config:
  - un área que es archivo raíz (sin descendientes `area/`) es estructural sólo si
    `isMaterialFile(area)` es verdadero;
  - un área que es directorio raíz es estructural por defecto, salvo un set explícito de
    directorios no estructurales que incluye al menos `docs`.
- El filtro se aplica únicamente en los loops de áreas nuevas y eliminadas de `computeImpact`.
  No cambia el esquema de `.discovery-state.json` (`version: 1`, `ruleVersion: 2`), ni la lectura
  de estados previos, ni la materialidad por archivo, ni `affectedDocs`.
- Flags opt-in `--gate` y `--allow-stale`:
  - sin `--gate`, `discovery --check` conserva el comportamiento advisory actual (exit 0 y JSON
    existente);
  - con `--gate`, sale con exit code no-cero cuando el resultado es bloqueante (`state: MISSING` o
    `state: STALE` con `impact: material`; el seed ausente o el estado persistido ilegible/ausente
    caen en estos estados según la spec);
  - con `--gate --allow-stale`, sale con exit 0 incluso ante un resultado bloqueante y deja
    constancia explícita en el JSON (`acknowledged: true`);
  - `--allow-stale` sin `--gate` no altera el exit code advisory.
- Ambos flags se documentan en `ancleto discovery --help`.

### Entregable C — validación y cierre

- Tests acoplados actualizados (un archivo raíz no material deja de disparar `material`), manteniendo
  verdes `Dockerfile`, `lib/`, `package.json`, cambios materiales en `src/`,
  `test/discovery-glob.test.js`, `test/discovery-topology.test.js` y `test/content-guards.test.js`.
- Verificación real sobre este checkout y gates declarados, snapshot comparativo T2 con
  `scripts/eval-baseline.mjs`, actualización de `aspec/backlog.md`, `@reviewer APPROVE`, archive del
  change con merge de specs canónicas y handoff a Marley por Orca.

## Capability

- `cli-diagnostics` — `aspec/specs/cli-diagnostics/spec.md`:
  - Requirement `Manejo de \`--help\` sin ejecución en subcomandos que mutan estado`
  - Requirement `Clasificación determinista de frescura del seed en discovery --check`

Los specs canónicos se actualizan sólo al archivar/sincronizar el change.

## Decisiones

- **memory_key:** ola1-discovery-structural-area-filter
  **Elección:** `isStructuralArea` filtra sólo los loops de áreas nuevas/eliminadas de `computeImpact`, con set explícito de directorios no estructurales (`docs` al menos).
  **Descartado:** filtrar archivos individuales por área, cambiar `isMaterialFile`, agregar `ruleVersion: 3` o un esquema nuevo de estado.
  **Justificación:** elimina falsos positivos de materialidad en áreas raíz sin tocar la materialidad por archivo, la lectura de estados previos ni `affectedDocs`; el estado persistido sigue crudo y compatible.
  **Refs:**
  - spec:cli-diagnostics#Clasificación determinista de frescura del seed en discovery --check
  - change:ola1-discovery-extract-recalibrate
  - path:src/core/discovery-freshness.js
  - path:src/cli/commands/discovery.js
  **Estado:** propuesto

- **memory_key:** ola1-discovery-gate-opt-in
  **Elección:** `--gate` bloqueante sólo para `MISSING` y `STALE` con `impact: material`; `--allow-stale` lo convierte en exit 0 con `acknowledged: true`.
  **Descartado:** bloquear también `PARTIAL`, hacer bloqueante el comportamiento por defecto o exigir `--gate` para reportar estados.
  **Justificación:** mantiene 100 % advisory el default, ofrece un gate CI opt-in y deja constancia explícita cuando se acepta un seed bloqueante; `PARTIAL` no figura como ausente/corrupto en el brief.
  **Refs:**
  - spec:cli-diagnostics#Clasificación determinista de frescura del seed en discovery --check
  - spec:cli-diagnostics#Manejo de `--help` sin ejecución en subcomandos que mutan estado
  - change:ola1-discovery-extract-recalibrate
  **Estado:** propuesto

- **memory_key:** ola1-discovery-extraction-boundaries
  **Elección:** lógica pura en `src/core/discovery-freshness.js`, comando en `src/cli/commands/discovery.js` y `flagValue` compartido en `src/cli/lib/flags.js`.
  **Descartado:** mover todo discovery a un único módulo CLI, dejar `flagValue` duplicado dentro de discovery o extraer helpers de test fuera de `test/support/`.
  **Justificación:** separa lógica unit-testable de la capa CLI, elimina el acoplamiento de `flagValue` con `memory`/`stats`/`judge` y mantiene helpers de test fuera del glob `test/*.test.js`.
  **Refs:**
  - change:ola1-discovery-extract-recalibrate
  - path:src/core/discovery-freshness.js
  - path:src/cli/commands/discovery.js
  - path:src/cli/lib/flags.js
  - path:test/support/cli.js
  **Estado:** propuesto

## Fuera de alcance

- Extracción de `working-context.md` y `memory`.
- Migración de los 94 guards `C2` de `test/content-guards.test.js` y poda de `agents/orchestrator.md`
  (sólo se toca un guard si estuviera directamente acoplado a la recalibración, documentándolo).
- Regenerar el technical seed (`docs/technical-discovery/`).
- JEV y `aspec/changes/ancleto-vscode-extension/`.
- `git push` y publicación npm.

## Riesgos y mitigación

- El movimiento de tests puede romper el descubrimiento de la suite o el aislamiento paralelo:
  mitigación centralizando helpers en `test/support/cli.js` y ejecutando la suite declarada con
  rutas explícitas.
- Un cambio de comportamiento en `computeImpact` puede afectar estados legacy: mitigación limitando
  el filtro a áreas nuevas/eliminadas, sin tocar esquema ni hashes, y manteniendo escenarios previos.
- Falsos negativos al filtrar áreas no estructurales: mitigación preservando la materialidad por
  archivo con `isMaterialFile` (Dockerfile, package.json, entrypoints siguen siendo materiales).

## Validación planificada

- Gates declarados en `PRODUCT.md`: `npm run lint`, `node --test "test/*.test.js"`,
  `node src/cli/index.js check`, `node src/cli/index.js specs check`,
  `node src/cli/index.js discovery --check`.
- Verificación en este checkout: `state: STALE`, `impact: minor`, `recommendedAction: continue` sin
  `materialReasons` falsos; `--gate` con exit 0 en estado minor; fixture temporal material con
  `--gate` exit != 0 y `--gate --allow-stale` exit 0.
- Snapshot T2 con `scripts/eval-baseline.mjs` y actualización de `aspec/backlog.md`.
- E2E no viable: el change afecta la CLI y no comportamiento web visible; la suite declarada es
  `node --test`.

## Rutas autorizadas

- `src/core/discovery-freshness.js` (nuevo)
- `src/core/discovery-state.js`, `src/core/discovery.js`, `src/core/discovery-glob.js` (sólo si el
  movimiento lo requiere sin cambiar comportamiento)
- `src/cli/index.js`
- `src/cli/commands/discovery.js` (nuevo)
- `src/cli/lib/flags.js` (nuevo)
- `test/support/cli.js` (nuevo)
- `test/cli.test.js`, `test/cli-discovery.test.js` (nuevo), `test/discovery-freshness.test.js` (nuevo)
- `test/affected-tests.json`
- `aspec/changes/ola1-discovery-extract-recalibrate/**`
- `aspec/specs/cli-diagnostics/spec.md` (sólo vía sync/archive del delta)
- `aspec/backlog.md`
