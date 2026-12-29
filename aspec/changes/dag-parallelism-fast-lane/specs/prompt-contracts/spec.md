# Delta: prompt-contracts

## ADDED Requirements

### Requirement: Paralelismo DAG tras approve-contract con propiedad disjunta

Después de un `approve-contract` aprobado, el orquestador SHALL ejecutar en paralelo las ramas
elegibles expuestas por `ancleto state next --json` en `parallelActions` —`@coder` implementando
sobre `src/**`, `@tester` derivando tests del delta spec sobre `test/**` y seed check read-only vía
`@technical-discovery`— con propiedad disjunta de archivos y sin esperar el retorno de una rama para
iniciar las otras. Ninguna rama paralela SHALL escribir una ruta fuera de su `scope`; si una tarea
requiere una ruta fuera de la propiedad de su rama, el orquestador SHALL serializar esa rama y
reportar el solapamiento en lugar de relajar la propiedad. En estado `implementing`, `@reviewer`
SHALL poder ejecutarse de forma incremental por checkpoint congelado (`commit-checkpoint`) como rama
read-only sobre `affected-set`, sin esperar al final del change ni bloquear la siguiente rama de
implementación. El contrato y el orden de delegación SHALL documentarse en `agents/orchestrator.md`
y en `skills/ancleto-orchestrator-playbook/SKILL.md`, sin duplicar el texto normativo, y SHALL quedar
anclado con content guards.

#### Scenario: Implementación, tests y seed check en paralelo tras approve-contract

- **WHEN** el change está en `contracted` y el usuario aprobó `approve-contract`
- **AND** `ancleto state next --json` expone ramas con `scope` disjunto
- **THEN** el orquestador delega `@coder`, `@tester` y el seed check read-only en paralelo
- **AND** no espera el retorno de una rama para iniciar las otras

#### Scenario: Solapamiento de propiedad serializa la rama

- **WHEN** una rama paralela necesita escribir una ruta fuera de su `scope`
- **THEN** el orquestador serializa esa rama
- **AND** reporta el solapamiento sin relajar la propiedad disjunta

#### Scenario: Review incremental por checkpoint congelado

- **WHEN** el change está en `implementing` y existe un `commit-checkpoint` congelado
- **THEN** `@reviewer` puede revisar ese checkpoint en paralelo con la siguiente rama de implementación
- **AND** su revisión es read-only sobre `affected-set` y no espera al final del change

#### Scenario: El contrato de paralelismo vive en orquestador y playbook con content guards

- **WHEN** se revisan `agents/orchestrator.md` y `skills/ancleto-orchestrator-playbook/SKILL.md`
- **THEN** ambos documentan el paralelismo DAG tras `approve-contract`, la propiedad disjunta y el review incremental por checkpoint
- **AND** los content guards anclan ese contrato sin duplicar la definición canónica

### Requirement: Fast-lane determinista de conformidad y scorer de riesgo en el contrato de prompts

El orquestador y el playbook SHALL documentar dos fast-lanes deterministas. Para un change de
conformidad con cita `spec:<capability>#<requirement>` resoluble, el orquestador SHALL usar
`ancleto conformity --ref ... --slug ...` para generar el esqueleto mínimo, omitir a `@spec-writer`
y archivar como `sin delta`; si el comando falla cerrado, SHALL corregir la cita o crear un delta
(`spec-required`). Para Path B, el orquestador SHALL ejecutar `ancleto risk --json` antes de cerrar
el ruteo: con `recommendedPath: 'fast-lane'` (riesgo `low`, sólo docs/typo en la allowlist) SHALL
colapsar el flujo a `ancleto pack` + `npm run lint` + commit; con `recommendedPath: 'spec-required'`
(riesgo `medium`/`high`) o ante fallo del comando SHALL escalar automáticamente a Path A
(`spec-required`) sin editar código ni omitir la spec. Las superficies
`agents/orchestrator.md`, `skills/ancleto-orchestrator-playbook/SKILL.md`,
`skills/ancleto-workflow/SKILL.md` y `skills/triage-clarifier/SKILL.md` SHALL consignar estos
caminos con punteros a la definición canónica, y las allowlists de agentes SHALL habilitar
`ancleto conformity*` y `ancleto risk*` según `agent-command-allowlists` sin aflojar las deny-lists
ni el endurecimiento de `@technical-discovery`. Los content guards SHALL anclar el contrato.

#### Scenario: Conformidad usa el fast-lane determinista y omite `@spec-writer`

- **WHEN** la cita `spec:<capability>#<requirement>` resuelve y `ancleto conformity` genera el change
- **THEN** el orquestador omite `@spec-writer`
- **AND** el change se archiva como `sin delta` sin generar delta de specs

#### Scenario: Path B docs/typo colapsa a pack, lint y commit con riesgo bajo

- **WHEN** `ancleto risk --json` devuelve `recommendedPath: 'fast-lane'`
- **THEN** el orquestador colapsa el flujo Path B a `ancleto pack` + `npm run lint` + commit
- **AND** no abre un change aspec

#### Scenario: Riesgo medio o alto escala automáticamente a `spec-required`

- **WHEN** `ancleto risk --json` devuelve `recommendedPath: 'spec-required'` o el comando falla
- **THEN** el orquestador escala automáticamente a Path A (`spec-required`)
- **AND** reporta la señal que disparó el escalamiento sin editar código ni omitir la spec

#### Scenario: Superficies de prompt y content guards reflejan los fast-lanes

- **WHEN** se revisan orquestador, playbook, workflow, triage-clarifier y content guards
- **THEN** documentan los fast-lanes con punteros sin duplicar la definición canónica
- **AND** los content guards anclan el contrato declarado
