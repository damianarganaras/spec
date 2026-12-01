## MODIFIED Requirements

### Requirement: Perfil test instalable

The system SHALL tratar el perfil `test` como alias retrocompatible en deprecación, delegando la metodología de automatización en la skill `cleto-test` y documentando su eliminación futura.

#### Scenario: Init con perfil test (deprecado)

- **WHEN** se ejecuta `ancleto init --profile test`
- **THEN** se persiste `profile: test` en `.ancletorc` y se conserva el overlay actual para no romper proyectos existentes
- **AND** se emite una advertencia que indica que el perfil está deprecado a favor de la skill `cleto-test`
- **AND** un `init` sin `--profile` instala exactamente los activos generales actuales

#### Scenario: Uso de la skill sin perfil

- **WHEN** un proyecto con `profile: general` invoca la skill `cleto-test`
- **THEN** obtiene las fases de planificación, generación, reparación y cobertura sin cambiar de perfil

### Requirement: Ruteo del orchestrator por tipo de cambio

The system SHALL derivar el trabajo de automatización a la skill `cleto-test`, manteniendo el perfil `test` como ruta deprecada mientras exista.

#### Scenario: Cambio test-only

- **WHEN** el orchestrator recibe un cambio test-only
- **THEN** delega en la skill `cleto-test` la planificación, generación, reparación y cobertura según la herramienta detectada

#### Scenario: Cambio mixto

- **WHEN** el orchestrator recibe un cambio mixto
- **THEN** sigue el SDD general y usa la skill `cleto-test` para la etapa de test cuando sea viable
