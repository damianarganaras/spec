# Delta: telemetry

## ADDED Requirements

### Requirement: Comando ancleto telemetry determinista y lectura segura de la base opencode

El CLI SHALL exponer el comando `ancleto telemetry [--since <N>d] [--db <path>] [--prune-days <N>] [--json] [--help]`,
con `src/core/telemetry.js` como dueño de la resolución de ruta, copia segura, detección de esquema,
agregación, minería de memoria y bloque CASD, y `src/cli/commands/telemetry.js` como capa de flags,
impresión y códigos de salida. El núcleo NO SHALL importar `node:child_process` ni levantar
subprocesos.

La ruta por defecto de la base OpenCode SHALL ser `ANCLETO_OPENCODE_DB` o
`~/.local/share/opencode/opencode.db`; `--db <path>` SHALL sobrescribirla explícitamente. En ambos
casos el comando NO SHALL abrir la base original: SHALL copiar el archivo principal y, si existen,
los acompañantes `<db>-wal` y `<db>-shm` a un directorio temporal propio, abrir la copia con
`node:sqlite` en modo `readOnly: true` y `PRAGMA query_only = ON`, y eliminar el directorio
temporal siempre, incluso ante error. Si la base no existe, el comando SHALL fallar cerrado con
exit `1` y mensaje claro; con `--json` SHALL emitir `{ "ok": false, "error": { "code": "...", "message": "..." } }`.

El comando SHALL detectar las tablas disponibles en `sqlite_master`: esquema v2
(`session_v2`, `session_message`, `session_part`) o legacy (`session`, `message`, `part`), y SHALL
validar las columnas requeridas antes de consultar. Si faltan tablas o columnas requeridas, SHALL
fallar cerrado con exit `1` y error explícito, sin asumir columnas ni devolver métricas parciales.
Flags inválidos (`--since` que no cumple `<N>d` con N entero positivo, `--prune-days` no entero
positivo, opciones desconocidas) SHALL reportar uso y salir con exit `2`; `--help` SHALL imprimir
la ayuda y salir `0`.

#### Scenario: Copia temporal con WAL y limpieza garantizada

- **WHEN** se ejecuta `ancleto telemetry --db <fixture> --json` sobre una base fixture con `-wal` y `-shm` presentes
- **THEN** el comando opera sobre una copia en un directorio temporal propio y nunca abre el archivo original
- **AND** el archivo original y sus acompañantes conservan bytes y estado sin cambios
- **AND** al terminar el directorio temporal no existe, tanto en éxito como en error

#### Scenario: `--db` con fixture usa el mismo camino de copia

- **WHEN** se ejecuta `ancleto telemetry --db <otro-path> --json`
- **THEN** la base indicada se copia al temporal propio y se abre sólo la copia en modo read-only con `query_only`

#### Scenario: Base ausente falla cerrado

- **WHEN** se ejecuta `ancleto telemetry --db <ruta-inexistente> --json`
- **THEN** el comando sale con exit `1`
- **AND** la salida JSON contiene `ok: false` y un error con código y mensaje claros
- **AND** no se crea ningún temporal residual

#### Scenario: Esquema no soportado o columnas faltantes fallan cerrado

- **WHEN** la copia no contiene ninguna tríada completa de tablas v2 o legacy, o falta una columna requerida
- **THEN** el comando sale con exit `1` con un error explícito que nombra el problema
- **AND** no imprime métricas parciales

#### Scenario: Uso inválido y ayuda

- **WHEN** se ejecuta `ancleto telemetry --since 90` o `--prune-days 0`
- **THEN** el comando reporta uso y sale con exit `2`
- **AND** `ancleto telemetry --help` imprime el uso y sale con exit `0`

### Requirement: Métricas agregadas por proyecto y change

`ancleto telemetry` SHALL agregar sobre la ventana `--since <N>d` (default `90d`, sesiones con
`time_created` dentro de la ventana) las métricas: sesiones root y hijas (según `parent_id`
nulo/no nulo), turnos assistant, tool calls, tokens `input`, `cacheRead`, `output` y `reasoning`,
costo en USD, duración p50/p90 y tasa de cache hit. La tasa de cache hit SHALL definirse como
`cacheRead / (input + cacheRead)` (0 si el denominador es 0) y la duración por sesión como
`time_updated - time_created` (mínimo 0) sobre sesiones con al menos un turno assistant, con
percentiles por rango más cercano.

Las métricas SHALL agruparse por proyecto usando el `directory` de la sesión normalizado a
separadores `/`, y por change cuando el título de la sesión contiene un slug de change conocido
del proyecto (match más largo); las sesiones no atribuibles SHALL reportarse en la sección de no
atribuibles sin restarse de los totales del proyecto. La salida `--json` SHALL ser parseable,
versionada (`schemaVersion: 1`) y determinista: mismos datos de entrada y mismo reloj producen la
misma salida con `projects`, `changes` y `models` en orden estable ascendente. La salida humana
sin `--json` SHALL presentar de forma legible los totales, el detalle por proyecto/change y la
sección de memoria.

#### Scenario: Mismo fixture en esquema legacy y v2 produce las mismas métricas

- **WHEN** se ejecutan los cálculos sobre un fixture legacy y un fixture v2 con los mismos datos equivalentes
- **THEN** los totales y agrupaciones coinciden campo a campo

#### Scenario: Agrupación por proyecto, change y sesiones hijas

- **WHEN** el fixture contiene una sesión root y una hija (`parent_id`) con el slug de un change en el título y otra sesión sin slug
- **THEN** los totales del proyecto cuentan ambas sesiones como root/hija con sus turnos, tool calls, tokens, costo y duración
- **AND** el change atribuido aparece en `changes` y la sesión sin slug se contabiliza en no atribuibles

#### Scenario: La ventana `--since` filtra sesiones antiguas

- **WHEN** el fixture contiene una sesión dentro de la ventana y otra anterior a `<now> - N días`
- **THEN** las métricas sólo incluyen la sesión dentro de la ventana

#### Scenario: Salida determinista y ordenada

- **WHEN** se ejecuta el mismo cálculo dos veces con los mismos datos y el mismo `now`
- **THEN** la salida JSON es idéntica y los arreglos `projects`, `changes` y `models` están ordenados de forma estable

### Requirement: Minería read-only de .ancleto/memory.db y reporte CASD comparable al baseline

`ancleto telemetry` SHALL minar `.ancleto/memory.db` relativo al directorio actual en modo
read-only (sin escribir ni migrar): si no existe o no contiene `memory_nodes`, SHALL reportar
`memory.status = "not-configured"` con conteos en 0 y sin fallar (exit `0`). Cuando existe, SHALL
reportar nodos activos y superseded totales y por tipo (`rule`/`decision`), y SHALL listar como
candidatos de poda las reglas activas con antigüedad mayor a `--prune-days` (default `30`) que no
tengan bloque `Refs:` propio y cuya `memory_key` no esté citada en el contenido de otro nodo
activo, ordenadas por `memory_key` y sin borrar nada.

El bloque `casd` SHALL preparar el loop offline con `casd.baselineComparable` usando las mismas
claves que `summarizeStats` de `scripts/eval-baseline.mjs` (`range`, `sessions`, `prompts`,
`steps`, `activeDays`, `tokens.input/output/reasoning/cacheRead/cacheWrite`, `cost`,
`tools.calls/succeeded/failed/unfinished`, `modelsCount`), con `null` en los campos que la base no
pueda derivar, y con `casd.reviewQueue` ordenado por costo descendente con desempate estable. El
comando NO SHALL escribir archivos del repositorio, ni consultar red, ni invocar un LLM.

#### Scenario: Sin `.ancleto/memory.db` la sección queda vacía sin fallar

- **WHEN** se ejecuta `ancleto telemetry --json` en un directorio sin `.ancleto/memory.db`
- **THEN** el comando sale con exit `0`
- **AND** `memory.status` es `"not-configured"` con conteos en 0 y `pruneCandidates` vacío

#### Scenario: Minería de memoria con candidatos de poda

- **WHEN** `.ancleto/memory.db` contiene reglas activas antiguas sin citas, reglas citadas, decisiones y nodos superseded
- **THEN** los conteos separan activos/superseded y `rule`/`decision`
- **AND** `pruneCandidates` sólo incluye reglas activas sin citas propias ni citadas por otro nodo activo y más antiguas que `--prune-days`
- **AND** la base de memoria permanece sin cambios

#### Scenario: CASD exponen claves comparables al baseline

- **WHEN** se inspecciona el bloque `casd` de `ancleto telemetry --json`
- **THEN** `casd.baselineComparable` contiene las mismas claves que `summarizeStats` de `scripts/eval-baseline.mjs`, usando `null` donde no hay dato
- **AND** `casd.reviewQueue` está ordenado de forma determinista por `costUsd` descendente y desempate estable
- **AND** el comando no escribe archivos ni modifica `opencode.db` o `.ancleto/memory.db`
