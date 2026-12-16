# Proposal: Ola 2 Bloque 1 — recorte de `agents/orchestrator.md` a skills on-demand

**Funcional con delta `ADDED` en `prompt-contracts`.** Se recorta `agents/orchestrator.md` de
`52,250 B` (455 líneas) a ~18–24 KB extrayendo bloques no-núcleo a skills on-demand bajo `skills/`
(mirrored a `.opencode/skills/`), conservando intacto el núcleo contractual y la operatividad bajo
`opencode-go/deepseek-v4.1-flash`.

## Contexto

- Primer bloque de la Ola 2 de `@ancleto/spec`, partiendo de `origin/main` (`c79cd6d`, cierre de Ola 1).
- El technical seed está `STALE` con `impact: material` (área removida `.ancleto-writer.json` y
  `package-lock.json`; el seed declara 21 skills y el árbol tiene 22). Por brief: **no regenerar** el
  technical seed; sólo observación con `discovery --check`.
- La Ola 1 (Bloque 3) ya migró los guards `C2` a asserts semánticos/de contrato/anclas estables, de modo
  que extraer prosa no-núcleo a skills on-demand no debe romper falsamente la suite. `aspec/specs/prompt-contracts/spec.md`
  es la fuente de verdad de los contratos del orquestador.

## Propuesta

### Entregable A — Recorte de `agents/orchestrator.md` a skills on-demand

- Extraer a skills on-demand bajo `skills/` los bloques no-núcleo candidatos del brief: Path A (~6.6 KB),
  Path B (~2.7 KB), Team Memory (~2.8 KB), Explore (~2.4 KB), Seed (~2.2 KB), Communication (~2.0 KB),
  Machine Env (~2.0 KB) y prosa redundante, hasta llevar `agents/orchestrator.md` a ~18–24 KB.
- Dejar en `agents/orchestrator.md` un núcleo limpio con punteros claros a la skill on-demand de cada
  flujo, preservando la capacidad operativa bajo `opencode-go/deepseek-v4.1-flash`.
- Las skills nuevas cumplen la convención de frontmatter (`name`, `description`, `license`,
  `compatibility`, `metadata` con `author: ancleto` y `version: '1.0'`) y se copian al mirror
  `.opencode/skills/` mediante `ancleto upgrade` (sin registro adicional).

### Entregable B — Integridad de contratos y guards

- Conservar en `agents/orchestrator.md` los headings y literales contractuales que los guards vigentes
  asertan (entre ellos `Resolved Context Envelope`, `### Handling subagent returns`,
  `### Project memory rules per delegation`, `### Path A: Spec-Required Changes`, `### Git ownership`,
  `## Active Change Check`, `## Triage Rules`, `## Team Memory`, `## Machine Environment`,
  `## Project Memory Rules`, `### Contract Checkpoint`, `### MANDATORY STOPS`, `git status --short`,
  `tools: bash: false`, la exención del techo de lecturas y los tokens de contrato de retorno/seed/garantías).
- No debilitar ningún guard: sólo se actualiza `test/content-guards.test.js` si el delta de spec lo
  justifica (por ejemplo, mover un literal a su skill on-demand), manteniendo la salvaguarda y la mutación.
- Mantener las reglas globales de contenido: sin CLI `aspec` retirada y sin `AskUserQuestion` en
  `agents/orchestrator.md` ni en `skills/**/*.md`; `test/content-guards.test.js` sin `eslint-disable`.

### Entregable C — Validación, Snapshot T5, backlog y cierre

- Regenerar mirrors con `ancleto upgrade` (`node src/cli/index.js upgrade`) y verificar
  `node src/cli/index.js check` sin drift de contenido en `.opencode/`.
- Correr gates post-archive: `npm run lint`, `node --test "test/*.test.js"` (reportar
  pass/skipped/fail y duración ms), `node src/cli/index.js check`,
  `node src/cli/index.js specs check` y `node src/cli/index.js discovery --check` (sólo observación,
  sin regenerar seed).
- Ejecutar el baseline read-only con `scripts/eval-baseline.mjs` a
  `C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola2-slim/baseline-t5-slim.json` y `.md`; reportar la
  reducción exacta de líneas/bytes de `agents/orchestrator.md` frente a 455 líneas / 52,250 B y el total
  `agents/*.md` frente a 1,868 líneas / 148,249 B.
- Actualizar `aspec/backlog.md` registrando el cierre de Ola 2 Bloque 1 (`slim orchestrator.md`).
- Revisión completa con `@reviewer` hasta `APPROVE`, archive con sync de deltas a `aspec/specs/**` y
  move a `aspec/changes/archive/`, reporte de cierre en
  `C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola2-slim/reporte.md`, resumen en `.../handoff.txt`
  y notificación a Marley vía `orca orchestration send`.

## Requisitos

- `agents/orchestrator.md` queda en el rango objetivo (~18–24 KB) con el núcleo contractual intacto y
  punteros explícitos a cada skill on-demand de flujo.
- Las skills on-demand nuevas viven en `skills/` con frontmatter conforme y se materializan en
  `.opencode/skills/` al correr `ancleto upgrade`; `ancleto check` queda sin drift.
- Los contratos de `prompt-contracts` (retornos de subagente, seed, Team Memory, Machine Environment,
  Path A/Git ownership/Contract Checkpoint, Triage, Active Change Check, archivo, techo de lecturas)
  permanecen verificados por guards y documentados en la spec sin pérdida de salvaguardas.
- `test/content-guards.test.js` sólo cambia si el delta lo justifica, conserva mutaciones y sigue sin
  directivas `eslint-disable`; `test/linter-config.test.js` sigue verde.
- `aspec/specs/prompt-contracts/spec.md` se actualiza sólo vía sync/archive del delta.

## No objetivos

- No implementar `ancleto guard` ni el plugin piloto de OpenCode (Ola 2 Bloque 2).
- No regenerar `docs/technical-discovery/` (seed `STALE`/`impact: material` queda documentado).
- No tocar `JEV` ni `aspec/changes/ancleto-vscode-extension/`.
- No cambiar la versión de `package.json`, no hacer `git push` ni release npm.
- No agregar dependencias externas de runtime.

## Riesgos

- **Pérdida silenciosa de un contrato al recortar:** mitigado conservando las anclas contractuales en
  `agents/orchestrator.md` y corriendo los guards con sus mutaciones.
- **Drift entre fuente y mirror `.opencode/`:** mitigado regenerando con `ancleto upgrade` y verificando
  `ancleto check` sin avisos de drift.
- **Skills nuevas con frontmatter inválido o referencias rotas:** mitigado con la convención de
  `skill-frontmatter-adapters` y la suite de guards.
- **Seed declarado `STALE` con `impact: material`:** no se regenera por decisión explícita; se registra
  la deriva en el reporte de cierre.

## Validación planificada

- `npm run lint` (exit 0, sin `eslint-disable`).
- `node --test "test/*.test.js"` con pass/skipped/fail y duración ms reportados.
- `node --test test/content-guards.test.js` y `node --test test/linter-config.test.js` para validación
  puntual (rutas explícitas; nunca `node --test` sin acotar).
- `node src/cli/index.js upgrade` y luego `node src/cli/index.js check` (sin drift en `.opencode/`).
- `node src/cli/index.js specs check` y `node src/cli/index.js discovery --check` (observación).
- Baseline read-only:
  `node scripts/eval-baseline.mjs --out C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola2-slim/baseline-t5-slim.json --markdown-out C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola2-slim/baseline-t5-slim.md`.
- Formatter `not-configured`; typecheck no aplica (JavaScript ESM).

## Autorización de paths

Permitidos para este change:

- `agents/orchestrator.md`
- `skills/**` (skills on-demand nuevas o actualizadas)
- `test/content-guards.test.js` (sólo si el delta lo justifica)
- `aspec/changes/slim-orchestrator-on-demand-skills/**`
- `aspec/specs/**` (sólo vía sync/archive del delta)
- `aspec/backlog.md`
- `.opencode/**` (mirrors generados; ignorados por git)

Fuera de autorización: `docs/technical-discovery/**`, `JEV/**`,
`aspec/changes/ancleto-vscode-extension/**`, `package.json` (versión), `ancleto guard`/plugin OpenCode,
cualquier push o release npm.

## Decisiones

- **memory_key:** orchestrator-slim-on-demand-skills
  **Elección:** extraer los bloques no-núcleo de `agents/orchestrator.md` a skills on-demand bajo `skills/`, dejando en el orquestador un núcleo limpio con punteros por flujo.
  **Descartado:** recortar prosa dentro del mismo archivo sin skills on-demand, o dividir el orquestador en agentes nuevos.
  **Justificación:** reduce el costo de contexto del orquestador sin cambiar el ruteo ni agregar agentes; `ancleto upgrade` copia el directorio `skills/` completo y los guards ya son semánticos.
  **Refs:** `spec:prompt-contracts#Guards C2 semánticos y estables ante el recorte de prompts`, `path:agents/orchestrator.md`
  **Estado:** propuesto

- **memory_key:** orchestrator-contract-anchors-preserved
  **Elección:** mantener en `agents/orchestrator.md` los headings y tokens contractuales asertados por los guards y mover sólo la prosa operativa a las skills, actualizando `test/content-guards.test.js` sólo si el delta lo justifica y conservando cada salvaguarda con su mutación.
  **Descartado:** relajar o borrar guards para acomodar el recorte, o mover a skills los headings contractuales.
  **Justificación:** preserva Q ≥ 0,90 y las salvaguardas intocables de `prompt-contracts` mientras se logra la reducción de tamaño objetivo.
  **Refs:** `spec:prompt-contracts#Salvaguardas intocables por el recorte`, `spec:prompt-contracts#Asserts de comportamiento en los content guards`, `path:test/content-guards.test.js`
  **Estado:** propuesto
