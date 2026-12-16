# Spec delta: ola1-guards-c2-mirrors-check — cli-diagnostics

## ADDED Requirements

### Requirement: `check` reporta drift de contenido en los mirrors de assets

`ancleto check` SHALL validar que el contenido de los mirrors `.opencode/` de `agents`, `commands` y
`skills` coincida con su fuente canónica procesada para el host activo, incluida la adaptación de
frontmatter del host y la sustitución de `model:` por el tier aplicado cuando el proyecto configure
un tier en `.opencode/.ancleto-tier`. Cuando el contenido difiera, `check` SHALL emitir un aviso
advisory por archivo con la ruta relativa y el remedio `ancleto upgrade` —en la forma
`⚠ <ruta> (contenido diverge de la fuente canónica; corré 'ancleto upgrade' para regenerarlo)`— y
NO SHALL alterar el exit code ni los reportes de faltantes u huérfanos. `check` NO SHALL reportar
drift de contenido cuando la diferencia provenga de una transformación legítima del host, ni
evaluar archivos huérfanos o sin fuente canónica comparable como drift de contenido.

#### Scenario: Drift de contenido en un mirror se reporta con remedio

- **WHEN** un mirror `.opencode/` de `agents`, `commands` o `skills` difiere de su fuente canónica procesada y se ejecuta `ancleto check`
- **THEN** `check` emite `⚠ <ruta> (contenido diverge de la fuente canónica; corré 'ancleto upgrade' para regenerarlo)` para cada archivo divergente
- **AND** conserva el exit code 0 cuando no hay archivos faltantes

#### Scenario: Mirrors sincronizados no reportan drift

- **WHEN** los mirrors `.opencode/` de `agents`, `commands` y `skills` coinciden con su fuente canónica procesada y se ejecuta `ancleto check`
- **THEN** `check` no emite avisos de contenido diverge

#### Scenario: Transformaciones legítimas del host no generan falso positivo

- **WHEN** un mirror `.opencode/` difiere sólo por la adaptación legítima de frontmatter del host o por el `model:` del tier aplicado
- **THEN** `check` no reporta drift de contenido

#### Scenario: Huérfanos y archivos sin fuente canónica no se evalúan como drift

- **WHEN** existe en un mirror un archivo sin fuente canónica comparable
- **THEN** `check` lo reporta como huérfano según el contrato existente
- **AND** NO SHALL reportarlo como drift de contenido
