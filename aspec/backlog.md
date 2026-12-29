# Backlog — @ancleto/spec

> Follow-ups que todavía no son un change aspec. Un change activo en `aspec/changes/` es la unidad de ejecución; este archivo lista lo que falta decidir/arrancar.
> Última actualización: 2026-12-29 (change `isolate-projects-registry-tmpdir` **completado y archivado**, release `0.51.1` preparada; ver `## Change archivado — isolate-projects-registry-tmpdir (2026-12-29, release 0.51.1 preparada)`). Antes, mismo día (change `casd-telemetry-model-tiers` **completado y archivado**, release `0.51.0` preparada; ver `## Change archivado — casd-telemetry-model-tiers (2026-12-29, release 0.51.0 preparada)`). Antes, mismo día (change `dag-parallelism-fast-lane` **completado y archivado**, release `0.50.0` preparada; ver `## Change archivado — dag-parallelism-fast-lane (2026-12-29, release 0.50.0 preparada)`). Antes, mismo día (change `contract-slim-json-returns` **completado y archivado**, release `0.49.0` preparada; ver `## Change archivado — contract-slim-json-returns (2026-12-29, release 0.49.0 preparada)`). Antes, 2026-12-29 (change `deterministic-control-plane-state-archive` **implementado, release `0.48.0` preparada, mirrors regenerados**, archivo pendiente; ver `## Change implementado — deterministic-control-plane-state-archive (2026-12-29, release 0.48.0 preparada)`). Antes, 2026-12-23 (change `specs-merge-bootstrap-canonical` **implementado, sincronizado y archivado**, release `0.46.0` bumpeada, seed regenerado; ver `## Change archivado — specs-merge-bootstrap-canonical (2026-12-23)`). Antes, 2026-12-16 (Ola 2 **completa** — Bloque 2 `ancleto guard` + piloto opt-in OpenCode cerrado en rama `feat/ola2-guard-cli-opencode-pilot`, ver `## Ola 2 Bloque 2` al final). Antes, 2026-12-15 (Ola 1 **completa** — Bloque 3 (`guards C2` + contenido de mirrors en `check`) **cerrado en rama `feat/ola1-guards-c2-mirrors-check`**, base `origin/main` `d251532`, sin push ni release: change `ola1-guards-c2-mirrors-check` implementado en commit `21a983c` con migración de 51 guards `C2` de `test/content-guards.test.js` a asserts semánticos/de contrato/anclas estables, validación de contenido de mirrors `.opencode/` (`agents`/`commands`/`skills`) en `ancleto check` con aviso advisory `ancleto upgrade` sin cambiar exit code, test nuevo `test/cli-check-mirrors.test.js` + coupling en `test/affected-tests.json`, deltas `cli-diagnostics` y `prompt-contracts` sincronizados en `aspec/specs/`, `@reviewer` APPROVE, baseline T4 read-only exit 0 en `C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola1-guards/baseline-t4-guards.{json,md}`, seed `STALE`/`impact: minor` no regenerado; con este bloque **Ola 1 (Bloques 1, 2 y 3) queda completa**; detalle al final). Antes, 2026-12-15 (Ola 1 Bloque 2 (`memory` + `working-context`) **cerrada en rama `feat/ola1-memory-compact-context`**, base `origin/main` `976fa95`, sin push ni release (Marley hará push/PR/merge): change `memory-extract-compact-context` implementado y archivado en `aspec/changes/archive/2026-12-15-memory-extract-compact-context/`; commits `e7f30a2` (implementación + artifacts), `875e844` (tests modularidad + amendment), `2e4febe` (fix `memory search` preview + deltas), `98ea871` (archive + sync specs); extracción Strangler Fig del bloque `memory` a `src/cli/commands/memory.js` con 0 deps, tests movidos a `test/cli-memory.test.js` + `test/affected-tests.json`, `buildWorkingContext` compacto (7 críticas en prosa fail-closed, resto índice `- [key]`, overflow literal sólo extremo), CLI `memory search` (`preview`/`--expand`/`--keys`/`--required`/`--json`, read-only) y `memory record` (`source: "cli:record"`, refs fail-closed), MCP 3 tools intacto; `src/cli/index.js` 5,490→4,519 líneas (-971, -17.69%), `test/cli.test.js` 8,449→7,540 líneas (-909, -10.76%); suite 1615 tests/1610 pass/0 fail/5 skipped, lint y `specs check` verdes, `@reviewer` APPROVE; seed `STALE`/`impact: material` (11 affectedDocs) no regenerado; detalle al final). Antes, 2026-12-15 (Ola 0 **completada en rama `chore/ola0-baseline-hygiene`**, base `origin/main` `7f56727`, sin push ni release: baseline eval-driven read-only `scripts/eval-baseline.mjs` + `test/eval-baseline.test.js`, fix docs de working-context en `README.md` y `optimizacion-de-tokens.md`, `AGENTS.md` sincronizado por `upgrade`, mirrors/versión `0.44.1` saneados; suite 1569/1564 pass/5 skipped/0 fail, lint y `specs check` verdes; review APPROVE; Olas 1–2 pendientes; detalle al final). Antes, 2026-12-14 (change `npm-trusted-publishing-oidc` **cerrado en rama, sin release**: publicación CI migrada a npm Trusted Publishing (OIDC) en `.github/workflows/publish.yml` + docs alineadas + guard `test/publish-workflow.test.js`; commits `4f0ed46` y `b97670e`; pendiente configurar Trusted Publisher en npmjs.com y confirmar el handshake OIDC en el próximo tag `v*`; seed `STALE`/material, regeneración no ejecutada). Antes, 2026-11-30 (change `test-automation-skill` **implementado y archivado** en `aspec/changes/archive/2026-11-30-test-automation-skill/`: Playwright como capacidad independiente (`--with-playwright`/`--no-playwright`/`--playwright-browser`, `.ancletorc.playwright`, MCP `npx -y @playwright/mcp@latest --browser <b>`, binario fail-soft) + skill tool-agnostic `cleto-test` + política `LOCKED: test-automation` en `AGENTS.md` + deprecación del perfil `test`; merge de 3 capabilities (24 specs canónicos), 4 decisiones promovidas, seed regenerado a `READY` real; `npm test` 1539 pass / 0 fail / 4 skipped; release **0.44.0** publicada (tag `v0.44.0` → `468e542`, run `publish.yml` `46546319133` `success`, GitHub Release creada; propagación de npm puede demorar); PRs #34 y #35 mergeados. Antes, 2026-11-21 (release PATCH **0.43.2 publicada y verificada**: tag anotado `v0.43.2` → `27a57cf` (merge de `development` a `main`); npm `@ancleto/spec@0.43.2` `latest`, `gitHead` `27a57cf`, tarball HTTP 200; incluye la evaluación de CH-09c/CH-09d sin disparador, la regeneración del technical seed, el cierre de #6 y el descarte de MEM-05g/CH-09e; ramas `development` y `main` niveladas en `ae17910`; el tag local huérfano `v0.43.1` se eliminó, nunca se había pusheado. Antes, 2026-11-21 (change `ch-10-host-matrix-hardening` **implementado y archivado** en `aspec/changes/archive/2026-11-21-ch-10-host-matrix-hardening/`: matriz offline de 8 hosts × `init`/`install`/`update`/`upgrade`/`import --repair` sin bundle, requirement `ADDED` en `agent-install-routing` («Matriz de hosts y operaciones de ciclo de vida», 11 scenarios), selección de tests por `src/cli/**`, `commands/**` y `templates/**`; commits `d96ad1a`, `1214a60`, `300eeaf`, `298655e`, `0ca8db7`; release PATCH **0.43.1** por convención del repo (test + spec, sin cambio de runtime); seed `STALE`/`impact: minor` anotado, no regenerado; detalle en `## Relación con 0.43.1`). Antes, 2026-11-20 (release MINOR 0.43.0 **publicada y verificada**: tag anotado `v0.43.0` → `9a7220c7c4ab770d9fe7c503fd9b07dfc7e9ede8`, run `publish.yml` 44827344442 `success` (línea `+ @ancleto/spec@0.43.0`), npm `@ancleto/spec@0.43.0` `latest` con gitHead `9a7220c...` y tarball HTTP 200; bump 0.42.0 → 0.43.0 en `package.json` + `package-lock.json`, CHANGELOG y este backlog; change `memory-import-scope-string` **implementado y archivado** en `aspec/changes/archive/2026-11-20-memory-import-scope-string/`; `memory import` rechaza `scope` no-string/no vacío con `entry[i].scope invalido` en el validador compartido (`importNodes` + `classifyImport`), con paridad dry-run/write y pre-validación del write del CLI; **cambio de contrato intencional**, sin schema, deltas `memory-ops` + `memory-engine`; detalle abajo). Antes, 2026-11-20 (release MINOR 0.42.0 **publicada y verificada**: tag anotado `v0.42.0` → `c6319c8a61212dbb5091b4789cce5326a6681cd2` (merge de `main`), run `publish.yml` 44808502480 `success` (línea `+ @ancleto/spec@0.42.0`), npm `@ancleto/spec@0.42.0` `latest` con gitHead `c6319c8...` y tarball HTTP 200; change `memory-working-context-budget` **implementado y archivado** en `aspec/changes/archive/2026-11-20-memory-working-context-budget/`; presupuesto del working-context configurable con default 4000 tokens/16.000 chars, `memory.maxTokens` en `.ancletorc` + env `ANCLETO_WORKING_CONTEXT_TOKENS`, `0`/`"unlimited"` sin tope, `required`/criticalKeys fail-closed, sin schema; deltas `memory-engine` + `prompt-contracts`; detalle abajo). Antes, 2026-11-20 (housekeeping doc-only: T30 marcado refutado/NO-OP, #18 cerrado 0.27.0–0.28.0 reconciliado, JEV/Lucas parkeado). Antes, 2026-11-20 (release MINOR 0.41.0 **publicada y verificada**: tag anotado `v0.41.0` → `5c171bced3d6a635578bb34a669d85430d126cb6` (merge de `development` en `main`), run `publish.yml` 44781865327 `success`, npm `@ancleto/spec@0.41.0` `latest` con gitHead coincidente y tarball HTTP 200; detalle abajo). Antes, 2026-11-20 (seguimiento abierto — **presupuesto del working-context (MEM-05)**: ítem pendiente de decisión de producto, sin change abierto; detalle abajo). Antes, 2026-11-20 (change `memory-recall-bm25-first` — Fase 0 reducida de MEM-05: **implementado y archivado** en `aspec/changes/archive/2026-11-20-memory-recall-bm25-first/`; detalle abajo). Antes, 2026-11-19 (release PATCH 0.40.1 **publicada y verificada**: tag anotado `v0.40.1` → `e6072b2d9a3887e856bb782f4888e524e3dc5aa2`, run `publish.yml` 44653513569 `success`, npm `@ancleto/spec@0.40.1` `latest` con gitHead coincidente; detalle abajo). Antes, mismo día: change `model-catalog-guard-opencode-json`: **implementado y archivado** en `aspec/changes/archive/2026-11-19-model-catalog-guard-opencode-json/`; quinta fuente `opencode.json` en el guard de IDs + collector único `src/core/model-declarations.js` compartido con `refresh --write`; commits 4e62d92 (impl), a2721e4 (tests + delta), 9e61dda (archive); `npm test` 1497 → 0 fail, lint 0. Antes, mismo día: juez `jev-spec-advisory-judge`: **implementado y archivado** en `aspec/changes/archive/2026-11-17-jev-spec-advisory-judge/`; commits b6cc91c (impl: `ancleto judge`, `src/core/judge.js`), 7d91c0f (aviso de egreso antes del spawn + docs), d9d8742 (tests offline + delta), 55d6765 (merge del delta a `aspec/specs/cli-diagnostics/spec.md` + archive); requirement `Juez externo advisory opcional` agregado a `cli-diagnostics` (11 requirements, 0 deletions); 10 decisiones promovidas a memoria del repo (scope project); tests `test/judge.test.js` 26/26, suite completa 1483 tests 0 fail, lint OK, `format` not-configured, `typecheck` n/a; valor NO medido empíricamente — pendientes AUC con cuenta real y release 0.40.0). Antes, mismo día: follow-up `memory gc --dry-run` **cerrado y archivado**: change `memory-gc-dry-run-readonly` archivado en `aspec/changes/archive/2026-11-17-memory-gc-dry-run-readonly/`; conformidad sin delta (`specs merge` changed:false; `specs check` 22/0); commits f91eeed (impl), 87fc013 (frontera de error + sonda compartida), 0c3ef28 (tests + bookkeeping), e11956b (archive); `memory gc --dry-run` abre read-only (no muta, no crea `.ancleto/`), degrada no-db/uninitialized -> 0, ilegible -> 1 y conserva el fallback legacy `created_at`; release PATCH 0.39.1 **publicada y verificada** (merge `6168965`; tag anotado `v0.39.1` -> `6168965`; publish run `44113826461` completed/success; npm `@ancleto/spec@0.39.1` latest, gitHead `6168965`, tarball HTTP 200); ver `## Cierre de deuda - memory gc --dry-run read-only (2026-11-17, PATCH 0.39.1 publicada y verificada)` y `## Relación con 0.39.1`) — Antes, 2026-11-16 (superficies de lectura de memoria estrictamente read-only sobre base sin esquema: change memory-readonly-surfaces archivado; context/export ya no migran una base de 0 bytes; list/merge --dry-run/repair refs degradan sin stack; export sin esquema sale 1; doctor sobre base ilegible sin stack; garantia sha256+sqlite_master; 0.39.0 publicada y verificada (tag v0.39.0 -> merge 918534c; publish run 43995807583 success; npm 0.39.0 latest, gitHead 918534c, tarball 200)) — Antes, 2026-11-16 (CH-01/T27 **cerrado y archivado**: memoria de producto tras clone/worktree con DB vacía — `ancleto memory status` read-only/advisory declara `expected`/`gap`/`recovery` y rompe el silencio; `memory doctor` ya no crashea con base sin esquema; la mitad «reindex desde proposals» sigue refutada; 0.38.0 **publicada y verificada** — release MINOR: tag anotado `v0.38.0` → merge `ab751cc`; publish run `43889435565` (success); npm `0.38.0` (`latest`, gitHead `ab751cc`) y tarball HTTP 200 (238493 bytes); canary del workflow 404 en sus 3 intentos por propagación de CDN (no bloqueante, esperado); ver `## Cierre de deuda — CH-01/T27 memoria de producto tras clone/worktree (2026-11-16, 0.38.0 publicada y verificada)` y `## Relación con 0.38.0`). Antes, 2026-11-16 (CH-09b **cerrado y archivado**: auto-reparación de refs con `memory repair refs` — dry-run por defecto, selección fail-closed, allowlist del motivo `inexistente`, gate de criticidad reusado y rollback probado; 0.37.0 publicada en npm; ver `## Cierre de deuda — CH-09b auto-reparación de refs`). Antes, 2026-11-15 (CH-09a **cerrado y archivado**: puerta de criticidad en `memory consolidate --apply` y `memory merge` con `criticalAffected`, `--force-critical`, rechazo atómico exit `2` y fuente en `.ancletorc` → `memory.criticalKeys`; CH-09e **diferido sin consumidor**; **publicado en 0.36.0** — tag anotado `v0.36.0` → `2fe4f4e`, publish run `43776309490` (success), npm `latest` 0.36.0 (gitHead `2fe4f4e`); ver `## Cierre de deuda — CH-09a puerta de criticidad` y `## Relación con 0.36.0`). Antes, 2026-11-15 (cierre de MEM-05c/d/e y CH-09f/g: GC por instantes con `julianday` — defecto de frontera de segundo corregido —, limitación de plan y `status='deleted'` documentados, `memory curate` bajo un snapshot único de lectura y gramática de refs con fuente única; M-1 «integridad del motor de memoria» cerrado; sin versión, tag ni run todavía; propuesta `jev-spec-advisory-judge` agregada para review — juez semántico opcional JEV, **sin implementar**, ver "Propuestas en revisión"; evaluación del proposal JEV registrada: no se implementa ahora, reservado para Lucas). Antes, 2026-11-13 (0.34.0: CH-08/MEM-06 entregó su única pieza sound — `memory import --dry-run [--json]` con clasificación read-only por memory_key (nuevo/identico/divergente/tombstone) y acción predicha (insert/supersede/skip) compartiendo una única función de decisión con el import real; reindex desde proposals y gate fail-closed refutados con evidencia; 0.33.1: memory doctor --rebuild usa el helper de transacción (deuda de 0.33.0 cerrada); CH-04 cerrado en 0.33.0: serialización de escritores de `.ancleto/memory.db` con retry acotado, error `MEMORY_DB_BUSY` y oráculo offline; el mutex de SQLite ya existía y la premisa "sin mutex ejecutable" quedó refutada en parte; 0.32.0: selección de tests por affected-set con plan `ancleto affected --tests`, manifiesto cerrado y consumidor fail-closed; 0.31.0: set crítico de working-context por `memory.criticalKeys`; 0.30.1: caché del RegExp del matcher de config.exclude).

## Prioridad de ejecución

1. **NO-OP en 0.24.0 — ya implementado y archivado (`2026-11-06-fix-repair-mcp-noop`); el predicate `error || normalized || fixed.length>0` está en `src/cli/index.js` y los tests cubren bytes/mtime.** ~~**0.20.1 — `fix(cli)`**: guard de escritura en `repairProjectMcp` (`fixed` vacío + sin error → no tocar bytes). Bug contra contrato vigente; test de bytes/mtime; sin delta de spec. Change propuesto: `fix-repair-mcp-noop`.~~ *(histórico)*
2. **0.21.0 — `feat(cli)`**: **cerrado en 0.23.0** por `portability-legacy-bundle-advisory` (mitad bundle legacy sin intención MCP). La mitad `.opencode/*` histórico quedó **refutada**: `check` ya imprime `✔ .opencode/agents` en un install sano y el dir faltante ya falla con exit 1.
3. **Reingeniería P0**: PR-5 cerrado (`p0-pr5-archive-conformity`); MEM-01 **ejecutado el 2026-11-21** como runbook con aprobación explícita (snapshot VACUUM INTO + restore probado, `consolidate --dry-run` vacío —cluster 4→1 ya resuelto—, contradicción de permisos ya no inyectada sin vía merge por tipos incompatibles, 1 bitácora activa `session-failure-report-closure` movida de `project` a `task`, `working-context.md` regenerado, `doctor` ok; `gc` fuera de alcance no ejecutado). PR-4 ya está cumplido.
4. **Reingeniería P1**: CH-00 baseline (runbook, prerrequisito; medido en `docs/baseline/CH-00-2026-11-20.md`) → CH-06a merge determinístico de delta specs **cerrado en 0.22.0** (`ch-06a-specs-merge-deterministic`) → CH-06b selección de tests por affected-set **cerrado en 0.32.0** → CH-07 A/B de prefijos/caché/modelos: **trigger definido el 2026-11-21** en change archivado `ch-07-trigger-workload-metricas-host` (`proposal.md` + `tasks.md`, sin delta por ser gate read-only); veredicto actual **NO-GO** (sin workload etiquetado, sin wall-time, sin semántica de cache validada, sin métricas de host).
5. **Reingeniería P2 colaboración**: CH-08/MEM-06 (slice `memory import --dry-run` cerrado en 0.34.0; reindex y gate fail-closed refutados con evidencia) → T25 `formatVersion` (**refutado en 0.23.0**) → T27/CH-01 (**cerrado en 0.38.0**; reindex refutado) → T20 (idempotencia) **cerrado en 0.23.0** → T30 (V1/V2, refutado/NO-OP) → CH-10 (matriz de hosts) **cerrado en 0.43.1** (test + spec, sin runtime).
6. **Reingeniería P2 motor/host restante**: #4 (exclusión mutua de escritores) **cerrado en 0.33.0** (`ch-04-memory-writer-serialization`), #6 (tope de verificación / orden archive→merge) **cerrado el 2026-11-21 como cubierto/refutado** (detalle en «Relación con 0.23.0», ítem F), #18 (cerrado 0.27.0–0.28.0).
7. **Deuda declarada**: MEM-05c–e **cerrados el 2026-11-15** (05d corregido; 05c limitación de plan documentada; 05e estado reservado documentado), MEM-05f cerrado, MEM-05g **descartado por decisión del owner el 2026-11-21**, CH-09a **cerrado y archivado el 2026-11-15** (puerta de criticidad; publicado en 0.36.0), CH-09b **cerrado y archivado el 2026-11-16** (auto-reparación de refs; 0.37.0 publicada en npm), CH-09c–d **evaluados el 2026-11-21: no disparados** (drift=0; 957 refs / ~230 ms; ver medición), permanecen como triggers de reapertura, CH-09e **descartado por decisión del owner el 2026-11-21**, CH-09f/g **cerrados el 2026-11-15**, CH-09h refutado.

> Nota: el paso 2 (0.21.0) quedó **cerrado en 0.23.0** por `portability-legacy-bundle-advisory`; su mitad `.opencode/*` fue refutada. La nota histórica de diferirlo ya no aplica.

## Change archivado — isolate-projects-registry-tmpdir (2026-12-29, release 0.51.1 preparada)

- **Hecho:** change `isolate-projects-registry-tmpdir` archivado en `aspec/changes/archive/2026-12-29-isolate-projects-registry-tmpdir/` (rama `fix/isolate-projects-registry-tmpdir`, commits `ef0e71c` (implementación) + `a98e9c0` (fix review CRITICAL)): guard de auto-registro en `src/core/projects-registry.js` + `src/cli/index.js` que omite rutas bajo `os.tmpdir()` salvo `ANCLETO_PROJECTS_FILE` explícito o `projects scan` explícito, y aislamiento por defecto de `ANCLETO_PROJECTS_FILE` temporal en `test/support/cli.js` + call sites migrados. Delta sincronizado en `aspec/specs/cli-diagnostics/spec.md` con 2 requirements nuevos (`Auto-registro de proyectos omite rutas bajo os.tmpdir() sin override explícito`, `Tests CLI aíslan el registro real de proyectos`). Tests nuevos `test/projects-registry.test.js` y `test/cli-projects-registry.test.js`; validación verde (1897 tests, 0 fail, 5 skipped preexistentes; lint/specs check/check/pack OK) y registro real intacto; `@reviewer` APPROVE. Seed pendiente de chequeo.
- **Descartado:** filtrar sólo en `projects prune`; bloquear todo registro bajo `os.tmpdir()` incluso con override/scan; depender sólo del guard para proteger el registro real en tests; tests E2E (no viable: CLI Node/ESM sin app web arrancable).
- **Pendiente:** bump `0.51.1` en `package.json`/`package-lock.json`, mirrors, commit final y push/PR/tag/publicación a cargo de Damián; chequeo de frescura del seed; `aspec/changes/ancleto-vscode-extension/` y JEV no se tocaron.

## Change archivado — casd-telemetry-model-tiers (2026-12-29, release 0.51.0 preparada)

- **Hecho:** Plan 10x change 5/5 (final) completado y archivado en `aspec/changes/archive/2026-12-29-casd-telemetry-model-tiers/`: (R1) `windowsHide: true` en todos los call sites `spawn`/`spawnSync`/`execFile`/`execFileSync` de `plugins/opencode/ancleto-guard.js`, `src/**`, `scripts/**` y `test/support/**` (módulos puros sin `node:child_process`); (R2) `ancleto telemetry [--since 90d] [--db <path>] [--prune-days 30] [--json]` en `src/core/telemetry.js` (nuevo, sin `child_process`) + `src/cli/commands/telemetry.js` + registro en CLI: copia temporal read-only (`readOnly` + `query_only` + `busy_timeout=5000`, incluye `-wal`/`-shm`, `--db` también copiado, temporal limpiado en `finally`) de `opencode.db` y de `.ancleto/memory.db`, detección de esquema v2/legacy fail-closed, métricas por proyecto/change (sesiones root/hijas, turnos assistant, tool calls, tokens input/cacheRead/output/reasoning, costo USD, duración p50/p90, cache hit), minería read-only de memoria (activos/superseded, candidatos de poda por `--prune-days`, `memory.status` `ok|not-configured|error` con exit 1 en error real) y bloque `casd.baselineComparable` comparable con `scripts/eval-baseline.mjs` (cacheWrite/succeeded/failed/unfinished derivados); (R3) `src/core/tier-routing.js` (nuevo, puro, sin duplicar `TIERS`/`TIER_CHAINS`) + campo aditivo `routing` (tier 0..3 y modelos resueltos best-effort en `risk --json`, `models: null` en `state next --json`) en `ancleto risk --json` y `ancleto state next --json` sin romper contratos existentes ni la latencia <50 ms; (R4) allowlist `ancleto telemetry*` en `agents/{coder,tester,documenter}.md` (rechazada en `technical-discovery`), content guards y `test/affected-tests.json`; specs canónicas nuevas `telemetry`, `tier-routing`, `windows-subprocess-hide` y `agent-command-allowlists` modificada; tests nuevos `test/telemetry.test.js`, `test/cli-telemetry.test.js`, `test/tier-routing.test.js`, `test/windows-hide.test.js` + helper `test/support/telemetry-fixture.js`, tests actualizados `cli-risk`, `cli-state`, `content-guards`, `model-catalog`. Commits `467d6fe` (implementación), `0dd6505` (tests + fix scenario tier-routing), `8c67576` (fix round de review: copia temporal de `memory.db`, derivación CASD, dedupe `windowsHide`), más commit final de release `0.51.0` + archive. Validaciones verdes: `npm run lint`, `npm test` (1870 tests, 1865 pass, 5 skipped, 0 fail), `specs check` (36 scanned), `check`, `npm pack --dry-run`, `eval-baseline`; format check `not-configured`. Review APPROVE tras ronda de fix (CRITICAL `GUARANTEE NOT SUSTAINED` resuelto: lectura WAL por copia temporal, sin sidecars junto a la fuente). 6 decisiones aprobadas promovidas a memoria (`telemetry-allowlist-role-scoped`, `telemetry-owner-module`, `telemetry-copy-to-temp-readonly`, `tier-routing-pure-module`, `additive-routing-exposure`, `windows-hide-all-subprocesses`). Seed `STALE`/`impact: minor` anotado, no regenerado (`--allow-stale`).
- **Descartado:** abrir `opencode.db` o `.ancleto/memory.db` directamente read-only (SQLite WAL materializa `-wal`/`-shm` junto a la fuente); copiar sólo el archivo principal sin WAL/SHM; tests E2E (no viable: CLI Node/ESM sin app web arrancable ni herramienta E2E declarada); regenerar el seed (deriva minor).
- **Pendiente:** push/PR/merge/tag `v0.51.0` y `npm publish` a cargo de Damián/Marley (agentes no hacen push ni publish); `docs/technical-discovery/**` + `.discovery-map.json` tienen un refresh de seed preexistente sin commitear (ajeno a este change, quedó fuera del commit); los changes activos `aspec/changes/ancleto-vscode-extension/` y JEV no se tocaron.

## Change archivado — dag-parallelism-fast-lane (2026-12-29, release 0.50.0 preparada)

- **Hecho:** Plan 10x change 4/5 `dag-parallelism-fast-lane` completado y archivado en `aspec/changes/archive/2026-12-29-dag-parallelism-fast-lane/`: `parallelActions` aditivo en `ancleto state next --json` (DAG `@coder` ∥ `@tester` ∥ seed check read-only y `@reviewer` incremental por checkpoint), resolvedor compartido de citas `spec:<capability>#<requirement>` (`src/core/spec-citations.js`, consumido por archive y conformity), fast-lane determinista `ancleto conformity` (validación fail-closed y `proposal.md` + `.state.json` atómicos), scorer determinista `ancleto risk` (incluye rutas untracked; docs/typo `low` colapsa Path B y `medium`/`high` escalan a Path A), fix de guard por ejecutable real (`isClosingOperation`/`inferCommandAction`, ignora argumentos de `orca`/otros y mensajes de commit/tag), allowlists `ancleto conformity*`/`ancleto risk*` en `@coder`/`@tester`/`@documenter` y documentación del contrato en orchestrator/playbook/workflow/triage. Commits de implementación `ec9cf59`, `036105f`, `fea9cc7`, `fcf459b`; tests y release `0.50.0` en esta rama. Validaciones verdes (detalle en CHANGELOG y ledger de la sesión).
- **Descartado:** regenerar el seed técnico en este change (sigue `STALE`/`impact: material`), tocar JEV/`ancleto-vscode-extension/`/`aspec/changes/ancleto-vscode-extension/`, o publicar artefactos desde agentes.
- **Pendiente:** siguiente paso, publicar `0.50.0` (push/PR/tag `v0.50.0` y npm `@ancleto/spec@0.50.0` a cargo de Damián); el seed técnico `STALE`/`impact: material` se archivó con `--allow-stale` (regeneración pendiente de aprobación explícita); mirrors `.opencode/**` regenerados con `ancleto upgrade` y `.ancletorc` actualizado (ignorado por git).

## Change archivado — contract-slim-json-returns (2026-12-29, release 0.49.0 preparada)

- **Hecho:** change 3/5 `contract-slim-json-returns` completado y archivado en `aspec/changes/archive/2026-12-29-contract-slim-json-returns/`: contrato de prompt con fuente única (machine-env canónico en `agents/orchestrator.md`, punteros de 1 línea, directiva de lectura de `AGENTS.md` en una línea, definición única de conformidad, 16 comandos skill-backed recortados), nueve `skills/ancleto-orchestrator-*` consolidados en `skills/ancleto-orchestrator-playbook/SKILL.md`, contrato de retorno JSON de subagentes + sobre de delegación estructurado, techo de lectura en prosa reemplazado por `ancleto pack --budget`, guards de contenido actualizados con asserts respaldados por mutación, delta mergeado en `aspec/specs/prompt-contracts/spec.md` (36 → 41 requirements), release `0.49.0` preparada (`package.json`, 2 campos raíz de `package-lock.json`, `CHANGELOG.md`); rama `feat/contract-dedup-slim-json-returns`, commits `b15c4c7`, `4a80eff`, `0d84b3b`, `c7ff9dc`, `1b0381e`. Medido: sobre de arranque 57,501 B (~13.4K tok) → 34,161 B (~8.0K tok), −40 %; Q = 0.90, ΔQ = 0; `agents/orchestrator.md` 23,838 → 24,479 B. Validaciones verdes.
- **Descartado:** el objetivo original de ~4.5–6K tokens — el usuario aprobó la Opción A (aceptar ~8.0K como nueva línea base); se rechazó una segunda pasada de recorte sobre `agents/*.md`. Además: los mirrors huérfanos `.opencode/skills/ancleto-orchestrator-*` se podaron a mano porque `ancleto upgrade` no poda skills borradas (candidato a bug para reportar); `commands/cleto-transplant.md` queda fuera de la regla de boilerplate por decisión explícita.
- **Queda pendiente:** `git push` / PR / tag / `npm publish` (Damián); seed técnico `STALE` con `impact: material` (`overview.md`, `decisions.md`, `units/_map.md`, `units/cli-install.md` todavía describen las nueve skills `ancleto-orchestrator-*` y "31 skills" vs 23) — regeneración requiere aprobación explícita del usuario; change activo preexistente no relacionado `aspec/changes/ancleto-vscode-extension/` intacto (Continue/Archive/Discard pendiente de decisión de Damián); `ancleto upgrade` no poda mirrors de skills borradas en `.opencode/skills/`.

## Change implementado — deterministic-control-plane-state-archive (2026-12-29, release 0.48.0 preparada)

- **Hecho:** control plane determinista (`ancleto state`/`state next`/`state transition`, `.state.json` atómico sin timestamps), `ancleto verify --ledger` (`validation-ledger.json`), `ancleto archive <slug>` (merge de specs + candidatos de `proposal.md ## Decisiones` + move a `archive/`), sección `STATE` en `ancleto pack`, allowlists de comandos por agente y `seed-stale-material` acotado a release/archive o `--gate`; commits `30d45f4`, `6a345d6`, `56b65bc`, `8bb31da` en rama `feat/deterministic-control-plane-state-archive`; release `0.48.0` bumpeada (`package.json`, 2 campos raíz de `package-lock.json`, `CHANGELOG.md`); mirrors `.opencode/` regenerados con `ancleto upgrade` (10 `model:` iguales a `agents/*.md`, `ancleto check` sin drift); `specs check` 27/27.
- **Pendiente:** `node src/cli/index.js archive deterministic-control-plane-state-archive --approve --allow-stale --json` + commit del archive (tramo siguiente); push/PR/tag/`npm publish` por Damián; el `verify --ledger` real sobre este repo parsea también la línea CLI de `PRODUCT.md ## Project Commands` y ejecuta comandos como `install` (abre notepad y cuelga) — decisión pendiente: acotar `declaredValidationCommands` a claves de validación (lint/tests/format/typecheck) o sanear el formato de `PRODUCT.md`; seed `STALE` (no regenerado).
- **Descartado:** nada nuevo; sin cambios de contrato fuera de los deltas del change.

## Change archivado — specs-merge-bootstrap-canonical (2026-12-23)

- **Hecho:** `ancleto specs merge` ahora crea `aspec/specs/<capability>/spec.md` cuando la capability no tiene spec canónica y su delta es exclusivamente `ADDED` con al menos un requirement, con plantilla determinística (`# Spec: <capability>`, `## Purpose` en `TBD`, `## Requirements`); `--dry-run` y la atomicidad del plan se conservan. Archivos: `src/core/specs-merge.js` (`createCanonicalSpecText`), `src/cli/index.js`, `test/specs-merge.test.js`, deltas `spec-sync` y `prompt-contracts` sincronizados, textos alineados en `skills/ancleto-archive/SKILL.md`, `skills/ancleto-bulk-archive/SKILL.md`, `skills/ancleto-sync-specs/SKILL.md` y `agents/documenter.md`. `npm run lint` verde; `npm test` 1681 pass / 0 fail / 4 skipped; `specs check` 26/0. Archivado en `aspec/changes/archive/2026-12-23-specs-merge-bootstrap-canonical/`; 0 decisiones promovidas (`Estado: propuesto`, sin candidatos aprobados). Seed `STALE`/`impact: material` (área nueva `plugins`) **regenerado el 2026-12-23**: `discovery --check` queda `READY`/`impact: none`, 11 documentos y `seed-map.json` en `docs/technical-discovery/`.
- **Descartado:** comando separado `specs init`/`specs bootstrap` y creación manual de la spec; creación para deltas con `MODIFIED`/`REMOVED`/`RENAMED` o vacíos (sigue fail-closed con `canonical spec not found`).
- **Pendiente:** release `0.46.0` preparada (bump `package.json` + `package-lock.json` + `CHANGELOG.md`; tag/publish al pushear `v0.46.0`) y registrar el pendiente de backfill para capabilities existentes sin spec canónica si aparece.

## Change archivado — implementado, pendiente medición de valor y release

### `jev-spec-advisory-judge` — juez semántico opcional (JEV), 2026-11-15 — Lucas / parkeado (no tocar)

Artefactos archivados en `aspec/changes/archive/2026-11-17-jev-spec-advisory-judge/` (`proposal.md`,
`design.md`, `tasks.md` y delta de `cli-diagnostics`). **Estado: implementado y archivado (2026-11-17);
commits b6cc91c (impl: `ancleto judge`, `src/core/judge.js`), 7d91c0f (aviso de egreso antes del spawn
+ docs), d9d8742 (tests offline + delta), 55d6765 (merge del delta a
`aspec/specs/cli-diagnostics/spec.md` + archive); requirement `Juez externo advisory opcional`
agregado a `cli-diagnostics` (11 requirements, 0 deletions); 10 decisiones promovidas a memoria del
repo (scope project); `test/judge.test.js` 26/26, suite completa 1483 tests 0 fail, lint OK (`format`
not-configured, `typecheck` n/a).** Default off y advisory; el valor no está medido empíricamente.

- **Qué propone:** un adaptador opcional y advisory a `jev-spec` (Jev de TypeSafe) para que cualquier
  repo que use ancleto pueda correr preguntas `noul`/`choice`/`score` por requirement y obtener
  probabilidades calibradas en 70–400 ms, en lugar de depender sólo del juicio del agente en
  `/cleto-verify` (`skills/ancleto-verify/SKILL.md:37` es búsqueda de keywords).
- **Cómo:** binario externo pinneado resuelto por `PATH`/`npx` (mismo patrón que Repomix,
  `src/cli/index.js:2598-2617`); `ancleto judge` read-only; `judge.enabled` en `.ancletorc` default
  `false`; exit `0` pass/skip · `1` assertion fallida · `2` setup roto; `--require` para CI. Sin red
  en `src/` y sin dependencias de runtime.
- **Dónde NO:** archive/conformidad (`aspec/specs/prompt-contracts/spec.md:1222-1228` prohíbe un
  segundo gate y presentar la relevancia como prueba mecánica), `ancleto check`, y deltas de changes
  activos en v1 (sus rutas se mueven al archivar).
- **Medición de valor (pendiente — Lucas / parkeado, no tocar):** NO medida empíricamente (sin cuenta TypeSafe). Criterio falsable
  documentado: AUC ≥ 0.75 sobre 5 correctos vs 5 saboteados + 2 refactors + 1 caso donde el keyword
  search falla. Sin esa corrida no se habilita `--require` en CI.
- **Decisiones resueltas (2026-11-17):** subcomando `ancleto judge` (sin `/cleto-*` ni
  `verify --judge`); `judge.enabled` default false e `init` no lo habilita; pin exacto
  `jev-spec@0.4.1`; delta `ADDED` de `cli-diagnostics` (una capability nueva no es archivable por el
  flujo); v1 sólo specs canónicas y sin argumentos de usuario al binario; cuenta paga aceptada sólo
  como opt-in advisory, con criterio falsable en `design.md` §10 y hoy no medible.
- **Pendiente (Lucas / parkeado, no tocar):** sólo (a) la medición AUC con cuenta real y (b) la release MINOR 0.40.0 (0.40.0 ya publicado) (nuevo
  subcomando + superficie de skills); `--require` queda fuera del CI de este repo hasta medir el valor.

#### Evaluación (2026-11-15) — histórica, superada por la implementación (2026-11-17)

**Veredicto:** propuesta bien acotada y respetuosa de los contratos vigentes, pero es una
**decisión de producto** (cuenta paga de un tercero, el código sale de la máquina, OSS de un solo
mantenedor). **No se implementa en esta etapa.** Queda reservada para que la tome Lucas cuando la
trabaje.

**Fortalezas:** no toca `check`, no gatea el archive (`prompt-contracts:1226-1228`), no mete red en
`src/` (verificado: sin `fetch(`), no agrega dependencias de runtime; tiene criterio de abandono
explícito (spike de 5 pasos), tests offline con mock y degrada a `skipped`.

**A corregir antes de aprobar:**

- **Premisa falsa:** el proposal dice "este repositorio no tiene `.ancletorc`". En el working tree
  sí existe (`azure`, `discovery`, `memory`, `version: 0.28.0`). Si la intención era "no está
  versionado", corregir el texto; la lectura tolerante sigue siendo válida. **Resuelto:** el encabezado
  de `proposal.md` declara que el repo sí tiene `.ancletorc` y por qué la lectura tolerante sigue siendo
  necesaria.
- **`jev-spec.config.ts` se ejecuta** (también en `--dry-run`): riesgo en CI / PRs de forks.
- **Sin redacción de secretos:** `codePaths` puede incluir `.env`; las exclusiones quedan a cargo
  del usuario.
- **Specs en español vs modelo English-first:** medir, no asumir.
- **Costo/latencia** (70–400 ms, ~$0.042/M tokens) son del propio `jev-spec`, no doc oficial de
  TypeSafe: verificar con una corrida real.
- **`## Decisiones` no canónico** (`**memory_key:**` sin bullet, `Estado: propuesto`): al pasar a
  change, el gate de promoción exige la forma canónica (bullets, `Estado: aprobado`). **Resuelto:** las
  decisiones usan bullets canónicos con `Estado: aprobado`.
- **Superficie de producto:** subcomando `judge` + capability `spec-judge` + tocar
  `skills/ancleto-verify`/`ancleto-apply`/`ancleto-workflow` ⇒ MINOR + `ancleto upgrade`. **Resuelto:**
  el delta es `ADDED` de `cli-diagnostics` y no se toca `commands/`.

**Decisiones abiertas:** ninguna — las seis se resolvieron el 2026-11-17 (ver `Decisiones resueltas`
arriba): nombre del comando, default de `enabled`, pin del tool, capability, alcance v1 y cuenta paga
como opt-in advisory.

**Pendiente real (Lucas / parkeado, no tocar):** sólo el criterio de valor (AUC ≥ 0.75 sobre `cli-diagnostics` con 5 rubrics en
inglés + 2 probes que fallen contra código roto), bloqueado porque no hay cuenta `TYPESAFE_AI_API_KEY`,
y el release 0.40.0 (0.40.0 ya publicado). Sólo con verdes se habilita `--require`; si el spike da rojo, se archiva como
refutada.

> **Actualización 0.22.1 (2026-11-06):** se cerró la deuda residual de CH-06a (ítems 1–4) y se documentó el ítem 5 como exclusión explícita; también quedó fijado el orden archive → merge. CH-06b sigue **diferido** (proyección de tests incompleta, sin consumidor probado) y CH-07 sigue **bloqueado por CH-00**.

## Portabilidad / bundle (post-0.20.0)

| Ítem | Estado | Destino | Evidencia |
|---|---|---|---|
| `repairProjectMcp` no reescribe un destino sano | NO-OP (ya implementado y archivado) | 0.20.1 `fix-repair-mcp-noop` | `src/cli/index.js` (`repairProjectMcp`); `aspec/specs/project-portability/spec.md` (entradas sanas no se reescriben) |
| `.opencode/*` histórico en `installedPaths` | descartado (premisa refutada) | — | `check` ya imprime `✔ .opencode/agents` en install sano; dir faltante ya da `✖ ... (directorio faltante)` con exit 1; contradice `import-installed-paths-union-not-copy` |
| Bundle legacy sin intención MCP host-aware | cerrado en 0.23.0 | `portability-legacy-bundle-advisory` | `importCmd` emite un advisory no bloqueante cuando `manifest.mcp === undefined`; `mcp: []` sigue silencioso |
| Consumo runtime de `copilot-mcp.json` | limitación aceptada | documentar | `HOST_MCP_TARGETS`; `docs/technical-discovery/unknowns.md` |
| Working-context omite reglas por tamaño | aceptado / por diseño | curaduría de memoria (aparte) | renderer de working-context |
| Extensión VS Code | diferido | no tocar | `aspec/changes/ancleto-vscode-extension/` |

## Reingeniería memoria-first

Fuente detallada: `docs/BACKLOG_REINGENIERIA_MEMORIA_FIRST.md` + `docs/PLAN_REINGENIERIA_FRAMEWORK_V2_MEMORIA_FIRST.md`. **Esos documentos están desactualizados**; el estado verificado abajo es el vigente al 2026-11-05.

### Estado verificado

Método: 29 ítems de nivel plan/backlog; las sub-deudas `CH-09a–h` y `MEM-05c–g` se anotan, no se cuentan.

- **Global:** 15/29 verificado (51,7%), 1 parcial (3,4%), 13 pendiente (44,8%).
- **Eje memoria (sin CH-12/13/14):** 12/26 = 46,2%.
- **Por fase:** P0 4/6 (66,7%); P1 6/8 (75%); P2 eje memoria 2/11 (18,2%); CH-00 0/1.

### Correcciones al plan/backlog

- **B5** figura abierto pero está implementado/archivado (`2026-10-05-memory-actor-provenance`).
- **MEM-05** y **CH-09** figuran sin ✅ pero están implementados/archivados.
- El plan dice "ninguna modificación aplicada" pero 0.20.0 ya contiene P0/P1 mayormente implementados.
- El backlog se declara "planificado, sin implementar" pero el contenedor y ≥10 tramos están archivados.
- El backlog declara lint `eslint src/ test/`; `package.json` ya incluye `scripts/`.
- El plan no incluye PR-4b; el backlog §4.5b y el archive `2026-10-30-backfill-archived-design-decisions` sí existen.
- **Pendiente de housekeeping:** reconciliar `docs/PLAN_...` y `docs/BACKLOG_...` con este estado verificado.

### Qué falta (por prioridad)

- **P0:** PR-5 cerrado (`p0-pr5-archive-conformity`); MEM-01 **ejecutado el 2026-11-21** como runbook con aprobación explícita (ver «Prioridad de ejecución» punto 3).
- **P1:** CH-00 baseline como runbook; CH-06a cerrado en 0.22.0 (`ch-06a-specs-merge-deterministic`, capability `spec-sync`); CH-06b (selección de tests por affected-set) **cerrado en 0.32.0** (`ch-06b-affected-test-selection`): `ancleto affected --tests` devuelve `tests.complete/reasons/selected/excluded` sobre el universo `test/*.test.js`, con manifiesto cerrado `test/affected-tests.json` (`always`+`couplings`) y consumidor `npm run test:affected` que cae a la suite completa declarada cuando `complete:false`; sin `--tests` el JSON de `affected` queda byte-idéntico. CH-07 A/B sigue bloqueado por CH-00.
- **P1 · MEM-05 (resuelto en 0.31.0) — presupuesto del working-context:** `memory.criticalKeys` en
  `.ancletorc` cura un set crítico (7 claves), inyectado primero y nunca desplazado por una regla no
  crítica; se preserva el llenado determinístico existente (scope → anclaje → created_at →
  memory_key). Fallo explícito con `memory_key`: `ancleto memory context` sale != 0 y no sobrescribe
  el archivo; lifecycle (`init`/`install`/`upgrade`) y el caller MCP del on-write advierten sin
  bloque degradado; `memory merge`/`consolidate --apply` salen != 0. `<ContextOverflowWarning>`
  intacto (texto, conteo, tope +N, una Recall). Tests: 883 targeted / 1300 full, 0 fail; lint limpio;
  DB real no mutada. Change archivado en
  `aspec/changes/archive/2026-11-12-mem-05-working-context-critical-set/`.
  **MEM-05f cerrado en 0.23.0** (`template-legacy-eol-preservation`): `reconcileLegacyBlocks` preserva el EOL por línea y el estado de newline final. **MEM-05g descartado por decisión del owner el 2026-11-21**: inalcanzable — 0 code fences dentro de todo bloque `LOCKED` de `templates/`, `profiles/test/templates/` y `AGENTS.md`/`PRODUCT.md` raíz; sólo input artesanal dispararía el cierre temprano y no aporta valor al flujo diario.
- **P2 colaboración:** CH-08/MEM-06 entregó en 0.34.0 el dry-run clasificado; el reindex desde proposals y el gate fail-closed quedaron refutados con evidencia. `import --dry-run` por key, `--on-conflict`, `formatVersion`, tombstones, reindex desde proposals (T25, T27, T10/T26/M08/M10). **T25 (`formatVersion`) refutado en 0.23.0**: los exports viejos ya importan sin pérdida, `importNodes` ignora claves extra y exige `Array.isArray`, y ningún consumidor lee una versión; se reabre cuando CH-08 defina el lector. **T27/CH-01 cerrado en 0.38.0** por la mitad viva (`ancleto memory status`); el reindex sigue refutado.
- **P2 · superficies de lectura read-only (cerrado en 0.39.0):** el change `memory-readonly-surfaces` está archivado: `context`/`export` ya no migran una base de 0 bytes, `list`/`merge --dry-run`/`repair refs` degradan sin stack y `export` sin esquema sale 1 (mapa de exit en `## Cierre de deuda — superficies de lectura de memoria estrictamente read-only`). Follow-up `memory gc --dry-run` **cerrado y archivado el 2026-11-17** (`memory-gc-dry-run-readonly`): abre read-only (no muta, no crea `.ancleto/`), degrada no-db/uninitialized -> 0, ilegible -> 1 y conserva el fallback legacy `created_at`; ver `## Cierre de deuda - memory gc --dry-run read-only (2026-11-17, PATCH 0.39.1 publicada y verificada)`.
- **P2 motor/host:** T20 idempotencia **cerrado en 0.23.0** (`memory-record-idempotency`); #4 exclusión mutua de escritores **cerrado en 0.33.0** (`ch-04-memory-writer-serialization`); T30 V1/V2 refutado/NO-OP; CH-10 matriz de hosts **cerrado en 0.43.1** (test + spec, sin runtime; ver `## Relación con 0.43.1`); #18 cerrado 0.27.0–0.28.0.
- **Pendiente real al 2026-11-21:** CH-09c–d evaluados el 2026-11-21 y no disparados (drift=0; 957 refs / ~230 ms), quedando como triggers de reapertura; no quedan diferidos: MEM-05g y CH-09e quedaron **descartados por decisión del owner el 2026-11-21** (CH-09h refutado).
- **P2 · M-1 «integridad del motor de memoria»: CERRADO el 2026-11-15** con los cinco sub-ítems MEM-05c/d/e y CH-09f/g. Sin afirmar todavía versión, tag ni run: eso corresponde a la fase de release. Detalle y evidencia en `## Cierre de deuda M-1 — integridad del motor de memoria (2026-11-15, sin release)`.
- **Deuda:** MEM-05c–e y CH-09f/g cerrados el 2026-11-15 (ver `## Cierre de deuda M-1`); CH-09a cerrado el 2026-11-15 (publicado en 0.36.0; ver `## Cierre de deuda — CH-09a puerta de criticidad`); MEM-05f cerrado en 0.23.0; MEM-05g **descartado por decisión del owner el 2026-11-21**; CH-09b cerrado el 2026-11-16 (auto-reparación de refs; 0.37.0 publicada en npm; ver `## Cierre de deuda — CH-09b auto-reparación de refs`); CH-09c–d evaluados el 2026-11-21 y no disparados (drift=0; 957 refs / ~230 ms; ver medición), quedan como triggers de reapertura; CH-09e **descartado por decisión del owner el 2026-11-21** (sin consumidor real); CH-09h refutado.

### Deuda residual de CH-06a — cerrada en 0.22.1

- **(1) Contenedor `--change archive`** — corregido: el resolver de path falla cerrado por identidad de path, exit 2, cero escrituras; aplica también a `--dry-run`.
- **(2) Preámbulo H1** — corregido: regla estructural (como máximo un H1, con cualquier título; un segundo H1 o contenido suelto antes de la primera sección falla cerrado). Se preservan las formas legacy de delta archivadas y se actualizó `spec-sync`.
- **(3) Espaciado ADDED** — corregido: exactamente una línea en blanco antes del siguiente `## `; sin blanco extra al final del archivo.
- **(4) `## RENAMED Requirements` vacío** — test agregado; no-op confirmado.
- **(5) Fase de escritura no transaccional** — documentada como exclusión explícita en `spec-sync`; la atomicidad de plan se mantiene y no se implementó atomicidad multi-archivo.

## Relación con 0.20.0

`2026-11-05-host-neutral-bundle` es una línea independiente de portabilidad (export/import/MCP), no un tramo memoria-first. Su equivalente en el eje memoria (colaboración/continuidad) es CH-08/MEM-06, aún pendiente.

## Relación con 0.22.0

0.22.0 cierra CH-06a: `ancleto specs merge --change <slug> [--dry-run] [--json]`, merge estructural idempotente por título exacto, fail-closed con cero escrituras y atomicidad de plan; nueva capability canónica `spec-sync`. No cambia `specs check`, `mergeLocked`, el affected-set ni los contratos de memoria/seed.

## Relación con 0.22.1

0.22.1 contiene dos changes, `specs-merge-hardening` y `archive-order-correctness`, sin comandos ni flags nuevos. Se sincronizaron las specs canónicas `spec-sync` y `memory-ops`. El orden de archivo queda fijado en: merge → preflight read-only → promover `## Decisiones` aprobadas → mover → commit, a través de `agents/orchestrator.md`, `agents/documenter.md`, `skills/ancleto-archive`, `skills/ancleto-bulk-archive` y `skills/ancleto-onboard`; los content guards fijan ese orden.

**Descartado / diferido en 0.22.1 (sigue pendiente, no hecho):**

- **CH-06b `--tests`** (proyección de tests por affected-set): descartado — no puede ser un contrato completo de selección de tests y no tiene consumidor probado. Sigue diferido.
- **CH-00 baseline**: runbook, no publicable; sigue pendiente.
- **CH-07** (A/B de prefijos/caché/modelos): bloqueado por CH-00.
- **CH-08/MEM-06, MEM-05 y el P2 motor/host restante** (#6, #18 (histórico; cerrado 0.27.0–0.28.0), T20, T30 (refutado/NO-OP), CH-10, T25/T27): siguen pendientes/diferidos; #4 quedó **cerrado en 0.33.0** (`ch-04-memory-writer-serialization`).
- **Extensión VS Code**: sin cambios en esta release; sigue diferida.

## Relación con 0.22.2

0.22.2 contiene un único change, `test-oracles-hardening`: un **change de conformidad, sin delta**. No agrega comandos, flags ni comportamiento; fija con tests lo que ya estaba implementado.

- **T1 — `specs merge --dry-run --json`:** idempotencia y cero escrituras (dos corridas byte-idénticas; caso `--change archive` con exit 2 repetido).
- **T2 — clasificación de imports dinámicos del affected-set:** `import('node:sqlite')` externo; `import('node:sqlite', { with })` e `import(x)` → `unresolved`; relativo irresoluble → `unresolved`; relativo resoluble → arista.
- **T3 — invariante negativa de suites spawn-only:** un test que spawnea el CLI no entra al affected-set, con control positivo `externalCount === 1`.
- **Archivos:** `test/specs-merge.test.js` (+71/−1 BOM), `test/affected-set.test.js` (+128). Suite: 1142 total / 1137 pass / 0 fail / 5 skips preexistentes (win32). `npm run lint` passed; format `not-configured`; typecheck n/a.
- **Versiones y verificaciones:** tag anotado `v0.22.2` @ `aef671bf8e55310789a39c955e99604d75007af6`; main == origin/main == tag; run de publish `42299926378` success con `+ @ancleto/spec@0.22.2`; npm version/dist-tag/gitHead OK y tarball HTTP 200.
- **Archivo:** `aspec/changes/archive/2026-11-06-test-oracles-hardening/`.
- **Decisiones promovidas a memoria:** `affected-set-dynamic-classification-already-conformant`, `affected-set-projection-deferred-structural`.
- **Seed:** regenerado `READY / impact none`; 13 archivos actualizados, incluidas 22 ocurrencias de versión de estado actual (`0.22.1`→`0.22.2`) y conteos 832→834 / 822→824.
- **Memoria:** 648 refs / 202 nodos activos / 0 sin resolver; 39 reglas project, 8 renderizadas, 31 omitidas.

**Descartado / diferido en 0.22.2 (sigue pendiente, no hecho):**

- **A — CH-06b proyección `--tests`:** diferido por **segunda vez**, ahora por razón estructural: `test/cli.test.js` spawnea el CLI (sin arista de import) y los content guards leen markdown no indexado; declararla "no contrato completo" no la vuelve segura. Se reabre sólo con consumidor probado + contrato que nombre las suites excluidas.
- **B — clasificación `import('node:sqlite')`:** **NO-OP** — ya estaba implementado (`staticCallSpecifier` acepta literal puro; los no relativos suman `externalCount`). Reproducido: `import('node:sqlite')` → externo; el reporte real no lo lista en `unresolved` (22 unresolved: 8 `import(<dynamic>)`, 4 `require(<dynamic>)`, 10 relativos). Cierra como "ya conforme", no como trabajo pendiente.
- **C — atomicidad multi-archivo de `specs merge`:** rechazado otra vez — temp+backup+rollback no da atomicidad real entre renames, agrega sidecars fuera del alcance declarado y convertiría una exclusión explícita en garantía no sostenible. La propiedad valiosa es el fail-closed del plan con cero escrituras.
- **D–H:** sin evidencia + no offline-testeable (CH-08/MEM-06 requiere multi-worktree; MEM-05/MEM-01/CH-09a requieren curaduría de DB y aprobación; CH-00/CH-07 no publicables; P2 motor/host y deuda CH-09/MEM-05c–g sin trigger).

## Relación con 0.23.0

0.23.0 contiene tres changes, todos archivados. No agrega comandos ni flags nuevos.

- **`memory-record-idempotency` (T20):** `recordNode` trata la reescritura del mismo `memory_key` con `(type, scope, content, justification)` exactamente iguales como no-op — sin insert, sin supersede, `superseded: 0`, y devuelve los valores persistidos incluido el `created_at` original; cualquier diferencia sigue supersediendo. `createdAt`/`source`/`confidence` quedan fuera de la identidad; orden de validación y forma de retorno sin cambios. Delta en `memory-engine`: `Idempotencia de reescritura idéntica en recordNode`.
- **`portability-legacy-bundle-advisory`:** `import` emite **un** advisory no bloqueante cuando `manifest.mcp === undefined` (bundle previo a la intención MCP host-aware); exit code y salida escrita sin cambios; `mcp: []` sigue silencioso; no-array sigue exit 1. Delta en `project-portability`: `Aviso de bundle legacy sin intención MCP en el import`. Al mergear se normalizó en la canónica un `## ADDED Requirements` filtrado a `## Requirements`.
- **`template-legacy-eol-preservation` (MEM-05f):** `reconcileLegacyBlocks` preserva el EOL original de cada línea sobreviviente al eliminar un run legacy (antes rejuntaba todo el archivo con el EOL dominante: un archivo 2×CRLF/6×LF quedaba todo CRLF) y preserva exactamente el estado de newline final de la entrada; el camino sin remoción sigue byte-idéntico. Delta en `prompt-contracts`: `Preservación del fin de línea por línea al reconciliar bloques legacy`.
- **Validaciones:** suite 1161 total / 1156 pass / 0 fail / 5 skips preexistentes (antes 1142/1137/5/0); `npm run lint` passed; format `not-configured`; typecheck n/a. Review en dos rondas, aprobado; R2 levantó dos hallazgos (borde de newline en EOF y oráculos delgados), ambos cerrados con código/tests.
- **Versiones y verificaciones:** tag anotado `v0.23.0` @ merge commit `ce857ebede4cf8c85161b4082817720f4343bac9`; main == origin/main == tag; run de publish `42352804831` success con `+ @ancleto/spec@0.23.0`; npm version 0.23.0, `dist-tags.latest` 0.23.0, `gitHead` == merge commit; tarball HTTP 200. `ancleto upgrade` corrió limpio sin cambios en la superficie de producto trackeada.
- **Archivos:** `aspec/changes/archive/2026-11-07-memory-record-idempotency/`, `.../2026-11-07-portability-legacy-bundle-advisory/`, `.../2026-11-07-template-legacy-eol-preservation/`.
- **Decisiones promovidas a memoria:** `recordnode-identical-rewrite-is-noop`, `recordnode-identity-excludes-createdat-source-confidence`, `recordnode-identical-noop-suppresses-supersede-only`, `legacy-bundle-missing-mcp-key-advisory-only`, `reconcile-legacy-preserves-per-line-eol`.
- **Seed:** regenerado y alineado `READY / impact none`; 843 archivos / 833 fuentes; `pluginVersion` 0.23.0 en todos los docs.
- **Memoria:** 315 nodos activos / 667 refs / 0 sin resolver; 40 reglas project, 8 renderizadas, 32 omitidas (gap MEM-05 sin cambios).

**Descartado / diferido en 0.23.0 (sigue pendiente, no hecho):**

- **A1 — advisory para `.opencode/*` en `installedPaths`:** **refutado** — `check` ya imprime `✔ .opencode/agents` en un install moderno sano; un advisory dispararía en todo install correcto, y el dir faltante ya da `✖ ... (directorio faltante)` con exit 1. Además contradice la decisión `import-installed-paths-union-not-copy` (registrar esos paths es historia multi-host correcta). Registrado como decisión descartada `opencode-installed-paths-not-drift`.
- **B / T25 — `formatVersion` en `memory export`:** **refutado** — reproducido: los exports viejos ya importan sin pérdida, `importNodes` ignora claves extra de nodo y exige `Array.isArray` (un envelope lanza), y ningún consumidor lee una versión. Un marcador sin lector es especulativo; se reabre cuando CH-08 defina el lector.
- **MEM-05g / D-g — fences dentro de un bloque `LOCKED`:** **diferido** — inalcanzable: 0 code fences dentro de todo bloque `LOCKED` de `templates/`, `profiles/test/templates/` y `AGENTS.md`/`PRODUCT.md` raíz; sólo input artesanal dispara el cierre temprano. Registrado como decisión descartada `locked-inner-fence-hardening-deferred`.
- **E — CH-09e / CH-09h:** CH-09h **refutado** — el índice parcial `UNIQUE` se crea en el mismo array `MIGRATIONS` que la tabla (`database.js:20-21`) y un insert activo duplicado se rechaza (`UNIQUE constraint failed`), así que dos activas por clave son físicamente imposibles en cualquier DB creada por este código. CH-09e sin consumidor (`consolidate` ya agrupa por `type` + contenido normalizado) y su disparador documentado es "cuando un consumidor necesite desambiguar por tipo".
- **F / #6 — CERRADO el 2026-11-21 como cubierto/refutado.** La mitad de orden ya estaba corregida (merge → preflight read-only → promover → mover → commit) y guardada en cinco archivos canónicos; la formulación vieja "archive→merge" la contradice. Está pineada por `test/content-guards.test.js:2570` (`guardPromotionBeforeMove`, con mutación de inversión) desde el change archivado `aspec/changes/archive/2026-11-06-archive-order-correctness/`. La mitad "tope de verificación" está cubierta en comportamiento: `agents/tester.md:141` limita a un re-run por comando tras la última edición relevante, `agents/tester.md:135` reserva la suite completa para cuando el affected-set no es determinable o hay señal de impacto amplio, y `agents/orchestrator.md:391` con `:84` fijan el presupuesto efectivo de 0 ciclos automáticos y 1 por pedido explícito. Lo que queda es un residuo de prosa sin oráculo de comportamiento: las frases de `agents/orchestrator.md:391` y `agents/tester.md:141` sólo podrían fijarse por presencia, y `aspec/specs/prompt-contracts/spec.md:137-145` prohíbe pinear redacción literal en vez de keywords de comportamiento. No existe tope numérico (ciclos ≤ N) en prompts, specs ni guards: es una decisión de producto, no un defecto. CH-06b ya entregó la selección de tests por affected-set (`ancleto affected --tests`, requirement en `aspec/specs/prompt-contracts/spec.md:1388`).
- **G — CH-10 / T30:** CH-10 necesita una matriz multi-host real (no offline-testeable); la premisa de T30 no coincide con el código (`opencode` es un adapter passthrough que nunca mezcla `bash`/`task` con `shell`/`subagent`).
- **H — CH-08/MEM-06, MEM-05/MEM-01/CH-09a, CH-00/CH-07:** diferimientos previos sin cambios (multi-worktree / curaduría de DB con aprobación / no publicable en npm).

## Relación con 0.24.0

0.24.0 contiene dos changes, ambos archivados. Release minor por cambio observable de modelo.

- **`specs-merge-canonical-guard` (patch-class):** `ancleto specs merge` falla cerrado (exit 2, cero escrituras) cuando la spec canónica contiene un heading de sección de delta (`## ADDED/MODIFIED/REMOVED/RENAMED Requirements`), para los 4 tipos, en fase de plan; el guard aplica sólo a canónicas, nunca a delta specs. Se normalizaron `copilot-support`, `legacy-import` y `test-profile` a `## Requirements`. Delta en `spec-sync`.
- **`agent-model-minimo-migration` (observable):** `TIERS.minimo` y `MINIMO_CHAIN` alineados a `opencode-go/deepseek-v4.1-flash` (cadena de 2: `opencode-go/deepseek-v4.1-flash` → `opencode/deepseek-v4.1-flash-free`), completando el commit `9e45105` que migró `agents/*.md`/`opencode.json` sin actualizar la tabla de tiers (11 tests rojos). Se pluralizó el aviso (`1 agente`/`N agentes`) y se alinearon README/AGENTS. Delta en `agent-model-tiers`.
- **Validaciones:** suite 1173/1168 pass / 0 fail / 5 skips preexistentes; `npm run lint` passed; format `not-configured`; typecheck n/a. Review en dos rondas; R1/R2 sin CRITICAL ni GUARANTEE NOT SUSTAINED.
- **Release:** tag anotado `v0.24.0` @ merge `2d5d82751ff0c44b0fc55d39282bcf5f6742dc42`; main == origin/main == tag; run `42502061685` success con `+ @ancleto/spec@0.24.0`; npm version/dist-tag/gitHead OK y tarball HTTP 200.
- **Seed:** regenerado y alineado `READY / impact none`; 849 archivos / 839 fuentes; `pluginVersion` 0.24.0 en los 11 docs.
- **Memoria:** 322 nodos activos / 687 refs / 0 sin resolver; 42 reglas project, 8 renderizadas, 34 omitidas. Promovidas: `specs-merge-canonical-heading-fail-closed`, `specs-merge-canonical-guard-canonical-scope`, `repair-mcp-noop-already-shipped`, `tier-minimo-opencode-go-alignment`, `agent-model-migration-source-of-truth`.

**Descartado / diferido en 0.24.0 (sigue pendiente, no hecho):**

- **#4 exclusión mutua de escritores:** **cerrado en 0.33.0** (`ch-04-memory-writer-serialization`), archivado el 2026-11-13 en `aspec/changes/archive/2026-11-13-ch-04-memory-writer-serialization/`. La premisa "prosa-only, sin mutex ejecutable" era parcialmente falsa: `journal_mode=WAL`, `foreign_keys=ON`, `busy_timeout=5000` (`src/core/memory/database.js:49-51`) y `BEGIN IMMEDIATE` en los cinco caminos de escritura (`src/core/memory/engine.js`, `recordNode`/`import`/`gc`/`merge`/`consolidate`) ya existían. Se agregó retry acotado sólo de la adquisición del lock (`runImmediateTransaction`: máx. 3 intentos, backoff 200/600 ms, sin jitter) y el error nombrado `MEMORY_DB_BUSY`, más un oráculo offline (`test/memory-writers.test.js` + `test/fixtures/memory-writer-child.mjs`; 10 tests). Evidencia medida: 8 procesos × 25 escrituras sobre copia temporal → 0 errores, exactamente 1 activo por `memory_key`, conteo de superseded exacto, FTS == `memory_nodes`, `quick_check ok`; con un lock retenido 7 s, sin retry fallaba a los 5053 ms con `SQLITE_BUSY` crudo y con retry confirma a ~7,0-7,1 s; suite completa 1338 tests, 0 fallos. Deuda residual **cerrada en 0.33.1**: `memory doctor --rebuild` era un sexto escritor preexistente fuera del helper; ahora reutiliza el helper de transacción compartido (`runImmediateTransaction` con retry acotado), el modo default sigue estrictamente read-only, y se actualizaron la spec y los tests.
- **#18 (histórico; cerrado 0.27.0–0.28.0) seed stale por diseño:** diferido — el release ya regenera el seed post-bump; cambiar `MATERIAL_FILE_RES`/`DEFAULT_IGNORES` invalidaría todos los estados persistidos y no hay spec canónica del detector.
- **T27 reindex desde proposals:** diferido — sin consumidor ni prueba e2e offline; requiere MEM-01. → **CERRADO en 0.38.0** por la mitad viva (`ancleto memory status`); el reindex sigue refutado. Ver `## Cierre de deuda — CH-01/T27 memoria de producto tras clone/worktree (2026-11-16, 0.38.0 publicada y verificada)`.
- **CH-06b `--tests`:** sigue diferido por razón estructural (tercera vez); sin consumidor probado.
- **CH-10 / CH-08-MEM-06 / MEM-05 / MEM-01 / CH-00 / CH-07 / CH-09a–g:** diferimientos previos sin cambios.
- **Item 1 `repairProjectMcp`:** **NO-OP** — ya implementado y archivado en 0.20.1 (`2026-11-06-fix-repair-mcp-noop`); la fila del backlog estaba desactualizada.
- **T30 V1/V2:** **NO-OP** — premisa refutada: el adapter `opencode` es passthrough y no mezcla `bash`/`task` con `shell`/`subagent`.

**Deuda descubierta en 0.24.0:**

- **El flujo de archive no pasa por `mergeSpecText`:** `skills/ancleto-archive` / `ancleto-bulk-archive` aplican deltas editando `aspec/specs/<capability>/spec.md` directamente. El nuevo guard de heading de delta en canónica NO cubre ese camino. Candidato: rutear el sync del archive por `ancleto specs merge` o agregar la validación en la skill.
- **`--help` de subcomandos ejecuta el subcomando:** `upgradeCmd` no tiene handler de ayuda, así que `ancleto upgrade --help` corre el upgrade completo. Candidato: agregar handlers de `--help` a los subcomandos que mutan estado.

→ **Cerrada en 0.25.0** por `archive-sync-via-specs-merge` (routing del archive por `specs merge`) y `cli-subcommand-help-guards` (guards de `--help`). Ver `## Relación con 0.25.0`.

## Relación con 0.25.0

0.25.0 contiene dos changes, ambos archivados. Release minor por cambio observable (`--help`) y por superficie de producto (skills).

- **`archive-sync-via-specs-merge`:** el delta-sync del archive/bulk-archive ahora rutea exclusivamente por `ancleto specs merge --change <slug>` (el guard fail-closed de heading de delta en canónica aplica al camino de archive); exit≠0 aborta el move; sin delta sigue "sin delta"; `ancleto-sync-specs` standalone y documenter Standalone mode quedan fuera y sin cambios. Delta en `prompt-contracts`.
- **`cli-subcommand-help-guards`:** `--help`/`-h` en subcomandos que mutan estado (install, update, upgrade, init, memory, import, export, mcp, specs, specs merge, projects, `list --projects`) imprime uso a stdout, exit 0, cero escrituras; `discovery --help` y la ayuda global no cambian; read-only (`check`/`doctor`/`stats`/plain `list`/`affected`/`specs check`) queda fuera. Delta en `cli-diagnostics`.
- **Validaciones:** 1188 tests / 0 fail / 5 skips preexistentes; `npm run lint` passed; format `not-configured`; typecheck n/a. Review en dos rondas; R1 y R2 cerrados con código+test; GUARANTEE sustained.
- **Release:** tag anotado `v0.25.0` @ merge `bacca2ede06e54bbc640c155d968f0e06f792142` (2 padres); main == tag; run `42528205947` success con `+ @ancleto/spec@0.25.0`; npm version/dist-tag/gitHead (== merge) OK; tarball HTTP 200.
- **Seed:** regenerado `READY / impact none`; `pluginVersion` 0.25.0 en los 11 docs; 845 archivos/fuentes. `seedMapPresent:false` en READY es un quirk pre-existente de `checkDiscovery` (sólo se asigna en el branch STALE), documentado en `unknowns.md` (corregido en 0.26.0 por fix-discovery-seedmap-present).
- **Memoria:** 3 decisiones promovidas (`archive-sync-routes-through-specs-merge`, `archive-sync-canonical-surface-documenter`, `subcommand-help-guard-zero-write`); 325 totales / 218 activas / 701 refs / 0 sin resolver. `projects-guarded-registry-write` quedó `propuesto` (no promovido).

**Descartado / diferido en 0.25.0 (sigue pendiente, no hecho):**

- **#4 exclusión mutua de escritores / #18 (histórico; cerrado 0.27.0–0.28.0) seed stale por diseño / T27 / CH-06b / CH-10 / CH-08-MEM-06 / MEM-05 / MEM-01 / CH-00 / CH-07 / CH-09a–g:** diferimientos previos sin cambios (sin evidencia nueva + no offline-testeable).
- **F — housekeeping de memoria `tier-minimo-*`:** no ejecutado; requiere OK explícito del usuario. El conflicto `tier-minimo-fallback-chain-resolution` (3-chain) vs `tier-minimo-opencode-go-alignment` (2-chain) sigue activo.

## Relación con 0.26.0

0.26.0 contiene un change funcional, archivado. Release patch: corrige un reporte de diagnóstico, sin comandos ni flags nuevos.

- **`fix-discovery-seedmap-present` (funcional, delta ADDED en `cli-diagnostics`):** `ancleto discovery --check` ahora calcula `seedMapPresent` de forma independiente del estado (READY/PARTIAL/MISSING/STALE con `seed-map.json` válido ⇒ `true`); `affectedDocs` sigue STALE-only; `readSeedMap` rechaza `docs` no-objeto-plano (arreglo/null). Antes, en READY siempre reportaba `false` (sólo se asignaba en el branch STALE). Archivado en `aspec/changes/archive/2026-11-08-fix-discovery-seedmap-present/`. Archivos: `src/cli/index.js`, `test/cli.test.js`, `aspec/specs/cli-diagnostics/spec.md`.
- **Validaciones:** 1196 tests / 1191 pass / 5 skips preexistentes / 0 fail; `npm run lint` passed; format `not-configured`; typecheck n/a. Review en dos rondas (R1/R2) sin CRITICAL/MAJOR ni GUARANTEE NOT SUSTAINED.
- **Release:** tag anotado `v0.26.0` @ merge `cd2858e64d94014e57282dbe4b0340a16917fee9` (2 padres `bacca2e` + `2f0e2f1`); `main == origin/main == tag`; run `42547593509` success con `+ @ancleto/spec@0.26.0`; npm `version`/`dist-tags.latest` = 0.26.0, `gitHead` == merge, tarball HTTP 200.
- **Seed:** regenerado `READY / impact none`; `pluginVersion` 0.26.0 en los 11 docs; 848 archivos/fuentes; el quirk `seedMapPresent:false` en READY se eliminó de `docs/technical-discovery/unknowns.md` y se documentó el contrato vigente.
- **Memoria:** 1 decisión promovida (`discovery-seedmap-present-state-independent`); 326 nodos totales / 219 activos / 705 refs / 0 sin resolver; 42 reglas `scope:project`, 8 renderizadas, 34 omitidas (gap MEM-05 sin cambios).

**Descartado / diferido en 0.26.0 (sigue pendiente, no hecho):**

- **A2 #18 (histórico; cerrado 0.27.0–0.28.0) seed stale por diseño:** diferido — sin defecto observado, invalidaría los `.discovery-state.json` persistidos, sin spec canónica del detector. → **cerrado (pieza documental) en 0.26.1**; A2c sigue diferido.
- **A3 #4 exclusión mutua de escritores:** diferido — la spec canónica exige paralelización; prosa-only, sin mutex ejecutable.
- **A4 MEM-05 presupuesto working-context:** diferido — presupuesto/orden congelados en `memory-engine`; depende MEM-01 + CH-09a.
- **A5 CH-06b `--tests`:** diferido — `--tests` no existe; incompletitud estructural (spawn sin arista + content guards markdown).
- **A6 T27 / CH-10 / CH-08-MEM-06 / CH-00 / CH-07 / CH-09a–g:** diferidos — sin evidencia nueva / no offline-testeable.
- **A7 housekeeping de memoria:** NO ejecutado — requiere OK literal del usuario (no otorgado); el conflicto `tier-minimo-fallback-chain-resolution` (3-chain) vs `tier-minimo-opencode-go-alignment` (2-chain) sigue activo.

## Relación con 0.26.1

0.26.1 contiene un change documental/test, archivado. Release patch: fija y pinea el detector de frescura del seed, sin cambio observable ni de runtime.

- **`spec-seed-freshness-detector` (funcional, delta ADDED en `cli-diagnostics`):** documenta el comportamiento VIGENTE de `ancleto discovery --check` (impact `material`/`minor`/`none`, `MATERIAL_FILE_RES`, `DEFAULT_IGNORES`, `areaOf`, `computeImpact`, `materialReasons`, `notes`, `affectedDocs`) como Requirement canónico y lo pinea con 14 tests en `test/cli.test.js`. No se tocó `src/cli/index.js` ni ninguna constante. Archivado en `aspec/changes/archive/2026-11-10-spec-seed-freshness-detector/`. Archivos: `test/cli.test.js`, `aspec/specs/cli-diagnostics/spec.md`.
- **Hecho operativo:** el pack transitorio del seed NO debe guardarse dentro de `.ancleto` (cuenta como área de `sources` y reintroduce `STALE`/`minor`); el pack se copia fuera del repo (tmp) y el seed documental se materializa desde ahí. Seed final `READY`/`impact none`, `seedMapPresent:true`, `pluginVersion 0.26.1` en los 11 docs, 851 fuentes/861 archivos.
- **Validaciones:** 1210 tests / 1205 pass / 5 skips preexistentes / 0 fail; `npm run lint` passed; format `not-configured`; typecheck n/a. Review en dos rondas (R1/R2) aprobado; sin CRITICAL ni `GUARANTEE NOT SUSTAINED`.
- **Release:** tag anotado `v0.26.1` @ merge `dbe84baeab1dc412d81ecf7753086e842e02299e` (2 padres `cd2858e` + `247dba2`); main == tag; run `42849233559` success con `+ @ancleto/spec@0.26.1`; npm version/dist-tag/gitHead OK; tarball HTTP 200.
- **Memoria:** 2 decisiones promovidas (`seed-freshness-detector-documented-in-cli-diagnostics`, `seed-freshness-rule-change-requires-minor`); 328 totales / 221 activas / 711 refs / 0 sin resolver; 42 reglas project, 8 renderizadas, 34 omitidas (gap MEM-05 sin cambios).

**Descartado / diferido en 0.26.1 (sigue pendiente, no hecho):**

- **A2c #18 (histórico; cerrado 0.27.0–0.28.0) (producto: que el bump deje de contar / regeneración al checklist):** diferido — sin decisión de producto; riesgo alto (invalida estados persistidos).
- **A3 #4 exclusión mutua de escritores:** diferido — prosa-only, sin mutex ejecutable; la spec exige paralelización.
- **A4 MEM-05 presupuesto working-context:** diferido — depende de MEM-01 + CH-09a.
- **A5 CH-06b `--tests`:** diferido — estructural (spawn sin arista + content guards markdown).
- **A6 T27 / CH-10 / CH-08-MEM-06 / CH-00 / CH-07 / CH-09a–g:** diferidos — sin evidencia nueva / no offline-testeable.
- **A7 housekeeping de memoria:** NO ejecutado — requiere OK literal; el conflicto `tier-minimo-*` sigue activo.
- **Follow-up de tests (WARNING R2):** `snapshotWithMtime` en `test/cli.test.js` duplica el walker de `projectSnapshot`; consolidar en un helper con opción `mtime` (bajo riesgo, sin cambio de contrato). → **COMPLETADO en 0.26.2** (F1: consolidación de los walkers en `snapshotTree(dir, mode)`).

## Relación con 0.26.2

0.26.2 contiene un change de conformidad, archivado. Release patch **test-only**: no cambia runtime, comandos ni flags.

- **`readonly-helper-and-freshness-pins` (conformidad, sin delta):** cita `spec:cli-diagnostics#Clasificación determinista de frescura del seed en discovery --check`. Archivado en `aspec/changes/archive/2026-11-10-readonly-helper-and-freshness-pins/`.
  - **F1:** los 3 walkers read-only (`projectSnapshot`, `snapshotWithMtime`, `snapshotMtimes`) se consolidaron en un único `snapshotTree(dir, mode)` con guard fail-closed para modo desconocido; shapes de hoja preservadas; invariante discriminante mtime-only (bytes no cambia, mtime sí).
  - **F2:** los pins MISSING/PARTIAL ahora afirman `impact:'none'` + arreglos vacíos (`changedAreas`/`materialReasons`/`notes`/`affectedDocs`); `recommendedAction` NO se pinea (ver pendiente).
  - **F3:** nuevo pin "estado existente sin `hash`" → `STALE`/`material`/`regenerate` + arreglos vacíos (la clave `hash` se OMITE; `seedFixture` convierte null/undefined en hash real).
- **Tests resueltos:** el follow-up "WARNING R2" (bullet de arriba) quedó **COMPLETADO en 0.26.2** con la consolidación de walkers (F1).
- **Release:** tag anotado `v0.26.2` @ merge `e1c0a4fa6f3ca6f5fcfdb513a0abeab11b3515cc`; npm `0.26.2` (latest), tarball servido, `gitHead == e1c0a4f`.
- **Seed:** regenerado a 0.26.2 (853 fuentes/863 archivos); `discovery --check` `READY`/`impact none`; `seedMapPresent:true`.
- **Memoria:** 3 decisiones promovidas: `test-readonly-snapshot-single-walker`, `discovery-freshness-pins-conformity-no-delta`, `readonly-f3-must-omit-hash-key`.

**Descartado / diferido en 0.26.2 (sigue pendiente, no hecho):**

- **A2c #18 (histórico; cerrado 0.27.0–0.28.0) (producto):** diferido — sin la frase literal "APROBADO: A2c producto"; aplicarlo invalidaría todos los `.discovery-state.json` persistidos.
- **A3 #4 exclusión mutua de escritores:** diferido — prosa-only; la spec canónica exige paralelización.
- **A4 / MEM-05 presupuesto working-context:** diferido — requiere curaduría MEM-01 + criticality CH-09a; no offline-testeable.
- **A5 / CH-06b `--tests` por affected-set:** diferido — estructural: spawn sin arista + content guards markdown.
- **A6 T27 / CH-10 / CH-08-MEM-06 / CH-00 / CH-07 / CH-09a–g:** diferidos — sin evidencia nueva.
- **A7 housekeeping de memoria:** NO ejecutado — sin la frase literal "APROBADO: memoria housekeeping"; el conflicto `tier-minimo-*` sigue abierto.
- **D deuda MEM-05c–e / CH-09e–g:** diferida — sin evidencia + offline + sin disparador.

**Pendiente nuevo en 0.26.2 (requiere cambio funcional):**

- **Divergencia spec↔código en `recommendedAction` para MISSING/PARTIAL:** el código devuelve `generate`/`complete` (`src/cli/index.js:2347-2356`) mientras `spec.md:574-575` manda `continue` cuando `impact` es `none`. NO se pineó (sería oráculo no canónico). Resolverlo requiere un change FUNCIONAL con delta MODIFIED + bump minor. No se agregó regla de memoria de cierre para no duplicar este ítem. → **RESUELTO en 0.26.3** (`align-freshness-recommended-action-spec`).

## Relación con 0.26.3

0.26.3 contiene un change archivado. Release patch (spec+test): alinea la spec canónica con el comportamiento ya vigente; sin cambio de runtime, comandos ni flags.

- **`align-freshness-recommended-action-spec` (funcional, delta MODIFIED en `cli-diagnostics`):** la canónica `aspec/specs/cli-diagnostics/spec.md` quedó alineada al código: `MISSING`→`recommendedAction: generate`, `PARTIAL`→`complete`, documentado como excepción a la regla `impact:none`→`continue`; nuevo scenario `MISSING y PARTIAL recomiendan generar o completar`; párrafo de estructura precisado (`changedAreas`/`materialReasons`/`notes`/`affectedDocs` vacíos + `missingDocs`). Tests pinean `generate`/`complete`. Archivado en `aspec/changes/archive/2026-11-10-align-freshness-recommended-action-spec/`. **Resuelve el pendiente de 0.26.2** (divergencia `recommendedAction`).
- **Release:** tag anotado `v0.26.3` @ merge `ce6fad4`; npm `0.26.3` (latest), tarball servido, `gitHead == ce6fad4`.
- **Seed:** regenerado a 0.26.3 (856 fuentes/866 archivos/aspec 296); `discovery --check` `READY`/`impact none`; `seedMapPresent:true`.
- **Memoria:** 2 decisiones promovidas: `freshness-recommended-action-spec-alignment`, `pin-recommended-action-missing-partial`.

**Notas / pendiente en 0.26.3 (no hecho):**

- **Memoria — nodo incompleto:** `discovery-freshness-pins-conformity-no-delta` (promovido en 0.26.2) quedó **incompleto/contradicho** por la evidencia nueva (afirmaba que la conducta de `cli-diagnostics` ya era canónica; el mapeo `recommendedAction` no lo era). NO se supersedió: requiere OK explícito del usuario. → **RESUELTO**: nodo superseded en limpieza posterior con la evidencia de 0.26.3 (el mapeo `recommendedAction` no era canónico).
- **Gap de validación de deltas:** la estructura de un delta NO está cubierta por los comandos declarados (lint = `eslint src/ test/ scripts/`; los tests no leen `aspec/changes/**`); sólo `specs merge`/`specs check` lo validan en el archive. El review debe leer el delta; un delta malformado pasaría el ledger del tester. → **CERRADO en 0.26.4**: cubierto por `test/delta-spec-structure.test.js`, que barre `aspec/changes/*/specs/*/spec.md` y valida con `parseDeltaSpec`.
- **`STALE`+`impact:none` → `continue`:** alcanzable pero sin pin (gap conocido, fuera de alcance). → **RESUELTO**: pin agregado (`hash` desincronizado con `sources`/`fileHashes` vigentes ⇒ STALE/none/continue).
- **A2c #18 (histórico; cerrado 0.27.0–0.28.0) / A3 #4 / A4 MEM-05 / A5 CH-06b / A6 / A7 memoria / D deuda MEM-05c–e + CH-09e–g:** siguen diferidos (sin evidencia nueva / sin OK literal).
- **Residual 0.26.3:** el pin `STALE`+`impact:none` está **commiteado pero no liberado**; queda pendiente en la próxima sesión (patch mínimo 0.26.4). → **RESUELTO en 0.26.4**: el pin residual quedó incluido en la release.

## Relación con 0.26.4

0.26.4 contiene un change archivado. Release patch (test+spec): agrega un guard estructural de deltas de changes activos en la suite declarada y libera el pin residual de frescura; sin cambio de runtime, comandos ni flags.

- **`active-delta-structure-guard` (funcional con delta ADDED en `spec-sync`):** `test/delta-spec-structure.test.js` (10 tests) barre `aspec/changes/*/specs/*/spec.md`, excluye `archive` por identidad y valida con `parseDeltaSpec`; tolera 0 changes activos y falla cerrado sólo ante árbol ilegible o spec no legible. Delta `Validación estructural de delta specs de changes activos` mergeado con `specs merge --change` y change archivado en `aspec/changes/archive/2026-11-11-active-delta-structure-guard/`. Decisión `active-delta-structure-guard` promovida a memoria.
- **Pin residual de frescura:** el pin `STALE` con `impact: none` → `continue` (ya commiteado en `0f6ed0a`) queda **liberado** en esta release.
- **Seed:** regenerado `READY` / `impact: none` / `seedMapPresent: true`; `pluginVersion 0.26.4`; 860 fuentes / ~38.6k tokens.

**Descartado / diferido en 0.26.4 (sigue pendiente, no hecho):**

- **Extender `specsCheckCommand`:** descartado — violaría la compatibilidad pineada de `specs check` y el alcance acotado de `specs merge`, y tocar `src/cli/index.js` lo volvería minor.
- **A2c / A3 `#4` / A4 `MEM-05` / A5 `CH-06b` / A6 / A7 / D / `#6` / `#18 (histórico; cerrado 0.27.0–0.28.0)` / `T27` / `CH-00` / `CH-07` / `CH-08`-`MEM-06` / `CH-09a–g` / `CH-10`:** el debate de esta sesión no encontró evidencia nueva, por eso siguen diferidos; `ancleto-vscode-extension` sigue diferido, el conflicto `tier-minimo-*` y el propuesto `projects-guarded-registry-write` siguen sin OK literal.

## Relación con 0.27.0

0.27.0 contiene un change archivado. Release minor (runtime + spec + test): el VALOR de la clave `version` de primer nivel del `package.json` raíz deja de contar como cambio de contenido/material en la frescura del seed; sin cambio de comandos ni flags.

**Hecho:**

- **`seed-freshness-version-bump-not-material` (funcional, delta MODIFIED en `cli-diagnostics`):** change implementado, testeado y archivado en `aspec/changes/archive/2026-11-11-seed-freshness-version-bump-not-material/`; delta `MODIFIED` mergeado en `aspec/specs/cli-diagnostics/spec.md` (Requirement `Clasificación determinista de frescura del seed en discovery --check`, 17 scenarios).
- **Regla:** el VALOR de la clave `version` de primer nivel del `package.json` raíz ya no cuenta como cambio de contenido ni material; `package.json` sigue material para cualquier otro campo (dependencias, scripts, engines, indentación, `version` anidada).
- **Estado `.discovery-state.json`:** `ruleVersion: 2` + `semantic: { hash, fileHashes }` aditivos, conservando `hash`/`fileHashes` crudos (rollback intacto); estados sin `ruleVersion` se comparan crudos, byte-idénticos al comportamiento previo.
- **Evidencia end-to-end en este repo** (no destructiva, reversiones verificadas): bump de `version` aislado → `READY`/`none`/`continue`; bump + reflejo en `package-lock.json` + `CHANGELOG.md` → `STALE`/`minor`/`continue` con `materialReasons []` (nota: `package-lock.json` está en `config.exclude` del discovery, así que sólo `CHANGELOG.md` aparece como área); cambio real de dependencia → `material` con `archivo material modificado: package.json`.
- **Guard nuevo en `test/delta-spec-structure.test.js`:** detecta un `spec.md` bajo un change ACTIVO fuera de `specs/<capability>/spec.md` (invisible hoy para merge y guard), reutilizando `parseDeltaSpec`; ignora archivos incidentales/vacíos.
- **Release:** `0.27.0` (minor), tag ANOTADO `v0.27.0` → `1e2136d08754c30cbe7691425d356d90a3b49670` (merge `--no-ff` de development), run de publish `43050543405` success (`+ @ancleto/spec@0.27.0`), npm `version 0.27.0` / `latest` / `gitHead == 1e2136d…` y tarball HTTP 200.
- **Seed regenerado:** 863 fuentes / ~38.974 tokens, `pluginVersion 0.27.0` en 11/11 docs, `discovery --check` `READY`/`none`, `seedMapPresent: true`.
- **Memoria:** 5 decisiones promovidas al archivar; 1 regla de cierre `delta-oracle-empty-text-accepted` (scope `feature`: `parseDeltaSpec('')` devuelve `errors: []`); curaduría mínima aplicada — `tier-minimo-fallback-chain-resolution` reescrito con la cadena de 2 (`opencode-go/deepseek-v4.1-flash` → `opencode/deepseek-v4.1-flash-free`, `src/core/tier-models.js:52-61`), supersede atómico; ambas claves `tier-minimo-*` afirman ahora lo mismo. Memoria: 346 nodos / 234 activos / 748 refs / 0 sin resolver.
- **#18 / A2c CERRADO** con la evidencia de arriba (la decisión de producto aprobada: el bump de `version` deja de ser material).

**Pendiente nuevo en 0.27.0 (requiere aprobación explícita):**

- **`.ancleto/**` en `sources`/`fileHashes`:** figura en el estado (`memory.db`, `-wal`, `-shm`, `working-context.md`, `machine-env.md`) y muta con cada operación de memoria → cualquier operación deja el seed en `STALE`/`minor`. `.discovery-map.json` (raíz) tiene el mismo churn. Diferido en este change (decisión `seed-freshness-ancleto-area-deferred`), **no implementado**; requiere aprobación explícita por exceder la aprobación de producto acotada. → **RESUELTO en 0.28.0** (`seed-freshness-ephemeral-paths`): un único predicado reader-side excluye `.ancleto/**` y `.discovery-map.json` de la frescura; ver `## Relación con 0.28.0`.
- **Deuda conocida (CERRADA 2026-11-12):** la escritura del estado nuevo en `packDiscovery` no tenía pin offline (la suite no ejercía el pack; depende de Repomix) — `tasks.md` 4.3 quedaba abierto. RESUELTA por el change de conformidad `pin-offline-discovery-state` (archivo: `aspec/changes/archive/2026-11-12-pin-offline-discovery-state/`): `buildDiscoveryState`/`renderDiscoveryState` puros en `src/core/discovery-state.js`, usados por `packDiscovery`, con golden byte-idéntico en `test/cli.test.js`. Sin delta, sin bump. Ver "## Cierre de deuda — pin offline de packDiscovery".

**Diferido sin cambios en 0.27.0 (sigue pendiente, no hecho):**

- **A3/#4, A4/MEM-05, A5/CH-06b, A6, A7, D, #6, CH-00, CH-07, CH-08/MEM-06, CH-09a–g, CH-10:** sin evidencia nueva en esta sesión → siguen diferidos.
- **T27/CH-01 queda FUERA** de esta sesión (memoria reconstruible/versionable): pendiente, sin cambios.

## Relación con 0.28.0

0.28.0 contiene un change archivado. Release minor (runtime + spec + test): las rutas efímeras (`.ancleto/**` y `.discovery-map.json` de la raíz) dejan de contar como cambio de frescura del seed; sin cambio de comandos, flags ni forma del estado persistido.

**Hecho:**

- **`seed-freshness-ephemeral-paths` (funcional, delta MODIFIED en `cli-diagnostics`):** change implementado, testeado y archivado en `aspec/changes/archive/2026-11-11-seed-freshness-ephemeral-paths/`; delta `MODIFIED` mergeado en `aspec/specs/cli-diagnostics/spec.md` (Requirement `Clasificación determinista de frescura del seed en discovery --check`, 17 escenarios reenunciados + 9 nuevos = 26 scenarios).
- **Regla:** `.ancleto` y todo lo que está debajo de `.ancleto/`, más `.discovery-map.json` en la raíz, ya no cuentan como cambio de frescura. Un único predicado anclado (`isEphemeralSource`) se aplica simétricamente a los `sources` persistidos y a los vigentes; el mismatch de hash se excusa como `READY` sólo cuando cambió >=1 path y todos los paths cambiados son efímeros; cero paths cambiados sigue `STALE`; un estado legacy sin `fileHashes` sigue `STALE`/`minor` y nunca `material`.
- **Compatibilidad / rollback:** la forma del estado persistido y `ruleVersion: 2` no cambian → un rollback a 0.27.0 lee el estado igual que antes.
- **Evidencia end-to-end en este repo:** crear `.ancleto/probe-ephemeral.txt`, editar `.discovery-map.json` y correr `memory doctor` → `READY`/`none` en cada caso; crear `src/index.ts` → `STALE`/`material` (`archivo material nuevo: src/index.ts`); revertir → `READY`. La regla distingue el churn efímero del cambio arquitectónico real.
- **Release:** `0.28.0` (minor), tag ANOTADO `v0.28.0` @ merge `f734e83` (merge `--no-ff` de development; incluye `c7a2301`, `242b27d`, `db775ca`, `e521869`), run de publish `43196621815` success; npm `latest` `0.28.0`.
- **Seed regenerado:** `READY`/`none`, `seedMapPresent: true`, 866 fuentes / ~39.190 tokens, `pluginVersion 0.28.0` en 11/11 docs.
- **Memoria:** 350 → 351 nodos (activos 237 → 238), 757 refs, 0 sin resolver; 4 decisiones promovidas (`seed-freshness-ephemeral-paths-reader-side-filter`, `seed-freshness-ephemeral-diff-attribution`, `seed-freshness-no-ruleversion-bump`, `seed-freshness-ancleto-area-deferred` supersede el diferimiento previo).
- **A8 CERRADO:** el churn `.ancleto/**`/`.discovery-map.json` se resuelve con el change `seed-freshness-ephemeral-paths`; la garantía queda en el Requirement canónico `Clasificación determinista de frescura del seed en discovery --check` (`aspec/specs/cli-diagnostics/spec.md`).

**Pendiente nuevo en 0.28.0 (requiere aprobación explícita):**

- **Pin offline de `packDiscovery` (CERRADO 2026-11-12):** resuelto por `pin-offline-discovery-state` (conformidad, sin delta, sin bump). Ver "## Cierre de deuda — pin offline de packDiscovery".
- **Exclusiones adicionales (RESUELTO en 0.29.0):** `documentation`/`documentation/` y `audit logs`/`audit logs/` (raíz, gitignored) quedan excluidas de la frescura; `docs/**` y `aspec/**` siguen contando (21 y 307 archivos trackeados: señal real); la ignore list de Repomix no se tocó. Ver `## Relación con 0.29.0`.
- **T27/CH-01 sigue FUERA** de esta sesión (memoria reconstruible/versionable): pendiente, sin cambios.

## Relación con 0.29.0

0.29.0 contiene un change archivado. Release minor (runtime + spec + test): las áreas raíz gitignored `documentation/` y `audit logs/` dejan de contar como cambio de frescura del seed; `docs/**` y `aspec/**` siguen contando; sin cambio de comandos, flags ni forma del estado persistido.

**Hecho:**

- **`seed-freshness-ignored-areas` (funcional, delta MODIFIED en `cli-diagnostics`):** change implementado, testeado y archivado en `aspec/changes/archive/2026-11-12-seed-freshness-ignored-areas/`; delta `MODIFIED` mergeado en `aspec/specs/cli-diagnostics/spec.md` (Requirement `Clasificación determinista de frescura del seed en discovery --check`, 34 scenarios).
- **Regla:** el predicado reader-side `isEphemeralSource` se extendió a las áreas ancladas a la raíz `documentation` / `documentation/` y `audit logs` / `audit logs/`; `docs/**` y `aspec/**` siguen contando. La ignore list de Repomix no se tocó.
- **Compatibilidad / rollback:** la forma del estado persistido, `ruleVersion: 2` y el writer no cambian → un reader viejo (0.28.0) ignora las exclusiones nuevas y lee el estado igual que antes. Sin configuración nueva.
- **Release:** `0.29.0` (minor), tag ANOTADO `v0.29.0` @ merge `--no-ff` `e99eea0` (incluye `6d3d53e` implementación, `78168bb` archive, `b3e0e3b` bump), run de publish `43233010534` success; npm `version 0.29.0` / `latest 0.29.0`, `gitHead == e99eea0`, tarball HTTP 200.
- **Seed:** regenerado con `pluginVersion 0.29.0`; `discovery --check` final `READY`/`none` (parte del mismo cierre, previo al commit).
- **Memoria:** 3 decisiones promovidas (`seed-freshness-ignored-areas-reader-side-filter`, `seed-freshness-tracked-areas-stay-counted`, `seed-freshness-ignored-areas-writer-unchanged`) + 1 regla de cierre (`discovery-sources-forward-slash-paths`, scope `project`).

**Evidencia:**

- `documentation` y `audit logs` están gitignored (`.gitignore:7` `/documentation`, `:8` `audit logs/`) y tienen 0 archivos trackeados, pero `docs/technical-discovery/.discovery-state.json` guarda 674 entradas `"documentation/` + 18 `"audit logs/`; un cambio de contenido ahí daba `STALE`/`minor` y la ausencia total (clone fresco) daba `STALE`/**material** vía `area raiz eliminada`.
- `docs` tiene 21 archivos trackeados y `aspec` 307: excluirlos ocultaría señal real. `docs/technical-discovery/**` ya estaba excluido por `outputDir` (NO-OP).

**Pendiente:**

- **T27/CH-01 sigue FUERA** de esta sesión (memoria reconstruible/versionable): pendiente, sin cambios.
- Sin otro pendiente abierto de este change.

## Cierre de deuda — pin offline de packDiscovery (2026-11-12, sin release)

- **Change:** `pin-offline-discovery-state`, de conformidad (cita `spec:cli-diagnostics#Clasificación determinista de frescura del seed en discovery --check`), archivado en `aspec/changes/archive/2026-11-12-pin-offline-discovery-state/`. Sin delta y sin bump.
- **Qué se hizo:** el armado y la serialización del estado salieron de `packDiscovery` a `src/core/discovery-state.js` (`buildDiscoveryState` + `renderDiscoveryState`); `packDiscovery` conserva el fs y el orden `writeDiscoveryMap` → estado. El test `pin offline del estado de discovery` fija con un golden literal el orden de claves, `version: 1`, `ruleVersion: 2`, `semantic`, exactamente un `\n` final y ausencia de BOM, sin depender de Repomix.
- **Evidencia:** `discovery --check` post-archive dio `STALE`/`minor` (sin `materialReasons`, `changedAreas` sin `.ancleto`); tras re-correr el pack, `READY`/`none`. Ledger: `node --test test/cli.test.js` y `npm test` passed; lint passed; format `not-configured`; typecheck `n/a`.
- **Residual (no contrato):** el orden `writeDiscoveryMap` → estado no se pinea, y el lector sigue con `ruleVersion === 2` literal; un bump futuro debe actualizar ambos lados.

## Relación con 0.30.0

0.30.0 contiene un change archivado. Release minor (runtime + spec + test): corrige la semántica de los patrones de `discovery.exclude` para que el `*` simple y el `?` funcionen dentro de patrones con `**`; sin cambio de comandos ni flags.

**Hecho:**

- **`discovery-exclude-glob-match` (funcional, delta ADDED en `cli-diagnostics`):** change implementado, testeado y archivado en `aspec/changes/archive/2026-11-12-discovery-exclude-glob-match/`; requirement nuevo `Semántica por segmentos de los patrones de exclusión del discovery` mergeado en `aspec/specs/cli-diagnostics/spec.md:988` (9→10 requirements, 34 escenarios de frescura intactos).
- **Defecto y corrección:** `escapeRe` no escapaba `*`/`?` y la rama `**` de `matchesGlob` (`src/cli/index.js`) no traducía el `*` simple: `**/*.test.*` compilaba a `^.*/*\.test\.*$` y matcheaba 0 de 466 archivos trackeados. Ahora tokeniza `**/`→`(?:.*/)?`, `/**`→`(?:/.*)?`, `**`→`.*`, `*`→`[^/]*`, `?`→`[^/]` con anclaje conservado; `public`, `package-lock.json`, `yarn.lock`, `pnpm-lock.yaml` y archivos raíz sin cambio.
- **Evidencia:** e2e en fixture fuera del repo antes/después; `.discovery-state.json` tenía 872 sources y 21 rutas `test/*.test.js`; post-fix el primer `--check` da `STALE`/`minor` (no `material`: `test/fixtures/memory/**` mantiene viva el área `test`); 9 pins nuevos en `test/cli.test.js` (vía `discovery --check` READY, sin duplicar el regex); suite 1283 (1278 pass, 5 skip), lint passed, format not-configured, typecheck not-configured.
- **Intactos:** `DEFAULT_IGNORES`, `outputDir`, writer, forma del estado (`version 1` + `ruleVersion 2`), `isEphemeralSource` (la exclusión reader-side de `documentation/` y `audit logs/` no se reabrió), sin config nueva.
- **Release:** 0.30.0 (minor), merge `--no-ff` `305d388`, tag ANOTADO `v0.30.0`; run de publish `43258286738` (estado en verificación al momento de escribir).
- **Compatibilidad/rollback:** un estado previo queda `STALE` una vez hasta regenerar; sin migración ni bump de `ruleVersion`; un reader 0.29.x lee el estado igual.

**Pendiente:**

- **T27/CH-01 sigue FUERA** de esta sesión (memoria reconstruible/versionable): pendiente, sin cambios.
- **Residual cerrado — ReDoS del matcher (limitación conocida y acotada):** medido; globs plausibles de hasta 3 `**` con literales distintos (`src/**/node_modules/**/dist/**/*.js`) cuestan 0.14 ms sobre rutas de 80 segmentos; el costo crece como O(N^k) con k = cantidad de `**` (80 segmentos: 5 `**` ≈281 ms, 7 `**` ≈288 ms, 8 `**` >2 s). El blowup ocurre con `**` adyacentes y separados por literales repetidos; `matchesGlob` se reevalúa ~14.7k veces por corrida. Se acepta como limitación (input local autor-controlado; no hay frontera de confianza externa) en vez de reescribir a DP por segmentos, porque eso cambia el mecanismo que pinea `aspec/specs/cli-diagnostics/spec.md:995-1001` y exigiría delta MODIFIED + release minor. Follow-up opcional: DP por segmentos con su delta. **Anotación (0.30.1):** cerrado por 0.30.1 con caché del `RegExp` por glob; el follow-up "DP por segmentos" quedó descartado — ver `## Relación con 0.30.1`.
- **Precisión de cita:** cerrada; el proposal archivado cita `:720-986` para los 34 escenarios.

## Relación con 0.30.1

0.30.1 contiene un change archivado. Release patch (runtime + decisión documentada): cachea el `RegExp` compilado del matcher de `discovery.exclude`; sin cambio de comandos, flags ni semántica.

**Hecho:**

- **Release patch 0.30.1:** cachea el `RegExp` compilado por string exacto de glob en `src/core/discovery-glob.js` (`compileGlob`/`matchesGlob`); 15,04 ms → 1,63 ms (9,2×) sobre 9.669 evaluaciones reales (11 globs × 879 paths). Sin cambio de semántica ni delta: conformidad con `spec:cli-diagnostics#Semántica por segmentos de los patrones de exclusión del discovery`; `DEFAULT_IGNORES`, `outputDir`, `isEphemeralSource`, writer/estado y `ruleVersion` intactos.
- **Residual de ReDoS cerrado como decisión documentada:** se retiene la limitación (input `.ancletorc` local, autor-controlado). El follow-up "DP por segmentos" queda descartado con evidencia: un split por segmentos NO es equivalente (9 divergencias en `**` embebido `a**b`/`***`/`x**` y 1 en `.` vs `[^/]` frente a newline); el NFA equivalente es más complejo y no más rápido que la caché. Decisión promovida a memoria con `memory_key` `discovery-exclude-matcher-cache-over-dp`.

**Pendiente:**

- **Imprecisión de redacción en `aspec/specs/cli-diagnostics/spec.md:1011` — RESUELTO:** corregida por el change `discovery-state-schema-wording` (archivado en `aspec/changes/archive/2026-11-12-discovery-state-schema-wording/`, commits `f626d15` + `053c032`); el spec canónico ahora documenta el estado persistido `version: 1` + `ruleVersion: 2` frente a la salida `schemaVersion: 2` de `--check`. Liberado como 0.30.2 (merge `ceeb65a`, tag `v0.30.2`, npm 0.30.2).

## Relación con 0.32.0

0.32.0 contiene un change archivado. Release minor (runtime + spec + test): `ancleto affected` gana el flag aditivo `--tests` con un plan de selección de tests seguro y determinista; sin el flag la salida no cambia.

**Hecho:**

- **`ch-06b-affected-test-selection` (funcional, delta ADDED en `prompt-contracts`):** change implementado, testeado y archivado en `aspec/changes/archive/2026-11-13-ch-06b-affected-test-selection/`; delta `ADDED` (`Selección determinística de tests por affected-set con manifiesto cerrado`, 14 escenarios) mergeado en `aspec/specs/prompt-contracts/spec.md:1378`.
- **Contrato:** `ancleto affected --tests` agrega `tests: { complete, reasons[], selected[], excluded[{file, reason}] }`. `selected` = imports alcanzados ∪ `always` ∪ couplings disparados ∪ tests con imports irresolubles; `excluded` = complemento exacto de `test/*.test.js` con `reason:"not-affected"`. `complete:false` con `manifest-missing|manifest-invalid|manifest-gap|test-glob-missing|unresolved-in-closure` ⇒ el consumidor `npm run test:affected` corre la suite completa.
- **Manifiesto:** `test/affected-tests.json` (`version:1`) cubre las clases de escape (spawn del CLI, guards de markdown/src-text, esquema de DB, fixtures, tests sin arista a `src/`), con pins por semilla real en `test/test-selection.test.js`.
- **Invariante negativa:** `complete:true` no promete completitud semántica universal; un acoplamiento nuevo dentro de un test ya declarado queda cubierto sólo por declaración.
- **Validaciones:** suite 1328 tests / 1323 pass / 5 skips preexistentes / 0 fail; `cli.test.js` 512 (510 pass, 2 skip); `npm run lint` passed; format `not-configured`; typecheck `n/a`. Review en dos rondas; R1 CHANGES REQUESTED con 2 MAJOR (manifiesto sub-cubierto) cerrados en `3c14185`; R2 APPROVED sin CRITICAL ni `GUARANTEE NOT SUSTAINED`.
- **Garantía aguas abajo:** el consumidor cae a la suite completa cuando `complete:false`, cuando falta el objeto `tests` o cuando el JSON es inválido; nunca interpreta la ausencia del campo como selección vacía. Un binario viejo trata `--tests` como semilla, por eso el consumidor exige `tests.complete === true`.
- **Archivos:** `src/core/test-selection.js`, `src/cli/index.js`, `test/affected-tests.json`, `scripts/test-affected.mjs`, `package.json` (`test:affected`), `test/test-selection.test.js`, `aspec/specs/prompt-contracts/spec.md`.
- **Memoria:** 2 decisiones promovidas (`affected-test-selection-hybrid-closed-manifest`, `affected-test-selection-complete-gate-fail-closed`) + 1 regla de cierre (`affected-test-selection-nonindexed-couplings`).

**Pendiente:**

- **CH-07 A/B:** sigue bloqueado por CH-00.
- **T27/CH-01, CH-08/MEM-06, MEM-01, CH-09a–g, CH-10, #4, #6, #18 (histórico; cerrado 0.27.0–0.28.0):** diferimientos previos sin cambios.

## Relación con 0.33.0

0.33.0 contiene un change archivado. Release minor (runtime + spec + test): serializa los escritores de `.ancleto/memory.db` con retry acotado; sin cambio de comandos, flags, PRAGMAs persistentes, schema ni `ruleVersion`.

**Hecho:**

- **`ch-04-memory-writer-serialization` (funcional, delta ADDED en `memory-engine`):** change implementado, testeado y archivado en `aspec/changes/archive/2026-11-13-ch-04-memory-writer-serialization/`; delta `Serialización de escritores concurrentes sobre la base de memoria` mergeado en la canónica (27 requirements).
- **Premisa refutada en parte:** el mutex ejecutable ya existía — `journal_mode=WAL`, `foreign_keys=ON`, `busy_timeout=5000` (`src/core/memory/database.js:49-51`) y `BEGIN IMMEDIATE` en los cinco caminos de escritura del engine (`src/core/memory/engine.js`: `recordNode`/`import`/`gc`/`merge`/`consolidate`). Lo que faltaba era retry acotado ante contención y un oráculo offline.
- **Solución:** helper único `runImmediateTransaction` con `BEGIN IMMEDIATE` y reintento sólo de la adquisición del lock (máx. 3 intentos, backoff 200/600 ms, sin jitter) y error nombrado `MEMORY_DB_BUSY`; sin cambios de PRAGMAs persistentes, schema ni `ruleVersion`.
- **Evidencia medida:** 8 procesos × 25 escrituras sobre copia temporal → 0 errores, exactamente 1 activo por `memory_key`, conteo de superseded exacto, FTS == `memory_nodes`, `quick_check ok`; con un lock retenido 7 s, sin retry fallaba a los 5053 ms con `SQLITE_BUSY` crudo y con retry confirma a ~7,0-7,1 s. Oráculo `test/memory-writers.test.js` + `test/fixtures/memory-writer-child.mjs` (DB temporal y procesos hijos, nunca `.ancleto/memory.db`; 10 tests); suite completa 1338 tests, 0 fallos.
- **Descartados con evidencia:** lockfile PID/stale (PID reuse en win32, huérfanos), broker single-writer, y `DEFERRED` + retry (pierde escrituras por `SQLITE_BUSY_SNAPSHOT`, errcode 517).
- **Deuda residual (cerrada en 0.33.1):** `memory doctor --rebuild` era un sexto escritor preexistente fuera del helper (reparación FTS en transacción implícita); quedó cerrada en 0.33.1 al envolver sus dos escrituras FTS en `runImmediateTransaction` con el mismo retry acotado y `MEMORY_DB_BUSY`, con modo default read-only y spec/tests actualizados.

**Pendiente:**

- **T27/CH-01, CH-08/MEM-06, MEM-01, CH-09a–g, CH-10, #6, #18 (histórico; cerrado 0.27.0–0.28.0):** diferimientos previos sin cambios.

## Relación con 0.33.1

0.33.1 es un release patch (implementación directa): cierra la deuda residual de 0.33.0 envolviendo las dos escrituras FTS de `memory doctor --rebuild` en el helper de transacción compartido; sin cambio de schema, PRAGMAs persistentes, `ruleVersion`, comandos ni flags.

**Hecho:**

- **`memory doctor --rebuild`:** las dos escrituras FTS (`INSERT INTO memory_fts('rebuild')` e `INSERT INTO memory_fts('integrity-check', 1)`) quedan en una única `runImmediateTransaction` (`src/core/memory/doctor.js:72-94`), con el mismo retry acotado (3 intentos, backoff 200/600 ms) y el error nombrado `MEMORY_DB_BUSY`.
- **Modo default read-only:** `memory doctor` sin `--rebuild` sigue estrictamente read-only (sin helper, sin escritura, sin checkpoint); `checkpointDatabase` sigue fuera de la transacción y reporta `ok:false` si no puede checkpointear.
- **Evidencia medida:** con un lock retenido 7 s el rebuild completa en ~7,1 s (`rebuilt:true`, `healthy:true`); con un lock sostenido más allá del presupuesto reporta `reconstruccion fallo (MEMORY_DB_BUSY)` con `rebuilt:false`, `healthy:false`, sin transacción abierta.
- **Spec:** actualizada en el lugar `aspec/specs/memory-engine/spec.md:1325-1329` (el tramo deja de afirmar la exclusión y aclara que `--rebuild` reutiliza el helper pero no participa de las garantías de atomicidad de nodos) y se calificó «`doctor` (modo default)» en `:1348` y en el escenario correspondiente.
- **Tests:** casos nuevos en `test/memory-writers.test.js` (`--rebuild` bajo lock de 7 s con `elapsed >= 5000`, presupuesto agotado con `MEMORY_DB_BUSY`, backoff `NaN`/`Infinity`/negativo/ausente normalizado). Suite completa 1341 tests / 1336 pass / 5 skips preexistentes / 0 fail.
- **Qué NO cambia:** schema, PRAGMAs persistentes, `ruleVersion`, comandos y flags.
- **Archivos:** `src/core/memory/doctor.js`, `test/memory-writers.test.js`, `aspec/specs/memory-engine/spec.md`.

**Pendiente:**

- **T27/CH-01, MEM-01, CH-09a–g, CH-10, #6, #18 (histórico; cerrado 0.27.0–0.28.0):** diferimientos previos sin cambios.
- **CH-08/MEM-06:** su slice `memory import --dry-run` se entregó en 0.34.0; el reindex desde proposals y el gate fail-closed quedaron refutados con evidencia (ver `## Relación con 0.34.0`).

## Relación con 0.34.0

0.34.0 contiene un change archivado. Release minor (runtime + spec + test): `ancleto memory import` gana `--dry-run` y `--json` con clasificación read-only por `memory_key`; sin el flag el comando no cambia.

**Hecho:**

- **`ch-08-memory-import-dry-run-classified` (funcional, delta ADDED en `memory-ops`):** implementado, testeado y archivado en `aspec/changes/archive/2026-11-13-ch-08-memory-import-dry-run-classified/`; delta `Import con dry-run clasificado por memory_key` (19 escenarios) mergeado en `aspec/specs/memory-ops/spec.md:1308`.
- **Contrato:** cuatro buckets —`nuevo` (sin activo ni historial), `identico` (payload durable igual, comparado en forma saneada), `divergente` (payload distinto), `tombstone` (sin activo pero con historial `superseded`, no persistido)— y acción predicha `insert`/`supersede`/`skip`. Salida humana con el resumen y las líneas de `skip` que hoy son invisibles; `--json` con `{dryRun, databasePresent, summary, entries}`. Base ausente: `databasePresent:false`, simulación sobre estado vacío, sin crear la base, exit 0. Exit 1 sólo por archivo ausente/JSON inválido/entrada inválida/base ilegible, sin clasificación parcial.
- **Garantía:** `importNodes` y el dry-run comparten `decideImportEntry`, `readImportState` y `simulateImportClassification` (`src/core/memory/engine.js`), así que la predicción de acción y contadores no puede derivar del import. La simulación es secuencial en el orden del archivo (duplicados de la misma key se comparan contra la entrada anterior). Read-only estricto: `createReadonlyMemoryEngine` con `migrate:false`, sin transacción, sin `checkpoint` y sin refresh del working-context; la garantía es "ninguna sentencia de escritura y `.db` con bytes idénticos", no la ausencia de sidecars `-wal`/`-shm`.
- **Defectos medidos que motivaron el change:** con dos bases divergentes y `createdAt` igual, `importNodes` comparaba con `>` estricto y ambas direcciones devolvían `skipped:1`, dejando la divergencia sin señal; y `memory import --dry-run` (flag inexistente, ignorado) insertaba una fila. Ambos reproducidos offline sobre DBs temporales.
- **Refutado con evidencia:** `memory reindex` desde proposals/specs (el `content` persistido es una composición de 1–3 frases de `agents/memory-keeper.md`, no el bloque verbatim, y `rule` no tiene fuente en Git: un reindex supersedería memoria aprobada con prosa cruda) y gate fail-closed en `import` (es el camino documentado de restore del snapshot y cuatro requirements canónicos fijan la semántica LWW de `importNodes`; sin reindex no habría vía de recuperación).
- **Validaciones:** suite 1359 tests / 1354 pass / 0 fail / 5 skips preexistentes; `npm run lint` passed; format `not-configured`; typecheck `n/a`. Review en dos rondas: R1 levantó `GUARANTEE NOT SUSTAINED` (la rama sin base duplicaba la política y predecía `nuevo:2` para una key duplicada), cerrado en `7a245a5`; R2 `APPROVED` sin CRITICAL ni MAJOR.
- **Sin cambios** de schema, PRAGMAs persistentes, `ruleVersion`, dependencias, comandos ajenos ni superficies de agentes/skills/templates. Compatibilidad: un export viejo clasifica igual, un binario 0.33.1 lee el mismo estado y `import` sin flags conserva contadores y escritura.
- **Release:** 0.34.0 (minor), tag ANOTADO `v0.34.0` (objeto `4970850`) apuntando al merge `--no-ff` `319ab4b` (padres `cdf3da1` + `7fb60ab`); run de publish `43535380500` success; npm `version`/`latest` 0.34.0, `gitHead` == `319ab4b`, tarball HTTP 200.
- **Seed:** regenerado con `pluginVersion 0.34.0` en 11/11 docs; `discovery --check` `READY`/`none`.
- **Memoria:** 4 decisiones promovidas (`memory-import-dry-run-shares-decision-function`, `memory-import-dry-run-sanitized-identity`, `memory-reindex-from-proposals-refuted-composed-content`, `memory-import-fail-closed-rejected-snapshot-restore`); 381 nodos / 266 activos / 824 refs / 0 sin resolver.

**Pendiente nuevo en 0.34.0:**

- **`scope` no-string en el import — IMPLEMENTADO Y ARCHIVADO, publicado en 0.43.0** (tag anotado `v0.43.0` → `9a7220c7c4ab770d9fe7c503fd9b07dfc7e9ede8`; run `publish.yml` 44827344442 `success` con línea `+ @ancleto/spec@0.43.0`; npm `0.43.0` `latest`, gitHead `9a7220c...`, tarball HTTP 200; MINOR):** change `memory-import-scope-string`, archivado en `aspec/changes/archive/2026-11-20-memory-import-scope-string/`. El defecto era que el dry-run clasificaba por el valor crudo de la entrada mientras SQLite (afinidad TEXT) persiste el valor coercido (con `scope` numérico un dry-run posterior veía `divergente`, y con `scope` objeto el dry-run predecía `insert` pero `importNodes` abortaba al bindear). Ahora el validador compartido (`importNodes` + `classifyImport`) rechaza `scope` no-string o vacío con `entry[i].scope invalido`, con paridad dry-run/write y pre-validación del write del CLI. **Cambio de contrato intencional**: archivos de import con `scope` no-string dejan de importar. Sin schema; deltas `memory-ops` + `memory-engine`.
- **T27/reindex y el gate fail-closed** siguen sin implementarse: refutados con la evidencia de arriba, no diferidos por falta de tiempo.

## Cierre de deuda M-1 — integridad del motor de memoria (2026-11-15, sin release)

- **Change:** `mem-05-gc-eligibility-curate-snapshot` (MEM-05 + CH-09), archivado en `aspec/changes/archive/2026-11-15-mem-05-gc-eligibility-curate-snapshot/`. Commits `96b78cc` (implementación), `cee57f8` (tests + delta) y `43bd853` (merge y archive). Sin versión, tag ni run todavía.
- **MEM-05d — CERRADO (defecto real, corregido).** El cutoff no llevaba milisegundos mientras los writers de supersesión persisten `new Date().toISOString()` con milisegundos; en el segundo de frontera la comparación textual (`'.' < 'Z'`) purgaba hasta <1 s antes. Fix: `julianday(COALESCE(superseded_at, created_at)) < julianday(?)` en los tres statements de GC (`src/core/memory/engine.js:826`, `:834`, `:847`), con el cutoff calculado una sola vez (`:1170`). Test de frontera con `Date.now` pinneado y oráculo que discrimina la implementación previa (`test/memory-engine.test.js:1860-1903`). Spec: `aspec/specs/memory-ops/spec.md:115` — requirement `Garbage collection de nodos superseded`, bloque «Comparación de instantes» (`:128`).
- **MEM-05c — CERRADO como limitación documentada.** `EXPLAIN QUERY PLAN` da `SCAN memory_nodes` idéntico con comparación textual y con `julianday`; el `DELETE` suma un segundo `SCAN` por la self-FK `superseded_by`. No existe índice con `status` leading y el contrato prohíbe índices/tablas/columnas nuevas, así que NO se resuelve sin agregar schema. Queda documentado en el requirement, bloque «Limitación de plan» (`aspec/specs/memory-ops/spec.md:178`). No se agregó índice.
- **MEM-05e — CERRADO como documentado.** `status='deleted'` lo permite el CHECK (`src/core/memory/database.js:11`) pero ningún `INSERT`/`UPDATE` del código lo produce: es un estado reservado/inalcanzable. `gc` lo ignora (filtra `status='superseded'`). Sin retención nueva ni cambio de schema; documentado en el requirement, bloque «Estados fuera del alcance» (`aspec/specs/memory-ops/spec.md:144`) y cubierto por test (`test/memory-engine.test.js:1967`).
- **CH-09f — CERRADO.** `curateMemory` compone `listNodes` + `consolidate({dryRun:true})` bajo un único snapshot de lectura (`engine.readTransaction` → `runReadTransaction`, `BEGIN DEFERRED` en conexión read-only, sin retry, sin escritura) y resuelve refs DESPUÉS del commit (`src/core/memory/curation.js:40`). Test determinista con segunda conexión intercalada (`test/curation.test.js:353`). Spec: requirement `Curaduría read-only con memory curate` (`aspec/specs/memory-ops/spec.md:1233`), bloque «Snapshot de lectura» (`:1253`).
- **CH-09g — CERRADO.** El literal de gramática de refs quedó en una única definición exportada `REF_GRAMMAR` (`ref: 'refs:'`, `reason: 'inválido (gramática)'`; `src/core/memory/engine.js:25`), consumida por `inspectRefs` (`:718`, `:722`) y `curateMemory` (`src/core/memory/curation.js:1`, `:66`, `:70`); texto observable y exit codes sin cambio. Spec: `aspec/specs/memory-ops/spec.md:1247` fija que la curaduría no SHALL redeclarar el literal.

## Relación con 0.35.0

0.35.0 (2026-11-15) contiene un change archivado. Release MINOR (runtime + spec + test): cierra el ítem M-1 «integridad del motor de memoria»; sin cambios de schema ni de formato persistido.

**Hecho:**

- Change: `mem-05-gc-eligibility-curate-snapshot`, archivado en `aspec/changes/archive/2026-11-15-mem-05-gc-eligibility-curate-snapshot/` (delta en `memory-ops`). Detalle completo en `## Cierre de deuda M-1 — integridad del motor de memoria (2026-11-15, sin release)`.
- **MEM-05d:** elegibilidad de `memory gc` por instante con `julianday`, eliminando la purga temprana por formato de fecha (cutoff sin milisegundos comparado textualmente contra timestamps ISO con milisegundos).
- **MEM-05c:** limitación `SCAN memory_nodes` documentada; no se agregó índice porque el contrato prohíbe schema nuevo.
- **MEM-05e:** `status='deleted'` reservado/inalcanzable documentado, sin retención nueva ni cambio de schema.
- **CH-09f:** `memory curate` corre bajo un único snapshot de lectura read-only.
- **CH-09g:** literal de gramática de refs con fuente única (`REF_GRAMMAR`); texto y exit codes sin cambio.
- **Compatibilidad:** sin cambios de schema ni de formato persistido; un binario 0.34.0 lee el mismo estado.
- **Release:** tag **anotado** `v0.35.0` (objeto `e006834`) → merge commit `0363110`, fecha 2026-11-15. Merge de integración previo `ebd6d62` (integró `origin/main` `b9bd486` en `development`).
- **Publish:** workflow `Publish` run id `43726253401`, conclusion `success` — https://github.com/damianarganaras/spec/actions/runs/43726253401
- **npm:** `@ancleto/spec@0.35.0`, dist-tags `latest: 0.35.0`, gitHead `036311030da39cf3d8ae4ee2e27d1d229331026b`; tarball `https://registry.npmjs.org/@ancleto/spec/-/spec-0.35.0.tgz` responde HTTP 200.

## Cierre de deuda — CH-09a puerta de criticidad (2026-11-15, publicado en 0.36.0)

- **Change:** `ch-09a-criticality-gate`, implementado, testeado y archivado en `aspec/changes/archive/2026-11-15-ch-09a-criticality-gate/` (delta `## MODIFIED` en `memory-ops`; sin `design.md`). Release MINOR `0.36.0`: **publicado en 0.36.0** — tag anotado `v0.36.0` (objeto `e83ffb5`) → `2fe4f4e`; publish run `43776309490` (`success`); npm `@ancleto/spec@0.36.0` `latest`, gitHead `2fe4f4e`, tarball HTTP 200 (detalle en `## Relación con 0.36.0`).
- **Qué se hizo:** puerta de criticidad en `memory consolidate --apply` y `memory merge`. `criticalAffected` se reporta tanto en dry-run como en apply; sin `--force-critical` y con claves críticas afectadas, la operación se rechaza de forma **atómica antes de escribir**, con exit `2` y, con `--json`, `{"error":"critical-key-gate","criticalAffected":[...]}`. El dry-run reporta y nunca bloquea; `--force-critical` es la única vía explícita de override.
- **Fuente de "regla crítica":** `.ancletorc` → `memory.criticalKeys`; vacío, ausente o inválido equivale a lista vacía y la puerta no bloquea. El engine **no** lee `.ancletorc`: el CLI inyecta el set y la evaluación ocurre dentro de la misma `BEGIN IMMEDIATE` que la escritura.
- **Fix adicional:** `memory consolidate` en un directorio sin `.ancleto/memory.db` ahora sale `1` (antes `0`), alineado con `memory merge`, sin crear la base.
- **Spec canónica:** `aspec/specs/memory-ops/spec.md` con `MODIFIED` de `Consolidación determinística de nodos duplicados`, `Merge de nodos por supersesión` y ``Comando CLI `ancleto memory merge` ``.
- **Validaciones:** `npm test` 1391 pass / 0 fail / 5 skip (preexistentes); `npm run lint` passed; format `not-configured`; typecheck `n/a`.
- **CH-09e — DIFERIDO sin consumidor (no es bug abierto):** `exactGroups` ya expone `type`; el write-path y esta puerta no necesitan la proyección de `memory curate`, que es read-only y no tiene consumidor real. Agregarla sería especulación y rompería el pin de forma del reporte (`test/curation.test.js:195`). Se reabre sólo cuando un consumidor real necesite desambiguar grupos por tipo.
- **Compatibilidad y downgrade:** sin cambios de schema, PRAGMAs persistentes ni `ruleVersion`. Un binario `0.35.0` lee la misma base pero ignora `--force-critical`, así que puede volver a superseder una clave crítica: se documenta en el release, no hay migración ni rollback de datos pendiente.

## Relación con 0.36.0

0.36.0 (2026-11-15) contiene un change archivado. Release MINOR (runtime + spec + test): cierra CH-09a (puerta de criticidad) y corrige el exit code de `memory consolidate` sin base; **publicada** — tag `v0.36.0` (commits `e83ffb5` → `2fe4f4e`) y npm `latest` 0.36.0.

**Hecho:**

- **`ch-09a-criticality-gate`** (delta `## MODIFIED` en `memory-ops`), archivado en `aspec/changes/archive/2026-11-15-ch-09a-criticality-gate/`. Detalle en `## Cierre de deuda — CH-09a puerta de criticidad (2026-11-15, publicado en 0.36.0)`.
- **Puerta de criticidad:** `memory consolidate --apply` y `memory merge` reportan `criticalAffected` (dry-run y apply); sin `--force-critical` rechazan atómicamente antes de escribir con exit `2` y, con `--json`, `{"error":"critical-key-gate","criticalAffected":[...]}`. El dry-run reporta y nunca bloquea.
- **Fuente del set crítico:** `.ancletorc` → `memory.criticalKeys`; vacío, ausente o inválido equivale a lista vacía; el engine no lee `.ancletorc`, el CLI inyecta el set y la evaluación ocurre dentro de la misma `BEGIN IMMEDIATE`.
- **Fix de exit code:** `memory consolidate` sin `.ancleto/memory.db` ahora sale `1` (antes `0`), alineado con `memory merge`, sin crear la base.
- **Preparación de release:** `package.json`, `package-lock.json` y `CHANGELOG.md` ya están en `0.36.0` (commit `chore(release): 0.36.0`); MINOR.
- **Compatibilidad:** sin cambios de schema, PRAGMAs persistentes ni `ruleVersion`; un binario `0.35.0` lee la misma base pero ignora `--force-critical` (puede volver a superseder una clave crítica).

**Diferido en 0.36.0 (sigue pendiente, no hecho):**

- **CH-09e — DIFERIDO sin consumidor:** `exactGroups` ya expone `type`; la proyección de `memory curate` no tiene consumidor real y agregarla sería especulación, además de romper el pin de forma del reporte (`test/curation.test.js:195`). Se reabre sólo cuando un consumidor real necesite desambiguar grupos por tipo.

**Release:**

- **Tag:** **anotado** `v0.36.0` (objeto `e83ffb5`) → merge commit `2fe4f4e` (`merge: release 0.36.0`) en `main` = `origin/main`, fecha 2026-11-15; `development` = `origin/development` = `ecb383a`.
- **Publish:** workflow `Publish` run id `43776309490`, evento `push`, headSha `2fe4f4e`, conclusion `success` (created `23:43:04Z`, updated `23:45:41Z`).
- **npm:** `@ancleto/spec@0.36.0`, dist-tags `latest: 0.36.0`, gitHead `2fe4f4e786f1746a550e6403f0d42e218a8c5d27` (`time['0.36.0']` = `2026-11-15T23:46:52.720Z`); tarball `https://registry.npmjs.org/@ancleto/spec/-/spec-0.36.0.tgz` responde HTTP 200 (233656 bytes).

## Cierre de deuda — CH-09b auto-reparación de refs (2026-11-16, 0.37.0 publicada en npm)

- **Change:** `memory-repair-refs`, implementado, testeado y archivado en `aspec/changes/archive/2026-11-16-memory-repair-refs/` (delta `## ADDED Requirements` en `memory-ops`, 1 requirement nuevo "Reparación explícita de refs no resueltas con `memory repair refs`" con 14 escenarios, mergeado a `aspec/specs/memory-ops/spec.md`: 19 → 20 requirements). Release MINOR `0.37.0` **publicada en npm el 2026-11-16** (tag anotado `v0.37.0` → `da10910`, publish run `43801796586` success).
- **Superficie:** `ancleto memory repair refs --memory-key <k> [--apply] [--force-critical] [--json]`; dry-run por defecto. Selección fail-closed (0 o ≥2 activos → exit `1`). Remueve **sólo** refs con motivo exactamente `inexistente` (allowlist). Bloque `refs:` malformado, cero refs resultantes y plan no aplicable → exit `1` sin escribir. Reusa el gate de criticidad (exit `2` / `--force-critical`). Escritura por supersede con FTS por triggers; sin cambio de schema ni `ruleVersion`. Rollback probado offline (snapshot → apply → restore verificado).
- **Operaciones refutadas con evidencia:** redirigir refs a otra `memory_key` (la gramática no tiene ese kind); reescribir bloque `refs:` malformado (intención no recuperable); reactivar superseded (sin consumidor y viola el índice parcial `UNIQUE`).
- **No se agregó:** comando `memory restore` (procedimiento manual documentado) ni `curate --fix`.
- **Validación:** `test/repair-refs.test.js` (19/19); suites de memoria 288/288; `test/cli.test.js` 529/0; lint OK; `npm test` 1405/0/5 skipped.
- **Memoria:** 11 decisiones promovidas; DB 400 nodos / 285 activos / 115 superseded / 870 refs / 0 sin resolver; FTS 400=400.
- **Commits:** `30a77a7`, `8e1fe83`, `2ae4218`, `9fb440e`, `c1b72bd`, `2c644e8`.

## Relación con 0.37.0

0.37.0 (2026-11-16) contiene un change archivado. Release MINOR (runtime + spec + test): entrega CH-09b (`ancleto memory repair refs`); el bump ya está aplicado y el tag/push/publish se completaron el 2026-11-16.

**Hecho:**

- **`memory-repair-refs` (delta `## ADDED Requirements` en `memory-ops`), archivado en `aspec/changes/archive/2026-11-16-memory-repair-refs/`:** `ancleto memory repair refs` repara explícitamente refs no resueltas; dry-run por defecto, allowlist del motivo `inexistente`, gate de criticidad con exit `2`, y rollback por snapshot + restore documentado y probado. Detalle en `## Cierre de deuda — CH-09b auto-reparación de refs (2026-11-16, 0.37.0 publicada en npm)`.
- **Delta `ADDED` mergeado** en `aspec/specs/memory-ops/spec.md` (19 → 20 requirements).
- **Refutadas y no entregadas:** redirección de refs a otra `memory_key`, reescritura de bloque `refs:` malformado y reactivación de nodos superseded.
- **Compatibilidad:** sin cambio de schema, PRAGMAs persistentes ni `ruleVersion`; un binario `0.36.0` lee el mismo estado.

**Release:**

- **Tag:** **anotado** `v0.37.0` (objeto `0353aff`) → commit `da10910` (`chore(release): 0.37.0`) en `main`, fecha 2026-11-16.
- **Publish:** workflow `Publish` run id `43801796586`, job `publish`, conclusion `success` (CI con `npm ci` + lint + tests verde).
- **npm:** `@ancleto/spec@0.37.0`, dist-tag `latest`, gitHead `da109106c878ab4cb1980269c0a30fd74303d865`; tarball `https://registry.npmjs.org/@ancleto/spec/-/spec-0.37.0.tgz` responde HTTP 200.

## Cierre de deuda — CH-01/T27 memoria de producto tras clone/worktree (2026-11-16, 0.38.0 publicada y verificada)

- **Change:** `memory-gap-declaration`, implementado, testeado y archivado en `aspec/changes/archive/2026-11-16-memory-gap-declaration/`. Commits `a52291f` (implementación + artefactos), `f58f43b` (anclaje de raíz + constante de doctor), `f59bdde` (raíz única en el módulo), `0a15d19` (tests + delta) y `98a154f` (archive + sync de delta). Release MINOR `0.38.0`, **publicada y verificada** (tag, publish y npm en `## Relación con 0.38.0`).
- **Superficie nueva:** `ancleto memory status` — read-only, advisory, exit `0` siempre, con `--json`; estados `ok`/`empty`/`no-db`/`uninitialized`. `expected` se deriva de `aspec/changes/archive/**/proposal.md` (heading `## Decisiones…` admitiendo prefijos + una línea con la clave `**memory_key:**`, con bullet opcional `- `/`* `); `gap = expected && status !== 'ok'`; `recovery` sugiere `memory export`/`memory import`/`memory snapshot`. Raíz única = `cwd` para DB y evidencia, así que un subdirectorio sin archive propio no declara gap.
- **Fix de `memory doctor`:** una base sin esquema ya no crashea con `ERR_SQLITE_ERROR: no such table: memory_nodes` + stack; ahora corre sus 5 checks en orden, sin excepción no capturada, con exit `1`.
- **Delta `memory-ops`:** 23 escenarios `## ADDED` + 11 `## MODIFIED` (uno de ellos con `memory doctor` de cuerpo completo), mergeado a `aspec/specs/memory-ops/spec.md` — 21 requirements / 189 escenarios.
- **Medición que sostuvo el ítem:** en un clone sin `.ancleto/` el producto ya decía "no hay memoria en este repo", pero `doctor`/`list` salían `0` y `context` en silencio; con una DB con schema y 0 nodos, `doctor` reportaba `healthy:true`/exit `0` y `curate`/`list`/`export` salían `0` ⇒ silencio reproducible. Ahora ese caso declara el gap.
- **La mitad reindex desde proposals sigue REFUTADA** (sin cambios respecto de 0.34.0): el `content` persistido es una composición de prosa y `rule` no tiene fuente en Git. El ítem se cerró por la **mitad viva** (`memory status`).
- **Validaciones:** `npm test` 1438 (1433 pass / 5 skipped / 0 fail); `npm run lint` passed; format `not-configured`; typecheck `n/a`.
- **Memoria:** 5 claves `scope: project` (`memory-gap-expected-predicate`, `memory-gap-status-surface`, `memory-gap-readonly-engine`, `memory-gap-no-second-gate`, `ancletorc-gitignored-blind-in-clone`).

## Relación con 0.38.0

0.38.0 (2026-11-16) contiene un change archivado. Release MINOR (runtime + spec + test): entrega CH-01/T27 y deja refutada la mitad «reindex desde proposals». **Publicada y verificada**: tag anotado `v0.38.0` → merge `ab751cc`; publish run `43889435565` (success); npm `0.38.0` (latest, gitHead `ab751cc`).

**Hecho:**

- **`memory-gap-declaration` (delta `## ADDED` + `## MODIFIED` en `memory-ops`), archivado en `aspec/changes/archive/2026-11-16-memory-gap-declaration/`:** `ancleto memory status` es read-only/advisory (exit `0` siempre, con `--json`) y declara el gap de memoria esperable; `ancleto memory doctor` deja de abortar con base sin esquema. Detalle en `## Cierre de deuda — CH-01/T27 memoria de producto tras clone/worktree (2026-11-16, 0.38.0 publicada y verificada)`.
- **Delta mergeado:** 21 requirements / 189 escenarios en `aspec/specs/memory-ops/spec.md`.
- **Refutado (sin cambios):** la mitad «reindex desde proposals» sigue refutada — el `content` persistido es composición de prosa y `rule` no tiene fuente en Git; el ítem cierra por la mitad viva (`memory status`).
- **Compatibilidad:** sin cambios de schema, PRAGMAs persistentes, `ruleVersion` ni forma de export/snapshot.
- **Validaciones:** `npm test` 1438 (1433 pass / 5 skipped / 0 fail); `npm run lint` passed; format `not-configured`; typecheck `n/a`.

**Release:**

- **Tag:** anotado `v0.38.0` → commit de merge `ab751cc` (merge `--no-ff` de `development` a `main`).
- **Publish:** workflow run id `43889435565`, conclusion `success` — `https://github.com/damianarganaras/spec/actions/runs/43889435565`; el workflow creó la GitHub Release `v0.38.0`.
- **npm:** `@ancleto/spec` `version` = `0.38.0`, `dist-tags.latest` = `0.38.0`, `gitHead` = `ab751cc`; tarball `spec-0.38.0.tgz` responde HTTP 200 (238493 bytes).
- **Canary del workflow:** dio 404 en sus 3 intentos por propagación de CDN — **no bloqueante**, comportamiento esperado según el propio workflow.
- **Ramas:** `main` y `origin/main` en `ab751cc`; `development` y `origin/development` en `f9c0309`.

## Cierre de deuda — superficies de lectura de memoria estrictamente read-only (2026-11-16, 0.39.0 pendiente de release)

- **Change:** `memory-readonly-surfaces`, implementado, testeado y archivado en `aspec/changes/archive/2026-11-16-memory-readonly-surfaces/`. Commits `70d9159` (implementación), `9e19398`, `434434a`, `dcb1d3a` y `1e9d500` (archive + sync de delta).
- **Garantía:** las superficies de lectura de memoria son estrictamente read-only — abren con RO + `migrate:false`, ejecutan cero DDL y no crean `.ancleto/` ni una DB; sobre una base existente, el `.db` conserva idéntico su sha256 y sus filas de `sqlite_master` antes y después de cada comando.
- **Exit sin esquema:** `context` 0, `list` 0, `export` 1, `curate` 1, `merge --dry-run` 1, `repair refs` 1, `import --dry-run` 0; `status` con `uninitialized` 0; `doctor` 1. Ninguna superficie de lectura migra una base de 0 bytes ni la inicializa.
- **`doctor` sobre base ilegible:** reporta mensaje propio y sale sin stack (`ERR_SQLITE_ERROR` contenido).
- **Sidecars:** se toleran los WAL; una base en modo DELETE sin sidecars también se lee sin fallar.
- **Delta `memory-ops`:** `## ADDED` mergeado a `aspec/specs/memory-ops/spec.md` — 22 requirements / 203 escenarios.
- **Validaciones:** `npm test` 1445 pass / 0 fail; `npm run lint` OK; format `not-configured`; typecheck `n/a`.
- **Memoria:** 2 decisiones promovidas con `scope: project` (`memory-readonly-surfaces-no-migrate`, `memory-schemaless-degrades-as-no-db`) + 1 regla de cierre (`memory-readonly-precheck-before-eager-engine`).
- **Follow-up `memory gc --dry-run`: CERRADO el 2026-11-17** (misma clase de superficie de lectura, `src/cli/index.js:3110`, fuera del alcance enumerado del change), change `memory-gc-dry-run-readonly` archivado en `aspec/changes/archive/2026-11-17-memory-gc-dry-run-readonly/`; ver `## Cierre de deuda - memory gc --dry-run read-only (2026-11-17, PATCH 0.39.1 publicada y verificada)`.

## Relación con 0.39.0

0.39.0 (2026-11-16) contiene un change archivado (`memory-readonly-surfaces`). Release MINOR (runtime + spec + test). Estado: **publicado y verificado**.

**Hecho:**

- **`memory-readonly-surfaces` (delta `## ADDED` en `memory-ops`), archivado en `aspec/changes/archive/2026-11-16-memory-readonly-surfaces/`:** las superficies de lectura de memoria son estrictamente read-only. Detalle en `## Cierre de deuda — superficies de lectura de memoria estrictamente read-only (2026-11-16, 0.39.0 pendiente de release)`.
- **Garantía RO:** abren con RO + `migrate:false`, ejecutan cero DDL y no crean `.ancleto/` ni una DB; sobre una base existente el `.db` conserva idéntico su sha256 y sus filas de `sqlite_master` antes y después de cada comando.
- **Degradación sin esquema:** mapa explícito de exit codes por superficie, sin migrar ni inicializar una base de 0 bytes; `doctor` sobre base ilegible reporta mensaje propio y sale sin stack.
- **Sidecars:** se toleran los WAL; una base en modo DELETE sin sidecars también se lee sin fallar.
- **Delta mergeado:** 22 requirements / 203 escenarios en `aspec/specs/memory-ops/spec.md`.
- **Compatibilidad:** sin cambios de schema, PRAGMAs persistentes ni `ruleVersion`; el estado persistido es el mismo, así que un binario 0.38.0 lee el estado escrito por 0.39.0.
- **Validaciones:** `npm test` 1445 pass / 0 fail / 5 skipped; `npm run lint` OK; format `not-configured`; typecheck `n/a`.

**Release:**

- **Tag:** v0.39.0 (anotado) → merge 918534c
- **Publish:** run 43995807583, success
- **npm:** 0.39.0 (latest), gitHead 918534c, tarball 200 (239745 bytes)
- **Ramas:** development → main (merge --no-ff), sin force

## Cierre de deuda - memory gc --dry-run read-only (2026-11-17, PATCH 0.39.1 publicada y verificada)

- **Change:** `memory-gc-dry-run-readonly`, implementado, testeado y archivado en `aspec/changes/archive/2026-11-17-memory-gc-dry-run-readonly/`. Commits f91eeed (implementación), 87fc013 (frontera de error + sonda de columnas compartida), 0c3ef28 (tests + bookkeeping) y e11956b (archive).
- **Conformidad sin delta:** `specs merge` reportó `changed:false` y `specs check` quedó 22 requirements / 0 errores; no se agregó ni modificó ninguna spec canónica.
- **Comportamiento:** `memory gc --dry-run` sobre base sin esquema ahora abre en modo read-only estricto — no muta la base, no ejecuta DDL y no crea `.ancleto/` ni una DB. Degrada `no-db`/`uninitialized` con exit `0` e ilegible con exit `1`; conserva el fallback legacy de `created_at`.
- **Release:** PATCH `0.39.1` **publicada y verificada** - tag anotado `v0.39.1` -> `6168965`; publish run `44113826461` success; npm `@ancleto/spec@0.39.1` (`latest`), gitHead `6168965`, tarball HTTP 200.
- **Cierre:** queda cerrado el follow-up declarado por `memory-readonly-surfaces`; sin ítems residuales asociados.

## Relación con 0.39.1

0.39.1 (2026-11-17) contiene un change archivado (`memory-gc-dry-run-readonly`) y es una conformidad **sin delta**: no se agregó ni modificó ninguna spec canónica. Release PATCH (runtime + test). Estado: **publicada y verificada**.

**Hecho:**

- **`memory-gc-dry-run-readonly` (conformidad, sin delta), archivado en `aspec/changes/archive/2026-11-17-memory-gc-dry-run-readonly/`:** corrige `memory gc --dry-run` para que sea estrictamente read-only — no muta la base, no ejecuta DDL y no crea `.ancleto/` ni una DB. Detalle en `## Cierre de deuda - memory gc --dry-run read-only (2026-11-17, PATCH 0.39.1 publicada y verificada)`.
- **Conformidad:** `specs merge` reportó `changed:false` y `specs check` quedó 22 requirements / 0 errores.
- **Degradación:** `no-db`/`uninitialized` -> exit `0`, base ilegible -> exit `1`; se conserva el fallback legacy de `created_at`.
- **Commits:** f91eeed (implementación), 87fc013 (frontera de error + sonda de columnas compartida), 0c3ef28 (tests + bookkeeping), e11956b (archive), b4be4a7 (backlog: cierre del ítem), 2407d1f (release: `package.json`/`package-lock.json`/`CHANGELOG.md` en `0.39.1`), 2fc5e06 (backlog: nota de release), 138a806 (seed de discovery).

**Release:**

- **Merge a main:** `chore(release): merge 0.39.1` -> commit `6168965` (`--no-ff`); `main == origin/main == 6168965`.
- **Tag:** `v0.39.1` (anotado) -> `6168965`.
- **Publish:** run `44113826461`, completed/success (~2m22s).
- **npm:** `@ancleto/spec@0.39.1` (`latest`), gitHead `6168965`, tarball `https://registry.npmjs.org/@ancleto/spec/-/spec-0.39.1.tgz` HTTP 200.

## Juez semántico advisory opcional (2026-11-17, implementado y archivado, sin release) — Lucas / parkeado (no tocar)

- **Change:** `jev-spec-advisory-judge` (funcional, delta `ADDED` en `cli-diagnostics`), **implementado y archivado** en `aspec/changes/archive/2026-11-17-jev-spec-advisory-judge/`. Commits b6cc91c (implementación: subcomando `ancleto judge`, `src/core/judge.js`), 7d91c0f (aviso de egreso antes del spawn + docs), d9d8742 (tests offline + delta), 55d6765 (merge del delta a `aspec/specs/cli-diagnostics/spec.md` + archive). Spec: requirement `Juez externo advisory opcional` agregado a `aspec/specs/cli-diagnostics/spec.md` (11 requirements, 0 deletions). Tests: `test/judge.test.js` 26/26, suite completa 1483 tests 0 fail, lint OK; `format` not-configured, `typecheck` n/a. 10 decisiones promovidas a memoria del repo (scope project).
- **Superficie:** `ancleto judge [--json] [--require] [--dry-run] [--timeout <ms>]`, read-only, advisory y default off; `judge.enabled: true` en `.ancletorc` lo habilita. Envuelve `jev-spec@0.4.1` (PATH o `npx -y`), no pasa argumentos del usuario, no lee `TYPESAFE_AI_API_KEY` y no escribe archivos.
- **Contrato:** `pass`=0, `fail`=1, `broken`=2, `skipped`/`unavailable`=0 (2 con `--require`); `--dry-run` imprime el comando sin ejecutar el binario ni `jev-spec.config.ts`; sin `--require` y sin binario reporta `unavailable`/`tool-unavailable` sin spawnear `npx`.
- **Integración:** paso opcional en `skills/ancleto-verify/SKILL.md` (advisory: un `pass` no satisface el CRITICAL de relevancia; un `fail` es WARNING) y una mención en `skills/ancleto-workflow/SKILL.md`. `check`, `specs merge` y el archive no lo invocan.
- **Docs:** `README.md` y `docs/jev-advisory-judge.md`.
- **Review de artifacts (2026-11-17):** cerrados los hallazgos del contrato —`judge.timeoutMs` (`> 0`, default 120000, `--timeout` lo sobrescribe), la garantía de red/escritura acotada a `ancleto` (el binario y `npx` pueden consultar el registry y cachear fuera del repo), el vocabulario cerrado de `reason`, `--json` en todos los caminos de la máquina de estados vs errores de uso por stderr con exit 1, y `tool.source` del `--dry-run`.
- **Pendiente (Lucas / parkeado, no tocar):** sólo (a) la medición AUC con cuenta real (valor NO medido empíricamente; criterio falsable: AUC ≥ 0.75 sobre 5 correctos vs 5 saboteados + 2 refactors + 1 caso donde el keyword search falla) y (b) la release 0.40.0 (0.40.0 ya publicado). El delta ya está sincronizado (`tool-unavailable`) y los tests offline están verdes.

## Relación con 0.40.0

0.40.0 (2026-11-17) contiene un change archivado (`jev-spec-advisory-judge`). Release MINOR (runtime + spec + docs): agrega el subcomando `ancleto judge`, advisory, read-only y opt-in (default off). Estado: **release publicada y verificada** (tag anotado, run de publish success y paquete live en npm).

**Hecho:**

- **`jev-spec-advisory-judge` (funcional, delta `ADDED` en `cli-diagnostics`), archivado en `aspec/changes/archive/2026-11-17-jev-spec-advisory-judge/`:** `ancleto judge` corre preguntas `noul`/`choice`/`score` por requirement y es advisory/read-only. Detalle en `## Juez semántico advisory opcional (2026-11-17, implementado y archivado, sin release)`.
- **Spec:** requirement `Juez externo advisory opcional` en `aspec/specs/cli-diagnostics/spec.md` (11 requirements, 0 deletions).
- **Sin dependencias de runtime nuevas:** el binario externo `jev-spec@0.4.1` se resuelve en runtime por `PATH`/`npx`; no se agrega red en `src/` ni paquetes al `package.json`.
- **Opt-in:** `judge.enabled` default `false`; `--dry-run` no ejecuta `jev-spec.config.ts` (imprime el comando sin spawnear el binario); el juez no es gate de archive/conformidad.
- **Compatibilidad:** sin cambios en el schema, los PRAGMAs persistentes ni `ruleVersion` de la memoria; un binario 0.39.1 lee el mismo estado.
- **Release ejecutada (2026-11-17):** tag ANOTADO `v0.40.0` → commit `5097712` (merge commit `50977125ea56433c3c4654f0d8f265b207497c8d`, `--no-ff` desde `development`); workflow Publish run `44158264794` success (job `publish`, 2m5s).
- **Publicación npm:** `@ancleto/spec@0.40.0` live, `dist-tags.latest = 0.40.0`, `gitHead = 50977125ea56433c3c4654f0d8f265b207497c8d`; tarball HTTP 200 (244542 bytes, shasum verificado).
- **Seed:** regenerado con `pluginVersion 0.40.0`, 11/11 docs, `discovery --check` READY/none.

**Pendiente:**

- **Lucas / parkeado (no tocar):** **Medición de valor AUC con cuenta TypeSafe real** (posterior a 0.40.0): valor NO medido empíricamente; criterio falsable AUC ≥ 0.75 sobre 5 correctos vs 5 saboteados + 2 refactors + 1 caso donde el keyword search falla. Sin esa corrida no se habilita `--require` en CI.

## Guard del catálogo de modelos sobre `opencode.json` (2026-11-19, implementado y archivado, sin release)

- **Change:** `model-catalog-guard-opencode-json` (funcional, delta en `agent-model-tiers`), **implementado y archivado** en `aspec/changes/archive/2026-11-19-model-catalog-guard-opencode-json/`. Commits 4e62d92 (implementación), a2721e4 (tests + delta), 9e61dda (archive).
- **Qué hizo:** el guard de IDs del catálogo suma una **quinta fuente declarada**, `opencode.json` (`agent.<nombre>.model`), con origen estable `opencode.json#agent.<nombre>.model`; sólo se lee el `opencode.json` de la raíz. La derivación de declaraciones se centraliza en un **collector único** `src/core/model-declarations.js` (`readModelDeclarations`), compartido por el guard de tests y el gate de `refresh --write`, que falla cerrado si una fuente requerida no se puede leer.
- **Evidencia:** `npm test` 1497 tests, 0 fail; lint 0 errores. `format` not-configured, `typecheck` n/a. Los valores de `src/core/model-catalog.json` y de `opencode.json` no cambiaron.
- **Pendiente:** tag, run de publish y versión se confirman en la fase de release; aquí no se afirman.

## Relación con 0.40.1

0.40.1 (2026-11-19) publica el change archivado `model-catalog-guard-opencode-json` como PATCH (sin superficie observable nueva para usuarios). Estado: **publicada y verificada**. Tag anotado `v0.40.1` → commit `e6072b2d9a3887e856bb782f4888e524e3dc5aa2` (merge commit de `main`). Run de GitHub Actions `publish.yml` **44653513569** = `success` (job publish ~2m8s; línea `+ @ancleto/spec@0.40.1`). npm `@ancleto/spec` versión `0.40.1`, dist-tag `latest`, gitHead `e6072b2d9a3887e856bb782f4888e524e3dc5aa2`, tarball HTTP 200.

**Incluye:**

- **`model-catalog-guard-opencode-json` (funcional, delta en `agent-model-tiers`), archivado en `aspec/changes/archive/2026-11-19-model-catalog-guard-opencode-json/`:** quinta fuente declarada `opencode.json` (`agent.<nombre>.model`) en el guard de integridad de IDs, con collector único `src/core/model-declarations.js` compartido por el guard de tests y la pre-validación de `scripts/refresh-model-catalog.mjs --write`; fail-closed y sin red. Detalle en la sección anterior.
- **Spec:** delta `agent-model-tiers` promovido (requirement "Integridad de los IDs declarados contra el snapshot" y espejos).
- **Sin cambios de comportamiento:** el advisory de `check` y el runtime de tiers no cambian.

## Fase 0 reducida de MEM-05 — recall BM25-first (2026-11-20, implementado y archivado, sin release)

- **Change:** `memory-recall-bm25-first` (MEM-05, fase 0 reducida), **implementado y archivado** en `aspec/changes/archive/2026-11-20-memory-recall-bm25-first/` (archive `0b84e35`).
- **Orden nuevo de `compareRecall`:** `required → bm25 asc → anclaje → scope → memory_key`; el score BM25 pasa del último lugar al primero de los desempates.
- **Evidencia del spike:** 53 rules, 37 queries, 98 pares; nDCG@5 0.656 → 0.843, MRR@5 0.633 → 0.923; recencia y confidence resultaron inertes. Artefactos preservados en `aspec/changes/archive/2026-11-20-memory-recall-bm25-first/spike/`.
- **`buildWorkingContext` NO se tocó:** criticalKeys 7/7 con `required` real; sin presupuesto nuevo.
- **Release:** se publica en 0.41.0 (ver `## Relación con 0.41.0`).

## Relación con 0.41.0

0.41.0 (2026-11-20) es el release MINOR que publica el change archivado `memory-recall-bm25-first`: recall de `searchMemory` con BM25 primario y delta `memory-engine` coherente (recall + fallback OR-prefijo).

- **Estado:** **publicada y verificada**. Tag anotado `v0.41.0` → `5c171bced3d6a635578bb34a669d85430d126cb6` (merge de `development` en `main`). Run `publish.yml` `44781865327` = `success` (~2m20s; línea `+ @ancleto/spec@0.41.0` en el log). npm `@ancleto/spec@0.41.0`: dist-tag `latest`, gitHead `5c171bc...`, tarball HTTP 200.
- **Alcance:** sólo el orden de desempate del recall y la spec; sin cambios de schema, `buildWorkingContext` ni presupuesto del working-context.
- **Detalle:** orden `required → bm25 ascendente → anclaje → scope → memory_key`; evidencia del spike en la sección anterior.

## Seguimiento — presupuesto del working-context (MEM-05)

- **Estado:** **publicada y verificada en 0.42.0** (release MINOR). Change **implementado y archivado** en `aspec/changes/archive/2026-11-20-memory-working-context-budget/`. Tag anotado `v0.42.0` → `c6319c8a61212dbb5091b4789cce5326a6681cd2` (merge de `main`). Run `publish.yml` `44808502480` = `success` (línea `+ @ancleto/spec@0.42.0`). npm `@ancleto/spec@0.42.0`: dist-tag `latest`, gitHead `c6319c8...`, tarball HTTP 200.
- **Presupuesto efectivo:** `ANCLETO_WORKING_CONTEXT_TOKENS` (env) → `memory.maxTokens` (`.ancletorc`) → default `MAX_TOKENS=4000` (`src/core/memory/engine.js:10`) → `maxChars = maxTokens×4 = 16.000`; reserva 15% (máx 1500 chars). Un env definido y no vacío es override explícito: si es inválido resuelve al default y no cae a `.ancletorc` (`src/core/memory/working-context.js:109-117`).
- **Fail-closed:** `required` (criticalKeys de `.ancletorc`) se ordena primero y una regla crítica que no entra no se omite en silencio.
- **Sin tope:** `0` o `"unlimited"` (config y env) devuelven `Infinity`, que ya no cae al piso estructural (`engine.js:1022`).
- **Medición previa (motivó el cambio):** con el presupuesto anterior de 8.000 chars entraban **11/50 rules activas**; **criticalKeys 7/7** (ya pinneadas, el pin no era el gap); **viejas-25% 0/11** (se omitían por recencia). Overflow warning `"${omitted} rules omitted."`.
- **Alcance:** sin schema; cero-deps; no rompe T7/T12 (`test/working-context.test.js`) ni el literal del content-guard (`test/content-guards.test.js`); deltas en `memory-engine` (overflow, orden) y `prompt-contracts` (presupuesto).
- **Nota de conteo:** el reporte original hablaba de 89 rules; la medición encontró **53 rules activas** (+36 superseded).
- **Refs:** change archivado `aspec/changes/archive/2026-11-20-memory-working-context-budget/` y el spike previo `aspec/changes/archive/2026-11-20-memory-recall-bm25-first/spike/`.

## Relación con 0.43.1

0.43.1 (2026-11-21) estaba preparada para publicar el change archivado `ch-10-host-matrix-hardening` como PATCH por convención del repo (test + spec, sin cambio de runtime; precedentes 0.22.2, 0.26.3, 0.26.4). Estado: **NO publicada** — quedó reemplazada por 0.43.2; su tag `v0.43.1` existió sólo local (`7758d46`) y se eliminó el 2026-11-21, así que nunca llegó a npm (ver `## Relación con 0.43.2`).

**Incluye:**

- **CH-10 — matriz de hosts y operaciones de ciclo de vida:** matriz offline host × operación sobre los 8 hosts declarados (`opencode`, `claude`, `vscode`, `antigravity`, `cursor`, `roo`, `copilot`, `commandcode`) × `init`/`install`/`update`/`upgrade`/`import --repair` sin bundle; verifica destino nativo por asset, cobertura soportada, MCP por host, templates `LOCKED`/`EXTENSIBLE`, idempotencia y no destrucción, y deriva de manifiesto entre `init`/`upgrade` repetidos, sin host real, sin binarios de host y sin red.
- **Spec:** requirement `ADDED` «Matriz de hosts y operaciones de ciclo de vida» en `agent-install-routing`, 11 scenarios, promovido a la spec canónica.
- **Selección de tests:** los cambios en `src/cli/**`, `commands/**` y `templates/**` seleccionan la matriz por affected-set.
- **Sin cambios de runtime, comandos ni flags.**

**Validación:**

- `npm test`: 1530 tests, 1525 pass, 0 fail, 5 skip preexistentes.
- `npm run lint`: passed.
- `format` / `typecheck`: `not-configured`.

**Commits:** `d96ad1a`, `1214a60`, `300eeaf`, `298655e`, `0ca8db7`; archive en `aspec/changes/archive/2026-11-21-ch-10-host-matrix-hardening/`.

**Memoria:** lección registrada (`tier-model-test-oracle`).

**Seed:** `STALE` / `impact: minor` — deriva anotada, no regenerada.

**Pendiente tras 0.43.1:** CH-09c–d evaluados el 2026-11-21 y no disparados (drift=0; 957 refs / ~230 ms), quedando como triggers de reapertura; #6 quedó cerrado el 2026-11-21 como cubierto/refutado (detalle en «Relación con 0.23.0», ítem F).

## Relación con 0.43.2

0.43.2 (2026-11-21) es el release PATCH efectivamente publicado; supersede a 0.43.1, que nunca se publicó. Sin cambios de runtime, comandos ni flags.

**Incluye (además de CH-10, que viajó en la versión 0.43.1 no publicada):**

- Evaluación de CH-09c/CH-09d (2026-11-21): no disparados (drift=0; 957 refs / ~230 ms).
- Regeneración del technical seed (2026-11-21).
- Cierre del ítem #6 como cubierto/refutado.
- Descarte de MEM-05g y CH-09e por decisión del owner (2026-11-21).

**Release:**

- `package.json`, `package-lock.json` y `CHANGELOG.md` en `0.43.2`.
- Merge de `development` a `main` (`27a57cf`, "chore(release): merge development into main (0.43.2)").
- Tag anotado `v0.43.2` → `27a57cf`, presente en remoto.
- npm `@ancleto/spec@0.43.2`: dist-tag `latest`, `gitHead` `27a57cf`, tarball HTTP 200. **Publicada y verificada.**

**Nivelación de ramas (2026-11-21):**

- `development` y `main` niveladas en el mismo commit (`ae17910`, merge "chore: sincronizar main con development (post 0.43.2)") y pusheadas a `origin` por fast-forward, sin `--force`.
- El tag local huérfano `v0.43.1` se eliminó localmente; no existía en remoto.

**Pendiente tras 0.43.2:** CH-09c–d quedan como triggers de reapertura (no disparados); CH-07 NO-GO hasta tener workload etiquetado + métricas; `jev-spec` AUC (Lucas, parkeado); extensión VS Code diferida.

## Refutados / NO-OP

- **CH-13 (deriva del catálogo de modelos) — REFUTADO / NO-OP (2026-11-19):** no hay deriva. `src/core/tier-models.js` (`TIERS.normal.reviewer` = `opencode-go/qwen3.8-max`; tiers normal/mínimo/gratis resuelven) y `profiles/test/agents/reviewer.md:4` (`opencode-go/qwen3.8-max`) declaran IDs válidos; `MUSE_SPARK_MODEL` ya no existe en `src/`. Catálogo y guard ya existían: `src/core/model-catalog.json` (211 IDs), `src/core/model-catalog.js`, `scripts/refresh-model-catalog.mjs` y guard en `test/model-catalog.test.js:107-120`. `opencode models` (1.19.4) exit 0 con 255 IDs: los 6 IDs únicos declarados resuelven todos. Change archivado en `aspec/changes/archive/2026-11-04-ch-13-model-catalog-integrity/`. Sin bump/tag/publish.

## Documentación externa — wiki del repositorio (2026-11-28, sin release)

- **Hecho:** se inicializó la GitHub Wiki del repositorio (`https://github.com/damianarganaras/spec/wiki`), repo git separado `spec.wiki.git`. Páginas: `Home`, `Instalacion`, `Ciclo-SDD`, `Comandos-CLI`, `Memoria-Persistente`, `Descubrimiento-Tecnico`, `Agentes-y-Skills`, `Desarrollo`, más `_Sidebar` y `_Footer`. Contenido derivado de `README.md`, `PRODUCT.md`, `AGENTS.md` y el seed técnico; actualizado a 0.43.2 (incluye `ancleto judge`, `memory status`, `memory repair refs` y `--force-critical`).
- **Descartado:** no se duplicó el seed completo en la wiki ni se movió documentación desde `docs/`; la wiki es una puerta de entrada y la fuente de verdad sigue en el repo.
- **Queda:** mantener la wiki cuando cambien comandos, hosts, tiers o contratos; evaluar enlazarla desde `README.md` y agregar una página de FAQ si surge.


## Change archivado — `test-automation-skill` (2026-11-30, sin release)

- **Hecho:** Playwright como capacidad independiente del perfil (`--with-playwright` / `--no-playwright` / `--playwright-browser`, `.ancletorc.playwright`, MCP `npx -y @playwright/mcp@latest --browser <b>`, binario del navegador fail-soft, sin mutar `package.json`); skill tool-agnostic `cleto-test` (`/cleto-test`) con detección de herramienta y fases plan/generate/heal/coverage; bloque `LOCKED: test-automation` en `templates/AGENTS.md` para que `propose`/`spec-writer` planeen E2E cuando sea viable; deprecación del perfil `test` a alias retrocompatible. Bug corregido: `--no-playwright` ahora elimina la entrada MCP huérfana (el merge normal es no destructivo). Archivado en `aspec/changes/archive/2026-11-30-test-automation-skill/`; `specs merge` ok con 24 canónicos; 4 decisiones promovidas a memoria; seed regenerado (`STALE`/material → `READY` real). `npm run lint` limpio, `npm test` 1539 pass / 0 fail / 4 skipped.
- **Descartado:** no se eliminó el perfil `test` (queda por un change de seguimiento); no se agrega `@playwright/test` como dependencia del proyecto.
- **Queda:** nada pendiente: release 0.44.0 publicada, `--no-mcp` + Playwright resuelto (no habilita), perfil `test` eliminado y wiki actualizada.

## Change archivado — `remove-test-profile` (2026-11-30, release 0.44.0 vía PR #34)

- **Hecho:** eliminado el perfil `test` (`--profile`, `profiles/test/`, `scaffoldTestspec`, overlay tester/reviewer y comandos `cleto-test-*`); `cleto-test` es el único camino. `.ancletorc` con `profile: "test"` migra a `general` con aviso; `--profile` falla con mensaje que apunta a `/cleto-test`. `--no-mcp` ya no habilita Playwright. Specs: `test-profile` eliminada, referencias retiradas de `agent-model-tiers`, `skill-frontmatter-adapters` y `project-portability`. Archivado en `aspec/changes/archive/2026-11-30-remove-test-profile/`; 1 decisión promovida; `npm test` 1529 pass / 0 fail. Release **0.44.0** preparada en PR #34 (`feat/test-automation-playwright` → `main`).
- **Descartado:** no se mantuvo el alias del perfil.
- **Queda:** nada pendiente: PR #34 y #35 mergeados; release **0.44.0 publicada** (run `publish.yml` `46546319133` `success`, `+ @ancleto/spec@0.44.0`, GitHub Release creada; propagación del CDN de npm puede demorar); technical seed regenerado y `READY`; wiki actualizada.

## Change cerrado — `npm-trusted-publishing-oidc` (2026-12-14, sin release)

- **Hecho:** publicación CI de `@ancleto/spec` migrada a npm Trusted Publishing (OIDC) — `chore(ci)` commit `4f0ed46` + guard de regresión `b97670e`; docs alineadas (`docs/technical-discovery/setup.md`, `integrations.md`); guard de regresión `test/publish-workflow.test.js` + coupling en `test/affected-tests.json`; tests/lint/`specs check` verdes; review aprobado.
- **Descartado / excluido (fuera de alcance):** sin bump de `package.json`, sin tag `v*`, sin `gh workflow run publish.yml`, sin tocar el secreto `NPM_TOKEN` y sin cambios JEV.
- **Pendiente (fuera de alcance):** configurar Trusted Publisher del repo + workflow `publish.yml` en npmjs.com; confirmar el handshake OIDC real en el próximo release con tag `v*`; cortar `v0.44.1` sólo después de esa configuración; eliminar el secreto `NPM_TOKEN` de GitHub sólo después del primer publish OIDC exitoso.
- **Bloqueado por política de runtime (push/PR/merge):** `git push` está denegado para todos los agentes, por lo que no se pudo pushear la rama ni abrir/mergear el PR. La rama `chore/npm-trusted-publishing-oidc` queda lista localmente con commits hasta `d191ceb`; `main` permanece en `7b37256`; `development` no pudo alinearse hasta que el merge aterrice. El host/usuario debe pushear la rama, abrir y mergear el PR contra `main` y luego alinear `development`.
- **Seed:** `ancleto discovery --check` reportó `STALE` / `impact: material` (`SEED_ACTION_REQUIRED: regenerate`); regeneración pendiente de aprobación explícita, no ejecutada.

## Ola 0 — baseline eval-driven e higiene de repo (2026-12-15, rama `chore/ola0-baseline-hygiene`, sin push)

- **Hecho:** `scripts/eval-baseline.mjs` (snapshot T1 read-only: métricas OpenCode tolerantes a fallos, capabilities/changes archivados, tamaños de assets, working-context y `discovery --check`; Q=0.90 con origen) + `test/eval-baseline.test.js`; `test/affected-tests.json` (coupling del script); docs `README.md` y `optimizacion-de-tokens.md` (working-context se escribe en disco y se lee por herramienta, no se inyecta por request); `AGENTS.md` bloque `LOCKED: test-automation` materializado por `node src/cli/index.js upgrade`; mirrors (`.opencode/**`, `.ancletorc`, `.ancleto/machine-env.md`, `.ancleto/working-context.md`) regenerados; versión `0.44.1` y modelos `opencode-go/deepseek-v4.1-flash`.
- **Validación:** `npm run lint` ok; `npm test` 1569 tests / 1564 pass / 5 skipped / 0 fail; `specs check` 0 faltantes / 0 huérfanos; `discovery --check` exit 0 `STALE`/material (12 changedAreas, 2 materialReasons, 11 affectedDocs; seed no regenerado); `format` not-configured; `@reviewer` APPROVE (0 críticos, 0 warnings, 2 sugerencias no bloqueantes).
- **Snapshot T1:** fuera del repo en `C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola0/baseline-t1.json` y `.md`.
- **Queda:** Olas 1–2 pendientes de ejecución; push/PR pendiente del host (push denegado a agentes); seed no regenerado.

## Ola 1 Bloque 1 — `discovery` extraído y recalibrado (2026-12-15, rama `feat/ola1-discovery-extract-recalibrate`, change `ola1-discovery-extract-recalibrate`)

- **Hecho:** lógica pura de frescura extraída a `src/core/discovery-freshness.js`, comando a `src/cli/commands/discovery.js` y `flagValue` compartido en `src/cli/lib/flags.js`; `discovery --check` recalibrado con `isStructuralArea` (sólo áreas nuevas/eliminadas, con set explícito de directorios no estructurales como `docs`; archivos raíz no materiales ya no disparan `material`); gate CI opt-in `--gate` (bloquea `MISSING` y `STALE` con `impact: material`) y `--allow-stale` (exit 0 con `acknowledged: true`); delta `MODIFIED` de `cli-diagnostics` (2 requirements) mergeado a `aspec/specs/cli-diagnostics/spec.md` vía `specs merge` (`specs check` ok, 0 faltantes / 0 huérfanos); `test/support/cli.js` para helpers de test.
- **Descartado:** filtrar archivos individuales por área, cambiar `isMaterialFile` o agregar `ruleVersion: 3` / esquema nuevo de estado; bloquear también `PARTIAL`, hacer bloqueante el default o exigir `--gate` para reportar; mover todo discovery a un único módulo CLI, duplicar `flagValue` dentro de discovery o extraer helpers de test fuera de `test/support/`.
- **Queda:** cerrar tareas pendientes de `tasks.md` (evidencia de gates 0.1–0.3 y 4.2, `@reviewer APPROVE` 4.7, archivo/move del change 4.9, `reporte.md`/handoff 4.10); promoción de las 3 decisiones (`ola1-discovery-*`) sigue en `Estado: propuesto`; seed `STALE`/`impact: minor` no regenerado (regeneración sólo con aprobación explícita); `docs/BACKLOG_REINGENIERIA_MEMORIA_FIRST.md` sin ítem de esta Ola; push/PR pendiente del host.

## Ola 1 Bloque 2 — `memory` extraído y working-context compacto (2026-12-15, rama `feat/ola1-memory-compact-context`, change `memory-extract-compact-context`)

- **Hecho:** extracción Strangler Fig del bloque `memory` a `src/cli/commands/memory.js` con 0 deps; tests movidos a `test/cli-memory.test.js` + `test/affected-tests.json`; `buildWorkingContext` compacto (7 críticas en prosa fail-closed, resto índice `- [key]`, overflow literal sólo extremo); CLI `memory search` (`preview`/`--expand`/`--keys`/`--required`/`--json`, read-only) y `memory record` (`source: "cli:record"`, refs fail-closed); MCP 3 tools intacto; change archivado en `aspec/changes/archive/2026-12-15-memory-extract-compact-context/`; commits `e7f30a2` (implementación + artifacts), `875e844` (tests modularidad + amendment), `2e4febe` (fix `memory search` preview + deltas), `98ea871` (archive + sync specs), base `origin/main` `976fa95`, sin push ni release (Marley hará push/PR/merge).
- **Métricas vs T2 (`976fa95`):** `src/cli/index.js` 5,490 → 4,519 líneas (-971, -17.69%; 195,765 B UTF-8); `test/cli.test.js` 8,449 → 7,540 líneas (-909, -10.76%; 368,094 B UTF-8); `.ancleto/working-context.md` 16,188 → 6,097 B UTF-8 (-10,091 B, -62.34%; 75 líneas), regenerado con el renderer compacto vía `node src/cli/index.js memory context --out .ancleto/working-context.md`: 7 reglas críticas en prosa completa + 48 entradas índice `- [key]` sin prosa, sin `<ContextOverflowWarning>` real (sólo mención literal en la prosa de `content-guard-literal-overflow-warning`).
- **Validación:** format `not-configured`; `npm run lint` exit 0; suite completa `1615 tests, 1610 pass, 0 fail, 5 skipped, 366106.873 ms`; `@reviewer` APPROVE tras corregir 1 CRITICAL + 2 WARNING; `specs merge`/`specs check` verdes (24 specs canónicos); gates post-archive re-ejecutados al cierre.
- **Seed:** `STALE`/`impact: material` (11 affectedDocs; áreas `.ancleto-writer.json` y `package-lock.json` eliminadas), no regenerado por restricción del brief.
- **Queda:** push/PR/merge a cargo de Marley (push denegado a agentes, sin release); regeneración del seed sólo con aprobación explícita.

## Ola 1 Bloque 3 — guards `C2` semánticos y contenido de mirrors en `ancleto check` (2026-12-15, rama `feat/ola1-guards-c2-mirrors-check`, change `ola1-guards-c2-mirrors-check`)

- **Hecho:** 51 guards `C2` de `test/content-guards.test.js` (sobre `agents/orchestrator.md` y `templates/AGENTS.md`) migrados a asserts semánticos, de contrato CLI/frontmatter o anclas estables, conservando la garantía y la mutación de cada guard; `ancleto check` compara el contenido de los mirrors `.opencode/` de `agents`, `commands` y `skills` contra la fuente canónica procesada para host/tier y emite el aviso advisory `⚠ <ruta> (contenido diverge de la fuente canónica; corré 'ancleto upgrade' para regenerarlo)` sin alterar exit code ni el reporte de faltantes/huérfanos; test nuevo `test/cli-check-mirrors.test.js` (drift en `agents`/`commands`/`skills`, estado sincronizado sin avisos, transformación legítima host/tier sin falso positivo, exit code preservado, huérfano no reportado como drift) + coupling `src/cli/**` en `test/affected-tests.json`; commit `21a983c` (base `origin/main` `d251532`, sin push ni release); deltas `cli-diagnostics` y `prompt-contracts` sincronizados en `aspec/specs/` (fase A); change en `aspec/changes/ola1-guards-c2-mirrors-check/` pendiente de archivo (move a `aspec/changes/archive/`).
- **Baseline T4 (read-only, exit 0):** `C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola1-guards/baseline-t4-guards.json` y `.md`; HEAD `21a983c`; `capabilities` 24, `changes archivados` 101; tamaños: `agents/orchestrator.md` 455 líneas / 52,250 B, `src/cli/index.js` 4,578 líneas / 198,577 B, `test/content-guards.test.js` 3,098 líneas / 134,723 B, `test/cli.test.js` 7,540 líneas / 368,094 B, `.ancleto/working-context.md` 75 líneas / 6,097 B; working-context 7 reglas incluidas, 0 omitidas, `truncated=false`; `discovery --check`: `STALE`/`impact: minor` (13 `changedAreas`, 11 `affectedDocs`, sin `materialReasons`).
- **Seed:** `STALE`/`impact: minor`, no regenerado por restricción del brief.
- **Queda:** archivar el change (move a `aspec/changes/archive/YYYY-MM-DD-ola1-guards-c2-mirrors-check/`) y push/PR/merge a cargo de Marley (push denegado a agentes, sin release); regeneración del seed sólo con aprobación explícita. **Ola 1 (Bloques 1, 2 y 3) completa.**

## Ola 2 Bloque 1 — `slim orchestrator.md` a skills on-demand (2026-12-15, rama `feat/ola2-slim-orchestrator`, base `origin/main` `c79cd6d`, change `slim-orchestrator-on-demand-skills`)

- **Hecho:** `agents/orchestrator.md` recortado de 52,250 B / 455 líneas a 23,838 B / 250 líneas (-28,412 B / -54.38%, -205 líneas / -45.05%) extrayendo la prosa operativa a 9 skills on-demand bajo `skills/ancleto-orchestrator-{path-a,path-b,team-memory,explore,seed,communication,machine-env,intake,triage}` con frontmatter conforme y punteros explícitos; núcleo contractual, headings/tokens de guards, envelopes, checkpoints, validación declarativa, working-context y orden de archive intactos; `test/content-guards.test.js` verde sin cambios en los guards ni `eslint-disable`; delta `ADDED` en `prompt-contracts`; mirrors `.opencode/` regenerados con `ancleto upgrade` (0 drift en `check`).
- **Validación:** `npm run lint` exit 0; suite completa `node --test "test/*.test.js"` 1620 tests / 1615 pass / 0 fail / 5 skipped / 380265.9694 ms; `ancleto check` 0 faltantes / 0 huérfanos sin drift de contenido; `specs check` 24 specs verdes; `discovery --check` exit 0 `STALE`/`impact: minor` (sin regenerar); format `not-configured`; Snapshot T5 en `C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola2-slim/baseline-t5-slim.{json,md}` (`agents/*.md` total 1,663 líneas / 119,837 B vs 1,868 / 148,249 B: -205 líneas / -28,412 B, -19.17%).
- **Seed:** `STALE`/`impact: minor` (15 `changedAreas`, 11 `affectedDocs`), no regenerado por restricción del brief.
- **Queda:** revisión `@reviewer`, archive/sync del delta, push/PR/merge y handoff a cargo del orquestador/Marley (push denegado a agentes, sin release); **Ola 2 Bloque 2 pendiente**; regeneración del seed sólo con aprobación explícita.

## Ola 2 Bloque 2 — `ancleto guard` (Capa 1 CLI determinista) y piloto opt-in de plugin OpenCode (2026-12-16, rama `feat/ola2-guard-cli-opencode-pilot`, base `origin/main`, change `ancleto-guard-cli-opencode-pilot`)

- **Hecho:** `src/core/guard.js` puro y determinista (0 deps, sin I/O) con las 5 reglas (validación declarativa desde `PRODUCT.md` → `## Project Commands`; commit acotado/no-push/ramas protegidas/file-set; destructivos y borrado protegido; idioma/keywords canónicos SDD; frescura del seed reutilizando `discovery --check`); `src/cli/commands/guard.js` reutiliza `flagValue`, soporta reporte legible, `--json`, exit code 0/no-cero, `--help`/`-h` sin escrituras, read-only, conectado al dispatch y `SUBCOMMAND_HELP` de `src/cli/index.js`; piloto opt-in bajo `plugins/opencode/` (V1 `server()` + V2 `setup()`, hook `tool.execute.before` solo shell, delega en `ancleto guard`, fail-open, sin mutar prompts/tools ni activarse por defecto); tests `test/guard.test.js`, `test/cli-guard.test.js`, `test/guard-plugin.test.js` + couplings en `test/affected-tests.json`; `README.md` documenta `ancleto guard` y el piloto opt-in.
- **Validación:** ver reporte de la tarea (tests acotados guard/CLI/linter/test-selection/delta-spec, `specs check --change ancleto-guard-cli-opencode-pilot`, `discovery --check` read-only, `npm run lint`); sin cambios en `aspec/specs/**`, `docs/technical-discovery/**`, `JEV/**`, `aspec/changes/ancleto-vscode-extension/**` ni versión de `package.json`.
- **Seed:** estado observado en `discovery --check` sin regenerar.
- **Queda:** revisión `@reviewer`, archive/sync de deltas, push/PR/merge a cargo de Marley (push denegado a agentes, sin release). Con Bloques 1 y 2 cerrados, **Ola 2 queda completa**.

## Plan 10x — Change 1 — `ancleto-pack-context-compiler` (`ancleto pack` + plugin guard always-on) (2026-12-28, rama `feat/ancleto-pack-context-compiler`, change archivado en `aspec/changes/archive/2026-12-28-ancleto-pack-context-compiler/`)

- **Hecho:** compilador determinista `ancleto pack` (`src/core/context-pack.js`, `src/cli/commands/pack.js`, dispatch/help en `src/cli/index.js`) con 8 secciones en orden fijo (`STATE`, `SPECS`, `MEMORY`, `ENV`, `DIFF`, `FILES`, `CHECKS`, `SEED`), presupuesto en tokens (`truncated`/`omitted` explícitos, fallback `--scope`), parseo `git status --porcelain -z` con `core.quotepath=false` (renames y paths con espacios/no-ASCII), `SEED` en proceso vía `discovery-freshness` sin spawnear discovery, y reutilización de `affected-set`, `memory/engine`, `machine-env` y `guard.parseProjectCommands`; plugin OpenCode `plugins/opencode/ancleto-guard.js` always-on cableado en `opencode.json` del repo, materializado idempotentemente por `install`/`upgrade` en `.opencode/plugins/` (solo host `opencode`), drift/ausencia en `check`, runner Node resuelto en hosts Bun/compilados (`ANCLETO_NODE`/PATH), error estructurado al bloquear y fail-open ante salida inválida; allowlists `ancleto pack*` en `@technical-discovery`, `@coder`, `@tester`, `@documenter` y `@technical-seed-writer` (denies de metacaracteres/encadenamiento solo en `@technical-discovery`, denies de push/ramas protegidas preservados por last-match-wins); docs en `README.md`, `README.es.md` y `plugins/opencode/README.md` (incluye medición real de overhead); tests `test/context-pack.test.js`, `test/cli-pack.test.js`, `test/guard-plugin.test.js`, `test/host-matrix.test.js`, `test/content-guards.test.js`, `test/test-selection.test.js` + couplings en `test/affected-tests.json`.
- **Commits:** rebasados sobre `origin/main` `3ce2fb4` (preserva release `0.46.0` y seed regenerado de main): `74d0929` (implementación + artifacts), `2ba74e1` (fix runner Bun/fail-open), `ab0dbee` (git parsing/SEED en proceso/allowlists/docs), `7af9f7b` (denies de metacaracteres acotados a `@technical-discovery`), `4dcb436` (archive/sync/backlog), `05dd588` (sección CHANGELOG `0.47.0`), más commit de renumber `chore(release): 0.47.0`.
- **Archive/specs/memoria:** change movido a `aspec/changes/archive/2026-12-28-ancleto-pack-context-compiler/`; deltas sincronizados en `aspec/specs/context-pack/spec.md` y `aspec/specs/opencode-guard-plugin/spec.md`; 5 decisiones promovidas a la memoria antes del move; seed de `origin/main` (`0.46.0`, commit `e525724`) preservado sin regenerar en este change; tras rebasar esta rama `discovery --check` reporta `STALE`/`impact: material` pendiente de decisión de regeneración (no bloquea esta entrega).
- **Validación:** `npm run lint` verde; suite completa `npm test` (sobre `origin/main` `3ce2fb4`) 1712 tests / 1707 pass / 0 fail / 5 skipped; targeted `content-guards`/`context-pack`/`cli-pack`/`guard-plugin`/`host-matrix` verdes; `specs check` y `ancleto check` (0 faltantes, 0 huérfanos) verdes; `npm pack --dry-run` con `plugins/` incluido y versión `0.47.0`.
- **Descartado:** regenerar el seed en este change, agregar dependencias de runtime, tocar `JEV/**` o `aspec/changes/ancleto-vscode-extension/**`.
- **Pendiente:** Plan 10x Changes 2–5; push/PR/merge/tag `v0.47.0` y publicación npm `@ancleto/spec@0.47.0` a cargo de Marley (agentes no hacen push/publish; la rama `feat/ancleto-pack-context-compiler` está rebasada sobre `origin/main` `3ce2fb4` y aún no tiene upstream en `origin`); seed `STALE`/`impact: material` tras el rebase (base regenerada de main preservada, no regenerada en este change) — con el plugin always-on el guard bloquea comandos shell de OpenCode en este repo hasta regenerarlo (decisión explícita pendiente).
