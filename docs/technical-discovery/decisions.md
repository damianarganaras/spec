---
node: decisions
kind: decisions
read_when: "reglas, contratos, riesgos, deuda y acoplamiento que condicionan cambios"
generatedAt: 2026-12-23T15:04:39.335Z
pluginVersion: 0.46.0
skillVersion: '2.3'
---

# Decisiones, reglas y riesgos

## Restricciones estructurales

| Regla | Consecuencia | Evidencia |
| --- | --- | --- |
| Cero dependencias de runtime | No agregar paquetes a `dependencies`; el costo de distribución es parte del contrato | `package.json` |
| Node ≥ 24 | El motor de memoria usa `node:sqlite`; no hay fallback a un driver externo | `package.json`, `src/core/memory/database.js` |
| JavaScript ESM | Sin TypeScript ni `tsconfig.json`; la regla de “TypeScript strict” del template es genérica | `package.json`, `PRODUCT.md` |
| Sin red desde `src/` | `fetch`/HTTP no son parte del runtime; los procesos externos (Repomix, Playwright, `opencode`, `jev-spec`) son locales y opcionales | `src/core/judge.js`, `src/cli/index.js`, `scripts/refresh-model-catalog.mjs` |
| CLI local como fuente | Las validaciones usan `node src/cli/index.js`; el binario del PATH puede estar rezagado | `PRODUCT.md` |
| Lint con ESLint | `eslint src/ test/ scripts/`; `eslint.config.js` existe con defaults | `package.json`, `eslint.config.js` |

## Invariantes de arquitectura

- **Dueño único por transformación**: el adaptador de frontmatter (`src/core/adapters/frontmatter.js`)
  es el único punto que transforma frontmatter; ninguna otra rama del CLI lo reimplementa.
- **Dueño único de tiers**: `src/core/tier-models.js` contiene `TIERS`, `TIER_CHAINS` y la
  resolución; el catálogo (`src/core/model-catalog.js`) es dueño del shape del snapshot.
- **Dueño único de declaraciones de modelo**: `src/core/model-declarations.js` lee `agents/*.md`
  y `opencode.json`; el guard de tests y el refresh del catálogo lo comparten. Desde 0.44.0 **no**
  lee `profiles/` (el área ya no existe).
- **Sin perfiles**: el installer no tiene eje de profile. `install`, `init`, `upgrade` e `import`
  rechazan `--profile` (`rejectProfileFlag`, exit 1); el manifiesto y el bundle de export escriben
  siempre `profile: 'general'`; un `.ancletorc` legado con `profile: "test"` se normaliza a
  `general` con aviso y sin abortar.
- **Guard puro sin I/O**: `src/core/guard.js` contiene la evaluación determinista de las 5 reglas
  (`GUARD_RULES`: `declarative-validation`, `commit-scope`, `no-delete`,
  `artifacts-language-keywords`, `seed-freshness`), sin dependencias ni efectos; el comando
  `src/cli/commands/guard.js` solo lee archivos y arma el input. El guard no ejecuta los comandos
  evaluados ni muta archivos.
- **Plugin OpenCode opt-in y fail-open**: `plugins/opencode/ancleto-guard.js` no lo instalan
  `install`/`update`/`upgrade`, no reimplementa reglas, no muta prompts/tools y no escribe; si el
  entry de `ancleto guard` no está disponible o falla, avisa y deja pasar. El guard CLI sigue
  funcionando aunque el plugin no se active.
- **Modularización del CLI sin dependencias**: `memory`, `discovery` y `guard` viven en
  `src/cli/commands/*.js` con 0 deps externas y comparten `src/cli/lib/flags.js`; `src/cli/index.js`
  conserva dispatch, ayuda y lifecycle. `test/affected-tests.json` mapea cada comando extraído y
  `src/core/discovery-freshness.js` hacia sus suites.
- **Drift de mirrors en `check`**: `ancleto check` compara el contenido de los mirrors `.opencode/`
  contra la adaptación de la fuente canónica (con su estado esperado de tier) y avisa de forma
  advisory con `ancleto upgrade` sin cambiar el exit code; el estado `.opencode/` sigue siendo
  mirror regenerable, nunca editado a mano.
- **Bootstrap de spec canónica acotado**: `ancleto specs merge` crea
  `aspec/specs/<capability>/spec.md` cuando la capability no existe y su delta es exclusivamente
  `ADDED` con al menos un requirement (`# Spec: <capability>`, `## Purpose` = `TBD`,
  `## Requirements`); `MODIFIED`/`REMOVED`/`RENAMED`, delta vacío o malformado sobre capability
  ausente sigue fail-closed con `canonical spec not found`, y el plan conserva cero escrituras y
  `--dry-run` sin tocar el filesystem.
- **Working-context compacto** (0.45.0): las reglas críticas se renderizan en prosa completa y el
  resto como índice `- [memory_key]` sin prosa ni `refs:`; el aviso de overflow y el corte aplican
  solo cuando ni el índice compacto entra en el presupuesto. El MCP `ancleto-memory` conserva
  compatibilidad con el formato compacto.
- **Estado de discovery puro**: `src/core/discovery-state.js` arma y serializa sin tocar el
  filesystem ni reordenar; el orden de claves es contrato de bytes persistidos.
- **Topología**: `src/core/discovery.js` es dueño del mapa; el resto consume su resumen.
- **Working-context derivado**: `src/core/memory/working-context.js` es dueño del render, la
  escritura y la **resolución del presupuesto**; el engine no importa ese módulo (evita el ciclo)
  y no lee `.ancletorc`.
- **Raíz del proyecto**: se deriva de `.ancletorc`/ubicación de la DB, **nunca** de
  `process.cwd()` en el camino de escritura de memoria.
- **Procedencia MCP**: `source` se resuelve desde el runtime (`mcp:ancleto-memory`, `cli:import`,
  `runtime`, `agent:<rol>`), nunca desde el input del caller. Solo `runtime` exime de validar refs.
- **Validador de import único**: `src/core/memory/engine.js` → `validateImportEntries` es el único
  dueño del esquema de entrada; `importNodes` y `classifyImport` (dry-run) lo comparten y el CLI
  lo reusa como pre-check antes de abrir la base (`src/cli/index.js`).
- **Capacidad Playwright única**: `resolvePlaywrightConfig` combina flag > wizard > manifiesto;
  `buildDefaultMcp` es el único productor de la entrada MCP `playwright`, y todos los caminos que
  reconstruyen MCP (`refreshCopilotMcp`, `refreshCommandCodeMcp`, `upgrade`, `import`) lo incluyen
  desde `buildDefaultMcp`.
- **Ruteo de test automation único**: la metodología vive **solo** en la skill `cleto-test`
  (`skills/cleto-test/SKILL.md`) y la política transversal en el bloque `LOCKED: test-automation`
  de `templates/AGENTS.md`. No hay camino alternativo: el perfil `test` y sus comandos
  `cleto-test-*` se eliminaron en 0.44.0.
- **Oráculo de la matriz de hosts**: `test/host-matrix.test.js` declara su propio mapa `HOSTS`
  (destino de assets y MCP por host) independiente del descriptor de producción
  (`AGENT_TARGETS`/`HOST_MCP_TARGETS`); una deriva del descriptor debe **fallar** la matriz, no
  actualizar la expectativa en silencio.
- **Tier observable en la matriz**: la matriz fija `normal`, no `minimo`. La canónica declara el
  modelo de `minimo`, así que `applyTier` con `minimo` es no-op y una regresión de aplicación de
  tier pasaría inadvertida (`test/host-matrix.test.js`).

## Reglas de negocio y contratos

### Memoria

- `memory_key` es identidad transversal: un nuevo nodo supersede al activo y conserva historial.
- La reescritura idéntica es un **no-op total** (no toca base ni WAL). `createdAt`, `source` y
  `confidence` no son parte de la identidad.
- Import: un archivo inválido aborta el batch completo; un nodo solo superseded no se reactiva;
  un `createdAt` más antiguo o igual es no-op.
- **`scope` string obligatorio en import (0.43.0)**: el validador compartido rechaza `scope` que no
  sea string o cuyo `trim()` sea vacío con `entry[i].scope invalido` y **sin coerción**;
  `null`/ausente/`""` se reporta como campo obligatorio faltante. No hay vocabulario cerrado:
  cualquier string no vacío (`project`, `feature`, `task`, `global`, …) se acepta y persiste tal
  cual, igual que en `recordNode`.
- **Paridad dry-run/write (0.43.0)**: `classifyImport` y `importNodes` aplican la misma validación,
  en el mismo orden y con el mismo mensaje. El write del CLI pre-valida con
  `validateImportEntries` y reporta `ancleto: import invalido: …` (exit 1) **antes** de crear o
  abrir la base.
- **Recall BM25-first (0.41.0)**: el orden total es `required` → `bm25` ascendente → anclaje
  declarado → `scope` → `memory_key`. El score BM25 de FTS5 (negativo: mejor primero) es el
  criterio primario después de las requeridas. El fallback tolerante (OR con prefijos) corre
  **solo** cuando el intento preciso (AND) no devuelve nada.
- **Presupuesto del working-context configurable (0.42.0)**: precedencia
  `ANCLETO_WORKING_CONTEXT_TOKENS` → `memory.maxTokens` de `.ancletorc` → default **4000 tokens**.
  `maxChars = maxTokens × 4`; la reserva del aviso es `min(1500, 15% de maxChars)`. Un env
  definido e inválido resuelve al default y **no** cae a `.ancletorc`.
- **Sin tope explícito**: `0` o `"unlimited"` devuelven `Infinity`; el render incluye todas las
  reglas activas del scope, no emite `<ContextOverflowWarning>` ni el aviso por consola, y no pasa
  por el piso estructural. `null`/`undefined` **no** son “sin tope”.
- **`required` fail-closed**: las `criticalKeys` del proyecto se resuelven antes del corte y una
  regla requerida que no entra no se omite en silencio: falla con error diagnóstico.
- **Sin cambio de schema en 0.42.0/0.43.x/0.44.0**: no se agregan columnas, índices, PRAGMAs
  persistentes ni `ruleVersion`; la configuración y la validación se resuelven al parsear. Un
  binario 0.41.x lee el mismo estado persistido.
- **Puerta de criticidad**: si una operación supersedería una `memory_key` declarada en
  `.ancletorc` → `memory.criticalKeys`, rechaza con exit 2. El engine nunca lee `.ancletorc`.
- **Refs**: se validan al escribir; `commit:` y `workitem:` no tienen resolvedor local. La
  reparación solo remueve refs verificables con motivo exacto `inexistente` (allowlist).
- **Secretos**: el rechazo en escritura es incondicional y nunca repite el valor detectado.
- **Read-only por defecto** en superficies de inspección: `readonly: true`, `migrate: false`; leer
  no crea la base, no migra y no ejecuta DDL/VACUUM/checkpoint.
- **Dry-run por defecto** en `merge`, `consolidate` y `repair refs`; `--apply` es la única vía de
  escritura. `gc` solo escribe sin `--dry-run`.
- **Concurrencia**: las escrituras usan `BEGIN IMMEDIATE`; la contención se reintenta con
  presupuesto acotado y determinista y se traduce a `MemoryDatabaseBusyError`.
- **Migración aditiva**: `superseded_at` se agrega de forma guardada; una base legacy sigue
  midiendo elegibilidad por `created_at` sin migrar en dry-run.

- **Working-context compacto (0.45.0)**: el render usa prosa completa solo para las reglas
  críticas (`memory.criticalKeys`/`required`); las demás son entradas `- [memory_key]` del índice.
  Mientras el índice quepa en el presupuesto resuelto no se omite ninguna regla; el aviso de
  overflow solo aparece si ni el índice entra, y las críticas siguen fail-closed.
- **CLI de memoria extraído (0.45.0)**: todos los handlers de `memory` y `MEMORY_USAGE` viven en
  `src/cli/commands/memory.js`; `src/cli/index.js` solo despacha. `memory search` es read-only
  (preview/`--expand`/`--keys`/`--required`/`--json`, sin crear `.ancleto/`); `memory record` es la
  única vía CLI de escritura de nodo, con `source: "cli:record"`, refs fail-closed y refresh del
  working-context.
- **Migración de CLI sin cambio de persistencia**: 0.44.1–0.45.x no agrega columnas, índices,
  PRAGMAs persistentes ni cambia `ruleVersion`; un binario 0.43.x lee el mismo estado persistido.

### Instalación, hosts y Playwright

- **`.opencode/` es mirror**: se regenera; no se edita a mano. `ancleto upgrade` materializa la
  canónica; `install`/`update` aplican tier.
- **Assets no soportados**: no se escriben y se avisa a stderr; no se bloquea la corrida.
- **MCP no destructivo**: el merge preserva servidores y claves existentes; no pisa un servidor
  homónimo; un JSON inválido se avisa sin sobrescribir. La única excepción explícita es
  `removeHostMcpEntry`, que borra la entrada `playwright` cuando la capacidad se deshabilita.
- **Templates**: solo se mergean bloques `LOCKED`; el contenido local fuera de ellos se preserva.
  Un bloque mal formado no se toca.
- **Migración legacy `openspec/`**: copia no destructiva; `openspec/` se conserva como backup.
- **Playwright es capacidad, no perfil (0.44.0)**: se persiste `playwright: { enabled, browser }`
  en `.ancletorc`, ortogonal al host. Reglas:
  - el navegador válido es `chrome` (default), `firefox`, `webkit` o `msedge`; un valor inválido
    aborta con exit 1;
  - el MCP se registra como `npx -y @playwright/mcp@latest --browser <b>` y **no** agrega
    dependencias al `package.json` del proyecto;
  - la instalación del binario (`npx playwright install <b>`) es **fail-soft**: un fallo avisa y
    no aborta el install; `ANCLETO_SKIP_PLAYWRIGHT_INSTALL=1` la omite;
  - idempotencia: una reinstalación sin flags ni cambios no re-descarga el binario; los flags
    hacen override del manifiesto;
  - `--no-playwright` remueve la entrada MCP huérfana porque el merge normal es no destructivo;
  - **`--no-mcp` inhibe la capacidad**: no se pregunta nada, `installBrowser` queda en `false` y
    `--with-playwright` se ignora con aviso (el MCP es el consumidor de la capacidad).
- **El perfil `test` ya no existe (0.44.0, breaking)**: `--profile` falla con exit 1 y mensaje que
  apunta a `/cleto-test`; `profiles/test/` (agents, commands, templates), `scaffoldTestspec`, el
  overlay de tester/reviewer y los comandos `cleto-test-*` se eliminaron. La migración no es
  destructiva: `.ancletorc` con `profile: "test"` se normaliza a `general` con aviso.
- **Skill `cleto-test` tool-agnostic**: detecta la herramienta declarada (`.ancletorc.playwright`,
  `PRODUCT.md ## Project Commands`, `package.json`/configs) y no inventa comandos ni frameworks.
  Playwright es un adapter soportado (usa su MCP cuando está habilitado); Selenium, Cypress u otra
  herramienta declarada son igual de válidos. Fases: `plan`, `generate`, `heal`, `coverage`.
- **Política de planificación E2E**: `propose`/`spec-writer` agregan tareas de test E2E a
  `tasks.md` solo si (1) hay herramienta de test declarada, (2) el change afecta comportamiento
  web visible y (3) la app es arrancable con un comando declarado; si no, registran
  `E2E no viable: <motivo>`. La política vive en `templates/AGENTS.md` → `LOCKED: test-automation`
  y se lee desde `skills/ancleto-propose/SKILL.md`, `agents/spec-writer.md`,
  `commands/cleto-apply.md` y `commands/cleto-verify.md`.
- **Matriz de ciclo de vida (0.43.1)**: para los 8 hosts declarados, `init`, `install`, `update`,
  `upgrade` e `import --repair` (sin bundle) deben respetar el destino nativo por asset, la
  cobertura soportada, el destino MCP del host, la idempotencia/no destrucción y la preservación de
  `EXTENSIBLE`. `import --repair` sin bundle no reescribe assets ni templates.

### Discovery, tests y specs

- **Un pack**: la generación del seed usa un único pack Repomix comprimido; `--check` no crea
  packs ni se corre un pack sin comprimir antes ni un segundo `--compress`.
- **Frescura extraída (0.45.0)**: la lógica pura (`isMaterialFile`, `MATERIAL_FILE_RES`, `areaOf`,
  `isStructuralArea`, `computeImpact`, `affectedDocsFor` y normalización del `package.json` raíz)
  vive en `src/core/discovery-freshness.js`; el comando en `src/cli/commands/discovery.js`.
  `isStructuralArea` trata un área raíz como estructural solo si `isMaterialFile(area)` y los
  directorios raíz como estructurales salvo un set explícito que incluye `docs`.
- **Gate del seed**: `discovery --check --gate` sale no-cero ante `MISSING` o `STALE` con
  `impact: material`; `--gate --allow-stale` sale 0 y agrega `acknowledged: true` al JSON cuando
  habría bloqueado. Sin `--gate` el exit sigue siendo advisory 0.
- **Bootstrap de spec canónica**: sólo un delta `ADDED`-only con al menos un requirement puede
  crear la spec de una capability nueva; `MODIFIED`/`REMOVED`/`RENAMED`, delta vacío o malformado
  sobre capability ausente falla cerrado. La plantilla es determinística (`# Spec:<capability>`,
  `## Purpose` `TBD`, `## Requirements`) y la segunda corrida es no-op (`changed:false`).
- **Impacto**: el estado compara hashes por área; el bump de `version` de `package.json` se
  neutraliza con un centinela para no contar como cambio de contenido. `CHANGELOG.md` sí es un
  área raíz observable. `.ancletorc` también aparece como área raíz aunque sea local/gitignored.
- **Eliminación de un área raíz es impacto material**: quitar `profiles/` produce
  `materialReasons: ["area raiz eliminada: profiles"]` y fuerza regeneración completa.
- **Rutas efímeras**: `.ancleto/**` y `.discovery-map.json` no participan de la frescura; el
  propio `outputDir` del seed se omite del walk.
- **Fail-closed en tests**: si el manifiesto `test/affected-tests.json` no cubre el universo o hay
  imports irresolubles, `complete` es `false` y el consumidor corre la suite completa declarada.
- **Grafo conservador**: un argumento no literal en `import()`/`require()` se reporta como
  `unresolved`; no se adivina. Los no relativos cuentan como externos (`externalCount`).
- **Selección de la matriz de hosts**: `test/affected-tests.json` incluye `test/host-matrix.test.js`
  en el coupling de `src/cli/**` y agrega el trigger `commands/**` + `templates/**`, porque la
  matriz lee esos assets como texto sin importarlos.

## Riesgos, deuda y acoplamiento

| Riesgo | Impacto | Mitigación / evidencia |
| --- | --- | --- |
| `src/cli/index.js` es un monolito de 4.608 líneas | Alto acoplamiento entre instalación, MCP, tiers y diagnósticos | Dueños por módulo en `src/core/**` y `src/cli/commands/{memory,discovery,guard}.js` |
| Guard como gate determinista de prosa | Una regla puede divergir de la spec o de `PRODUCT.md` | Reglas centralizadas en `src/core/guard.js`; specs `guard` y `prompt-contracts`; `ancleto guard --help` |
| Plugin OpenCode fail-open | Un fallo del entry de `ancleto guard` no bloquea la tool | Aviso por `console.warn`; opt-in explícito; el guard CLI sigue disponible por separado |
| Bootstrap de capability nueva | Un delta no-`ADDED` sobre capability ausente podría crear una spec incompleta | Sólo `ADDED`-only con al menos un requirement y sin duplicados; el resto sigue fail-closed y el plan es cero-escritura |
| Superficie instalable duplicada por host | Un cambio en `agents/`/`commands/`/`skills/` afecta a todos los hosts | Adaptador único + matriz offline de hosts + `check` de frontmatter/huérfanos |
| Migraciones de SQLite | Riesgo de pérdida de datos o bloqueo | Migración aditiva guardada, transacciones y `doctor` |
| Refresco manual del catálogo | IDs declarados pueden faltar en el snapshot | Guard de integridad con quinta fuente (`opencode.json`) |
| Dependencias externas opcionales | Repomix/opencode/jev-spec/Playwright pueden faltar | Degradación explícita: `skipped`/`unavailable`/fail-soft, error claro |
| Cambio de orden de recall | Alterar relevancia observable de `searchMemory` | Medición con spike y orden total determinista (`compareRecall`) |
| Modo `unlimited` del working-context | Inyecta todo el corpus de reglas en cada sesión; costo recurrente | Opt-in explícito, reversible; no altera el tope del campo destilado de 5 reglas/1.500 bytes |
| Presupuesto mal configurado | Un valor inválido cae al default sin avisar; un valor muy chico omite reglas no requeridas | Resolución tolerante y determinista; `required` falla cerrado |
| Cambio de configuración del presupuesto | El working-context puede quedar `desactualizado` hasta el próximo refresh | Chequeo de frescura advisory; no hay invalidación automática |
| Endurecimiento del import (0.43.0) | Archivos con `scope` numérico/objeto/vacío que antes importaban ahora se rechazan enteros | Cambio de contrato **intencional**; sin schema ni migración; publicado |
| Descarga del navegador Playwright (~100–300 MB) | Costo de red/tiempo en `install`/`init` | Opt-in explícito, `ANCLETO_SKIP_PLAYWRIGHT_INSTALL`, fail-soft que no aborta |
| MCP `@playwright/mcp@latest` sin pin | Deriva de versión del MCP | Consistente con el MCP de Azure; pin futuro anotado |
| **Ruptura de CLI en 0.44.0** | Proyectos que invocaban `--profile test` fallan con exit 1 | Mensaje que apunta a `/cleto-test`; migración de `.ancletorc` no destructiva; documentado como breaking en `CHANGELOG.md` |
| **Deriva spec ↔ código tras eliminar `profiles/`** | `agent-model-tiers` declaraba `profiles/*/agents/*.md` como fuente de IDs, pero el collector ya no lee `profiles/` | **Resuelto en 0.44.0**: la spec se alineó al collector (`agents/*.md` + `opencode.json`) |
| 0.44.0 publicada (workflow verificado) | El tarball puede tardar en propagar por el CDN de npm | PRs #34/#35 mergeados; tag `v0.44.0` → `468e542`; run de `publish.yml` `success`; publicación actual con OIDC desde 0.44.1 |
| Matriz de hosts como verificación principal del ruteo | No prueba hosts reales, binarios de host ni red | Es una matriz de contrato de archivos/MCP; límites en `unknowns.md` |
| Secretos en configuración | Fuga en docs o bundles | Nombrar variable/archivo y omitir valor; rechazo en memoria |
| Dependencia de `version` en `package.json` | Un bump no debe invalidar el seed | Centinela byte-preserving en `hashSources` |

## Decisiones recientes relevantes (0.41.x–0.46.x)

- **0.46.0 — README + seed alineados (2026-12-23)**: `README.md` y `README.es.md` muestran la
  versión `0.46.0`, documentan `ancleto specs merge` y el bootstrap `ADDED`-only, corrigen la regla
  `no-delete` en la tabla del guard y completan `--branch` en la lista de flags; el seed se
  regenera a `0.46.0` con pack de 693 fuentes (~1.329.584 tokens) y `seed-map.json` actualizado.
- **0.46.0 — `specs-merge-bootstrap-canonical` (2026-12-23)**: `ancleto specs merge` crea la spec
  canónica de una capability nueva sólo con delta `ADDED`-only; `MODIFIED`/`REMOVED`/`RENAMED` o
  vacío sobre capability ausente sigue fail-closed. Sincronizados `spec-sync` y `prompt-contracts`;
  tests en `test/specs-merge.test.js`; `specs check` 26/0; suite completa verde en la sesión.
- **0.45.1 — README bilingüe**: `README.md` en inglés y `README.es.md` en español (PR #46); patch
  para publicar el README en npm. Sin cambios de runtime.
- **0.45.0 — Olas 0–2 (MINOR)**: baseline eval read-only (`scripts/eval-baseline.mjs`), extracción
  de `discovery`/`memory` a `src/cli/commands/`, guards C2 semánticos, drift de mirrors en `check`,
  orquestador slim con skills on-demand (`skills/ancleto-orchestrator-*`), working-context
  compacto, `memory search`/`memory record` y `ancleto guard` + plugin OpenCode opt-in. Changes
  archivados: `ola1-discovery-extract-recalibrate`, `memory-extract-compact-context`,
  `ola1-guards-c2-mirrors-check`, `ancleto-guard-cli-opencode-pilot`,
  `slim-orchestrator-on-demand-skills` (todos 2026-12-15/16). PRs #39–#44.
- **0.44.1 — Trusted Publishing OIDC**: `.github/workflows/publish.yml` publica con `id-token:
  write` y sin credenciales de npm de larga vida ni `registry-url`; guard
  `test/publish-workflow.test.js`; change `2026-12-14-npm-trusted-publishing-oidc`.
- **0.45.0 — guard determinístico y plugin**: 5 reglas puras en `src/core/guard.js`, comando
  `src/cli/commands/guard.js` con `--json` y exit codes; `--change`, `--command`, `--branch`,
  `--files`, `--allowed`, `--delete`, `--check`, `--bypass`, `--product`, `--lang`; plugin
  `plugins/opencode/ancleto-guard.js` con hook `tool.execute.before`, fail-open y sin instalación
  por defecto. Specs canónicas `guard` y `opencode-guard-plugin`.
- **0.45.0 — discovery extraído y frescura recalibrada**: lógica pura movida a
  `src/core/discovery-freshness.js`, comando a `src/cli/commands/discovery.js`; `isStructuralArea`
  y flags `--gate`/`--allow-stale`; `discovery --check` sigue reportando `seedMapPresent` y
  `affectedDocs`.
- **0.45.0 — memoria compacta y CLI de memoria**: `memory` movido a
  `src/cli/commands/memory.js`; working-context compacto (críticas en prosa + índice `- [key]`);
  `memory search` read-only y `memory record` con `source: cli:record`; MCP compatible.
- **0.44.0 — eliminar el perfil `test` (breaking)**: se borran `--profile`, `profiles/test/`,
  `scaffoldTestspec`, el overlay de tester/reviewer y los comandos `cleto-test-*`; `cleto-test`
  queda como único camino de automatización de tests. `.ancletorc` con `profile: "test"` se
  normaliza a `general` con aviso; `--profile` falla con exit 1 y mensaje que apunta a
  `/cleto-test`; `--no-mcp` ya no habilita Playwright. Se elimina la spec `test-profile` y se
  retiran referencias al perfil de `agent-model-tiers`, `skill-frontmatter-adapters` y
  `project-portability`; el guard de contenido (`test/content-guards.test.js`) dejó de exigir la
  spec `test-profile` (PR #35). Decisión promovida: `remove-test-profile-complete`. Change
  archivado en `aspec/changes/archive/2026-11-30-remove-test-profile/`. Release **publicada**:
  `v0.44.0` → `468e542`, PRs #34 y #35 mergeados; run `publish.yml` `success`
  (`+ @ancleto/spec@0.44.0`) y GitHub Release creada; el tarball de npm puede tardar en propagar.
- **0.44.0 — capacidad Playwright + skill `cleto-test`**: la automatización se separa en tres
  capas: (1) capacidad Playwright opcional por proyecto (`playwright: {enabled,browser}` en
  `.ancletorc`, MCP por `npx`, binario fail-soft), (2) política tool-agnostic en
  `LOCKED: test-automation` de `templates/AGENTS.md`, y (3) skill `cleto-test` con fases
  `plan`/`generate`/`heal`/`coverage`. Decisiones promovidas:
  `test-automation-skill-not-profile`, `playwright-capability-independent`,
  `playwright-mcp-npx-no-project-deps`, `test-viability-policy`. Specs canónicas `playwright` y
  `test-automation`. Change archivado en
  `aspec/changes/archive/2026-11-30-test-automation-skill/`.
- **0.43.2 — PATCH de cierre**: sin cambios de runtime, comandos ni flags. Cierra el backlog
  (CH-09c/CH-09d evaluados el 2026-11-21 y no disparados: drift=0; 957 refs / ~230 ms),
  regenera el technical seed y hace housekeeping. Publicada y verificada: tag anotado `v0.43.2` →
  `27a57cf`, npm `latest`, tarball HTTP 200; ramas niveladas en `ae17910`. Es la última release con
  publicación comprobada; `0.44.0` publicada con workflow verificado (propagación de npm puede demorar).
- **0.43.1 — matriz de hosts offline (CH-10)**: se agrega `test/host-matrix.test.js` con una
  matriz determinista de 8 hosts × `init`/`install`/`update`/`upgrade`/`import --repair` sin
  bundle, sin host real, sin binarios de host y sin red. Change archivado en
  `aspec/changes/archive/2026-11-21-ch-10-host-matrix-hardening/`; requirement `ADDED` promovido a
  `aspec/specs/agent-install-routing/spec.md`.
- **CH-00 baseline (2026-11-20/21)**: `docs/baseline/CH-00-2026-11-20.md` captura un baseline
  read-only de conformidad y métricas antes de las optimizaciones de hosts; no modifica runtime.
- **0.43.0 — `scope` string en el import**: el validador compartido rechaza `scope` no-string o
  vacío, elimina la coerción de SQLite (afinidad TEXT) y hace coincidir la predicción del dry-run
  con el efecto real. Change archivado en
  `aspec/changes/archive/2026-11-20-memory-import-scope-string/`; deltas promovidos a
  `aspec/specs/memory-ops/spec.md` y `aspec/specs/memory-engine/spec.md`.
- **0.42.0 — presupuesto configurable**: default **4000 tokens** (16.000 chars), precedencia
  env → `.ancletorc` → default; `0`/`"unlimited"` desactivan el tope (`Infinity`); `required`
  sigue fail-closed. Change archivado en
  `aspec/changes/archive/2026-11-20-memory-working-context-budget/`.
- **0.41.0**: el recall de `searchMemory` pasa a **BM25-first**. Medido con spike sobre 53 rules,
  37 queries y 98 pares: nDCG@5 0.656 → 0.843 y MRR@5 0.633 → 0.923. Change archivado en
  `aspec/changes/archive/2026-11-20-memory-recall-bm25-first/`.
- **Compatibilidad declarada**: ningún cambio de 0.40.x–0.44.0 toca schema, PRAGMAs persistentes
  ni `ruleVersion`; un binario `0.40.x`/`0.41.x`/`0.42.x` lee el mismo estado persistido. El
  breaking de 0.44.0 es **de superficie de CLI**, no de persistencia.
