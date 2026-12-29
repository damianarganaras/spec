# Spec: control-plane-state

## Purpose

TBD

## Requirements

### Requirement: Persistencia determinista de la máquina de estados por change

El sistema SHALL persistir el estado de cada change en `aspec/changes/<slug>/.state.json` con los
estados ordenados `proposed → contracted → implementing → verifying → reviewing → archiving →
archived`, delegando la lógica pura en `src/core/state.js` y el contrato CLI en
`src/cli/commands/state.js`. El archivo SHALL tener contenido determinista (sin timestamps ni rutas
absolutas) con `schemaVersion`, `change`, `state` y un historial append-only de eventos con
`event`, `from`, `to` y `approved`. Las transiciones inválidas y los archivos ilegibles SHALL fallar
cerrado con exit no-cero y cero escrituras. La escritura SHALL ser atómica y la única fuente de
escritura SHALL ser `ancleto state transition` o la finalización de `ancleto archive`.

#### Scenario: Primera transición válida crea el archivo de estado

- **WHEN** un change no tiene `.state.json` y se ejecuta una transición válida sobre el estado inicial `proposed`
- **THEN** se crea `aspec/changes/<slug>/.state.json` con `state: contracted` cuando la transición es `approve-contract` aprobada
- **AND** el historial registra el evento con `from: proposed`, `to: contracted` y `approved: true`
- **AND** dos ejecuciones consecutivas del mismo escenario producen el mismo contenido salvo por el historial append-only

#### Scenario: Transición inválida falla sin escribir

- **WHEN** el change está en estado `proposed` y se intenta `tester-pass` o un evento desconocido
- **THEN** el comando termina con exit code no-cero y un mensaje que nombra el estado actual, el evento y el motivo
- **AND** el contenido de `.state.json` no cambia

#### Scenario: Estado ilegible falla cerrado

- **WHEN** `.state.json` contiene JSON inválido o un estado fuera del conjunto permitido
- **THEN** los comandos fallan cerrado con exit no-cero y un mensaje explícito
- **AND** el archivo no se sobrescribe

### Requirement: Contrato CLI de ancleto state

`ancleto state [--change <slug>] [--json]` SHALL reportar el estado del change y los gates
pendientes; `--json` SHALL emitir JSON parseable con `change`, `state` y `pendingGates`. Sin
`.state.json`, SHALL reportar el estado inicial inferido `proposed` sin crear el archivo. Sin
`--change`, SHALL resolver el change activo de forma determinista y fallar cerrado si hay cero o
más de un change activo. Los comandos de lectura `ancleto state` y `ancleto state next` NO SHALL
escribir archivos ni invocar turnos LLM. `--help`/`-h` SHALL imprimir el uso por STDOUT y salir con
`0` sin escribir.

#### Scenario: Lectura de estado sin archivo reporta proposed

- **WHEN** se ejecuta `ancleto state --change <slug> --json` sobre un change sin `.state.json`
- **THEN** la salida es JSON parseable con `state: proposed` y `pendingGates` incluyendo `approve-contract`
- **AND** `.state.json` no se crea

#### Scenario: `--change` omitido con change activo ambiguo falla cerrado

- **WHEN** se ejecuta `ancleto state` sin `--change` y hay cero o más de un change activo
- **THEN** el comando termina con exit code no-cero y un mensaje que lista los changes candidatos o su ausencia
- **AND** no escribe archivos

#### Scenario: `--help` no ejecuta ni escribe

- **WHEN** se ejecuta `ancleto state --help` o `ancleto state -h`
- **THEN** imprime el uso por STDOUT
- **AND** sale con exit code 0 sin escribir archivos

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

### Requirement: Transiciones con gate humano que exigen --approve explícito

`ancleto state transition <event> [--change <slug>] [--approve] [--json]` SHALL aceptar los eventos
`approve-contract`, `commit-checkpoint`, `tester-pass`, `reviewer-verdict` y `archive` y aplicar
solo transiciones válidas desde el estado actual. Los gates humanos `approve-contract` y `archive`
SHALL exigir `--approve` explícito: sin la flag SHALL fallar cerrado con exit no-cero y cero
escrituras. Los eventos sin gate humano SHALL aplicarse sin `--approve`. Con `--json` SHALL emitir
JSON parseable con `event`, `from`, `to`, `approved` y `state`. Un cambio válido SHALL escribir
`.state.json` de forma atómica y reportar el nuevo estado sin invocar turnos LLM.

#### Scenario: Gate humano sin --approve no escribe

- **WHEN** el change está en `proposed` y se ejecuta `ancleto state transition approve-contract --change <slug>` sin `--approve`
- **THEN** el comando termina con exit code no-cero y un mensaje que exige `--approve`
- **AND** `.state.json` no se crea ni se modifica

#### Scenario: Gate humano con --approve transiciona

- **WHEN** el change está en `proposed` y se ejecuta `ancleto state transition approve-contract --change <slug> --approve --json`
- **THEN** la salida es JSON parseable con `event: approve-contract`, `from: proposed`, `to: contracted`, `approved: true` y `state: contracted`
- **AND** `.state.json` queda actualizado en `contracted`

#### Scenario: Eventos sin gate humano transicionan la secuencia esperada

- **WHEN** el change está en `contracted`, `implementing` o `verifying` y se ejecuta `commit-checkpoint`, `tester-pass` o `reviewer-verdict` respectivamente
- **THEN** cada transición avanza al estado siguiente y registra el evento en el historial
- **AND** `--approve` no es requerido

#### Scenario: Evento archive sin --approve no escribe

- **WHEN** el change está en `reviewing` y se ejecuta `ancleto state transition archive --change <slug>` sin `--approve`
- **THEN** el comando termina con exit code no-cero y un mensaje que exige `--approve`
- **AND** `.state.json` permanece en `reviewing`
