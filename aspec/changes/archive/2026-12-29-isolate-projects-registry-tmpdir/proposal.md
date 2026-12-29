# Proposal: Aislar el registro de proyectos en tests y bloquear auto-registro de rutas temporales

## Por qué

`ancleto projects prune` borró 2.475 entradas basura bajo `AppData\Local\Temp\...` y dejó vacío el
registro real de proyectos. La causa es doble: los tests de `npm test` invocan `ancleto init` e
`install` sobre directorios temporales sin aislar `ANCLETO_PROJECTS_FILE`, y el auto-registro acepta
proyectos bajo `os.tmpdir()`. El registro real (`~/.config/ancleto/projects.json` o
`$XDG_CONFIG_HOME/ancleto/projects.json`, con override `ANCLETO_PROJECTS_FILE`) nunca debe recibir
rutas de pruebas.

## Alcance

### Dentro

- Aislar `ANCLETO_PROJECTS_FILE` en `test/support/cli.js` por defecto y en toda invocación directa
  de la CLI desde `test/**`; respetar el `ANCLETO_PROJECTS_FILE` que el test pase explícitamente.
- Omitir el auto-registro en `src/cli/index.js` cuando la ruta canónica del proyecto esté bajo
  `os.tmpdir()` y no haya `ANCLETO_PROJECTS_FILE` explícito ni `ancleto projects scan` explícito.
- Tests unitarios de canonicalización/case-insensitive en Windows/`realpath` y tests CLI del
  auto-registro omitido versus permitido con `ANCLETO_PROJECTS_FILE` explícito y `projects scan`.
- Validación, archive del change y release prep `0.51.1` según `tasks.md`.

### Fuera

- No se cambia la lógica de `projects prune` ni se limpian registros existentes de forma automática.
- No se toca JEV ni changes activos ajenos.
- No hay `git push`, tag ni `npm publish`.

## Requirements nuevos (`cli-diagnostics`)

- `Auto-registro de proyectos omite rutas bajo os.tmpdir() sin override explícito`
- `Tests CLI aíslan el registro real de proyectos`

## Riesgos y supuestos

- **Riesgo:** una detección ingenua por prefijo puede omitir rutas hermanas válidas o fallar con
  symlinks y mayúsculas/minúsculas en Windows. **Mitigación:** comparar rutas canónicas con
  `realpath`, con límite de segmento y case-insensitive sólo en Windows.
- **Riesgo:** tests que invocan la CLI con `spawn`/`spawnSync` fuera de `test/support/cli.js`
  queden sin aislamiento. **Mitigación:** auditar todos los call sites de `test/**` y cubrirlos.
- **Supuesto:** `ANCLETO_PROJECTS_FILE` definido y no vacío cuenta como override explícito;
  `ancleto projects scan <raíz>` explícito puede registrar rutas temporales aunque la variable no
  esté definida, porque es una acción deliberada del usuario.
- **Supuesto:** omitir el auto-registro no cambia la salida ni el exit code de `init`/`install`;
  simplemente no crea ni modifica el registro.
- **Supuesto:** el registro real es el resuelto por `projectsRegistryPath()` (`ANCLETO_PROJECTS_FILE`
  si existe; si no, `~/.config/ancleto/projects.json` o `$XDG_CONFIG_HOME/ancleto/projects.json`).

## Decisiones

- **memory_key:** projects-auto-register-tmpdir-guard
  **Elección:** aplicar el guard en `registerProject` para omitir el auto-registro cuando la ruta canónica del proyecto cae bajo `os.tmpdir()`, salvo `ANCLETO_PROJECTS_FILE` explícito o `ancleto projects scan` explícito.
  **Descartado:** filtrar únicamente en `projects prune` o bloquear todo registro bajo `os.tmpdir()` incluso con override o `scan` explícito.
  **Justificación:** atacar el origen evita que el registro real se contamine y conserva compatibilidad con tests que aíslan su propio archivo y con la exploración explícita de directorios temporales.
  **Refs:** spec:cli-diagnostics#Auto-registro de proyectos omite rutas bajo os.tmpdir() sin override explícito
  **Estado:** aprobado

- **memory_key:** cli-tests-isolated-projects-registry
  **Elección:** `run()` de `test/support/cli.js` inyecta por defecto un `ANCLETO_PROJECTS_FILE` temporal aislado y todo spawn directo de la CLI en `test/**` usa el helper o el mismo aislamiento, preservando un override explícito del test.
  **Descartado:** depender sólo del guard de `os.tmpdir()` para proteger el registro real durante los tests.
  **Justificación:** el aislamiento explícito hace herméticos los tests y protege el registro real aun si el guard regresiona o una prueba corre fuera de `os.tmpdir()`; además permite seguir probando el registro con un archivo explícito.
  **Refs:** spec:cli-diagnostics#Tests CLI aíslan el registro real de proyectos
  **Estado:** aprobado
