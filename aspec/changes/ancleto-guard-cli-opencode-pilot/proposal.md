# Proposal: Ola 2 Bloque 2 — `ancleto guard` (Capa 1 CLI determinista) y piloto opt-in de plugin OpenCode

**Funcional con deltas `ADDED` en `guard` (nueva), `opencode-guard-plugin` (nueva) y `prompt-contracts`.**
Se agrega `ancleto guard` como Capa 1 determinista con cinco reglas prosa→deterministas acordadas en
auditoría (Ronda 2), y un piloto opt-in de plugin/shim de OpenCode (Capa 2) que delega en esa Capa 1
sin mutar el system prompt ni las definiciones de tools.

## Contexto

- Segundo bloque de la Ola 2 de `@ancleto/spec`, partiendo de la rama
  `feat/ola2-guard-cli-opencode-pilot` (base `origin/main`).
- La auditoría Ronda 2 acordó convertir cinco reglas hoy expresadas en prosa (validaciones
  declarativas, commit/no-push/ramas protegidas, comandos destructivos, idioma/keywords de artifacts
  y frescura del seed) en checks deterministas ejecutables por CLI, reutilizando la lógica y el gate
  de frescura ya existentes.
- El technical seed está `STALE` por decisión explícita de no regenerarlo; sólo se observa con
  `discovery --check`.
- Existe una precedente de extracción Strangler Fig (`memory` y `discovery` en `src/cli/commands/`
  con `src/cli/lib/flags.js`) y una suite que exige 0 directivas `eslint-disable`.

## Propuesta

### Entregable A — `ancleto guard` (Capa 1 CLI determinista, 0 dependencias runtime)

- Lógica pura de evaluación en `src/core/guard.js` (0 dependencias externas, sin I/O, unit-testable)
  y comando CLI en `src/cli/commands/guard.js` reutilizando `flagValue` de `src/cli/lib/flags.js`,
  conectado al dispatch de `src/cli/index.js`.
- Las 5 reglas prosa→deterministas acordadas en auditoría (Ronda 2):
  1. **Validación declarativa:** verificar que existan y se reporten los checks configurados por el
     proyecto (`PRODUCT.md` → `## Project Commands` / política de `templates/AGENTS.md` 23–32) sin
     bypass silencioso, sin inventar comandos.
  2. **Commit scope / no-push / ramas protegidas / file-set:** detectar y bloquear intentos de
     `git push`, commits sobre `main`/`master` o fuera del conjunto de archivos permitido.
  3. **Comandos destructivos / no-delete:** detectar y bloquear `rm -rf`, `git reset --hard`,
     `git clean -fd` y el borrado de specs o archivos protegidos.
  4. **Idioma de artifacts / keywords:** validar consistencia de idioma configurado y presencia de
     keywords canónicos en artifacts SDD (`proposal.md`, `design.md`, `tasks.md`, specs y deltas).
  5. **Seed freshness gate:** integrar el check determinista de frescura reutilizando
     `discovery --check --gate` / `src/core/discovery-freshness.js` sin duplicar el cálculo de impacto.
- Salida estructurada con `--json`, reporte legible sin `--json`, exit code determinista (`0` pass,
  no-cero block) y `--help`/`-h` sin ejecución ni escrituras. El comando es read-only: no ejecuta las
  acciones evaluadas ni modifica archivos.
- Suite unitaria en `test/guard.test.js` y suite CLI en `test/cli-guard.test.js` (helpers `run` y
  `withDir` de `test/support/cli.js`), coupling en `test/affected-tests.json` y 0 `eslint-disable`.

### Entregable B — Piloto opt-in de plugin/shim en OpenCode (Capa 2)

- Plugin/shim minimalista opt-in bajo `plugins/`, documentado e instalable/referenciable de forma
  explícita, sin activarse por defecto ni romper proyectos existentes.
- El shim delega la evaluación determinista en `ancleto guard` (Capa 1) y es no invasivo: no muta el
  system prompt ni las definiciones de tools, preservando el ~95% de prompt cache hit rate en OpenCode.
- Documentación del uso de `ancleto guard` y del piloto opt-in en `README.md`; `aspec/backlog.md`
  registra el cierre de Ola 2 (Bloques 1 y 2). Las specs canónicas afectadas se actualizan sólo vía
  sync/archive de los deltas.

### Entregable C — Validación completa, Snapshot T6, `@reviewer` y archive

- Gates post-archive: `npm run lint`; `node --test "test/*.test.js"`; `node src/cli/index.js check`
  (0 drift de contenido en mirrors `.opencode/`); `node src/cli/index.js specs check`;
  `node src/cli/index.js discovery --check` (sólo observación, NO regenerar seed).
- Ejecutar `node scripts/eval-baseline.mjs --out C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola2-guard/baseline-t6-guard.json --markdown-out C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola2-guard/baseline-t6-guard.md`.
- Pasar `@reviewer` hasta `APPROVE`, archivar con sync de deltas a `aspec/specs/**` y verificar
  frescura del seed en read-only sin regenerarlo.

## Requisitos

- `ancleto guard` evalúa las 5 reglas de forma determinista y read-only, con `--json`, exit code
  `0` en pass y no-cero en block, y `--help` sin ejecución ni escrituras.
- La lógica pura vive en `src/core/guard.js` sin dependencias externas ni I/O; el comando en
  `src/cli/commands/guard.js` reutiliza `flagValue` y se despacha desde `src/cli/index.js`.
- El piloto de OpenCode es opt-in, no muta system prompt ni definiciones de tools y delega en
  `ancleto guard` sin duplicar reglas.
- `test/guard.test.js`, `test/cli-guard.test.js` y `test/affected-tests.json` cubren las reglas y el
  contrato CLI; la suite mantiene 0 `eslint-disable` y `test/linter-config.test.js` sigue verde.
- `aspec/specs/**` se actualiza sólo vía sync/archive de los deltas.

## No objetivos

- No regenerar `docs/technical-discovery/`.
- No tocar `JEV` ni `aspec/changes/ancleto-vscode-extension/`.
- No cambiar la versión de `package.json`, no hacer `git push` ni release npm.
- No agregar dependencias externas de runtime.
- No activar el plugin de OpenCode por defecto ni modificar prompts/definiciones de tools.

## Riesgos

- **Falso positivo de las reglas sobre comandos o textos legítimos:** mitigado con evaluadores puros
  sobre entradas explícitas y tests de pass/block por regla.
- **Duplicación del cálculo de frescura del seed:** mitigado reutilizando `discovery-freshness.js` /
  `discovery --check --gate` como fuente única.
- **Activación inadvertida del piloto:** mitigado con opt-in explícito y tests que confirman que
  `install`/`upgrade` sin opt-in no lo activan.
- **Seed `STALE`:** no se regenera por restricción explícita; se registra la observación en el cierre.

## Validación planificada

- `npm run lint` (exit 0, sin `eslint-disable`).
- `node --test "test/*.test.js"` con pass/skipped/fail y duración ms reportados.
- `node --test test/guard.test.js`, `node --test test/cli-guard.test.js`,
  `node --test test/delta-spec-structure.test.js` y `node --test test/linter-config.test.js`.
- `node src/cli/index.js check` (sin drift de contenido en `.opencode/`).
- `node src/cli/index.js specs check` y `node src/cli/index.js discovery --check` (observación).
- Baseline read-only:
  `node scripts/eval-baseline.mjs --out C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola2-guard/baseline-t6-guard.json --markdown-out C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola2-guard/baseline-t6-guard.md`.

## Autorización de paths

Permitidos para este change:

- `aspec/changes/ancleto-guard-cli-opencode-pilot/**`
- `src/core/guard.js` (nuevo)
- `src/cli/commands/guard.js` (nuevo)
- `src/cli/index.js`
- `test/guard.test.js` (nuevo)
- `test/cli-guard.test.js` (nuevo)
- `test/affected-tests.json`
- `plugins/**` (piloto opt-in de OpenCode)
- `README.md`
- `aspec/backlog.md`
- `aspec/specs/**` (sólo vía sync/archive del delta)

Fuera de autorización: `docs/technical-discovery/**`, `JEV/**`,
`aspec/changes/ancleto-vscode-extension/**`, `package.json` (versión), cualquier push o release npm.

## Decisiones

- **memory_key:** guard-capa1-logica-pura-y-comando-fino
  **Elección:** concentrar la evaluación pura en `src/core/guard.js` (0 dependencias, sin I/O) y el contrato CLI en `src/cli/commands/guard.js` reutilizando `flagValue` de `src/cli/lib/flags.js`, despachado desde `src/cli/index.js`.
  **Descartado:** implementar las reglas dentro de `src/cli/index.js` o agregar dependencias externas de runtime.
  **Justificación:** mantiene la lógica unit-testable de forma determinista y sigue el patrón Strangler Fig ya usado por `memory` y `discovery`, sin engordar el entrypoint ni sumar dependencias.
  **Refs:** `spec:guard#Arquitectura determinista de ancleto guard con cero dependencias`
  **Estado:** propuesto

- **memory_key:** guard-cinco-reglas-prosa-deterministas
  **Elección:** implementar las cinco reglas acordadas en auditoría (validaciones declarativas, commit/no-push/ramas protegidas, comandos destructivos, idioma/keywords de artifacts y frescura del seed) como evaluaciones deterministas, reutilizando `discovery --check --gate` / `discovery-freshness.js` para el gate de seed.
  **Descartado:** limitar `ancleto guard` a un subconjunto de reglas o reimplementar el cálculo de frescura e impacto del seed.
  **Justificación:** convierte la prosa operativa en checks verificables sin crear una segunda fuente de verdad para la frescura del seed.
  **Refs:** `spec:guard#Regla de validaciones declarativas sin bypass silencioso`, `spec:guard#Regla de frescura del seed como gate determinista`, `spec:prompt-contracts#Reglas de prosa con respaldo determinista en ancleto guard`
  **Estado:** propuesto

- **memory_key:** guard-contrato-cli-json-exit-determinista
  **Elección:** exponer `ancleto guard` como comando read-only con salida legible por defecto, `--json` estructurado con resultado global y por regla, exit code `0` en pass y no-cero en block, y `--help`/`-h` sin ejecución ni escrituras.
  **Descartado:** un modo sólo advisory con exit code siempre 0 o una salida de texto libre sin contrato parseable.
  **Justificación:** permite usarlo como compuerta determinista desde scripts y desde el shim de OpenCode sin interpretar prosa ni mutar el proyecto.
  **Refs:** `spec:guard#Contrato CLI de ancleto guard con salida JSON, exit code y ayuda`
  **Estado:** propuesto

- **memory_key:** opencode-pilot-opt-in-no-invasivo
  **Elección:** distribuir el shim de OpenCode como piloto opt-in bajo `plugins/`, documentado e instalable/referenciable explícitamente, que delega en `ancleto guard` sin mutar el system prompt ni las definiciones de tools.
  **Descartado:** activarlo por defecto en `install`/`upgrade` o inyectar reglas de guard en el system prompt de OpenCode.
  **Justificación:** preserva el ~95% de prompt cache hit rate en OpenCode y evita romper proyectos existentes que no optaron por el piloto.
  **Refs:** `spec:opencode-guard-plugin#Plugin piloto opt-in de OpenCode sin activación por defecto`, `spec:opencode-guard-plugin#Delegación en ancleto guard sin mutar prompts ni tools`
  **Estado:** propuesto
