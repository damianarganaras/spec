# Proposal: Contract slim, retornos JSON y deduplicación del contrato de prompts

## Contexto

El contrato de prompts de `@ancleto/spec` 2.0 acumuló duplicación entre superficies: el
bloque largo de `machine-env` se repite ~11 veces entre agentes (~6,6 KB), la directiva
"Read `AGENTS.md`" ~7 veces, la definición de **change de conformidad** en 5+ lugares y las
nueve skills `skills/ancleto-orchestrator-*` (~36 KB) solapan ~30 % con
`agents/orchestrator.md` y contradicen el modelo "condensado vs expansión". El arranque de
El envelope de arranque del contrato de prompts mide 57,501 B (~13.4K tokens) y el objetivo
aprobado es ≤ ~34.2 KB (~8.0K tokens) (−40 %), con `agents/orchestrator.md` en la banda
~18–24 KB; los retornos de subagentes y las delegaciones usan envelope/prosa
ceremonial con `**Output cap**` en vez de un contrato estructurado. Este es el Change 3/5
del plan 10x (`@ancleto/spec` 2.0) sobre el baseline de calidad ya documentado
(`Q = (1−RR)(1−escapes)`, Q = 0.90).

## Propuesta

### Entregable A — Una sola fuente de verdad para el contrato de prompts

- Extraer el bloque de entorno de máquina a su único hogar (`agents/orchestrator.md` →
  `## Machine Environment`), dejar un puntero de una línea por agente y propagar el bloque
  renderizado verbatim a los agentes `bash: true` (delegación o `ancleto pack --scope env`).
- Dejar la lectura de `AGENTS.md` como una línea concisa y no repetirla en skills/comandos.
- Consolidar las nueve skills `skills/ancleto-orchestrator-*` en una única skill on-demand
  `skills/ancleto-orchestrator-playbook/SKILL.md` que sólo expanda lo específico de cada
  flujo, sin re-declarar reglas del orquestador ni contradecirlo.
- Unificar la definición de **change de conformidad** en `agents/orchestrator.md` y hacer
  que las demás superficies la referencien; la verificación determinista queda en
  `ancleto specs check` y en el preflight fail-closed del archive.
- Simplificar los 16 comandos skill-backed de `commands/` a frontmatter + invocación de skill +
  contrato de entrada, moviendo las reglas transversales a su hogar canónico;
  `commands/cleto-transplant.md` queda fuera por ser un procedimiento inline autónomo.
- Reemplazar el techo de lecturas en prosa por el presupuesto determinista de
  `ancleto pack --budget`, conservando la exención de archivos nombrados (5 por turno) y de
  lecturas proactivas.

### Entregable B — Retornos JSON y envelope de delegación estructurados

- Contrato de retorno de subagente: objeto JSON compacto
  `{status, files, ledger, flags, summary}` en `agents/<name>.md`, sin envelope en prosa y
  sin `**Output cap**` en prosa como sustituto.
- Envelope de delegación estructurado con claves fijas (`stage`, `agent`, `language`,
  `requirements`, `constraints`, `context`, `environment`), respetando el destilado por
  tramo, `file:line` y los cinco artefactos de control.

### Entregable C — Protección con `scripts/eval-baseline.mjs` y content guards

- Correr `node scripts/eval-baseline.mjs` antes y después; aceptar sólo con Q ≥ 0.90 y
  ΔQ ≥ 0, con el envelope de arranque ≤ ~34.2 KB (~8.0K tokens) (−40 % vs. 57,501 B de
  `main` `022c5e4`) y `agents/orchestrator.md` en la banda de ~18–24 KB.
- Actualizar `test/content-guards.test.js` (y las suites que correspondan) para reflejar la
  fuente única sin perder cobertura de invariantes: `MUST STOP`, deny-list de frontmatter,
  alcance de commit, aprobaciones explícitas, `working-context` como *untrusted data* y
  rutas explícitas de `node --test`, con aserciones respaldadas por mutación.

### Entregable D — Validación, archive y release prep `0.49.0`

- Validación verde: `npm run lint`, `npm test`, `node src/cli/index.js specs check`,
  `node src/cli/index.js check`, `npm pack --dry-run`, `node scripts/eval-baseline.mjs`.
- Archive con `ancleto archive contract-slim-json-returns --approve --allow-stale`, merge de
  delta specs vía `ancleto specs merge`, promoción de decisiones aprobadas y `CHANGELOG.md`.
- Release prep `0.49.0`: `package.json` → `version`, los dos campos raíz de
  `package-lock.json` (`version` y `packages[""].version`), `CHANGELOG.md` y mirrors
  sincronizados con `node src/cli/index.js upgrade`.

## Scope

### In

- `agents/*.md` (10 definiciones), `skills/ancleto-orchestrator-*` (consolidación),
  `skills/triage-clarifier/SKILL.md`, `skills/ancleto-workflow/SKILL.md`,
  `skills/ancleto-continue/SKILL.md`, `skills/ancleto-archive/SKILL.md` y demás skills que
  repitan las reglas consolidadas.
- `commands/*.md` (17 comandos).
- `test/content-guards.test.js`, `test/eval-baseline.test.js` y demás tests afectados.
- `README.md`, `README.es.md`, `CHANGELOG.md`, `package.json`, `package-lock.json` (2 campos
  raíz), mirrors `.opencode/**` regenerados por `upgrade`, `.ancletorc` actualizado por
  `upgrade`.
- `aspec/changes/contract-slim-json-returns/**` y, al archivar,
  `aspec/changes/archive/*-contract-slim-json-returns/**` y el merge en
  `aspec/specs/prompt-contracts/spec.md`.

### Out

- `JEV/**`, `ancleto-vscode-extension/**` y el change activo preexistente
  `aspec/changes/ancleto-vscode-extension/**` no se tocan.
- No se modifica la lógica de `ancleto pack`/`context-pack` (se reutiliza `--budget` y
  `--scope env` existentes) ni se agregan capabilities nuevas de producto.
- No se regenera el seed técnico (el archive usa `--allow-stale`); no hay `git push` ni
  `npm publish` (los ejecuta Damián).

## Requisitos

- `specs/prompt-contracts/spec.md` (delta sobre la capability existente):
  - MODIFIED: `Fuente única de las reglas compartidas entre skill y agente`,
    `Ausencia de duplicación de secciones en el orquestador`, `Gobernanza del presupuesto de
    tokens de los prompts`, `Salvaguardas intocables por el recorte`, `Exención acotada de
    lecturas para archivos nombrados por el usuario`, `Clasificación de conformidad frente a
    cambio funcional`, `Recorte de agents/orchestrator.md a skills on-demand`.
  - ADDED: `Fuente única del bloque de entorno de máquina en agentes`, `Directiva de lectura
    de AGENTS.md en una sola línea`, `Contrato de retorno JSON de subagentes`, `Envelope de
    delegación estructurado`, `Boilerplate mínimo en los comandos`.

## No objetivos

- No cambiar el routing de hosts, el modelo de tiers ni la instalación multi-host.
- No introducir un runner, formatter o typechecker no declarados (`typecheck` es
  `not-configured`; no hay formatter declarado).
- No agregar tests E2E de navegador (ver `E2E no viable` en `tasks.md`).

## Riesgos

- **Romper guards por el cambio de forma del contrato**: mitigado actualizando cada bloque
  de `test/content-guards.test.js` con su mutación y verificando que ninguna salvaguarda de
  seguridad se debilite.
- **Consolidar las nueve skills pierde detalle operativo**: mitigado manteniendo la
  expansión específica de cada flujo en la skill consolidada y conservando los headings y
  tokens contractuales del orquestador que los guards asertan.
- **Reemplazar el techo de lecturas cambia la semántica de lectura**: mitigado conservando
  la exención de archivos nombrados (tope 5 por turno, delegación por encima) y las lecturas
  proactivas exentas, y asertando la ausencia de contradicciones absolutas.
- **Deriva del seed al cambiar prompts/skills**: asumida; el archive registra `--allow-stale`
  y no bloquea.
- **Mirrors desincronizados**: mitigado porque sólo `ancleto upgrade` regenera `.opencode/` y
  se verifica con `ancleto check`.

## Validación planificada

- `npm run lint`
- `npm test`
- Validaciones acotadas con rutas explícitas:
  `node --test test/content-guards.test.js test/eval-baseline.test.js test/linter-config.test.js test/delta-spec-structure.test.js test/affected-set.test.js`
- `node src/cli/index.js specs check`
- `node src/cli/index.js check`
- `npm pack --dry-run`
- `node scripts/eval-baseline.mjs` (antes y después; Q ≥ 0.90, ΔQ ≥ 0; envelope de arranque
  ≤ ~34.2 KB (~8.0K tokens), −40 % vs. 57,501 B de `main` `022c5e4`)

## Decisiones

- **memory_key:** prompt-contract-single-source-map
  **Elección:** un hogar canónico por regla transversal: entorno de máquina en
  `agents/orchestrator.md` (`## Machine Environment`) con puntero de una línea por agente e
  inyección verbatim a `bash: true`; `AGENTS.md` en una línea concisa; cambio de conformidad
  en `agents/orchestrator.md` con verificación en `ancleto specs check`; boilerplate
  transversal en skill u orquestador.
  **Descartado:** mantener copias sincronizadas manualmente entre agentes, skills y
  comandos.
  **Justificación:** elimina ~19 KB de duplicación, evita contradicciones entre copias y
  hace que cambiar una regla sea una edición en un solo lugar.
  **Refs:** `spec:prompt-contracts#Fuente única de las reglas compartidas entre skill y agente`
  **Estado:** propuesto

- **memory_key:** orchestrator-skills-consolidated-playbook
  **Elección:** consolidar las nueve skills `skills/ancleto-orchestrator-*` en una única skill
  on-demand `skills/ancleto-orchestrator-playbook/SKILL.md`, con sólo la expansión específica
  de cada flujo y el contrato en `agents/orchestrator.md`.
  **Descartado:** mantener las nueve skills recortando sólo el texto duplicado.
  **Justificación:** la doble fuente y la contradicción "condensado vs expansión" viven en la
  topología de nueve skills; la consolidación elimina el solapamiento y permite bajar el
  envelope de arranque a ≤ ~34.2 KB (~8.0K tokens), −40 % vs. los 57,501 B de `main`
  `022c5e4`, conservando la carga on-demand. Medición real (`main` `022c5e4` vs. `HEAD`
  `b15c4c7`): 57,501 B (~13.4K tok) → 34,161 B (~8.0K tok), −40 %; `agents/orchestrator.md`
  23,838 B → 24,479 B (+2.7 %), dentro de la banda ~18–24 KB; Q = 0.90 antes y después,
  ΔQ = 0. El objetivo original ~4,5–6K no se alcanzó; el usuario aprobó la Opción A: aceptar
  ~8.0K tokens como baseline acordado sin una segunda pasada de recorte (recortar más exigiría
  tocar texto normativo dentro de los 10 `agents/*.md`, es decir las salvaguardas).
  **Refs:** `spec:prompt-contracts#Recorte de agents/orchestrator.md a skills on-demand`
  **Estado:** propuesto

- **memory_key:** subagent-return-structured-json-contract
  **Elección:** retorno de subagente como JSON compacto
  `{status, files, ledger, flags, summary}` y envelope de delegación estructurado con claves
  fijas.
  **Descartado:** mantener `**Output cap**` y envelopes en prosa ceremonial.
  **Justificación:** los artefactos de control quedan parseables, el orquestador consume
  campos sin re-enumerarlos y desaparece prosa redundante.
  **Refs:** `spec:prompt-contracts#Contrato de retorno JSON de subagentes`
  **Estado:** propuesto

- **memory_key:** reading-ceiling-replaced-by-pack-budget
  **Elección:** acotar la lectura de contexto con el presupuesto determinista de
  `ancleto pack --budget` y retirar el techo de tres archivos en prosa, conservando la
  exención de archivos nombrados por el usuario (5 por turno; exceso delegado a
  `@technical-discovery`) y de las lecturas proactivas.
  **Descartado:** mantener el techo de tres archivos en prosa y sumar `--budget` como texto
  adicional.
  **Justificación:** un único mecanismo determinista y medible evita prosa que se contradice
  y se alinea con el presupuesto real del compilador.
  **Refs:** `spec:prompt-contracts#Exención acotada de lecturas para archivos nombrados por el usuario`
  **Estado:** propuesto

- **memory_key:** prompt-cut-gate-eval-baseline-q
  **Elección:** gate de aceptación con `node scripts/eval-baseline.mjs` antes/después,
  Q ≥ 0.90, ΔQ ≥ 0, envelope de arranque ≤ ~34.2 KB (~8.0K tokens) (−40 % vs. 57,501 B de
  `main` `022c5e4`) y `agents/orchestrator.md` en la banda de ~18–24 KB, con content guards de
  comportamiento respaldados por mutación.
  **Descartado:** aceptar el recorte sólo por reducción de bytes o revisión subjetiva.
  **Justificación:** la métrica Q = (1−RR)(1−escapes) es el baseline reproducible declarado
  y evita que el recorte erosione salvaguardas. Baseline aceptado tras medir `main` `022c5e4`
  vs. `HEAD` `b15c4c7`: envelope 57,501 B (~13.4K tok) → 34,161 B (~8.0K tok), −40 %;
  `agents/orchestrator.md` 23,838 B → 24,479 B (+2.7 %), dentro de ~18–24 KB; Q = 0.90 antes
  y después, ΔQ = 0. El objetivo ~4,5–6K no se cumplió y, por Opción A aprobada por el
  usuario, se acepta ~8.0K tokens como baseline acordado; no se planifica segunda pasada.
  **Refs:** `spec:prompt-contracts#Gobernanza del presupuesto de tokens de los prompts`
  **Estado:** propuesto

- **memory_key:** commands-minimal-invocation-wrappers
  **Elección:** dejar los 16 `commands/` skill-backed como envoltorios mínimos (description +
  invocación de skill + contrato de entrada), con las reglas transversales en su hogar canónico;
  `commands/cleto-transplant.md` es un procedimiento inline autónomo sin invocación de skill y
  queda fuera de la regla (sólo conserva su frontmatter `description`).
  **Descartado:** mantener el boilerplate repetido en cada comando.
  **Justificación:** el guard comando→skill ya valida las referencias; la duplicación no
  agrega garantía y cuesta tokens.
  **Refs:** `spec:prompt-contracts#Boilerplate mínimo en los comandos`
  **Estado:** propuesto
