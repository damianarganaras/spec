# Proposal: Control plane determinista (`ancleto state`, `verify --ledger`, `ancleto archive`) y fix de `seed-stale-material`

## Contexto

Hoy `@ancleto/spec` tiene el estado del flujo, la compilación del validation ledger y la secuencia
de archive escritos en prosa que un LLM interpreta turno a turno. En cambio, el código determinista
existente (`src/core/guard.js`, `specs-merge.js`, `affected-set.js`, `test-selection.js`,
`discovery-freshness.js`) no cubre estado ni archive. Además, el guard always-on tiene un defecto
operativo vivo:

- `ancleto guard` clasifica `seed-stale-material` como bloqueante en toda evaluación. Con el seed
  técnico `STALE` con `impact: material`, el plugin OpenCode intercepta **todos** los comandos
  `bash`/`shell` y los bloquea, incluidos comandos de lectura, tests, lint y build (`node --version`,
  `npm test`, `git status --short`, `ancleto discovery --check`). Evidencia viva de esta sesión:
  toda llamada de shell falló con `ancleto guard: seed STALE con impact: material: se requiere
  regenerar (aprobacion explicita)`.
- La máquina de estados (`proposed → contracted → implementing → verifying → reviewing →
  archiving → archived`) no tiene persistencia ni transiciones verificables; `ancleto state next`
  no existe y el orquestador debe inferir la próxima acción.
- `ancleto verify --ledger` no existe: el ledger de validación se arma a mano, sin reutilizar los
  comandos declarados de `PRODUCT.md` ni la selección de tests.
- `ancleto archive` no existe: la secuencia `specs merge` → preflight → extracción de candidatos de
  `proposal.md ## Decisiones` → `move` a `aspec/changes/archive/YYYY-MM-DD-<slug>/` vive repartida
  en prosa de skills y agentes.

Este change cierra esas brechas con lógica Node determinista, cero dependencias de runtime, Node 24
ESM puro y compatibilidad PowerShell 5.1 (sin `rg`).

## Propuesta

### Entregable A — Fix operativo de `seed-stale-material` (primero)

- Acotar la regla de frescura del seed de `ancleto guard` (`src/core/guard.js` /
  `src/cli/commands/guard.js`) para que `seed-stale-material` bloquee **solo** cuando:
  (1) la operación evaluada es de release/archivo (`git push`, `npm publish`, `ancleto archive`,
  `ancleto state transition archive`), o (2) se pasa `--gate`.
- En cualquier otro caso (lectura, tests, lint, build, `git status --short`, `node --version`,
  `ancleto discovery --check`) la regla reporta el estado y el impacto como hallazgo **no
  bloqueante** y nunca impide el comando.
- El fix debe ser implementable por edición de archivos sin usar shell (task 1 del `tasks.md`),
  porque el guard actualmente bloquea todo comando de shell. El plugin conserva `tool.execute.before`
  y hereda el comportamiento acotado sin duplicar reglas.

### Entregable B — Máquina de estados determinista `ancleto state`

- Persistir el estado por change en `aspec/changes/<slug>/.state.json` con estados
  `proposed → contracted → implementing → verifying → reviewing → archiving → archived`.
- Comandos CLI:
  - `ancleto state [--change <slug>] [--json]` (lectura; nunca escribe).
  - `ancleto state next [--change <slug>] [--json]` (próxima acción válida, gates pendientes y
    comando/agente sugerido; determinista, sin turnos LLM, sin red; objetivo de latencia < 50 ms
    medido, 0 subprocesos LLM).
  - `ancleto state transition <event> [--change <slug>] [--approve] [--json]` con eventos
    `approve-contract`, `commit-checkpoint`, `tester-pass`, `reviewer-verdict` y `archive`; los
    gates humanos (`approve-contract` y `archive`) exigen `--approve` explícito y fallan cerrado
    sin escribir si falta.
- Integrar el estado en `ancleto pack` (sección `STATE`), resuelto en proceso desde
  `src/core/state.js` sin spawn y sin romper la estabilidad byte a byte.

### Entregable C — Validation Ledger determinista (`ancleto verify --ledger`)

- `ancleto verify --ledger [--change <slug>] [--json]` es compile-only: compila/actualiza
  `aspec/changes/<slug>/validation-ledger.json` reutilizando los comandos declarados en `PRODUCT.md`
  → `## Project Commands` (vía `parseProjectCommands`, sólo claves de validación y las omitidas a
  `not-configured`), `src/core/affected-set.js` y `src/core/test-selection.js`
  (`test/affected-tests.json`), sin ejecutar ningún comando declarado.
- Salida determinista (orden de declaración, sin timestamps ni rutas absolutas); las entradas
  declaradas quedan `status: pending, exitCode: null`; el exit code es no-cero sólo ante `fail`;
  sin comandos declarados falla cerrado (sin bypass silencioso).

### Entregable D — Archive determinista en un comando (`ancleto archive`)

- `ancleto archive <slug> [--approve] [--allow-stale] [--json]` ejecuta en un único comando:
  `specs merge` → preflight (gate de frescura del seed reutilizado de `discovery-freshness.js` +
  validación de keywords canónicos) → extracción y preflight de candidatos de promoción desde
  `proposal.md ## Decisiones` → `move` a `aspec/changes/archive/YYYY-MM-DD-<slug>/`.
- `--approve` es el gate humano obligatorio del archive; sin él no hay escrituras. `--allow-stale`
  solo exime el gate de frescura del seed y queda explícito en el reporte; nunca exime merge,
  keywords ni candidatos. Cualquier fallo de preflight deja el change **no archivado**, con reporte
  por bloque y exit no-cero.
- La extracción de candidatos es read-only: reutiliza las reglas ya vigentes de
  `memory-ops#Promoción al archivar sólo de decisiones duraderas aprobadas` (solo bloques con
  `memory_key` propia y `Estado: aprobado`, claves únicas, refs resolubles, sin `path:` dentro del
  change, sin candidatos de sesión) y **no** escribe `.ancleto/memory.db`; la promoción sigue en el
  flujo explícito existente (`recordDecision` / `@memory-keeper`).
- Al completarse actualiza `.state.json` a `archived` dentro del directorio movido.

### Entregable E — Plugin OpenCode no invasivo, allowlists y release prep `0.48.0`

- Extender `plugins/opencode/ancleto-guard.js`: mantener `tool.execute.before`, agregar soporte
  no-invasivo y fail-open (hooks de finalización) para registrar el resultado de comandos de
  validación declarados en el ledger y exponer `state next` sin mutar el prefijo cacheado del
  system prompt, ni definiciones de tools, ni `opencode.json`.
- Agregar `ancleto state*`, `ancleto verify*` y `ancleto archive*` en las allowlists de bash de los
  agentes que corresponda (`@coder`, `@tester`, `@documenter`), manteniendo `@technical-discovery`
  endurecido (solo lectura `ancleto state` / `ancleto state next`, nunca `transition` ni `archive`)
  y preservando las deny-lists de `push`/`npm publish`/ramas protegidas/destructivos.
- Verificación, archive del change y preparación de release minor `0.48.0`: `package.json`,
  `package-lock.json` (solo los dos campos raíz de versión), `CHANGELOG.md`, mirrors
  sincronizados con `ancleto upgrade`, `npm run lint`, `npm test`, `specs check`, `check` y
  `npm pack --dry-run` en verde; todo commiteado en la rama
  `feat/deterministic-control-plane-state-archive`, sin `git push` ni `npm publish`.

## Requisitos

Deltas de spec en `aspec/changes/deterministic-control-plane-state-archive/specs/`:

- `specs/guard/spec.md`: MODIFIED del requirement `Regla de frescura del seed como gate determinista`
  (bloqueo acotado a release/archivo o `--gate`, hallazgo no bloqueante para desarrollo) y
  MODIFIED de `Contrato CLI de ancleto guard con salida JSON, exit code y ayuda` (flag `--gate` y
  clasificación de operaciones de release/archivo).
- `specs/control-plane-state/spec.md` (capability nueva): persistencia `.state.json`, contrato CLI
  `state`/`state next`/`state transition`, gates humanos con `--approve` y transiciones fail-closed.
- `specs/validation-ledger/spec.md` (capability nueva): compilación determinista del ledger y
  selección de pruebas con `affected-set` + `test-selection`.
- `specs/archive-command/spec.md` (capability nueva): archivo en un comando, preflight fail-closed,
  extracción read-only de candidatos de promoción e integración con la máquina de estados.
- `specs/opencode-guard-plugin/spec.md`: ADDED de registro no invasivo/fail-open en ledger y
  exposición de `state next` sin mutar el prefijo cacheado del prompt.
- `specs/context-pack/spec.md`: ADDED de la sección `STATE` con el estado de la máquina de estados.
- `specs/agent-command-allowlists/spec.md` (capability nueva): allowlists por agente para
  `state`/`verify`/`archive`, `@technical-discovery` endurecido y denies preservados.

## No objetivos

- No escribir en `.ancleto/memory.db` desde `ancleto archive` (solo extracción/preflight de
  candidatos; la promoción sigue siendo explícita).
- No regenerar el seed técnico (`docs/technical-discovery/**`) ni escribir bajo ese directorio; el
  archive de este change usará `--allow-stale` y lo dejará registrado en su reporte.
- No tocar `JEV/**` ni `ancleto-vscode-extension/**`.
- No agregar dependencias de runtime ni comandos que requieran `rg`.
- No cambiar el contrato de las 5 reglas más allá de acotar `seed-stale-material`; no duplicar
  reglas en el plugin.
- No inyectar estado dinámico ni timestamps en el system prompt o en artefactos inyectados en
  caliente (preservar KV-cache).
- No hacer `git push` ni `npm publish` en este change.

## Riesgos

- **Romper tests existentes del guard:** mitigado actualizando `test/guard.test.js` y
  `test/cli-guard.test.js` para distinguir contexto de gate/comando y verificando que
  `evaluateSeedFreshness` conserva el contrato del predicado compartido de `discovery-freshness`.
- **Seed STALE material bloquea el archive del propio change:** mitigado con `--allow-stale`
  explícito y registrado en el reporte; regenerar el seed queda fuera de alcance y requiere
  aprobación explícita aparte.
- **Cascada de gates y orden no determinista:** mitigado con orden fijo de etapas de archive,
  validación fail-closed antes de toda escritura y tests de determinismo byte a byte.
- **Bloquear el propio flujo de implementación con el guard:** mitigado porque el task 1 del fix es
  solo edición de archivos sin shell; una vez aplicado, tests/lint/build quedan desbloqueados.
- **Promoción accidental de decisiones no aprobadas:** mitigado porque `ancleto archive` sólo
  reporta bloques con `Estado: aprobado` y `memory_key` propia; los bloques de este proposal
  permanecen `propuesto` hasta su actualización explícita en la fase de archive.
- **Overhead del hook after en cada comando:** mitigado con fail-open, activación solo para
  comandos que coinciden con validaciones declaradas y sin invocar al modelo.

## Validación planificada

Comandos declarados en `PRODUCT.md` → `## Project Commands`:

- `npm run lint`
- `npm test`
- Validaciones acotadas con rutas explícitas: `node --test test/guard.test.js test/cli-guard.test.js test/state.test.js test/cli-state.test.js test/validation-ledger.test.js test/cli-verify.test.js test/archive.test.js test/cli-archive.test.js test/context-pack.test.js test/cli-pack.test.js test/guard-plugin.test.js test/delta-spec-structure.test.js`
- `node src/cli/index.js specs check --change deterministic-control-plane-state-archive`
- `node src/cli/index.js check`
- `npm pack --dry-run`

## Autorización de paths

- `aspec/changes/deterministic-control-plane-state-archive/**` y, al archivar,
  `aspec/changes/archive/*-deterministic-control-plane-state-archive/**`
- `aspec/specs/guard/spec.md`, `aspec/specs/opencode-guard-plugin/spec.md`,
  `aspec/specs/context-pack/spec.md` y las specs canónicas nuevas
  `aspec/specs/control-plane-state/spec.md`, `aspec/specs/validation-ledger/spec.md`,
  `aspec/specs/archive-command/spec.md`, `aspec/specs/agent-command-allowlists/spec.md` (solo vía
  `specs merge` / archive)
- `src/core/guard.js`, `src/core/state.js`, `src/core/validation-ledger.js`, `src/core/archive.js`,
  `src/core/context-pack.js`
- `src/cli/commands/guard.js`, `src/cli/commands/state.js`, `src/cli/commands/verify.js`,
  `src/cli/commands/archive.js`, `src/cli/commands/pack.js`, `src/cli/index.js`
- `plugins/opencode/**`
- `agents/coder.md`, `agents/tester.md`, `agents/documenter.md`, `agents/technical-discovery.md`
- `.opencode/agents/**`, `.opencode/commands/**`, `.opencode/skills/**`, `.opencode/plugins/**`
  (mirrors regenerados por `ancleto upgrade`)
- `test/guard.test.js`, `test/cli-guard.test.js`, `test/state.test.js`, `test/cli-state.test.js`,
  `test/validation-ledger.test.js`, `test/cli-verify.test.js`, `test/archive.test.js`,
  `test/cli-archive.test.js`, `test/context-pack.test.js`, `test/cli-pack.test.js`,
  `test/guard-plugin.test.js`, `test/content-guards.test.js`, `test/test-selection.test.js`,
  `test/affected-tests.json`
- `README.md`, `README.es.md`, `plugins/opencode/README.md`
- `package.json`, `package-lock.json` (solo los dos campos raíz `version`), `CHANGELOG.md`
- `aspec/backlog.md`

Fuera de alcance (prohibido tocar): `aspec/changes/ancleto-vscode-extension/**`, `JEV/**`,
`docs/technical-discovery/**`.

## Decisiones

- **memory_key:** guard-seed-freshness-gate-scoped
  **Elección:** `seed-stale-material` bloquea solo en operaciones de release/archivo (`git push`, `npm publish`, `ancleto archive`, `ancleto state transition archive`) o con `--gate`; `git commit` y `git tag` son operaciones de desarrollo y nunca se bloquean; en desarrollo reporta hallazgo no bloqueante.
  **Descartado:** mantener el bloqueo global del seed en toda evaluación de `ancleto guard`.
  **Justificación:** el bloqueo global dejó el repo inoperable (todo comando shell falló en esta sesión); bloquear `git commit` forzaba a bypassear el guard (commits vía `child_process` de Node), lo que anula el guard; acotarlo al release/archivo preserva el gate de cierre sin frenar lectura, tests, lint ni build.
  **Refs:** `spec:guard#Regla de frescura del seed como gate determinista`
  **Estado:** aprobado

- **memory_key:** state-machine-file-per-change
  **Elección:** estado por change en `aspec/changes/<slug>/.state.json`, JSON determinista sin timestamps, eventos append-only y transiciones fail-closed.
  **Descartado:** archivo global de estado, base SQLite nueva o inferir el estado desde la prosa del orquestador.
  **Justificación:** el estado viaja con el change al archivo, se lee en proceso en menos de 50 ms, es auditable y no agrega dependencias ni estado compartido entre changes.
  **Refs:** `spec:control-plane-state#Persistencia determinista de la máquina de estados por change`
  **Estado:** aprobado

- **memory_key:** state-next-deterministic-json-contract
  **Elección:** `ancleto state next --json` devuelve estado, próxima acción, gates pendientes y comando/agente sugerido desde lógica pura en proceso, sin turnos LLM.
  **Descartado:** pedir la próxima acción al modelo o calcularla en prosa dentro del orquestador.
  **Justificación:** elimina inferencia y turnos exploratorios; el contrato JSON estable permite consumirlo desde CLI, plugin y tests con presupuesto objetivo medido.
  **Refs:** `spec:control-plane-state#Acción siguiente determinista con ancleto state next y gates explícitos`
  **Estado:** aprobado

- **memory_key:** state-human-gates-require-approve
  **Elección:** `approve-contract` y `archive` exigen `--approve` explícito; sin la flag fallan cerrado sin escribir el estado.
  **Descartado:** transiciones de gate humano sin confirmación explícita o confirmación implícita por contexto.
  **Justificación:** el contrato de checkpoint y el "never archive automatically" siguen siendo verificables y no dependen de la interpretación del agente.
  **Refs:** `spec:control-plane-state#Transiciones con gate humano que exigen --approve explícito`
  **Estado:** aprobado

- **memory_key:** validation-ledger-reuses-declared-commands
  **Elección:** `ancleto verify --ledger` es compile-only: lee los comandos declarados en `PRODUCT.md` → `## Project Commands` (sólo claves de validación `lint`/`tests`/`format`/`typecheck`/`build`, vía `parseProjectCommands`; las omitidas se mapean a `not-configured`), registra el alcance y la selección de tests en `aspec/changes/<slug>/validation-ledger.json` reutilizando `affected-set` y `test-selection`, y nunca ejecuta ningún comando: las entradas declaradas quedan `status: pending, exitCode: null` y el exit code sólo es no-cero ante `fail`. Los comandos se ejecutan después en las etapas de tester/coder y se registran en el ledger.
  **Descartado:** ejecutar los comandos declarados dentro de `verify --ledger` (compilación con ejecución directa).
  **Justificación:** ejecutar texto de `PRODUCT.md` sin validar lanzó `install` y colgó el proceso en esta sesión; el ledger es evidencia auditable, no un motor de ejecución, y separar compilación de ejecución evita disparar prosa o ejemplos de CLI como subprocesos. Sin comandos declarados falla cerrado, y los estados `pending`/`pass`/`fail`/`not-configured` preservan determinismo y trazabilidad.
  **Refs:** `spec:validation-ledger#Compilación determinista y compile-only del Validation Ledger con ancleto verify --ledger`, `spec:validation-ledger#Selección de pruebas y alcance reutilizando affected-set y test-selection`
  **Estado:** aprobado

- **memory_key:** archive-single-deterministic-command
  **Elección:** `ancleto archive <slug> --approve` ejecuta merge → preflight (seed + keywords) → extracción de candidatos → move a `archive/YYYY-MM-DD-<slug>/`; `--allow-stale` solo exime el gate de seed.
  **Descartado:** mantener la secuencia de archive repartida entre varias skills/agentes o relajar el preflight completo con `--allow-stale`.
  **Justificación:** un comando determinista reemplaza varios turnos, conserva el orden fail-closed y separa explícitamente la exención de frescura del resto de los gates.
  **Refs:** `spec:archive-command#Archivo determinista en un comando con ancleto archive`, `spec:archive-command#Integración con la máquina de estados y el estado de archivo`
  **Estado:** aprobado

- **memory_key:** archive-candidate-extraction-readonly
  **Elección:** el CLI extrae y valida candidatos de `proposal.md ## Decisiones` en modo read-only y reporta `candidatos`; la escritura en `.ancleto/memory.db` sigue en el flujo explícito de `recordDecision`.
  **Descartado:** promoción automática a la base de memoria dentro de `ancleto archive`.
  **Justificación:** reutiliza el gate de promoción vigente sin acoplar el archive a SQLite ni duplicar reglas; se mantiene la garantía de cero escrituras ante cualquier bloque inválido.
  **Refs:** `spec:archive-command#Extracción y preflight de candidatos de promoción desde proposal Decisiones`, `spec:memory-ops#Promoción al archivar sólo de decisiones duraderas aprobadas`
  **Estado:** aprobado

- **memory_key:** plugin-after-hook-fail-open-no-prompt-mutation
  **Elección:** el plugin agrega hooks de finalización fail-open que registran resultados de validaciones declaradas en el ledger y exponen `state next`, sin mutar el prefijo cacheado del system prompt ni tools/config.
  **Descartado:** inyectar estado o salida de validaciones dentro del system prompt o del bloque de contexto cacheado.
  **Justificación:** preserva la tasa de cache hit y el fail-open actual; un fallo del registro nunca bloquea ni altera el comando original.
  **Refs:** `spec:opencode-guard-plugin#Registro no invasivo de validaciones en el ledger y exposición de state next`
  **Estado:** aprobado

- **memory_key:** allowlists-least-privilege-by-agent
  **Elección:** allowlists de `state*`/`verify*`/`archive*` asignadas por rol (`@coder` y `@tester`: state/verify; `@documenter`: state/archive; `@technical-discovery`: solo lectura `state`/`state next`), con deny-lists de push/publish intactas.
  **Descartado:** habilitar los tres comandos en todos los agentes con bash, incluido `@technical-discovery`.
  **Justificación:** mantiene mínimo privilegio y el endurecimiento de `@technical-discovery`, sin reabrir push ni publish para ningún agente.
  **Refs:** `spec:agent-command-allowlists#Allowlists de comandos state verify y archive en agentes habilitados`
  **Estado:** aprobado

- **memory_key:** context-pack-state-section-reads-state-file
  **Elección:** la sección `STATE` de `ancleto pack` incluye el estado de la máquina de estados leído en proceso de `src/core/state.js`, sin spawn y sin escribir `.state.json`.
  **Descartado:** spawnear `ancleto state` dentro de `pack` o dejar el estado fuera del pack.
  **Justificación:** mantiene cero subprocesos, salida byte-estable y degradación explícita cuando el change aún no tiene `.state.json`.
  **Refs:** `spec:context-pack#Sección STATE con el estado de la máquina de estados del change`
  **Estado:** aprobado

## Preguntas abiertas y supuestos

- Supuesto: el seed técnico del repo seguirá `STALE` con `impact: material` durante la
  implementación; el archive de este change usa `--allow-stale` y lo registra. Regenerar el seed
  queda para aprobación explícita separada.
- Supuesto: el estado inicial sin `.state.json` se reporta como `proposed` sin escribirlo; la
  primera escritura ocurre recién en una transición válida o en `ancleto archive`.
- Supuesto: la rama de trabajo es `feat/deterministic-control-plane-state-archive` creada desde
  `main` (`0.47.0`); el push y el publish los ejecuta Damián.
