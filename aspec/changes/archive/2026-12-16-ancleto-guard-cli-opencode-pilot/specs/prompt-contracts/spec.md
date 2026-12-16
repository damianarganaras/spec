# Spec delta: ancleto-guard-cli-opencode-pilot — prompt-contracts

## ADDED Requirements

### Requirement: Reglas de prosa con respaldo determinista en ancleto guard

Las reglas operativas expresadas en prosa que la auditoría acordó convertir en checks deterministas
—validaciones declarativas sin bypass silencioso, commit acotado/no-push/ramas protegidas/file-set,
comandos destructivos/no-delete, idioma de artifacts/keywords y frescura del seed— SHALL tener un
respaldo determinista ejecutable en `ancleto guard` (Capa 1), sin cambiar los contratos de prompt
que las originan ni duplicar sus reglas en las superficies de prompt.

#### Scenario: Cada regla de prosa tiene su check determinista

- **WHEN** se revisan las cinco reglas acordadas en auditoría
- **THEN** cada una tiene una regla determinista correspondiente en `ancleto guard`
- **AND** cada regla está cubierta por tests de caso satisfactorio y bloqueante

#### Scenario: La prosa sigue siendo la intención y guard el respaldo ejecutable

- **WHEN** se revisan `AGENTS.md`, `templates/AGENTS.md` y los prompts de agentes/skills
- **THEN** las reglas de prosa conservan su contrato sin duplicar la lógica de evaluación
- **AND** `ancleto guard` no muta prompts ni definiciones de tools para aplicar las reglas
