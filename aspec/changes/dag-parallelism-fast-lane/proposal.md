# Proposal: Paralelismo DAG, fast-lane de conformidad y scorer de riesgo determinista

## Why

El flujo Path A de `@ancleto/spec` serializa la implementación, la escritura de tests y el chequeo
de frescura del seed después de `approve-contract`, aunque esas ramas puedan operar sobre superficies
disjuntas. El camino crítico resultante agrega tiempo de pared innecesario (objetivo de esta
iniciativa: reducirlo 30–50 %). Además, `ancleto state next` sólo expone una única próxima acción y
no comunica qué ramas son elegibles en paralelo, por lo que el orquestador no tiene una fuente
determinista para decidir el DAG de ejecución.

Un change de conformidad sigue pasando por `@spec-writer` aunque su cita `spec:<capability>#<requirement>`
y su esqueleto de estado se puedan resolver y generar de forma determinista con cero turnos LLM y en
menos de 50 ms. Eso agrega costo y latencia a cambios cuyo comportamiento ya está especificado.

Path B de cambios puramente documentales o de tipeo no tiene un scorer determinista que distinga
riesgo bajo (docs/typo) de riesgo de comportamiento, API o persistencia. Sin ese scorer, el
orquestador no puede colapsar el camino documental a `pack + lint + commit` sin arriesgar un bypass
silencioso de spec, ni escalar automáticamente cuando el cambio toca código, prompts o configuración.

Además, existe un defecto operativo encontrado en el Change 3 (R4): `ancleto guard` clasifica como
operación de cierre un comando `orca orchestration send ... --body '... ancleto archive ...'` porque
`isClosingOperation` en `src/core/guard.js` evalúa regexes sobre el segmento completo —incluido el
texto entre comillas del `--body`— sin verificar el ejecutable real del comando.

### Evidencia basal reproducible de R4 (árbol actual)

- `src/core/guard.js:394` exporta `isClosingOperation(command = '', action = '')`.
- `src/core/guard.js:398` itera los segmentos producidos por `splitCommandSegments(command)`; el
  parseo quote-aware conserva el contenido de `--body '...'` dentro del mismo segmento.
- `src/core/guard.js:402` ejecuta `if (/\bancleto\s+archive\b/i.test(segment)) return true` sobre el
  segmento completo, de modo que un comando cuyo ejecutable es `orca` con `--body '... ancleto
  archive ...'` retorna `true`.
- En consecuencia, `evaluateSeedFreshness` (`src/core/guard.js:427` usa
  `isClosingOperation(input.command ?? seedInput.command, ...)`) clasifica ese comando como cierre y
  bloquea el gate cuando el seed está `STALE` con `impact: material` o `MISSING`.
- `test/guard.test.js` ya cubre que `git commit -m x` y `git tag v1` son desarrollo y que
  `sh -c "git push"` es cierre, pero no cubre comandos de ejecutables distintos de
  `ancleto`/`npm`/`git` con texto de archivo en sus argumentos.

## What Changes

- **R1 — Paralelismo DAG y `parallelActions` (sin romper el contrato actual)**:
  - `ancleto state next --json` agrega el campo aditivo `parallelActions` (array vacío cuando no hay
    ramas elegibles) que expone las ramas paralelas elegibles tras `approve-contract`, manteniendo
    `change`, `state`, `next`, `pendingGates`, `schemaVersion` y sus semánticas sin cambios.
  - En `contracted` expone `coder-implementation` (`@coder`, `src/**`), `tester-tests` (`@tester`,
    `test/**`) y `seed-check` (`@technical-discovery`, lectura sobre `docs/technical-discovery/**`);
    en `implementing` agrega `reviewer-checkpoint` (`@reviewer`, lectura sobre `affected-set`); en el
    resto de los estados devuelve `[]`.
  - El orquestador y el playbook documentan la ejecución paralela `@coder` ∥ `@tester` ∥ seed check
    con propiedad disjunta de archivos y `@reviewer` incremental por checkpoint en checkpoints
    congelados, con serialización obligatoria si una tarea cruza la propiedad de otra rama.
- **R2 — Fast-lane determinista de conformidad**:
  - Nuevo comando `ancleto conformity --ref 'spec:<capability>#<requirement>' --slug <slug> [--json]`
    que resuelve la cita contra `aspec/specs/<capability>/spec.md` reutilizando el resolvedor
    compartido con el preflight de `ancleto archive`, falla cerrado sin escribir ante cita/spec
    inválida o change existente y, en éxito, genera atómicamente `proposal.md` mínima y
    `.state.json` (`state: proposed`) en <50 ms y 0 turnos LLM.
  - El playbook y `agents/orchestrator.md` documentan que este fast-lane permite omitir
    `@spec-writer` y archivar `sin delta`; las allowlists de agentes incorporan los comandos nuevos.
- **R3 — Scorer de riesgo determinista para Path B**:
  - `src/core/risk-scorer.js` puro, sin dependencias, clasifica rutas en `low`/`medium`/`high` con
    señales y `recommendedPath`; `ancleto risk [--files <csv>] [--base <ref>] [--json]` lo expone
    read-only de forma determinista y fail-closed.
  - Path B docs/typo con `recommendedPath: 'fast-lane'` colapsa a `ancleto pack` + `npm run lint` +
    commit; cualquier señal de comportamiento/API/persistencia o fallo escala automáticamente a
    `spec-required` (Path A).
- **R4 — Fix operativo de `guard.js`**:
  - `isClosingOperation` clasifica por ejecutable real del segmento (`ancleto`, `npm`, `git`),
    preservando el parseo quote-aware, los valores de opciones globales y el desenvolvimiento
    recursivo de `sh -c`/`bash -c`; ignora argumentos/mensajes de otros comandos (`orca`, etc.) y
    mensajes de `git commit`/`git tag`. Se agrega test reproducido del caso `orca`.
- **R5 — Validación, archive y release 0.50.0**:
  - Se actualizan deltas de specs, tareas, content guards y allowlists/mirrors; se ejecutan
    `npm run lint`, `npm test`, `node src/cli/index.js specs check`, `node src/cli/index.js check`,
    `npm pack --dry-run` y `node scripts/eval-baseline.mjs`.
  - Se archiva el change con `ancleto archive --approve --allow-stale`, se promueven las decisiones
    aprobadas y se prepara la release `0.50.0` en `package.json`, los 2 campos raíz de versión de
    `package-lock.json` y `CHANGELOG.md`, sincronizando mirrors con `node src/cli/index.js upgrade`.
    Todo queda commiteado en la rama `feat/dag-parallelism-fast-lane` (sin `git push` ni
    `npm publish`).

## Impact

- Capacidades afectadas:
  - `control-plane-state`: MODIFIED de `Acción siguiente determinista con ancleto state next y gates explícitos`
    (campo aditivo `parallelActions` y sus escenarios).
  - `prompt-contracts`: ADDED de requisitos para el paralelismo DAG con propiedad disjunta y para el
    fast-lane de conformidad y scorer de riesgo en las superficies de prompt.
  - `guard`: ADDED de `Clasificación de operación de cierre por ejecutable real`.
  - `agent-command-allowlists`: MODIFIED de `Allowlists de comandos state verify y archive en agentes habilitados`
    (suma `ancleto conformity*` y `ancleto risk*`, mantiene `@technical-discovery` endurecido).
  - Capacidades nuevas: `conformity-fast-lane` (comando, generación atómica, rendimiento y archive
    `sin delta`) y `risk-scorer` (scorer puro y CLI `ancleto risk` con escalamiento Path B).
- Archivos de implementación previstos:
  - `src/core/state.js`, `src/cli/commands/state.js` (si requiere ajuste de contrato), `src/core/guard.js`,
    `src/core/archive.js`, `src/core/spec-citations.js` (nuevo), `src/core/conformity.js` (nuevo),
    `src/cli/commands/conformity.js` (nuevo), `src/core/risk-scorer.js` (nuevo),
    `src/cli/commands/risk.js` (nuevo), `src/cli/index.js`.
  - `agents/coder.md`, `agents/tester.md`, `agents/documenter.md`, `agents/orchestrator.md`;
    `skills/ancleto-orchestrator-playbook/SKILL.md`; `skills/ancleto-workflow/SKILL.md` y
    `skills/triage-clarifier/SKILL.md` (punteros mínimos); mirrors `.opencode/agents/` regenerados
    sólo por `ancleto upgrade`.
  - Tests nuevos/actualizados: `test/guard.test.js`, `test/state.test.js`, `test/cli-state.test.js`,
    `test/conformity.test.js` (nuevo), `test/cli-conformity.test.js` (nuevo),
    `test/risk-scorer.test.js` (nuevo), `test/cli-risk.test.js` (nuevo),
    `test/content-guards.test.js`, `test/affected-tests.json`.
  - Documentación/release: `CHANGELOG.md`, `package.json`, `package-lock.json`, `aspec/backlog.md`.
- Riesgo de regresión: el campo `parallelActions` es aditivo y `schemaVersion` permanece en `1`; el
  fix de `guard.js` debe conservar los casos existentes (`sh -c "git push"` como cierre, `git commit`
  y `git tag` como desarrollo). El fast-lane de conformidad reutiliza el resolvedor del archive para
  no divergir en fail-closed. Los prompts/skills que cambian tienen content guards: se actualizan en
  la misma tarea para no dejar la suite roja.
- No-goals:
  - No se toca JEV ni `ancleto-vscode-extension/`, ni el change activo ajeno
    `aspec/changes/ancleto-vscode-extension/`.
  - No se introducen dependencias de runtime (Node 24 ESM puro, sólo built-ins).
  - No se cambia la máquina de estados ni se agregan estados/eventos nuevos; el paralelismo se modela
    como ramas elegibles derivadas determinísticamente del estado.
  - No se automatiza la ejecución de implementación ni se levantan servidores/procesos en background
    desde el CLI.
  - No se hace `git push`, tag ni `npm publish`; la release queda preparada y commiteada en la rama.

### Supuestos y preguntas abiertas

- Supuesto: el orquestador sigue siendo quien decide delegar y `ancleto state next` sólo expone
  elegibilidad; `parallelActions` no autoriza por sí solo un gate humano.
- Supuesto: los cambios puramente documentales de la allowlist (`.md` en `docs/**`, `README.md`,
  `CHANGELOG.md`, `CONTRIBUTING.md`, `aspec/backlog.md`) son el único caso `low` del scorer; un
  cambio en `src/**` aunque sea un tipeo en comentario escala a `spec-required` (criterio
  conservador).
- Pregunta abierta para implementación: si `@tester` necesita escribir un fixture fuera de `test/**`,
  el orquestador serializa la rama (no se amplía la propiedad en paralelo).

## Decisiones

- **memory_key:** parallel-actions-additive-contract
  **Elección:** exponer `parallelActions` como campo aditivo en `ancleto state next --json`, manteniendo `schemaVersion: 1` y los campos `change`, `state`, `next` y `pendingGates` sin cambios.
  **Descartado:** agregar estados o eventos nuevos a la máquina de estados o cambiar la versión del esquema JSON.
  **Justificación:** la elegibilidad paralela se deriva de forma pura y determinista del estado actual en `src/core/state.js`, sin persistencia nueva y sin romper consumidores existentes.
  **Refs:** `spec:control-plane-state#Acción siguiente determinista con ancleto state next y gates explícitos`, `spec:prompt-contracts#Paralelización de la finalización y el registro de memoria`
  **Estado:** propuesto

- **memory_key:** conformity-shared-citation-resolver
  **Elección:** extraer la resolución de citas `spec:<capability>#<requirement>` a un resolvedor compartido usado por el preflight de `ancleto archive` y por el nuevo `ancleto conformity`.
  **Descartado:** duplicar la resolución dentro del comando nuevo o parsear la salida textual de `ancleto specs check`.
  **Justificación:** una única fuente fail-closed evita divergencia entre archive y fast-lane y mantiene el comando en proceso, sin subprocesos, dentro del objetivo de 50 ms.
  **Refs:** `spec:prompt-contracts#Clasificación de conformidad frente a cambio funcional`, `spec:archive-command#Archivo determinista en un comando con ancleto archive`
  **Estado:** propuesto

- **memory_key:** conformity-fast-lane-standalone-command
  **Elección:** exponer el fast-lane como comando dedicado `ancleto conformity --ref ... --slug ... [--json]` que genera atómicamente `proposal.md` y `.state.json`, permite omitir `@spec-writer` y archivar `sin delta`.
  **Descartado:** integrar la generación dentro de `ancleto specs check` o de `ancleto state`/`ancleto state transition`.
  **Justificación:** separa la validación read-only de la generación de artefactos, conserva los gates humanos con `--approve` y garantiza 0 turnos LLM con salida determinista y exit codes explícitos.
  **Refs:** `spec:prompt-contracts#Archive de un change de conformidad sin delta`, `spec:agent-command-allowlists#Allowlists de comandos state verify y archive en agentes habilitados`
  **Estado:** propuesto

- **memory_key:** risk-scorer-path-allowlist-fail-closed
  **Elección:** scorer puro por allowlist de rutas documentales en `src/core/risk-scorer.js` expuesto por `ancleto risk`; sólo `low` colapsa Path B docs/typo a `pack + lint + commit`, y `medium`, `high` o error escalan a `spec-required`.
  **Descartado:** integrar el scoring dentro de `ancleto pack` o `ancleto state`, o usar heurísticas de diff/LLM no deterministas.
  **Justificación:** el scorer debe operar antes de que exista un change y ser auditable y determinista; `pack` y `state` dependen del contexto del change activo y del presupuesto de bytes. La allowlist explícita con default fail-closed evita clasificar comportamiento, API o persistencia como docs/typo.
  **Refs:** `spec:prompt-contracts#Clasificación de conformidad frente a cambio funcional`, `spec:prompt-contracts#Fuente única de las reglas compartidas entre skill y agente`
  **Estado:** propuesto

- **memory_key:** guard-closing-by-real-executable
  **Elección:** clasificar operaciones de cierre en `isClosingOperation` por el ejecutable real del segmento (`ancleto`, `npm`, `git`) con parseo quote-aware y desenvolvimiento recursivo de `sh -c`/`bash -c`, ignorando argumentos y mensajes de otros ejecutables.
  **Descartado:** mantener regexes sobre el texto completo del segmento o agregar una excepción específica para `orca`.
  **Justificación:** el defecto es estructural (cualquier ejecutable con texto de archivo en argumentos bloquea el gate); clasificar por ejecutable real elimina la causa y preserva los casos existentes de `git push` y `sh -c "git push"`.
  **Refs:** `spec:guard#Regla de frescura del seed como gate determinista`, `spec:guard#Contrato CLI de ancleto guard con salida JSON, exit code y ayuda`
  **Estado:** propuesto
