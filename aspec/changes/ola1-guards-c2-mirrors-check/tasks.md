# Tasks: ola1-guards-c2-mirrors-check

## 0. Preparación y contrato

- [x] 0.1 Confirmar rama `feat/ola1-guards-c2-mirrors-check` partiendo de `origin/main` `d251532` con árbol limpio; no hacer `git push` ni release.
- [x] 0.2 Registrar: `E2E no viable: @ancleto/spec es una CLI sin aplicación web arrancable ni herramienta E2E declarada; la validación usa node:test con node --test "test/*.test.js".`
- [x] 0.3 Confirmar que los artifacts del change describen los tres entregables (A: guards C2, B: contenido de mirrors en check, C: gates/Snapshot T4/backlog/review/archive) y que `agents/orchestrator.md`, `docs/technical-discovery/**`, `JEV/**`, `aspec/changes/ancleto-vscode-extension/**` y `package.json` (versión) quedan fuera de alcance.

## 1. Entregable A — Migrar guards `C2` a semánticos

- [x] 1.1 Identificar en `test/content-guards.test.js` la clasificación `C1`/`C2`/`C3` y listar los guards `C2` literales de `agents/orchestrator.md` (~40) y `templates/AGENTS.md` (~7), más otros `C2` según la auditoría.
- [x] 1.2 Migrar los guards `C2` sobre `agents/orchestrator.md` a asserts semánticos, de contrato CLI/frontmatter o anclas estables, conservando la garantía de cada guard y una mutación que lo rompa.
- [x] 1.3 Migrar los guards `C2` sobre `templates/AGENTS.md` a asserts semánticos, de contrato o anclas estables, conservando la garantía y la mutación de cada guard.
- [x] 1.4 Verificar que todos los guards deterministas (`C1` y parte determinista de `C3`: referencias válidas, specs canónicas, permisos/frontmatter, no-delete, no tools ajenas, `machine-env` sin valores sensibles, allowlist) permanecen intactos.
- [x] 1.5 Verificar 0 directivas `eslint-disable` en `test/content-guards.test.js` y correr `node --test test/linter-config.test.js` en verde.
- [x] 1.6 Correr `node --test test/content-guards.test.js` y confirmar que los guards migrados no dependen de prosa literal extraíble a skills on-demand.

## 2. Entregable B — Validación de contenido de mirrors en `ancleto check`

- [x] 2.1 Implementar en `src/cli/index.js` (o helper interno de soporte si corresponde) la comparación de contenido de los mirrors `.opencode/` de `agents`, `commands` y `skills` contra la fuente canónica procesada para el host activo.
- [x] 2.2 Respetar las transformaciones legítimas del host: adaptación de frontmatter, notas de host y sustitución de `model:` por el tier de `.opencode/.ancleto-tier`.
- [x] 2.3 Emitir el aviso advisory por archivo divergente con la forma `⚠ <ruta> (contenido diverge de la fuente canónica; corré 'ancleto upgrade' para regenerarlo)`, sin alterar el exit code ni los reportes de faltantes u huérfanos, y sin evaluar huérfanos o archivos sin fuente canónica comparable como drift de contenido.
- [ ] 2.4 Crear `test/cli-check-mirrors.test.js` con casos dedicados: drift detectado en `agents`, `commands` y `skills`; estado sincronizado sin avisos; transformación legítima de host/tier sin falso positivo; exit code preservado; huérfano no reportado como drift.
- [ ] 2.5 Registrar `test/cli-check-mirrors.test.js` en el coupling `src/cli/**` de `test/affected-tests.json` y correr `node --test test/test-selection.test.js`, ajustando pines sólo si corresponde.
- [x] 2.6 Verificar que el delta `aspec/changes/ola1-guards-c2-mirrors-check/specs/cli-diagnostics/spec.md` cumple la estructura con `node --test test/delta-spec-structure.test.js`.

## 3. Entregable C — Validación completa, Snapshot T4, backlog y cierre

- [ ] 3.1 Correr `npm run lint` y confirmar exit 0.
- [ ] 3.2 Correr `node --test "test/*.test.js"` y reportar pass/skipped/fail y duración en ms.
- [ ] 3.3 Correr `node src/cli/index.js check` y confirmar exit 0 sin drift de contenido inesperado en `.opencode/`; si el repo reporta drift real, regenerar mirrors sólo con `ancleto upgrade` y documentarlo.
- [ ] 3.4 Correr `node src/cli/index.js specs check` y confirmar en verde.
- [ ] 3.5 Correr `node src/cli/index.js discovery --check` en modo observación, registrar estado/impacto y NO regenerar el technical seed.
- [ ] 3.6 Ejecutar el baseline read-only: `node scripts/eval-baseline.mjs --out C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola1-guards/baseline-t4-guards.json --markdown-out C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola1-guards/baseline-t4-guards.md`.
- [ ] 3.7 Actualizar `aspec/backlog.md` registrando el cierre de Ola 1 completa (Bloques 1, 2 y 3) con hechos, métricas y pendientes (y `docs/BACKLOG_REINGENIERIA_MEMORIA_FIRST.md` sólo si el ítem vive ahí).
- [ ] 3.8 Solicitar revisión completa con `@reviewer` y resolver hallazgos hasta obtener `APPROVE`.
- [ ] 3.9 Archivar el change con sync de deltas a `aspec/specs/cli-diagnostics/spec.md` y `aspec/specs/prompt-contracts/spec.md`, mover a `aspec/changes/archive/`, y verificar frescura del technical seed en modo read-only sin regenerarlo.
- [ ] 3.10 Verificar que no se modificaron `agents/orchestrator.md`, `docs/technical-discovery/**`, `JEV/**`, `aspec/changes/ancleto-vscode-extension/**`, la versión de `package.json`, ni se implementaron `ancleto guard` o plugin OpenCode; no hubo push ni release.
