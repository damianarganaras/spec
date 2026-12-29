# Tasks: dag-parallelism-fast-lane

> E2E no viable: el proyecto es una CLI Node/ESM sin aplicaciÃ³n web arrancable ni herramienta E2E declarada en `PRODUCT.md` â†’ `## Project Commands`; no se inventan tareas ni comandos E2E.

## 0. Preflight y alcance

- [x] 0.1 Confirmar rama `feat/dag-parallelism-fast-lane` y que no se tocan JEV, `ancleto-vscode-extension/` ni `aspec/changes/ancleto-vscode-extension/`.
- [x] 0.2 Verificar que cada `spec:<capability>#<requirement>` de `proposal.md ## Decisiones` coincide con un tÃ­tulo exacto de requirement canÃ³nico o del delta de este change.
- [x] 0.3 Leer `PRODUCT.md` â†’ `## Project Commands` y registrar las validaciones declaradas (`npm run lint`, `npm test` = `node --test "test/*.test.js"`); cualquier invocaciÃ³n acotada usa rutas explÃ­citas.

## 1. R4 â€” Fix de `isClosingOperation` en `guard.js`

- [x] 1\.1 Implementar en `src/core/guard.js` la clasificaciÃ³n de operaciÃ³n de cierre por ejecutable real del segmento (`ancleto` con `archive` o `state transition archive`; `npm` con subcomando `publish`; `git` con subcomando real `push`), preservando tokenizaciÃ³n quote-aware, valores de opciones globales de git, `action` explÃ­cito y desenvolvimiento recursivo de `sh -c`/`bash -c`; ignorar argumentos/mensajes de ejecutables distintos de `ancleto`/`npm`/`git` (p. ej. `orca`) y mensajes de `git commit`/`git tag`.
- [x] 1.2 Agregar en `test/guard.test.js` el test reproducido de R4: `orca orchestration send --body '... ancleto archive ...'` â†’ `false`; `evaluateSeedFreshness` con seed `STALE`/`material` o `MISSING` no bloquea ese comando; aÃ±adir casos `orca ... --body 'git push'`, `echo "npm publish"`, multi-segmento y conservar `sh -c "git push"` â†’ `true` y `git commit`/`git tag` â†’ `false`.
- [x] 1.3 Ejecutar acotado: `node --test test/guard.test.js test/cli-guard.test.js`.

## 2. R1 â€” `parallelActions` en `ancleto state next` y orquestaciÃ³n DAG

- [x] 2\.1 Extender `nextAction` en `src/core/state.js` con `parallelActions` aditivo: `contracted` â†’ `coder-implementation` (`coder`, `implement`, `src/**`), `tester-tests` (`tester`, `write-tests`, `test/**`), `seed-check` (`technical-discovery`, `seed-check`, `docs/technical-discovery/**`, `readOnly: true`); `implementing` agrega `reviewer-checkpoint` (`reviewer`, `review-checkpoint`, `affected-set`, `readOnly: true`); resto de estados `[]`. Mantener `schemaVersion: 1` y campos existentes sin cambios de tipo/semÃ¡ntica.
- [x] 2\.2 Ajustar `src/cli/commands/state.js` sÃ³lo si es necesario para el contrato JSON aditivo y actualizar `STATE_USAGE`/ayuda si corresponde.
- [x] 2.3 Actualizar `test/state.test.js` y `test/cli-state.test.js` para `parallelActions` por estado, orden canÃ³nico, determinismo, compatibilidad de `change`/`state`/`next`/`pendingGates`/`schemaVersion` y objetivo `< 50 ms`.
- [x] 2\.4 Actualizar `agents/orchestrator.md` (Path A: implementaciÃ³n/testing) y `skills/ancleto-orchestrator-playbook/SKILL.md` (Path A) para documentar la ejecuciÃ³n paralela `@coder` âˆ¥ `@tester` âˆ¥ seed check con propiedad disjunta y `@reviewer` incremental por checkpoint congelado, con serializaciÃ³n ante solapamiento y puntero sin duplicar la definiciÃ³n canÃ³nica.
- [x] 2.5 Actualizar `test/content-guards.test.js` con los anchors del contrato de paralelismo DAG y review incremental, y ejecutar `node --test test/state.test.js test/cli-state.test.js test/content-guards.test.js`.

## 3. R2 â€” Fast-lane determinista de conformidad

- [x] 3\.1 Extraer el resolvedor de citas `spec:<capability>#<requirement>` a `src/core/spec-citations.js` (parseo, validaciÃ³n, resoluciÃ³n de capability/spec/tÃ­tulo exacto) y reutilizarlo en `src/core/archive.js` sin cambiar su comportamiento fail-closed.
- [x] 3\.2 Implementar `src/core/conformity.js`: validaciÃ³n de `--ref`/`--slug`/change existente, resoluciÃ³n compartida, generaciÃ³n atÃ³mica de `aspec/changes/<slug>/proposal.md` mÃ­nima (con cita resoluble) y `.state.json` (`schemaVersion: 1`, `state: proposed`, `events: []`, sin timestamps ni rutas absolutas), sin escribir en `aspec/specs/**/*.md` ni crear `specs/`.
- [x] 3\.3 Implementar `src/cli/commands/conformity.js` y registrarlo en `src/cli/index.js` (dispatch, `HELP`, `SUBCOMMAND_HELP`): flags `--ref`, `--slug`, `--json`, `--help|-h`, exit codes `0` Ã©xito / `2` validaciÃ³n o resoluciÃ³n fail-closed / `1` error de escritura, `--help` sin escrituras.
- [x] 3.4 Crear `test/conformity.test.js` (core: resoluciÃ³n, generaciÃ³n determinista, fail-closed sin escrituras) y `test/cli-conformity.test.js` (CLI: Ã©xito con `--json`, cita/spec/Requirement inexistente, ref malformada, slug invÃ¡lido, change existente, `--help`, archive `sin delta`, objetivo de rendimiento `< 50 ms` medido en test).
- [x] 3\.5 Actualizar `agents/orchestrator.md` (Triage Rules / Spec Generation), `skills/ancleto-orchestrator-playbook/SKILL.md`, `skills/ancleto-workflow/SKILL.md` y `skills/triage-clarifier/SKILL.md` para documentar el fast-lane `ancleto conformity`, la omisiÃ³n de `@spec-writer` y el archive `sin delta`, con punteros sin duplicar texto normativo.
- [x] 3.6 Actualizar `test/content-guards.test.js` con los anchors del fast-lane de conformidad y ejecutar `node --test test/conformity.test.js test/cli-conformity.test.js test/archive.test.js test/cli-archive.test.js test/specs-merge.test.js test/content-guards.test.js`.

## 4. R3 â€” Scorer de riesgo determinista y Path B colapsado

- [x] 4\.1 Implementar `src/core/risk-scorer.js` puro y determinista: allowlist documental (`README.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `docs/**/*.md`, `aspec/backlog.md`) â†’ `low`; `src/**`, `agents/**`, `skills/**`, `commands/**`, `templates/**`, `plugins/**`, `scripts/**`, `aspec/specs/**`, `aspec/changes/**`, `.github/**`, `package.json`, `package-lock.json` y extensiones de cÃ³digo/config â†’ `high`; `test/**`, rutas desconocidas, lista vacÃ­a y entradas ambiguas â†’ `medium` fail-closed; `recommendedPath` `fast-lane` sÃ³lo para `low`, orden de seÃ±ales estable.
- [x] 4\.2 Implementar `src/cli/commands/risk.js` y registrarlo en `src/cli/index.js` (dispatch, `HELP`, `SUBCOMMAND_HELP`): `--files <csv>`, `--base <ref>`, `--json`, `--help|-h`; uso de git para rutas cambiadas cuando no hay `--files`; fallo de git exit `2` con `ok: false`; exit `0` con clasificaciÃ³n calculada; comando read-only.
- [x] 4.3 Crear `test/risk-scorer.test.js` (seÃ±ales y umbrales `low`/`medium`/`high`, determinismo, orden estable, lista vacÃ­a fail-closed) y `test/cli-risk.test.js` (`--files`, `--json`, exit codes, `--base`/fallo de git fail-closed en entorno no git, `--help` sin escrituras).
- [x] 4\.4 Actualizar `agents/orchestrator.md` (Path B/Triage) y `skills/ancleto-orchestrator-playbook/SKILL.md` (Path B) para ejecutar `ancleto risk --json`, colapsar docs/typo `low` a `ancleto pack` + `npm run lint` + commit y escalar automÃ¡ticamente `medium`/`high`/fallo a `spec-required`.
- [x] 4.5 Actualizar `test/content-guards.test.js` con los anchors del scorer y Path B; ejecutar `node --test test/risk-scorer.test.js test/cli-risk.test.js test/content-guards.test.js`.

## 5. Allowlists, mirrors y mapeo de tests

- [x] 5\.1 Actualizar frontmatter de `agents/coder.md`, `agents/tester.md` y `agents/documenter.md` agregando `'ancleto conformity*': allow` y `'ancleto risk*': allow` antes de las deny-lists, preservando el orden last-match-wins y todas las denies existentes; no agregar entradas a `agents/technical-discovery.md` (permanece endurecido) ni a agentes sin `bash: true`.
- [x] 5.2 Actualizar `test/content-guards.test.js` con aserciones de las allowlists nuevas por rol, el endurecimiento de `@technical-discovery` (rechaza `ancleto conformity*` y `ancleto risk*`) y la preservaciÃ³n de deny-lists; ejecutar `node --test test/content-guards.test.js`.
- [x] 5.3 Actualizar `test/affected-tests.json` con los couplings de `src/core/{state,guard,spec-citations,conformity,risk-scorer,archive}.js`, `src/cli/commands/{state,conformity,risk,guard,archive}.js` y `src/cli/index.js` hacia sus suites.
- [x] 5\.4 Regenerar mirrors con `node src/cli/index.js upgrade` y verificar `node src/cli/index.js check` sin drift en `.opencode/agents/`.

## 6. ValidaciÃ³n, archive y release 0.50.0

- [ ] 6.1 Validaciones declaradas: `npm run lint`, `npm test`, `node src/cli/index.js specs check`, `node src/cli/index.js check`, `npm pack --dry-run`, `node scripts/eval-baseline.mjs`; todas en verde.
- [ ] 6.2 Verificar que cada spec delta y canonical usa los keywords canÃ³nicos (`### Requirement:`, `#### Scenario:`, `**WHEN**`/`**THEN**`/`**AND**`, `SHALL`) y que `node src/cli/index.js specs check` no reporta faltantes.
- [ ] 6.3 Promover las decisiones aprobadas de `proposal.md ## Decisiones` (actualizar `Estado: aprobado` sÃ³lo con aprobaciÃ³n explÃ­cita cuando corresponda) y archivar con `ancleto archive dag-parallelism-fast-lane --approve --allow-stale`.
- [ ] 6.4 Preparar release `0.50.0`: actualizar `package.json` (`version: 0.50.0`), los 2 campos raÃ­z de versiÃ³n de `package-lock.json` (sin `npm install --package-lock-only`) y `CHANGELOG.md`; ejecutar `node src/cli/index.js upgrade` para sincronizar mirrors y verificar con `node src/cli/index.js check`.
- [ ] 6.5 Actualizar `aspec/backlog.md` con lo hecho, lo descartado y lo pendiente; commitear todo en `feat/dag-parallelism-fast-lane` (sin `git push`, sin tag, sin `npm publish`).
