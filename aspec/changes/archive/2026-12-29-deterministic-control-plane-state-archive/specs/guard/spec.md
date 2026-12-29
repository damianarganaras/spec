# Delta: guard

## MODIFIED Requirements

### Requirement: Regla de frescura del seed como gate determinista

`ancleto guard` SHALL integrar el gate determinista de frescura del technical seed reutilizando el
cálculo existente (`ancleto discovery --check --gate` / `src/core/discovery-freshness.js`) sin
duplicar las reglas de impacto. La regla SHALL bloquear únicamente cuando (a) se pase `--gate`, o
(b) la operación evaluada sea de release o archivo (`git push`, `npm publish`,
`ancleto archive`, `ancleto state transition archive`) y el seed esté `MISSING` o
`STALE` con `impact: material`. `git commit` y `git tag` son operaciones de desarrollo y NO SHALL
ser bloqueadas. Fuera de esos casos la regla NO SHALL bloquear comandos de lectura, test, lint,
build o control de versiones local (`node --version`, `npm test`, `git status --short`,
`git commit`, `ancleto discovery --check`, entre otros): SHALL reportar el estado y el impacto como
hallazgo no bloqueante. SHALL permitir el paso cuando el seed esté `READY` o `STALE` con `impact: minor`. La
regla y el comando NO SHALL regenerar el seed ni escribir bajo `docs/technical-discovery/`.

#### Scenario: Seed materialmente stale bloquea en gate explícito o en operación de release o archivo

- **WHEN** el seed está `STALE` con `impact: material` o `MISSING` y se ejecuta `ancleto guard --gate` o se evalúa una operación de release/archivo (`git push`, `npm publish`, `ancleto archive`, `ancleto state transition archive`)
- **THEN** `ancleto guard` reporta el estado y el impacto y clasifica la regla como bloqueante
- **AND** no regenera ni modifica archivos del seed

#### Scenario: Comandos de desarrollo pasan con seed stale material

- **WHEN** el seed está `STALE` con `impact: material` o `MISSING` y se evalúan comandos de lectura, test, lint, build o control de versiones local como `node --version`, `npm test`, `git status --short`, `git commit` o `ancleto discovery --check`
- **THEN** la regla de frescura NO SHALL bloquear el comando y el exit code SHALL ser 0 si las demás reglas pasan
- **AND** el hallazgo reporta el estado y el impacto como no bloqueante
- **AND** no regenera ni modifica archivos del seed

#### Scenario: Seed ready o stale minor pasa

- **WHEN** el seed está `READY` o `STALE` con `impact: minor`
- **THEN** la regla de frescura se clasifica como satisfecha
- **AND** no se escribe ni regenera el seed

### Requirement: Contrato CLI de ancleto guard con salida JSON, exit code y ayuda

`ancleto guard` SHALL ser read-only y soportar `--json`, `--gate`, `--help` y `-h`. Con `--json`
SHALL emitir JSON parseable con el resultado global y el detalle por regla. Sin `--json` SHALL
emitir un reporte legible por regla. `--gate` SHALL convertir la frescura del seed en un gate
bloqueante explícito; sin `--gate`, la regla de frescura SHALL bloquear sólo operaciones de
release/archivo (`git push`, `npm publish`, `ancleto archive`, `ancleto state transition archive`)
clasificadas de forma determinista y nunca `git commit` ni `git tag`. El exit code SHALL ser `0` cuando
ninguna regla bloquea y no-cero cuando alguna regla bloquea. `--help`/`-h` SHALL imprimir el uso
por STDOUT y salir con `0` sin ejecutar reglas ni escribir archivos. El comando NO SHALL mutar
archivos ni ejecutar las acciones que evalúa.

#### Scenario: Todas las reglas pasan con exit 0

- **WHEN** se ejecuta `ancleto guard --json` y ninguna regla se clasifica como bloqueante
- **THEN** la salida es JSON parseable con el resultado global en pass
- **AND** el exit code es 0

#### Scenario: Regla bloqueante devuelve exit no-cero y JSON determinista

- **WHEN** se ejecuta `ancleto guard --json` y al menos una regla bloquea
- **THEN** la salida es JSON parseable con el detalle de la regla bloqueante
- **AND** el exit code es no-cero
- **AND** dos ejecuciones sobre la misma entrada producen el mismo resultado

#### Scenario: `--gate` bloquea con seed materialmente stale

- **WHEN** el seed está `STALE` con `impact: material` o `MISSING` y se ejecuta `ancleto guard --gate --json`
- **THEN** la regla de frescura se clasifica como bloqueante
- **AND** el exit code es no-cero

#### Scenario: `--help` y `-h` no ejecutan ni escriben

- **WHEN** se ejecuta `ancleto guard --help` o `ancleto guard -h`
- **THEN** imprime el uso por STDOUT
- **AND** sale con exit code 0
- **AND** no ejecuta reglas ni modifica archivos
