---
node: units/discovery-engine
kind: dossier
read_when: "cómo se genera el mapa topológico, el pack Repomix, el impacto del seed, el affected-set, la selección de tests y la resolución de modelos"
covers: [topología, empaquetado, tiers, estado del seed, impacted-set, selección de tests, catálogo de modelos, integridad de IDs]
sources: ["src/core/discovery.js", "src/core/discovery-glob.js", "src/core/discovery-state.js", "src/core/discovery-freshness.js", "src/core/repomix-tier.js", "src/core/affected-set.js", "src/core/test-selection.js", "src/core/model-catalog.js", "src/core/model-catalog.json", "src/core/model-declarations.js", "src/core/tier-models.js", "src/cli/commands/discovery.js", "src/cli/index.js", "scripts/refresh-model-catalog.mjs", "scripts/test-affected.mjs", "scripts/eval-baseline.mjs", ".discovery-map.json", "test/affected-tests.json"]
generatedAt: 2026-12-23T15:04:39.335Z
pluginVersion: 0.46.0
skillVersion: '2.3'
---

# Unidad: discovery, affected-set y modelos

## Propósito

Reúne las piezas que permiten responder “qué cambió y qué se ve afectado”: mapa topológico,
empaquetado de contexto, estado/frescura del seed, grafo de imports, plan de tests y resolución de
modelos por tier. Es una unidad de soporte a decisiones, no de producto visible.

## Recorrido relevante

### Mapa topológico y pack

1. `buildTopologyMap` recorre el repositorio, aplica los ignores y resume archivos por directorio.
   `writeDiscoveryMap` persiste `.discovery-map.json` (`last_updated`, `total_files`,
   `tree_summary`, `root_files`). El mapa vigente resume **701 archivos** (`aspec` 430,
   `.opencode` 66, `test` 51, `skills` 45, `src` 31, `docs` 23, `commands` 17, `agents` 10,
   `plugins` 3, `scripts` 3, `templates` 2, `.github` 1, `documentation` 1). Ya **no** figura
   `profiles`.
2. `discovery --check` (en `src/cli/commands/discovery.js`) calcula hashes por archivo y por área,
   compara con el estado almacenado y deriva `state`/`impact`/`affectedDocs`. La lógica pura vive en
   `src/core/discovery-freshness.js` (`isMaterialFile`, `MATERIAL_FILE_RES`, `areaOf`,
   `isStructuralArea`, `computeImpact`, `affectedDocsFor` y normalización del `package.json`
   raíz). Los cambios efímeros (`.ancleto/**`, `.discovery-map.json`) no generan áreas; el
   `outputDir` del seed se excluye del walk. El bump de `version` de `package.json` se neutraliza
   con un centinela; `CHANGELOG.md` y `.ancletorc` son áreas raíz observables. `isStructuralArea`
   trata un área raíz como estructural solo si es material y los directorios raíz como
   estructurales salvo un set explícito que incluye `docs`; la eliminación de un área raíz es
   material (`materialReasons: ["area raiz eliminada: ..."]`).
3. `discovery --compress` construye **un** pack Repomix con `buildRepomixArgs(flags, tier,
   exclude)`; el presupuesto de tokens depende del tier. El pack va a un archivo temporal y el
   estado se guarda con `packTokens` y hashes. En esta generación: 693 fuentes (~1.329.584
   tokens) y 633 entradas `<file path>`; incluyó `plugins/**` al existir el área nueva y excluyó
   `.opencode/**`, `.ancleto/**`, `documentation/**`, `node_modules/**`.
4. `seed-map.json` mapea cada documento del seed a las áreas de las que sacó evidencia; el check lo
   usa para acotar la próxima regeneración (`affectedDocs`). Esta corrida fue una regeneración
   completa pedida por el usuario tras `STALE`/`impact: material` por el área raíz nueva
   `plugins` y del refresh del README; partió del working tree en `2fc4074`
   (`chore(release): 0.46.0`) con `package.json` `0.46.0`.
5. **Gate del seed**: `--check` admite `--gate` (exit no-cero ante `MISSING` o `STALE` material) y
   `--allow-stale` (acusa `acknowledged: true` y sale 0 cuando habría bloqueado). Sin `--gate` el
   exit sigue siendo advisory 0. `ancleto guard` reutiliza esta clasificación sin recalcularla.

### Globs

`compileGlob` traduce un glob a regex por tokens con precedencia `**/`, `/**`, `**`, `*`, `?`.
`*` y `?` nunca cruzan `/`; las rutas relativas usan `/` aun en Windows. El `RegExp` se cachea por
string de glob. Evidencia: `src/core/discovery-glob.js`.

### Affected-set

1. `collectSourceFiles` reúne `.js/.mjs/.cjs/.ts/.tsx` respetando los ignores del discovery.
2. `extractSpecifiers` reconoce `import`, `export … from`, `import '…'` y llamadas `import(...)`/
   `require(...)` con argumento literal puro. Un argumento no literal se reporta como `unresolved`;
   un especificador no relativo cuenta como externo (`externalCount`).
3. `buildImportGraph` construye aristas `src → deps` y `computeAffectedSet` calcula la clausura
   transitiva de **dependientes** sembrada por los archivos tocados. Es zero-dep, determinista y
   conservador: sobre-incluye antes que dejar un hueco.

### Selección de tests

`planTestSelection` es read-only y fail-closed. Combina el affected-set con el manifiesto
`test/affected-tests.json` (couplings no-import, `always`, triggers). Si el manifiesto no cubre el
universo `test/*.test.js`, hay imports irresolubles o un test no puede clasificarse, `complete` es
`false` y el consumidor (`scripts/test-affected.mjs`) corre la suite completa declarada. Nunca
interpreta la ausencia de plan como selección vacía.

Desde 0.43.1, `test/host-matrix.test.js` entra por dos vías: el coupling de `src/cli/**` (todas las
suites que spawnean el CLI sin importarlo) y un trigger `commands/**` + `templates/**`, porque la
matriz lee esos assets como texto. En 0.45.0 se sumaron couplings explícitos para
`src/cli/commands/discovery.js` y `src/core/discovery-freshness.js` hacia
`test/cli-discovery.test.js` y `test/discovery-freshness.test.js`. Evidencia:
`test/affected-tests.json`, `test/test-selection.test.js`.

### Baseline eval

`scripts/eval-baseline.mjs` produce un snapshot read-only de métricas (con `--out` JSON y
`--markdown-out` Markdown) para evaluar optimizaciones sin tocar runtime; no es un comando del CLI.
Evidencia: `scripts/eval-baseline.mjs`, `test/eval-baseline.test.js`.

### Catálogo y tiers

- `src/core/model-catalog.json` es un snapshot commiteado (proveedores, IDs, `cost`, `limit`),
  generado manualmente con `scripts/refresh-model-catalog.mjs`. El script clasifica la corrida
  (`available`, `binary-missing`, `network-unavailable`, `partial`) y solo escribe con `--write`
  si el gate de integridad pasa.
- `src/core/model-declarations.js` es el collector único de IDs declarados en `agents/*.md` y
  `opencode.json` (quinta fuente desde 0.40.1). Desde 0.44.0 **ya no** lee `profiles/*/agents/*.md`:
  el área se eliminó y con ella esa fuente. Falla cerrado si una fuente no se puede leer; no usa red.
  La spec canónica `aspec/specs/agent-model-tiers/spec.md` quedó **alineada** en 0.44.0: ya no
  nombra `profiles/` como fuente declarada.
- `tier-models.js` es dueño de `TIERS`, `TIER_CHAINS`, `resolveTierModels`, `gratisModel`,
  `freeTierOnPrimary` y `declaredModelIds`. `minimo` usa cadenas de preferencia; si ningún
  candidato está disponible, la resolución estricta falla.

## Reglas, contratos y riesgos

- **Un solo pack por generación**: `--check` no crea packs; no se corre un pack sin comprimir
  antes ni un segundo `--compress` en la misma generación.
- **Estado byte-estable**: `discovery-state.js` no ordena ni normaliza; el orden de claves es
  contrato para poder pinear offline los bytes persistidos.
- **Impacto por área**: un área es el directorio de primer nivel o un archivo raíz. Los cambios
  efímeros no deben producir `affectedDocs`; `CHANGELOG.md` y `.ancletorc` sí participan como
  archivos raíz. **Borrar un área raíz es material** y fuerza regeneración completa.
- **Área raíz nueva**: la aparición de un directorio raíz nuevo (como `plugins` en 0.45.0) produce
  `materialReasons` y `STALE` material; la regeneración del seed debe sumar el área a `seed-map.json`.
- **Gate opt-in**: `--gate`/`--allow-stale` existen solo en `discovery --check`; el exit por defecto
  sigue siendo 0 y `ancleto guard` replica la clasificación de frescura sin recalcularla.
- **Grafo conservador**: `unresolved` no es un error fatal del comando, pero sí vuelve no confiable
  el cierre para la selección de tests.
- **Manifiesto cerrado**: declarar un test fuera del universo o un coupling sin trigger/tests
  invalida el manifiesto; es intencional.
- **Catálogo**: el refresco es manual, nunca en CI ni en `install`/`update`/`init`/`import`/`check`
  ni en la suite. Un ID declarado que no sobrevive en el candidato bloquea `--write`.
- **Fuentes de declaraciones**: cambiarlas es un contrato de la spec `agent-model-tiers`; quitar
  `profiles/` del código sin actualizar la spec deja la fuente declarada y la fuente leída
  desalineadas.
- **Riesgo**: el catálogo puede quedar desactualizado (snapshot 2026-11-04); `check` emite un aviso
  advisory de antigüedad, no lo refresca.

## Paths clave

| Path | Rol |
| --- | --- |
| `src/core/discovery.js` | Topología y mapa `.discovery-map.json` |
| `src/core/discovery-glob.js` | Globs a regex con caché |
| `src/core/discovery-state.js` | Armado/serialización pura del estado |
| `src/core/discovery-freshness.js` | Lógica pura de frescura, impacto y `affectedDocs` |
| `src/cli/commands/discovery.js` | Comando `discovery` y `--check --gate/--allow-stale` |
| `src/core/repomix-tier.js` | Tier del proyecto, presupuesto y argumentos del pack |
| `scripts/eval-baseline.mjs` | Snapshot read-only de métricas |
| `src/core/affected-set.js` | Grafo de imports y clausura de dependientes |
| `src/core/test-selection.js` | Plan de tests fail-closed |
| `test/affected-tests.json` | Couplings y triggers del plan de tests |
| `src/core/model-catalog.js` | Parseo, diff y validación del catálogo |
| `src/core/model-catalog.json` | Snapshot commiteado de modelos |
| `src/core/model-declarations.js` | Collector de declaraciones versionadas (agentes + `opencode.json`) |
| `src/core/tier-models.js` | Tiers, cadenas y resolución |
| `scripts/refresh-model-catalog.mjs` | Refresco manual del catálogo |
| `scripts/test-affected.mjs` | Consumidor del plan de tests |
| `src/cli/commands/discovery.js`, `src/cli/index.js` | Comandos `discovery`, `affected`, `check` y `stats` (dispatch) |
