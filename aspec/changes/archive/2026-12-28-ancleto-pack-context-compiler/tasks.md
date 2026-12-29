# Tasks: ancleto-pack-context-compiler

## 0. Preparación y validación de artefactos

- [x] 0.1 Confirmar alcance y restricciones: `ancleto pack` (Context Compiler), plugin OpenCode always-on, allowlists de agentes, tests, archive y release `0.46.0`; fuera de alcance `JEV/**`, `aspec/changes/ancleto-vscode-extension/**`, `docs/technical-discovery/**` y dependencias nuevas. El seed técnico del repo está `STALE` y no se regenera.
- [x] 0.2 Validar la estructura de los deltas: `node --test test/delta-spec-structure.test.js` y `node src/cli/index.js specs check --change ancleto-pack-context-compiler`.
- [x] 0.3 Revisar que las decisiones del proposal referencian requirements existentes/del delta con títulos exactos.

## 1. Context Compiler — implementación (`ancleto pack`)

- [x] 1.1 Crear `src/core/context-pack.js` con el compilador determinista: orden fijo de secciones (`STATE`, `SPECS`, `MEMORY`, `ENV`, `DIFF`, `FILES`, `CHECKS`, `SEED`), render estable sin timestamps ni rutas absolutas y listas ordenadas.
- [x] 1.2 Integrar las fuentes existentes: `STATE`/`DIFF` con `git` compatible PowerShell 5.1 parseando `git status --porcelain -z` (o `-c core.quotepath=false` + split de renames `old -> new`) para que renames y paths con espacios/caracteres especiales sean seeds válidos; `SPECS` desde `aspec/specs/` y deltas activos; `MEMORY` vía `createReadonlyMemoryEngine().searchMemory`; `ENV` vía `.ancleto/machine-env.md`/`machine-env.js`; `CHECKS` vía `parseProjectCommands` de `src/core/guard.js`; `SEED` vía import directo en proceso de `src/core/discovery-freshness.js` (sin spawnear el CLI de discovery); `FILES` vía `computeAffectedSet` o `--files`.
- [x] 1.3 Implementar presupuesto determinista con `CHARS_PER_TOKEN`: asignación por prioridad, `truncated`, `omitted` explícito y `--scope` como fallback/restringido.
- [x] 1.4 Crear `src/cli/commands/pack.js` con flags `--topic`, `--change`, `--files`, `--budget`, `--scope`, `--json`, `--help`/`-h`, exit codes y salida texto/JSON; registrarlo en el dispatch y `SUBCOMMAND_HELP` de `src/cli/index.js`.
- [x] 1.5 Implementar degradación explícita cuando faltan `.git`, `.ancletorc`, `.ancleto/memory.db`, `.ancleto/machine-env.md` o seed.
- [x] 1.6 Confirmar que `package.json` no suma dependencias de runtime.
- [x] 1.7 Implementar el colector git con parseo robusto de `git status --porcelain -z` (renames separados en old/new y paths con espacios/escapes descompuestos a rutas POSIX relativas) y asegurar que `STATE`/`DIFF`/`FILES` lo compartan como semilla de `computeAffectedSet`.

## 2. Context Compiler — tests

- [x] 2.1 Crear `test/context-pack.test.js` (compilador puro e inyectable): orden de secciones, dos ejecuciones byte-idénticas, sin timestamps/rutas absolutas, presupuesto dentro/excedido, `omitted`, `--scope`, degradación sin git/memoria/seed.
- [x] 2.2 Crear `test/cli-pack.test.js` (contrato CLI): `--help` sin escrituras, falta de `--topic` exit no-cero, `--json` parseable, flags inválidos, salida texto.
- [x] 2.3 Actualizar `test/affected-tests.json` y, si corresponde, `test/test-selection.test.js` con los couplings de los archivos y tests nuevos.
- [x] 2.4 Ejecutar acotado: `node --test test/context-pack.test.js test/cli-pack.test.js test/delta-spec-structure.test.js`.
- [x] 2.5 Crear `test/context-pack-git.test.js` (o bloque equivalente) contra un repo temporal real con `git init`: rename con `git mv`, path con espacios y caracteres especiales sin commit, verificando seeds válidos sin comillas residuales y `core.quotepath=false`; ejecutar `node --test test/context-pack-git.test.js`.

## 3. Plugin OpenCode always-on — implementación

- [x] 3.1 Agregar `"plugins": ["./plugins/opencode"]` en `opencode.json` del repositorio.
- [x] 3.2 Extender `AGENT_TARGETS.opencode` con la categoría `plugins` (destino `.opencode/plugins/ancleto-guard.js`) y `package.json` → `files` con `"plugins"`; asegurar que `install`/`upgrade` materializan el plugin de forma idempotente y lo registran en `installedPaths`, y que otros hosts no lo reciben.
- [x] 3.3 Extender `ancleto check` para verificar ausencia/drift del plugin materializado sin romper el contrato existente de mirrors.
- [x] 3.4 Revisar `plugins/opencode/ancleto-guard.js` para mantener delegación en `ancleto guard`, error estructurado al bloquear, fail-open y bajo overhead por comando; actualizar textos “opt-in” del plugin/README.

## 4. Plugin OpenCode always-on — tests y documentación

- [x] 4.1 Actualizar `test/guard-plugin.test.js`: reemplazar expectativas de opt-in por always-on (config del repo, materialización idempotente, error estructurado, fail-open, desactivación `enabled: false`).
- [x] 4.2 Actualizar `test/host-matrix.test.js` para el asset `plugins` de `opencode` y verificar que los demás hosts quedan sin el plugin.
- [x] 4.3 Actualizar `README.md`, `README.es.md` y `plugins/opencode/README.md` para documentar activación always-on, no invasividad y opt-out; en `plugins/opencode/README.md` documentar la medición real del overhead del hook (incluyendo arranque del proceso Node, sin promesa dura de ms).
- [x] 4.4 Ejecutar acotado: `node --test test/guard-plugin.test.js test/host-matrix.test.js`.
- [x] 4.5 Expandir `README.md` y `README.es.md` con la documentación de `ancleto pack`: flags (`--topic`, `--change`, `--files`, `--budget`, `--scope`, `--json`), secciones en orden, semántica de `truncated`/`omitted` y fallback con `--scope`.

## 5. Allowlists de agentes

- [x] 5.1 Agregar `'ancleto pack*': allow` en `agents/technical-discovery.md` (después de `'*': deny`), `agents/coder.md`, `agents/tester.md`, `agents/documenter.md` y `agents/technical-seed-writer.md` antes de las reglas de deny existentes, y sincronizar los mirrors `.opencode/agents/*` con `ancleto upgrade`.
- [x] 5.2 Endurecer `agents/technical-discovery.md` con denys posteriores (después del allow `ancleto pack*`) para metacaracteres/encadenamiento de shell (`&&`, `;`, `|`, redirecciones, backticks, `$(`), de modo que `ancleto pack*` no habilite comandos como `ancleto pack ... && git push`; sincronizar mirrors.
- [x] 5.3 Actualizar `test/content-guards.test.js` para cubrir `ancleto pack*` y la preservación de denies de push/ramas protegidas bajo last-match-wins.
- [x] 5.4 Ejecutar acotado: `node --test test/content-guards.test.js test/delta-spec-structure.test.js`.

## 6. Verificación, release y archive

- [x] 6.1 Ejecutar `npm run lint` y corregir hallazgos.
- [x] 6.2 Ejecutar suite completa `npm test` y confirmar verde.
- [x] 6.3 Ejecutar `node src/cli/index.js check` y verificar que no hay drift de mirrors/config.
- [x] 6.4 Preparar release `0.47.0`: actualizar `package.json` (`version`, `files` con `plugins`), `package-lock.json` (sólo los dos campos raíz de versión), `CHANGELOG.md`, regenerar/sincronizar mirrors con `ancleto upgrade` y revalidar `ancleto check`.
- [x] 6.5 Ejecutar `npm pack --dry-run` y verificar que `plugins/` está incluido en el paquete publicado.
- [x] 6.6 Archivar el change: merge de los deltas a `aspec/specs/` (vía sync/archive determinístico), mover a `aspec/changes/archive/{YYYY-MM-DD}-ancleto-pack-context-compiler/` y verificar frescura del seed en read-only sin regenerarlo.
- [x] 6.7 Actualizar `aspec/backlog.md` con lo hecho, descartado y pendientes (push/publish si el deny-list los bloquea).
- [x] 6.8 Re-ejecutar post-archive `node --test test/delta-spec-structure.test.js` y `node src/cli/index.js check`; confirmar que no se tocaron `JEV/**`, `aspec/changes/ancleto-vscode-extension/**` ni `docs/technical-discovery/**`.

## E2E

- E2E no viable: change de CLI Node puro y plugin de host OpenCode sin interfaz web arrancable; Playwright está deshabilitado en `.ancletorc` y no hay app web en el repo.
