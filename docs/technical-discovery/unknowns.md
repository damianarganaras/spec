---
node: unknowns
kind: unknowns
read_when: "qué no se pudo verificar y cómo afecta la confianza del seed"
generatedAt: 2026-12-23T15:04:39.335Z
pluginVersion: 0.46.0
skillVersion: '2.3'
---

# Límites de evidencia

## Cobertura del pack de esta generación

- El pack comprimido de esta corrida reportó **693 fuentes** (~1.329.219 tokens) y 633 entradas
  `<file path>`; el mapa topológico vigente (`.discovery-map.json`) resume **701 archivos**
  (`aspec` 430, `.opencode` 66, `test` 51, `skills` 45, `src` 31, `docs` 23, `commands` 17,
  `agents` 10, `plugins` 3, `scripts` 3, `templates` 2, `.github` 1, `documentation` 1). La
  diferencia entre el total del mapa, las fuentes contadas y las entradas del pack no se reconcilió
  archivo por archivo.
- Lo excluido del pack fue lo que `.gitignore` ignora (`.opencode/**`, `.ancleto/**`,
  `documentation/**`, `node_modules/**`) y archivos locales no rastreados.
- El volumen (~1,3M tokens) impide cargarlo completo en contexto: se navegó por secciones
  `<file path="…">`, priorizando `package.json`, `CHANGELOG.md`, `aspec/backlog.md`, `src/**`,
  `plugins/**`, la superficie instalable y los changes archivados de diciembre.
- **Estado**: `.ancleto/memory.db` y `.ancleto/machine-env.md` son estado local y no se usaron como
  evidencia. `.ancletorc` no se parseó ni editó; `discovery --check` devolvió la configuración
  resuelta (`outputDir`, `exclude: []`, `tier: normal`).

## No verificado por ausencia de evidencia directa

- **Publicación npm**: los tags `v0.45.0` (`564df57`) y `v0.45.1` (`d3ef8ef`) existen en git y
  `CHANGELOG.md` describe ambos releases más `0.46.0`; el tag `v0.46.0` todavía no existe y no se
  verificó en npm el tarball ni `gitHead`, ni el resultado del workflow de publicación posterior a
  OIDC.
- **Guard CLI**: se leyó `src/core/guard.js`, `src/cli/commands/guard.js` y las specs `guard` y
  `opencode-guard-plugin`; no se ejecutó el guard contra comandos reales ni se probó su salida
  humana/JSON en esta generación.
- **Plugin OpenCode**: no se cargó el plugin en una instancia real de OpenCode, ni se observó el
  hook `tool.execute.before` bloqueando o dejando pasar; su comportamiento fail-open se leyó del
  código/README.
- **Mirrors locales `.opencode/`**: están fuera del pack; no se verificó si el mirror del proyecto
  quedó sincronizado con las 31 skills y los 17 comandos de la fuente canónica ni se ejecutó
  `ancleto upgrade`.
- **Capacidad Playwright y `--profile` retirado**: el contrato se leyó del código y las specs; no
  se ejecutó `install --with-playwright` ni se observó la migración de `.ancletorc` `profile: test`.
- **Validaciones de esta generación**: no se ejecutaron `npm run lint` ni `npm test` como parte del
  pipeline de discovery; los conteos y resultados de release se transcriben de `aspec/backlog.md`,
  `CHANGELOG.md` y las tasks archivadas. El estado local del repo sí reportó la suite completa verde
  en la sesión previa a regenerar el seed (1681 pass / 0 fail / 4 skipped), pero no se repitió aquí.
- **`@playwright/mcp@latest`**: no se verificó la versión resuelta ni su compatibilidad por navegador.
- **`jev-spec`**: el adaptador no parsea su JSON; la semántica interna y la medición AUC siguen sin
  medirse.
- **Métricas BM25**: nDCG@5/MRR@5 se transcriben del spike archivado; no se re-ejecutaron.
- **Rendimiento**: no se midió el costo de `discovery --compress` (~1,3M tokens sobre 693 fuentes),
  del grafo de imports, del motor FTS5 ni de `scripts/eval-baseline.mjs` en repos grandes.
- **Catálogo de modelos**: no se verificó que `src/core/model-catalog.json` refleje la oferta actual
  de los proveedores.

## Deriva observada (spec ↔ código ↔ docs)

- **Spec canónica de memoria alineada**: `aspec/specs/memory-engine/spec.md` documenta el
  working-context compacto (`Working-context compacto con críticas en prosa e índice de reglas
  activas`) y la compatibilidad del MCP; `aspec/specs/memory-ops/spec.md` documenta `memory search`
  y `memory record` en el comando extraído.
- **Specs nuevas de Ola 2**: `aspec/specs/guard/spec.md` y
  `aspec/specs/opencode-guard-plugin/spec.md` existen y tienen sus cambios archivados; no se verificó
  cobertura de test línea por línea.
- **`specs merge` y capability nueva**: `aspec/specs/spec-sync/spec.md` y
  `aspec/specs/prompt-contracts/spec.md` reflejan la creación `ADDED`-only tras el archive
  `2026-12-23-specs-merge-bootstrap-canonical`.
- **`sourcesSha` por dossier**: el CLI no expone un hash por glob de `sources`, sólo un hash global
  del estado; los dossiers declaran `sources` sin `sourcesSha`.

## Inferencias con confianza media

- El conteo de líneas de `src/cli/index.js` (4.608) proviene de `wc -l` en el working tree actual;
  puede variar si el archivo cambia después de esta generación.
- La tabla de hosts resume el descriptor de destinos; la matriz 0.43.1 la verifica offline, pero un
  host nuevo o un flag específico puede agregar matices.
- Los conteos por directorio provienen de `.discovery-map.json` (pueden incluir material no
  versionado, aunque `.gitignore` filtra parte en el pack).

## Cómo reducir estos límites

1. Verificar en npm el tarball de `0.45.0`/`0.45.1`/`0.46.0` y el run de `publish.yml` correspondiente.
2. Ejecutar `npm run lint` y `npm test` en una corrida de validación separada de la generación.
3. Ejecutar `node src/cli/index.js guard --json` y `guard --command "git push origin main"` sobre
   casos reales; si se quiere observar el plugin, cargarlo en una instancia OpenCode de prueba.
4. Regenerar el mirror del proyecto (`ancleto upgrade`) y comparar con `ancleto check`.
5. Consultar la documentación oficial de cada host antes de cambiar un layout o esquema MCP.
