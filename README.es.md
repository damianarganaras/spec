[English version](README.md)

# @ancleto/spec

`@ancleto/spec` (alias de CLI: `ancleto`, `aspec`) es un orquestador liviano para desarrollo de software asistido por IA bajo el paradigma **SDD (Spec-Driven Development)**. Vive dentro de tu entorno de desarrollo — OpenCode como host principal, más Claude, VS Code, Cursor, Roo, Antigravity, Copilot y Command Code — e instala los agentes, skills, comandos y templates necesarios para trabajar con specs, memoria persistente del proyecto y barreras deterministas.

Versión actual: **0.47.0** (Node.js >= 24).

## Inicio rápido (2 minutos)

```bash
npm i -g @ancleto/spec

cd /ruta/a/tu/repo
ancleto init        # crea .ancletorc, aspec/, AGENTS.md, PRODUCT.md y configura el host
ancleto upgrade     # re-aplica templates y skills después de actualizar el CLI
```

`ancleto init` configura el proyecto de forma interactiva (en una TTY) y lo registra en la lista local de proyectos. Si preferís que el proyecto lleve su propia copia de agentes y skills en lugar de depender de la instalación global:

```bash
ancleto install --project .
```

Cuando elegís el host con `--agent`, el CLI resuelve el layout nativo a materializar para ese host y aplica el pipeline de adaptación de frontmatter cuando corresponde. Los assets compartidos viven bajo `.agents/skills`, el punto de lectura compartido entre hosts.

Después de actualizar el CLI, corré `ancleto upgrade` en cada proyecto para refrescar templates, skills y mirrors del host sin pisar tus personalizaciones.

## Qué trae la versión 0.47.0

- **Flujo SDD con un orquestador liviano y 9 skills on-demand** (`ancleto-orchestrator-*`) en OpenCode. El orquestador carga sólo la skill que el paso necesita, manteniendo el prompt chico y predecible.
- **Motor de memoria persistente (SQLite + FTS5)** en `.ancleto/memory.db`, con reglas y decisiones locales, herramientas MCP `searchMemory` / `recordRule` / `recordDecision`, y un `.ancleto/working-context.md` compacto.
- **Technical seed de descubrimiento** bajo `docs/technical-discovery/`, con chequeo de frescura en `ancleto discovery --check` y gating opt-in con `--gate` / `--allow-stale`.
- **Guard determinista (Capa 1)** en el CLI `ancleto guard`, un plugin siempre activo y no invasivo de OpenCode en `plugins/opencode/`, y un compilador de contexto determinista `ancleto pack` (secciones fijas, presupuesto explícito).
- **Validación y diagnóstico**: `ancleto check` verifica archivos instalados, mirrors de `.opencode/` y deriva del host; `ancleto specs check` valida keywords canónicos de specs; `ancleto specs merge --change <nombre>` aplica deltas y crea la spec canónica de una capability nueva cuyo delta es exclusivamente `ADDED`.
- **8 hosts soportados**: `opencode`, `claude`, `vscode`, `antigravity`, `cursor`, `roo`, `copilot` y `commandcode`, cada uno con su layout nativo.
- **Capacidad de test automation** con la skill `cleto-test` y configuración opcional de Playwright (`--with-playwright`).

## Flujo SDD

El orquestador (`@orchestrator`) clasifica cada pedido y carga la skill on-demand correspondiente:

| Skill | Cuándo se carga |
|---|---|
| `ancleto-orchestrator-triage` | Clasificar el pedido: `spec-required`, `direct-implementation`, `direct-test-only` o `clarification-needed`. |
| `ancleto-orchestrator-path-a` | Procedimiento de un change SDD completo (artefactos, verify, archive). |
| `ancleto-orchestrator-path-b` | Procedimiento de implementación directa (sin change). |
| `ancleto-orchestrator-intake` | Intake de Work Items, Resolved Context Envelope e idioma de artifacts. |
| `ancleto-orchestrator-team-memory` | Recall, registro y promoción de memoria del repositorio. |
| `ancleto-orchestrator-seed` | Frescura del technical seed y regeneración con aprobación. |
| `ancleto-orchestrator-machine-env` | Entorno de máquina (shell, fin de línea, herramientas disponibles). |
| `ancleto-orchestrator-explore` | Investigar o pensar un problema sin implementar. |
| `ancleto-orchestrator-communication` | Checkpoints y estilo de reporte. |

El ciclo de vida se maneja con las skills `ancleto-*` (`new`, `propose`, `apply`, `verify`, `archive`, `bulk-archive`, `continue`, `explore`, `ff`, `onboard`, `workflow`, más auxiliares como `ancleto-commit`, `ancleto-pr`, `ancleto-review`, `ancleto-security`, `ancleto-sync-specs`, `ancleto-update` y `cleto-test`). En los hosts que exponen slash commands quedan disponibles como `/cleto-new`, `/cleto-propose`, `/cleto-apply`, `/cleto-verify`, `/cleto-archive`, etc.

## Memoria y working context compacto

La memoria del repositorio vive en `.ancleto/memory.db` (SQLite nativo con búsqueda FTS5 y ranking BM25; sin base vectorial). `.ancleto/working-context.md` se renderiza en formato compacto:

- Las entradas `memory_key` declaradas en `.ancletorc` bajo `memory.criticalKeys` se renderizan en **prosa completa** (este repositorio declara 7 claves críticas).
- El resto de las reglas activas de scope `project` se renderiza sólo como índice `- [key]`, sin prosa.
- `<ProjectTopology>` se materializa desde el día cero, incluso antes de que exista alguna regla.
- El archivo se refresca en los lifecycle points (`init`, `install --project`, `upgrade`, `memory context --out`) y on-write cuando una escritura de memoria altera el bloque.
- Las reglas de scope `project` se inyectan de forma proactiva; las decisiones siguen siendo reactivas y se recuperan con `searchMemory`.

El mismo motor se puede usar desde la terminal:

```bash
ancleto memory search "validation commands" --limit 5
ancleto memory search "validation commands" --expand --json
ancleto memory record repo-validation-commands --type rule --scope project \
  --content "Correr npm run lint y npm test antes de cerrar una tarea." --json
ancleto memory context --scope project --out .ancleto/working-context.md
```

`memory search` es read-only y soporta preview, `--expand`, `--keys`, `--required` y `--json`. `memory record <memory_key>` valida referencias fail-closed, guarda el nodo (source `cli:record`) y refresca el working context.

La memoria del repositorio (`.ancleto/memory.db`) se comparte con el equipo a través del repo. La memoria del agente (por ejemplo engram, habilitable con `--with-engram`) guarda notas de sesión y nunca se mezcla con las reglas del repositorio.

## Technical seed de descubrimiento

`ancleto discovery --check` reporta el estado del technical seed y su configuración:

```bash
ancleto discovery --check # Estado del technical seed (READY / STALE / PARTIAL / MISSING) + config
ancleto discovery --check --gate
ancleto discovery --check --gate --allow-stale
```

- Estados: `READY`, `STALE`, `PARTIAL`, `MISSING`.
- `--gate` es opt-in y sale con código no-cero sólo cuando el seed bloquea: `MISSING` o `STALE` material.
- `--allow-stale` sólo aplica junto con `--gate`: sale `0` y marca el reporte con `acknowledged: true`.
- `--check` también devuelve `affectedDocs`, los documentos del seed cuyas áreas cambiaron, para que una regeneración aprobada reescriba sólo esos documentos.

## Guard: Capa 1 determinista

`ancleto guard` es un gate determinista y read-only. No modifica archivos, no ejecuta las acciones que evalúa y no agrega dependencias de runtime (la evaluación pura vive en `src/core/guard.js`).

```bash
ancleto guard --json
ancleto guard --help
ancleto guard --command "git push origin main" --branch main
```

Evalúa cinco reglas:

| Regla | Qué verifica |
|---|---|
| `declarative-validation` | Que el proyecto declare sus validaciones en `PRODUCT.md` → `## Project Commands`; bloquea checks configurados ausentes y bypass silenciosos, registrando la omisión sin inventar comandos. |
| `commit-scope` | Commits acotados, sin push, ramas protegidas (`main`, `master`) y file-set permitido. |
| `no-delete` | Comandos destructivos y borrado de specs o archivos protegidos. |
| `artifacts-language-keywords` | Idioma de artifacts (`.ancletorc` → `language`) y literales canónicos (`Requirement`, `Scenario`, `WHEN`, `THEN`, `SHALL`, `ADDED/MODIFIED/REMOVED/RENAMED Requirements`). |
| `seed-freshness` | Estado del seed: `READY` o `STALE` minor pasan; `MISSING` o `STALE` material bloquean solo con `--gate` o en operaciones de cierre/archivo/release (nunca en comandos de desarrollo de lectura/test/lint/build). |

**Exit codes**: `0` cuando el estado global pasa, no-cero cuando bloquea. Con `--json` emite JSON parseable (`version`, `status`, `rules[]` con `findings[]`); sin `--json`, un reporte legible por regla. Ver `ancleto guard --help` para todas las opciones (`--change`, `--command`, `--action`, `--branch`, `--files`, `--allowed`, `--delete`, `--check`, `--bypass`, `--product`, `--lang`).

### Plugin always-on para OpenCode

Bajo `plugins/opencode/` existe un shim minimalista **siempre activo** que conecta OpenCode con `ancleto guard`. La configuración del repositorio lo referencia en `opencode.json` (`"plugins": ["./plugins/opencode"]`), y `ancleto install` / `ancleto upgrade` del host `opencode` lo materializan de forma idempotente en `.opencode/plugins/ancleto-guard.js`; `ancleto check` reporta su ausencia o drift de contenido. Ver [`plugins/opencode/README.md`](plugins/opencode/README.md).

- **Qué hace**: hook `tool.execute.before` sobre tools de shell (`bash` / `shell`) que delega en `ancleto guard --json --command <comando>`; si el guard bloquea, lanza un error estructurado con las reglas bloqueantes y el comando evaluado; si el CLI falla, hace fail-open con aviso. Un hook `tool.execute.after` fail-open registra el resultado en el Validation Ledger cuando el comando coincide con una validación declarada en `PRODUCT.md` → `## Project Commands`, y `stateNext` expone `ancleto state next --json` sin turnos LLM.
- **No invasivo**: no reimplementa reglas, no muta el system prompt ni las definiciones de tools (preserva el prompt cache de OpenCode), no inyecta texto dinámico ni timestamps y no escribe archivos salvo la entrada opcional del ledger.
- **Desactivación**: quitar la entrada del plugin de `opencode.json(c)` (o borrar la copia bajo `.opencode/plugins/`), o configurar `options.enabled: false` en la entrada del plugin. El CLI `ancleto guard` sigue funcionando de forma independiente.

## Context pack: `ancleto pack`

`ancleto pack` compila un pack de contexto determinista y read-only para un tema en una única invocación CLI:

```bash
ancleto pack --topic "<change|pregunta>" [--change <slug>] [--files a,b,c] [--budget 6000] [--scope specs,memory] [--json]
```

- **Flags**: `--topic` (obligatorio), `--change <slug>` (incluye delta specs activos), `--files a,b,c` (reemplaza el affected set), `--budget <tokens>` (default `6000`, estimación determinista con `CHARS_PER_TOKEN`), `--scope <secciones>` (subconjunto de `state,specs,memory,env,diff,files,checks,seed`), `--json` y `--help`/`-h`.
- **Secciones fijas y orden**: `STATE`, `SPECS`, `MEMORY`, `ENV`, `DIFF`, `FILES`, `CHECKS`, `SEED`.
- **Presupuesto y truncamiento**: la prioridad de asignación es `STATE → SEED → CHECKS → ENV → SPECS → MEMORY → DIFF → FILES`; los ítems que no entran se omiten completos (nunca a mitad de línea) y se listan en `omitted`.
- **Contrato JSON**: `topic`, `sections`, `budget`, `used`, `truncated`, `omitted` (`{ section, item, reason: "budget" | "scope" }`), `seed` y `content`. `truncated` es `true` cuando hay ítems omitidos por presupuesto; `--scope` renderiza sólo las secciones pedidas y reporta las excluidas con `reason: "scope"`.
- **Determinismo**: el mismo estado del repositorio produce salida byte-idéntica — sin timestamps ni rutas absolutas, con listas y secciones en orden estable. `SEED` se calcula en proceso con `src/core/discovery-freshness.js` (`READY`, `PARTIAL`, `STALE`, `MISSING` + `impact`).
- **Reutilización core**: `STATE`/`DIFF` usan `git` con `--porcelain -z` y `core.quotepath=false` (renames y paths con espacios/no-ASCII incluidos), `MEMORY` usa el motor FTS5 existente, `ENV` resume `.ancleto/machine-env.md`, `FILES` usa `computeAffectedSet` o `--files`, y `CHECKS` parsea `PRODUCT.md` → `## Project Commands`. `STATE` incluye además el estado de la máquina de estados del change activo (o `--change`): estado actual, gates pendientes y próxima acción, leído en proceso de `src/core/state.js` sin spawn ni crear `.state.json`.

## Control plane determinista: `state`, `verify --ledger`, `archive`

El ciclo de vida del change es determinista y no depende de interpretación LLM:

```bash
ancleto state [--change <slug>] [--json]
ancleto state next [--change <slug>] [--json]
ancleto state transition <event> [--change <slug>] [--approve] [--json]
ancleto verify --ledger [--change <slug>] [--json]
ancleto archive <slug> [--approve] [--allow-stale] [--json]
```

- **Máquina de estados**: persistida por change en `aspec/changes/<slug>/.state.json` (determinista, sin timestamps). Estados: `proposed → contracted → implementing → verifying → reviewing → archiving → archived`. Eventos: `approve-contract`, `commit-checkpoint`, `tester-pass`, `reviewer-verdict`, `archive`; los gates humanos (`approve-contract`, `archive`) requieren `--approve`. Sin `.state.json`, se infiere `proposed` sin escribir. `state next` devuelve `{ change, state, next, pendingGates }` con comando/agente sugerido en menos de 50 ms (sin LLM ni red).
- **Validation Ledger**: `ancleto verify --ledger` compila/actualiza `aspec/changes/<slug>/validation-ledger.json` desde `PRODUCT.md` → `## Project Commands`, `affected-set.js` y `test-selection.js`, y sale con exit no-cero ante cualquier comando declarado fallido. `--ledger` es obligatorio.
- **Archive**: `ancleto archive <slug> --approve` ejecuta merge de specs → preflight (gate de frescura del seed + keywords canónicos) → extracción read-only de candidatos de promoción desde `proposal.md ## Decisiones` → move a `aspec/changes/archive/YYYY-MM-DD-<slug>/` y deja `.state.json` en `archived`. `--allow-stale` solo exime el gate de seed y queda registrado en el reporte; el comando nunca escribe `.ancleto/memory.db`.

## Validación y diagnóstico

```bash
ancleto check                       # archivos instalados vs manifiesto; avisos por deriva y MCP roto
ancleto specs check                 # keywords canónicos en artifacts SDD
ancleto specs check --change <name> --json
ancleto specs merge --change <name> [--dry-run] [--json]
```

`ancleto check` verifica los assets instalados contra el manifiesto, compara los mirrors de `.opencode/` con el contenido y frontmatter esperados y reporta la deriva como warning, avisa si `.ancletorc` quedó atrás de la versión del CLI (sugiriendo `ancleto upgrade`), detecta comandos MCP rotos y catálogo de modelos desactualizado. `ancleto specs check` valida los literales canónicos de keywords (`### Requirement:`, `WHEN`, `THEN`, `SHALL`) y los encabezados canónicos de deltas. `ancleto specs merge --change <nombre>` aplica el delta sobre las specs canónicas de forma idempotente y fail-closed; cuando la capability no tiene spec canónica y su delta es exclusivamente `ADDED`, crea `aspec/specs/<capability>/spec.md`.

## Hosts y `--agent`

`ancleto init --agent <nombre>` o `ancleto install --agent <nombre>` elige el host destino. Cada host recibe su layout nativo; los assets que un host no soporta se adaptan o se omiten con aviso. Los 8 hosts soportados son `opencode`, `claude`, `vscode`, `antigravity`, `cursor`, `roo`, `copilot` y `commandcode`. El mirror de assets de OpenCode vive bajo `.opencode/` y `ancleto check` lo revisa buscando deriva de contenido.

## Guía de .gitignore

El framework **no gestiona tu `.gitignore`**: es una decisión del proyecto. Como referencia, esta combinación funciona bien con Ancleto:

| Ruta | Recomendación | Por qué |
|---|---|---|
| `aspec/` | **Versionar** | Es la fuente de verdad: specs y el historial de changes archivados. |
| `.ancleto/` | **Ignorar** | Base SQLite local (memoria y working context); cada integrante la regenera. |
| `.ancletorc` | **Decisión del equipo** | Versionarlo alinea la configuración del proyecto; ignoralo si cada integrante lo personaliza. |

Error común: gitignorear `aspec/` junto con `.ancleto/`. La memoria local es descartable; la fuente de verdad, no.

## Proyectos con ancleto

Cuando instalás ancleto en un proyecto (`install --project`, `init` o `update`), el CLI lo anota en el registro global `~/.config/ancleto/projects.json`:

```bash
ancleto projects                              # lista los proyectos registrados
ancleto projects info                         # estado del proyecto actual
ancleto projects scan "D:/Repos D/Proyectos"  # descubre y registra los existentes
ancleto projects prune                        # saca los borrados o movidos
ancleto projects update                       # actualiza los desactualizados (interactivo)
ancleto projects update --all                 # los actualiza todos sin preguntar
```

## Estadísticas de uso (OpenCode)

`ancleto stats` lee la base de sesiones de OpenCode y reporta consumo real por sesión, incluyendo tokens de entrada/salida/razonamiento/cache, costo y subagentes. Con `--session <id>` desglosa por agente y con `--since YYYY-MM-DD` permite comparar antes/después de una optimización. Solo funciona con opencode (`ancleto stats failures` clasifica fallos de tool parts de OpenCode).

## Refresco del catálogo de modelos

El catálogo de modelos vive en `src/core/model-catalog.json`. Para refrescarlo desde el repositorio fuente:

1. **Dry-run**: ejecutá `node scripts/refresh-model-catalog.mjs`. El script clasifica cada resultado de proveedor como `ok`, `partial`, `binary-missing`, `network-unavailable` o similar.
2. **Candidato**: revisá la salida. Sin `--write`, la propuesta se escribe en `.ancleto/model-catalog.candidate.json`, que **no se commitea** (`.ancleto/` es local).
3. **Escritura**: corré el script con `--write` para reemplazar el catálogo sólo cuando el dry-run esté limpio. El test de regresión es [`test/model-catalog-discovery.test.js`](test/model-catalog-discovery.test.js).

El script rechaza el candidato automáticamente si `opencode/big-pickle` deja de costar 0, así un cambio de tier gratuito no altera el catálogo en silencio.

## Test automation

`cleto-test` (`/cleto-test`) detecta la herramienta de test declarada por el proyecto (`.ancletorc` → `playwright.enabled`, `PRODUCT.md` → `## Project Commands`, o la dependencia/configuración del framework) y ejecuta las fases de planning, generation, healing y coverage. Playwright es un adapter soportado; Selenium, Cypress o cualquier otra herramienta declarada son igual de válidos.

```bash
ancleto init --with-playwright --playwright-browser chrome
ancleto install --with-playwright --playwright-browser firefox
```

Habilitar Playwright persiste `playwright: { enabled, browser }` en `.ancletorc`, registra el MCP `playwright` (`npx -y @playwright/mcp@latest --browser <b>`) y descarga el binario del navegador (`npx playwright install <b>`, fail-soft). No agrega dependencias al `package.json` del proyecto.

## Referencia CLI (destacados)

```bash
ancleto init [--agent <nombre>] [--tier <nivel>] [--lang <codigo>] [--exclude <globs>] [--with-azure] [--with-playwright]
ancleto install [--project <dir>] [--tier <nivel>] [--agent <nombre>] [--no-mcp] [--with-engram] [--with-playwright]
ancleto update [--global]
ancleto upgrade
ancleto check
ancleto doctor
ancleto export [--tar <archivo>] / ancleto import <archivo>
ancleto projects [list|info|scan|prune|update] [--json]
ancleto memory context [--scope X] [--out <archivo>]
ancleto memory search [consulta] [--query X] [--type rule|decision] [--limit N] [--expand] [--keys ...] [--required ...] [--json]
ancleto memory record <memory_key> --type <rule|decision> --content <texto> [--scope project|feature|task] [--json]
ancleto memory list [--type X] [--scope X] [--all] [--json]
ancleto memory doctor [--rebuild]
ancleto memory curate [--json] [--strict]
ancleto memory snapshot --out <archivo.db> [--force] [--json]
ancleto memory merge --target <key> --sources <k1,k2,...> [--dry-run] [--json]
ancleto mcp
ancleto discovery --check [--gate] [--allow-stale]
ancleto discovery [--compress] [--include <glob>] [--ignore <glob>] [--token-budget <n>]
ancleto guard [--gate] [--json] [--change <nombre>] [--command <texto>] [--branch <nombre>]
ancleto state [--change <slug>] [--json]
ancleto state next [--change <slug>] [--json]
ancleto state transition <event> [--change <slug>] [--approve] [--json]
ancleto verify --ledger [--change <slug>] [--json]
ancleto archive <slug> [--approve] [--allow-stale] [--json]
ancleto specs check [--change <nombre>] [--json]
ancleto specs merge --change <nombre> [--dry-run] [--json]
ancleto stats [--session <id>] [--since YYYY-MM-DD] / ancleto stats failures
```

`ancleto doctor` diagnostica el entorno (Node, `node:sqlite`, configuración de OpenCode). `ancleto mcp` levanta el servidor MCP de memoria por stdio que expone `searchMemory`, `recordRule` y `recordDecision`.

## Licencia

MIT.
