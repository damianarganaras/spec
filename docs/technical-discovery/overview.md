---
node: overview
kind: overview
read_when: "qué es el proyecto, cómo está armado, componentes y flujos principales"
generatedAt: 2026-12-01T02:12:04.000Z
pluginVersion: 0.44.0
skillVersion: '2.3'
---

# Overview

## Propósito

`@ancleto/spec` es una CLI de desarrollo asistido por IA bajo **Spec-Driven Development**. Vive
dentro del IDE del usuario y cumple tres funciones (`PRODUCT.md`):

1. **Especificar**: ciclo de changes `/cleto-*` con artifacts en `aspec/`.
2. **Descubrir**: mapa topológico del repositorio + empaquetado de contexto (Repomix) + seed
   técnico navegable.
3. **Recordar**: memoria persistente de reglas y decisiones en `.ancleto/memory.db` (SQLite +
   FTS5), con tools MCP.

Restricciones de diseño: **cero dependencias de runtime**, **Node ≥ 24** y control explícito de
costo por tiers (`normal`, `minimo`, `gratis`).

## Arquitectura en una vista

```text
usuario / agente
      │
      ▼
src/cli/index.js  ── dispatch de subcomandos y toda la instalación
      │
      ├── src/cli/ui.js             banner y menús TTY
      ├── src/core/adapters/        frontmatter por host
      ├── src/core/discovery*       topología, globs, estado del seed
      ├── src/core/repomix-tier.js  presupuesto de tokens por tier
      ├── src/core/affected-set.js  grafo de imports y dependientes
      ├── src/core/test-selection.js plan de tests fail-closed
      ├── src/core/specs-merge.js   merge de delta specs
      ├── src/core/machine-env.js   machine-env.md (shell/EOL/tools)
      ├── src/core/model-*.js       catálogo, declaraciones y tiers
      ├── src/core/judge.js         adaptador advisory a jev-spec
      └── src/core/memory/**        motor SQLite/FTS5, tools MCP, working-context y operaciones
```

El paquete publica además una **superficie instalable** (`package.json` → `files`): `agents/`
(10 subagentes), `commands/` (17 comandos `/cleto-*`), `skills/` (22 skills, 36 archivos),
`templates/` (`AGENTS.md`, `PRODUCT.md`) y `src/`. Desde 0.44.0 **no** existe `profiles/`: el
overlay de test se eliminó y `cleto-test` quedó como único camino de automatización de tests.

## Componentes

| Componente | Rol | Entry point |
| --- | --- | --- |
| CLI y ciclo de vida | `init`, `install`, `update`, `upgrade`, `import`, `export`, `check`, `doctor`, `projects` | `src/cli/index.js` |
| Instalador multi-host | Materializa assets, adapta frontmatter, escribe MCP y aplica tiers | `src/cli/index.js`, `src/core/adapters/frontmatter.js` |
| Capacidad Playwright | Flags, wizard, `playwright: {enabled,browser}` en `.ancletorc`, MCP y binario del navegador | `src/cli/index.js` |
| Skill de test automation | `cleto-test` tool-agnostic: detecta framework y corre plan/generate/heal/coverage | `skills/cleto-test/SKILL.md`, `commands/cleto-test.md` |
| Matriz de hosts (verificación) | Prueba offline de 8 hosts × `init`/`install`/`update`/`upgrade`/`import --repair` | `test/host-matrix.test.js` |
| Discovery | Mapa topológico, estado, impacto y pack Repomix | `src/core/discovery.js`, `src/core/discovery-state.js`, `src/core/repomix-tier.js` |
| Memoria | Motor SQLite/FTS5, supersesión, refs, recall BM25-first, MCP y operaciones | `src/core/memory/**` |
| Working-context | Render derivado y **resolución del presupuesto configurable** | `src/core/memory/working-context.js` |
| Modelos | Catálogo commiteado, declaraciones versionadas y resolución por tier | `src/core/model-catalog.js`, `src/core/model-declarations.js`, `src/core/tier-models.js` |
| Specs | Validación de specs canónicas y merge de deltas | `src/core/specs-merge.js` |
| Cambios | Artefactos SDD activos, archivados y backlog de release | `aspec/changes/**`, `aspec/specs/**`, `aspec/backlog.md` |
| Baseline técnico | Baseline read-only previo a optimizaciones de hosts/métricas (CH-00) | `docs/baseline/CH-00-2026-11-20.md` |
| Juez advisory | Envoltorio read-only de `jev-spec` | `src/core/judge.js` |

## Flujos principales

### 1. Instalar o actualizar el framework

`ancleto install` / `init` / `upgrade` resuelven el host activo, copian los assets a su layout
nativo, adaptan el frontmatter, mergean los bloques `LOCKED` de los templates, configuran el MCP
del host, aplican el tier de modelos y escriben el manifiesto `.ancletorc`. `upgrade` no aplica
tier: materializa la fuente canónica. Desde 0.43.1 este contrato se verifica con
`test/host-matrix.test.js`, una matriz offline de 8 hosts × cinco operaciones de proyecto que no
invoca hosts reales, binarios de host ni red. Desde 0.44.0 no existe `--profile`: el flag se
rechaza con exit 1 y todo `.ancletorc` se escribe con `profile: 'general'`. Evidencia:
`src/cli/index.js` (`install`, `initProject`, `rejectProfileFlag`),
`src/core/adapters/frontmatter.js`, `test/host-matrix.test.js`.

### 2. Descubrir el repositorio

`ancleto discovery --check` calcula el estado del seed comparando hashes por área; `discovery
--compress` produce **un** pack Repomix del repositorio y persiste el estado. La skill
`ancleto-technical-discovery` escribe el seed en `docs/technical-discovery/` y `seed-map.json`.
Evidencia: `src/cli/index.js`, `src/core/discovery.js`, `src/core/discovery-state.js`.

### 3. Recordar reglas y decisiones

Las tools MCP (`searchMemory`, `recordRule`, `recordDecision`) leen y escriben
`.ancleto/memory.db`. Cada `memory_key` tiene un nodo activo y un historial `superseded`; las
escrituras pasan por validación de refs y rechazo de secretos. Desde 0.41.0 el recall ordena por
**BM25 ascendente** después de las `required`; desde 0.42.0 el bloque `<ProjectMemoryRules>` de
`.ancleto/working-context.md` usa un presupuesto **configurable** (default 4000 tokens) resuelto en
`working-context.js`; desde 0.43.0 el import exige `scope` string no vacío. 0.43.1, 0.43.2 y
0.44.0 no cambian la memoria. Evidencia: `src/core/memory/engine.js`,
`src/core/memory/working-context.js`, `src/core/memory/tools.js`,
`src/core/memory/mcp-server.js`, `src/cli/index.js`.

### 4. Ciclo de cambio SDD

`/cleto-*` crea y completa artifacts en `aspec/changes/<name>/`; `specs merge` aplica deltas
`ADDED/MODIFIED/REMOVED/RENAMED` sobre las specs canónicas; el archive promueve decisiones a la
memoria. Evidencia: `src/core/specs-merge.js`, `skills/ancleto-archive/SKILL.md`.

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
agreguen tareas E2E solo si hay herramienta, comportamiento web visible y app arrancable; si no,
registran `E2E no viable: <motivo>`.

Desde 0.44.0 el perfil `test` **ya no existe**: `cleto-test` es el único camino, `--profile` se
rechaza y un `.ancletorc` legado con `profile: "test"` se normaliza a `general` con aviso.
Evidencia: `src/cli/index.js` (`buildDefaultMcp`, `resolvePlaywrightConfig`, `rejectProfileFlag`),
`skills/cleto-test/SKILL.md`, `commands/cleto-test.md`, `templates/AGENTS.md`,
`aspec/specs/playwright/spec.md`, `aspec/specs/test-automation/spec.md`.

### 6. Elegir modelos por costo

El tier configurado se resuelve contra `src/core/model-catalog.json`; `minimo` usa cadenas de
preferencia por agente y falla explícitamente si ningún candidato está disponible. Evidencia:
`src/core/tier-models.js`, `src/core/model-catalog.js`.

### 7. Publicar una release

Un tag `v*` dispara `.github/workflows/publish.yml`: `npm ci` → lint → tests → `npm publish`
(omite si la versión ya existe) → Release de GitHub → canary no bloqueante del tarball. Evidencia:
`.github/workflows/publish.yml`, `aspec/backlog.md`.

## Estado de release y del árbol

`package.json` declara `0.44.0`. Los PRs #34 (`feat/test-automation-playwright`) y #35
(`fix/content-guard-test-profile-removed`) están mergeados y el tag anotado `v0.44.0` (tagger
`Lubonch`, 2026-11-30 21:34 -0300) apunta a `468e542`, HEAD de la rama actual
`docs/seed-0.44.0-backlog`. La publicación está **verificada**: el run de `publish.yml`
`46546319133` terminó `success` con `+ @ancleto/spec@0.44.0` y se creó el GitHub Release `v0.44.0`.
Al verificar, `npm view @ancleto/spec@0.44.0` todavía devolvía 404 por propagación del CDN (el
canary del workflow lo marca como normal); la última release con tarball confirmado en una
generación previa es `0.43.2` (tag anotado `v0.43.2` → `27a57cf`, npm `latest` con `gitHead`
`27a57cf`, tarball HTTP 200; ramas niveladas en `ae17910`). Antes, `0.43.1` (PATCH test + spec, matriz offline de hosts) y `0.43.0` (tag anotado
`v0.43.0` → `9a7220c`, run `44827344442`).

El árbol no tiene working tree sucio de trabajo funcional: los dos changes de test automation están
**archivados** (`2026-11-30-test-automation-skill`, `2026-11-30-remove-test-profile`) y el único
change activo es `ancleto-vscode-extension` (diferido). La línea "Queda" de `aspec/backlog.md`
todavía pide "mergear PR #34 y publicar `v0.44.0`": es texto **desactualizado** frente al git
actual (PRs mergeados y tag creado) y se registra como conflicto en `unknowns.md`.

## Límites y decisiones de frontera

- **No es una web app ni una API**: es una herramienta de línea de comandos (`PRODUCT.md`).
- El CLI es dueño del ciclo de vida; los módulos `src/core/**` son dueños de sus invariantes.
- La memoria es **cwd-scoped**: `<cwd>/.ancleto/memory.db`.
- El presupuesto del working-context es configuración de proyecto/entorno, no estado persistido.
- La automatización de tests es una **skill** tool-agnostic; Playwright es una **capacidad**
  opcional e independiente. No hay perfiles: el único eje de customization del installer es el host.
- El seed técnico es un mapa, no un inventario: ver `inventory.md` y `unknowns.md`.

## Riesgos de cambio de alto nivel

- `src/cli/index.js` concentra instalación, MCP, tiers, discovery, Playwright y superficies de
  memoria: es el punto de mayor acoplamiento (5.983 líneas).
- `agents/`, `commands/`, `skills/` y `templates/` son producto instalable: un cambio altera a
  todos los proyectos usuarios.
- El contrato de persistencia de `src/core/memory/**` es sensible a migraciones y concurrencia.
- El modo `unlimited` puede volcar todo el corpus de reglas en cada sesión: es una decisión de
  costo explícita del usuario.
- El endurecimiento de `memory import` (0.43.0) es un **cambio de contrato**: archivos con `scope`
  no-string dejan de importar; ya está publicado.
- **0.44.0 es breaking en la CLI**: `--profile` deja de aceptarse y el overlay de test desaparece;
  quien automation con `--profile test` debe migrar a `/cleto-test`.
- La spec canónica `agent-model-tiers` quedó alineada con `src/core/model-declarations.js`: ambas
  consideran sólo `agents/*.md` y `opencode.json` como fuentes de IDs declarados (resuelto en 0.44.0).
- Detalle: `decisions.md`; recorridos: `units/cli-install.md`, `units/discovery-engine.md`,
  `units/memory-engine.md`.
