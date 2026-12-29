# Delta: context-pack

## ADDED Requirements

### Requirement: Sección STATE con el estado de la máquina de estados del change

`ancleto pack` SHALL incluir en la sección `STATE` el estado de la máquina de estados del change
activo (o del change indicado por `--change`) leyendo `aspec/changes/<slug>/.state.json` mediante
import directo de `src/core/state.js`, sin spawnear el CLI ni invocar turnos LLM. `STATE` SHALL
mostrar de forma determinista el estado actual, los gates pendientes y la próxima acción sugerida.
Cuando `.state.json` no existe, SHALL declarar explícitamente el estado inicial `proposed` sin crear
ni escribir el archivo. La sección SHALL conservar la estabilidad byte a byte y NO SHALL incluir
timestamps ni rutas absolutas.

#### Scenario: `STATE` muestra estado, gates pendientes y próxima acción

- **WHEN** el change tiene `.state.json` y se ejecuta `ancleto pack --topic "<tema>" --change <slug>`
- **THEN** la sección `STATE` incluye el estado actual del change, sus gates pendientes y la próxima acción sugerida
- **AND** `--json` expone esa información en la sección correspondiente

#### Scenario: Dos ejecuciones son byte-idénticas con estado

- **WHEN** se ejecuta `ancleto pack --topic "<tema>"` dos veces sobre el mismo estado del repositorio y del change
- **THEN** las dos salidas son byte-idénticas
- **AND** la sección `STATE` no contiene timestamps ni rutas absolutas

#### Scenario: Sin `.state.json` no rompe ni crea el archivo

- **WHEN** el change no tiene `.state.json` y se ejecuta `ancleto pack --topic "<tema>" --change <slug>`
- **THEN** la sección `STATE` declara explícitamente el estado inicial `proposed`
- **AND** `.state.json` no se crea
