# Tasks: contract-slim-json-returns

Rama de trabajo: `feat/contract-dedup-slim-json-returns`. Sin `git push` ni `npm publish`.
Validaciones declaradas en `PRODUCT.md` → `## Project Commands`: `npm run lint`, `npm test`
(`node --test "test/*.test.js"`), `node src/cli/index.js specs check`,
`node src/cli/index.js check`, `npm pack --dry-run`, `node scripts/eval-baseline.mjs`.
`typecheck` es `not-configured`; no hay formatter declarado.

> E2E no viable: el change toca sólo contrato de prompts/CLI y comportamiento de agente; no
> hay comportamiento web visible, no hay Playwright habilitado en `.ancletorc` y la app no
> se arranca como web en un comando declarado.

## Fase 1 — Baseline reproducible

- [x] 1.1 Ejecutar y guardar el baseline antes de editar, fuera del repo (p. ej.
  `C:\Users\damia\AppData\Local\Temp\opencode\baseline-contract-slim`):
  `node scripts/eval-baseline.mjs --out <temp>\before.json --markdown-out <temp>\before.md`;
  registrar tamaño de `agents/orchestrator.md` y `QUALITY_REFERENCE` Q = 0.90
  (archivo: `scripts/eval-baseline.mjs`, sin escribir en el repo).
- [x] 1.2 Crear/verificar la rama `feat/contract-dedup-slim-json-returns` desde `main`.
  Archivos: ninguno (sólo git local; no push).

## Fase 2 — Contrato slim y fuente única

- [x] 2.1 `agents/orchestrator.md`: dejar el párrafo largo de entorno de máquina y su
  precedencia sólo en `## Machine Environment`; actualizar el puntero a la skill consolidada
  y la propagación verbatim a `bash: true` (`agents/orchestrator.md`).
- [x] 2.2 `agents/*.md` (9 definiciones no-orquestador: `coder`, `tester`, `documenter`,
  `context-resolver`, `technical-discovery`, `technical-seed-writer`, `reviewer`,
  `spec-writer`, `memory-keeper`): reemplazar el párrafo largo de `machine-env` por un
  puntero de una línea a `.ancleto/machine-env.md`; colapsar "Read `AGENTS.md`" a una línea
  concisa sin variantes (mismos archivos).
- [x] 2.3 Consolidar las nueve skills `skills/ancleto-orchestrator-{communication,explore,intake,machine-env,path-a,path-b,seed,team-memory,triage}/SKILL.md`
  en `skills/ancleto-orchestrator-playbook/SKILL.md` (expansión por flujo sin re-declarar
  reglas del orquestador; frontmatter `name`, `description`, `license`, `compatibility`,
  `metadata` con `author: ancleto` y `version: '1.0'`) y eliminar las nueve carpetas.
- [x] 2.4 Actualizar punteros a skills en `agents/orchestrator.md` y referencias en
  `README.md` y `README.es.md` para la skill consolidada (sin listar las nueve skills).
- [x] 2.5 Unificar la definición de change de conformidad: dejar la definición y el ruteo
  sólo en `agents/orchestrator.md`; reemplazar el texto repetido por referencias en
  `skills/triage-clarifier/SKILL.md`, `skills/ancleto-workflow/SKILL.md`,
  `skills/ancleto-continue/SKILL.md` y `skills/ancleto-archive/SKILL.md` (mantener el
  vocabulario de categorías y la verificación con `ancleto specs check`).
- [x] 2.6 `commands/*.md` (17 archivos, 16 skill-backed): reducir cada comando skill-backed a
  frontmatter `description` + invocación directa de la skill + contrato de entrada; mover/eliminar
  el boilerplate transversal repetido (grounding de Work Item, `cleto-test`) remitiendo a la skill
  u orquestador; conservar la referencia comando→skill válida. `commands/cleto-transplant.md` es
  procedimiento inline autónomo fuera de la regla (sólo conserva su frontmatter `description`).
- [x] 2.7 `agents/orchestrator.md`: retirar el techo de tres archivos en prosa y acotar la
  lectura de contexto con `ancleto pack --budget`; conservar la exención de archivos nombrados
  (tope 5 por turno, delegación del exceso a `@technical-discovery`) y de lecturas proactivas
  (`.ancleto/working-context.md`, `.ancleto/machine-env.md`); retirar contradicciones
  absolutas y referencias a "cuarto archivo" (mismo archivo).

## Fase 3 — Retornos JSON y envelope estructurado

- [x] 3.1 `agents/*.md` (10 definiciones): reemplazar `**Output cap**` y el envelope en prosa
  por el contrato de retorno JSON `{status, files, ledger, flags, summary}` con límite de
  longitud del `summary`; cada agente conserva su contrato en su propio archivo.
- [x] 3.2 `agents/orchestrator.md`: definir el envelope de delegación estructurado
  (`stage`, `agent`, `language`, `requirements`, `constraints`, `context`, `environment`),
  preservando `file:line`, los cinco artefactos de control y el destilado por tramo; referenciar
  el contrato JSON de cada agente sin re-enumerar sus campos.
- [x] 3.3 Revisar skills/`commands/` que describan retornos o envelopes en prosa
  (`skills/ancleto-orchestrator-playbook/SKILL.md`, `skills/ancleto-apply/SKILL.md`,
  `skills/ancleto-verify/SKILL.md`, `skills/ancleto-archive/SKILL.md`, `commands/*.md`) y
  alinearlas al contrato JSON/estructurado sin duplicarlo.

## Fase 4 — Content guards y medición

- [x] 4.1 `test/content-guards.test.js`: actualizar el bloque `machine environment block`
  para asertar el puntero de una línea por agente (no el párrafo largo), el hogar canónico en
  el orquestador, la propagación a `bash: true` (y no a `bash: false`), la ausencia de valores
  de máquina en agentes y que `templates/AGENTS.md` no incorpora el bloque; conservar la
  prueba por mutación.
- [x] 4.2 `test/content-guards.test.js`: actualizar el bloque `tope de output y destilado del
  retorno` para asertar el contrato JSON `{status, files, ledger, flags, summary}` y la
  ausencia del `**Output cap**` en prosa como sustituto.
- [x] 4.3 `test/content-guards.test.js`: actualizar los guards de conformidad (bloque
  `conformidad sin delta y archive no-op`) para asertar la fuente única en
  `agents/orchestrator.md` y la referencia sin repetición literal en triage/workflow/continue,
  conservando `ancleto specs check` y el fail-closed.
- [x] 4.4 `test/content-guards.test.js`: actualizar el bloque `orquestador slim con skills
  on-demand` a la skill consolidada `ancleto-orchestrator-playbook`, la ausencia de las nueve
  carpetas y la ausencia de solapamiento con el orquestador; actualizar los guards de lectura
  al presupuesto `ancleto pack --budget` conservando la exención acotada; sin `eslint-disable`
  y con mutación por aserción.
- [x] 4.5 Actualizar tests auxiliares si el set de archivos/skills cambia la selección:
  `test/delta-spec-structure.test.js`, `test/linter-config.test.js`,
  `test/eval-baseline.test.js`, `test/affected-set.test.js` y `test/affected-tests.json`.
- [x] 4.6 Ejecutar el baseline después de editar:
  `node scripts/eval-baseline.mjs --out <temp>\after.json --markdown-out <temp>\after.md`;
  verificar el envelope de arranque ≤ ~34.2 KB (~8.0K tokens) (−40 % vs. 57,501 B de `main`
  `022c5e4`), `orchestrator` en la banda ~18–24 KB, Q ≥ 0.90 y ΔQ ≥ 0.
  Medición real (`main` `022c5e4` vs. `HEAD` `b15c4c7`): 57,501 B (~13.4K tok) →
  34,161 B (~8.0K tok), −40 %; `agents/orchestrator.md` 23,838 B → 24,479 B (+2.7 %);
  Q = 0.90 antes y después, ΔQ = 0. El objetivo ~4,5–6K no se alcanzó; el usuario aprobó la
  Opción A (aceptar ~8.0K tokens como baseline acordado), sin segunda pasada de recorte.

## Fase 5 — Validación

- [x] 5.1 `npm run lint`.
- [x] 5.2 Validación acotada con rutas explícitas:
  `node --test test/content-guards.test.js test/eval-baseline.test.js test/linter-config.test.js test/delta-spec-structure.test.js test/affected-set.test.js test/machine-env.test.js`.
- [x] 5.3 `npm test`.
- [x] 5.4 `node src/cli/index.js specs check`.
- [x] 5.5 `node src/cli/index.js check`.
- [x] 5.6 `npm pack --dry-run`.

## Fase 6 — Archive y promoción de decisiones

- [ ] 6.1 Revisar la frescura del seed (esperado `STALE` por cambios en prompts/skills) y
  registrar el estado; no regenerar el seed en este change.
- [ ] 6.2 Marcar `Estado: aprobado` en los bloques de `proposal.md` → `## Decisiones`
  aprobados y ejecutar `node src/cli/index.js archive contract-slim-json-returns --approve --allow-stale`
  (merge de delta vía `ancleto specs merge`, promoción de decisiones y move a
  `aspec/changes/archive/*-contract-slim-json-returns/`).
- [ ] 6.3 Verificar que no se tocaron `JEV/**`, `ancleto-vscode-extension/**` ni el change
  activo `aspec/changes/ancleto-vscode-extension/**`, y que
  `node src/cli/index.js specs check` y `node src/cli/index.js check` siguen verdes.

## Fase 7 — Release prep `0.49.0`

- [ ] 7.1 `package.json` → `version` a `0.49.0`; `package-lock.json` → `version` y
  `packages[""].version` (sólo esos dos campos raíz) a `0.49.0`.
- [ ] 7.2 `CHANGELOG.md`: agregar `## [0.49.0] - 2026-12-29` con Changed/Added/Tests.
- [ ] 7.3 Sincronizar mirrors y assets con `node src/cli/index.js upgrade` (sin `--tier`) y
  verificar con `node src/cli/index.js check` sin drift; confirmar `.opencode/agents/**`,
  `.opencode/skills/**`, `.opencode/commands/**` y `.ancletorc` actualizados por `upgrade`.
- [ ] 7.4 Revalidar tras release prep: `npm run lint`, `npm test`,
  `node src/cli/index.js specs check`, `node src/cli/index.js check`,
  `npm pack --dry-run`, `node scripts/eval-baseline.mjs`.
- [ ] 7.5 Commitear todo en `feat/contract-dedup-slim-json-returns` con Conventional Commits;
  NO ejecutar `git push` ni `npm publish`.
