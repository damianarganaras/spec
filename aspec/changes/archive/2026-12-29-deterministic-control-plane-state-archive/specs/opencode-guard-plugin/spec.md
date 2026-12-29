# Delta: opencode-guard-plugin

## ADDED Requirements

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
