# Spec: guard

## Requirements

### Requirement: Arquitectura determinista de ancleto guard con cero dependencias

La lógica pura de evaluación de `ancleto guard` SHALL vivir en `src/core/guard.js`, sin dependencias
externas de runtime ni acceso a I/O, de modo que cada regla sea unit-testable de forma determinista.
El comando CLI SHALL vivir en `src/cli/commands/guard.js`, reutilizar `flagValue` de
`src/cli/lib/flags.js` y conectarse al dispatch de `src/cli/index.js` sin duplicar handlers en el
entrypoint. El subsistema de guard NO SHALL agregar dependencias de runtime a `package.json` ni
directivas `eslint-disable`.

#### Scenario: La lógica de reglas es pura y sin dependencias externas

- **WHEN** se inspecciona `src/core/guard.js`
- **THEN** no importa paquetes externos ni realiza I/O
- **AND** la evaluación de cada regla es una función determinista sobre sus entradas

#### Scenario: El CLI delega en el módulo extraído

- **WHEN** se ejecuta `ancleto guard`
- **THEN** el dispatch de `src/cli/index.js` delega en `src/cli/commands/guard.js`
- **AND** el comando reutiliza `flagValue` de `src/cli/lib/flags.js`
- **AND** no duplica la lógica de evaluación en `src/cli/index.js`

### Requirement: Regla de validaciones declarativas sin bypass silencioso

`ancleto guard` SHALL verificar que el proyecto declare sus validaciones en `PRODUCT.md` →
`## Project Commands`, conforme a la política de `templates/AGENTS.md` (bloque `LOCKED:
validation-commands`), y SHALL reportar si los checks configurados existen y se ejecutan. Un check
configurado ausente o un bypass no declarado SHALL reportarse con motivo explícito y bloquear.
Cuando el proyecto no declare un comando, el hallazgo SHALL registrar la omisión; NO SHALL inventar
comandos ni asumir un runner, linter, formatter o typechecker.

#### Scenario: Proyecto con checks declarados en verde

- **WHEN** el proyecto declara sus comandos de validación en `PRODUCT.md` → `## Project Commands` y los checks configurados existen
- **THEN** `ancleto guard` reporta la validación declarativa como satisfecha
- **AND** no inventa ni exige comandos no declarados

#### Scenario: Check faltante o bypass silencioso bloquea

- **WHEN** un check configurado está ausente o se intenta saltar una validación sin declararlo
- **THEN** `ancleto guard` reporta el hallazgo con motivo explícito
- **AND** la regla se clasifica como bloqueante

#### Scenario: Validación no declarada se registra, no se inventa

- **WHEN** el proyecto no declara comandos de validación
- **THEN** `ancleto guard` reporta la omisión de forma explícita
- **AND** no asume ni agrega un runner, linter, formatter o typechecker

### Requirement: Regla de commit acotado, no-push y ramas protegidas

`ancleto guard` SHALL evaluar las operaciones de git y el file-set permitido del change: SHALL
detectar y bloquear intentos de `git push`, commits sobre ramas protegidas `main` o `master` y
cambios o commits con archivos fuera del conjunto permitido. La evaluación SHALL ser determinista
sobre la entrada recibida y NO SHALL ejecutar `git push`, commits ni escrituras.

#### Scenario: Intento de push bloquea

- **WHEN** la entrada evaluada representa un `git push`
- **THEN** `ancleto guard` reporta el hallazgo de la regla y lo clasifica como bloqueante
- **AND** no ejecuta el push ni altera el repositorio

#### Scenario: Commit sobre rama protegida bloquea

- **WHEN** la entrada evaluada representa un commit estando en la rama `main` o `master`
- **THEN** `ancleto guard` reporta el hallazgo y lo clasifica como bloqueante

#### Scenario: Archivos fuera del alcance bloquean

- **WHEN** la entrada evaluada incluye archivos fuera del file-set permitido
- **THEN** `ancleto guard` reporta los archivos fuera de alcance como hallazgo bloqueante

#### Scenario: Rama de feature con archivos en alcance pasa

- **WHEN** la entrada evaluada es un commit en una rama distinta de `main`/`master` con archivos dentro del alcance permitido
- **THEN** la regla se clasifica como satisfecha

### Requirement: Regla de comandos destructivos y no-delete

`ancleto guard` SHALL detectar y bloquear comandos destructivos (`rm -rf`, `git reset --hard`,
`git clean -fd`) y el borrado de specs o archivos protegidos. La regla SHALL clasificar la entrada
de forma determinista y NO SHALL ejecutar los comandos detectados ni borrar archivos.

#### Scenario: Comandos destructivos bloquean

- **WHEN** la entrada contiene `rm -rf`, `git reset --hard` o `git clean -fd`
- **THEN** `ancleto guard` reporta el hallazgo y lo clasifica como bloqueante
- **AND** no ejecuta el comando detectado

#### Scenario: Borrado de archivos protegidos bloquea

- **WHEN** la entrada representa el borrado de una spec canónica o de un archivo protegido
- **THEN** `ancleto guard` reporta el hallazgo y lo clasifica como bloqueante

#### Scenario: Comando no destructivo pasa

- **WHEN** la entrada contiene un comando no destructivo sobre un archivo no protegido
- **THEN** la regla se clasifica como satisfecha

### Requirement: Regla de idioma de artifacts y keywords canónicos

`ancleto guard` SHALL validar la consistencia de idioma y la presencia de keywords canónicos en los
artifacts SDD (`proposal.md`, `design.md`, `tasks.md`, specs y deltas). Los keywords estructurales
literales en inglés (`### Requirement:`, `#### Scenario:`, `SHALL`, `WHEN`/`THEN`/`AND`,
`ADDED/MODIFIED/REMOVED/RENAMED Requirements`) SHALL permanecer sin traducir; un keyword ausente o
traducido o un heading no canónico SHALL reportarse y bloquear.

#### Scenario: Artifact con keywords canónicos pasa

- **WHEN** un artifact SDD usa los keywords literales en inglés y respeta el idioma configurado para el contenido
- **THEN** la regla se clasifica como satisfecha

#### Scenario: Keyword traducido o ausente bloquea

- **WHEN** un artifact SDD usa sinónimos traducidos de `Requirement`, `Scenario`, `WHEN`, `THEN` o `SHALL`, o le falta un keyword requerido
- **THEN** `ancleto guard` reporta el hallazgo con el archivo afectado
- **AND** la regla se clasifica como bloqueante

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

### Requirement: Tests, manifiesto affected-tests y linter de ancleto guard

La evaluación de las reglas SHALL cubrirse con una suite unitaria en `test/guard.test.js` y el
contrato CLI con una suite en `test/cli-guard.test.js` que reutilice los helpers `run` y `withDir`
de `test/support/cli.js` mediante import por ruta relativa. `test/affected-tests.json` SHALL mapear
los cambios en `src/core/guard.js`, `src/cli/commands/guard.js` y `src/cli/index.js` hacia las
suites de guard conservando el esquema
`{ "version": 1, "always": [], "couplings": [ { "trigger": [...], "tests": [...], "reason": "..." } ] }`.
Las suites y módulos nuevos NO SHALL contener directivas `eslint-disable`.

#### Scenario: La suite unitaria cubre pass y block por regla

- **WHEN** se ejecuta `node --test test/guard.test.js`
- **THEN** cada una de las cinco reglas tiene cobertura de caso satisfactorio y caso bloqueante

#### Scenario: La suite CLI cubre el contrato observable

- **WHEN** se ejecuta `node --test test/cli-guard.test.js`
- **THEN** cubre `--json`, exit code determinista y `--help` sin escrituras usando `test/support/cli.js`

#### Scenario: El manifiesto selecciona las suites de guard

- **WHEN** el planificador de tests recibe como semilla `src/core/guard.js`, `src/cli/commands/guard.js` o `src/cli/index.js`
- **THEN** el plan incluye `test/guard.test.js` y `test/cli-guard.test.js`

#### Scenario: El linter no encuentra directivas de supresión

- **WHEN** se ejecuta `npm run lint`
- **THEN** sale con exit 0 sin violaciones
- **AND** los módulos y tests de guard no contienen directivas `eslint-disable`

### Requirement: Clasificación de operación de cierre por ejecutable real

`isClosingOperation` en `src/core/guard.js` SHALL clasificar una operación como de cierre/release
sólo a partir del comando ejecutable real de cada segmento y NO SHALL hacerlo por texto contenido en
argumentos o mensajes. Un segmento SHALL clasificarse como cierre únicamente cuando el ejecutable
real sea `ancleto` (subcomando `archive` o `state transition archive`), `npm` (subcomando `publish`)
o `git` (subcomando real `push`), respetando el parseo quote-aware existente y los valores de
opciones globales de git (`-C`, `-c`, `--git-dir`, `--work-tree`, `--namespace`, `--config-env`).
Los comandos cuyo ejecutable no sea `ancleto`, `npm` o `git` (por ejemplo `orca orchestration send
... --body '... ancleto archive ...'`) NO SHALL clasificarse como cierre aunque sus argumentos
contengan palabras como `archive`, `push` o `publish`. Los mensajes de commit y tag de git (`git
commit -m`, `git tag -m`) NO SHALL clasificarse como cierre. El envoltorio de shell con `-c` (`sh
-c`, `bash -c`) SHALL desenvolver su payload y evaluarlo recursivamente para conservar la detección
de comandos de cierre reales. El parámetro `action` explícito (`push`, `publish`, `archive`) SHALL
conservar su comportamiento. La evaluación de frescura del seed SHALL usar esta clasificación, de
modo que un comando no-`ancleto`/`npm`/`git` con texto de archivo en su mensaje NO SHALL bloquear el
gate cuando el seed esté `STALE` con `impact: material` o `MISSING`.

#### Scenario: Comando orca con texto de archivo no es operación de cierre

- **WHEN** se evalúa `isClosingOperation` con `orca orchestration send --body 'no ejecutar ancleto archive todavía'`
- **THEN** el resultado es `false`
- **AND** un comando `echo "npm publish"` o un `orca ... --body 'git push'` también devuelven `false`

#### Scenario: Operaciones de cierre reales siguen clasificándose

- **WHEN** se evalúa `isClosingOperation` con `git push`, `npm publish`, `ancleto archive slug` o `ancleto state transition archive --change x`
- **THEN** el resultado es `true`
- **AND** `git commit -m "ancleto archive"`, `git tag -m "npm publish" v1` y `ancleto state next` devuelven `false`

#### Scenario: Envoltorio `sh -c` conserva la detección

- **WHEN** se evalúa `isClosingOperation` con `sh -c "git push"`
- **THEN** el resultado es `true`

#### Scenario: Gate de seed no bloquea un comando orca con seed stale material

- **WHEN** el seed está `STALE` con `impact: material` o `MISSING` y se evalúa `ancleto guard` con el comando `orca orchestration send --body '... ancleto archive ...'`
- **THEN** la regla de frescura NO SHALL bloquear y el exit code es `0` si las demás reglas pasan
- **AND** el hallazgo reporta el estado y el impacto como no bloqueante sin regenerar el seed
