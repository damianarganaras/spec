# Tasks: ola1-discovery-extract-recalibrate

## 0. Preparación

- [ ] 0.1 Verificar `git status --short` limpio y crear/sincronizar la rama `feat/ola1-discovery-extract-recalibrate` desde `origin/main` (`82372f0`).
- [ ] 0.2 Confirmar que `aspec/changes/ola1-discovery-extract-recalibrate/specs/cli-diagnostics/spec.md` contiene los dos requirements `MODIFIED` con cuerpo y escenarios completos.
- [ ] 0.3 No tocar `aspec/changes/ancleto-vscode-extension/` ni `docs/technical-discovery/`.

## 1. Entregable A — Extracción Strangler Fig

- [x] 1.1 Crear `src/core/discovery-freshness.js` y extraer allí la lógica pura: `isMaterialFile`, `MATERIAL_FILE_RES`, `areaOf`, `isStructuralArea`, `computeImpact`, `affectedDocsFor` y la normalización semántica del `package.json` raíz (equivalente a `normalizeRootPackageJson` y helpers JSON), con 0 dependencias externas y exports unit-testables.
- [x] 1.2 Crear `src/cli/lib/flags.js` con `flagValue` compartido y reutilizarlo en `discovery`, `memory`, `stats` y `judge` sin cambiar su comportamiento de parseo.
- [x] 1.3 Crear `src/cli/commands/discovery.js` extrayendo el bloque de discovery de `src/cli/index.js` (walk, pack, `checkDiscovery`, renderizado y manejo de flags) y dejar en `src/cli/index.js` sólo el dispatch/ayuda necesarios.
- [x] 1.4 Crear `test/support/cli.js` con los helpers comunes de `test/cli.test.js` (`run()`, `withDir`, aislamiento de `ANCLETO_PROJECTS_FILE` y `HOME`) fuera del glob `test/*.test.js`, y migrar `test/cli.test.js` a importarlos.
- [x] 1.5 Mover el bloque de tests de discovery de `test/cli.test.js` a `test/cli-discovery.test.js`, preservando todos los casos existentes salvo los ajustes de recalibración de la sección 2.
- [x] 1.6 Eliminar la duplicación del algoritmo de normalización en el fixture de `test/cli.test.js` reutilizando los helpers puros de `src/core/discovery-freshness.js`.
- [x] 1.7 Actualizar `test/affected-tests.json` con el coupling de `src/cli/commands/discovery.js`, `src/cli/index.js` y `src/core/discovery-freshness.js` hacia `test/cli-discovery.test.js` y `test/discovery-freshness.test.js`.

## 2. Entregable B — Recalibración de `discovery --check`

- [x] 2.1 Implementar `isStructuralArea` en `src/core/discovery-freshness.js`: área de archivo raíz (sin descendientes `area/`) estructural sólo si `isMaterialFile(area)`; área de directorio raíz estructural por defecto salvo set explícito de directorios no estructurales que incluye al menos `docs`.
- [x] 2.2 Aplicar el filtro `isStructuralArea` únicamente en los loops de áreas nuevas y eliminadas de `computeImpact`; no tocar el esquema de `.discovery-state.json` (`version: 1`, `ruleVersion: 2`), la lectura de estados previos, la materialidad por archivo ni `affectedDocs`.
- [x] 2.3 Implementar los flags opt-in `--gate` y `--allow-stale` en `src/cli/commands/discovery.js`: sin `--gate` se conserva el exit code advisory 0; con `--gate` se sale con exit code no-cero ante `MISSING` o `STALE` con `impact: material`; con `--gate --allow-stale` se sale con 0 y el JSON incluye `acknowledged: true` cuando el resultado habría bloqueado.
- [x] 2.4 Documentar `--gate` y `--allow-stale` en la ayuda de `discovery` (`--help`), manteniendo `--check` documentado y sin cambiar la ayuda global.
- [x] 2.5 Mantener `discovery --check` read-only en todas las variantes (bytes y `mtime` idénticos).

## 3. Entregable C — Tests

- [x] 3.1 Crear `test/discovery-freshness.test.js` con tests unitarios directos de `isMaterialFile`, `areaOf`, `isStructuralArea`, `computeImpact` y normalización semántica.
- [x] 3.2 Actualizar en `test/cli-discovery.test.js` los tests que pineaban que un archivo raíz no material (p. ej. `NOTES.md`) disparaba `material`; ahora deben esperar `impact: minor` y `materialReasons` vacío.
- [x] 3.3 Mantener verdes los tests de `Dockerfile`, `lib/`, `package.json`, cambios materiales en `src/`, y la suite de nodos `test/discovery-glob.test.js` y `test/discovery-topology.test.js`.
- [x] 3.4 Agregar tests de exit code y salida para `--gate` / `--allow-stale`: material bloqueante != 0, `--gate --allow-stale` = 0 con `acknowledged: true`, `READY`/`STALE minor`/`PARTIAL` = 0, `MISSING` != 0, y default sin `--gate` = 0.
- [x] 3.5 Verificar que `test/test-selection.test.js` (incluido `planTestSelection({seeds:['src/cli/index.js']})`) y `test/linter-config.test.js` (sin `eslint-disable`) pasen al 100 %.
- [x] 3.6 Verificar que `test/content-guards.test.js` sigue verde sin migrar los guards `C2` ni tocar `agents/orchestrator.md`.

## 4. Validación y cierre

- [x] 4.1 Ejecutar `npm run lint` y registrar resultado.
- [ ] 4.2 Ejecutar `node --test "test/*.test.js"` con rutas explícitas y registrar pass / skipped / fail y duración en ms.
- [x] 4.3 Ejecutar `node src/cli/index.js check` y `node src/cli/index.js specs check` y registrar resultado.
- [x] 4.4 Ejecutar `node src/cli/index.js discovery --check` sobre este checkout y verificar `state: STALE`, `impact: minor`, `recommendedAction: continue`, sin `materialReasons` por `.ancleto-writer.json` o `package-lock.json`.
- [x] 4.5 Ejecutar `node src/cli/index.js discovery --check --gate` sobre este checkout en estado `minor` y verificar `exit 0`; verificar en fixture temporal con `impact: material` que `--gate` devuelve exit != 0 y `--gate --allow-stale` devuelve exit 0 con `acknowledged: true`.
- [x] 4.6 Ejecutar el baseline read-only: `node scripts/eval-baseline.mjs --out C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola1-discovery/baseline-t2-discovery.json --markdown-out C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola1-discovery/baseline-t2-discovery.md` y calcular la reducción de líneas/bytes de `src/cli/index.js` y `test/cli.test.js` vs T1 (`5,984` y `10,069` líneas).
- [ ] 4.7 Obtener `@reviewer APPROVE` sobre el diff y los resultados de gates.
- [ ] 4.8 Actualizar `aspec/backlog.md` registrando el cierre de Ola 1 Bloque 1 (`discovery`).
- [ ] 4.9 Archivar el change (merge de delta specs a `aspec/specs/cli-diagnostics/spec.md` vía sync/archive) y confirmar `git status --short` limpio con todo commiteado en la rama del bloque.
- [ ] 4.10 Escribir `C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola1-discovery/reporte.md` y el resumen ejecutivo (10–18 líneas) en `C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola1-discovery/handoff.txt`, y enviar el handoff a Marley por Orca.
- [x] 4.11 No ejecutar `git push` ni publicación npm.

E2E no viable: el change modifica comportamiento de CLI y no comportamiento web visible; la suite declarada del repo es `node --test`.
