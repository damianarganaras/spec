# Spec: validation-ledger

## Purpose

TBD

## Requirements

### Requirement: Compilación determinista y compile-only del Validation Ledger con ancleto verify --ledger

`ancleto verify --ledger [--change <slug>] [--json]` SHALL compilar o actualizar el Validation
Ledger en `aspec/changes/<slug>/validation-ledger.json` de forma **compile-only**: SHALL leer los
comandos declarados en `PRODUCT.md` → `## Project Commands` (vía `parseProjectCommands` de
`src/core/guard.js`) y registrarlos en el ledger **sin ejecutar ningún comando**. `ancleto verify
--ledger` SHALL NEVER lanzar como subproceso ninguna entrada declarada en `PRODUCT.md` (ni prosa ni
ejemplo de CLI), porque ejecutar texto no validado puede disparar comandos destructivos o colgar el
proceso; la ejecución de validaciones pertenece a las etapas de tester/coder, que luego registran
su resultado en el ledger.

`declaredValidationCommands` SHALL leer únicamente las claves de validación declaradas
(`lint`, `tests`, `format`, `typecheck`, `build`) y SHALL mapear a `command: not-configured` cada
clave declarada como omitida en `PRODUCT.md`. `--ledger` SHALL ser obligatorio: sin la flag el
comando SHALL fallar con uso y exit no-cero sin escribir. Sin comandos declarados SHALL fallar
cerrado sin inventar comandos.

Cada entrada del ledger SHALL registrar `name`, `command`, `status` y `exitCode`, y el contrato de
estados SHALL ser exactamente: `pending` (entrada declarada, compile-only, `exitCode: null`),
`not-configured` (clave omitida, `exitCode: null`), `pass` y `fail` (resultado registrado por otra
etapa o por el hook del plugin). En la compilación compile-only las entradas declaradas SHALL
quedar en `status: pending` con `exitCode: null`, y el `status` global SHALL ser `fail` si alguna
entrada está en `fail`, `pass` si todas están en `pass` o `not-configured`, y `pending` en caso
contrario. El ledger SHALL ser determinista (sin timestamps ni rutas absolutas). El exit code del
CLI SHALL ser no-cero sólo cuando el `status` global sea `fail`; el CLI SHALL salir con `0` cuando
el `status` global sea `pending` o `pass`. La lógica pura SHALL vivir en
`src/core/validation-ledger.js` y el contrato CLI en `src/cli/commands/verify.js`, sin turnos LLM ni
dependencias de runtime nuevas.

#### Scenario: Ledger compilado en estado pending y exit 0 sin ejecutar comandos declarados

- **WHEN** el proyecto declara comandos en `PRODUCT.md` → `## Project Commands` y se ejecuta `ancleto verify --ledger --change <slug> --json`
- **THEN** se escribe `aspec/changes/<slug>/validation-ledger.json` con cada comando declarado en orden de declaración
- **AND** cada comando declarado queda con `status: pending` y `exitCode: null`
- **AND** la salida es JSON parseable con el `status` global en `pending` y exit code 0
- **AND** ningún comando declarado en `PRODUCT.md` se lanza como subproceso
- **AND** dos ejecuciones sobre el mismo árbol producen el mismo contenido del ledger

#### Scenario: Claves de validación omitidas se registran como not-configured

- **WHEN** `PRODUCT.md` declara `## Project Commands` con claves de validación omitidas (por ejemplo `format` o `typecheck` ausentes) y se ejecuta `ancleto verify --ledger --change <slug> --json`
- **THEN** `declaredValidationCommands` ignora claves que no son de validación y mapea cada clave omitida a `command: not-configured`
- **AND** el ledger registra esas entradas con `status: not-configured` y `exitCode: null`

#### Scenario: Ledger con fallo registrado devuelve exit no-cero

- **WHEN** el ledger del change contiene una entrada con `status: fail` y se ejecuta `ancleto verify --ledger --change <slug> --json`
- **THEN** el `status` global del ledger es `fail`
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
POSIX ordenadas de forma determinista, sobre la entrada cuyo comando es `tests`. Si no hay pruebas
seleccionadas, el ledger SHALL declarar la selección vacía de forma explícita sin omitir el comando
de tests.

#### Scenario: Archivos cambiados producen alcance y tests seleccionados en el ledger

- **WHEN** el change modificó archivos con entradas en `test/affected-tests.json` y se ejecuta `ancleto verify --ledger --change <slug> --json`
- **THEN** el ledger registra el alcance afectado y las rutas de tests seleccionadas en orden determinista
- **AND** la selección coincide con la que produce `planTestSelection` sobre el mismo manifiesto

#### Scenario: Sin tests seleccionados se declara vacío explícitamente

- **WHEN** los archivos cambiados no tienen tests asociados en `test/affected-tests.json` y se ejecuta `ancleto verify --ledger --change <slug> --json`
- **THEN** el ledger registra la selección de tests vacía de forma explícita
- **AND** el comando de tests declarado no se omite del ledger
