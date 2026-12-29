# Tasks: casd-telemetry-model-tiers

## 0. Preflight y alcance

- [x] 0.1 Confirmar rama `feat/casd-telemetry-model-tiers` partiendo de `main` v0.50.0; no tocar JEV (`jev-spec`) ni `aspec/changes/ancleto-vscode-extension/` (change activo ajeno).
- [x] 0.2 Verificar que cada `spec:<capability>#<requirement>` referenciado en `proposal.md ## Decisiones` coincide con un título exacto de requirement de los deltas de este change o de `aspec/specs/**`.

## 1. R1 — `windowsHide: true` en todo subproceso hijo

- [x] 1.1 Agregar `windowsHide: true` a los dos `spawn` de `plugins/opencode/ancleto-guard.js` (`evaluateCommand` ~116 y `stateNext` ~245), conservando las demás opciones y la inyección de `spawn`.
- [x] 1.2 Agregar `windowsHide: true` a los call sites de `src/`: `src/cli/index.js` (~551), `src/cli/commands/risk.js`, `src/cli/commands/guard.js` (~128), `src/cli/commands/discovery.js`, `src/core/context-pack.js` (~39), `src/core/validation-ledger.js` (~47) y `src/core/machine-env.js` (~44, ~169, ~174).
- [x] 1.3 Agregar `windowsHide: true` en `scripts/test-affected.mjs` (~32) y `scripts/refresh-model-catalog.mjs` (~60); verificar que `scripts/eval-baseline.mjs` ya lo incluye (~62–68) y no duplicarlo.
- [x] 1.4 Agregar `windowsHide: true` al helper `run` de `test/support/cli.js` (~13) y verificar que cualquier wrapper/mock que reenvíe opciones conserve la clave.
- [x] 1.5 Crear `test/windows-hide.test.js`: (a) escáner estático con paréntesis balanceados sobre `plugins/**`, `src/**`, `scripts/**` y `test/support/**` que falla si algún call site de `spawn`/`spawnSync`/`execFile`/`execFileSync` no pasa `windowsHide: true`; (b) test dinámico del plugin con `spawn` inyectado que captura opciones y exige `windowsHide === true` en `evaluateCommand` y `stateNext`; (c) aserción de que `src/core/model-catalog.js`, `src/core/tier-models.js`, `src/core/tier-routing.js` y `src/core/telemetry.js` no importan `node:child_process` ni contienen `spawn`/`spawnSync`.
- [x] 1.6 Ejecutar `node --test test/windows-hide.test.js test/guard-plugin.test.js test/model-catalog.test.js test/model-catalog-discovery.test.js` y confirmar que los mocks existentes de spawn no se rompen.

## 2. R2 — Telemetría y loop empírico CASD

- [x] 2.1 Crear `src/core/telemetry.js` con `resolveOpencodeDbPath()` (`ANCLETO_OPENCODE_DB` o `~/.local/share/opencode/opencode.db`), copia de la base principal + `<db>-wal`/`<db>-shm` a un directorio temporal propio, apertura de la copia con `DatabaseSync(..., { readOnly: true })` + `PRAGMA query_only = ON` y limpieza del temporal en `finally`; el mismo camino para `--db`. Sin `node:child_process`.
- [x] 2.2 Implementar detección de esquema en `src/core/telemetry.js` vía `sqlite_master` y `PRAGMA table_info`: v2 (`session_v2`, `session_message`, `session_part`) y legacy (`session`, `message`, `part`); validar columnas requeridas y fallar cerrado con `DB_NOT_FOUND`/`SCHEMA_UNSUPPORTED`/`SCHEMA_INVALID`/`SQLITE_ERROR`.
- [x] 2.3 Implementar agregación determinista en `src/core/telemetry.js`: ventana `--since`, sesiones root/hijas, turnos assistant, tool calls, tokens `input`/`cacheRead`/`output`/`reasoning`, costo USD, duración p50/p90, cache hit rate, agrupación por `directory` normalizado y por slug de change atribuible, orden estable y `now` inyectable.
- [x] 2.4 Implementar minería read-only de `.ancleto/memory.db` (relativo a `process.cwd()`, `not-configured` si no existe): conteos activos/superseded por `rule`/`decision` y candidatos de poda deterministas (reglas activas sin bloque `Refs:`, no citadas por otro nodo activo y más antiguas que `--prune-days`).
- [x] 2.5 Implementar el bloque `casd` en `src/core/telemetry.js`: `baselineComparable` con las mismas claves que `summarizeStats` de `scripts/eval-baseline.mjs` (null donde no haya dato), `reviewQueue` ordenado por `costUsd` descendente con desempate estable, sin escrituras ni red ni LLM.
- [x] 2.6 Crear `src/cli/commands/telemetry.js` con flags `--since <N>d` (default `90d`), `--db <path>`, `--prune-days <N>` (default `30`), `--json`, `--help`; validación de flags (exit 2), salida humana legible, salida JSON con `schemaVersion: 1` y errores JSON/exit 1; registrar `ancleto telemetry` y su línea de ayuda en `src/cli/index.js`; delegar `opencodeDbPath()` de `src/cli/index.js` en `resolveOpencodeDbPath()`.
- [x] 2.7 Crear `test/telemetry.test.js` con fixtures SQLite legacy y v2 (esquema construido en el test, nunca la DB viva): copia temporal y limpieza en éxito/error, base original intacta byte a byte, base ausente, esquema sin tablas, columnas faltantes, agregación equivalente legacy v2, ventana `--since`, root/hijas, atribución por change, determinismo con `now` fijo, memoria ausente presentes/poda/citas, claves CASD equivalentes a `summarizeStats`.
- [x] 2.8 Crear `test/cli-telemetry.test.js` contra el CLI con `--db` fixture y `ANCLETO_MUSE_SPARK=0`: contrato `--json`, salida humana, exit 0/1/2, `--help`, `--since` inválido, `--prune-days` inválido, base ausente, que el fixture y su `-wal`/`-shm` no cambien y que no queden temporales.
- [x] 2.9 Ejecutar `node --test test/telemetry.test.js test/cli-telemetry.test.js`.

## 3. R3 — Routing adaptativo por tiers

- [x] 3.1 Crear `src/core/tier-routing.js` puro: `recommendTier({ risk, step })` según la tabla Tier 0..3, normalización fail-closed de riesgo ausente/inválido a `high`, default de paso desconocido, `reason` determinista; sin `TIERS`/`TIER_CHAINS` propios, sin fs ni `node:child_process`. Resolver modelos concretos delegando en `resolveTierModels`/`model-catalog` cuando corresponda.
- [x] 3.2 Integrar `routing` aditivo en `src/cli/commands/risk.js`: derivar `step` de `recommendedPath` (`fast-lane` → `general`, `spec-required` → `implementation`), incluir `models` best-effort (null si la resolución falla) y conservar intactos `ok`, `risk`, `recommendedPath`, `paths` y `signals`.
- [x] 3.3 Integrar `routing` aditivo en `src/cli/commands/state.js`: derivar `step` del próximo paso (`approve-contract` → `spec-authoring`, `commit-checkpoint` → `implementation`, `tester-pass` → `tests`, `reviewer-verdict` → `review`, cierre/`next: null` → `state`/`archive`), riesgo normalizado `high`, `models: null` y sin lectura de catálogo; no tocar `nextAction` para preservar < 50 ms.
- [x] 3.4 Crear `test/tier-routing.test.js` (matriz completa riesgo × paso, normalización fail-closed, inmutabilidad del resultado, delegación a `resolveTierModels` sin declarar tablas, ausencia de `child_process`) y extender el guard de módulos puros de `test/model-catalog.test.js` a `src/core/tier-routing.js`.
- [x] 3.5 Actualizar `test/cli-risk.test.js` y `test/cli-state.test.js` agregando `routing` a las expectativas de forma exacta sin modificar las aserciones de campos existentes; verificar que el test de latencia `< 50 ms` de `state next` sigue pasando.
- [x] 3.6 Ejecutar `node --test test/tier-routing.test.js test/cli-risk.test.js test/cli-state.test.js test/risk-scorer.test.js test/state.test.js test/model-catalog.test.js`.

## 4. R4 — Allowlists, content guards y mapeo de tests

- [x] 4.1 Agregar `'ancleto telemetry*': allow` en el bloque bash de `agents/coder.md`, `agents/tester.md` y `agents/documenter.md`, antes de las deny-lists de metacaracteres/encadenamiento; no tocar `agents/technical-discovery.md` (debe seguir rechazando `ancleto telemetry*`) ni `agents/technical-seed-writer.md`.
- [x] 4.2 Actualizar `test/content-guards.test.js` para exigir `ancleto telemetry*` en coder/tester/documenter y su rechazo en `@technical-discovery`, conservando las aserciones de deny-lists, push/publish y order.
- [x] 4.3 Actualizar `test/affected-tests.json` con el mapeo de `src/core/telemetry.js` y `src/cli/commands/telemetry.js` a `test/telemetry.test.js`/`test/cli-telemetry.test.js`, `src/core/tier-routing.js` a `test/tier-routing.test.js` y los archivos con spawn a `test/windows-hide.test.js`.
- [x] 4.4 Ejecutar `node src/cli/index.js upgrade` para regenerar mirrors `.opencode/agents/` y `.opencode/plugins/`, y luego `node src/cli/index.js check` sin drift; nunca editar mirrors a mano.
- [x] 4.5 Ejecutar `node --test test/content-guards.test.js test/affected-set.test.js test/guard-plugin.test.js`.

## 5. Matriz de tests y validación

- [x] 5.1 Tests nuevos: `test/windows-hide.test.js`, `test/telemetry.test.js`, `test/cli-telemetry.test.js`, `test/tier-routing.test.js`. Tests actualizados: `test/content-guards.test.js`, `test/cli-risk.test.js`, `test/cli-state.test.js`, `test/model-catalog.test.js`, `test/affected-tests.json`.
- [x] 5.2 E2E no viable: el proyecto es una CLI Node/ESM sin aplicación web arrancable y `PRODUCT.md` → `## Project Commands` no declara herramienta E2E; no se agregan tests ni comandos E2E inventados.
- [x] 5.3 Validaciones declaradas: `npm run lint`, `npm test`, `node src/cli/index.js specs check`, `node src/cli/index.js check`, `npm pack --dry-run`, `node scripts/eval-baseline.mjs`; todas deben quedar en verde (no existe `npm run typecheck`).
- [x] 5.4 Antes de cerrar, validar acotado con rutas explícitas (p. ej. `node --test test/telemetry.test.js test/cli-telemetry.test.js test/tier-routing.test.js test/windows-hide.test.js test/cli-risk.test.js test/cli-state.test.js test/content-guards.test.js`).

## 6. Release 0.51.0, archive y commit

- [x] 6.1 Actualizar `CHANGELOG.md` con la entrada MINOR 0.51.0 (cambios, tests nuevos/actualizados, change archivado y rama `feat/casd-telemetry-model-tiers`).
- [x] 6.2 Subir a `0.51.0` `package.json` (`version`) y los dos campos root de `package-lock.json` (`version` y `packages[""].version`); regenerar mirrors con `node src/cli/index.js upgrade` y confirmar `node src/cli/index.js check` sin drift.
- [x] 6.3 Marcar `Estado: aprobado` en las decisiones de `proposal.md ## Decisiones` (aprobación explícita de Damián en el brief) y archivar con `node src/cli/index.js archive casd-telemetry-model-tiers --approve --allow-stale`; confirmar el path archivado y que los deltas se sincronizaron en `aspec/specs/**`.
- [x] 6.4 Re-ejecutar `node src/cli/index.js specs check` y `node src/cli/index.js check` tras el archive; confirmar que JEV y `aspec/changes/ancleto-vscode-extension/` siguen sin cambios.
- [x] 6.5 Commit final con Conventional Commits en la rama `feat/casd-telemetry-model-tiers`; sin `git push`, sin tags y sin `npm publish`.
