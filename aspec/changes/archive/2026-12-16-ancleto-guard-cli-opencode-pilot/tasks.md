# Tasks: ancleto-guard-cli-opencode-pilot

## 0. Preparación y contrato

- [x] 0.1 Confirmar que no existe un change activo `ancleto-guard-cli-opencode-pilot` y que la rama parte de `origin/main` con árbol limpio; no hacer `git push` ni release.
- [x] 0.2 Registrar: `E2E no viable: @ancleto/spec es una CLI sin aplicación web arrancable ni herramienta E2E declarada; la validación usa node:test con node --test "test/*.test.js".`
  - Registrado: E2E no viable (CLI sin aplicacion web arrancable ni herramienta E2E declarada); validacion con node:test y rutas explicitas.
- [x] 0.3 Confirmar el alcance: Entregable A (`ancleto guard` Capa 1 con 5 reglas y tests), Entregable B (piloto opt-in OpenCode Capa 2 + docs/backlog), Entregable C (gates, Snapshot T6, `@reviewer`, archive); fuera de alcance `docs/technical-discovery/**`, `JEV/**`, `aspec/changes/ancleto-vscode-extension/**`, versión de `package.json`, push y release.
- [x] 0.4 Registrar el estado del technical seed con `node src/cli/index.js discovery --check` (sólo observación) y la decisión explícita de NO regenerarlo.
  - Observado: discovery --check => STALE / impact: material; decision explicita: NO regenerar el seed.
- [x] 0.5 Validar la estructura de los deltas con `node --test test/delta-spec-structure.test.js` y `node src/cli/index.js specs check --change ancleto-guard-cli-opencode-pilot`.

## 1. Entregable A — Núcleo puro de `ancleto guard` (`src/core/guard.js`)

- [x] 1.1 Crear `src/core/guard.js` con la evaluación pura y determinista de reglas, sin dependencias externas ni I/O y sin directivas `eslint-disable`.
- [x] 1.2 Implementar la regla de validaciones declarativas: detectar y reportar checks configurados en `PRODUCT.md` → `## Project Commands` (política de `templates/AGENTS.md` 23–32) sin bypass silencioso y sin inventar comandos.
- [x] 1.3 Implementar la regla de commit acotado / no-push / ramas protegidas / file-set: bloquear `git push`, commits sobre `main`/`master` y archivos fuera del alcance permitido.
- [x] 1.4 Implementar la regla de comandos destructivos / no-delete: bloquear `rm -rf`, `git reset --hard`, `git clean -fd` y borrado de specs o archivos protegidos.
- [x] 1.5 Implementar la regla de idioma de artifacts / keywords canónicos en artifacts SDD.
- [x] 1.6 Implementar la integración del gate de frescura del seed reutilizando `discovery --check --gate` / `src/core/discovery-freshness.js` sin duplicar el cálculo de impacto ni escribir el seed.
- [x] 1.7 Escribir la suite unitaria `test/guard.test.js` con casos pass y block por cada una de las 5 reglas y bordes deterministas; correr `node --test test/guard.test.js` en verde.

## 2. Entregable A — Comando CLI y tests de contrato

- [x] 2.1 Crear `src/cli/commands/guard.js` reutilizando `flagValue` de `src/cli/lib/flags.js`, con reporte legible por defecto, `--json` estructurado (global + detalle por regla), exit code `0` pass y no-cero block, y `--help`/`-h` sin ejecución ni escrituras.
- [x] 2.2 Conectar `guard` al dispatch de `src/cli/index.js` y a la ayuda global sin duplicar lógica de reglas en el entrypoint.
- [x] 2.3 Escribir `test/cli-guard.test.js` usando `run` y `withDir` de `test/support/cli.js`: `--json` parseable, exit codes deterministas, `--help`/`-h` sin escrituras y read-only (sin mutar archivos ni ejecutar acciones evaluadas).
- [x] 2.4 Actualizar `test/affected-tests.json` con couplings de `src/core/guard.js`, `src/cli/commands/guard.js` y `src/cli/index.js` hacia `test/guard.test.js` y `test/cli-guard.test.js`, conservando el esquema vigente.
- [x] 2.5 Correr `node --test test/guard.test.js`, `node --test test/cli-guard.test.js`, `node --test test/linter-config.test.js`, `node --test test/test-selection.test.js` y `npm run lint`; confirmar 0 directivas `eslint-disable` y 0 regresiones del manifiesto.

## 3. Entregable B — Piloto opt-in de plugin/shim OpenCode (Capa 2)

- [x] 3.1 Agregar el plugin/shim minimalista opt-in bajo `plugins/`, documentado e instalable/referenciable de forma explícita, sin activarse por defecto ni modificar `install`/`upgrade` sin opt-in.
- [x] 3.2 Implementar la delegación del shim en `ancleto guard` (Capa 1) sin mutar el system prompt ni las definiciones de tools, preservando el ~95% de prompt cache hit rate y con fallo no destructivo.
- [x] 3.3 Agregar cobertura de que el shim es opt-in, no duplica reglas y no reescribe prompt/tools (en la suite que corresponda, sin activarlo por defecto).
- [x] 3.4 Documentar en `README.md` el uso de `ancleto guard` (reglas, `--json`, exit codes, `--help`) y el piloto opt-in de OpenCode (instalación/referencia explícita, no invasividad, desactivación).
- [x] 3.5 Verificar que las specs canónicas afectadas (`guard`, `opencode-guard-plugin`, `prompt-contracts`) se actualizan sólo vía sync/archive del delta y no a mano.

## 4. Entregable C — Validación completa, Snapshot T6, `@reviewer` y archive

- [x] 4.1 Correr `npm run lint` y confirmar exit 0 sin `eslint-disable`.

- [x] 4.2 Correr `node --test "test/*.test.js"` y reportar pass/skipped/fail y duracion en ms.
  - Suite completa: 1660 tests / 1655 pass / 0 fail / 5 skipped / 366946.7975 ms.
- [x] 4.3 Correr `node src/cli/index.js check` y confirmar 0 drift de contenido en mirrors `.opencode/`; si hay drift, regenerar sólo con `ancleto upgrade` y documentarlo.
- [x] 4.4 Correr `node src/cli/index.js specs check`, `node src/cli/index.js specs check --change ancleto-guard-cli-opencode-pilot` y `node --test test/delta-spec-structure.test.js`; confirmar todo en verde.
- [x] 4.5 Correr `node src/cli/index.js discovery --check` en modo observación, registrar estado/impacto y NO regenerar el technical seed.
  - Observado tras implementar: STALE / impact: material; no regenerado por restriccion del brief.
- [x] 4.6 Actualizar `aspec/backlog.md` registrando el cierre de Ola 2 Bloque 2 y marcando Ola 2 completa (Bloques 1 y 2), con validaciones y pendientes de push/PR/release.
- [x] 4.7 Ejecutar el baseline read-only: `node scripts/eval-baseline.mjs --out C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola2-guard/baseline-t6-guard.json --markdown-out C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola2-guard/baseline-t6-guard.md`.
- [ ] 4.8 Solicitar revisión completa con `@reviewer` y resolver hallazgos hasta obtener `APPROVE`.
- [ ] 4.9 Archivar el change: sync de los deltas a `aspec/specs/**` (vía merge determinístico) y mover a `aspec/changes/archive/{YYYY-MM-DD}-ancleto-guard-cli-opencode-pilot/`; verificar frescura del seed en read-only sin regenerarlo.
- [ ] 4.10 Re-ejecutar post-archive las validaciones del Entregable C y confirmar que no se tocaron `docs/technical-discovery/**`, `JEV/**`, `aspec/changes/ancleto-vscode-extension/**` ni la versión de `package.json`; no hubo push ni release.
