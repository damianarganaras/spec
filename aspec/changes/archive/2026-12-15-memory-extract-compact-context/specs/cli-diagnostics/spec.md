# Spec delta: memory-extract-compact-context — cli-diagnostics

## ADDED Requirements

### Requirement: Extracción modular del bloque `memory` del CLI con cero dependencias externas

El bloque de comandos `memory` del CLI SHALL vivir en `src/cli/commands/memory.js`, que será dueño
de los handlers de `memory`, de su texto de uso (`MEMORY_USAGE`) y del despacho de subcomandos de
memoria. `src/cli/index.js` SHALL conservar únicamente el dispatch de nivel superior, la ayuda
global y el guard central de `--help`/`-h`, sin duplicar handlers de `memory`.

La extracción SHALL seguir el patrón Strangler Fig: el comportamiento observable de los
subcomandos `memory` existentes —argumentos, flags, códigos de salida, stdout/stderr y guard de
ayuda— SHALL permanecer idéntico. El módulo nuevo SHALL reutilizar `flagValue` de
`src/cli/lib/flags.js` y NO SHALL agregar dependencias externas de runtime: sólo SHALL importar
builtins de Node y módulos internos del repositorio. El guard de `--help`/`-h` SHALL seguir
aplicando antes de ejecutar cualquier handler para `memory --help`, `memory -h` y
`memory <subcomando> --help`.

#### Scenario: `memory` se resuelve desde el módulo extraído

- **WHEN** se ejecuta `ancleto memory <subcomando>` o `ancleto memory --help`
- **THEN** el dispatch de `src/cli/index.js` delega en `src/cli/commands/memory.js`
- **AND** los handlers de `memory` no permanecen duplicados en `src/cli/index.js`
- **AND** el comportamiento observable del subcomando se conserva

#### Scenario: El guard de ayuda sigue activo tras la extracción

- **WHEN** se ejecuta `ancleto memory --help`, `ancleto memory -h` o `ancleto memory <subcomando> --help`
- **THEN** se imprime el uso por STDOUT y se sale con código 0
- **AND** no se ejecuta el handler del subcomando ni se muta `.ancletorc` ni archivos bajo `.ancleto/` en disco

#### Scenario: Cero dependencias externas en el módulo extraído

- **WHEN** se inspeccionan los imports de `src/cli/commands/memory.js`
- **THEN** sólo referencia builtins de Node y módulos internos del repositorio (incluido `flagValue` de `src/cli/lib/flags.js`)
- **AND** `package.json` no incorpora dependencias externas de runtime
- **AND** el archivo no contiene directivas `eslint-disable`

### Requirement: Tests CLI de memoria aislados y mapeados en `affected-tests`

Los tests de CLI del bloque `memory` SHALL vivir en `test/cli-memory.test.js`, fuera de
`test/cli.test.js`, y SHALL reutilizar los helpers compartidos de `test/support/cli.js` mediante
import por ruta relativa. `test/cli.test.js` NO SHALL conservar los tests de `memory` movidos.

`test/affected-tests.json` SHALL mapear los cambios en `src/cli/commands/memory.js` y
`src/cli/index.js` hacia `test/cli-memory.test.js`, conservando el esquema
`{ "version": 1, "always": [paths], "couplings": [ { "trigger": [...], "tests": [...], "reason": "..." } ] }`.
La suite SHALL ejecutarse con rutas explícitas o con el comando declarado
`node --test "test/*.test.js"`, sin `eslint-disable` y sin romper
`test/test-selection.test.js` ni `test/linter-config.test.js`.

#### Scenario: El módulo extraído selecciona la suite de memoria

- **WHEN** el planificador de tests recibe como semilla `src/cli/commands/memory.js`
- **THEN** el plan incluye `test/cli-memory.test.js`

#### Scenario: El dispatch del CLI sigue mapeado a su suite

- **WHEN** el planificador de tests recibe como semilla `src/cli/index.js`
- **THEN** el plan incluye `test/cli-memory.test.js`

#### Scenario: Los tests movidos no duplican cobertura

- **WHEN** se ejecuta la suite completa declarada `node --test "test/*.test.js"`
- **THEN** `test/cli-memory.test.js` forma parte de la suite
- **AND** los tests de `memory` movidos no se ejecutan también desde `test/cli.test.js`

#### Scenario: El linter no encuentra directivas de supresión

- **WHEN** se ejecuta `npm run lint`
- **THEN** la corrida sale con exit 0 sin violaciones
- **AND** `src/cli/commands/memory.js` y `test/cli-memory.test.js` no contienen directivas `eslint-disable`
