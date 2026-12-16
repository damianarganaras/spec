# Spec delta: ancleto-guard-cli-opencode-pilot — opencode-guard-plugin

## ADDED Requirements

### Requirement: Plugin piloto opt-in de OpenCode sin activación por defecto

El piloto de Capa 2 SHALL distribuirse como un plugin/shim opt-in minimalista de OpenCode bajo
`plugins/`, documentado e instalable o referenciable de forma explícita. El piloto NO SHALL activarse
por defecto en proyectos nuevos ni existentes, ni alterar el resultado de `install`/`upgrade` cuando
el usuario no optó explícitamente por él.

#### Scenario: Un proyecto sin opt-in no activa el piloto

- **WHEN** se ejecuta `ancleto install` o `ancleto upgrade` sin opt-in explícito al piloto de OpenCode
- **THEN** el plugin/shim no se activa
- **AND** los archivos y la salida del flujo estándar no cambian por el piloto

#### Scenario: El piloto está disponible para referencia explícita

- **WHEN** un usuario decide adoptar el piloto
- **THEN** existe el plugin/shim bajo `plugins/`
- **AND** la documentación indica cómo referenciarlo o instalarlo explícitamente y cómo desactivarlo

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

`README.md` SHALL documentar el uso de `ancleto guard` (propósito, reglas, `--json`, exit codes y
`--help`) y el piloto opt-in de OpenCode (qué hace, cómo referenciarlo o instalarlo explícitamente,
su carácter no invasivo y cómo desactivarlo). `aspec/backlog.md` SHALL registrar el cierre de Ola 2
completa al archivar este change.

#### Scenario: README documenta `ancleto guard` y el piloto opt-in

- **WHEN** se revisa `README.md`
- **THEN** incluye la referencia de comandos de `ancleto guard` con `--json` y exit codes
- **AND** documenta el piloto opt-in de OpenCode como explícito y no invasivo

#### Scenario: Backlog marca Ola 2 completa al cierre

- **WHEN** se archiva este change
- **THEN** `aspec/backlog.md` registra Ola 2 Bloque 2 y declara Ola 2 completa
- **AND** anota las validaciones y pendientes de push/PR/release sin ejecutarlos
