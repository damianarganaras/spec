# Spec: conformity-fast-lane

## Purpose

TBD

## Requirements

### Requirement: Comando determinista ancleto conformity con resolución fail-closed de la cita

`ancleto conformity --ref 'spec:<capability>#<requirement>' --slug <slug> [--json] [--help|-h]`
SHALL existir como comando CLI determinista, sin turnos LLM ni red, y SHALL resolver la cita contra
`aspec/specs/<capability>/spec.md` reutilizando el resolvedor compartido con el preflight de
`ancleto archive` (una sola fuente para la resolución de citas `spec:`). La resolución SHALL exigir
que la capability exista, que el archivo `spec.md` canónico exista y que el título del Requirement
coincida exactamente con un `### Requirement:` de esa spec. La validación SHALL ser fail-closed: cita
malformada, capability inexistente, spec inexistente, Requirement inexistente, `--slug` inválido o
`aspec/changes/<slug>/` ya existente SHALL producir exit code no-cero (`2`) con error explícito y
CERO escrituras. `--help`/`-h` SHALL imprimir el uso por STDOUT y salir con `0` sin escribir. Con
`--json` SHALL emitir JSON parseable con `ok`, `slug`, `ref` (`raw`, `capability`, `requirement`),
`files` y `state` en éxito, y `ok: false` con `error.code` y `error.message` en fallo. El comando NO
SHALL modificar `aspec/specs/**/*.md` ni generar la carpeta `specs/` del change.

#### Scenario: Cita resoluble genera change de conformidad sin delta

- **WHEN** se ejecuta `ancleto conformity --ref 'spec:<capability>#<requirement>' --slug <slug> --json` con una cita que resuelve contra `aspec/specs/<capability>/spec.md`
- **THEN** el comando termina con exit code `0` y salida JSON parseable con `ok: true`, `files` y `state: proposed`
- **AND** no se genera `aspec/changes/<slug>/specs/` ni se modifica `aspec/specs/**/*.md`

#### Scenario: Cita no resoluble falla cerrado sin escribir

- **WHEN** `--ref` está malformada o la capability, la spec o el título del Requirement no existen
- **THEN** el comando termina con exit code `2` y error explícito con `ok: false`
- **AND** no escribe ningún archivo bajo `aspec/changes/` ni bajo `aspec/specs/`

#### Scenario: Slug inválido o change existente falla cerrado sin escribir

- **WHEN** `--slug` no es un slug válido o `aspec/changes/<slug>/` ya existe
- **THEN** el comando termina con exit code `2` con error explícito
- **AND** no modifica el change existente ni escribe archivos nuevos

#### Scenario: Ayuda sin escrituras y salida JSON estable

- **WHEN** se ejecuta `ancleto conformity --help` o `ancleto conformity -h`
- **THEN** imprime el uso por STDOUT, sale con `0` y no escribe archivos
- **AND** dos ejecuciones equivalentes con `--json` producen la misma salida determinista

### Requirement: Fast-lane de conformidad con proposal mínima y esqueleto de estado bajo 50 ms

En éxito, `ancleto conformity` SHALL generar atómicamente
`aspec/changes/<slug>/proposal.md` mínima con la cita `spec:<capability>#<requirement>` resoluble y
`aspec/changes/<slug>/.state.json` con `schemaVersion: 1`, `change: <slug>`, `state: 'proposed'` y
`events: []`, sin timestamps ni rutas absolutas, con un objetivo de rendimiento menor a 50 ms medido
por test. El change generado SHALL clasificarse como change de conformidad y SHALL poder archivarse
como `sin delta`, permitiendo al orquestador omitir a `@spec-writer` en ese camino. El comando NO
SHALL ejecutar transiciones de estado ni aprobar gates humanos (`approve-contract`, `archive`), que
SHALL conservar `--approve`.

#### Scenario: Generación de artefactos mínimos y estado inicial

- **WHEN** `ancleto conformity` resuelve la cita y escribe el change
- **THEN** crea `aspec/changes/<slug>/proposal.md` con la cita y `aspec/changes/<slug>/.state.json` con `state: proposed` y `events: []`
- **AND** no crea `specs/` ni archivos temporales residuales

#### Scenario: Objetivo de rendimiento menor a 50 ms

- **WHEN** se mide la ejecución de `ancleto conformity` en un test del repositorio
- **THEN** el tiempo medido es menor a 50 ms

#### Scenario: Archive del change generado como sin delta

- **WHEN** el change generado por `ancleto conformity` se archiva con `ancleto archive <slug> --approve`
- **THEN** el archive lo acepta como change de conformidad con cita resoluble
- **AND** informa `sin delta` sin modificar `aspec/specs/**/*.md`

#### Scenario: Gates humanos no se aprueban automáticamente

- **WHEN** el change generado por `ancleto conformity` está en estado `proposed`
- **THEN** `approve-contract` y `archive` siguen requiriendo `--approve`
- **AND** `ancleto conformity` no ejecuta transiciones de estado
