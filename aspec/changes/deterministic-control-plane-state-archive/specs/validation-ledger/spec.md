# Delta: validation-ledger

## ADDED Requirements

### Requirement: Compilación determinista del Validation Ledger con ancleto verify --ledger

`ancleto verify --ledger [--change <slug>] [--json]` SHALL compilar o actualizar el Validation
Ledger en `aspec/changes/<slug>/validation-ledger.json` reutilizando los comandos declarados en
`PRODUCT.md` → `## Project Commands` (vía `parseProjectCommands` de `src/core/guard.js`). `--ledger`
SHALL ser obligatorio: sin la flag el comando SHALL fallar con uso y exit no-cero sin escribir.
Sin comandos declarados SHALL fallar cerrado sin inventar comandos. El comando SHALL ejecutar cada
comando declarado en orden de declaración y registrar en el ledger `name`, `command`, `status`,
`exitCode` y selección de pruebas; el ledger SHALL ser determinista (sin timestamps ni rutas
absolutas). El exit code SHALL ser `0` sólo si todos los comandos declarados pasan; un fallo SHALL
quedar registrado en el ledger y devolver exit no-cero. La lógica pura SHALL vivir en
`src/core/validation-ledger.js` y el contrato CLI en `src/cli/commands/verify.js`, sin turnos LLM ni
dependencias de runtime nuevas.

#### Scenario: Ledger escrito y exit 0 con todas las validaciones en verde

- **WHEN** el proyecto declara comandos en `PRODUCT.md` → `## Project Commands` y se ejecuta `ancleto verify --ledger --change <slug> --json`
- **THEN** se escribe `aspec/changes/<slug>/validation-ledger.json` con cada comando declarado en orden de declaración
- **AND** la salida es JSON parseable con el resultado global en pass y exit code 0
- **AND** dos ejecuciones sobre el mismo árbol producen el mismo contenido del ledger

#### Scenario: Fallo de una validación declarada devuelve exit no-cero y registra el fallo

- **WHEN** un comando declarado termina con exit code no-cero y se ejecuta `ancleto verify --ledger --change <slug> --json`
- **THEN** el ledger registra ese comando con `status: fail` y su `exitCode`
- **AND** el comando devuelve exit code no-cero

#### Scenario: Sin --ledger o sin comandos declarados falla cerrado

- **WHEN** se ejecuta `ancleto verify --change <slug>` sin `--ledger` o el `PRODUCT.md` no declara comandos en `## Project Commands`
- **THEN** el comando termina con exit code no-cero y un mensaje explícito de uso o de ausencia de comandos declarados
- **AND** no escribe `validation-ledger.json` ni inventa comandos

#### Scenario: `--help` no ejecuta ni escribe

- **WHEN** se ejecuta `ancleto verify --help` o `ancleto verify -h`
- **THEN** imprime el uso por STDOUT
- **AND** sale con exit code 0 sin escribir archivos

### Requirement: Selección de pruebas y alcance reutilizando affected-set y test-selection

`ancleto verify --ledger` SHALL reutilizar `src/core/affected-set.js` para calcular el alcance
afectado a partir de los archivos cambiados del change y `src/core/test-selection.js` sobre
`test/affected-tests.json` para seleccionar las pruebas correspondientes, sin duplicar el grafo de
imports ni las reglas de selección. La selección SHALL registrarse en el ledger con rutas relativas
POSIX ordenadas de forma determinista. Si no hay pruebas seleccionadas, el ledger SHALL declarar la
selección vacía de forma explícita sin omitir el comando de tests.

#### Scenario: Archivos cambiados producen alcance y tests seleccionados en el ledger

- **WHEN** el change modificó archivos con entradas en `test/affected-tests.json` y se ejecuta `ancleto verify --ledger --change <slug> --json`
- **THEN** el ledger registra el alcance afectado y las rutas de tests seleccionadas en orden determinista
- **AND** la selección coincide con la que produce `planTestSelection` sobre el mismo manifiesto

#### Scenario: Sin tests seleccionados se declara vacío explícitamente

- **WHEN** los archivos cambiados no tienen tests asociados en `test/affected-tests.json` y se ejecuta `ancleto verify --ledger --change <slug> --json`
- **THEN** el ledger registra la selección de tests vacía de forma explícita
- **AND** el comando de tests declarado no se omite del ledger
