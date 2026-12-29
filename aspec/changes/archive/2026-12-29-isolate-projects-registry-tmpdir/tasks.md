# Tasks: isolate-projects-registry-tmpdir

## 0. Preflight y alcance

- [x] 0.1 Crear la rama `fix/isolate-projects-registry-tmpdir` desde `main` (v0.51.0) con árbol limpio; no tocar JEV ni changes activos ajenos.
- [x] 0.2 Confirmar que cada `spec:<capability>#<requirement>` de `proposal.md ## Decisiones` coincide con un título exacto del delta de este change o de `aspec/specs/**`.

## 1. Guard de auto-registro contra os.tmpdir()

- [x] 1.1 Crear un helper puro en `src/core/projects-registry.js` que compare rutas canónicas (`realpath`), detecte contención en `os.tmpdir()` con límite de segmento y case-insensitive en Windows, y decida si corresponde auto-registrar según `ANCLETO_PROJECTS_FILE` definida/no vacía y origen explícito.
- [x] 1.2 Usar el helper en `registerProject` de `src/cli/index.js` para omitir el auto-registro de rutas temporales sin override explícito, saliendo antes de leer o escribir el registro; permitir el override con `ANCLETO_PROJECTS_FILE` y el registro explícito de `projects scan`.
- [x] 1.3 Pasar el bypass explícito desde `projectsScan` en `src/cli/index.js` manteniendo `--dry-run` sin escrituras; no modificar `projects prune` ni el comportamiento de proyectos fuera de `os.tmpdir()`.
- [x] 1.4 Verificar que todos los call sites automáticos de `registerProject` (`init`, `install` y flujos compartidos que lo invoquen) quedan cubiertos sin cambiar salida ni exit code.

## 2. Aislamiento del registro en tests CLI

- [x] 2.1 En `test/support/cli.js`, hacer que `run(args, cwd, env = {})` inyecte por defecto un `ANCLETO_PROJECTS_FILE` temporal aislado y único fuera de `cwd`, sin sobrescribir un `ANCLETO_PROJECTS_FILE` explícito del test ni heredar el del runner; conservar `windowsHide: true` y las opciones existentes.
- [x] 2.2 Auditar `test/*.test.js` y `test/support/**` todos los `spawn`/`spawnSync`/`execFileSync` y helpers que invocan `src/cli/index.js`; migrar los que no usan `run()` al helper o inyectarles el mismo registro temporal aislado, preservando overrides explícitos de tests como `test/mcp.test.js`, `test/host-matrix.test.js` y `test/guard-plugin.test.js`.
- [x] 2.3 Confirmar que el registro temporal inyectado no se crea dentro del directorio del proyecto y que no altera snapshots de archivos existentes.

## 3. Tests del guard y de aislamiento

- [x] 3.1 Crear `test/projects-registry.test.js` con unit tests del helper: `os.tmpdir()` exacto, descendiente directo y anidado, ruta fuera, prefijo hermano, symlink/`realpath`, variante de mayúsculas/minúsculas en Windows, y decisión con/sin `ANCLETO_PROJECTS_FILE` y origen explícito.
- [x] 3.2 Crear `test/cli-projects-registry.test.js` con tests CLI: `init` en tmpdir sin `ANCLETO_PROJECTS_FILE` no crea ni modifica el registro; `install` en tmpdir sin override tampoco; con `ANCLETO_PROJECTS_FILE` explícito sí registra en el archivo temporal; `projects scan <tmpdir>` explícito registra y `--dry-run` no; un proyecto fuera de tmpdir sigue auto-registrándose; un registro preexistente conserva bytes y `mtime` cuando el auto-registro se omite.
- [x] 3.3 Agregar tests del helper de tests: `run()` sin env inyecta un registro temporal fuera de `cwd`, un `ANCLETO_PROJECTS_FILE` explícito prevalece y las invocaciones directas auditadas quedan aisladas.
- [x] 3.4 Actualizar `test/affected-tests.json` para mapear `src/core/projects-registry.js` y los tests nuevos, conservando los mapeos existentes.

## 4. Validación

- [x] 4.1 Ejecutar validaciones acotadas con rutas explícitas (`node --test test/projects-registry.test.js test/cli-projects-registry.test.js ...`, nunca `node --test` sin rutas) sobre los tests nuevos y los tests que usan `run()`/spawn de la CLI afectados por el aislamiento; ajustar la lista a los call sites auditados.
- [x] 4.2 Ejecutar `npm run lint`, `npm test`, `node src/cli/index.js specs check`, `node src/cli/index.js check` y `npm pack --dry-run`; todas deben quedar en verde (Format: `not-configured`; Typecheck: no aplica).
- [x] 4.3 Verificar antes y después de `npm test` que el registro real resuelto por `projectsRegistryPath()` conserva bytes y `mtime` (o sigue inexistente) y que no aparecen entradas temporales nuevas en el registro real.
- [x] 4.4 E2E no viable: el repositorio es una CLI Node/ESM sin aplicación web arrancable y `PRODUCT.md` → `## Project Commands` no declara herramienta E2E ni `playwright.enabled`; no se agregan tests ni comandos E2E.

## 5. Archive, release prep 0.51.1 y commit

- [x] 5.1 Marcar `Estado: aprobado` en las decisiones de `proposal.md ## Decisiones` (aprobación explícita de Damián) y archivar con `node src/cli/index.js archive isolate-projects-registry-tmpdir --approve --allow-stale`; confirmar que el delta se sincronizó en `aspec/specs/cli-diagnostics/spec.md` y el change quedó en `aspec/changes/archive/`.
- [x] 5.2 Actualizar `CHANGELOG.md` con la entrada PATCH `0.51.1` (fix del registro, guard de tmpdir, aislamiento de tests y change archivado).
- [x] 5.3 Subir a `0.51.1` `package.json` (`version`) y los dos campos root de `package-lock.json` (`version` y `packages[""].version`).
- [x] 5.4 Sincronizar mirrors con `node src/cli/index.js upgrade` y confirmar `node src/cli/index.js check` sin drift.
- [x] 5.5 Re-ejecutar `npm run lint`, `npm test`, `node src/cli/index.js specs check`, `node src/cli/index.js check` y `npm pack --dry-run` tras archive, versión y mirrors; todas en verde y registro real intacto.
- [x] 5.6 Commit final con Conventional Commits en la rama `fix/isolate-projects-registry-tmpdir`; sin `git push`, sin tags y sin `npm publish`.
