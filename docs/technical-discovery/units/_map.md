---
node: units/_map
kind: inventory
read_when: "qué unidades componen el repo, con propósito y entry point"
generatedAt: 2026-12-23T15:04:39.335Z
pluginVersion: 0.46.0
skillVersion: '2.3'
---

# Mapa de unidades

| Unidad | Propósito | Entry point | Dossier |
| --- | --- | --- | --- |
| CLI y ciclo de vida | Dispatch de subcomandos, instalación, actualización, import/export, diagnósticos | `src/cli/index.js` | `units/cli-install.md` |
| Comandos extraídos | Handlers de `memory`, `discovery` y `guard` fuera del entry point | `src/cli/commands/{memory,discovery,guard}.js` | `units/cli-install.md` |
| Flags compartidos | Parseo de `--flag valor` reutilizado por los comandos extraídos | `src/cli/lib/flags.js` | `units/cli-install.md` |
| UI de terminal | Banner animado y menús TTY (selección simple/múltiple) | `src/cli/ui.js` | — |
| Instalador multi-host | Copia assets, adapta frontmatter, configura MCP, aplica tiers | `src/cli/index.js`, `src/core/adapters/frontmatter.js` | `units/cli-install.md` |
| Capacidad Playwright | Flags/wizard, manifiesto `playwright`, MCP por `npx` y binario fail-soft | `src/cli/index.js` (`buildDefaultMcp`, `resolvePlaywrightConfig`) | `units/cli-install.md` |
| Skill `cleto-test` | Plan/generate/heal/coverage tool-agnostic; adapter Playwright vía MCP | `skills/cleto-test/SKILL.md`, `commands/cleto-test.md` | `units/cli-install.md` |
| Política de test automation | Regla de viabilidad E2E al planear un change | `templates/AGENTS.md` → `LOCKED: test-automation` | `units/cli-install.md` |
| Matriz de hosts (tests) | Verificación offline de 8 hosts × `init`/`install`/`update`/`upgrade`/`import --repair` | `test/host-matrix.test.js` | `units/cli-install.md` |
| Guard determinístico | Evaluación pura de 5 reglas (validación declarativa, commit/push/ramas, no-delete, idioma/keywords, frescura del seed) | `src/core/guard.js`, `src/cli/commands/guard.js` | `units/cli-install.md` |
| Plugin OpenCode `ancleto guard` | Shim opt-in y fail-open que delega `tool.execute.before` en `ancleto guard` | `plugins/opencode/ancleto-guard.js` | `units/cli-install.md` |
| Discovery | Topología, globs, estado, impacto y pack Repomix | `src/core/discovery.js`, `src/core/discovery-state.js`, `src/core/discovery-glob.js`, `src/core/discovery-freshness.js`, `src/core/repomix-tier.js`, `src/cli/commands/discovery.js` | `units/discovery-engine.md` |
| Affected-set | Grafo de imports y clausura de dependientes | `src/core/affected-set.js` | `units/discovery-engine.md` |
| Selección de tests | Plan determinista fail-closed sobre el affected-set | `src/core/test-selection.js`, `scripts/test-affected.mjs` | `units/discovery-engine.md` |
| Modelos y tiers | Catálogo, declaraciones versionadas y resolución por tier | `src/core/model-catalog.js`, `src/core/model-declarations.js`, `src/core/tier-models.js` | `units/discovery-engine.md` |
| Baseline eval | Snapshot read-only de métricas para evaluar optimizaciones | `scripts/eval-baseline.mjs` | `units/discovery-engine.md` |
| Memoria | Motor SQLite/FTS5, recall BM25-first, validación de import, refs, operaciones y tools MCP | `src/core/memory/**` | `units/memory-engine.md` |
| Working-context compacto | Críticas en prosa + índice `- [memory_key]`; presupuesto configurable | `src/core/memory/working-context.js` | `units/memory-engine.md` |
| CLI de memoria | `memory search`/`record` y el resto de superficies `memory` extraídas | `src/cli/commands/memory.js` | `units/memory-engine.md` |
| Snapshot y curaduría | Copia consistente y reporte read-only | `src/core/memory/snapshot.js`, `src/core/memory/curation.js` | `units/memory-engine.md` |
| Doctor y estado | Integridad de la base, frescura del working-context y gap de memoria | `src/core/memory/doctor.js`, `src/core/memory/status.js` | `units/memory-engine.md` |
| Specs | Validación canónica, merge de deltas y bootstrap de capability `ADDED`-only | `src/core/specs-merge.js` | — |
| Entorno de máquina | Detección de shell/EOL/tools y exclusión git | `src/core/machine-env.js` | — |
| Juez advisory | Adaptador read-only a `jev-spec` | `src/core/judge.js` | — |
| Catálogo (refresco) | Actualización manual del snapshot desde `opencode` | `scripts/refresh-model-catalog.mjs` | `units/discovery-engine.md` |
| Assets instalables | Agentes, comandos, skills y templates (sin perfiles); incluye skills on-demand del orquestador | `agents/`, `commands/`, `skills/`, `templates/` | `units/cli-install.md` |
| Artefactos SDD | Changes activos/archivados, specs canónicas y backlog de release | `aspec/changes/**`, `aspec/specs/**`, `aspec/backlog.md` | — |
| Baseline CH-00 | Baseline read-only de conformidad y métricas previo a optimizaciones | `docs/baseline/CH-00-2026-11-20.md` | — |
| Change archivado (specs bootstrap) | Creación de spec canónica para capability nueva `ADDED`-only en `specs merge` | `aspec/changes/archive/2026-12-23-specs-merge-bootstrap-canonical/**` | — |
| Change archivado (guard) | `ancleto guard` CLI determinístico + plugin OpenCode piloto + specs `guard` y `opencode-guard-plugin` | `aspec/changes/archive/2026-12-16-ancleto-guard-cli-opencode-pilot/**` | `units/cli-install.md` |
| Change archivado (orquestador slim) | Recorte de `agents/orchestrator.md` a skills on-demand | `aspec/changes/archive/2026-12-16-slim-orchestrator-on-demand-skills/**` | — |
| Change archivado (memoria compacta) | Extracción de `memory` a comando propio, working-context compacto y `memory search`/`record` | `aspec/changes/archive/2026-12-15-memory-extract-compact-context/**` | `units/memory-engine.md` |
| Changes archivados (Ola 1) | Extracción de `discovery` + recalibración de freshness; guards C2 semánticos y drift de mirrors | `aspec/changes/archive/2026-12-15-ola1-*/**` | `units/discovery-engine.md` |
| Change archivado (publicación OIDC) | Publicación npm con Trusted Publishing sin token de npm | `aspec/changes/archive/2026-12-14-npm-trusted-publishing-oidc/**` | `units/cli-install.md` |
| Change archivado (test automation) | Capacidad Playwright + skill `cleto-test` + política `LOCKED: test-automation` | `aspec/changes/archive/2026-11-30-test-automation-skill/**` | `units/cli-install.md` |
| Change archivado (remove profile) | Eliminación de `--profile`, `profiles/test/`, overlay y comandos `cleto-test-*` | `aspec/changes/archive/2026-11-30-remove-test-profile/**` | `units/cli-install.md` |
| Seed técnico | Documentación navegable generada por discovery | `docs/technical-discovery/**` | — |

## Cómo leer esta tabla

- Un dossier existe solo para las tres unidades de mayor impacto: instalación/guard, discovery/modelos
  y memoria. El resto se orienta desde esta tabla y su entry point.
- “Entry point” es el archivo desde el que se entiende el comportamiento, no necesariamente el
  único archivo de la unidad.
- Para impacto de un cambio, cruzá esta tabla con `seed-map.json` y `decisions.md`.
- El único change activo es `ancleto-vscode-extension` (diferido); el cambio funcional más reciente
  (`2026-12-23-specs-merge-bootstrap-canonical`) está **archivado**.
- `0.46.0` es la versión en árbol; los tags locales existentes son `v0.45.0` y `v0.45.1` (el tag de
  `0.46.0` queda pendiente de release). La verificación de npm no se ejecutó en esta generación (ver
  `unknowns.md`).
- Los changes archivados no cambian runtime por sí mismos; sus carpetas son evidencia de la decisión.
- `test/host-matrix.test.js` es la verificación ejecutable del ruteo de assets/MCP por host.
