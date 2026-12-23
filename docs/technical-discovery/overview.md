---
node: overview
kind: overview
read_when: "qué es el proyecto, cómo está armado, componentes y flujos principales"
generatedAt: 2026-12-23T15:04:39.335Z
pluginVersion: 0.46.0
skillVersion: '2.3'
---

# Overview

## Propósito

`@ancleto/spec` es una CLI de desarrollo asistido por IA bajo **Spec-Driven Development**. Vive
dentro del IDE del usuario y cumple tres funciones (`PRODUCT.md`, `README.md`):

1. **Especificar**: ciclo de changes `/cleto-*` con artifacts en `aspec/`.
2. **Descubrir**: mapa topológico del repositorio + empaquetado de contexto (Repomix) + seed
   técnico navegable, con un guard determinístico para validar acciones y cierres.
3. **Recordar**: memoria persistente de reglas y decisiones en `.ancleto/memory.db` (SQLite +
   FTS5), con tools MCP y un working-context compacto.

Restricciones de diseño: **cero dependencias de runtime**, **Node ≥ 24** y control explícito de
costo por tiers (`normal`, `minimo`, `gratis`).

## Arquitectura en una vista

```text
usuario / agente (host con MCP ancleto-memory)
      │
      ▼
src/cli/index.js  ── dispatch de subcomandos, instalación y ciclo de vida
      │   ├── src/cli/commands/memory.js     handlers de memoria (0.45.0)
      │   ├── src/cli/commands/discovery.js  discovery y check (0.45.0)
      │   ├── src/cli/commands/guard.js      ancleto guard (0.45.0)
      │   ├── src/cli/lib/flags.js           parseo compartido de flags
      │   └── src/cli/ui.js                  banner y menús TTY
      │
      ├── src/core/adapters/        frontmatter por host
      ├── src/core/discovery*       topología, globs, estado y frescura del seed
      ├── src/core/repomix-tier.js  presupuesto de tokens por tier
      ├── src/core/affected-set.js  grafo de imports y dependientes
      ├── src/core/test-selection.js plan de tests fail-closed
      ├── src/core/specs-merge.js   merge de delta specs + bootstrap ADDED-only
      ├── src/core/guard.js         evaluación pura de 5 reglas deterministas
      ├── src/core/machine-env.js   machine-env.md (shell/EOL/tools)
      ├── src/core/model-*.js       catálogo, declaraciones y tiers
      ├── src/core/judge.js         adaptador advisory a jev-spec
      └── src/core/memory/**        motor SQLite/FTS5, tools MCP, working-context y operaciones

plugins/opencode/ancleto-guard.js  plugin piloto opt-in (no lo instala el CLI)
```

El paquete publica una **superficie instalable** (`package.json` → `files`): `agents/` (10
subagentes), `commands/` (17 comandos), `skills/` (31 skills), `templates/` (`AGENTS.md`,
`PRODUCT.md`) y `src/`. **No** existe `profiles/` desde 0.44.0: `cleto-test` es el único camino de
automatización de tests. `plugins/opencode/` es un directorio del repo, opt-in, fuera de `files`.

## Componentes

| Componente | Rol | Entry point |
| --- | --- | --- |
| CLI y ciclo de vida | `init`, `install`, `update`, `upgrade`, `import`, `export`, `check`, `doctor`, `projects` | `src/cli/index.js` (4.608 líneas) |
| Comandos extraídos | `memory`, `discovery`, `guard` y flags compartidos | `src/cli/commands/*.js`, `src/cli/lib/flags.js` |
| Instalador multi-host | Materializa assets, adapta frontmatter, escribe MCP y aplica tiers | `src/cli/index.js`, `src/core/adapters/frontmatter.js` |
| Capacidad Playwright | Flags, wizard, `playwright: {enabled,browser}` en `.ancletorc`, MCP y binario del navegador | `src/cli/index.js` |
| Skill de test automation | `cleto-test` tool-agnostic: detecta framework y corre plan/generate/heal/coverage | `skills/cleto-test/SKILL.md`, `commands/cleto-test.md` |
| Matriz de hosts (verificación) | Prueba offline de 8 hosts × `init`/`install`/`update`/`upgrade`/`import --repair` | `test/host-matrix.test.js` |
| Guard determinístico | Evalúa 5 reglas (validación declarativa, commit/push/ramas, no-delete, idioma/keywords, frescura) | `src/core/guard.js`, `src/cli/commands/guard.js` |
| Plugin OpenCode | Shim opt-in fail-open que delega shells en `ancleto guard` | `plugins/opencode/ancleto-guard.js` |
| Discovery | Mapa topológico, estado, impacto, frescura y pack Repomix | `src/core/discovery.js`, `src/core/discovery-freshness.js`, `src/core/discovery-state.js`, `src/cli/commands/discovery.js` |
| Memoria | Motor SQLite/FTS5, supersesión, refs, recall BM25-first, MCP y operaciones | `src/core/memory/**`, `src/cli/commands/memory.js` |
| Working-context | Render compacto (críticas en prosa + índice) y presupuesto configurable | `src/core/memory/working-context.js` |
| Modelos | Catálogo commiteado, declaraciones versionadas y resolución por tier | `src/core/model-catalog.js`, `src/core/model-declarations.js`, `src/core/tier-models.js` |
| Specs | Validación de specs canónicas y merge de deltas | `src/core/specs-merge.js` |
| Cambios | Artefactos SDD activos, archivados y backlog de release | `aspec/changes/**`, `aspec/specs/**`, `aspec/backlog.md` |
| Baseline técnico | Baseline read-only previo a optimizaciones y snapshot eval | `docs/baseline/CH-00-2026-11-20.md`, `scripts/eval-baseline.mjs` |
| Juez advisory | Envoltorio read-only de `jev-spec` | `src/core/judge.js` |

## Flujos principales

### 1. Instalar o actualizar el framework

`ancleto install` / `init` / `upgrade` resuelven el host activo, copian los assets a su layout
nativo, adaptan el frontmatter, mergean los bloques `LOCKED` de los templates, configuran el MCP
del host, aplican el tier de modelos y escriben el manifiesto `.ancletorc`. `upgrade` no aplica
tier: materializa la fuente canónica. Desde 0.43.1 el contrato se verifica con
`test/host-matrix.test.js` (offline, 8 hosts × 5 operaciones). Desde 0.44.0 no existe `--profile`:
se rechaza con exit 1 y todo manifiesto se escribe con `profile: 'general'`. Desde 0.45.0
`ancleto check` detecta además **drift de contenido en mirrors** `.opencode/` con aviso advisory.
Evidencia: `src/cli/index.js` (`install`, `initProject`, `rejectProfileFlag`),
`src/core/adapters/frontmatter.js`, `test/host-matrix.test.js`, `test/cli-check-mirrors.test.js`.

### 2. Descubrir el repositorio

`ancleto discovery --check` calcula el estado del seed comparando hashes por área; `discovery
--compress` produce **un** pack Repomix del repositorio y persiste el estado. La lógica pura de
frescura vive en `src/core/discovery-freshness.js` y el comando en `src/cli/commands/discovery.js`
(extraídos en 0.45.0). `--check` admite `--gate` (exit no-cero ante `MISSING` o `STALE` material) y
`--allow-stale` (lo acusa con `acknowledged: true`). La skill `ancleto-technical-discovery`
escribe el seed en `docs/technical-discovery/` y `seed-map.json`. Evidencia:
`src/core/discovery*.js`, `src/cli/commands/discovery.js`, `aspec/specs/cli-diagnostics/spec.md`.

### 3. Recordar reglas y decisiones

Las tools MCP (`searchMemory`, `recordRule`, `recordDecision`) leen y escriben
`.ancleto/memory.db`. Cada `memory_key` tiene un nodo activo y un historial `superseded`; las
escrituras pasan por validación de refs y rechazo de secretos. El recall ordena por **BM25
ascendente** después de las `required`; el bloque `<ProjectMemoryRules>` usa un presupuesto
**configurable** (default 4000 tokens). Desde 0.45.0 el bloque es **compacto**: reglas críticas en
prosa completa y resto como índice `- [memory_key]`; el overflow sólo aparece si ni el índice
entra. El CLI sumó `memory search` (read-only, preview/`--expand`/`--keys`/`--required`) y `memory
record` (source `cli:record`, refs fail-closed, refresh del working-context), en
`src/cli/commands/memory.js`. Evidencia: `src/core/memory/engine.js`,
`src/core/memory/working-context.js`, `src/cli/commands/memory.js`,
`aspec/specs/memory-engine/spec.md`, `aspec/specs/memory-ops/spec.md`.

### 4. Ciclo de cambio SDD

`/cleto-*` crea y completa artifacts en `aspec/changes/<name>/`; `specs merge` aplica deltas
`ADDED/MODIFIED/REMOVED/RENAMED` sobre las specs canónicas y, desde `specs-merge-bootstrap-canonical`
(2026-12-23), **crea** `aspec/specs/<capability>/spec.md` cuando la capability no existe y el delta
es exclusivamente `ADDED` con al menos un requirement (con `## Purpose` en `TBD`); otros deltas
sobre capability ausente siguen fail-closed. El archive promueve decisiones aprobadas a la memoria
y rutea el sync por `ancleto specs merge`. Evidencia: `src/core/specs-merge.js`,
`skills/ancleto-archive/SKILL.md`, `aspec/specs/spec-sync/spec.md`,
`aspec/changes/archive/2026-12-23-specs-merge-bootstrap-canonical/`.

### 5. Automatizar tests (capacidad Playwright + skill `cleto-test`)

Habilitar Playwright (`--with-playwright`, o el wizard en TTY) persiste
`playwright: { enabled, browser }` en `.ancletorc`, registra el MCP `playwright`
(`npx -y @playwright/mcp@latest --browser <b>`), descarga el binario del navegador
(`npx playwright install <b>`, fail-soft) y **no** agrega dependencias al proyecto. Con
`--no-mcp` la capacidad no se pregunta ni se habilita y `--with-playwright` se ignora con aviso.

La skill `cleto-test` (comando `/cleto-test`) detecta la herramienta de test declarada
(`.ancletorc.playwright.enabled`, `PRODUCT.md ## Project Commands`, `package.json`/configs) y
ejecuta `plan`/`generate`/`heal`/`coverage`; Playwright es un adapter soportado, no un requisito.
El bloque `LOCKED: test-automation` de `templates/AGENTS.md` hace que `propose`/`spec-writer`
agreguen tareas E2E solo si hay herramienta, comportamiento web visible y app arrancable. Evidencia:
`src/cli/index.js` (`buildDefaultMcp`, `resolvePlaywrightConfig`, `rejectProfileFlag`),
`skills/cleto-test/SKILL.md`, `commands/cleto-test.md`, `templates/AGENTS.md`.

### 6. Validar acciones con `ancleto guard`

`ancleto guard` evalúa de forma read-only y determinista 5 reglas: validaciones declarativas (sin
bypass silencioso), commit acotado/no-push/ramas protegidas, comandos destructivos y no-delete,
idioma/keywords canónicos en artifacts, y frescura del seed (`READY`/`STALE minor` pasan;
`MISSING`/`STALE material` bloquean). La lógica pura está en `src/core/guard.js`; el comando en
`src/cli/commands/guard.js`; `--json` devuelve `version`, `status` y `rules[]` con `findings[]`.
El plugin OpenCode `plugins/opencode/ancleto-guard.js` es opt-in y fail-open: se activa a mano en
`opencode.json(c)` (`plugins: ["./plugins/opencode"]`), intercepta `tool.execute.before` para
shells y delega en `ancleto guard --json --command <comando>`. Evidencia:
`aspec/specs/guard/spec.md`, `aspec/specs/opencode-guard-plugin/spec.md`,
`plugins/opencode/README.md`.

### 7. Elegir modelos por costo

El tier configurado se resuelve contra `src/core/model-catalog.json`; `minimo` usa cadenas de
preferencia por agente y falla explícitamente si ningún candidato está disponible. Evidencia:
`src/core/tier-models.js`, `src/core/model-catalog.js`.

### 8. Publicar una release

Un tag `v*` dispara `.github/workflows/publish.yml` (desde 0.44.1 con **Trusted Publishing/OIDC**,
sin credenciales de npm de larga vida ni `registry-url`): `npm ci` → lint → tests → `npm publish`
(omite si la versión ya existe) → Release de GitHub → canary no bloqueante del tarball. Evidencia:
`.github/workflows/publish.yml`, `aspec/specs/npm-publishing/spec.md`.

## Estado de release y del árbol

`package.json` declara `0.46.0` (release MINOR con el bootstrap de spec canónica `ADDED`-only en
`specs merge` y el seed regenerado). Los tags locales existentes son `v0.45.0` (`564df57`,
2026-12-16) y `v0.45.1` (`d3ef8ef`, 2026-12-16); `CHANGELOG.md` describe 0.45.0 como MINOR de
las Olas 0–2 (PRs #39–#44), 0.45.1 como patch del README bilingüe (PR #46) y 0.46.0 como MINOR
del bootstrap de specs. La publicación en npm de `0.46.0` no se verificó en esta generación. El
commit HEAD de referencia de esta regeneración es `2fc4074` (`chore(release): 0.46.0`). El único
change activo es `ancleto-vscode-extension` (diferido); los changes funcionales recientes están
archivados en `aspec/changes/archive/2026-12-*`.

## Límites y decisiones de frontera

- **No es una web app ni una API**: es una herramienta de línea de comandos (`PRODUCT.md`).
- El CLI es dueño del ciclo de vida; los módulos `src/core/**` son dueños de sus invariantes.
- La memoria es **cwd-scoped**: `<cwd>/.ancleto/memory.db`; el working-context es derivado.
- El presupuesto del working-context es configuración de proyecto/entorno, no estado persistido.
- La automatización de tests es una **skill** tool-agnostic; Playwright es una **capacidad**
  opcional e independiente.
- El guard determinístico es **Capa 1** read-only; el plugin OpenCode es un piloto opt-in, no una
  dependencia de instalación.
- El seed técnico es un mapa, no un inventario: ver `inventory.md` y `unknowns.md`.

## Riesgos de cambio de alto nivel

- `src/cli/index.js` concentra instalación, MCP, tiers y diagnósticos (4.608 líneas); las
  extracciones de `memory`, `discovery` y `guard` redujeron el monolito pero el acoplamiento de
  lifecycle sigue siendo alto.
- `agents/`, `commands/`, `skills/` y `templates/` son producto instalable: un cambio altera a
  todos los proyectos usuarios; el orquestador usa skills on-demand (9 skills
  `ancleto-orchestrator-*`).
- El contrato de persistencia de `src/core/memory/**` es sensible a migraciones y concurrencia.
- El modo `unlimited` del working-context puede volcar todo el corpus de reglas en cada sesión.
- `specs merge` amplía escritura a capabilities nuevas `ADDED`-only: la condición debe seguir
  fail-closed para cualquier otra operación sobre capability ausente.
- El plugin OpenCode es **fail-open** y no está instalado por defecto; un fallo del CLI avisa pero
  no bloquea la tool.
- Detalle: `decisions.md`; recorridos: `units/cli-install.md`, `units/discovery-engine.md`,
  `units/memory-engine.md`.
