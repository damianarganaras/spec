---
node: index
kind: router
read_when: "punto de entrada del seed: elegir qué documento leer según la pregunta"
generatedAt: 2026-12-01T00:20:45.402Z
pluginVersion: 0.44.0
skillVersion: '2.3'
---

# Seed técnico — @ancleto/spec

Mapa de navegación del repositorio `@ancleto/spec` (paquete npm de la CLI `ancleto`, alias
`aspec`). No es un inventario: es el contexto mínimo para responder preguntas técnicas sin
recorrer todo el repositorio.

## Identidad rápida

| Dato | Valor | Evidencia |
| --- | --- | --- |
| Producto | Orquestador SDD liviano con subagentes optimizados para costo/tokens | `package.json` |
| Versión en el árbol | `0.44.0` (rama `feat/test-automation-playwright`, HEAD `51c24e5`) | `package.json`, git log |
| Última publicada | `0.43.2` — tag anotado `v0.43.2` (objeto `7a2c5d9`) → `27a57cf`; npm `latest`, `gitHead` `27a57cf`, tarball HTTP 200 | `aspec/backlog.md`, `.github/workflows/publish.yml` |
| Novedad de 0.44.0 | **MINOR con cambio breaking de CLI**: capacidad Playwright opcional, skill tool-agnostic `cleto-test` y **eliminación del perfil `test`** (`--profile`, `profiles/`, `scaffoldTestspec`, overlay, comandos `cleto-test-*`) | `CHANGELOG.md` |
| Estado de 0.44.0 | **Preparada, no publicada**: release en PR #34 (`feat/test-automation-playwright` → `main`); falta mergear y pushear `v0.44.0` | `aspec/backlog.md` |
| Changes activos | `ancleto-vscode-extension` (diferido) | `aspec/changes/` |
| Changes archivados recientes | `2026-11-30-test-automation-skill`, `2026-11-30-remove-test-profile` | `aspec/changes/archive/` |
| Runtime | Node.js ≥ 24, ESM, sin dependencias de runtime | `package.json` |
| Entrada | `src/cli/index.js` (bins `ancleto` y `aspec`; 5.983 líneas) | `package.json` |
| Persistencia propia | SQLite nativo (`node:sqlite`) + FTS5 en `.ancleto/memory.db` | `src/core/memory/**` |
| Seed técnico | `docs/technical-discovery/` (este árbol) | `.discovery-map.json` |
| Tamaño del mapa | 640 archivos; `aspec` 400, `.opencode` 66, `test` 41, `skills` 36, `src` 25, `docs` 23, `commands` 17, `agents` 10, `templates` 2, `scripts` 2 | `.discovery-map.json` |

## Elegí un destino

| Si la pregunta es sobre… | Leé | Por qué |
| --- | --- | --- |
| Qué es el producto, cómo está armado y cuáles son los flujos principales | `overview.md` | Arquitectura, componentes y journeys |
| Cómo correr, testear o preparar el entorno | `setup.md` | Comandos declarados, variables y artefactos |
| Reglas, invariantes, riesgos, deuda o acoplamiento | `decisions.md` | Restricciones que condicionan cambios |
| Sistemas externos y dependencias privadas observables | `integrations.md` | Repomix, opencode, jev-spec, Playwright MCP, git, npm, hosts |
| Qué unidades existen y dónde entra cada una | `units/_map.md` | Tabla compacta de unidades |
| Instalación, actualización, hosts, MCP, tiers, Playwright, `cleto-test` y diagnósticos | `units/cli-install.md` | Dossier de alto impacto |
| Discovery, pack Repomix, impacto del seed, affected-set y tests | `units/discovery-engine.md` | Dossier de alto impacto |
| Memoria persistente, recall BM25-first, presupuesto del working-context, validación de import, tools MCP y operaciones | `units/memory-engine.md` | Dossier de alto impacto |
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
`seed-map.json` acota la próxima regeneración. Esta generación regeneró **todo** el seed porque el
check previo era `STALE` con `impact: material` (eliminación del área raíz `profiles/` y bump de
`package.json`); partió del working tree sobre `51c24e5` (rama
`feat/test-automation-playwright`), con el pack incluyendo 632 archivos (~1.235.838 tokens) y
estampa `0.44.0` en los once documentos.
