# Spec: archive-command

## Purpose

TBD

## Requirements

### Requirement: Archivo determinista en un comando con ancleto archive

`ancleto archive <slug> [--approve] [--allow-stale] [--json]` SHALL ejecutar en un único comando
determinista, sin turnos LLM ni red, la secuencia: (1) merge de specs cuando el change tiene delta,
con la misma semántica fail-closed de `ancleto specs merge`; cuando no hay delta, validar la cita
`spec:<capability>#<requirement>` si existe sin modificar specs; (2) preflight con el gate de
frescura del seed reutilizado de `src/core/discovery-freshness.js` y la validación de keywords
canónicos reutilizada de `specs check`; (3) extracción y preflight de candidatos de promoción;
(4) move del directorio a `aspec/changes/archive/YYYY-MM-DD-<slug>/`. `--approve` SHALL ser
obligatorio: sin la flag el comando SHALL fallar con exit no-cero y cero escrituras. `--allow-stale`
SHALL eximir únicamente el gate de frescura del seed y quedar explícito en el reporte; NO SHALL
eximir el merge, la validación de keywords ni el preflight de candidatos. Cualquier fallo SHALL
dejar el change no archivado, sin move parcial y con exit no-cero. El reporte SHALL ser texto
legible o JSON parseable con `change`, `approved`, `allowStale`, `merged`, `preflight`,
`candidates`, `archivedTo` y `state`. La lógica SHALL vivir en `src/core/archive.js` y el contrato
CLI en `src/cli/commands/archive.js`.

#### Scenario: Archive completo con --approve

- **WHEN** el change no tiene bloqueos y se ejecuta `ancleto archive <slug> --approve --json`
- **THEN** se aplica el merge determinista de specs cuando corresponde y el change se mueve a `aspec/changes/archive/YYYY-MM-DD-<slug>/`
- **AND** la salida es JSON parseable con `archivedTo` apuntando a la ruta del archive y exit code 0
- **AND** el directorio activo del change ya no existe

#### Scenario: Sin --approve no escribe ni mueve

- **WHEN** se ejecuta `ancleto archive <slug>` sin `--approve`
- **THEN** el comando termina con exit code no-cero y un mensaje que exige `--approve`
- **AND** no aplica merge, no escribe specs canónicos y no mueve el change

#### Scenario: Seed stale material bloquea salvo --allow-stale

- **WHEN** el seed está `STALE` con `impact: material` y se ejecuta `ancleto archive <slug> --approve`
- **THEN** el preflight falla cerrado con exit no-cero y el change permanece activo sin cambios
- **AND** cuando se agrega `--allow-stale`, el archive continúa y el reporte declara `allowStale: true`

#### Scenario: Merge conflictivo o keyword no canónico aborta el archive

- **WHEN** el delta del change produce un conflicto fail-closed en el merge o una spec no canónica en el preflight
- **THEN** el comando termina con exit code no-cero con el capability, requirement y motivo
- **AND** el change no se mueve

#### Scenario: `--help` no ejecuta ni escribe

- **WHEN** se ejecuta `ancleto archive --help` o `ancleto archive -h`
- **THEN** imprime el uso por STDOUT
- **AND** sale con exit code 0 sin escribir archivos

### Requirement: Extracción y preflight de candidatos de promoción desde proposal Decisiones

`ancleto archive` SHALL extraer de forma determinista los candidatos de promoción a memoria desde
`proposal ## Decisiones` antes de mover el change, reutilizando las reglas vigentes de
`memory-ops#Promoción al archivar sólo de decisiones duraderas aprobadas`: SHALL ser candidato
sólo un bloque con `memory_key` propia y `Estado: aprobado`; la forma de una línea y los estados
distintos de `aprobado` NO SHALL ser candidatos. El preflight SHALL validar el lote completo antes
de mover: claves únicas en el lote, refs presentes y resolubles, ausencia de `path:` dentro de
`aspec/changes/<slug>/` y ausencia de candidatos de sesión; cualquier violación SHALL impedir el
move y reportar cada bloque con su ubicación y motivo, con exit no-cero. Cero candidatos válidos
SHALL permitir el archive y reportar `candidates: []`. El comando NO SHALL escribir en
`.ancleto/memory.db` ni inventar `memory_key`.

#### Scenario: Bloques aprobados se reportan como candidatos

- **WHEN** `proposal.md` tiene bloques bajo `## Decisiones` con `memory_key` propia, `Estado: aprobado` y refs resolubles
- **THEN** el reporte incluye cada bloque en `candidates` con `memory_key`, elección, descartado, justificación y refs
- **AND** no se modifica `.ancleto/memory.db`

#### Scenario: Candidato inválido bloquea el archive

- **WHEN** un bloque aprobado carece de `memory_key` propia, repite una clave, tiene una ref no resoluble o referencia un `path:` dentro del change
- **THEN** el comando termina con exit code no-cero y reporta el bloque y el motivo
- **AND** no hay escrituras de memoria ni move del change

#### Scenario: Sin candidatos aprobados el archive continúa

- **WHEN** `## Decisiones` está ausente, vacío o sólo contiene bloques en estado distinto de `aprobado`
- **THEN** el reporte declara `candidates: []` con los omitidos y motivos
- **AND** el archive continúa con merge, preflight y move

### Requirement: Integración con la máquina de estados y el estado de archivo

`ancleto archive --approve` SHALL dejar `aspec/changes/archive/YYYY-MM-DD-<slug>/.state.json` en
estado `archived`, registrando el evento de archive con `approved: true` en el historial. Cualquier
fallo previo al move SHALL dejar `.state.json` sin cambios en su estado actual. Si el move falla
después de aplicar el merge, el comando SHALL reportar el estado parcial sin afirmar que el change
quedó archivado y devolver exit no-cero.

#### Scenario: Archive exitoso finaliza el estado archived

- **WHEN** se ejecuta `ancleto archive <slug> --approve` y todas las etapas completan
- **THEN** el `.state.json` del directorio movido declara `state: archived`
- **AND** el historial registra el evento `archive` con `approved: true`

#### Scenario: Fallo previo al move no altera el estado

- **WHEN** el preflight o el preflight de candidatos falla antes del move
- **THEN** `.state.json` del change activo permanece en su estado anterior
- **AND** el change no se mueve
