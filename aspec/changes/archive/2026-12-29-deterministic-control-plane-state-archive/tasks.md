# Tasks: deterministic-control-plane-state-archive

## 0. Preparación y validación de artefactos

- [x] 0.1 Confirmar alcance y restricciones: fix `seed-stale-material`, `ancleto state`, `verify --ledger`, `ancleto archive`, extensión del plugin, allowlists y release `0.48.0`; fuera de alcance `JEV/**`, `aspec/changes/ancleto-vscode-extension/**`, `docs/technical-discovery/**` y dependencias de runtime. El seed técnico del repo está `STALE` con `impact: material` y no se regenera.
- [x] 0.2 Validar la estructura de los deltas antes de implementar: `node --test test/delta-spec-structure.test.js` y `node src/cli/index.js specs check --change deterministic-control-plane-state-archive` (se ejecutan cuando el fix de guard del phase 1 desbloquea shell).
- [x] 0.3 Verificar que cada ref `spec:<capability>#<requirement>` de `proposal.md ## Decisiones` coincide con títulos exactos de requirements existentes o del delta.

## 1. Fix `seed-stale-material` (primero; solo edición de archivos, sin shell)

> Nota: hoy el guard bloquea todo comando shell (`node --version`, `npm test`, `git status --short`, `ancleto discovery --check`). Esta fase MUST completarse sólo con `edit`/`write` de archivos; no requiere ejecutar comandos. Una vez aplicada, el shell queda desbloqueado para el resto del change.

- [x] 1.1 En `src/core/guard.js`, acotar `evaluateSeedFreshness` y la regla `seed-stale-material`: bloquear sólo cuando se pase `gate` (`--gate`) o la operación sea de release/archivo (`git push`, `npm publish`, `ancleto archive`, `ancleto state transition archive`); en contexto de desarrollo reportar estado e impacto como hallazgo no bloqueante. Propagar `gate`/contexto desde `evaluateGuard` sin duplicar reglas de `src/core/discovery-freshness.js`.
- [x] 1.2 En `src/cli/commands/guard.js`, agregar el flag `--gate`, derivar la clasificación de release/archivo desde `--command`/`--action`, actualizar `GUARD_USAGE` y la ayuda de `guard` en `src/cli/index.js`.
- [x] 1.3 Actualizar pruebas del fix: `test/guard.test.js` (seed stale material bloquea en gate/release/archivo, no bloquea comandos de desarrollo, conserva contrato de `discovery-freshness`) y `test/cli-guard.test.js` (`--gate`, `--command "npm test"`/`"git status --short"`/`"node --version"`/`"ancleto discovery --check"` pasan, `--help` sin escrituras).
- [x] 1.4 Ejecutar acotado el fix: `node --test test/guard.test.js test/cli-guard.test.js`.

## 2. Máquina de estados determinista `ancleto state` — implementación

- [x] 2.1 Crear `src/core/state.js` con lógica pura: estados ordenados (`proposed → contracted → implementing → verifying → reviewing → archiving → archived`), tabla de eventos (`approve-contract`, `commit-checkpoint`, `tester-pass`, `reviewer-verdict`, `archive`), gates humanos (`approve-contract`, `archive`), lectura/escritura determinista de `.state.json` sin timestamps, estado inferido `proposed` sin escribir y transiciones fail-closed.
- [x] 2.2 Crear `src/cli/commands/state.js` con subcomandos `state`, `state next` y `state transition`, flags `--change`, `--approve`, `--json`, `--help`/`-h`, resolución determinista del change activo (0/≥2 colisiones fail-closed), salida texto/JSON y exit codes; reutilizar `flagValue` de `src/cli/lib/flags.js`.
- [x] 2.3 Registrar `state` en el dispatch de `src/cli/index.js`, agregar `SUBCOMMAND_HELP`/`HELP` y su uso por `--help`.
- [x] 2.4 Integrar el estado en `ancleto pack` (`src/core/context-pack.js` y, si aplica, `src/cli/commands/pack.js`): la sección `STATE` incluye estado actual, gates pendientes y próxima acción leyendo `src/core/state.js` en proceso, sin crear `.state.json` y sin romper la salida byte a byte.

## 3. Máquina de estados — tests

- [x] 3.1 Crear `test/state.test.js`: transiciones válidas por evento, gates sin `--approve` rechazados, transiciones inválidas y JSON ilegible fail-closed sin escritura, `nextAction` por estado incluyendo `archived` (`next: null`), determinismo y ausencia de timestamps.
- [x] 3.2 Crear `test/cli-state.test.js` (helpers `run`/`withDir` de `test/support/cli.js`): `state --json`, `state next --json` (validar objetivo de latencia < 50 ms medido en el test), `state transition` con y sin `--approve`, change activo ambiguo fail-closed, `--help` sin escrituras.
- [x] 3.3 Actualizar `test/context-pack.test.js` y `test/cli-pack.test.js` para la sección `STATE` con `.state.json`, ausencia explícita y salida byte-idéntica.
- [x] 3.4 Actualizar `test/affected-tests.json` con couplings de `src/core/state.js`, `src/cli/commands/state.js`, `src/core/context-pack.js` y `src/cli/index.js` hacia las suites nuevas/existentes.
- [x] 3.5 Ejecutar acotado: `node --test test/state.test.js test/cli-state.test.js test/context-pack.test.js test/cli-pack.test.js test/delta-spec-structure.test.js`.

## 4. Validation Ledger `ancleto verify --ledger` — implementación

- [x] 4.1 Crear `src/core/validation-ledger.js`: resolver change (fail-closed 0/≥2), parsear comandos declarados con `parseProjectCommands` (sólo claves de validación; omitidas a `not-configured`), sembrar `computeAffectedSet` desde archivos cambiados y `planTestSelection` sobre `test/affected-tests.json`, y componer ledger compile-only determinista sin timestamps ni rutas absolutas: entradas `pending`/`exitCode: null` sin ejecutar comandos (runner inyectable sólo para tests); sin comandos declarados fail-closed.
- [x] 4.2 Crear `src/cli/commands/verify.js` con `ancleto verify --ledger [--change <slug>] [--json] [--help]`: `--ledger` obligatorio, salida texto/JSON, sin ejecutar comandos declarados, exit no-cero sólo ante `fail` y ante error de entrada.
- [x] 4.3 Registrar `verify` en el dispatch de `src/cli/index.js`, `SUBCOMMAND_HELP` y `HELP`.

## 5. Validation Ledger — tests

- [x] 5.1 Crear `test/validation-ledger.test.js`: compilación con comandos inyectados, orden de declaración, ledger determinista, comando fallido registrado con exit no-cero, sin comandos declarados fail-closed, selección de tests con `affected-set`/`test-selection` y selección vacía explícita.
- [x] 5.2 Crear `test/cli-verify.test.js`: `verify --ledger --json` con proyecto temporal declarando comandos, fallo de check, `--ledger` ausente, `--help` sin escrituras.
- [x] 5.3 Actualizar `test/affected-tests.json` con couplings de `src/core/validation-ledger.js`, `src/cli/commands/verify.js` y `src/cli/index.js`.
- [x] 5.4 Ejecutar acotado: `node --test test/validation-ledger.test.js test/cli-verify.test.js`.

## 6. Archive determinista `ancleto archive` — implementación

- [x] 6.1 Crear `src/core/archive.js`: pipeline fail-closed `merge` (reutilizando `parseDeltaSpec`/`mergeSpecText` de `src/core/specs-merge.js`; sin delta, validar cita `spec:<capability>#<requirement>`) → preflight (gate de frescura reutilizando `src/core/discovery-freshness.js` + keywords canónicos reutilizando la validación de `specs check`) → extracción/preflight read-only de candidatos de `proposal.md ## Decisiones` (sólo `memory_key` propia y `Estado: aprobado`; reglas de lote único, refs resolubles, sin `path:` dentro del change, sin candidatos de sesión) → move a `aspec/changes/archive/YYYY-MM-DD-<slug>/` sin alterar archivos salvo `.state.json` finalizado en `archived`.
- [x] 6.2 En `src/core/archive.js`, implementar `--allow-stale` (sólo exime el gate de frescura y queda en el reporte) y `--approve` obligatorio (sin la flag, cero escrituras); reporte determinista con `change`, `approved`, `allowStale`, `merged`, `preflight`, `candidates`, `archivedTo`, `state`.
- [x] 6.3 Crear `src/cli/commands/archive.js` con `ancleto archive <slug> [--approve] [--allow-stale] [--json] [--help]`, exit codes y salida texto/JSON; registrar `archive` en dispatch, `SUBCOMMAND_HELP` y `HELP` de `src/cli/index.js`.

## 7. Archive determinista — tests

- [x] 7.1 Crear `test/archive.test.js` (dependencias inyectadas y filesystem temporal): merge feliz y conflictivo, cita de conformidad resoluble/irresoluble, preflight de seed con y sin `--allow-stale`, extracción de candidatos aprobados, bloque inválido con cero escrituras y change no movido, cero candidatos continúa, sin `--approve` no escribe, finalización de `.state.json` en `archived` y fallo previo sin cambios de estado.
- [x] 7.2 Crear `test/cli-archive.test.js`: `archive <slug> --approve --json` en proyecto temporal, target existente fail-closed, `--allow-stale`, `--help`.
- [x] 7.3 Actualizar `test/affected-tests.json` con couplings de `src/core/archive.js`, `src/cli/commands/archive.js` y `src/cli/index.js`.
- [x] 7.4 Ejecutar acotado: `node --test test/archive.test.js test/cli-archive.test.js`.

## 8. Plugin OpenCode no invasivo — implementación y tests

- [x] 8.1 En `plugins/opencode/ancleto-guard.js`, mantener `tool.execute.before` y agregar el hook de finalización (`tool.execute.after` en `server` y su equivalente en `setup` si existe) fail-open: registrar el resultado en el ledger cuando el comando coincide con una validación declarada en `PRODUCT.md` y exponer `state next` sin mutar prompts, tools, `opencode.json` ni inyectar texto dinámico/timestamps en el prefijo cacheado; `options.enabled === false` desactiva todos los hooks.
- [x] 8.2 Actualizar `plugins/opencode/README.md` con el comportamiento no invasivo, el fix de seed y la medición del hook.
- [x] 8.3 Actualizar `test/guard-plugin.test.js`: hook before con fix de seed (comando de desarrollo no bloquea), hook after registra resultado fail-open, fallo del CLI/ledger no bloquea, inmutabilidad de prompts/tools, `state next` sin turnos LLM y opt-out `enabled: false`.
- [x] 8.4 Ejecutar acotado: `node --test test/guard-plugin.test.js`.

## 9. Allowlists de agentes

- [x] 9.1 Actualizar `agents/coder.md` y `agents/tester.md`: agregar `'ancleto state*': allow` y `'ancleto verify*': allow` preservando deny-lists existentes (`git push`, `npm publish`, `az`, `rm -rf`, ramas protegidas) en orden last-match-wins.
- [x] 9.2 Actualizar `agents/documenter.md`: agregar `'ancleto state*': allow` y `'ancleto archive*': allow` preservando deny-lists.
- [x] 9.3 Endurecer/actualizar `agents/technical-discovery.md`: permitir sólo `'ancleto state': allow` y `'ancleto state next*': allow` preservando la deny `'*'` inicial y las deny posteriores de metacaracteres/encadenamiento; no habilitar `state transition`, `verify*` ni `archive*`.
- [x] 9.4 Actualizar `test/content-guards.test.js` (o suite de allowlists correspondiente) con aserciones de las allowlists por agente, el endurecimiento de `@technical-discovery`, la preservación de deny-lists y la ausencia de allowlists en agentes sin bash; ejecutar `node --test test/content-guards.test.js`.

## 10. Documentación

- [x] 10.1 Actualizar `README.md` y `README.es.md` con `ancleto state` (`next`, `transition`), `ancleto verify --ledger`, `ancleto archive`, el fix de `seed-stale-material` y `--gate`.
- [x] 10.2 Verificar coherencia de `plugins/opencode/README.md` y docs de comandos con el `HELP` de `src/cli/index.js`.

## 11. Validación final del change

- [x] 11.1 E2E no viable: herramienta CLI sin comportamiento web visible; no hay herramienta E2E declarada en `.ancletorc` ni en `PRODUCT.md` → `## Project Commands`; no se agregan tests E2E.
- [x] 11.2 Ejecutar `node src/cli/index.js specs check --change deterministic-control-plane-state-archive`.
- [x] 11.3 Ejecutar `npm run lint` y `npm test` (suite declarada completa) en verde.
- [x] 11.4 Ejecutar `node src/cli/index.js check` y `npm pack --dry-run` en verde.
- [x] 11.5 Ejecutar `node src/cli/index.js verify --ledger --change deterministic-control-plane-state-archive --json` y verificar el ledger generado.

## 12. Archive del change y release prep `0.48.0`

- [x] 12.1 Actualizar en `proposal.md ## Decisiones` el `Estado` de las decisiones implementadas a `aprobado` (sólo las efectivamente adoptadas; las descartadas a `descartado`/`enmendado`), y documentar cualquier decisión nueva tomada durante la implementación con `memory_key`, alternativa descartada, motivo y refs resolubles.
- [x] 12.2 Transicionar el estado del change hasta `reviewing` (`ancleto state transition approve-contract --change deterministic-control-plane-state-archive --approve`, `commit-checkpoint`, `tester-pass`, `reviewer-verdict`) según corresponda.
- [x] 12.3 Archivar el change con `node src/cli/index.js archive deterministic-control-plane-state-archive --approve --allow-stale --json` (seed `STALE material` preexistente; `--allow-stale` explícito y registrado) y verificar el reporte de candidatos y el move a `aspec/changes/archive/2026-12-28-deterministic-control-plane-state-archive/`.
- [x] 12.4 Actualizar `CHANGELOG.md` con `## [0.48.0] - 2026-12-28` (Added/Changed/Fixed/Tests) y subir a `0.48.0` `package.json` → `version` y `package-lock.json` → `version` y `packages[""].version` (sólo esos dos campos raíz del lock).
- [x] 12.5 Sincronizar mirrors y assets con `node src/cli/index.js upgrade` (sin `--tier`) y verificar con `node src/cli/index.js check` sin drift; incluir `.opencode/agents/**`, `.opencode/plugins/**` y `.ancletorc` actualizado por el upgrade.
- [x] 12.6 Revalidar tras el release prep: `node src/cli/index.js specs check`, `node src/cli/index.js check`, `npm run lint`, `npm test` y `npm pack --dry-run`.
- [x] 12.7 Actualizar `aspec/backlog.md` con lo hecho, lo descartado y lo pendiente de este change.
- [x] 12.8 Commitear todo en la rama `feat/deterministic-control-plane-state-archive` con Conventional Commits; NO ejecutar `git push` ni `npm publish` (los ejecuta Damián).
