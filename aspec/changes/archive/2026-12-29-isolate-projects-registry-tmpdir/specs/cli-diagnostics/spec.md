# Spec delta: isolate-projects-registry-tmpdir — cli-diagnostics

## ADDED Requirements

### Requirement: Auto-registro de proyectos omite rutas bajo os.tmpdir() sin override explícito

El auto-registro de proyectos que ejecutan comandos como `ancleto init` e `ancleto install` SHALL
omitirse cuando la ruta canónica del proyecto sea `os.tmpdir()` o un descendiente suyo, salvo que
`ANCLETO_PROJECTS_FILE` esté definida y no vacía, o que el usuario invoque explícitamente
`ancleto projects scan <raíz>`.

Cuando el auto-registro se omite, el registro resuelto por `projectsRegistryPath()` NO SHALL crearse
ni modificarse, y el comando SHALL conservar su salida y exit code. La contención SHALL compararse
sobre rutas canónicas (`realpath`) con límite de segmento y de forma case-insensitive en Windows; una
ruta hermana que sólo comparte el prefijo textual de `os.tmpdir()` NO SHALL considerarse dentro de
`os.tmpdir()`. El registro de proyectos fuera de `os.tmpdir()` SHALL conservar el comportamiento
existente.

#### Scenario: `init` o `install` en tmpdir sin override no toca el registro

- **WHEN** se ejecuta `ancleto init` o `ancleto install` sobre un directorio bajo `os.tmpdir()` sin `ANCLETO_PROJECTS_FILE` definida
- **THEN** el proyecto NO se auto-registra
- **AND** el archivo resuelto por `projectsRegistryPath()` no se crea si no existía, o conserva exactamente sus bytes y `mtime` si existía
- **AND** el comando conserva su salida y exit code

#### Scenario: Un proyecto fuera de tmpdir se sigue auto-registrando

- **WHEN** se ejecuta un comando de auto-registro sobre un proyecto cuya ruta canónica está fuera de `os.tmpdir()` sin `ANCLETO_PROJECTS_FILE` definida
- **THEN** el proyecto se auto-registra en el registro resuelto por `projectsRegistryPath()`

#### Scenario: `ANCLETO_PROJECTS_FILE` explícito permite el auto-registro en tmpdir

- **WHEN** se ejecuta `ancleto init` o `ancleto install` en un directorio bajo `os.tmpdir()` con `ANCLETO_PROJECTS_FILE` definida y no vacía
- **THEN** el proyecto se auto-registra en el archivo apuntado por esa variable
- **AND** el registro real por defecto no se crea ni se modifica

#### Scenario: `projects scan` explícito registra proyectos temporales

- **WHEN** el usuario ejecuta `ancleto projects scan <raíz>` sobre una raíz bajo `os.tmpdir()` sin `ANCLETO_PROJECTS_FILE` definida
- **THEN** los proyectos descubiertos se registran en el registro resuelto por `projectsRegistryPath()`
- **AND** con `--dry-run` no se escribe el registro

#### Scenario: Contención canónica y límite de segmento

- **WHEN** la ruta del proyecto es un symlink o una variante de mayúsculas/minúsculas que resuelve dentro de `os.tmpdir()` en Windows
- **THEN** se trata como ruta temporal y el auto-registro se omite
- **AND** una ruta hermana cuyo nombre sólo comparte el prefijo textual de `os.tmpdir()` se trata como ruta fuera de `os.tmpdir()` y se auto-registra

### Requirement: Tests CLI aíslan el registro real de proyectos

Toda invocación de la CLI desde los tests SHALL ejecutarse con un `ANCLETO_PROJECTS_FILE` temporal
aislado por defecto, de modo que correr `npm test` NO SHALL crear ni modificar el registro real de
proyectos del usuario. El helper compartido `test/support/cli.js` SHALL inyectar ese valor cuando
el test no pase uno y SHALL preservar el `ANCLETO_PROJECTS_FILE` provisto explícitamente por el
test. Todo otro `spawn`/`spawnSync` de la CLI en `test/**` SHALL usar el helper compartido o aplicar
el mismo aislamiento. El archivo temporal inyectado SHALL quedar fuera del directorio del proyecto
para no alterar snapshots ni archivos del proyecto.

#### Scenario: El helper inyecta un registro temporal por defecto

- **WHEN** un test llama `run(args, cwd)` sin `ANCLETO_PROJECTS_FILE` en el objeto `env`
- **THEN** el proceso hijo recibe `ANCLETO_PROJECTS_FILE` apuntando a un archivo temporal aislado fuera de `cwd`
- **AND** el registro real por defecto no se usa ni se toca, aunque el entorno del runner mencione `ANCLETO_PROJECTS_FILE`

#### Scenario: El override explícito del test prevalece

- **WHEN** un test pasa su propio `ANCLETO_PROJECTS_FILE`
- **THEN** el proceso hijo usa ese archivo y el helper no lo reemplaza

#### Scenario: Las invocaciones directas de la CLI también quedan aisladas

- **WHEN** un test ejecuta la CLI mediante `spawn`/`spawnSync` sin pasar por `run`
- **THEN** la invocación incluye un `ANCLETO_PROJECTS_FILE` temporal o usa el helper compartido

#### Scenario: Los tests del registro con archivo explícito siguen funcionando

- **WHEN** un test de `projects` pasa `ANCLETO_PROJECTS_FILE` apuntando a un archivo temporal
- **THEN** las lecturas y escrituras ocurren en ese archivo sin interferencia del valor por defecto

#### Scenario: La suite completa deja intacto el registro real

- **WHEN** se ejecuta `npm test` con el registro real existente o inexistente
- **THEN** el archivo real conserva sus bytes y `mtime` si existía, o sigue inexistente si no existía
