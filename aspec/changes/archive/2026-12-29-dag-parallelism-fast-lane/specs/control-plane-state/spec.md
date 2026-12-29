# Delta: control-plane-state

## MODIFIED Requirements

### Requirement: Acción siguiente determinista con ancleto state next y gates explícitos

`ancleto state next [--change <slug>] [--json]` SHALL devolver sin turnos LLM ni red la próxima
acción válida para el estado actual, los gates pendientes y el comando y agente sugeridos; con
`--json` SHALL emitir JSON parseable con `change`, `state`, `next` (`action`, `event`, `gate`,
`suggestedCommand`, `suggestedAgent`) y `pendingGates`. La respuesta SHALL ser determinista para el
mismo estado y su objetivo de rendimiento SHALL ser menor a 50 ms medidos en el repositorio,
declarado como objetivo medido y verificado por test. En estado `archived` SHALL devolver `next:
null`. Además SHALL incluir el campo aditivo `parallelActions` (array; vacío cuando no hay
paralelismo elegible) con las ramas paralelas elegibles después de `approve-contract`, sin alterar
el contrato existente: `change`, `state`, `next` y `pendingGates` SHALL conservar sus nombres, tipos
y semántica, y `schemaVersion` SHALL permanecer en `1`. Cada elemento de `parallelActions` SHALL
tener `id`, `agent`, `action`, `scope` (lista de globs de rutas), `event` y `readOnly`, en orden
canónico determinista. En estado `contracted` SHALL exponer `coder-implementation` (`@coder`,
`implement`, `src/**`), `tester-tests` (`@tester`, `write-tests`, `test/**`) y `seed-check`
(`@technical-discovery`, `seed-check`, `docs/technical-discovery/**`, `readOnly: true`). En estado
`implementing` SHALL exponer los mismos tres más `reviewer-checkpoint` (`@reviewer`,
`review-checkpoint`, `affected-set`, `readOnly: true`). En el resto de los estados
`parallelActions` SHALL ser `[]`. Los scopes de las ramas paralelas SHALL ser disjuntos y las ramas
read-only NO SHALL escribir archivos.

#### Scenario: Próxima acción por estado con gate pendiente

- **WHEN** el change está en `proposed` y se ejecuta `ancleto state next --change <slug> --json`
- **THEN** la salida es JSON parseable con `next.event: approve-contract`, `pendingGates` incluyendo `approve-contract` y `suggestedCommand` conteniendo `ancleto state transition approve-contract` y `--approve`

#### Scenario: Secuencia de acciones sugeridas determinista

- **WHEN** el change recorre `contracted`, `implementing`, `verifying` y `reviewing` y se consulta `ancleto state next` en cada estado
- **THEN** las acciones sugeridas son `commit-checkpoint`, `tester-pass`, `reviewer-verdict` y `archive` respectivamente
- **AND** dos ejecuciones consecutivas para el mismo estado producen salida idéntica

#### Scenario: Change archivado no tiene próxima acción

- **WHEN** el change está en estado `archived` y se ejecuta `ancleto state next --change <slug> --json`
- **THEN** la salida es JSON parseable con `next: null` y `pendingGates` vacío

#### Scenario: Ramas paralelas elegibles tras approve-contract

- **WHEN** el change está en `contracted` y se ejecuta `ancleto state next --change <slug> --json`
- **THEN** la salida incluye `parallelActions` con `coder-implementation`, `tester-tests` y `seed-check` en orden canónico
- **AND** sus `scope` son disjuntos (`src/**`, `test/**`, `docs/technical-discovery/**`) y `seed-check` es `readOnly: true`
- **AND** `change`, `state`, `next` y `pendingGates` conservan sus campos y semántica originales

#### Scenario: Review incremental elegible en implementing

- **WHEN** el change está en `implementing` y se ejecuta `ancleto state next --change <slug> --json`
- **THEN** `parallelActions` incluye `coder-implementation`, `tester-tests`, `seed-check` y `reviewer-checkpoint`
- **AND** `reviewer-checkpoint` tiene `agent: reviewer`, `scope: ['affected-set']` y `readOnly: true`

#### Scenario: Estados sin paralelismo conservan compatibilidad

- **WHEN** el change está en `proposed`, `verifying`, `reviewing`, `archiving` o `archived` y se ejecuta `ancleto state next --change <slug> --json`
- **THEN** `parallelActions` es `[]`
- **AND** los campos `next` y `pendingGates` mantienen el contrato previo y `schemaVersion` permanece en `1`
