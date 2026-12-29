# Spec: agent-command-allowlists

## Purpose

TBD

## Requirements

### Requirement: Allowlists de comandos state verify y archive en agentes habilitados

Los agentes con `bash: true` que usan los comandos del control plane determinista SHALL recibir
allowlists acotadas por rol en su frontmatter de `agents/`: `@coder` y `@tester` SHALL permitir
`ancleto state*`, `ancleto verify*`, `ancleto conformity*`, `ancleto risk*` y
`ancleto telemetry*`; `@documenter` SHALL permitir `ancleto state*`, `ancleto archive*`,
`ancleto conformity*`, `ancleto risk*` y `ancleto telemetry*`; `@technical-discovery` SHALL
conservar `ancleto discovery --check`, `ancleto state` y `ancleto state next*`, sin
`state transition`, `verify*`, `archive*`, `conformity*`, `risk*` ni `telemetry*`, conservando su
deny `'*'` inicial y sus deny posteriores de metacaracteres/encadenamiento. Todos los agentes con
`bash: true` SHALL mantener sus deny-lists de `git push`, `npm publish`, ramas protegidas y
comandos destructivos en orden last-match-wins. Los agentes sin bash NO SHALL recibir allowlists y
los mirrors `.opencode/agents/` SHALL sincronizarse por `ancleto upgrade`, nunca editarse a mano.

#### Scenario: Agentes habilitados reciben sus comandos por rol

- **WHEN** se revisa el frontmatter de `agents/coder.md`, `agents/tester.md` y `agents/documenter.md`
- **THEN** `@coder` y `@tester` permiten `ancleto state*`, `ancleto verify*`, `ancleto conformity*`, `ancleto risk*` y `ancleto telemetry*`
- **AND** `@documenter` permite `ancleto state*`, `ancleto archive*`, `ancleto conformity*`, `ancleto risk*` y `ancleto telemetry*`
- **AND** la allowlist `ancleto telemetry*` queda dentro del bloque bash, antes de las deny-lists de metacaracteres/encadenamiento

#### Scenario: `@technical-discovery` permanece endurecido

- **WHEN** se evalúa la allowlist de `@technical-discovery`
- **THEN** sólo permite lectura `ancleto state` y `ancleto state next*` además de sus allowlists previas
- **AND** rechaza `ancleto state transition*`, `ancleto verify*`, `ancleto archive*`, `ancleto conformity*`, `ancleto risk*`, `ancleto telemetry*` y comandos con metacaracteres o encadenamiento

#### Scenario: Deny-lists de push y publish se conservan

- **WHEN** se inspeccionan los agentes con bash
- **THEN** las deny-lists de `git push`, `npm publish`, ramas protegidas y comandos destructivos siguen presentes en orden last-match-wins
- **AND** los agentes sin bash no tienen allowlists de bash

#### Scenario: Mirrors sincronizados sin edición manual

- **WHEN** se sincroniza el proyecto con `ancleto upgrade` y se ejecuta `ancleto check`
- **THEN** los mirrors `.opencode/agents/` reflejan las allowlists actualizadas sin drift
