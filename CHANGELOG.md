# Changelog

Todas las versiones notables de `@ancleto/spec`.

## [0.51.1] - 2026-12-29

### Fixed
- **Registro de proyectos**: el auto-registro omite rutas bajo `os.tmpdir()` (ruta canónica, contención por segmento y case-insensitive en Windows), salvo `ANCLETO_PROJECTS_FILE` explícito o `ancleto projects scan` explícito; `src/core/projects-registry.js` nuevo y consumido por `registerProject`/`projectsScan` en `src/cli/index.js`.
- **Aislamiento de tests CLI**: `test/support/cli.js` inyecta por defecto un `ANCLETO_PROJECTS_FILE` temporal aislado por invocación (incluye valores `''`/whitespace como override real) y los call sites que invocaban la CLI con `spawn`/`spawnSync`/`execFileSync` fueron migrados al helper o al mismo aislamiento.

### Tests
- Suites nuevas: `test/projects-registry.test.js` (unit del helper) y `test/cli-projects-registry.test.js` (CLI: `init`/`install` en tmpdir no crean ni modifican el registro real, override explícito sí registra, `projects scan` explícito registra y `--dry-run` no, proyecto fuera de tmpdir sigue auto-registrándose, registro preexistente conserva bytes y `mtime`). `npm test`: 1897 tests, 0 fail, 5 skipped preexistentes.

### Notas
- Change cerrado: `isolate-projects-registry-tmpdir` archivado en `aspec/changes/archive/2026-12-29-isolate-projects-registry-tmpdir/`; delta sincronizado en `aspec/specs/cli-diagnostics/spec.md` (2 requirements nuevos).
- Release PATCH 0.51.1 preparada en rama `fix/isolate-projects-registry-tmpdir` (commits `ef0e71c` + `a98e9c0`); push, PR, tag y publicación pendientes de Damián.

## [0.51.0] - 2026-12-29

### Added
- **`ancleto telemetry` (CASD)**: comando determinista `--since <N>d --db <path> --prune-days <N> --json` que copia `opencode.db` (con `-wal`/`-shm`) y `.ancleto/memory.db` a un temporal propio read-only y limpia al terminar; agrega métricas por proyecto/change (sesiones root/hijas, turnos assistant, tool calls, tokens, costo, duración p50/p90, cache hit), minería read-only de memoria con candidatos de poda y bloque `casd.baselineComparable`/`reviewQueue`; allowlist `ancleto telemetry*` en `@coder`, `@tester` y `@documenter`.
- **Routing adaptativo por tiers de modelo**: `src/core/tier-routing.js` puro (`recommendTier`/`resolveTierRouting`) con tiers 0..3 por riesgo y paso, delegando la resolución de modelos en `tier-models`/`model-catalog`; campo aditivo `routing` en `ancleto risk --json` y `ancleto state next --json` (`models: null` en control plane) sin cambiar campos existentes.

### Fixed
- **Ventanas de consola en Windows**: `windowsHide: true` en todos los call sites de `spawn`/`spawnSync`/`execFile`/`execFileSync` del plugin OpenCode, `src/**`, `scripts/**` y `test/support/**`, conservando las demás opciones y la inyección de `spawn` de los helpers testeables.

### Tests
- Suites nuevas/actualizadas: `test/telemetry.test.js`, `test/cli-telemetry.test.js`, `test/tier-routing.test.js`, `test/windows-hide.test.js`, `test/support/telemetry-fixture.js`, `test/cli-risk.test.js`, `test/cli-state.test.js`, `test/content-guards.test.js`, `test/model-catalog.test.js` y `test/affected-tests.json`.

### Notas
- Change cerrado: `aspec/changes/casd-telemetry-model-tiers/`; deltas sincronizados en `aspec/specs/**`.
- Release MINOR 0.51.0 preparada en rama `feat/casd-telemetry-model-tiers`; push, PR, tag y publicación pendientes de Damián.

## [0.50.0] - 2026-12-29

### Added
- **Paralelismo DAG en el control plane**: `ancleto state next --json` expone `parallelActions` aditivo (orden canónico) con `@coder` sobre `src/**` ∥ `@tester` sobre `test/**` ∥ seed check read-only sobre `docs/technical-discovery/**`, y `@reviewer` incremental por checkpoint sobre `affected-set` en `implementing`; los contratos de orquestador y playbook documentan la ejecución paralela con propiedad disjunta.
- **Fast-lane determinista de conformidad (`ancleto conformity`)**: comando determinista `--ref 'spec:<capability>#<requirement>' --slug <slug> [--json]` que valida la cita con un resolvedor compartido fail-closed (`src/core/spec-citations.js`, reutilizado por `ancleto archive`) y genera `proposal.md` + `.state.json` atómicamente en estado `proposed`.
- **Scorer determinista de riesgo (`ancleto risk`)**: comando read-only `--files <csv> | --base <ref> --json` con señales estables `low`/`medium`/`high`; docs/typo permitidos colapsan Path B a `ancleto pack` + `npm run lint` + commit y el riesgo `medium`/`high` escala automáticamente a Path A.

### Changed
- **Clasificación de operación de cierre por ejecutable real**: `isClosingOperation`/`inferCommandAction` en `src/core/guard.js` analizan segmentos quote-aware y el ejecutable real (`ancleto`, `npm`, `git`, con sufijos Windows normalizados), ignorando argumentos de otros ejecutables (`orca`, `echo`, etc.) y mensajes de `git commit`/`git tag`; `ancleto guard` infiere la acción con el mismo clasificador.
- **Allowlists de comandos**: `@coder`, `@tester` y `@documenter` habilitan `ancleto conformity*` y `ancleto risk*` antes de las deny-lists; `@technical-discovery` permanece endurecido.

### Fixed
- **`ancleto guard`**: `ancleto risk` sin `--files` incluye archivos untracked (`git ls-files --others --exclude-standard --full-name`) en el conjunto de rutas cambiadas fail-closed; escritura de conformidad reclama el directorio del change de forma atómica sin borrar directorios ajenos.

### Tests
- Suites nuevas/actualizadas: `test/state.test.js`, `test/cli-state.test.js`, `test/guard.test.js`, `test/cli-guard.test.js`, `test/conformity.test.js`, `test/cli-conformity.test.js`, `test/risk-scorer.test.js`, `test/cli-risk.test.js`, `test/archive.test.js`, `test/content-guards.test.js` y `test/affected-tests.json`.

### Notas
- Change archivado: `aspec/changes/archive/2026-12-29-dag-parallelism-fast-lane/`; deltas sincronizados en `aspec/specs/**`.
- Release MINOR 0.50.0 preparada en rama `feat/dag-parallelism-fast-lane`; push, PR, tag y publicación pendientes de Damián. Seed técnico `STALE`/`impact: material` archivado con `--allow-stale`, sin regenerar.

## [0.49.0] - 2026-12-29

### Added
- **Contrato de retorno JSON de subagentes**: `{status, files, ledger, flags, summary}` y envelope de delegación estructurado (`stage, agent, language, requirements, constraints, context, environment`).
- **Presupuesto de lectura por `ancleto pack --budget`**: reemplaza el techo de prosa para acotar el contexto leído por el orquestador.

### Changed
- **Fuente única de verdad del contrato de prompts**: machine-env canónico en `agents/orchestrator.md` con punteros de una línea, directiva de lectura de `AGENTS.md` en una línea, definición de conformidad unificada, comandos recortados a 16 wrappers respaldados por skill (`commands/cleto-transplant.md` explícitamente fuera de la regla).
- **Nueve skills `skills/ancleto-orchestrator-*` consolidadas** en `skills/ancleto-orchestrator-playbook/SKILL.md`.
- **Content guards actualizados** con asserts respaldados por mutación.
- **Baseline de tamaño medido**: envelope de arranque 57,501 B (~13.4K tok) → 34,161 B (~8.0K tok), −40 %; Q = 0.90, ΔQ = 0; `agents/orchestrator.md` 23,838 → 24,479 B.

### Tests
- Suites nuevas/actualizadas: `test/content-guards.test.js`, `test/eval-baseline.test.js`, `test/linter-config.test.js`, `test/delta-spec-structure.test.js`, `test/affected-set.test.js`, `test/machine-env.test.js` y `test/affected-tests.json`.

### Notas
- Change archivado: `aspec/changes/archive/2026-12-29-contract-slim-json-returns/`; delta sincronizado en `aspec/specs/prompt-contracts/spec.md`.
- Release MINOR 0.49.0 preparada en rama `feat/contract-dedup-slim-json-returns`; push, PR, tag y publicación pendientes de Damián.

## [0.48.0] - 2026-12-28

### Added
- **Control plane determinista (`ancleto state`)**: persistencia atómica del estado del change en `aspec/changes/<slug>/.state.json` (sin timestamps), `ancleto state` (lectura), `ancleto state next` (próxima acción determinista, sin red ni turnos LLM) y `ancleto state transition` con `--approve` sobre `proposed → contracted → implementing → verifying → reviewing → archiving → archived`; change activo ambiguo fail-closed.
- **`ancleto verify --ledger`**: compila de forma determinista los comandos declarados en `PRODUCT.md ## Project Commands`, el affected-set y la selección de tests, y escribe `aspec/changes/<slug>/validation-ledger.json` (`--change <slug>`, `--json`).
- **`ancleto archive <slug>`**: secuencia determinista `specs merge` → preflight → extracción de candidatos de `proposal.md ## Decisiones` → move a `aspec/changes/archive/YYYY-MM-DD-<slug>/`, con `--approve`, `--allow-stale` y `--json`.
- **Sección `STATE` en `ancleto pack`**: expone el estado del change y la próxima acción sugerida reutilizando el control plane.
- **Allowlists de comandos por agente**: `ancleto state` y `ancleto state next*` habilitados por agente según contrato (`@technical-discovery` sólo `ancleto state` y `ancleto state next*`, sin `state transition`, `verify*` ni `archive*`), preservando la deny inicial y las deny-list de metacaracteres/encadenamiento.

### Changed
- **`seed-stale-material` acotado**: `ancleto guard` bloquea por seed `STALE` con `impact: material` sólo en operaciones de release/archive (`git push`, `npm publish`, `ancleto archive`, `ancleto state transition archive`) o con `--gate`; en lectura, tests, lint, build y consultas devuelve hallazgo no bloqueante y conserva el contrato de `discovery-freshness`.

### Fixed
- **Guard y plugin OpenCode**: el plugin hereda la regla acotada sin duplicarla y el registro no invasivo/fail-open se mantiene; el chequeo de cierre ignora el texto de mensajes de git, el archivado contiene paths refs, `git commit`/`git tag` quedan desbloqueados y `archive --json` sale no-cero al fallar.

### Tests
- Suites nuevas/actualizadas: `test/state.test.js`, `test/validation-ledger.test.js`, `test/archive.test.js`, `test/cli-state.test.js`, `test/cli-verify.test.js`, `test/cli-archive.test.js`, `test/guard.test.js`, `test/cli-guard.test.js`, `test/guard-plugin.test.js`, `test/context-pack.test.js`, `test/cli-pack.test.js` y `test/content-guards.test.js` (couplings en `test/affected-tests.json`).

### Notas
- Release MINOR 0.48.0 preparada en rama `feat/deterministic-control-plane-state-archive`; push, PR, tag y publicación pendientes de Damián.

## [0.47.0] - 2026-12-28

### Added
- **`ancleto pack` (Context Compiler)**: compilador determinista en una invocación con 8 secciones en orden fijo (`STATE`, `SPECS`, `MEMORY`, `ENV`, `DIFF`, `FILES`, `CHECKS`, `SEED`), presupuesto en tokens con `truncated`/`omitted` explícitos y fallback `--scope`; reutiliza los módulos core (`affected-set`, `discovery-freshness`, `memory/engine`, `machine-env`, `guard.parseProjectCommands`, `test-selection`) sin dependencias nuevas.
- **Plugin OpenCode always-on `ancleto-guard.js`**: cableado en `opencode.json` del repo y materializado idempotentemente por `install`/`upgrade` en `.opencode/plugins/` (solo host `opencode`, con `check` de ausencia/drift y `plugins/` publicado en `files`); resuelve el runner Node en hosts Bun/compilados (`ANCLETO_NODE` o `node` del PATH), lanza error estructurado al bloquear y hace fail-open ante CLI ausente o salida inválida.
- **Allowlists `ancleto pack*`** en `@technical-discovery`, `@coder`, `@tester`, `@documenter` y `@technical-seed-writer`, con denies de metacaracteres/encadenamiento acotados a `@technical-discovery` y denies de push/ramas protegidas preservados por last-match-wins.

### Docs
- Documentación de `ancleto pack`, del plugin always-on/opt-out y de la medición real de overhead por comando en `README.md`, `README.es.md` y `plugins/opencode/README.md`.

### Tests
- Suites nuevas/actualizadas: `test/context-pack.test.js`, `test/cli-pack.test.js`, `test/guard-plugin.test.js`, `test/host-matrix.test.js`, `test/content-guards.test.js` y `test/test-selection.test.js` (couplings en `test/affected-tests.json`).

### Notas
- Change archivado: `aspec/changes/archive/2026-12-28-ancleto-pack-context-compiler/`; deltas sincronizados en `aspec/specs/context-pack/spec.md` y `aspec/specs/opencode-guard-plugin/spec.md`.
- Release MINOR 0.47.0 preparada en rama `feat/ancleto-pack-context-compiler`, rebasada sobre `origin/main` `3ce2fb4` (preserva la release 0.46.0 y el seed regenerado de main); push/PR/tag/publicación pendientes de Marley.

## [0.46.0] - 2026-12-23

### Added
- **Bootstrap de spec canónica en `ancleto specs merge`**: crea `aspec/specs/<capability>/spec.md` cuando la capability no existe y su delta es exclusivamente `ADDED` con al menos un requirement, con plantilla determinística (`# Spec: <capability>`, `## Purpose` `TBD`, `## Requirements`). `MODIFIED`/`REMOVED`/`RENAMED` o delta vacío sobre capability ausente sigue fail-closed con `canonical spec not found`; `--dry-run` y la atomicidad del plan se conservan. Archive y bulk-archive rutean por el merge también para capability nueva.

### Docs
- **Seed técnico regenerado** desde el pack único: incorpora `plugins/opencode/`, `ancleto guard`, comandos extraídos (`memory`, `discovery`, `guard`), working-context compacto, `memory search`/`memory record`, publicación OIDC y el bootstrap de specs.

## [0.45.1] - 2026-12-16

### Docs
- **README bilingüe en npm**: `README.md` en inglés y `README.es.md` en español (PR #46).

### Notas
- Patch release para que npm publique el README bilingüe.

## [0.45.0] - 2026-12-16

### Changed
- **Ola 0 — Baseline e higiene**: script read-only `scripts/eval-baseline.mjs` para snapshot de métricas, corrección de docs sobre working-context (`README.md`, `optimizacion-de-tokens.md`) y mirrors/versión sincronizados.
- **Ola 1 — Extracción y guards**: `discovery` extraído a comando propio con recalibración de freshness; `memory` extraído a `src/cli/commands/memory.js`, working-context compacto (críticas en prosa + índice) y comandos `memory search`/`memory record`; guards C2 migrados a anclas semánticas y `ancleto check` detecta drift de contenido en mirrors `.opencode/`.
- **Ola 2 — Orquestador y guard**: orquestador simplificado con skills on-demand; `ancleto guard` determinístico y plugin OpenCode opt-in.

### Notas
- Release MINOR que cierra las Olas 0, 1 y 2 (PRs #39, #40, #41, #42, #43, #44).

## [0.44.1] - 2026-12-14

### Changed
- **Publicación en npm vía Trusted Publishing (OIDC)**: `.github/workflows/publish.yml` deja de usar `NPM_TOKEN`/`NODE_AUTH_TOKEN` y `registry-url`; publica con el token OIDC de GitHub Actions (`id-token: write`) y *provenance* automático de npm. El workflow resuelve el tag, valida con `lint` y tests, omite la publicación si la versión ya existe y crea el GitHub Release con el tag anotado.

### Tests
- **Guard `test/publish-workflow.test.js`**: cubre la configuración OIDC del workflow de publicación y evita regresiones al secreto o al `registry-url`.

### Docs
- **Documentación técnica actualizada** (`docs/technical-discovery/integrations.md` y `setup.md`): describe la publicación con OIDC trusted publishing en lugar del token de npm.

### Notas
- Change archivado: `aspec/changes/archive/2026-12-14-npm-trusted-publishing-oidc/` (PR #37).

## [0.44.0] - 2026-11-30

### Added
- **Capacidad Playwright opcional** (`--with-playwright` / `--no-playwright` / `--playwright-browser <chrome|firefox|webkit|msedge>`): `install`/`init` preguntan si habilitarla, persisten `playwright: { enabled, browser }` en `.ancletorc`, registran el MCP `playwright` (`npx -y @playwright/mcp@latest --browser <b>`) y descargan el binario del navegador con `npx playwright install <b>` (fail-soft). No agrega dependencias al `package.json` del proyecto; `--no-playwright` elimina la entrada MCP existente.
- **Skill `cleto-test` tool-agnostic** (`/cleto-test`): detecta la herramienta de test declarada (Playwright, Selenium, Cypress…) y cubre plan / generate / heal / coverage; Playwright es un adapter soportado.
- **Política `LOCKED: test-automation`** en `AGENTS.md`: `propose`/`spec-writer` agregan tareas de test E2E a `tasks.md` cuando hay herramienta, comportamiento web visible y app arrancable; si no, registran `E2E no viable: <motivo>`.

### Changed
- **Removido el perfil `test`** (`--profile`, `profiles/test/`, `scaffoldTestspec`, overlay de tester/reviewer y comandos `cleto-test-*`): `cleto-test` es el único camino. Un `.ancletorc` con `profile: "test"` se normaliza a `general` con aviso; `--profile` ahora falla con un mensaje que apunta a `/cleto-test`. **Cambio breaking.**
- **`--no-mcp` no habilita Playwright**: sin MCP no se pregunta ni se habilita la capacidad; `--with-playwright --no-mcp` se ignora con aviso.

### Specs
- Nuevas capacidades `playwright` y `test-automation`; `test-profile` eliminada; referencias al perfil retiradas de `agent-model-tiers`, `skill-frontmatter-adapters` y `project-portability`.

### Notes
- Changes archivados: `aspec/changes/archive/2026-11-30-test-automation-skill/` y `aspec/changes/archive/2026-11-30-remove-test-profile/`.
- Seed técnico pendiente de regenerar (quedó `STALE` tras la eliminación del perfil).

## [0.43.2] - 2026-11-21

### Notas

- **Cierre del backlog**: CH-09c/CH-09d evaluados el 2026-11-21 y no disparados (drift=0; 957 refs / ~230 ms).
- **Technical seed regenerado**: `docs/technical-discovery/` actualizado el 2026-11-21.
- **Sin cambios de runtime, comandos ni flags**: sólo se actualiza la versión del paquete.

## [0.43.1] - 2026-11-21

### Tests

- **Matriz offline de hosts × operaciones de ciclo de vida (CH-10)**: matriz determinista sobre los 8 hosts declarados (`opencode`, `claude`, `vscode`, `antigravity`, `cursor`, `roo`, `copilot`, `commandcode`) × `init`/`install`/`update`/`upgrade`/`import --repair` sin bundle, sin host real, sin binarios de host y sin red; cubre destino nativo por asset, cobertura soportada, MCP por host, templates `LOCKED`/`EXTENSIBLE`, idempotencia y no destrucción, y deriva de manifiesto entre `init`/`upgrade` repetidos. La selección de tests por affected-set incluye cambios en `src/cli/**`, `commands/**` y `templates/**`.

### Docs

- **Requirement `Matriz de hosts y operaciones de ciclo de vida` en `agent-install-routing`**: delta `ADDED` con 11 scenarios, promovido a la spec canónica al archivar el change.

### Notas

- **Sin cambios de runtime, comandos ni flags**: CH-10 es sólo test + spec; `package.json` sólo cambia de versión. Change archivado en `aspec/changes/archive/2026-11-21-ch-10-host-matrix-hardening/`.

## [0.43.0] - 2026-11-20

### Changed
- **`memory import` valida `scope` como string**: el validador compartido (`importNodes` + `classifyImport`) rechaza `scope` no-string o vacío con `entry[i].scope invalido`, de modo que `--dry-run` y la escritura clasifican igual y el write del CLI pre-valida antes de tocar la base. **Cambio de contrato**: archivos de import con `scope` no-string dejan de importar (intencional). Sin cambios de schema; deltas `memory-ops` + `memory-engine`.

## [0.42.0] - 2026-11-20

### Changed
- **Presupuesto del working-context configurable**: el tope de tokens del bloque inyectado deja de ser fijo y se resuelve por precedencia `ANCLETO_WORKING_CONTEXT_TOKENS` (env) → `memory.maxTokens` (`.ancletorc`) → default. El default sube a **4000 tokens** (16.000 chars); `0` o `"unlimited"` desactivan el tope. `required`/`criticalKeys` siguen **fail-closed**: una regla crítica que no entra no se omite en silencio.
- **Sin cambios de schema**: la configuración se valida al parsear; no se agregan columnas, índices, PRAGMAs ni dependencias de runtime.
- **Deltas `memory-engine` + `prompt-contracts`**: las specs principales documentan el presupuesto configurable, el default de 4000 tokens y el modo sin tope.

## [0.41.0] - 2026-11-20

### Changed
- **Recall de `searchMemory` BM25-first**: el orden de desempate pasa a `required → bm25 ascendente → anclaje → scope → memory_key`. El score BM25 deja el último lugar y pasa a ser el criterio primario; anclaje y scope sólo desempatan. Medido con spike (53 rules, 37 queries, 98 pares): nDCG@5 0.656 → 0.843, MRR@5 0.633 → 0.923.
- **Delta `memory-engine` (recall + fallback OR-prefijo) coherente**: la spec principal describe el orden BM25-first y los límites del fallback OR-prefijo tal como quedaron implementados.

### Notas
- **Sin cambios de contrato**: no cambia el schema persistido, ni `buildWorkingContext`, ni el presupuesto de tokens del working-context.

## [0.40.1] - 2026-11-19

### Changed
- **Guard de integridad de IDs con quinta fuente declarada**: el guard suma `opencode.json` (`agent.<nombre>.model`) como quinta fuente declarada, vía el collector único `src/core/model-declarations.js` compartido por el guard de tests y la pre-validación de `scripts/refresh-model-catalog.mjs --write`. El collector falla cerrado si una fuente requerida no se puede leer y no usa red.
- **Delta `agent-model-tiers`**: se promueve el requirement "Integridad de los IDs declarados contra el snapshot" y sus espejos. El advisory de `check` y el runtime de tiers **no** cambian.

## [0.40.0] - 2026-11-17

### Added
- **`ancleto judge`: adaptador opcional y advisory a `jev-spec`**: subcomando nuevo, read-only y advisory, que resuelve el binario `jev-spec@0.4.1` por `PATH` o vía `npx` (sin vendorizar un binario propio) y corre preguntas `noul`/`choice`/`score` por requirement sobre las specs canónicas. Sale con exit `0` (pass/skipped), `1` (fail requerido) y `2` (fallo de uso o tool rota), y admite `--json`, `--require`, `--timeout` y `--dry-run`. `judge.enabled` usa default `false`; el juez **no** es un gate de archive ni de conformidad y nunca bloquea el ciclo.
- **`--require` opt-in gateado por sonda, `--timeout` y `--dry-run` que no ejecuta config**: `--require` sólo aplica después de una sonda exitosa del binario; `--timeout` acota la corrida (default 120s, sonda 30s); `--dry-run` reporta la resolución del binario y su origen sin ejecutar la configuración del juez.
- **Degradación determinística a `skipped`/`unavailable`**: sin cuenta, sin binario o con el binario roto el juez degrada a `skipped`/`unavailable` en lugar de romper la corrida; el reporte del binario no se parsea, sólo se consume su exit code.
- **Requirement `Juez externo advisory opcional` en `cli-diagnostics`**: el delta ADDED promueve el contrato a la spec principal.

### Notas
- **MINOR**: subcomando nuevo y superficie de skills; sin cambios de schema, PRAGMAs persistentes ni `ruleVersion`.
- **Sin red en `src/` y cero dependencias de runtime**: el adaptador sólo spawnea un proceso local; un binario `0.39.1` lee el mismo estado persistido.
- **El juez NO es gate de archive/conformidad**: su relevancia es advisory y no prueba mecánica; el veredicto de valor (AUC ≥ 0.75) sigue pendiente de medición con cuenta real.

## [0.39.1] - 2026-11-17

### Fixed
- **`memory gc --dry-run` es estrictamente read-only**: abre la base con `{ readonly: true, migrate: false }` mediante el helper de lectura compartido, así que no crea `.ancleto/` ni `memory.db`, no migra el esquema y no ejecuta DDL, `VACUUM` ni `REINDEX`.
- **Degradación determinística del dry-run sobre base sin esquema**: sin base o con base sin esquema inicializado sale con exit 0, y una base ilegible sale con exit 1 con mensaje acotado y sin stack trace.
- **Las bases legacy sin `superseded_at` miden la elegibilidad por `created_at` sin migrar**: el dry-run reutiliza el `SELECT` existente y no altera el esquema para agregar la columna.
- **`memory gc` sin `--dry-run` conserva su comportamiento**: sigue abriendo el engine de escritura, migrando y ejecutando la purga con `VACUUM` + `REINDEX`.

## [0.39.0] - 2026-11-16

### Added
- **Superficies de lectura de memoria estrictamente read-only sobre base sin esquema**: `memory context`, `list`, `export`, `curate`, `status`, `doctor`, `merge --dry-run`, `repair refs` (sin `--apply`) e `import --dry-run` abren la base con `{ readonly: true, migrate: false }`, reutilizan el precheck de `sqlite_master` de `status.js` y no ejecutan DDL, migraciones, `VACUUM` ni checkpoint. Sobre una base existente el `.db` conserva su hash SHA-256 y su conjunto de objetos de `sqlite_master` (nombre y tipo) idéntico; los sidecars `-wal`/`-shm` de una apertura WAL read-only se toleran como artefacto de SQLite.
- **Mapa de degradación por superficie y estado de base**: `context` y `export` ya no abren en escritura ni migran una base de 0 bytes; `export` sin esquema sale con código 1 y mensaje acotado; `list` sale 0 nombrando el esquema no inicializado; `merge --dry-run` y `repair refs` degradan con exit 1 sin stack; `status` y `doctor` conservan sus cuatro estados y códigos vigentes.
- **Delta `memory-ops` (ADDED) y change `memory-readonly-surfaces`**: el requirement "Superficies de lectura de memoria estrictamente read-only" se promueve a la spec principal.

### Fixed
- **`memory list`, `merge --dry-run` y `repair refs` ya no lanzan el stack `no such table: memory_nodes`**: el engine se construye después del precheck y dentro del manejo de error, de modo que un esquema ausente produce un mensaje acotado y exit 1.
- **`memory doctor` sobre una base ilegible ya no imprime stack trace**: distingue el fallo de lectura de "sin esquema" con mensaje y código distinto de 0.

### Notas
- **MINOR**: cambio de comportamiento observable en superficies de lectura; sin migración de datos.
- **Sin cambios** de schema, PRAGMAs persistentes ni `ruleVersion`; un binario `0.38.0` lee el mismo estado persistido.

## [0.38.0] - 2026-11-16

### Added
- **`ancleto memory status` declara el gap de memoria de producto tras clone/worktree**: subcomando nuevo, read-only y advisory, con exit `0` siempre y salida `--json`. Distingue los estados `ok`, `empty`, `no-db` y `uninitialized`, deriva `expected` de los `proposal.md` archivados que declaran decisiones, calcula `gap = expected && status !== 'ok'` y sugiere `recovery` vía `memory export`/`memory import`/`memory snapshot`. Raíz única = `cwd` para la DB y la evidencia, así que un subdirectorio sin archive propio no declara gap.
- **Entrega CH-01/T27 por su mitad viva**: el reindex desde `proposals` sigue refutado; el ítem se cierra con la declaración explícita del gap en lugar de reindexar.

### Fixed
- **`ancleto memory doctor` ya no aborta con una base sin esquema**: el caso de DB existente sin tablas deja de lanzar una excepción no capturada y completa sus 5 checks en orden, saliendo con código distinto de cero.

### Notas
- **Sin cambios** de schema, PRAGMAs persistentes ni forma del export/snapshot.

## [0.37.0] - 2026-11-16

### Added
- **`ancleto memory repair refs` repara de forma explícita las refs no resueltas**: el subcomando opera sobre un único nodo activo y remueve sólo las refs verificables cuyo motivo es exactamente `inexistente`, preservando byte a byte el resto del `content` (prosa, separadores, indentación y demás refs). Dry-run por defecto sobre la conexión read-only y `--apply` como única vía de escritura, por supersede y con el writer transaccional del motor. La salida `--json` es determinística: `status`, `memory_key`, `dry_run`, `applied`, `critical`, `removed[]` y `remaining`.
- **Allowlist del motivo de remoción**: `commit:` y `workitem:` no se remueven nunca porque no son verificables localmente, y cualquier motivo distinto de `inexistente` (incluidos `ambiguo (<n> coincidencias)` y los futuros) se conserva. El dry-run valida el `content` candidato con la misma validación que la escritura, así que rechaza el plan que el apply rechazaría y nombra la ref ofensora.
- **Gate de criticidad con exit 2**: `--apply` sobre una `memory_key` de `memory.criticalKeys` sin `--force-critical` no escribe y sale con código 2; con `--json` emite `{"error":"critical-key-gate","criticalAffected":[...]}`. El dry-run reporta `critical: true` y sale con código 0.
- **Rollback documentado y probado por snapshot más restore**: snapshot previo con `memory snapshot --out`, copia sobre `.ancleto/memory.db`, borrado de los sidecars `-wal`/`-shm` y verificación de `quick_check`, de la igualdad entre `memory_fts_docsize` y `memory_nodes` y del `content` restaurado.

### Notas
- **Refutado con evidencia**: redirigir refs entre `memory_key`, reescribir un bloque `refs:` malformado y reactivar un nodo `superseded`.
- **Sin cambios** de schema, PRAGMAs persistentes ni `ruleVersion`; un binario `0.36.0` lee el mismo estado persistido.

## [0.36.0] - 2026-11-15

### Added
- **Puerta de criticidad en `memory consolidate --apply` y `memory merge`**: ambas escrituras rechazan de forma atómica antes de escribir cuando el resultado afectaría un `memory_key` crítico. El dry-run y el apply publican `criticalAffected` con las claves afectadas, y `--force-critical` permite continuar de forma explícita. Sin el flag, el rechazo sale con exit 2 y el JSON `{"error":"critical-key-gate","criticalAffected":[...]}`.
- **La fuente del conjunto crítico es `memory.criticalKeys` de `.ancletorc`**: una lista vacía o ausente desactiva el bloqueo.

### Fixed
- **`memory consolidate` sin base de datos sale con código 1**: el caso de DB ausente deja de reportar éxito.

### Notas
- **Downgrade**: un binario `0.35.0` ignora `--force-critical` y puede superseder una clave crítica; no hay cambio de formato persistido y `ruleVersion` queda intacto.

## [0.35.0] - 2026-11-15

### Fixed
- **`memory gc` mide la elegibilidad por instante**: los tres statements de purga comparan `julianday(COALESCE(superseded_at, created_at))` en lugar de depender del formato textual de la fecha, así que una fecha que no ordena lexicográficamente ya no provoca purga temprana; las fechas no parseables se retienen de forma conservadora.

### Changed
- **`status='deleted'` documentado como reservado/inalcanzable**: ningún flujo del motor lo produce y así se explicita en la documentación del estado persistido.
- **`memory curate` compone su reporte bajo un único snapshot de lectura read-only**: todas las consultas del reporte se resuelven contra la misma vista consistente.
- **El literal de gramática de refs tiene fuente única**: texto y exit codes sin cambio; sólo se elimina la duplicación del literal.

### Notas
- Sin cambios de schema ni de formato persistido.

## [0.34.0] - 2026-11-13

### Added
- **`ancleto memory import` gana `--dry-run` y `--json`**: clasificación read-only por `memory_key` en `nuevo`, `identico`, `divergente` y `tombstone`, con acción predicha `insert`, `supersede` o `skip`. La clasificación comparte una única función de decisión con el import real, así que predice su acción y sus contadores sin escribir nada. `import` sin flags no cambia.

### Notas
- **Refutado con evidencia**: `reindex` desde `proposals` (el contenido almacenado es una composición, no el bloque verbatim, y `rule` no tiene fuente en `Git`) y gate `fail-closed` en `import` (rompe el restore de snapshot y contradice cuatro requirements canónicos).
- **Sin cambios** de `schema`, `PRAGMAs` persistentes, `ruleVersion`, dependencias ni superficies de agentes/skills/templates.

## [0.33.1] - 2026-11-13

### Fixed
- **`memory doctor --rebuild` abre su rebuild de FTS y su integrity-check dentro del helper de transacción inmediata compartido**: así, un write lock retenido más allá de `busy_timeout` se espera y se reintenta en lugar de fallar con un `SQLITE_BUSY` crudo; agotar el presupuesto reporta `MEMORY_DB_BUSY` en el detalle del check.

### Notas
- **`memory doctor` por defecto sigue siendo estrictamente read-only**; sin cambios en comandos, flags, schema persistido, PRAGMAs ni `ruleVersion`; el requirement `memory-engine` se actualizó en el lugar.

## [0.33.0] - 2026-11-13

### Added
- **Los writers de `.ancleto/memory.db` serializan la adquisición del lock con retry acotado**: 3 intentos con backoff de 200/600 ms por encima de `busy_timeout` y `BEGIN IMMEDIATE`, y fallan con el error nombrado `MEMORY_DB_BUSY` en lugar de un `SQLITE_BUSY` crudo.
- **Nuevo oráculo offline (`test/memory-writers.test.js`)**: prueba con una base temporal y procesos hijos que los writers concurrentes no pierden escrituras confirmadas, mantienen un único nodo activo por `memory_key` y dejan FTS5 + `quick_check` consistentes.

### Notas
- **Change `ch-04-memory-writer-serialization`**: su delta `ADDED` se mergeó en `memory-engine` como nueva garantía observable.
- **Sin cambios** en el schema persistido, los PRAGMAs, `ruleVersion`, comandos ni flags.

## [0.32.0] - 2026-11-13

### Added
- **`ancleto affected --tests` publica el plan de selección de tests**: la salida suma `tests.complete`, `tests.reasons`, `tests.selected` y `tests.excluded`, respaldada por el manifiesto cerrado `test/affected-tests.json`. El consumidor `npm run test:affected` usa ese plan y cae fail-closed a la suite completa cuando no puede seleccionar.

### Notas
- **Compatible**: sin `--tests`, el JSON de `ancleto affected` no cambia.
- **Interno**: la selección vive en `src/core/test-selection.js` y los pins en `test/test-selection.test.js`.

## [0.31.0] - 2026-11-12

### Added
- **`memory.criticalKeys` fija el conjunto crítico del working-context**: la configuración del proyecto en `.ancletorc` declara `memory_key` que se inyectan primero, en el orden declarado, mientras el relleno determinístico sigue cubriendo el resto; sin la clave el bloque generado es idéntico al vigente.

### Changed
- **Falla explícita nombrando el `memory_key` cuando una clave crítica no existe, está inactiva o no entra en el presupuesto**: `ancleto memory context` sale con código distinto de cero y no sobrescribe el archivo previo; el lifecycle y el on-write del MCP advierten sin escribir un bloque degradado; `memory merge` y `memory consolidate --apply` salen con código distinto de cero.

### Notas
- **`<ContextOverflowWarning>` sin cambios**: texto, conteo, tope de `+N` y único Recall intactos.
- **Change `mem-05-working-context-critical-set` archivado** y `MEM-05` cerrado.

## [0.30.2] - 2026-11-12

### Docs
- **cli-diagnostics separa el estado persistido del JSON de discovery --check**: se corrige la redaccion canonica para documentar que el estado persistido declara version: 1 y ruleVersion: 2, mientras que schemaVersion: 2 es la salida JSON de discovery --check; incluye un pin de test no conductual.

## [0.30.1] - 2026-11-12

### Changed
- **El matcher de `discovery.exclude` cachea el `RegExp` compilado por glob**: cada patrón se compila una sola vez por string exacto de glob (antes se recompilaba en cada evaluación), con ~9,2× menos costo de matching sobre 9.669 evaluaciones y sin cambio de semántica. El ReDoS con `**` repetidos sigue siendo una limitación documentada.

## [0.30.0] - 2026-11-12

### Fixed
- **Los globs de `config.exclude` vuelven a aplicarse en `ancleto discovery`**: el matcher interpretaba el `*` simple dentro de un glob `**` como cuantificador regex sin escapar, así que `**/*.test.*` compilaba a `^.*/*\.test\.*$` y no matcheaba `test/*.test.js`. Ahora `**/`, `/**`, `**`, `*` y `?` se tokenizan por segmentos con el anclaje conservado y los metacaracteres restantes se escapan.

### Changed
- **Las exclusiones `**/*.test.*` y `**/*.spec.*` se aplican**: antes 0 de 466 archivos matcheaban; el `sources` del seed deja de incluir las 21 rutas `test/*.test.js`.
- **Primer `ancleto discovery --check` tras actualizar**: reporta `STALE` con `impact: minor` hasta la próxima regeneración del seed, o `material` sólo si un área pierde todas sus rutas incluidas.

### Notas
- Sin cambios en `DEFAULT_IGNORES`, `outputDir`, el writer, la forma del estado persistido ni `ruleVersion`; sin configuración nueva.

## [0.29.0] - 2026-11-12

### Changed
- **Las rutas gitignored `documentation/**` y `audit logs/**` dejan de contar como cambio de frescura del seed**: `ancleto discovery --check` ya no las clasifica como cambio del seed. El writer de `.discovery-state.json`, la forma del estado persistido y `ruleVersion: 2` quedan intactos.

### Notas
- **Release minor**: incluye el delta `MODIFIED` de `cli-diagnostics`, que documenta que las rutas gitignored `documentation/**` y `audit logs/**` ya no cuentan como cambio de frescura.

## [0.28.0] - 2026-11-11

### Changed
- **`ancleto discovery --check` deja de contar rutas efímeras/derivadas como cambio de frescura**: `.ancleto` y todo lo que está bajo `.ancleto/`, más el `.discovery-map.json` de la raíz, se excluyen del cálculo de frescura del seed. La regla se aplica de forma simétrica a la vista persistida y a la actual: un mismatch de hash se excusa como `READY` sólo cuando cambió al menos una ruta y todas las rutas cambiadas son efímeras; un mismatch con cero rutas cambiadas sigue siendo `STALE`.
- **Las operaciones de memoria ya no dejan el seed sucio**: los cambios producidos bajo `.ancleto/` no marcan el seed como desactualizado.

### Notas
- **Compatibilidad de rollback**: los estados legacy sin `fileHashes` siguen en `STALE`/minor y nunca pasan a material; la forma del estado persistido y `ruleVersion` no cambian, por lo que volver a `0.27.0` lee el estado como antes.

## [0.27.0] - 2026-11-11

### Changed
- **El bump del `version` del `package.json` raíz ya no es un cambio material en `ancleto discovery --check`**: el estado `.discovery-state.json` declara la regla de hash (`ruleVersion: 2` + bloque `semantic`) normalizando el `version` de primer nivel a un hash semántico aditivo; los hashes crudos se conservan para no romper el rollback.

### Tests
- **Guard fail-closed de `spec.md` no canónicos**: `test/delta-spec-structure.test.js` detecta un `spec.md` bajo un change activo fuera de `specs/<capability>/spec.md`, invisible para el merge y para el archive, con `parseDeltaSpec` como oráculo y sin falsos positivos sobre archivos incidentales.

## [0.26.4] - 2026-11-11

### Tests
- **Guard de validación estructural de deltas activos**: `test/delta-spec-structure.test.js` valida la estructura de los delta specs de los changes activos con el parser real del merge, excluye `archive/` por identidad y tolera cero changes activos.

### Notas
- Incluye el pin residual de frescura de seed ya commiteado en `0f6ed0a` (`STALE` con `impact: none` → `continue`), liberado en esta versión.

## [0.26.3] - 2026-11-10

### Docs
- **`cli-diagnostics` alineada al comportamiento real de `discovery --check`**: `recommendedAction` queda documentado como `generate` para `MISSING` y `complete` para `PARTIAL`, como excepción a la regla `impact:none` → `continue`, con el escenario correspondiente.

### Tests
- **Pins de `recommendedAction`**: se fijan los valores `generate` (`MISSING`) y `complete` (`PARTIAL`) en los tests del detector de frescura.

### Notas
- Sin cambio de runtime ni de comportamiento observable: alcance exclusivo de spec y tests.

## [0.26.2] - 2026-11-10

### Tests
- **Walkers de snapshot read-only consolidados**: los tres walkers de `test/cli.test.js` pasan a un único helper parametrizado por modo, con guard fail-closed ante un modo desconocido e invariante de `mtime` discriminante.
- **Pins de frescura de `discovery --check`**: se fijan los estados `MISSING`/`PARTIAL` (`impact:none` y arreglos vacíos; `recommendedAction` no se pinea por una divergencia spec/código documentada) y la variante "estado existente sin `hash`" (`STALE/material/regenerate` y arreglos vacíos).

### Notas
- Sin cambio de runtime ni de comportamiento observable: alcance exclusivamente de tests.

## [0.26.1] - 2026-11-10

### Added
- `ancleto discovery --check`: el comportamiento vigente del detector de frescura del seed (clasificación material/minor/none, `materialReasons`, `notes`, áreas y `affectedDocs`) queda fijado en la spec canónica `cli-diagnostics` y pineado con 14 tests. Sin cambio de runtime.

## [0.26.0] - 2026-11-08

### Fixed
- **`ancleto discovery --check` reporta `seedMapPresent` en todos los estados**: el flag se calcula antes de clasificar el estado y se emite también en `MISSING` y `FRESH` (antes sólo en `STALE`); un `seed-map.json` cuyo `docs` no es un objeto plano (arreglo o `null`) se rechaza como seed-map inválido.

## [0.25.0] - 2026-11-08

### Changed
- **Archive delta-sync ruteado por `specs merge`**: el sync de delta en archive y bulk-archive pasa exclusivamente por `ancleto specs merge --change <slug>`; el guard canónico fail-closed de headings de delta ahora aplica también al camino de archive. El comando standalone `ancleto-sync-specs` y el modo Standalone del documenter no cambian.
- **`--help`/`-h` en subcomandos que mutan estado**: en `install`, `update`, `upgrade`, `init`, `memory`, `import`, `export`, `mcp`, `specs`, `specs merge`, `projects` y `list --projects`, el flag de ayuda imprime el uso en stdout, sale con exit 0 y no escribe nada; `discovery --help` y la ayuda global no cambian.

## [0.24.0] - 2026-11-08

### Fixed
- **`specs merge` falla cerrado ante una spec canónica con watermark de delta**: si la spec canónica contiene un heading de sección de delta (`ADDED`/`MODIFIED`/`REMOVED`/`RENAMED`) el comando falla cerrado con exit 2 y cero escrituras, sin merge parcial; se normalizaron las specs canónicas `copilot-support`, `legacy-import` y `test-profile`.

### Changed
- **Tier `minimo` alineado a `opencode-go/deepseek-v4.1-flash`**: la cadena de fallback del tier queda en dos modelos (`opencode-go/deepseek-v4.1-flash` → `opencode/deepseek-v4.1-flash-free`); el mensaje de divergencia de frontmatter pluraliza el conteo (`1 agente`/`N agentes`); `README` y `AGENTS` alineados al mismo tier.

### Docs
- **Changes archivados**: `specs-merge-canonical-guard` y `agent-model-minimo-migration`.

## [0.23.0] - 2026-11-07

### Added
- **`import` advisory de bundle legacy**: un bundle sin clave `manifest.mcp` emite un único aviso no bloqueante; el exit code y la salida escrita no cambian, `mcp: []` sigue en silencio y un valor no-array sigue fallando.

### Changed
- **`recordNode` idempotente ante reescrituras idénticas**: reescribir el mismo `memory_key` con type, scope, content y justification idénticos no crea nodo ni supersede (`superseded: 0`) y devuelve los valores persistidos; cualquier diferencia sigue supersediendo. Las descripciones de las tools MCP se actualizaron en consecuencia.
- **`reconcileLegacyBlocks` preserva el EOL por línea**: al remover una corrida legacy conserva el fin de línea original de cada línea superviviente y el estado de newline final de la entrada; el camino sin remoción queda byte-idéntico.

### Docs
- **Specs canónicas sincronizadas**: `memory-engine`, `project-portability` y `prompt-contracts`; en `project-portability` se normalizó el heading filtrado `## ADDED Requirements` a `## Requirements`.

## [0.22.2] - 2026-11-06

### Tests
- **`specs merge`**: idempotencia del `--dry-run --json` (stdout byte-idéntico entre corridas y cero escrituras acumuladas) y caso fail-closed de `--change archive --dry-run` repetido (exit 2, cero escrituras).
- **`affected-set`**: oráculos de clasificación de imports dinámicos (`import('node:sqlite')` externo; `import('node:sqlite', { with })` e `import(x)` → `unresolved`; relativo irresoluble → `unresolved`; relativo resoluble → arista) e invariante negativa de suites spawn-only.

### Notas
- Change de conformidad `test-oracles-hardening`, archivado en `aspec/changes/archive/2026-11-06-test-oracles-hardening/`; sin delta de specs. CH-06b, CH-00, CH-07 y el resto del P2 siguen diferidos.

## [0.22.1] - 2026-11-06

### Fixed
- **`ancleto specs merge` falla cerrado ante `--change archive`**: cuando `--change archive` resuelve al contenedor `aspec/changes/archive`, el comando falla cerrado con exit 2, cero escrituras y sin excepción para `--dry-run`; el preámbulo H1 del delta es estructural (a lo sumo un H1, cualquier título; un segundo H1 o contenido suelto antes de la primera sección falla cerrado, preservando las formas de delta archivadas legacy); `ADDED` inserta exactamente un separador de línea en blanco; un `## RENAMED Requirements` vacío es un no-op testeado; la fase de escritura no transaccional queda documentada como exclusión explícita.
- **Orden del archive endurecido**: el archive pasa a merge/sync → preflight de solo lectura → promoción de `## Decisiones` aprobadas → move → commit en `agents/orchestrator.md`, `agents/documenter.md`, `skills/ancleto-archive/SKILL.md`, `skills/ancleto-bulk-archive/SKILL.md` y `skills/ancleto-onboard/SKILL.md`; una falla de promoción no mueve el change, y una falla de move posterior a la promoción reporta `memoria promovida; NO archivado` (`memory promoted; NOT archived`).

### Docs
- **Sin comandos ni flags nuevos**: se sincronizan las specs canónicas `spec-sync` y `memory-ops`.

## [0.22.0] - 2026-11-06

### Added
- **Merge estructural de specs por delta**: `ancleto specs merge --change <slug> [--dry-run] [--json]` combina de forma determinista e idempotente el delta de un change contra las specs canónicas por título exacto de Requirement; `--dry-run` no escribe nada y cualquier error falla cerrado con exit 2 sin escrituras parciales; nueva capability canónica `spec-sync`.

## [0.21.0] - 2026-11-06

### Added
- **Cambio de conformidad archivado sin delta**: discriminador explícito entre conformidad y cambio funcional; el archive es no-op y deja una cita `spec:<capability>#<requirement>` resoluble y relevante, con dos Requirements nuevos en `prompt-contracts`.

### Changed
- **Ruteo alineado del flujo de conformidad**: `agents/orchestrator.md`, `skills/triage-clarifier`, `skills/ancleto-workflow` y `skills/ancleto-continue` comparten el mismo criterio; `@spec-writer` no genera `specs/` para conformidad y `@coder`, `@tester`, `@documenter` y `@reviewer` contemplan el change sin delta.

## [0.20.1] - 2026-11-06

### Fixed
- **`import --repair` no reescribe un destino MCP sano**: cierra el bug de escritura incondicional de `repairProjectMcp`; cuando la config MCP del proyecto ya es válida, el archivo queda intacto (mismos bytes y mtime), sin cambios de mensajes ni de exit codes.

## [0.20.0] - 2026-11-05

### Added
- **`export` host-neutral**: lee la intención MCP del único destino descriptor del host activo (`opencode`, `antigravity`, `commandcode`, `copilot`), con fallback legacy a `.opencode` para `claude`, `vscode`, `cursor` y `roo`; destino ausente → intención vacía; archivo no parseable → un warning no bloqueante y exit 0.
- **`import` con ruteo por host**: copia y registra `.opencode/{agents,commands,skills}` solo cuando el host activo es `opencode`; en los demás hosts materializa vía `installAgentAssets`; `installedPaths` sigue siendo la unión de las rutas escritas.

### Docs
- **Specs sincronizadas**: `project-portability`, `agent-install-routing` y `cli-diagnostics`.
- **Change archivado**: `2026-11-05-host-neutral-bundle`.

## [0.19.0] - 2026-11-05

### Added
- **Descriptor único de destino MCP por host**: `opencode`, `antigravity`, `commandcode` y `copilot` declaran un destino; `claude`, `vscode`, `cursor` y `roo` no tienen destino.

### Changed
- **Escritura MCP ruteada al host activo**: `init`, `install`, `import` e `import --repair` escriben en el destino del host instalado y dejan de crear un `.opencode/opencode.json` muerto.
- **`check` y `doctor` host-aware**: evalúan la config MCP del host activo; los hallazgos MCP siguen siendo advisory y los exit codes no cambian.

### Docs
- **Specs canónicas sincronizadas y change archivado**.

## [0.18.17] - 2026-11-05

### Fixed
- **Texto de `--help` y requirement de `project-portability` alineados al predicado MCP vivo**: una entrada está rota cuando `command` falta o está vacío o cuando su ruta absoluta no existe; un nombre simple irresoluble en PATH no cuenta como roto.

### Docs
- **Archive de `mcp-oracle-residual-closure`**: se sincroniza el spec `project-portability` con los requirements cerrados por el change.

## [0.18.16] - 2026-11-05

### Fixed
- **`mcpCommandBroken` ya no declara roto todo path con letra de unidad**: un comando absoluto sano de Windows deja de reescribirse en `import --repair` y en los refreshers de `upgrade`.

### Added
- **Advisories no bloqueantes de salud MCP en `check`**: avisa cuando la config MCP del proyecto no se puede parsear y cuando una entrada MCP tiene el comando roto, sin cambiar el exit code.

### Changed
- **`import` advierte antes de reemplazar una config MCP del proyecto no parseable**.
- **Un único dueño del conjunto de nombres de archivo candidatos de MCP del proyecto**: `findProjectMcpFile`, `mergeMcp` y `hostConfigHasCompression` comparten la misma fuente.

## [0.18.15] - 2026-11-04

### Fixed
- **`check` ya no reporta un tier huérfano en hosts sin superficie local de agentes**: cuando el host instalado no expone agentes locales (`cursor`/`roo`), el tier queda dormido en vez de contarse como huérfano.

### Added
- **Aviso advisory por deriva de `.ancletorc.version`**: `check` avisa cuando la versión declarada difiere de la CLI en ejecución, sin cambiar el exit code; `ancleto upgrade` sigue siendo el remediador.
- **`doctor` valida la config MCP del proyecto**: revisa `.opencode/opencode.json[c]` cuando existe y cae a la config global en su ausencia.

### Changed
- **Sin cambios de comportamiento de escritura**: `init`, `install`, `update`, `upgrade`, `import` y `export` quedan intactos.

## [0.18.14] - 2026-11-04

### Fixed
- **Nota de compresión decidida por el estado final de la config MCP del host**: `CAVEMAN_USAGE_NOTE` en `install`, `init` e `import` se decide por `hostConfigHasCompression` y la escritura pendiente en lugar de por detección de binario al vuelo; elimina falsos `frontmatter diverge del adaptador` en `check`.
- **`import` valida `manifest.mcp` antes de escribir**: exige un array de entradas con `name` string no vacío antes de cualquier escritura, evitando imports parciales.

### Added
- **Cobertura de consistencia de la nota**: 19 casos, guard del overlay `profiles/test/agents` y escenario `import --repair`.

## [0.18.13] - 2026-11-04

### Added
- **Aviso advisory de modelo free sobre agente primario**: cuando un modelo free del tier `gratis` queda efectivo sobre un agente `mode: primary` (OpenCode puede responder 403), se emite un aviso no bloqueante en `applyTier` (set-time) y en `check` (inspect-time); nunca bloquea, nunca cambia el modelo escrito ni el exit code.
- **`import` registra `installedPaths`**: se guarda la unión del destino y lo que escribió, incluidos los `.opencode/{agents,commands,skills}` copiados del bundle; nunca copia las rutas del `.ancletorc` del bundle.

### Changed
- **Requirements de integridad de catálogo consolidados**: dos requirements solapados se unifican en `agent-model-tiers` (coherencia documental, sin cambio de comportamiento).

### Docs
- **README**: documenta que el tier `gratis` está pensado para subagentes y que un modelo free sobre un agente primario custom puede responder 403.

## [0.18.12] - 2026-11-04

### Added
- **Integridad de IDs declarados del catálogo**: los IDs declarados por los agentes se validan contra el snapshot versionado.
- **Gate pre-escritura en `refresh-model-catalog --write`**: la escritura se bloquea si la integridad de IDs no se puede verificar.
- **Aviso advisory no bloqueante en `check`** cuando el catálogo no puede verificarse.

### Changed
- **Lint cubre `scripts/`**: el comando pasa a `eslint src/ test/ scripts/`.
- **Remedio del catálogo**: la indicación apunta al repositorio fuente, ya que `scripts` no se publica.

### Fixed
- **`looksBinaryMissing` independiente de locale**: la detección ya no depende del idioma del entorno.
- **Snapshot corrupto tratado como no verificable**: no produce una deriva falsa.
- **Guard transitivo de `child_process` corregido**.

## [0.18.11] - 2026-11-04

### Added
- **Descubrimiento dev-only del catálogo de modelos**: `scripts/refresh-model-catalog.mjs` con `--refresh` clasifica cada proveedor como `available`, `binary-missing`, `network-unavailable` o `partial`, y reporta el diff contra el snapshot versionado.
- **Escritura atómica y guard de `big-pickle`**: el refresh persiste el catálogo de forma atómica y rechaza `big-pickle` cuando no es gratuito.
- **Aviso no bloqueante de deriva/antigüedad**: `ancleto check` reporta cuándo el snapshot del catálogo está desactualizado.

### Changed
- **Snapshot refrescado**: 5 proveedores y 211 IDs verificados.
- **Sin red en runtime/CI**: el descubrimiento queda acotado a desarrollo; ni el runtime ni CI ejecutan descubrimiento ni acceden a la red.

## [0.18.10] - 2026-11-03

### Added
- **Snapshot de catálogo commiteado con guard**: el catálogo de modelos verificado queda versionado en el repo y un guard estructural detecta cuando diverge, en vez de depender de la disponibilidad en tiempo de ejecución.

### Changed
- **IDs de modelo corregidos**: `reviewer` apunta a `opencode-go/qwen3.8-max`.
- **Cadena de fallback de `minimo` resuelta contra el catálogo verificado**, en lugar de resolverse a ciegas.
- **Oráculo de `check` por conjunto de aceptación**: la comparación usa el conjunto aceptado, así que un catálogo cambiado no produce falsos positivos.
- **`gratis` es free-only**: el tier sólo admite modelos gratuitos.
- **`profiles/test/agents` alineado** con el catálogo y los tiers vigentes.
- **`import` y hosts más robustos**: resolución de imports y de hosts endurecida.

### Removed
- **Detección muerta de Muse Spark**: se elimina el código que ya no podía alcanzarse.

## [0.18.9] - 2026-11-03

### Added
- **Test estructural `test/agent-model-coherence.test.js`**: guarda que los modelos canónicos, los mirrors instalados y los tiers no diverjan.

### Changed
- **Modelos canónicos alineados a `commandcode/deepseek/deepseek-v4.1-flash`**: la fuente `agents/*.md` fija ese modelo como default publicado.
- **`TIERS` se muda a `src/core/tier-models.js`** como único dueño del mapa de modelos por tier; `minimo` queda alineado al canónico, así que `applyTier` es un no-op sobre él.
- **`ancleto check` contrapone los agentes instalados contra el canónico** (o el overlay del perfil activo) y aflora la deriva de tier con un aviso no bloqueante en vez de omitirla.

## [0.18.8] - 2026-11-03

### Added
- **`memory curate`**: nuevo subcomando de curación de sólo lectura (`ancleto memory curate [--json] [--strict]`) que reporta refs `spec:`/`change:`/`path:` sin resolver, `commit:`/`workitem:` como no verificables y grupos de duplicados exactos con su nodo canónico. Compone las primitivas existentes (`resolveNodeRefs` y `consolidate`); es consultivo con exit 0 por defecto, `--strict` es opt-in y un `no-db` nunca se reporta como reporte limpio.

### Changed
- **`consolidate` acepta `includeNearDuplicates`**: opción aditiva (default `true`, comportamiento sin cambios) para que la ruta de curación no pague el escaneo O(n²) de near-duplicates que descarta.
- **Specs `memory-ops`**: la spec ganó el requirement `curate` fusionado y se corrigió la enumeración de su Purpose, que había omitido `consolidate` desde 0.18.5.
- **Seed regenerado** (estado READY).
- **Backlog**: registradas las nuevas deudas `CH-09e…h`.

## [0.18.7] - 2026-11-03

### Added
- **Protocolo de memoria canónico**: el contrato vive en `LOCKED: memory-protocol` de `AGENTS.md` y `PRODUCT.md` sólo lo referencia como puntero único; `searchMemory` queda documentado con preview, `expand`, `keys` y `required`.

### Changed
- **Reconciliación del texto plano legado**: el gate por `source` hace la comparación exacta, enmascara bloques `LOCKED` y fences y separa correctamente los bloques, evitando falsos positivos.
- **`memory gc` mide supersesión con `superseded_at`**: usa un cutoff único y detacha `superseded_by` al purgar.
- **Seed regenerado** y nueva deuda `MEM-05c…05g` registrada en el backlog.

## [0.18.6] - 2026-11-02

### Added
- **MEM-05 recall task-aware**: `searchMemory` ordena de forma total y determinística (requerido, ref declarada, scope, bm25 y `memory_key`, sin `rowid`), devuelve por defecto un preview como prefijo literal de hasta 240 caracteres con `content_truncated` y `limit` 5, expande el payload completo con `expand: true` y claves puntuales con `keys`.
- **`required` como entrada de llamada**: promueve `memory_key` al frente del orden y falla explícitamente cuando excede el `limit` o no entra en el presupuesto del bloque, en vez de degradarse a una omisión.
- **`buildWorkingContext` acepta `{ required }`**: una requerida ausente, inactiva o fuera de presupuesto produce un error diagnóstico con `memory_key` y la ruta de sus refs resueltas.

### Changed
- **Specs `memory-engine` y `prompt-contracts`**: nuevo requirement `Recall task-aware con orden total, preview expandible y keys requeridas`; actualizados el fallback OR-prefijo, el aviso de overflow, el orden de inyección y el render del bloque proactivo sin el bloque `refs:`. `prompt-contracts` declara que el bloque de 8.000 chars y el campo destilado de ≤5 reglas / 1.500 B son superficies separadas.
- **Skills de recall**: `ancleto-recall`, `new`, `propose` y `ff` usan `expand: true`; `explore` y `onboard` corrigen la firma documentada.
- **Backlog**: nueva fila `MEM-05b` (gc por fecha de supersesión), nota de la ventana del piso del aviso y de `README`.

## [0.18.5] - 2026-11-02

### Added
- **`memory consolidate`**: consolidación determinística de duplicados exactos con `--dry-run` por defecto, `--apply` reversible por supersesión y reporte informativo de near-duplicates.

## [0.18.4] - 2026-11-02

### Added
- **Orden determinístico de inyección** de reglas en `<ProjectMemoryRules>`: scope, anclaje declarado, recencia y `memory_key`.
- **Manifiesto de reglas omitidas** en el `<ContextOverflowWarning>`, con tope de 40 claves y sufijo `+N`.

### Changed
- **El presupuesto del bloque incluye el aviso de overflow**: el bloque completo respeta `maxTokens × CHARS_PER_TOKEN`.

## [0.18.3] - 2026-11-02

### Added
- **`resolveNodeRefs` expone la ubicación resuelta** de refs `change:` / `spec:` / `path:`.
- **Golden M04–M06 activas**: resolución de refs.

### Changed
- **`path:` normaliza separadores y `.`** antes del chequeo de existencia (compatible Windows/Linux).

## [0.18.2] - 2026-11-01

### Changed
- **Regla de severidad de `cleto-review` en su hogar normativo**: `aspec/specs/code-review` establece CRITICAL sólo para duplicación literal verificable o dead code probado; los hallazgos inferidos son WARNING/SUGGESTION y ante la duda se degrada la severidad.
- **`aspec/specs/memory-engine` fija el slug de refs**: `change:<slug>` va sin prefijo de fecha.
- **`agents/spec-writer.md` referencia la fuente única** en vez de re-enunciar la gramática de refs.

Sin cambios de código.

## [0.18.1] - 2026-11-01

### Changed
- **Discovery map sincronizado** con el seed técnico regenerado en la 0.18.0.
- **Agente orquestador mapeado** en el mapa de modelos de agentes de `opencode.json`.

Sin cambios de código ni de contrato.

## [0.18.0] - 2026-10-31

### Added
- **Quinto check de `memory doctor` (`Refs de nodos activos`)**: reporta refs `spec:` / `change:` / `path:` no resueltas, read-only, con el `memory_key` y la ref textual del nodo afectado.

### Changed
- **`refs:` sin indentación obligatoria**: los items de `refs:` pueden ir sin indentar.
- Ayuda del CLI y `AGENTS.md` actualizados, incluida la sección de cambio de modelo de agentes.

## [0.17.2] - 2026-10-30

### Changed
- **Backfill de decisiones archivadas**: se archivó el change que inventarió los `design.md` históricos y promovió sus cinco decisiones únicas a la memoria del repositorio; sin delta spec ni cambio de código.
- **Technical seed regenerado** sobre el estado final y de vuelta en `READY`.
- **Backlog memoria-first**: altas de `CH-11` (regla de severidad de `cleto-review` a su spec) y `MEM-07` (gramática de `change:` sin prefijo de fecha).

## [0.17.1] - 2026-10-30

### Changed
- **`design.md` y `context.md` retirados del flujo de cambio nuevo**: los generadores ya no los emiten; las decisiones de diseño durables viven en `proposal.md ## Decisiones`.
- Consumidores los tratan como legado opcional; `archive` ya no elimina `context.md` y mueve el change sin modificarlo, dejando intactos los changes legados ya archivados.
- Content guards impiden re-emitirlos; specs `artifact-update` y `prompt-contracts` actualizadas.

### Removed
- Generación de `design.md` y `context.md` en el alta de un change.

## [0.17.0] - 2026-10-30

### Added
- **Modo Promotion en `@memory-keeper`**: al archivar promueve sólo las decisiones de `proposal ## Decisiones` con `memory_key` propia y `Estado: aprobado`, con preflight del lote; sin candidatos no escribe ni delega, y corre después del merge de specs. Gate en `ancleto-archive`, `ancleto-bulk-archive` y `ancleto-verify`.
- **Resolutores `change:` / `spec:` / `path:`** con unicidad y **ambigüedad reportada**; `change:` queda anclado a `YYYY-MM-DD-<slug>`.

### Changed
- **Refs normalizadas dentro de `content`** en `recordNode`, con validación **fail-closed** y exención única `context.source === 'runtime'`; `cli:import` queda fuera del camino de escritura y conserva LWW.
- **`<ProjectMemoryRules>`** renderiza sólo la prosa de la regla, sin el bloque `refs:`.
- Backfill de las cinco decisiones únicas de los `design.md` históricos.
- Specs sincronizadas: `memory-engine`, `memory-ops` y `prompt-contracts`.
- `opencode.json` con override de modelo por agente.

### Security
- Rechazo de credenciales sin eco del valor.

## [0.16.2] - 2026-10-29

### Added
- **`## Decisiones` en el proposal**: los siete generadores del proposal (`@spec-writer` y las skills `propose`, `ff`, `continue`, `new`, `onboard`, `upgrade`) emiten la sección, con el shape canónico declarado una sola vez en `agents/spec-writer.md` y referencia desde las skills.

### Changed
- **Checkpoint de contrato**: el checkpoint posterior a `@spec-writer` aprueba el contrato del cambio —intención, alcance, `Requirement` nuevo o existente, riesgos, decisión de arquitectura si aplica, validación prevista y paths autorizados— en menos de una pantalla; ya no enumera documentos ni depende de `design.md`. Archive y merge siguen siendo stops separados y explícitos.
- Delta `ADDED`-only mergeado en `aspec/specs/prompt-contracts/spec.md`: 2 `Requirement` nuevos, 0 existentes modificados.
- **Nota de release**: `v0.16.1` se tageó sin bump de versión y su `npm publish` se omitió por versión ya existente; `0.16.2` es la primera versión publicada que incluye estos cambios.

## [0.16.0] - 2026-10-29

### Added
- **`memory snapshot --out <archivo> [--force] [--json]`**: copia consistente de la base con `VACUUM INTO`, historial incluido (`superseded_by`), verificación `quick_check` del destino y reemplazo con backup.
- **`memory merge --target <key> --sources <k1,k2,...> [--dry-run] [--json]`**: consolida duplicados marcando cada source con `superseded_by` hacia un target activo existente; transacción única, mismas `type` obligatorias, sin tablas nuevas.
- Fixtures de memoria (`test/fixtures/memory/seed.json`, `golden.json`) y corpus golden M01–M10 evaluado contra una DB congelada.

### Changed
- `memory doctor` es **estrictamente read-only** por defecto: no ejecuta checkpoint, DDL ni escrituras sobre FTS. `--rebuild` es el único camino que escribe.
- El check `Indice FTS5` detecta desalineación en modo read-only comparando `memory_fts_docsize` contra `memory_nodes` (tres estados: índice ausente = falla; sombra no consultable = omitido; resto = comparación).
- El check `Checkpoint WAL` reporta el estado observable del `-wal` sin ejecutar checkpoint.
- El merge real refresca `.ancleto/working-context.md`; si el refresco falla, el comando reporta que el merge se aplicó y que el bloque quedó desactualizado, con exit code distinto de cero.

### Fixed
- Espera determinista de frames del WAL en los tests de MCP: fallaban sólo en CI Linux.

### Security
- El snapshot compara por identidad de archivo (`realpathSync.native`, case-insensitive en win32) para que un alias de ruta no borre la base fuente.

## [0.15.3] - 2026-10-27

### Changed
- Contrato de delegación de agentes: `@coder` es el único que commitea, sólo los paths nombrados en el checkpoint.
- `git push` denegado como capacidad en toda definición con `bash`; el merge requiere aprobación explícita del usuario caso por caso.
- `task` declarado en las 10 definiciones, `true` sólo en el orquestador.
- `@tester` devuelve un `change diff` (`-U3`, tope de 200 líneas, truncamiento declarado); `@reviewer` lo consume como evidencia y mantiene `bash: false`.
- Reglas de memoria del proyecto destiladas por delegación (5 reglas / 1500 bytes).
- `@documenter` debe citar `archivo:línea` en cada afirmación actualizada o confirmada.
- Ningún agente borra una carpeta de change; `@spec-writer` no recibe capacidad de borrado.
- Content guards migrados a asserts de comportamiento con pruebas de mutación.
- Cierra los ítems de backlog 1, 3 y 9.

### Known limitation
- Los denies de permisos de bash **no** son una frontera técnica en este host: son evadibles con un shim `.CMD` (ítem 19 del backlog).

## [0.15.2] - 2026-10-26

### Added
- **Intake de sesión en el orquestador** (`agents/orchestrator.md`, sección `## Session Intake`): detecta changes activos en `aspec/changes/` excluyendo `archive/` y los reporta sólo si difieren del solicitado; delega un único `git status --short` a `@technical-discovery` cuando el pedido toca el estado del repo y no emite salida cuando no hay nada que reportar. `agents/technical-discovery.md` recibe `'git status --short': allow`.

### Changed
- Techo de lecturas del orquestador: los archivos nombrados explícitamente por el usuario quedan exentos hasta 5 por mensaje, con delegación por encima del tope.
- `<ContextOverflowWarning>` (`src/core/memory/engine.js`) pasa a ser incondicional y delega un Recall a `@memory-keeper` en lugar de nombrar `searchMemory`.
- Specs sincronizadas (`prompt-contracts` +3 requirements, `memory-engine` +1); semilla de `docs/technical-discovery` regenerada (`READY`) y `BACKLOG.md` ítem 17 registra la guía `searchMemory` residual como follow-up diferido.

## [0.15.1] - 2026-10-26

### Changed
- Semilla de `docs/technical-discovery` regenerada tras `0.15.0`.
- Cierre de bookkeeping de la línea `0.15.x`: registro de activación en `BACKLOG.md` y exclusión local de auditoría en `.gitignore`.

## [0.15.0] - 2026-10-26

### Added
- **Bloque de entorno de máquina** (`.ancleto/machine-env.md`): artefacto local derivado y no versionado, regenerado en `init`, `install --project` y `upgrade` con plataforma, shell y su fuente, fin de línea y disponibilidad de cinco herramientas con fallback; exclusión local del clon vía `git check-ignore --no-index` + `info/exclude` (sin gestionar `.gitignore`), entrega a los subagentes con `bash` habilitado y precedencia declarada. Spec nueva en `aspec/specs/machine-environment/spec.md`.
- **Subcomando `ancleto stats failures`**: clasificación de fallos por `env`/`check`/`tool`/`unknown` desde la tabla `part` de la base de opencode, con esqueleto estructural del comando y sesiones afectadas; apertura read-only sobre WAL, agregación en SQL y privacidad (sin `output` ni texto libre). Spec nueva en `aspec/specs/session-failure-report/spec.md`.

### Changed
- `BACKLOG.md`: registro de la activación del bloque de entorno y de los hallazgos de la auditoría de 9 sesiones.

## [0.14.0] - 2026-10-17

### Added
- **Frescura del working-context en las escrituras de la CLI**: `ancleto memory import` regenera `.ancleto/working-context.md` por el mismo camino de render (`refreshWorkingContext`) y el CLI reporta staleness o ausencia del artefacto, en `src/cli/index.js` y `src/core/memory/working-context.js`; spec `memory-engine` actualizada.

### Changed
- `README.md` y `agents/orchestrator.md`: puntos de regeneración del working-context alineados con la nueva superficie.

## [0.13.2] - 2026-10-15

### Added
- **Pipeline de mayor throughput**: cierre en paralelo de `@documenter` y `@memory-keeper`, Validation Ledger prearmado para el reviewer, `affected-set` determinístico por grafo de imports (`src/core/affected-set.js`) y memoria en un solo paso.

### Changed
- `agents/orchestrator.md`, `tester.md`, `reviewer.md` y `memory-keeper.md`; specs `prompt-contracts` y `review` sincronizadas, con tests del `affected-set` en `test/affected-set.test.js`.

## [0.13.1] - 2026-10-15

### Changed
- Semilla de `docs/technical-discovery` regenerada. Reconstrucción parcial: es el único cambio de contenido del tramo además del bump de versión, sin otras entradas trazables.

## [0.13.0] - 2026-10-15

### Added
- **Contrato de validaciones declarativo**: las validaciones dejan de estar hardcodeadas en los prompts y pasan a declararse en `PRODUCT.md` sección `## Project Commands` (correr sólo lo declarado, saltear y registrar lo ausente, nunca inventar); `coder` y `tester` dejan de fijar Prettier/ESLint, el format check es `not-configured` sin formatter declarado, y `mergeTemplateInto` reconcilia el bloque plano legado en `install`/`update`/`upgrade` e `import`. Spec en `aspec/specs/prompt-contracts/spec.md`.
- **Presupuesto de tokens de los prompts**: dedupe del orquestador (hogar único de Runtime Safety y contrato de salida en cada agente), envelope por tramo en vez de verbatim, reglas compartidas con hogar único en `AGENTS.md`, content guards a nivel de comportamiento y materialización del working-context desde el día cero sin `memory.db`.

## [0.12.1] - 2026-10-07

### Added
- **Host `commandcode` (Command Code, CLI `cmd`)**: soporte nativo con layout `.commandcode/{skills,agents,commands}`, adaptador de frontmatter de agents (`adaptCommandCodeFrontmatter` + `COMMANDCODE_TOOL_MAP`/`COMMANDCODE_MCP_TOOL_MAP`), MCP de proyecto en `.mcp.json` (segunda excepción host-MCP, junto a antigravity) y nota de modelo en el orchestrator. En Command Code `tools` omitido significa "ninguna tool", por eso un origen sin `tools` emite `tools: "*"`. Spec nueva en `aspec/specs/commandcode-support/spec.md`; deltas en `agent-install-routing` y `skill-frontmatter-adapters`; tests en `test/cli.test.js` y `test/adapters-frontmatter.test.js`.

### Changed
- `README.md`: tabla de hosts (8) y documentación del MCP y del adaptador de Command Code.
- Semilla de `docs/technical-discovery` regenerada (`READY`).

## [0.12.0] - 2026-10-06

### Added
- **Skill `ancleto-update` (`/cleto-update`)**: actualiza los artifacts de un change existente ante cambios de definición con merge no destructivo — clasifica por artifact dueño (`specs/`, `design.md`, `proposal.md`, `tasks.md`), detecta drift entre los delta specs y los specs principales, y pregunta el modo de escritura (in-place vs `rev2`) en `skills/ancleto-update/SKILL.md` y `commands/cleto-update.md`, con spec en `aspec/specs/artifact-update/spec.md`.

### Changed
- Routing del ciclo aspec (`skills/ancleto-workflow/SKILL.md`) y `test/content-guards.test.js` (registro en `ARTIFACT_SKILLS` y conteo de comandos) actualizados para la nueva skill.
- Semilla de `docs/technical-discovery` regenerada (`READY`).

## [0.11.0] - 2026-10-02

### Added
- **Subcomandos `ancleto memory export|import|gc`** (`gc` acepta `--dry-run` y `--days`): el engine expone `exportActive`, `importNodes` y `gcSuperseded` (los nodos superseded quedan como historia interna y no se exportan) en `src/core/memory/engine.js` y `src/cli/index.js`.
- **Adaptador de frontmatter** (`parseFrontmatter`, `serializeFrontmatter`, `adaptFrontmatter`) para generar assets por host en `src/core/adapters/frontmatter.js`.
- **Gate de lint estándar**: config ESLint flat (`eslint.config.js`), script `npm run lint` y paso bloqueante en `publish.yml`, con test de coherencia en `test/linter-config.test.js`.

### Changed
- `init` interactivo con tier `gratis` pregunta siempre por Muse Spark 1.3 Free, salvo que `ANCLETO_MUSE_SPARK` fuerce el valor; informa el origen (variable de entorno, valor guardado o detección) cuando no pregunta (`src/cli/index.js`, `README.md`).
- Archivados cuatro changes en `aspec/changes/archive/` (`add-standard-linter`, `cleto-review`, `dynamic-frontmatter-adapters`, `memory-ops-export-import-gc`), specs sincronizadas en `aspec/specs/` (`code-review`, `linter-standard`, `memory-ops`, `skill-frontmatter-adapters`), `BACKLOG.md` actualizado y semilla de `docs/technical-discovery` regenerada.

## [0.10.0] - 2026-10-01

### Added
- **Revisión de código con `/cleto-review`** (skill `ancleto-review`): revisión de calidad sobre el scope declarado por el usuario, con detectores de código repetido, método redundante, código mal ubicado y código sin uso (solo reporta, no edita) en `skills/ancleto-review/SKILL.md` y `commands/cleto-review.md`, con spec en `aspec/changes/cleto-review/specs/code-review/spec.md`.
- **Guía de instalación manual (sin npm)** en `docs/instalacion-manual.md`, enlazada desde el índice del `README.md`.
- Archivo `LICENSE` (MIT).

### Changed
- `README.md`: precisión sobre tool ids de Antigravity omitidos con aviso (`mcpServers`/`mcp_*`/`call_mcp_tool` caen en omisión, `call_mcp_tool` prohibido), migración legacy `openspec/` → `aspec/` por copia en `init`/`install --project`/`upgrade`, puntos de regeneración de `.ancleto/working-context.md` y nota de garantía `GUARANTEE NOT SUSTAINED` en `/cleto-verify`.

## [0.9.1] - 2026-09-30

### Fixed
- Codificación URL (`%40`) en badge de versión de npm en `README.md` para compatibilidad con el proxy de imágenes de GitHub (Camo).

## [0.9.0] - 2026-09-30

### Added
- **Soporte para GitHub Copilot** (`--agent copilot`): integración con VS Code y Visual Studio, ruteo de agents/commands a `.github/prompts/*.prompt.md` y configuración MCP en `.github/copilot-mcp.json`.
- **Portabilidad de proyectos entre máquinas**: nuevos comandos `ancleto export` (bundle portable con manifiesto de intención MCP sin paths absolutos) e `ancleto import` (regeneración de paths locales, resolución de binarios y `--repair`), junto con el comando `/cleto-transplant`.
- **Perfil de test automation** (`ancleto init --profile test` / `--profile test:playwright`): perfiles modulares bajo `profiles/test/` con subagentes especializados (`tester`, `reviewer`), comandos `/cleto-test-*` (apply, archive, coverage, heal, proposal) y templates específicos.
- **Detección e importación de OpenSpec pre-existente**: detección automática de proyectos con OpenSpec legacy/externo en `init` e `install --project`, ofreciendo migración asistida e idempotente a `aspec/`.
- **Auditoría de seguridad**: nuevo comando `/cleto-security` y skill `ancleto-security` para análisis de seguridad de cambios y repositorios.

### Fixed
- Corrección de la ruta de instalación de skills de Antigravity (`.agents/skills/<name>/SKILL.md`).
- Corrección del conteo de comandos wrapper en los content guards de la suite de tests.

## [0.8.0] - 2026-09-30

### Added
- **Soporte completo de Antigravity** al elegir `--agent antigravity`: `init` deja el framework listo para usar.
  - skills en `.agents/skills/<n>/SKILL.md`
  - agents adaptados en `.agents/agents/<n>.md`
  - commands materializados como skills en `.agents/skills/<n>/SKILL.md` (Antigravity no tiene dir de commands; los Workflows están deprecados a favor de Skills)
  - MCP de workspace en `.agents/mcp_config.json` (merge no destructivo)
- Nueva capability spec `aspec/specs/antigravity-support/spec.md`.
- `init` ahora configura MCP (y agrega el flag `--no-mcp`).
- `check`/tier/`projects` host-aware (derivan los hosts instalados del manifiesto).

### Changed
- **El adapter de frontmatter de `claude` y `vscode` cambió**: se dropean campos no portables y los tools sin id verificado se **omiten con aviso** (antes se copiaban verbatim / se emitían ids no confirmados). Quien tenga `claude` o `vscode` instalado verá frontmatter distinto tras actualizar.
- Mapa de tools de Antigravity restringido a 5 ids confirmados en el frontmatter (`view_file`, `replace_file_content`, `grep_search`, `run_command`, `manage_task`); el resto se omite con aviso `skip tool '<k>': no verified Antigravity id for agent '<n>'`.

### Fixed
- Dedupe de claves gestionadas en el frontmatter adaptado (evita claves duplicadas en YAML).
- `check` multi-host ya no reporta huérfanos falsos cuando el host instalado no coincide con `agent`.
