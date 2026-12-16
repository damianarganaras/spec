# Tasks: slim-orchestrator-on-demand-skills

## 0. Preparación y contrato

- [x] 0.1 Confirmar que no existe un change activo `slim-orchestrator-on-demand-skills` y que la rama nueva parte de `origin/main` (`c79cd6d`) con árbol limpio; no hacer `git push` ni release.
- [x] 0.2 Registrar: `E2E no viable: @ancleto/spec es una CLI sin aplicación web arrancable ni herramienta E2E declarada; la validación usa node:test con node --test "test/*.test.js" y guards de contenido.`
- [x] 0.3 Confirmar el alcance: Entregable A (recorte a skills on-demand), Entregable B (integridad de contratos/guards), Entregable C (validación, Snapshot T5, backlog, review, archive, reporte y handoff); fuera de alcance `ancleto guard`/plugin OpenCode, `docs/technical-discovery/**`, `JEV/**`, `aspec/changes/ancleto-vscode-extension/**`, versión de `package.json`, push y release.
- [x] 0.4 Registrar el estado del technical seed (`STALE`, `impact: material`: `.ancleto-writer.json` y `package-lock.json` removidos; 21 vs 22 skills) y la decisión explícita de NO regenerarlo.

## 1. Entregable A — Recorte de `agents/orchestrator.md` a skills on-demand

- [x] 1.1 Medir `agents/orchestrator.md` (455 líneas / 52,250 B) y el total `agents/*.md` (1,868 líneas / 148,249 B), y verificar el delta `specs/prompt-contracts/spec.md` con `node --test test/delta-spec-structure.test.js`.
- [x] 1.2 Diseñar el mapa de extracción a skills on-demand para Path A (~6.6 KB), Path B (~2.7 KB), Team Memory (~2.8 KB), Explore (~2.4 KB), Seed (~2.2 KB), Communication (~2.0 KB), Machine Env (~2.0 KB) y prosa redundante.
- [x] 1.3 Crear/actualizar las skills on-demand bajo `skills/` con la prosa operativa extraída y frontmatter conforme (`name`, `description`, `license`, `compatibility`, `metadata` con `author: ancleto` y `version: '1.0'`), sin CLI `aspec` retirada ni `AskUserQuestion`.
- [x] 1.4 Recortar `agents/orchestrator.md` a ~18–24 KB dejando el núcleo contractual y punteros explícitos a cada skill on-demand por flujo, preservando la operatividad bajo `opencode-go/deepseek-v4.1-flash`.
- [x] 1.5 Verificar la presencia de los headings y tokens contractuales asertados por los guards (`### Handling subagent returns`, `### Project memory rules per delegation`, `### Path A: Spec-Required Changes`, `### Git ownership`, `## Active Change Check`, `## Triage Rules`, `## Team Memory`, `## Machine Environment`, `## Project Memory Rules`, `### Contract Checkpoint`, `### MANDATORY STOPS`, `Resolved Context Envelope`, `git status --short`, `tools: bash: false`, exención del techo de lecturas, tokens de retorno/seed/garantías/Team Memory y orden de archive).

## 2. Entregable B — Contratos y guards

- [x] 2.1 Correr `node --test test/content-guards.test.js` y `node --test test/linter-config.test.js`; evaluar cada fallo para distinguir un contrato movido a skill on-demand de una regresión real.
- [x] 2.2 Actualizar `test/content-guards.test.js` sólo para los asserts justificados por el delta (`Recorte de agents/orchestrator.md a skills on-demand`), conservando la salvaguarda y la prueba por mutación de cada guard y sin directivas `eslint-disable`.
- [ ] 2.3 Si se actualiza algún guard, repetir la mutación en copia scratch para confirmar que el invariante ausente rompe y que el presente pasa; correr `node --test test/content-guards.test.js` y `node --test test/linter-config.test.js` en verde.

## 3. Entregable C — Mirrors, validación y Snapshot T5

- [x] 3.1 Ejecutar `node src/cli/index.js upgrade` para regenerar `.opencode/` (agents, commands, skills) y confirmar que las skills on-demand nuevas se materializan en `.opencode/skills/`.
- [x] 3.2 Correr `npm run lint` y confirmar exit 0.
- [x] 3.3 Correr `node --test "test/*.test.js"` y reportar pass/skipped/fail y duración en ms.
- [x] 3.4 Correr `node src/cli/index.js check` y confirmar 0 drift de contenido en `.opencode/`; si aparece drift, regenerar sólo con `ancleto upgrade` y documentarlo.
- [x] 3.5 Correr `node src/cli/index.js specs check` y confirmar en verde.
- [x] 3.6 Correr `node src/cli/index.js discovery --check` en modo observación, registrar estado/impacto y NO regenerar el technical seed.
- [x] 3.7 Ejecutar el baseline read-only: `node scripts/eval-baseline.mjs --out C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola2-slim/baseline-t5-slim.json --markdown-out C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola2-slim/baseline-t5-slim.md`; reportar la reducción exacta de líneas/bytes de `agents/orchestrator.md` y del total `agents/*.md`.

## 4. Cierre, revisión, archive y handoff

- [x] 4.1 Actualizar `aspec/backlog.md` registrando el cierre de Ola 2 Bloque 1 (`slim orchestrator.md`) con métricas, validaciones y pendientes (Bloque 2 sigue pendiente).
- [ ] 4.2 Solicitar revisión completa con `@reviewer` y resolver hallazgos hasta obtener `APPROVE`.
- [ ] 4.3 Archivar el change: sync del delta a `aspec/specs/prompt-contracts/spec.md`, mover a `aspec/changes/archive/{YYYY-MM-DD}-slim-orchestrator-on-demand-skills/` y verificar frescura del technical seed en read-only sin regenerarlo (si `STALE` con `impact: material`, avisar y no regenerar sin aprobación explícita).
- [ ] 4.4 Re-ejecutar post-archive las validaciones del Entregable C (`lint`, suite completa con métricas, `check`, `specs check` y Snapshot T5 si aplica) y confirmar que no se tocaron paths fuera de autorización ni hubo push/release.
- [ ] 4.5 Escribir el reporte de cierre en `C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola2-slim/reporte.md` y el resumen ejecutivo denso (10–18 líneas) en `.../handoff.txt`.
- [ ] 4.6 Notificar a Marley con `orca orchestration send --to bot:Marley --type handoff --subject 'Ola 2 Bloque 1 (slim orchestrator) @ancleto/spec lista para PR' --body-file 'C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola2-slim/handoff.txt'`.
