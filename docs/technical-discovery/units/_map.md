---
node: units/_map
kind: inventory
read_when: "qué unidades componen el repo, con propósito y entry point"
generatedAt: 2026-12-01T02:12:04.000Z
pluginVersion: 0.44.0
skillVersion: '2.3'
---

# Mapa de unidades

| Unidad | Propósito | Entry point | Dossier |
| --- | --- | --- | --- |
| CLI y ciclo de vida | Dispatch de subcomandos, instalación, actualización, import/export, diagnósticos | `src/cli/index.js` | `units/cli-install.md` |
| UI de terminal | Banner animado y menús TTY (selección simple/múltiple) | `src/cli/ui.js` | — |
| Instalador multi-host | Copia assets, adapta frontmatter, configura MCP, aplica tiers | `src/cli/index.js`, `src/core/adapters/frontmatter.js` | `units/cli-install.md` |
| Capacidad Playwright | Flags/wizard, manifiesto `playwright`, MCP por `npx` y binario fail-soft | `src/cli/index.js` (`buildDefaultMcp`, `resolvePlaywrightConfig`) | `units/cli-install.md` |
| Skill `cleto-test` | Plan/generate/heal/coverage tool-agnostic; adapter Playwright vía MCP | `skills/cleto-test/SKILL.md`, `commands/cleto-test.md` | `units/cli-install.md` |
| Política de test automation | Regla de viabilidad E2E al planear un change | `templates/AGENTS.md` → `LOCKED: test-automation` | `units/cli-install.md` |
| Matriz de hosts (tests) | Verificación offline de 8 hosts × `init`/`install`/`update`/`upgrade`/`import --repair` | `test/host-matrix.test.js` | `units/cli-install.md` |
| Discovery | Topología, globs, estado, impacto y pack Repomix | `src/core/discovery.js`, `src/core/discovery-state.js`, `src/core/discovery-glob.js`, `src/core/repomix-tier.js` | `units/discovery-engine.md` |
| Affected-set | Grafo de imports y clausura de dependientes | `src/core/affected-set.js` | `units/discovery-engine.md` |
| Selección de tests | Plan determinista fail-closed sobre el affected-set | `src/core/test-selection.js`, `scripts/test-affected.mjs` | `units/discovery-engine.md` |
| Modelos y tiers | Catálogo, declaraciones versionadas y resolución por tier | `src/core/model-catalog.js`, `src/core/model-declarations.js`, `src/core/tier-models.js` | `units/discovery-engine.md` |
| Memoria | Motor SQLite/FTS5, recall BM25-first, validación de import, refs, operaciones y tools MCP | `src/core/memory/**` | `units/memory-engine.md` |
| Working-context | Artefacto derivado de topología + reglas críticas; resuelve el presupuesto configurable | `src/core/memory/working-context.js` | `units/memory-engine.md` |
| Snapshot y curaduría | Copia consistente y reporte read-only | `src/core/memory/snapshot.js`, `src/core/memory/curation.js` | `units/memory-engine.md` |
| Doctor y estado | Integridad de la base, frescura del working-context y gap de memoria | `src/core/memory/doctor.js`, `src/core/memory/status.js` | `units/memory-engine.md` |
| Specs | Validación canónica y merge de deltas | `src/core/specs-merge.js` | — |
| Entorno de máquina | Detección de shell/EOL/tools y exclusión git | `src/core/machine-env.js` | — |
| Juez advisory | Adaptador read-only a `jev-spec` | `src/core/judge.js` | — |
| Catálogo (refresco) | Actualización manual del snapshot desde `opencode` | `scripts/refresh-model-catalog.mjs` | `units/discovery-engine.md` |
| Assets instalables | Agentes, comandos, skills y templates (sin perfiles) | `agents/`, `commands/`, `skills/`, `templates/` | `units/cli-install.md` |
| Artefactos SDD | Changes activos/archivados, specs canónicas y backlog de release | `aspec/changes/**`, `aspec/specs/**`, `aspec/backlog.md` | — |
| Baseline CH-00 | Baseline read-only de conformidad y métricas previo a optimizaciones | `docs/baseline/CH-00-2026-11-20.md` | — |
| Change archivado (test automation) | Capacidad Playwright + skill `cleto-test` + política `LOCKED: test-automation` | `aspec/changes/archive/2026-11-30-test-automation-skill/**` | `units/cli-install.md` |
| Change archivado (remove profile) | Eliminación de `--profile`, `profiles/test/`, overlay y comandos `cleto-test-*` | `aspec/changes/archive/2026-11-30-remove-test-profile/**` | `units/cli-install.md` |
| Change archivado (matriz) | Matriz offline de hosts y delta de `agent-install-routing` | `aspec/changes/archive/2026-11-21-ch-10-host-matrix-hardening/**` | `units/cli-install.md` |
| Change archivado (baseline) | Evidencia read-only de CH-00 | `aspec/changes/archive/2026-11-20-ch-00-baseline/**` | — |
| Change archivado (trigger) | Gate read-only del A/B de prefijos/caché/modelos (CH-07) | `aspec/changes/archive/2026-11-21-ch-07-trigger-workload-metricas-host/**` | — |
| Change archivado (import) | Evidencia y delta del `scope` string en el import | `aspec/changes/archive/2026-11-20-memory-import-scope-string/**` | `units/memory-engine.md` |
| Change archivado (presupuesto) | Evidencia del presupuesto configurable y del delta de specs | `aspec/changes/archive/2026-11-20-memory-working-context-budget/**` | `units/memory-engine.md` |
| Change archivado BM25 | Evidencia y medición del recall BM25-first (spikes y tuning) | `aspec/changes/archive/2026-11-20-memory-recall-bm25-first/**` | `units/memory-engine.md` |
| Seed técnico | Documentación navegable generada por discovery | `docs/technical-discovery/**` | — |

## Cómo leer esta tabla

- Un dossier existe solo para las tres unidades de mayor impacto: instalación, discovery/modelos
  y memoria. El resto se orienta desde esta tabla y su entry point.
- “Entry point” es el archivo desde el que se entiende el comportamiento, no necesariamente el
  único archivo de la unidad.
- Para impacto de un cambio, cruzá esta tabla con `seed-map.json` y `decisions.md`.
- Los changes de test automation están **archivados** (2026-11-30); el único change activo es
  `ancleto-vscode-extension` (diferido).
- La release `0.44.0` que contiene estos changes está **publicada** (`v0.44.0` → `468e542`, PRs #34
  y #35 mergeados; run de `publish.yml` `success` y GitHub Release creada; propagación de npm pendiente).
- Los changes archivados no cambian runtime por sí mismos; sus carpetas son evidencia de la
  decisión.
- `test/host-matrix.test.js` es la verificación ejecutable del ruteo de assets/MCP por host.
