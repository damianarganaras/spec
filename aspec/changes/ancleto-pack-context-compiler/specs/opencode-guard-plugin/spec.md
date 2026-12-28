# Delta: opencode-guard-plugin

## REMOVED Requirements

### Requirement: Plugin piloto opt-in de OpenCode sin activación por defecto

## ADDED Requirements

### Requirement: Plugin de guard OpenCode always-on cableado por install/upgrade/check

El plugin de Capa 2 (`plugins/opencode/ancleto-guard.js`) SHALL activarse always-on para el host
OpenCode: la configuración OpenCode del repositorio SHALL referenciarlo en `plugins`, y
`ancleto install`/`ancleto upgrade` del host `opencode` SHALL materializarlo en `.opencode/plugins/`
de forma idempotente y registrarlo en el manifiesto de assets instalados. `ancleto check` SHALL
detectar su ausencia o drift de contenido. El hook `tool.execute.before` SHALL evaluar los 5 guards
deterministas con 0 turnos LLM, con error estructurado cuando bloquea y fail-open cuando el CLI no
está disponible. Otros hosts NO SHALL recibir el plugin.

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

#### Scenario: Bloqueo con error estructurado y sin turnos LLM

- **WHEN** el hook intercepta un comando `bash`/`shell` que bloquea una de las 5 reglas
- **THEN** lanza un error estructurado con las reglas bloqueantes y el comando evaluado
- **AND** la evaluación determinista no invoca al modelo (0 turnos LLM) y se mantiene dentro del presupuesto objetivo de <50 ms por comando

#### Scenario: Otros hosts no reciben el plugin

- **WHEN** se ejecuta `ancleto install` o `ancleto upgrade` para un host distinto de `opencode`
- **THEN** no se materializa ni se referencia el plugin OpenCode

## MODIFIED Requirements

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
