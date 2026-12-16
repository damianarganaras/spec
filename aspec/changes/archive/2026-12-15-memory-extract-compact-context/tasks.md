# Tasks: memory-extract-compact-context

## 0. Preparación y verificación de artifacts

- [x] 0.1 Verificar rama `feat/ola1-memory-compact-context` con base `origin/main` `976fa95` y `git status --short` sin cambios ajenos al change.
- [x] 0.2 Confirmar que `proposal.md` declara autorización de paths, no objetivos y decisiones; y que los tres deltas (`memory-engine`, `memory-ops`, `cli-diagnostics`) usan keywords canónicos (`Requirement`, `Scenario`, `SHALL`, `WHEN`/`THEN`/`AND`).
- [x] 0.3 Confirmar que todo requirement `## MODIFIED Requirements` incluye cuerpo completo y todos sus escenarios (el merge reemplaza el bloque entero).

## 1. Token de test automation (política del change)

- [x] 1.1 Registrar explícitamente: `E2E no viable: proyecto CLI sin aplicación web arrancable ni herramienta E2E declarada; la validación usa node:test (node --test "test/*.test.js").`

## 2. Implementación A — extracción Strangler Fig del bloque `memory`

- [x] 2.1 Crear `src/cli/commands/memory.js` con los handlers de `memory`, `MEMORY_USAGE` y el despacho de subcomandos de memoria, reutilizando `flagValue` de `src/cli/lib/flags.js`, sin dependencias externas y sin `eslint-disable`.
- [x] 2.2 Reducir `src/cli/index.js` a dispatch de nivel superior, ayuda global y guard central de `--help`/`-h`, importando el módulo extraído sin duplicar handlers ni `MEMORY_USAGE`.
- [x] 2.3 Mover los tests CLI de `memory` desde `test/cli.test.js` hacia `test/cli-memory.test.js`, importando helpers desde `test/support/cli.js` por ruta relativa y sin duplicar cobertura.
- [x] 2.4 Actualizar `test/affected-tests.json` para mapear `src/cli/commands/memory.js` y `src/cli/index.js` hacia `test/cli-memory.test.js` respetando el esquema `{ "version": 1, "always": [], "couplings": [] }`.
- [x] 2.5 Verificar que `test/test-selection.test.js` y `test/linter-config.test.js` pasan sin `eslint-disable` y que el guard de ayuda de `memory` conserva su comportamiento.

## 3. Implementación B — `working-context.md` compacto

- [x] 3.1 Cambiar únicamente `buildWorkingContext` en `src/core/memory/engine.js` (y el render en `src/core/memory/working-context.js` si corresponde) para renderizar reglas críticas (`required`) en prosa completa y el resto de reglas activas como índice compacto `- [memory_key]` sin prosa.
- [x] 3.2 Mantener intactos el wrapper público `renderWorkingContextBlock`, la estructura XML (`<ProjectMemoryRules>` / etiqueta no confiable / cierre), el orden determinístico, el filtro por scope y la política de refresh (`renderWorkingContextBlock` / `refreshWorkingContextOnWrite`).
- [x] 3.3 Eliminar el truncado silencioso de reglas activas en presupuestos finitos normales: toda regla activa SHALL aparecer al menos como entrada de índice cuando el índice compacto entra en el presupuesto.
- [x] 3.4 Mantener el fail-closed de reglas críticas (error nombrando la `memory_key` si falta o no entra como prosa) y el literal de `<ContextOverflowWarning>` (`${omitted} rules omitted.`) sin mencionar `searchMemory` para límites extremos, preservando el guard de `test/content-guards.test.js` (sólo tocar ese guard si es imprescindible y documentarlo).
- [x] 3.5 Actualizar los tests semánticos acoplados de `working-context` y `memory-engine` al nuevo formato compacto (críticas en prosa, no críticas en índice, sin truncado silencioso, overflow extremo y wrapped XML).

## 4. Implementación B — CLI `memory search` / `memory record`

- [x] 4.1 Agregar `ancleto memory search` en `src/cli/commands/memory.js` delegando en `searchMemory` con `--query`/posicional, `--type`, `--limit`, `--expand`, `--keys`, `--required`, `--json`, abriendo la base en modo read-only `{ readonly: true, migrate: false }` y sin crear `.ancleto/`.
- [x] 4.2 Agregar `ancleto memory record <memory_key> --type <rule|decision> --content <texto> [--justification <texto>] [--scope <project|feature|task>] [--json]` delegando en `recordNode` con `source: "cli:record"`, validación fail-closed de refs y refresh del working-context vía el camino existente.
- [x] 4.3 Actualizar `MEMORY_USAGE` con ambos subcomandos y actualizar el pin exacto de `MEMORY_USAGE` en `test/cli-memory.test.js`.
- [x] 4.4 Agregar tests de `memory search` (preview, `--expand`, `--json`, read-only, required inexistente) y `memory record` (persistencia, source `cli:record`, refresh del working-context, refs inválidas, flags faltantes, `--help`).
- [x] 4.5 Confirmar que el MCP `ancleto-memory` conserva exactamente las 3 tools (`searchMemory`, `recordRule`, `recordDecision`) y sus contratos; actualizar tests acoplados de `repair-refs` si el formato compacto los afecta.

## 5. Validación, gates y métricas

- [x] 5.1 Ejecutar `npm run lint` y confirmar exit 0 sin `eslint-disable` en los archivos nuevos.
- [x] 5.2 Ejecutar `node --test "test/*.test.js"` y registrar pass / skipped / fail exactos y duración en ms.
- [ ] 5.3 Ejecutar `node src/cli/index.js check`, `node src/cli/index.js specs check` y `node src/cli/index.js discovery --check` (sólo observación; NO regenerar el technical seed).
- [ ] 5.4 Ejecutar el baseline read-only: `node scripts/eval-baseline.mjs --out C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola1-memory/baseline-t3-memory.json --markdown-out C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola1-memory/baseline-t3-memory.md`.
- [ ] 5.5 Calcular y reportar la reducción exacta en líneas/bytes de `src/cli/index.js`, `test/cli.test.js` y `.ancleto/working-context.md` contra T2 (`5.490` líneas, `8.449` líneas, `16.188 B`).
- [ ] 5.6 Actualizar `aspec/backlog.md` registrando el cierre de Ola 1 Bloque 2 (`memory` + `working-context`).
- [ ] 5.7 Confirmar que no se tocaron los 94 guards `C2`, `agents/orchestrator.md`, `docs/technical-discovery/`, `JEV` ni `aspec/changes/ancleto-vscode-extension/`.

## 6. Revisión, sync y cierre

- [ ] 6.1 Pasar revisión completa con `@reviewer` y resolver hallazgos hasta obtener `APPROVE`.
- [ ] 6.2 Sincronizar los deltas a `aspec/specs/` (merge de `memory-engine`, `memory-ops` y `cli-diagnostics`) y archivar el change; confirmar `specs check` sin faltantes ni huérfanos.
- [ ] 6.3 Repetir los gates después de la última edición post-archive (`npm run lint`, `node --test "test/*.test.js"`, `check`, `specs check`, `discovery --check` sólo observación).
- [ ] 6.4 Escribir reporte/handoff (con resumen ejecutivo, métricas, gates y estado del seed) y notificar a Marley; sin `git push` ni release npm.
