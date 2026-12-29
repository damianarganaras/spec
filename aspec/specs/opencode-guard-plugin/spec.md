# Spec: opencode-guard-plugin

## Requirements

### Requirement: Delegación en ancleto guard sin mutar prompts ni tools

El shim SHALL delegar la evaluación determinista en `ancleto guard` (Capa 1) y NO SHALL duplicar las
reglas. El shim SHALL ser no invasivo: NO SHALL mutar el system prompt ni las definiciones de tools
de OpenCode, preservando el ~95% de prompt cache hit rate observado en OpenCode. La ausencia o el
fallo del shim NO SHALL corromper la sesión ni impedir el uso normal de OpenCode.

#### Scenario: El shim delega en la Capa 1

- **WHEN** el shim intercepta una evaluación sujeta a guard
- **THEN** invoca `ancleto guard` y propaga su resultado y exit code
- **AND** no reimplementa las cinco reglas

#### Scenario: El shim no altera prompt ni definiciones de tools

- **WHEN** se inspecciona el shim y su documentación
- **THEN** no reescribe el system prompt ni las definiciones de tools de OpenCode
- **AND** documenta explícitamente la preservación del prompt cache hit rate

#### Scenario: Fallo del shim es no destructivo

- **WHEN** el shim no está disponible o `ancleto guard` falla al invocarse
- **THEN** la sesión de OpenCode sigue operativa
- **AND** el fallo se reporta sin mutar archivos del proyecto

### Requirement: Documentación e instalación explícita del piloto

`README.md`, `README.es.md` y `plugins/opencode/README.md` SHALL documentar el uso de `ancleto guard`
(propósito, reglas, `--json`, exit codes y `--help`) y el plugin OpenCode always-on: qué hace, cómo
lo cablea la configuración del repo y lo materializa `install`/`upgrade`, su carácter no invasivo
(sin mutar prompt ni definiciones de tools, preservando el prompt cache hit rate) y cómo desactivarlo
(`options.enabled: false` o quitando el plugin). `package.json` SHALL publicar `plugins/` en `files`.

#### Scenario: README documenta `ancleto guard` y el plugin always-on

- **WHEN** se revisa `README.md`
- **THEN** incluye la referencia de comandos de `ancleto guard` con `--json` y exit codes
- **AND** documenta el plugin OpenCode como always-on y no invasivo, sin describirlo como opt-in manual

#### Scenario: README documenta la desactivación del plugin

- **WHEN** se revisa la documentación del plugin
- **THEN** indica cómo desactivarlo mediante `options.enabled: false` o quitando la referencia

### Requirement: Plugin de guard OpenCode always-on cableado por install/upgrade/check

El plugin de Capa 2 (`plugins/opencode/ancleto-guard.js`) SHALL activarse always-on para el host
OpenCode: la configuración OpenCode del repositorio SHALL referenciarlo en `plugins`, y
`ancleto install`/`ancleto upgrade` del host `opencode` SHALL materializarlo en `.opencode/plugins/`
de forma idempotente y registrarlo en el manifiesto de assets instalados. `ancleto check` SHALL
detectar su ausencia o drift de contenido. El hook `tool.execute.before` SHALL evaluar los 5 guards
deterministas en 0 turnos LLM, sin acceso a red, con error estructurado cuando bloquea, fail-open
cuando el CLI no está disponible y overhead acotado que contabiliza el arranque del proceso Node en
la medición documentada. Otros hosts NO SHALL recibir el plugin.

#### Scenario: `install`/`upgrade` materializan el plugin para `opencode`

- **WHEN** se ejecuta `ancleto install` o `ancleto upgrade` para el host `opencode`
- **THEN** el plugin queda materializado en `.opencode/plugins/` y registrado en los assets instalados
- **AND** una segunda ejecución no modifica los bytes del archivo materializado

#### Scenario: La configuración del repositorio referencia el plugin

- **WHEN** se inspecciona `opencode.json` del repositorio
- **THEN** el plugin `./plugins/opencode` está declarado en `plugins`

#### Scenario: `check` reporta ausencia o drift del plugin

- **WHEN** el plugin materializado falta o difiere del asset del paquete y se ejecuta `ancleto check`
- **THEN** `check` reporta el drift del plugin en idioma del host

#### Scenario: Bloqueo con error estructurado, determinista y sin turnos LLM

- **WHEN** el hook intercepta un comando `bash`/`shell` que bloquea una de las 5 reglas
- **THEN** lanza un error estructurado con las reglas bloqueantes y el comando evaluado
- **AND** la evaluación determinista no invoca al modelo (0 turnos LLM) ni accede a red
- **AND** el overhead del hook es acotado y su medición real, incluyendo el arranque del proceso Node, queda documentada en `plugins/opencode/README.md`; cualquier valor en milisegundos se declara como objetivo medido, no como promesa de SHALL
- **AND** ante indisponibilidad o fallo del CLI el hook falla abierto y la sesión continúa

#### Scenario: Otros hosts no reciben el plugin

- **WHEN** se ejecuta `ancleto install` o `ancleto upgrade` para un host distinto de `opencode`
- **THEN** no se materializa ni se referencia el plugin OpenCode

### Requirement: Registro no invasivo de validaciones en el ledger y exposición de state next

El plugin OpenCode (`plugins/opencode/ancleto-guard.js`) SHALL mantener el hook `tool.execute.before`
delegando en `ancleto guard` (con la regla de frescura del seed acotada a release/archivo o
`--gate`) y SHALL agregar, sin volverse invasivo, un hook de finalización fail-open que: (a) cuando
el comando `bash`/`shell` ejecutado coincide con un comando de validación declarado en `PRODUCT.md`
→ `## Project Commands`, registra el resultado en el Validation Ledger; y (b) expone `ancleto state
next` cuando el host lo solicita. El plugin NO SHALL mutar el prefijo cacheado del system prompt, ni
las definiciones de prompts o tools, ni `opencode.json`; NO SHALL inyectar timestamps ni contenido
variable en el contexto cacheado; y NO SHALL requerir turnos LLM ni red. Cualquier error del hook de
finalización o del CLI SHALL ignorarse sin bloquear ni alterar el resultado del comando original.
`options.enabled === false` SHALL continuar desactivando todos los hooks del plugin.

#### Scenario: Hook after registra el resultado de un comando de validación declarado

- **WHEN** el host ejecuta un comando `bash`/`shell` que coincide con un comando declarado en `PRODUCT.md` → `## Project Commands`
- **THEN** el hook de finalización registra su resultado en el Validation Ledger sin invocar turnos LLM
- **AND** el comando original conserva su salida y exit code

#### Scenario: Fallo del registro o de `state next` no bloquea el comando

- **WHEN** el CLI no está disponible, devuelve salida inválida o el registro en el ledger falla
- **THEN** el hook de finalización falla abierto con un aviso opcional
- **AND** el comando original no se bloquea ni cambia su resultado

#### Scenario: El plugin no muta el prefijo cacheado del system prompt

- **WHEN** se inspeccionan las definiciones y hooks expuestos por el plugin en `setup` y `server`
- **THEN** el plugin no modifica prompts, definiciones de tools ni `opencode.json`
- **AND** no inyecta texto dinámico (estado, timestamps o salida de validaciones) en el system prompt
- **AND** `options.enabled === false` no registra ningún hook

#### Scenario: `state next` se expone sin turnos LLM

- **WHEN** el host consulta la próxima acción a través del soporte no invasivo del plugin
- **THEN** la respuesta proviene de `ancleto state next` determinista sin invocar al modelo ni acceder a red
