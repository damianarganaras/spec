---
node: unknowns
kind: unknowns
read_when: "qué no se pudo verificar y cómo afecta la confianza del seed"
generatedAt: 2026-11-30T23:29:49.000Z
pluginVersion: 0.43.2
skillVersion: '2.3'
---

# Límites de evidencia

## Cobertura del pack de esta generación

- El pack comprimido de esta corrida incluyó **638 archivos** (~1.237.332 tokens): `aspec` 398
  (incluye todo el histórico archivado), `test` 41, `skills` 36, `src` 25, `docs` 23, `commands`
  17, `agents` 10, `profiles` 8, `templates`, `scripts` y los archivos raíz. A diferencia de
  generaciones previas, **sí incluyó tests y markdown**; lo excluido fue lo que `.gitignore`
  ignora (`.opencode/**`, `.ancleto/**`, `documentation/**`, `node_modules/**`).
- El volumen del pack (~1,2M tokens) impide cargarlo completo en contexto: se navegó por
  secciones (`<file path="…">`), priorizando `package.json`, `CHANGELOG.md`, `aspec/backlog.md`,
  `src/**`, la superficie instalable y el working tree.
- **Estado**: `.ancleto/memory.db` y `.ancleto/machine-env.md` son estado local y no se usaron como
  evidencia. `.ancletorc` no se parseó ni editó; `discovery --check` devolvió la configuración
  resuelta (`outputDir`, `exclude: []`, `tier: normal`).

## No verificado por ausencia de evidencia directa

- **Change `test-automation-skill`**: se leyó su `proposal.md`, `tasks.md` (todas `[x]`), la skill,
  el comando, el diff de `src/cli/index.js` y las specs `playwright`/`test-automation`. **No** se
  ejecutó `install`/`init` real con Playwright, ni la descarga del navegador, ni la matriz completa
  contra el nuevo código; tampoco se commitó ni archivó el change. El comportamiento se describe
  como `observado` en el working tree.
- **Validaciones**: no se ejecutaron `npm run lint` ni `npm test` durante la generación del seed
  (no forman parte del pipeline de discovery). Los estados de tests citados vienen del backlog y de
  las tasks del change, no de una corrida propia.
- **Publicación 0.43.2**: el tag `v0.43.2` → `27a57cf`, npm `latest` con `gitHead` y tarball HTTP
  200 son **declarados** por `aspec/backlog.md`; no se consultaron GitHub ni npm (sin red en este
  protocolo).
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
- **Rendimiento**: no se midió el costo de `discovery --compress` (~1,2M tokens sobre 638
  archivos), del grafo de imports ni del motor FTS5 en repos grandes.
- **Catálogo de modelos**: no se verificó que `src/core/model-catalog.json` refleje la oferta
  actual de los proveedores.

## Inferencias con confianza media

- El flujo de instalación se describe combinando el código y los nombres de funciones; algunos
  casos borde de merge de templates y reparación MCP podrían variar.
- La tabla de hosts resume el descriptor de destinos; la matriz 0.43.1 la verifica offline, pero un
  host nuevo o un flag específico puede agregar matices.
- `src/cli/index.js` es el mayor punto de acoplamiento (6.032 líneas), según su tamaño y las
  responsabilidades visibles, no un análisis de complejidad medido.
- Los conteos por directorio provienen de `.discovery-map.json` (pueden incluir material no
  versionado, aunque `.gitignore` filtra parte en el pack).

## Cómo reducir estos límites

1. Ejecutar `npm run lint` y `npm test` en una corrida de validación separada.
2. Commitear y archivar `test-automation-skill`; luego verificar `install --with-playwright` en un
   proyecto de prueba (con `ANCLETO_SKIP_PLAYWRIGHT_INSTALL=1` si no hay red).
3. Ejecutar `node --test test/host-matrix.test.js` si la pregunta es sobre ruteo de assets/MCP.
4. Abrir `test/memory-engine.test.js` y `test/cli.test.js` para casos borde del `scope` en import.
5. Consultar la documentación oficial de cada host antes de cambiar un layout o esquema MCP.
