# Spec: context-pack

## Requirements

### Requirement: Compilador de contexto determinista en una invocación

`ancleto pack` SHALL compilar en una única invocación CLI el contexto asociado a `--topic` con
secciones fijas y en orden fijo: `STATE`, `SPECS`, `MEMORY`, `ENV`, `DIFF`, `FILES`, `CHECKS`,
`SEED`. El comando SHALL aceptar `--topic`, `--change`, `--files`, `--budget`, `--scope`, `--json`
y `--help`/`-h`, SHALL delegar el cálculo en módulos de `src/core/` y NO SHALL requerir turnos LLM
ni dependencias de runtime nuevas.

#### Scenario: Pack completo con secciones en orden fijo

- **WHEN** se ejecuta `ancleto pack --topic "<tema>"`
- **THEN** la salida contiene las secciones `STATE`, `SPECS`, `MEMORY`, `ENV`, `DIFF`, `FILES`, `CHECKS`, `SEED` exactamente en ese orden
- **AND** cada sección se identifica de forma estable en la salida

#### Scenario: Salida JSON estructurada

- **WHEN** se ejecuta `ancleto pack --topic "<tema>" --json`
- **THEN** la salida es JSON parseable con los campos `topic`, `sections`, `budget`, `used`, `truncated`, `omitted` y `seed`

#### Scenario: Ayuda sin efectos secundarios

- **WHEN** se ejecuta `ancleto pack --help` o `ancleto pack -h`
- **THEN** imprime el uso y los flags
- **AND** termina con exit code 0 sin escribir archivos

#### Scenario: Flags inválidos fallan explícitamente

- **WHEN** se ejecuta `ancleto pack` sin `--topic`
- **THEN** termina con exit code no-cero y un mensaje de uso en stderr
- **AND** no escribe archivos

### Requirement: Estabilidad byte a byte y compatibilidad con KV-cache

La salida de `ancleto pack` SHALL ser determinista para el mismo estado del repositorio: NO SHALL
incluir timestamps de ejecución, orden aleatorio ni rutas absolutas, y SHALL ordenar listas y
secciones de forma estable. `STATE` SHALL usar `git` con argumentos compatibles con PowerShell 5.1
y NO SHALL requerir `rg`.

#### Scenario: Dos ejecuciones sin cambios son idénticas

- **WHEN** se ejecuta `ancleto pack --topic "<tema>"` dos veces sobre el mismo estado del repositorio
- **THEN** las dos salidas son byte-idénticas

#### Scenario: Sin timestamps ni orden no determinista

- **WHEN** se inspecciona la salida generada
- **THEN** no contiene timestamps de ejecución ni rutas absolutas del sistema
- **AND** las listas de archivos, cambios, capacidades, ítems de memoria y cambios activos están ordenadas de forma determinista

#### Scenario: Repositorio sin git o sin memoria no rompe el pack

- **WHEN** faltan `.git`, `.ancleto/memory.db` o `.ancleto/machine-env.md`
- **THEN** el pack se genera igualmente y cada sección afectada declara explícitamente su ausencia

#### Scenario: Renames y paths con espacios producen seeds válidos

- **WHEN** el árbol tiene un rename o paths con espacios o caracteres especiales sin commit
- **THEN** `STATE`/`DIFF`/`FILES` los parsean con `git status --porcelain -z` (o `core.quotepath=false` con split de renames) y los entregan como seeds de rutas relativas POSIX válidas, sin comillas residuales

### Requirement: Presupuesto determinista con truncamiento explícito y fallback --scope

`ancleto pack` SHALL respetar `--budget` (en tokens, con la estimación determinista existente de
caracteres por token). Si el contenido excede el presupuesto, SHALL marcar `truncated: true` y
listar de forma explícita los ítems omitidos en `omitted`, sin exceder el presupuesto. `--scope`
SHALL restringir las secciones incluidas a las nombradas y reportar las excluidas como omitidas.

#### Scenario: Dentro del presupuesto

- **WHEN** el contenido total entra en `--budget`
- **THEN** `truncated` es `false`
- **AND** `omitted` está vacío

#### Scenario: Exceso de presupuesto

- **WHEN** el contenido calculado excede `--budget`
- **THEN** `truncated` es `true`
- **AND** `omitted` enumera explícitamente las secciones o ítems omitidos
- **AND** el tamaño estimado de la salida no excede `--budget`

#### Scenario: `--scope` restringe secciones

- **WHEN** se ejecuta `ancleto pack --topic "<tema>" --scope specs,memory`
- **THEN** sólo se renderizan las secciones solicitadas
- **AND** las secciones excluidas se reportan como omitidas

### Requirement: Reutilización de módulos core y cero dependencias runtime

`ancleto pack` SHALL reutilizar los módulos existentes de `src/core/` en lugar de duplicar lógica:
`STATE`/`DIFF` con `git`, `SPECS` desde `aspec/specs/` y deltas activos, `MEMORY` vía el motor FTS5
de `src/core/memory/engine.js`, `ENV` desde `.ancleto/machine-env.md` vía `src/core/machine-env.js`,
`FILES` vía `src/core/affected-set.js` o `--files`, `CHECKS` vía `parseProjectCommands` de
`src/core/guard.js`, y `SEED` vía import directo en proceso de `src/core/discovery-freshness.js`
(sin spawnear el CLI de discovery). NO SHALL agregar dependencias de runtime ni de plataforma a
`package.json`.

#### Scenario: `FILES` usa el affected set

- **WHEN** se ejecuta `ancleto pack` con `--files` o con cambios detectados por git
- **THEN** los archivos relevantes provienen de `computeAffectedSet` o de `--files`
- **AND** se muestran con referencia `file:line` u outline respetando el presupuesto

#### Scenario: `MEMORY` usa la búsqueda FTS5 existente

- **WHEN** se ejecuta `ancleto pack --topic "<tema>"`
- **THEN** los ítems de `MEMORY` provienen de la búsqueda FTS5 de la memoria del proyecto
- **AND** su inclusión respeta el presupuesto

#### Scenario: `CHECKS` y `SEED` reutilizan los módulos existentes

- **WHEN** se compila el pack
- **THEN** `CHECKS` refleja los comandos declarados en `PRODUCT.md` → `## Project Commands`
- **AND** `SEED` reporta el estado de frescura (`READY`, `PARTIAL`, `STALE` o `MISSING`) calculado por `discovery-freshness`

#### Scenario: Cero dependencias nuevas

- **WHEN** se inspecciona `package.json`
- **THEN** no tiene dependencias de runtime nuevas por este cambio

### Requirement: Allowlist de ancleto pack en agentes habilitados

Los agentes con `bash: true` que deben usar el compilador (`@technical-discovery`, `@coder`,
`@tester`, `@documenter`, `@technical-seed-writer`) SHALL declarar `'ancleto pack*': allow` en su
frontmatter de permisos de bash, ubicado después de las reglas de deny base y antes o después de las
de deny existentes conforme al modelo last-match-wins de OpenCode. Las reglas de denegación de
ramas protegidas, no-push y comandos destructivos SHALL conservarse. En `@technical-discovery` las
allowlist SHALL endurecerse con reglas de deny posteriores para metacaracteres/encadenamiento de
shell (`&&`, `;`, `|`, redirecciones, backticks, `$(`), de modo que `ancleto pack*` no habilite
comandos encadenados como `ancleto pack ... && git push`.

#### Scenario: `@technical-discovery` puede invocar `ancleto pack`

- **WHEN** se revisa el frontmatter de `agents/technical-discovery.md`
- **THEN** contiene `'ancleto pack*': allow` después de `'*': deny`

#### Scenario: Comandos encadenados no se habilitan vía `ancleto pack*`

- **WHEN** se evalúa un comando como `ancleto pack --topic x && git push` contra la allowlist de `@technical-discovery`
- **THEN** una regla de deny posterior para metacaracteres/encadenamiento lo deniega bajo last-match-wins

#### Scenario: Las denegaciones protegidas se preservan

- **WHEN** se revisan los agentes con `'*': allow`
- **THEN** las reglas que deniegan `git push`, `git reset`, `git checkout`, `git rebase`, `rm -rf` y `npm publish` permanecen aplicables bajo last-match-wins

#### Scenario: Agentes sin bash no reciben allowlist

- **WHEN** se revisan los agentes sin `bash: true`
- **THEN** no se les agrega permiso de bash para `ancleto pack`

### Requirement: Sección STATE con el estado de la máquina de estados del change

`ancleto pack` SHALL incluir en la sección `STATE` el estado de la máquina de estados del change
activo (o del change indicado por `--change`) leyendo `aspec/changes/<slug>/.state.json` mediante
import directo de `src/core/state.js`, sin spawnear el CLI ni invocar turnos LLM. `STATE` SHALL
mostrar de forma determinista el estado actual, los gates pendientes y la próxima acción sugerida.
Cuando `.state.json` no existe, SHALL declarar explícitamente el estado inicial `proposed` sin crear
ni escribir el archivo. La sección SHALL conservar la estabilidad byte a byte y NO SHALL incluir
timestamps ni rutas absolutas.

#### Scenario: `STATE` muestra estado, gates pendientes y próxima acción

- **WHEN** el change tiene `.state.json` y se ejecuta `ancleto pack --topic "<tema>" --change <slug>`
- **THEN** la sección `STATE` incluye el estado actual del change, sus gates pendientes y la próxima acción sugerida
- **AND** `--json` expone esa información en la sección correspondiente

#### Scenario: Dos ejecuciones son byte-idénticas con estado

- **WHEN** se ejecuta `ancleto pack --topic "<tema>"` dos veces sobre el mismo estado del repositorio y del change
- **THEN** las dos salidas son byte-idénticas
- **AND** la sección `STATE` no contiene timestamps ni rutas absolutas

#### Scenario: Sin `.state.json` no rompe ni crea el archivo

- **WHEN** el change no tiene `.state.json` y se ejecuta `ancleto pack --topic "<tema>" --change <slug>`
- **THEN** la sección `STATE` declara explícitamente el estado inicial `proposed`
- **AND** `.state.json` no se crea
