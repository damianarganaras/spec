# Delta: risk-scorer

## ADDED Requirements

### Requirement: Scorer de riesgo determinista en src/core/risk-scorer.js

`src/core/risk-scorer.js` SHALL exponer una función pura determinista de scoring de riesgo con cero
dependencias de runtime, sin red ni invocación de procesos, que clasifique un conjunto de rutas
relativas del repositorio en `low`, `medium` o `high` y devuelva `risk`, `recommendedPath`
(`fast-lane` o `spec-required`) y `signals`. Sólo las rutas de la allowlist documental —`README.md`,
`CHANGELOG.md`, `CONTRIBUTING.md`, `docs/**/*.md` y `aspec/backlog.md`— con al menos una ruta
cambiada SHALL clasificarse `low` con `recommendedPath: 'fast-lane'`. Cualquier ruta bajo `src/**`,
`agents/**`, `skills/**`, `commands/**`, `templates/**`, `plugins/**`, `scripts/**`,
`aspec/specs/**`, `aspec/changes/**`, `.github/**`, `package.json`, `package-lock.json` o con
extensión de código o configuración (`.js`, `.mjs`, `.cjs`, `.ts`, `.json`, `.yml`, `.yaml`, `.sh`,
`.ps1`) fuera de la allowlist documental SHALL emitir señal `high` y `recommendedPath:
'spec-required'`. Los cambios en `test/**`, las rutas desconocidas, la lista vacía de rutas y las
entradas ambiguas SHALL emitir al menos una señal `medium` y `recommendedPath: 'spec-required'`
(fail-closed). `risk` SHALL ser `high` si existe al menos una señal `high`, `medium` si no hay
señales `high` y existe al menos una `medium`, y `low` sólo si hay al menos una ruta y todas sus
señales son `low`. La misma entrada SHALL producir siempre la misma salida y el mismo orden de
señales. El scorer NO SHALL clasificar riesgos de comportamiento, API o persistencia como
`fast-lane`.

#### Scenario: Cambio puro de docs en allowlist es low

- **WHEN** se evalúan rutas como `README.md`, `docs/guia.md` o `aspec/backlog.md`
- **THEN** `risk` es `low`, `recommendedPath` es `'fast-lane'` y todas las señales son `low`

#### Scenario: Cambio en src o prompts es high

- **WHEN** se evalúan rutas bajo `src/**`, `agents/**`, `skills/**`, `aspec/specs/**` o `package.json`
- **THEN** `risk` es `high` y `recommendedPath` es `'spec-required'`

#### Scenario: Cambio en test o ruta desconocida es medium

- **WHEN** se evalúan rutas bajo `test/**` o una ruta no clasificada
- **THEN** `risk` es `medium` y `recommendedPath` es `'spec-required'`

#### Scenario: Sin rutas o entrada vacía es fail-closed spec-required

- **WHEN** se evalúa una lista de rutas vacía
- **THEN** `risk` no es `low` y `recommendedPath` es `'spec-required'`

#### Scenario: Determinismo y orden estable de señales

- **WHEN** se evalúa dos veces la misma lista de rutas en distinto orden de entrada
- **THEN** la salida y el orden de señales son idénticos

### Requirement: CLI ancleto risk y colapso determinista de Path B docs/typo

`ancleto risk [--files <csv>] [--base <ref>] [--json] [--help|-h]` SHALL exponer el scorer de forma
determinista y read-only: con `--files` SHALL evaluar exactamente esas rutas repo-relative con
separador `/`; sin `--files` SHALL obtener las rutas cambiadas mediante git (`--base` o el diff de
trabajo/HEAD) y un fallo de git SHALL devolver exit code `2` con `ok: false` y escalamiento
fail-closed a `spec-required`. El comando SHALL emitir JSON parseable con `ok`, `risk`,
`recommendedPath`, `paths` y `signals`, con exit code `0` también cuando el riesgo sea `medium` o
`high`, y exit code `2` para uso o entrada inválida; `--help`/`-h` SHALL salir con `0` sin escribir.
En Path B, cuando `recommendedPath` sea `'fast-lane'`, el orquestador SHALL colapsar el flujo
docs/typo a `ancleto pack` + `npm run lint` + commit; cuando `recommendedPath` sea
`'spec-required'` o el comando falle, SHALL escalar automáticamente a Path A (`spec-required`) sin
editar código ni omitir la spec. El comando NO SHALL escribir archivos.

#### Scenario: Path B docs/typo con riesgo bajo colapsa a pack, lint y commit

- **WHEN** `ancleto risk --json` devuelve `recommendedPath: 'fast-lane'`
- **THEN** el flujo Path B se colapsa a `ancleto pack` + `npm run lint` + commit
- **AND** no se abren artifacts aspec

#### Scenario: Riesgo detectado escala automáticamente a spec-required

- **WHEN** `ancleto risk --json` devuelve `recommendedPath: 'spec-required'`
- **THEN** el orquestador escala automáticamente a Path A (`spec-required`)
- **AND** reporta las señales que dispararon el escalamiento

#### Scenario: Fallo de git falla cerrado y escala

- **WHEN** se ejecuta `ancleto risk --json` sin `--files` en un entorno donde git falla o no está disponible
- **THEN** el comando termina con exit code `2` y `ok: false`
- **AND** el orquestador trata el fallo como `spec-required`

#### Scenario: Salida JSON y códigos de salida del contrato

- **WHEN** se ejecuta `ancleto risk --files README.md --json` y con `--files src/core/state.js --json`
- **THEN** la salida es JSON parseable con `ok`, `risk`, `recommendedPath`, `paths` y `signals`
- **AND** ambos terminan con exit code `0`

#### Scenario: Ayuda sin escrituras

- **WHEN** se ejecuta `ancleto risk --help` o `ancleto risk -h`
- **THEN** imprime el uso por STDOUT, sale con `0` y no modifica archivos
