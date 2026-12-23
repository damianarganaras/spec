---
node: index
kind: router
read_when: "punto de entrada del seed: elegir qué documento leer según la pregunta"
generatedAt: 2026-12-23T14:50:08.664Z
pluginVersion: 0.45.1
skillVersion: '2.3'
---

# Seed técnico — @ancleto/spec

Mapa de navegación del repositorio `@ancleto/spec` (paquete npm de la CLI `ancleto`, alias
`aspec`). No es un inventario: es el contexto mínimo para responder preguntas técnicas sin
recorrer todo el repositorio.

## Identidad rápida

| Dato | Valor | Evidencia |
| --- | --- | --- |
| Producto | Orquestador SDD liviano con subagentes optimizados para costo/tokens | `package.json`, `README.md` |
| Versión en el árbol | `0.45.1` | `package.json`, `CHANGELOG.md` |
| Tags locales recientes | `v0.45.0` (`564df57`, 2026-12-16) y `v0.45.1` (`d3ef8ef`, 2026-12-16) | `git tag -l 'v0.45*'` |
| Novedad de 0.45.0 | Olas 0–2: baseline read-only (`scripts/eval-baseline.mjs`), extracción de `discovery`/`memory` a `src/cli/commands/`, guards C2 semánticos y drift de mirrors en `check`, orquestador slim con skills on-demand, `ancleto guard` determinístico y plugin OpenCode opt-in | `CHANGELOG.md`, `aspec/backlog.md` |
| Novedad de 0.45.1 | README bilingüe (`README.md` inglés, `README.es.md` español) | `CHANGELOG.md` |
| Último cambio funcional | `specs merge` crea `aspec/specs/<capability>/spec.md` para una capability nueva con delta `ADDED`-only (spec-sync + prompt-contracts) | `aspec/changes/archive/2026-12-23-specs-merge-bootstrap-canonical/` |
| Changes activos | `ancleto-vscode-extension` (diferido) | `aspec/changes/` |
| Changes archivados recientes | `2026-12-23-specs-merge-bootstrap-canonical`, `2026-12-16-ancleto-guard-cli-opencode-pilot`, `2026-12-16-slim-orchestrator-on-demand-skills`, `2026-12-15-memory-extract-compact-context`, `2026-12-15-ola1-discovery-extract-recalibrate`, `2026-12-15-ola1-guards-c2-mirrors-check`, `2026-12-14-npm-trusted-publishing-oidc` | `aspec/changes/archive/` |
| Runtime | Node.js ≥ 24, ESM, sin dependencias de runtime | `package.json` |
| Entrada | `src/cli/index.js` (bins `ancleto` y `aspec`; 4.608 líneas) | `package.json` |
| Módulos de comando | `src/cli/commands/{memory,discovery,guard}.js` + `src/cli/lib/flags.js` | `src/cli/index.js` |
| Persistencia propia | SQLite nativo (`node:sqlite`) + FTS5 en `.ancleto/memory.db` | `src/core/memory/**` |
| Guard | Evaluación pura en `src/core/guard.js`, comando en `src/cli/commands/guard.js`, plugin OpenCode opt-in en `plugins/opencode/` | `aspec/specs/guard/spec.md`, `aspec/specs/opencode-guard-plugin/spec.md` |
| Seed técnico | `docs/technical-discovery/` (este árbol) | `.discovery-map.json` |
| Tamaño del mapa | 701 archivos; `aspec` 430, `.opencode` 66, `test` 51, `skills` 45, `src` 31, `docs` 23, `commands` 17, `agents` 10, `plugins` 3, `scripts` 3, `templates` 2, `.github` 1, `documentation` 1 | `.discovery-map.json` |

## Elegí un destino

| Si la pregunta es sobre… | Leé | Por qué |
| --- | --- | --- |
| Qué es el producto, cómo está armado y cuáles son los flujos principales | `overview.md` | Arquitectura, componentes y journeys |
| Cómo correr, testear o preparar el entorno | `setup.md` | Comandos declarados, variables, subcomandos y artefactos |
| Reglas, invariantes, riesgos, deuda o acoplamiento | `decisions.md` | Restricciones que condicionan cambios |
| Sistemas externos y dependencias privadas observables | `integrations.md` | Repomix, opencode, jev-spec, Playwright MCP, OpenCode plugin, git, npm, hosts |
| Qué unidades existen y dónde entra cada una | `units/_map.md` | Tabla compacta de unidades |
| Instalación, actualización, hosts, MCP, tiers, Playwright, `cleto-test`, `ancleto guard`, plugin OpenCode y diagnósticos | `units/cli-install.md` | Dossier de alto impacto |
| Discovery, pack Repomix, impacto del seed, affected-set, tests y modelos | `units/discovery-engine.md` | Dossier de alto impacto |
| Memoria persistente, recall BM25-first, working-context compacto, `memory search`/`record`, validación de import, tools MCP y operaciones | `units/memory-engine.md` | Dossier de alto impacto |
| Qué no se pudo verificar en esta generación | `unknowns.md` | Límites de evidencia |
| Qué cubre el seed | `inventory.md` | Alcance documentado |

## Regla de lectura

1. Abrí este índice.
2. Elegí **un** destino de la tabla.
3. Abrí como máximo un dossier enlazado.
4. Para confirmar un detalle reciente, leé solo el archivo fuente citado por el documento.

## Frescura

El seed se genera desde un único pack Repomix y se valida con
`node src/cli/index.js discovery --check`. Toda corrida de CLI en este repositorio debe usar
`node src/cli/index.js ...`: el binario global puede estar rezagado. La topología vive en
`.discovery-map.json`; el estado de frescura en `docs/technical-discovery/.discovery-state.json`;
`seed-map.json` acota la próxima regeneración. Esta generación se disparó tras un check `STALE`
con `impact: material` (área raíz nueva `plugins`); partió del working tree en `c6aefbd` con
`package.json` `0.45.1`, pack de 693 fuentes (~1.320.794 tokens) y estampa `0.45.1` en los once
documentos.
