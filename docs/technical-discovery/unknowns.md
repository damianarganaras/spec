---
node: unknowns
kind: unknowns
read_when: "qué no se pudo verificar y cómo afecta la confianza del seed"
generatedAt: 2026-12-01T00:20:45.402Z
pluginVersion: 0.44.0
skillVersion: '2.3'
---

# Límites de evidencia

## Cobertura del pack de esta generación

- El pack comprimido de esta corrida incluyó **632 archivos** (~1.235.838 tokens): `aspec` 400
  (incluye todo el histórico archivado), `test` 41, `skills` 36, `src` 25, `docs` 23, `commands`
  17, `agents` 10, `templates` 2, `scripts` 2 y los archivos raíz. A diferencia de generaciones
  previas, **sí incluyó tests y markdown**; lo excluido fue lo que `.gitignore` ignora
  (`.opencode/**`, `.ancleto/**`, `documentation/**`, `node_modules/**`).
- El volumen del pack (~1,2M tokens) impide cargarlo completo en contexto: se navegó por
  secciones (`<file path="…">`), priorizando `package.json`, `CHANGELOG.md`, `aspec/backlog.md`,
  `src/**`, la superficie instalable y los changes archivados del 2026-11-30.
- **Estado**: `.ancleto/memory.db` y `.ancleto/machine-env.md` son estado local y no se usaron como
  evidencia. `.ancletorc` no se parseó ni editó; `discovery --check` devolvió la configuración
  resuelta (`outputDir`, `exclude: []`, `tier: normal`).
- El mapa topológico vigente (`.discovery-map.json`, regenerado por el propio pack) reporta **640
  archivos**, 8 más que los 632 del pack: la diferencia son archivos ignorados por `.gitignore`
  (`.opencode/**` 66, `documentation/**` 1) y binarios.

## No verificado por ausencia de evidencia directa

- **Publicación de 0.44.0**: la release está **preparada y sin publicar** (PR #34, rama
  `feat/test-automation-playwright` → `main`). No se consultaron GitHub ni npm (sin red en este
  protocolo): el tag `v0.44.0`, el run de `publish.yml` y el `dist-tag latest` **no** se verificaron.
  Lo único verificado es lo declarado por `aspec/backlog.md` y `CHANGELOG.md`.
- **Capacidad Playwright**: se leyó el código (`resolvePlaywrightConfig`, `buildDefaultMcp`,
  `installPlaywrightBrowser`) y las specs, pero **no** se ejecutó `install`/`init` real con
  `--with-playwright`, ni se descargó un navegador, ni se midió el MCP `playwright`.
- **Retirada de `--profile`**: el rechazo con exit 1 y la normalización de `.ancletorc`
  (`profile: "test"` → `general`) se leyeron del código y del change archivado; no se ejecutó el
  flujo de instalación para observar el aviso.
- **Mirror local `.opencode/` desactualizado**: el mirror de este repositorio (gitignored, fuera
  del pack) tiene 21 skills y 16 comandos, mientras que la fuente canónica tiene 22 y 17: le
  faltan `skills/cleto-test/` y `commands/cleto-test.md`. Es el comportamiento esperado de un
  mirror que se regenera con `ancleto upgrade`, pero en este proyecto `/cleto-test` no resuelve
  hasta que se regenere. No se ejecutó el `upgrade` para verificarlo.
- **Validaciones**: no se ejecutaron `npm run lint` ni `npm test` durante la generación del seed
  (no forman parte del pipeline de discovery). Los conteos citados (`npm test` 1529 pass / 0 fail
  tras `remove-test-profile`; 1539 pass tras `test-automation-skill`) vienen del backlog y de las
  tasks de los changes, no de una corrida propia.
- **`@playwright/mcp@latest`**: no se verificó la versión resuelta ni su compatibilidad con cada
  navegador; el pin queda anotado como deuda.
- **Contrato del import en ejecución**: la validación de `scope` se leyó del código y de las
  specs; no se ejecutó `memory import` con un archivo inválido.
- **Presupuesto del working-context**: la precedencia y la gramática tolerante se tomaron del
  código y las specs; no se midió cuántas reglas entran con configuraciones reales.
- **Matriz de hosts**: el contrato se leyó del test y la spec; no se ejecutó
  `node --test test/host-matrix.test.js`. No se probó con hosts reales ni binarios de host.
- **`jev-spec`**: el adaptador no parsea su JSON; la semántica interna del reporte y el valor (AUC)
  siguen sin medirse.
- **Métricas BM25**: nDCG@5/MRR@5 se transcriben del spike archivado; no se re-ejecutaron.
- **Rendimiento**: no se midió el costo de `discovery --compress` (~1,2M tokens sobre 632
  archivos), del grafo de imports ni del motor FTS5 en repos grandes.
- **Catálogo de modelos**: no se verificó que `src/core/model-catalog.json` refleje la oferta
  actual de los proveedores.

## Deriva observada (spec ↔ código ↔ docs)

- **Spec canónica alineada (resuelto en 0.44.0)**: `aspec/specs/agent-model-tiers/spec.md` ya no
  declara `profiles/*/agents/*.md` como fuente de IDs; quedó alineada con
  `src/core/model-declarations.js`, que lee sólo `agents/*.md` y `opencode.json`.
- **Ancla de README desactualizada**: el índice de `README.md` enlaza
  `#perfil-de-test-automation`, pero la sección se renombró a "Test automation: skill
  `cleto-test` + Playwright"; el ancla ya no resuelve. Inconsistencia menor, sin efecto en runtime.
- **`sourcesSha` por dossier**: el CLI no expone un hash por glob de `sources`, sólo un hash global
  del estado; los dossiers declaran `sources` sin `sourcesSha`.

## Inferencias con confianza media

- El flujo de instalación se describe combinando el código y los nombres de funciones; algunos
  casos borde de merge de templates y reparación MCP podrían variar.
- La tabla de hosts resume el descriptor de destinos; la matriz 0.43.1 la verifica offline, pero un
  host nuevo o un flag específico puede agregar matices.
- `src/cli/index.js` es el mayor punto de acoplamiento (5.983 líneas), según su tamaño y las
  responsabilidades visibles, no un análisis de complejidad medido.
- Los conteos por directorio provienen de `.discovery-map.json` (pueden incluir material no
  versionado, aunque `.gitignore` filtra parte en el pack).

## Cómo reducir estos límites

1. Mergear PR #34 y publicar `v0.44.0`; verificar después el tag, el run de `publish.yml` y el
   `dist-tag latest` de npm.
2. Ejecutar `npm run lint` y `npm test` en una corrida de validación separada.
3. Verificar `install --with-playwright` en un proyecto de prueba (con
   `ANCLETO_SKIP_PLAYWRIGHT_INSTALL=1` si no hay red) y la ruta `init --profile test` → error
   esperado.
4. Regenerar el mirror del proyecto (`ancleto upgrade`) para materializar `skills/cleto-test/` y
   `commands/cleto-test.md` en `.opencode/`.
5. Abrir un delta de `agent-model-tiers` que alinee la fuente de IDs declarados con el collector
   vigente.
6. Ejecutar `node --test test/host-matrix.test.js` si la pregunta es sobre ruteo de assets/MCP.
7. Consultar la documentación oficial de cada host antes de cambiar un layout o esquema MCP.
