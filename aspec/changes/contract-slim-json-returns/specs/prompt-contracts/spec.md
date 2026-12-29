# Delta: prompt-contracts

## MODIFIED Requirements

### Requirement: Fuente única de las reglas compartidas entre skill y agente

Toda regla que hoy se declare tanto en una skill como en un agente SHALL tener una única fuente canónica. Las reglas compartidas por todos los agentes del proyecto SHALL vivir en `AGENTS.md`; la superficie que las consumía SHALL referenciarlas en lugar de repetir su texto. Ningún prompt SHALL duplicar texto normativo ya presente en su fuente canónica.

Además, cada una de estas reglas transversales SHALL tener exactamente un hogar canónico: el bloque de guía de entorno de máquina, la directiva de lectura de `AGENTS.md`, la definición de **change de conformidad** y el boilerplate transversal de `commands/`. Las demás superficies SHALL reemplazar las copias por un puntero de una línea o por la invocación determinista correspondiente (`ancleto specs check`, `ancleto pack --budget`, `ancleto pack --scope env`) y NO SHALL restatir su texto normativo.

#### Scenario: Una regla compartida deja de estar duplicada

- **WHEN** una regla que era declarada en dos superficies (skill y agente) se mueve a su fuente canónica
- **THEN** existe una sola declaración de la regla
- **AND** la otra superficie la referencia sin repetir su texto

#### Scenario: La regla de idioma vive en la fuente canónica

- **WHEN** se revisa la regla de idioma de los artifacts
- **THEN** vive en el bloque `LOCKED: artifacts-language` de `AGENTS.md`
- **AND** las skills y agentes que escriben artifacts la referencian en lugar de redeclararla

#### Scenario: La frescura del seed no se re-declara en cada superficie

- **WHEN** se revisa la regla de frescura del seed al archivar
- **THEN** tiene un único hogar canónico
- **AND** la otra superficie la referencia sin repetir el texto

#### Scenario: Cada regla transversal tiene un solo hogar canónico

- **WHEN** se revisan las definiciones de agentes, las skills y los comandos
- **THEN** cada regla transversal (entorno de máquina, lectura de `AGENTS.md`, definición de conformidad y boilerplate de comandos) aparece declarada en una sola superficie canónica
- **AND** las demás superficies la referencian con un puntero de una línea o una invocación determinista sin repetir el texto normativo

### Requirement: Ausencia de duplicación de secciones en el orquestador

El orquestador SHALL declarar cada regla una sola vez. La restricción de runtime (plan/read-only) SHALL tener un único hogar canónico. El contrato de salida de cada subagente SHALL vivir en el propio agente como contrato de retorno JSON estructurado, y el orquestador SHALL referenciarlo en lugar de re-enumerar sus campos. El orquestador NO SHALL re-declarar el texto de reglas que viven en `AGENTS.md`, `PRODUCT.md` o en la skill consolidada.

#### Scenario: Runtime Safety con un único hogar

- **WHEN** se revisa el orquestador
- **THEN** la regla de plan/read-only aparece declarada una sola vez
- **AND** la sección de Workflow sólo conserva el punto de control, sin repetir la regla

#### Scenario: El contrato de retorno no se re-enumera

- **WHEN** el orquestador describe la salida esperada de un subagente
- **THEN** referencia el contrato de retorno estructurado que declara el propio agente
- **AND** no re-lista los campos que el agente ya declara

#### Scenario: Los agentes conservan su contrato de retorno estructurado

- **WHEN** se deduplica el orquestador
- **THEN** cada agente declara su contrato de retorno JSON (`status`, `files`, `ledger`, `flags`, `summary`)
- **AND** ningún agente conserva un `**Output cap**` en prosa como sustituto del contrato estructurado

### Requirement: Gobernanza del presupuesto de tokens de los prompts

Todo recorte de tokens del contrato de prompts SHALL validarse contra un baseline reproducible. El baseline SHALL registrar la duración de la suite de tests, el consumo medido por `ancleto stats` y el registro de RR/escapes de los changes recientes, con la métrica Q = (1−RR)(1−escapes). Un recorte SHALL aceptarse sólo si ΔQ ≥ 0; si ΔQ < 0, SHALL revertirse. El baseline y la comparación SHALL medirse ejecutando `node scripts/eval-baseline.mjs` antes y después del recorte, sin escritura en el repositorio salvo `--out`/`--markdown-out`. El envelope de arranque del contrato de prompts SHALL bajar del baseline de 57,501 B (~13.4K tokens) de `main` `022c5e4` a ≤ ~34.2 KB (~8.0K tokens), es decir una reducción ≥ ~40 %, y `agents/orchestrator.md` SHALL permanecer dentro de la banda de ~18–24 KB.

#### Scenario: El baseline es reproducible

- **WHEN** inicia el change
- **THEN** existe un baseline registrado con la suite cronometrada, el consumo de `ancleto stats` y RR/escapes

#### Scenario: Criterio de aceptación de un recorte

- **WHEN** se mide un recorte de tokens
- **THEN** se acepta sólo si ΔQ ≥ 0
- **AND** se revierte si ΔQ < 0

#### Scenario: El recorte se mide con scripts/eval-baseline.mjs

- **WHEN** se inicia y cuando se cierra el recorte del contrato de prompts
- **THEN** `node scripts/eval-baseline.mjs` se ejecuta antes y después
- **AND** el envelope de arranque del contrato de prompts queda en ≤ ~34.2 KB (~8.0K tokens), una reducción ≥ ~40 % respecto de los 57,501 B de `main` `022c5e4`, con `agents/orchestrator.md` dentro de la banda de ~18–24 KB
- **AND** Q se conserva en ≥ 0.90 con ΔQ ≥ 0

### Requirement: Salvaguardas intocables por el recorte

Ningún recorte de tokens SHALL eliminar ni degradar las salvaguardas del flujo: la verificación de garantías bajo el modelo real, la verificación de los afectados (no sólo los archivos tocados), `bash:false` en reviewer/orchestrator/spec-writer, el Validation Ledger y los cinco flags, el bloqueo por CRITICAL y el baseline reproducible. Además SHALL conservarse: `MUST STOP`, la deny-list de `tools` en el frontmatter, el alcance de commit nombrado por checkpoint, las aprobaciones explícitas del usuario, `.ancleto/working-context.md` tratado como *untrusted data* y las rutas explícitas de `node --test` (nunca `node --test` sin acotar). Cada salvaguarda SHALL conservar un assert de comportamiento con su prueba por mutación en `test/content-guards.test.js` o la suite equivalente.

#### Scenario: Las salvaguardas sobreviven al recorte

- **WHEN** se deduplican o destilan prompts
- **THEN** cada salvaguarda protegida sigue vigente
- **AND** cada una queda cubierta por un assert de comportamiento

#### Scenario: Las salvaguardas de seguridad conservan cobertura

- **WHEN** se actualizan los content guards por la deduplicación del contrato
- **THEN** `MUST STOP`, la deny-list de frontmatter, el alcance de commit, las aprobaciones explícitas, `working-context` como untrusted data y las rutas explícitas de `node --test` conservan un assert de comportamiento
- **AND** ninguna aserción se debilita sin justificación del delta

### Requirement: Exención acotada de lecturas para archivos nombrados por el usuario

La lectura de contexto de repositorio del orquestador SHALL acotarse con el presupuesto determinista de `ancleto pack --budget` en lugar del techo de lecturas en prosa de `agents/orchestrator.md`; el techo de tres archivos en prosa NO SHALL mantenerse como texto normativo. Los archivos que el usuario nombra explícitamente en su mensaje SHALL estar exentos del presupuesto con un tope de 5 por turno; al superar el tope, la lectura SHALL delegarse a `@technical-discovery` en lugar de ejecutarse directamente. Las lecturas proactivas de `.ancleto/working-context.md` (`## Project Memory Rules`) y `.ancleto/machine-env.md` (`## Machine Environment`) SHALL conservar su exención. Ninguna afirmación absoluta del prompt del orquestador SHALL contradecir esta exención.

#### Scenario: El presupuesto de lectura es determinista

- **WHEN** el orquestador necesita contexto de repositorio que el usuario no nombró
- **THEN** acota la lectura con el presupuesto determinista de `ancleto pack --budget`
- **AND** no existe un techo de tres archivos en prosa como texto normativo

#### Scenario: Los archivos nombrados por el usuario no consumen el presupuesto

- **WHEN** el usuario nombra explícitamente hasta 5 archivos en su mensaje
- **THEN** el orquestador los lee directamente
- **AND** esas lecturas no consumen el presupuesto de `ancleto pack --budget` para contexto no dirigido

#### Scenario: Por encima del tope la lectura se delega

- **WHEN** el usuario nombra explícitamente más archivos que el tope de 5 en un turno
- **THEN** la lectura que excede el tope se delega a `@technical-discovery`
- **AND** el orquestador no la ejecuta directamente

#### Scenario: Las lecturas proactivas siguen exentas sin contradicción

- **WHEN** se revisan todas las afirmaciones de lectura del orquestador
- **THEN** ninguna prohíbe en términos absolutos leer archivos nombrados por el usuario dentro del tope
- **AND** las lecturas proactivas de `.ancleto/working-context.md` y `.ancleto/machine-env.md` quedan exentas del presupuesto

### Requirement: Clasificación de conformidad frente a cambio funcional

Un change SHALL clasificarse como **change de conformidad** si y sólo si se cumplen las dos condiciones siguientes: (i) su `proposal.md` cita un `spec:<capability>#<requirement>` que resuelve contra `aspec/specs/<capability>/spec.md`, es decir que la capability y el título exacto del Requirement existen; y (ii) su `specs/` no contiene ningún bloque `ADDED Requirements`, `MODIFIED Requirements`, `REMOVED Requirements` ni `RENAMED Requirements`. La ausencia de `specs/` por sí sola NO SHALL probar conformidad: si un change no tiene delta y no tiene cita resoluble, SHALL ser un error explícito (`se rechaza`), nunca un archive silencioso.

Cuando la spec vigente falta o contradice el comportamiento esperado, el change SHALL tratarse como cambio funcional y SHALL requerir un delta aprobado (`spec-required`); NO SHALL presentarse como conformidad. El camino de conformidad SHALL ser alcanzable también cuando se abre un change formal, con la misma cita resoluble y sin delta.

La definición completa de **change de conformidad** y la norma de ruteo SHALL tener un único hogar canónico en `agents/orchestrator.md`. `skills/triage-clarifier/SKILL.md` SHALL referenciar esa definición sin repetir su texto y SHALL conservar el vocabulario de categorías (`direct-test-only`, `direct-implementation`, `spec-required`; `clarification-needed` sólo como pre-estado), la regla de una sola pregunta, el escalado "ambigüedad persistente ⇒ `spec-required`" con aviso explícito al usuario y la confirmación explícita del camino directo. La resolución de la cita SHALL verificarse determinísticamente con `ancleto specs check` y con el preflight fail-closed del archive. `skills/ancleto-workflow/SKILL.md` y `skills/ancleto-continue/SKILL.md` NO SHALL tratar la ausencia de `specs/` como artifact faltante por sí sola y SHALL distinguir un change de conformidad con cita resoluble (no crear delta) de un change funcional sin delta (crear delta).

#### Scenario: Conformidad con cita resoluble y sin delta

- **WHEN** un change no tiene `specs/` y su `proposal.md` cita un `spec:<capability>#<requirement>` que
  resuelve contra la spec canónica
- **THEN** se clasifica como change de conformidad
- **AND** no se exige crear un delta
- **AND** la cita se conserva como evidencia del comportamiento especificado

#### Scenario: Ausencia de specs no prueba conformidad

- **WHEN** un change no tiene `specs/` y su `proposal.md` no cita ningún Requirement que resuelva
- **THEN** no se clasifica como change de conformidad
- **AND** se exige agregar el delta o agregar/corregir la cita
- **AND** la situación se reporta como error explícito, nunca como archive silencioso

#### Scenario: Cambio funcional sin delta

- **WHEN** el comportamiento esperado falta en la spec vigente o la contradice y el change no tiene delta
- **THEN** se clasifica como cambio funcional
- **AND** se exige un delta aprobado (`spec-required`)
- **AND** no se acepta como conformidad

#### Scenario: La definición de conformidad tiene una sola fuente en las superficies de prompt

- **WHEN** se revisan `agents/orchestrator.md`, `skills/triage-clarifier/SKILL.md`, `skills/ancleto-workflow/SKILL.md` y `skills/ancleto-continue/SKILL.md`
- **THEN** la definición completa de change de conformidad aparece una sola vez, en su hogar canónico `agents/orchestrator.md`
- **AND** las demás superficies la referencian sin repetir el texto literal
- **AND** la resolución de la cita se verifica determinísticamente con `ancleto specs check`

### Requirement: Recorte de agents/orchestrator.md a skills on-demand

Los bloques no-núcleo de `agents/orchestrator.md` (Path A, Path B, Team Memory, Explore, Seed, Communication, Machine Environment y prosa redundante) SHALL consolidarse en una única skill on-demand `skills/ancleto-orchestrator-playbook/SKILL.md` que contenga sólo la expansión específica de cada flujo y NO SHALL re-declarar reglas ya presentes en `agents/orchestrator.md`. Las nueve skills separadas `skills/ancleto-orchestrator-*` NO SHALL mantenerse como fuentes independientes: no SHALL existir una doble fuente "condensado vs expansión" ni una contradicción entre el orquestador y la skill. `agents/orchestrator.md` SHALL conservar los headings y tokens contractuales que los guards vigentes asertan —entre ellos `Resolved Context Envelope`, `### Handling subagent returns`, `### Project memory rules per delegation`, `### Path A: Spec-Required Changes`, `### Git ownership`, `## Active Change Check`, `## Triage Rules`, `## Team Memory`, `## Machine Environment`, `## Project Memory Rules`, `### Contract Checkpoint`, `### MANDATORY STOPS`, `git status --short`, `tools: bash: false`, la exención de lecturas acotada al presupuesto de `ancleto pack --budget` y los tokens de contrato de retorno, seed, garantías y Team Memory— así como la prohibición de CLI `aspec` retirada y `AskUserQuestion`, y SHALL mantener un puntero explícito a la skill consolidada para cada flujo. El envelope de arranque del contrato de prompts SHALL medir ≤ ~34.2 KB (~8.0K tokens) —una reducción ≥ ~40 % respecto de los 57,501 B de `main` `022c5e4`— y `agents/orchestrator.md` SHALL permanecer dentro de la banda de ~18–24 KB. La skill consolidada SHALL declarar frontmatter conforme a `skill-frontmatter-adapters` (`name`, `description`, `license`, `compatibility`, `metadata` con `author: ancleto` y `version: '1.0'`) y SHALL materializarse en `.opencode/skills/` mediante `ancleto upgrade`, sin agencia de registro adicional. La consolidación NO SHALL degradar la capacidad operativa bajo `opencode-go/deepseek-v4.1-flash` ni alterar el ruteo, el orden de los checkpoints o las salvaguardas de `prompt-contracts`.

#### Scenario: El orquestador se reduce y conserva su núcleo contractual

- **WHEN** se recorta el contrato de prompts a un envelope de arranque ≤ ~34.2 KB (~8.0K tokens), −40 % respecto de los 57,501 B de `main` `022c5e4`, y `agents/orchestrator.md` dentro de la banda de ~18–24 KB
- **THEN** los headings y tokens contractuales listados siguen presentes en `agents/orchestrator.md`
- **AND** el orquestador mantiene punteros explícitos a la skill on-demand consolidada
- **AND** las salvaguardas de `prompt-contracts` siguen verificadas por los guards

#### Scenario: Las nueve skills se consolidan en una única skill on-demand

- **WHEN** se revisan las skills on-demand del orquestador bajo `skills/`
- **THEN** existe una única skill consolidada `skills/ancleto-orchestrator-playbook/SKILL.md` con la expansión específica de cada flujo
- **AND** las nueve skills separadas `skills/ancleto-orchestrator-*` ya no se mantienen como fuentes independientes
- **AND** ninguna regla presente en `agents/orchestrator.md` se repite en la skill consolidada

#### Scenario: La skill consolidada se materializa en el mirror

- **WHEN** se ejecuta `ancleto upgrade`
- **THEN** la skill consolidada se copia a `.opencode/skills/`
- **AND** el frontmatter cumple la convención de `skill-frontmatter-adapters`
- **AND** `ancleto check` no reporta drift de contenido en `.opencode/`

#### Scenario: El recorte no debilita los guards

- **WHEN** se revisa el diff de `test/content-guards.test.js`
- **THEN** cualquier cambio de assert está justificado por este delta y conserva su salvaguarda y su mutación
- **AND** el archivo no contiene directivas `eslint-disable`
- **AND** `test/linter-config.test.js` sigue en verde

## ADDED Requirements

### Requirement: Fuente única del bloque de entorno de máquina en agentes

La guía de entorno de máquina SHALL tener un único hogar canónico en `agents/orchestrator.md` (`## Machine Environment`). Las definiciones de agente distintas del orquestador SHALL conservar como máximo un puntero de una línea a `.ancleto/machine-env.md` y NO SHALL copiar el párrafo largo de instrucciones ni su precedencia. El orquestador SHALL propagar el bloque de `.ancleto/machine-env.md` verbatim a los subagentes con `bash: true` mediante la delegación o mediante `ancleto pack --scope env`, y NO SHALL enviarlo a los agentes con `bash: false`. Ninguna definición de agente SHALL contener valores de la máquina, y `templates/AGENTS.md` NO SHALL incorporar el bloque de entorno.

#### Scenario: Los agentes no repiten el párrafo de entorno

- **WHEN** se revisan todas las definiciones `agents/*.md`
- **THEN** el párrafo largo de guía de entorno no aparece en cada definición de agente
- **AND** las definiciones distintas del orquestador conservan como máximo un puntero de una línea a `.ancleto/machine-env.md`

#### Scenario: El entorno se propaga a los agentes con bash

- **WHEN** el orquestador delega en un agente con `bash: true`
- **THEN** el bloque de `.ancleto/machine-env.md` viaja en la delegación o se obtiene con `ancleto pack --scope env`
- **AND** los agentes con `bash: false` no lo reciben

#### Scenario: Ninguna definición de agente contiene valores de la máquina

- **WHEN** se revisan las definiciones `agents/*.md`
- **THEN** no contienen la plataforma, el EOL, la variante de shell ni la arquitectura detectada
- **AND** `templates/AGENTS.md` no incorpora el bloque de entorno

### Requirement: Directiva de lectura de AGENTS.md en una sola línea

La indicación de leer `AGENTS.md` en la raíz del repositorio SHALL aparecer como a lo sumo una línea concisa (`Read AGENTS.md`) por superficie que la requiera y NO SHALL repetirse con variantes de redacción en skills ni en comandos, donde SHALL estar ausente. La directiva NO SHALL ser obligatoria en toda superficie: las tres definiciones de agente que nunca la tuvieron (`context-resolver`, `documenter` y `memory-keeper`) quedan fuera de la regla, mientras las superficies que sí la conservan — las demás `agents/*.md` — la limitan a lo sumo a una línea. Las convenciones del proyecto SHALL seguir viviendo sólo en `AGENTS.md` y `PRODUCT.md`; las superficies SHALL referenciarlas sin copiar su contenido. Donde el host inyecte `AGENTS.md` como contexto de proyecto, la línea SHALL remitir a ese contexto en lugar de re-leerlo.

#### Scenario: La directiva no se repite en skills ni comandos

- **WHEN** se revisan `agents/*.md`, `skills/` y `commands/`
- **THEN** la directiva de lectura de `AGENTS.md` no se repite como texto normativo en skills ni comandos
- **AND** cada definición de agente que conserva la directiva la limita a lo sumo a una línea concisa de referencia
- **AND** las definiciones de agente que nunca la tuvieron (`context-resolver`, `documenter`, `memory-keeper`) quedan fuera de la regla

#### Scenario: Una sola redacción canónica

- **WHEN** se corrige la redacción de la directiva
- **THEN** existe una sola redacción canónica reutilizada en las superficies que la requieren
- **AND** las convenciones del proyecto no se copian fuera de `AGENTS.md` y `PRODUCT.md`

### Requirement: Contrato de retorno JSON de subagentes

Cada subagente SHALL devolver su resultado como un objeto JSON compacto con las claves `status`, `files`, `ledger`, `flags` y `summary`, sin envelope en prosa ceremonial. `status` SHALL ser un token cerrado del conjunto mínimo `ok`, `failed`, `blocked`; `files` SHALL ser una lista de rutas repo-relativas posix de los archivos propiedad de la tarea; `ledger` SHALL contener las entradas del Validation Ledger cuando el agente ejecute validaciones y quedar vacío en caso contrario; `flags` SHALL transportar los artefactos de control accionables por el orquestador (`SPEC UPDATE RECOMMENDED`, `SEED_ACTION_REQUIRED`, `GUARANTEE NOT SUSTAINED` y los que el agente emita); `summary` SHALL ser un texto acotado. El contrato SHALL vivir en `agents/<name>.md` y el orquestador SHALL referenciarlo sin re-enumerar sus campos. El `**Output cap**` en prosa SHALL reemplazarse por este contrato estructurado conservando un límite de longitud del `summary`.

#### Scenario: El retorno de un subagente es JSON parseable con las claves del contrato

- **WHEN** un subagente devuelve su resultado
- **THEN** el resultado es un objeto JSON parseable con `status`, `files`, `ledger`, `flags` y `summary`
- **AND** no hay un envelope en prosa envolviendo el objeto

#### Scenario: Un retorno sin claves obligatorias es inválido

- **WHEN** a un retorno le falta una de las claves `status`, `files`, `ledger`, `flags` o `summary`
- **THEN** se considera inválido y se pide corregirlo

#### Scenario: El orquestador consume los campos sin re-enumerarlos

- **WHEN** el orquestador procesa el retorno de un subagente
- **THEN** lee `status`, `files`, `ledger`, `flags` y `summary` directamente
- **AND** no re-lista el contrato en el prompt del orquestador

#### Scenario: Los content guards validan el contrato de retorno

- **WHEN** se ejecutan los content guards
- **THEN** cada agente declara el contrato JSON de retorno
- **AND** ningún agente conserva el `**Output cap**` en prosa como sustituto del contrato

### Requirement: Envelope de delegación estructurado

Toda delegación del orquestador SHALL usar un envelope estructurado con claves fijas (`stage`, `agent`, `language`, `requirements`, `constraints`, `context`, `environment`) en lugar de prosa ceremonial, pasando sólo los campos que cada tramo necesita y preservando la evidencia `file:line` y los cinco artefactos de control (`task-owned files`, `Validation Ledger`, `SPEC UPDATE RECOMMENDED`, `SEED_ACTION_REQUIRED`, `GUARANTEE NOT SUSTAINED`). `environment` SHALL transportar el bloque de `.ancleto/machine-env.md` sólo a los agentes con `bash: true`. El `context` SHALL respetar el destilado por tramo vigente y NO SHALL exigir una prosa de resumen separada.

#### Scenario: La delegación lleva un envelope estructurado

- **WHEN** el orquestador delega en un subagente
- **THEN** la delegación incluye las claves fijas del envelope con sólo los campos que el tramo necesita
- **AND** conserva `file:line` y los cinco artefactos de control cuando aplican

#### Scenario: El entorno viaja sólo a los agentes con bash

- **WHEN** el agente destino tiene `bash: true`
- **THEN** `environment` incluye el bloque de `.ancleto/machine-env.md`
- **AND** cuando el agente destino tiene `bash: false`, `environment` queda vacío o ausente

#### Scenario: Sin prosa ceremonial de resumen

- **WHEN** se revisan las delegaciones del orquestador
- **THEN** el mensaje no incluye un resumen en prosa separado que repita los campos del envelope

### Requirement: Boilerplate mínimo en los comandos

Todo archivo de `commands/` SHALL tener frontmatter con `description`. Todo archivo de `commands/` cuya función sea invocar una skill (comando skill-backed) SHALL limitarse a ese frontmatter, la invocación directa de la skill correspondiente y el contrato de entrada; las reglas transversales (grounding de Work Item propiedad de `@context-resolver`, delegación de la política de tests a `cleto-test`, entre otras) SHALL vivir en su hogar canónico (skill u orquestador) y NO SHALL repetirse en cada comando. `commands/cleto-transplant.md` es un procedimiento inline autónomo que no invoca ninguna skill y queda explícitamente fuera de esta regla (sólo se le exige su frontmatter `description`). La simplificación NO SHALL alterar la referencia comando→skill que valida `test/content-guards.test.js`.

#### Scenario: Un comando skill-backed no repite reglas transversales

- **WHEN** se revisan los archivos de `commands/` que invocan una skill
- **THEN** cada uno se limita a frontmatter `description`, la invocación de la skill y su contrato de entrada
- **AND** no repite reglas transversales que ya viven en la skill o el orquestador
- **AND** `commands/cleto-transplant.md` queda fuera de la regla por ser un procedimiento inline autónomo sin invocación de skill

#### Scenario: Las invocaciones comando→skill siguen siendo válidas

- **WHEN** se revisan los punteros de comando a skill
- **THEN** cada skill referenciada existe bajo `skills/`
- **AND** no queda una frase transversal duplicada en todos los comandos
