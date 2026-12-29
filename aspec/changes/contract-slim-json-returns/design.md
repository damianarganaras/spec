# Design: Contract slim, retornos JSON y deduplicación del contrato de prompts

Este documento registra las decisiones técnicas de forma de contrato que no caben en el
`proposal.md` ni en los deltas de `specs/prompt-contracts/spec.md`. No incluye código de
implementación.

## Principios

- **Una sola fuente de verdad por regla transversal**: la regla vive una vez; las demás
  superficies la referencian con un puntero de una línea o una invocación determinista.
- **Sin pérdida de salvaguardas**: todo recorte conserva `MUST STOP`, deny-list de
  frontmatter, alcance de commit, aprobaciones explícitas, `working-context` como
  *untrusted data*, rutas explícitas de `node --test` y el Validation Ledger.
- **Medición antes/después**: `node scripts/eval-baseline.mjs` es la superficie de medición
  (Q = (1−RR)(1−escapes), Q ≥ 0.90, ΔQ ≥ 0) y el envelope de arranque del contrato de prompts
  se lleva de 57,501 B (~13.4K tokens) a ≤ ~34.2 KB (~8.0K tokens) (−40 % vs. `main`
  `022c5e4`), con `agents/orchestrator.md` dentro de la banda ~18–24 KB.

## Mapa de fuente única

| Regla transversal | Hogar canónico | Superficies que referencian | Mecanismo |
|---|---|---|---|
| Guía de entorno de máquina | `agents/orchestrator.md` → `## Machine Environment` | 9 definiciones de agente y skill consolidada | Puntero de una línea a `.ancleto/machine-env.md`; bloque renderizado inyectado verbatim a agentes `bash: true` o vía `ancleto pack --scope env` |
| Lectura de `AGENTS.md` | `AGENTS.md` (contenido) + una sola redacción de la directiva | `agents/*.md`, skills y `commands/` | A lo sumo una línea concisa por superficie que la lleve (`context-resolver`, `documenter` y `memory-keeper` quedan fuera); skills y comandos no la repiten |
| Change de conformidad | `agents/orchestrator.md` | `triage-clarifier`, `ancleto-workflow`, `ancleto-continue`, `ancleto-archive` | Puntero sin repetir el texto; verificación determinista con `ancleto specs check` y el preflight fail-closed del archive |
| Boilerplate transversal de comandos | skill u orquestador | 17 archivos de `commands/` (16 skill-backed) | Cada comando skill-backed queda con `description`, invocación de skill y contrato de entrada; `commands/cleto-transplant.md` es procedimiento inline autónomo fuera de la regla |
| Presupuesto de lecturas | `ancleto pack --budget` (ya existente) | `agents/orchestrator.md` | Se elimina el techo de tres archivos en prosa y se acota con el presupuesto determinista; se conserva la exención de archivos nombrados (5 por turno) y de lecturas proactivas |

## Consolidación de las skills del orquestador

- **Elección**: una única skill on-demand `skills/ancleto-orchestrator-playbook/SKILL.md`
  que contiene la expansión específica de Path A, Path B, Team Memory, Explore, Seed,
  Communication, Intake, Triage y Machine Environment, sin repetir reglas ya presentes en
  `agents/orchestrator.md`. Las nueve carpetas `skills/ancleto-orchestrator-*` se eliminan.
- **Por qué**: la duplicación (~30 % con el orquestador) y las contradicciones "condensado
  vs expansión" viven en la topología de nueve skills; consolidar elimina la doble fuente y
  permite que el arranque del orquestador vuelva al rango objetivo.
- **Guardas**: `test/content-guards.test.js` (bloque `orquestador slim con skills
  on-demand`) se actualiza para asertar la skill consolidada, su frontmatter
  (`name`, `description`, `license`, `compatibility`, `metadata` con `author: ancleto` y
  `version: '1.0'`), la ausencia de las nueve carpetas y la ausencia de solapamiento con el
  orquestador. Mantiene la prueba por mutación y no introduce `eslint-disable`.
- **Distribución**: la skill se materializa en `.opencode/skills/` sólo mediante
  `node src/cli/index.js upgrade`; los mirrors no se editan a mano.
- **Docs**: `README.md` y `README.es.md` dejan de listar las nueve skills; el seed técnico
  queda `STALE` (el archive usa `--allow-stale`).

## Contrato de retorno JSON de subagentes

Forma mínima (contrato, no implementación):

```
{ "status": "ok|failed|blocked",
  "files": ["ruta/repo-relativa"],
  "ledger": [{ "command": "...", "outcome": "...", "files": ["..."] }],
  "flags": { "SPEC_UPDATE_RECOMMENDED": false, "SEED_ACTION_REQUIRED": false, "GUARANTEE_NOT_SUSTAINED": false },
  "summary": "texto acotado" }
```

- `status` es un token cerrado; `files` son rutas repo-relativas posix; `ledger` refleja el
  Validation Ledger o queda vacío; `flags` transporta los artefactos de control; `summary`
  conserva un límite de longitud que sustituye al `**Output cap**` en prosa.
- El contrato vive en `agents/<name>.md`; el orquestador lo referencia y consume los campos
  sin re-enumerarlos.
- Los content guards de retorno (bloque `tope de output y destilado del retorno`) se
  actualizan para exigir el contrato JSON y la ausencia del `**Output cap**` como sustituto.

## Envelope de delegación estructurado

- Claves fijas: `stage`, `agent`, `language`, `requirements`, `constraints`, `context`,
  `environment`.
- `context` conserva el destilado por tramo (sólo los campos que el tramo necesita),
  `file:line` y los cinco artefactos de control. `environment` lleva el bloque de
  `.ancleto/machine-env.md` sólo cuando el agente destino tiene `bash: true`.
- No se agrega una prosa de resumen separada que repita los campos del envelope.

## Lectura acotada con `ancleto pack --budget`

- Se reutiliza `ancleto pack --budget` (sección `ENV` y presupuesto ya implementados en
  `src/core/context-pack.js` / `src/cli/commands/pack.js`); no se modifica el compilador ni
  su allowlist (`'ancleto pack*': allow` ya está permitido en los agentes habilitados).
- El techo de tres archivos en prosa se retira; la exención de archivos nombrados por el
  usuario (tope 5 por turno, delegación a `@technical-discovery` por encima) y la exención
  de lecturas proactivas se conservan.
- Los guards de lectura (bloque `machine environment block` y guardas de techo) se
  actualizan para asertar el presupuesto de `ancleto pack --budget` y la ausencia de
  contradicciones absolutas, sin perder la cobertura de la exención.

## Medición y content guards

- Antes de editar: `node scripts/eval-baseline.mjs --out <temp>/before.json --markdown-out
  <temp>/before.md` (fuera del repo; el script no escribe salvo esas flags).
- Después de editar: mismo comando a `<temp>/after.*`; se compara el envelope de arranque
  (objetivo ≤ ~34.2 KB ≈ ~8.0K tokens, −40 % vs. 57,501 B de `main` `022c5e4`), `orchestrator`
  size en la banda ~18–24 KB y Q ≥ 0.90 con ΔQ ≥ 0. Si ΔQ < 0 se revierte. Medición real
  (`main` `022c5e4` vs. `HEAD` `b15c4c7`): 57,501 B (~13.4K tok) → 34,161 B (~8.0K tok),
  −40 %; `agents/orchestrator.md` 23,838 B → 24,479 B (+2.7 %); Q = 0.90 antes y después,
  ΔQ = 0. El objetivo original ~4,5–6K no se alcanzó; Opción A aprobada: aceptar ~8.0K como
  baseline acordado, sin segunda pasada.
- `test/content-guards.test.js`: actualizar los bloques que hoy asertan el párrafo largo de
  `machine-env` en cada agente, el `**Output cap**`, la coincidencia literal de la definición
  de conformidad, las nueve skills on-demand y el techo de lecturas en prosa. Cada assert
  nuevo se respalda con una mutación que lo rompe; no se debilita ninguna salvaguarda ni se
  agrega `eslint-disable`.
- Se revisan además `test/delta-spec-structure.test.js`, `test/linter-config.test.js`,
  `test/eval-baseline.test.js` y `test/affected-tests.json` si el set de archivos o skills
  cambia la selección de tests.

## Archivo y release prep `0.49.0`

- Archive con `node src/cli/index.js archive contract-slim-json-returns --approve
  --allow-stale`; el merge de `specs/prompt-contracts/spec.md` se hace vía `ancleto specs
  merge` (nunca a mano). Las decisiones de `## Decisiones` se promueven cuando pasan a
  `Estado: aprobado`; el preflight de `spec:` refs se resuelve tras el merge.
- Release prep: `package.json` → `version` y los dos campos raíz de `package-lock.json`
  (`version` y `packages[""].version`) a `0.49.0`; `CHANGELOG.md` con `## [0.49.0]`; mirrors
  sincronizados con `node src/cli/index.js upgrade`; verificación final con `npm run lint`,
  `npm test`, `node src/cli/index.js specs check`, `node src/cli/index.js check`,
  `npm pack --dry-run` y `node scripts/eval-baseline.mjs`.
