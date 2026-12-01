# Spec: test-automation

## Requirements

### Requirement: Política tool-agnostic de planificación de tests

The system SHALL planear tareas de test E2E en `tasks.md` cuando exista una herramienta de test declarada, el change afecte comportamiento web visible y la aplicación sea arrancable; en caso contrario SHALL registrar el motivo de no viabilidad sin inventar tests.

#### Scenario: Change viable con herramienta disponible

- **WHEN** un change toca comportamiento web visible y hay una herramienta de test declarada (por ejemplo Playwright habilitado)
- **THEN** `tasks.md` incluye tareas de test E2E generadas o validadas con esa herramienta

#### Scenario: Change no viable

- **WHEN** no hay herramienta de test declarada o la aplicación no es arrancable
- **THEN** `tasks.md` registra `E2E no viable: <motivo>` y no se crean tareas de test ejecutables

### Requirement: Skill `cleto-test` tool-agnostic

The system SHALL distribuir una skill `cleto-test` que planee, genere, repare y reporte cobertura de tests usando la herramienta de testeo declarada por el proyecto, sin asumir un framework específico.

#### Scenario: Detección de herramienta

- **WHEN** la skill se invoca en un proyecto
- **THEN** detecta la herramienta de test desde `.ancletorc`, `PRODUCT.md ## Project Commands`, `package.json` o archivos de configuración
- **AND** usa Playwright cuando es la herramienta disponible, o la herramienta detectada en su lugar

#### Scenario: Proyecto sin herramienta de test

- **WHEN** la skill se invoca y el proyecto no declara ninguna herramienta de testeo
- **THEN** entrega sólo planificación y análisis de cobertura
- **AND** reporta que la generación y ejecución no son viables, sin inventar comandos

### Requirement: Fases de la skill `cleto-test`

The system SHALL exponer las fases planning, generation, healing y coverage, con las mismas responsabilidades del perfil de test automación sin reemplazar a los agentes base.

#### Scenario: Planificación

- **WHEN** se ejecuta la fase `plan`
- **THEN** define el objetivo de cobertura a partir de los artifacts aprobados y registra las tareas de test sin escribir código de test

#### Scenario: Generación

- **WHEN** se ejecuta la fase `generate` con un plan aprobado
- **THEN** genera un test por ítem del plan siguiendo los patrones existentes del repositorio
- **AND** reporta como gap los ítems no automatizables, sin omitirlos en silencio

#### Scenario: Reparación

- **WHEN** se ejecuta la fase `heal` sobre un test fallido
- **THEN** reproduce la falla primero y distingue bug de producto, test obsoleto o problema de entorno antes de corregir

#### Scenario: Cobertura

- **WHEN** se ejecuta la fase `coverage`
- **THEN** reporta qué requirements carecen de automatización y qué tests no tienen requirement de respaldo, sin escribir tests nuevos

### Requirement: Uso del MCP de Playwright cuando está disponible

The system SHALL usar el MCP de Playwright para inspeccionar y manejar la aplicación cuando la capacidad esté habilitada, aportando evidencia real a la generación y reparación de tests.

#### Scenario: Navegador disponible

- **WHEN** la skill genera o repara un test y el MCP de Playwright está habilitado
- **THEN** puede navegar e interactuar con la aplicación para confirmar selectores y flujos
- **AND** no requiere que el proyecto declare `playwright.config.*` como precondición

### Requirement: Comando `cleto-test`

The system SHALL exponer la skill mediante un comando `cleto-test` que delegue en ella sin duplicar su metodología.

#### Scenario: Invocación del comando

- **WHEN** el usuario ejecuta `/cleto-test`
- **THEN** el comando invoca la skill `cleto-test` con la fase o el contexto provisto y no improvisa pasos propios
