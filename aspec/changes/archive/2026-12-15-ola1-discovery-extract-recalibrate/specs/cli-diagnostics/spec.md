# Spec delta: ola1-discovery-extract-recalibrate — cli-diagnostics

## MODIFIED Requirements

### Requirement: Manejo de `--help` sin ejecución en subcomandos que mutan estado

`ancleto <subcomando> --help` y `ancleto <subcomando> -h` SHALL imprimir el uso del subcomando a
STDOUT y SHALL salir con exit code 0 antes de ejecutar el handler del subcomando. La presencia de
`--help` o `-h` en cualquier posición del argv del subcomando SHALL activar este comportamiento.

El conjunto de subcomandos alcanzado SHALL ser: `install`, `update`, `upgrade`, `init`, `memory`,
`import`, `export`, `mcp`, `specs` (nivel superior), `specs merge` y `projects`. Para `memory`, el
guard SHALL aplicar tanto a `memory --help` como a `memory <subcomando> --help`. Para `projects`, el
guard SHALL aplicar a `projects --help` y a `projects <subcomando> --help`, incluidos `projects scan`,
`projects prune`, `projects update` y `projects list --update`, y también cuando el alias
`ancleto list --projects` delega en el handler de `projects`.

El texto de uso SHALL identificar el comando y sus argumentos y SHALL ser consistente con la sinopsis
de la ayuda global `HELP`. El texto MAY mantenerse como constantes por comando y NO SHALL omitir
ningún flag documentado del comando. Para `memory` y para `projects`, SHALL cubrir los subcomandos
listados en el uso que hoy se imprime a stderr ante un subcomando desconocido. Para `specs`, SHALL
incluir las formas de `specs check` y `specs merge`.

El guard NO SHALL ejecutar el handler, NO SHALL escribir archivos, NO SHALL crear directorios y NO
SHALL iniciar el servidor MCP. La invariante SHALL ser verificable comparando bytes y `mtime` de
`.ancletorc` y de `.opencode/**` antes y después de una invocación con `--help` en un proyecto
temporal, y comparando bytes y `mtime` del registro de proyectos en
`ANCLETO_PROJECTS_FILE` cuando esa variable apunte a un archivo temporal.

`ancleto discovery --help` SHALL imprimir a STDOUT el uso de `discovery` incluyendo los flags
`--check`, `--gate` y `--allow-stale`, con exit code 0 y sin ejecutar el handler ni escribir archivos.
La ayuda global de `ancleto --help`, `ancleto -h` y `ancleto` sin argumentos SHALL conservar su
salida y su exit code actuales.

Las invocaciones sin `--help` ni `-h` NO SHALL cambiar: el parseo de argumentos, los textos de error y
los exit codes por argumentos faltantes o desconocidos SHALL ser los mismos.

Los subcomandos read-only `check`, `doctor`, `stats`, `list` (sin `--projects`) y `affected` quedan
explícitamente fuera de este requirement: NO SHALL agregarse el guard y su comportamiento ante
`--help` NO SHALL cambiar. `specs check --help` también queda fuera.

#### Scenario: `install` y `update` con `--help` imprimen uso sin instalar

- **WHEN** se ejecuta `ancleto install --help` o `ancleto update -h` en un directorio temporal
- **THEN** el comando imprime a STDOUT el uso de `install`/`update`
- **AND** sale con exit code 0
- **AND** no crea ni modifica `.ancletorc`, `.opencode/**` ni ningún otro archivo

#### Scenario: `upgrade` con `--help` no re-aplica templates

- **WHEN** se ejecuta `ancleto upgrade --help` en un directorio temporal sin `.ancletorc`
- **THEN** imprime a STDOUT el uso de `upgrade`
- **AND** sale con exit code 0
- **AND** no re-aplica templates, skills ni manifiesto

#### Scenario: `init` con `--help` no crea el scaffold

- **WHEN** se ejecuta `ancleto init --help` en un directorio temporal sin `.ancletorc`
- **THEN** imprime a STDOUT el uso de `init`
- **AND** sale con exit code 0
- **AND** no crea `.ancletorc`, `.opencode/**`, `aspec/config.yaml` ni ningún otro archivo

#### Scenario: `memory` con `--help` no ejecuta la operación

- **WHEN** se ejecuta `ancleto memory --help`, `ancleto memory -h` o `ancleto memory <subcomando> --help`
- **THEN** imprime a STDOUT el uso de `memory` y sus subcomandos
- **AND** sale con exit code 0
- **AND** no ejecuta la operación ni escribe en `.ancleto/memory.db`

#### Scenario: `import` y `export` con `--help` no importan ni exportan

- **WHEN** se ejecuta `ancleto import --help` o `ancleto export --help`
- **THEN** imprime a STDOUT el uso correspondiente
- **AND** sale con exit code 0
- **AND** no escribe bundle, config MCP ni manifiesto

#### Scenario: `mcp` con `--help` no inicia el servidor

- **WHEN** se ejecuta `ancleto mcp --help`
- **THEN** imprime a STDOUT el uso de `mcp`
- **AND** sale con exit code 0
- **AND** no inicia el servidor MCP ni abre `.ancleto/memory.db`

#### Scenario: `specs` y `specs merge` con `--help` no aplican el delta

- **WHEN** se ejecuta `ancleto specs --help` o `ancleto specs merge --help`
- **THEN** imprime a STDOUT el uso de `specs` con las formas de `specs check` y `specs merge`
- **AND** sale con exit code 0
- **AND** no valida ni aplica ningún delta ni escribe bajo `aspec/specs/**`

#### Scenario: `projects` con `--help` no escribe el registro de proyectos

- **WHEN** se ejecuta `ancleto projects --help`, `ancleto projects prune --help`,
  `ancleto projects update --help`, `ancleto projects scan --help` o
  `ancleto projects list --update --help` en un directorio temporal con `ANCLETO_PROJECTS_FILE`
  apuntando a un archivo temporal
- **THEN** imprime a STDOUT el uso de `projects` con sus subcomandos
- **AND** sale con exit code 0
- **AND** el registro de proyectos queda con los mismos bytes y el mismo `mtime`
- **AND** no se actualiza ningún proyecto ni se crea ni modifica ningún archivo

#### Scenario: `-h` es equivalente a `--help` en todo el conjunto

- **WHEN** se ejecuta cada subcomando del conjunto (`install`, `update`, `upgrade`, `init`, `memory`,
  `import`, `export`, `mcp`, `specs`, `specs merge` y `projects` con sus subcomandos) con `-h` en
  lugar de `--help`
- **THEN** el comportamiento es idéntico: uso en STDOUT, exit code 0 y cero escrituras

#### Scenario: La ayuda no escribe ni siquiera en un proyecto ya inicializado

- **WHEN** se ejecuta cada subcomando del conjunto con `--help` en un proyecto temporal ya inicializado
- **THEN** los bytes y el `mtime` de `.ancletorc` y de todos los archivos bajo `.opencode/**` quedan idénticos antes y después

#### Scenario: `discovery --help` documenta sus flags

- **WHEN** se ejecuta `ancleto discovery --help` o `ancleto discovery -h`
- **THEN** imprime a STDOUT el uso de `discovery` con los flags `--check`, `--gate` y `--allow-stale`
- **AND** sale con exit code 0 sin ejecutar el discovery ni escribir archivos

#### Scenario: La ayuda global no cambia

- **WHEN** se ejecuta `ancleto --help`, `ancleto -h` o `ancleto` sin argumentos
- **THEN** la salida y el exit code son los actuales

#### Scenario: Una invocación sin `--help` conserva su comportamiento

- **WHEN** se ejecuta cualquiera de los subcomandos del conjunto sin `--help` ni `-h`
- **THEN** el parseo de argumentos, los textos de error y los exit codes por argumentos faltantes o desconocidos son los mismos que antes del cambio

#### Scenario: Los subcomandos read-only quedan fuera del guard

- **WHEN** se ejecuta `ancleto check --help`, `ancleto doctor --help`, `ancleto stats --help`,
  `ancleto list --help`, `ancleto affected --help` o `ancleto specs check --help`
- **THEN** el guard de ayuda no se aplica
- **AND** su comportamiento es el mismo que antes del cambio

### Requirement: Clasificación determinista de frescura del seed en discovery --check

`ancleto discovery --check` SHALL emitir un JSON con `schemaVersion: 2`, SHALL ser read-only y
SHALL salir con exit code 0 cuando completa sin `--gate`. Con `--gate` SHALL salir con exit code
no-cero cuando el resultado sea bloqueante (`state: MISSING` o `state: STALE` con `impact: material`),
salvo que se pase también `--allow-stale`, que SHALL forzar exit code 0 y dejar constancia explícita
en la salida (`acknowledged: true`) cuando el resultado habría bloqueado. Sin `--gate`, el
comportamiento advisory y el JSON existente NO SHALL cambiar. El campo `impact` SHALL pertenecer a
{`none`, `minor`, `material`} y SHALL calcularse con esta precedencia: `material` cuando
`materialReasons` no está vacío; en caso contrario `minor` cuando `changedAreas` o `notes` no están
vacíos; en caso contrario `none`. `recommendedAction` SHALL ser `regenerate` cuando `impact` es
`material` y `continue` cuando es `minor` o `none`, excepto cuando el estado es `MISSING` (que
reporta `generate`) o `PARTIAL` (que reporta `complete`), aun cuando su `impact` es `none`.

SHALL considerarse archivo material, anclado al repositorio, exactamente:

- `package.json`, sólo en la raíz (un `package.json` anidado NO SHALL ser material);
- `tsconfig.json` y `tsconfig.<sufijo>.json` (equivalente a la regex `^tsconfig(\..+)?\.json$`) y
  `jsconfig.json`;
- `(vite|webpack|rollup|next|nuxt|astro|svelte|tailwind).config.[cm]?[jt]s`;
- `docker-compose.yml` y `docker-compose.yaml`;
- `Dockerfile`;
- `index.html`;
- `src/(main|index).[cm]?[jt]sx?`, sólo en esa profundidad.

NO SHALL ser material ningún otro archivo, incluidos `package-lock.json` en la raíz y cualquier
`package.json` anidado. `discovery --check` SHALL ignorar los directorios `node_modules`, `.git` y
`dist` (`DEFAULT_IGNORES`) y el `outputDir` del discovery (`docs/technical-discovery` por defecto).

Como excepción a la regla anterior, el valor de la clave `version` de primer nivel del `package.json`
de la raíz NO SHALL contar como cambio de contenido ni como cambio material. Cualquier otro cambio en
ese archivo —por ejemplo `dependencies`, `scripts`, `engines`, `workspaces`, indentación, orden de
claves o una `version` anidada— SHALL seguir siendo material y SHALL reportar la razón exacta
`archivo material modificado: package.json`.

`areaOf` SHALL ser el primer segmento de la ruta. Un archivo en la raíz SHALL ser su propia área
(por ejemplo, `Dockerfile` → área `Dockerfile` y `NOTES.md` → área `NOTES.md`).

`isStructuralArea` SHALL clasificar las áreas raíz al evaluar altas y bajas: un área que es archivo
raíz (sin descendientes `area/`) SHALL ser estructural únicamente cuando `isMaterialFile(area)` es
verdadero; un área que es directorio raíz SHALL ser estructural por defecto, salvo un conjunto
explícito de directorios no estructurales que incluye al menos `docs`. El filtro SHALL aplicarse sólo
en los loops de áreas nuevas y eliminadas de `computeImpact`, NO SHALL aplicarse a los loops de
archivos ni al cálculo de `changedAreas`, y NO SHALL cambiar el esquema de `.discovery-state.json`
(`version: 1`, `ruleVersion: 2`).

SHALL considerarse ruta efímera, mediante un único predicado anclado al repositorio, exactamente:

- `.discovery-map.json`, sólo en la raíz del repositorio (un `.discovery-map.json` anidado NO SHALL
  ser efímero);
- `.ancleto` y cualquier ruta que empiece con `.ancleto/`;
- `documentation` y cualquier ruta que empiece con `documentation/`, sólo anclado a la raíz del
  repositorio;
- `audit logs` y cualquier ruta que empiece con `audit logs/` (el nombre literal contiene un
  espacio), sólo anclado a la raíz del repositorio.

El predicado NO SHALL coincidir con `.ancletorc`, `.ancleto-notes.md` ni `src/ancleto/x.js`: la
comparación SHALL ser por ruta completa contra los literales anteriores o contra los prefijos
`.ancleto/`, `documentation/` y `audit logs/`, nunca por prefijo del nombre de archivo ni por segmento
arbitrario. En particular, el anclaje a la raíz de `documentation` y `audit logs` SHALL impedir que
`docs/documentation/x.md`, `documentation-extra/x.md`, `src/documentation/x.js`,
`docs/audit logs/x.log` y `audit logs-extra/x.log` se consideren efímeros. Las rutas efímeras SHALL
seguir presentes en `sources` y en `fileHashes` del estado persistido; sólo quedan excluidas del
cálculo de frescura.

`computeImpact` SHALL comparar `stored.sources` del estado persistido con las rutas actuales, con
ambas vistas filtradas por el predicado de rutas efímeras, y SHALL atribuir el contenido con la vista
efectiva de `stored.fileHashes` (mapas completos, sin filtrar), y SHALL producir en `materialReasons`
únicamente estas formas exactas:

- archivo material nuevo: `archivo material nuevo: <rel>`;
- archivo material eliminado: `archivo material eliminado: <rel>`;
- archivo material modificado: `archivo material modificado: <rel>`;
- área raíz nueva: `area raiz nueva: <área>`;
- área raíz eliminada: `area raiz eliminada: <área>`;

Las razones `area raiz nueva: <área>` y `area raiz eliminada: <área>` SHALL emitirse sólo cuando
`isStructuralArea` clasifique el área como estructural.

La vista efectiva de hashes SHALL usar el hash normalizado del `package.json` de la raíz cuando el
estado declara la regla normalizada, y el hash crudo persistido para el resto de los archivos. Esta
vista se construye antes de invocar `computeImpact`; `computeImpact` SHALL aplicar la clasificación
estructural de áreas nuevas y eliminadas; `areaOf`, `isMaterialFile`, `MATERIAL_FILE_RES` y
`DEFAULT_IGNORES` NO SHALL cambiar su comportamiento.

El filtro de rutas efímeras SHALL aplicarse simétricamente a `stored.sources` y a las rutas actuales
antes de invocar `computeImpact`, de modo que ni las altas ni las bajas efímeras produzcan áreas ni
razones de materialidad. En particular, la ausencia total de `documentation/` o de `audit logs/` en
el árbol actual NO SHALL producir `area raiz eliminada`. `storedFileHashes` y `currentFileHashes` NO
SHALL filtrarse y SHALL seguir siendo mapas completos: el bucle de comparación recorre sólo las rutas
filtradas, así que las claves efímeras nunca se iteran.

`changedAreas` SHALL contener las áreas de altas, bajas y modificaciones detectadas sobre la vista
efectiva de hashes, ordenadas y deduplicadas, y NO SHALL incluir áreas cuyos únicos cambios sean rutas
efímeras. El orden y la cardinalidad de `materialReasons` y de `notes` NO SHALL considerarse parte del
contrato.

`notes` SHALL contener, sólo cuando el estado previo no tiene `fileHashes` y no hay
`changedAreas`, el texto exacto
`estado previo sin hashes por archivo: el cambio de contenido no se puede atribuir a un area`, y
ese caso SHALL forzar `impact: minor`.

El cálculo de `affectedDocs` NO SHALL ser redefinido por este Requirement: queda regido por el
Requirement existente de `discovery --check` sobre la presencia del seed-map.

La estructura de estado SHALL ser: si faltan documentos esperados, `MISSING` (con `recommendedAction: generate`) o `PARTIAL` (con
`recommendedAction: complete`) con `impact: none` y con `changedAreas`, `materialReasons`, `notes` y
`affectedDocs` vacíos (`missingDocs` lista los documentos faltantes); si están completos y el hash
actual coincide con el hash persistido comparado según la regla de hash declarada por el estado,
`READY` con `impact: none` y arreglos vacíos; si el hash no coincide pero, sobre los `sources`
completos y los mapas completos de hashes por archivo, existe al menos una ruta cambiada (alta, baja
o contenido distinto) y todas las rutas cambiadas son efímeras, `READY` con `impact: none`,
`recommendedAction: continue` y arreglos vacíos; si no existe `.discovery-state.json` o el estado no
tiene `hash`, `STALE` con `impact: material`, `recommendedAction: regenerate` y `changedAreas`,
`materialReasons`, `notes` y `affectedDocs` vacíos, sin atribuir materialidad por archivo ni por
área; en cualquier otro caso, `STALE` con el `impact` y el `recommendedAction` que resulten de
`computeImpact` sobre las vistas filtradas, según la precedencia declarada.

Un desvío de hash sin ninguna ruta cambiada NO SHALL excusarse como `READY`: el estado SHALL seguir
`STALE` con el `impact` que devuelva `computeImpact`. Un estado sin `fileHashes` NO SHALL permitir
atribuir rutas, por lo que el desvío de hash SHALL permanecer `STALE` con `impact: minor`,
`materialReasons: []` y la nota exacta de `notes`, aun cuando el árbol actual sólo difiera en rutas
efímeras; esta regla NO SHALL convertirlo en `READY` ni en material.

El estado persistido SHALL conservar `hash` y `fileHashes` con los bytes crudos y SHALL declarar
`ruleVersion: 2` cuando fue generado con la regla normalizada, junto con
`semantic: { hash, fileHashes }`, donde `semantic.fileHashes` contiene sólo las entradas cuyo hash
normalizado difiere del crudo (la del `package.json` de la raíz, cuando aplica) y `semantic.hash` es
el hash global normalizado. El lector SHALL usar `semantic.hash` y las entradas de
`semantic.fileHashes` cuando `ruleVersion` es `2` y el bloque `semantic` tiene forma válida
(`hash` string y `fileHashes` objeto no-array). Un estado con `ruleVersion: 2` cuyo bloque
`semantic` no tenga esa forma SHALL compararse con la regla cruda, igual que cualquier otro estado,
incluido un estado legacy sin `ruleVersion`, byte-idéntico al comportamiento previo.

El hash por archivo SHALL ser `sha256(content).digest('hex').slice(0,16)` y el hash global SHALL ser
el sha256 acumulado de `rel + '\0' + content.length + '\0' + content + '\n'`. Para el `package.json`
de la raíz, el `content` hasheado SHALL ser una normalización byte-preserving: SHALL reemplazarse
únicamente el valor del escape de la clave `version` de primer nivel por un centinela fijo,
preservando todos los demás bytes del archivo, incluidas la indentación, el orden de claves y las
`version` anidadas. Si el JSON no parsea, o `version` no es un string de primer nivel, SHALL
hashearse el contenido crudo. El mismo texto normalizado SHALL alimentar tanto el hash por archivo
como el hash global.

El writer del pack NO SHALL cambiar: SHALL seguir persistiendo
`{ version: 1, generatedAt, sources, fileHashes, hash, ruleVersion: 2, semantic, packTokens }` con
`sources` y `fileHashes` crudos y completos, incluidas las rutas efímeras (entre ellas
`documentation/**` y `audit logs/**`), para que un lector previo lea los campos crudos y `semantic`
exactamente como antes. Cuando `documentation/` o `audit logs/` existen en el árbol, el writer SHALL
listar sus rutas en `sources` y en `fileHashes` sin filtrarlas: persiste el resultado crudo del walk
y nunca aplica el predicado de rutas efímeras al escribir. La incorporación de rutas efímeras NO
SHALL cambiar `ruleVersion`: la regla de `ruleVersion` gobierna la normalización de contenido y la
pertenencia de rutas es un predicado de lectura aplicado a ambas vistas. NO SHALL agregarse
configuración nueva, NO SHALL introducirse un segundo oráculo y NO SHALL persistirse ni compararse un
hash global derivado o filtrado.

El comando NO SHALL modificar ningún archivo del proyecto. En particular, `discovery --check` NO
SHALL escribir ni regenerar el seed, el estado ni el `seed-map.json`, y NO SHALL migrar ni reescribir
estados legacy.

Estas reglas son el contrato observable de `discovery --check`. El estado declara la regla de hash
con la que fue generado y los estados sin declaración conservan el comportamiento previo, por lo que
un cambio en la regla de hash NO SHALL alterar el significado de los `.discovery-state.json` ya
persistidos. Un cambio en `MATERIAL_FILE_RES`, `DEFAULT_IGNORES`, `isMaterialFile`, `isStructuralArea`,
`areaOf`, `computeImpact` o en el predicado de rutas efímeras sí cambia el comportamiento del comando
y SHALL reflejarse en este Requirement.

#### Scenario: Un cambio no material en un área existente es minor

- **WHEN** cambia el contenido de un archivo no material existente en la raíz o dentro
  de un área existente, por ejemplo `src/app.js` o `package-lock.json` de la raíz
- **THEN** la salida reporta `state:STALE`, `impact:minor` y `recommendedAction:continue`
- **AND** `materialReasons` es `[]`
- **AND** `changedAreas` contiene el área afectada (`src` o `package-lock.json`, respectivamente),
  ordenada y sin duplicados

#### Scenario: Bump de version con lock y CHANGELOG reflejados es minor sin materialidad

- **WHEN** cambia el valor de `version` de primer nivel del `package.json` de la raíz y además se
  modifican `package-lock.json` y `CHANGELOG.md`
- **THEN** la salida reporta `state:STALE`, `impact:minor` y `recommendedAction:continue`
- **AND** `materialReasons` es `[]` y no incluye ninguna razón de materialidad para `package.json`
- **AND** `changedAreas` contiene las áreas de los archivos realmente modificados
  (`package-lock.json` y `CHANGELOG.md`) y no incluye `package.json` por el bump de `version`

#### Scenario: Bump de version como único cambio del árbol deja el estado READY

- **WHEN** el único cambio en el árbol es el valor de la clave `version` de primer nivel del
  `package.json` de la raíz, sin otros archivos modificados
- **THEN** la salida reporta `state:READY`, `impact:none` y `recommendedAction:continue`
- **AND** `materialReasons`, `changedAreas` y `notes` quedan vacíos

#### Scenario: Un archivo material nuevo o modificado en un campo distinto de version es material con la razón exacta

- **WHEN** se agrega un archivo material nuevo, por ejemplo `src/index.ts`, o se modifica un archivo
  material existente en un campo distinto de la clave `version` de primer nivel, por ejemplo el
  `package.json` de la raíz cambiando `dependencies`
- **THEN** la salida reporta `impact:material` y `recommendedAction:regenerate`
- **AND** `materialReasons` incluye la razón exacta `archivo material nuevo: src/index.ts` o
  `archivo material modificado: package.json`, según el caso

#### Scenario: Un bump de version junto con un cambio real sigue siendo material

- **WHEN** el valor de la clave `version` de primer nivel del `package.json` de la raíz cambia junto
  con otro campo del mismo archivo, por ejemplo `scripts` o `dependencies`
- **THEN** la salida reporta `impact:material` y `recommendedAction:regenerate`
- **AND** `materialReasons` incluye `archivo material modificado: package.json`

#### Scenario: Un reformateo del package.json sin cambiar version es material

- **WHEN** se reformatea el `package.json` de la raíz, por ejemplo cambiando la indentación de dos a
  cuatro espacios, sin cambiar el valor de la clave `version` de primer nivel
- **THEN** la salida reporta `impact:material` y `recommendedAction:regenerate`
- **AND** `materialReasons` incluye `archivo material modificado: package.json`

#### Scenario: Un cambio en una version anidada es material

- **WHEN** cambia una clave `version` anidada del `package.json` de la raíz, por ejemplo
  `config.version`, sin cambiar la `version` de primer nivel
- **THEN** la salida reporta `impact:material` y `recommendedAction:regenerate`
- **AND** `materialReasons` incluye `archivo material modificado: package.json`

#### Scenario: Un archivo material eliminado es material

- **WHEN** se elimina un archivo material, por ejemplo `Dockerfile`, cuyo árbol de archivos produce
  también la desaparición de su área de raíz
- **THEN** la salida reporta `impact:material` y `recommendedAction:regenerate`
- **AND** `materialReasons` incluye `archivo material eliminado: Dockerfile` y puede incluir además
  `area raiz eliminada: Dockerfile`
- **AND** la cantidad y el orden de las razones no se prometen

#### Scenario: Un área raíz nueva por un archivo raíz no material es minor sin materialidad

- **WHEN** se agrega en la raíz un archivo no material, por ejemplo `NOTES.md` o
  `.ancleto-writer.json`, que crea un área que antes no existía
- **THEN** la salida reporta `state:STALE`, `impact:minor` y `recommendedAction:continue`
- **AND** `materialReasons` es `[]`
- **AND** `changedAreas` contiene el área nueva (`NOTES.md` o `.ancleto-writer.json`, según el caso)

#### Scenario: La desaparición de un área raíz no material no es material

- **WHEN** desaparece un área de raíz cuyo único archivo era no material, por ejemplo al eliminar
  `NOTES.md` o `.ancleto-writer.json`
- **THEN** la salida reporta `state:STALE`, `impact:minor` y `recommendedAction:continue`
- **AND** `materialReasons` es `[]` y no incluye `area raiz eliminada: NOTES.md`

#### Scenario: Un área raíz material nueva sigue siendo material

- **WHEN** se agrega en la raíz un archivo material nuevo, por ejemplo `Dockerfile` o `index.html`,
  que crea un área que antes no existía
- **THEN** la salida reporta `impact:material` y `recommendedAction:regenerate`
- **AND** `materialReasons` incluye `archivo material nuevo: Dockerfile` o
  `archivo material nuevo: index.html`, según el caso
- **AND** `materialReasons` puede incluir además `area raiz nueva: Dockerfile` o
  `area raiz nueva: index.html`

#### Scenario: Un directorio raíz no estructural no dispara materialidad por área

- **WHEN** se agrega un directorio de raíz no estructural, por ejemplo `docs/x.md` cuando el área
  `docs` no existía en el estado persistido
- **THEN** la salida reporta `state:STALE`, `impact:minor` y `recommendedAction:continue`
- **AND** `changedAreas` contiene `docs` y `materialReasons` es `[]`

#### Scenario: Un área raíz eliminada es material

- **WHEN** desaparece un área de raíz porque se elimina su último archivo, por ejemplo `lib/x.js`
  como única entrada del área `lib`
- **THEN** la salida reporta `impact:material` y `recommendedAction:regenerate`
- **AND** `materialReasons` incluye `area raiz eliminada: lib`

#### Scenario: Los archivos ignorados y el outputDir no afectan el estado

- **WHEN** se agrega un archivo cubierto por `DEFAULT_IGNORES`, por ejemplo `dist/x.js`, o un archivo
  dentro de `docs/technical-discovery/` (el `outputDir` del discovery)
- **THEN** la salida reporta `state:READY`, `impact:none` y `recommendedAction:continue`
- **AND** `materialReasons`, `changedAreas` y `notes` quedan vacíos

#### Scenario: MISSING y PARTIAL recomiendan generar o completar

- **WHEN** faltan todos o parte de los documentos esperados del seed
- **THEN** la salida reporta `state:MISSING` con `recommendedAction:generate`, o `state:PARTIAL` con
  `recommendedAction:complete`, según el caso
- **AND** `impact` es `none` y `changedAreas`, `materialReasons`, `notes` y `affectedDocs` son `[]`

#### Scenario: Sin estado persistido el resultado es material con arreglos vacíos

- **WHEN** no existe `.discovery-state.json` o el estado existente no declara `hash`
- **THEN** la salida reporta `state:STALE`, `impact:material` y `recommendedAction:regenerate`
- **AND** `changedAreas`, `materialReasons`, `notes` y `affectedDocs` son todos `[]`
- **AND** el comando NO SHALL atribuir materialidad por archivo ni por área

#### Scenario: Sin fileHashes previos el resultado es minor con la nota exacta

- **WHEN** el estado previo no tiene `fileHashes` y, tras cambiar contenido, no hay áreas detectables
  por hashes
- **THEN** la salida reporta `impact:minor` y `recommendedAction:continue`
- **AND** `notes` contiene el texto exacto
  `estado previo sin hashes por archivo: el cambio de contenido no se puede atribuir a un area`

#### Scenario: Un estado persistido sin ruleVersion conserva el comportamiento previo

- **WHEN** el estado persistido no declara `ruleVersion: 2` (estado legacy)
- **THEN** la comparación usa la regla cruda, byte-idéntica al comportamiento previo
- **AND** un estado legacy que sólo difiere en el valor de `version` de primer nivel del
  `package.json` de la raíz sigue reportando `impact:material` y `recommendedAction:regenerate`
- **AND** el comando no migra ni reescribe el estado, y los archivos del proyecto quedan idénticos

#### Scenario: Version no-string o JSON inválido se hashea crudo

- **WHEN** el `package.json` de la raíz no parsea como JSON, o su clave `version` de primer nivel no
  es un string
- **THEN** el contenido se hashea crudo, sin normalización
- **AND** si el contenido difiere del persistido, la salida reporta `impact:material` y
  `recommendedAction:regenerate`, con `archivo material modificado: package.json` en
  `materialReasons`

#### Scenario: discovery --check no modifica archivos

- **WHEN** se ejecuta `ancleto discovery --check` sobre un proyecto con seed y estado persistidos
- **THEN** los bytes y el `mtime` de los archivos del proyecto, incluidos el seed, el estado y el
  `seed-map.json`, quedan idénticos antes y después
- **AND** sin `--gate`, el exit code es 0 y la salida sigue siendo JSON con `schemaVersion: 2`

#### Scenario: Un cambio efímero solamente en un estado ruleVersion:2 es READY sin escrituras

- **WHEN** el estado persistido declara `ruleVersion: 2` y sus `sources` y `fileHashes` incluyen rutas
  efímeras como `.ancleto/memory.db`, `.ancleto/memory.db-wal` y `.discovery-map.json`, y el árbol
  actual cambia sólo en esas rutas
- **THEN** la salida reporta `state:READY`, `impact:none` y `recommendedAction:continue`
- **AND** `changedAreas`, `materialReasons` y `notes` son `[]`, y `affectedDocs` es `[]`
- **AND** los bytes y el `mtime` del seed, del estado, del `seed-map.json` y del `.discovery-map.json`
  quedan idénticos antes y después

#### Scenario: Un cambio efímero junto con un cambio real en src es minor con el área src

- **WHEN** el estado persistido incluye rutas efímeras y, respecto del estado, cambia una ruta
  efímera y un archivo existente no material bajo `src`, por ejemplo `src/app.js`
- **THEN** la salida reporta `state:STALE`, `impact:minor` y `recommendedAction:continue`
- **AND** `changedAreas` es exactamente `['src']` y no incluye `.ancleto` ni `.discovery-map.json`
- **AND** `materialReasons` es `[]`

#### Scenario: Un archivo efímero nuevo deja el estado READY

- **WHEN** aparece un archivo efímero nuevo, por ejemplo `.ancleto/memory.db-wal`, que no estaba en
  `sources` del estado persistido
- **THEN** la salida reporta `state:READY`, `impact:none` y `recommendedAction:continue`
- **AND** `changedAreas`, `materialReasons`, `notes` y `affectedDocs` son `[]`

#### Scenario: La eliminación del área .ancleto completa deja el estado READY

- **WHEN** el estado persistido lista `.ancleto/memory.db` y `.ancleto/memory.db-wal` y ambos
  desaparecen del árbol, de modo que el área `.ancleto` queda sin archivos
- **THEN** la salida reporta `state:READY`, `impact:none` y `recommendedAction:continue`
- **AND** `changedAreas` y `materialReasons` son `[]`
- **AND** no aparecen `area raiz eliminada: .ancleto` ni
  `area raiz eliminada: .discovery-map.json`

#### Scenario: Un estado legacy sin fileHashes con churn efímero sigue minor con materialReasons vacío

- **WHEN** el estado persistido es `version: 1` sin `fileHashes` y el único cambio del árbol es en
  rutas efímeras como `.ancleto/memory.db`
- **THEN** la salida reporta `state:STALE`, `impact:minor` y `recommendedAction:continue`
- **AND** `materialReasons` es `[]` y `changedAreas` es `[]`
- **AND** `notes` contiene el texto exacto
  `estado previo sin hashes por archivo: el cambio de contenido no se puede atribuir a un area`
- **AND** el estado no se reporta como `READY` ni como material

#### Scenario: Las rutas con nombre parecido a .ancleto no son efímeras

- **WHEN** el estado y el árbol incluyen `.ancletorc`, `.ancleto-notes.md` y `src/ancleto/x.js`,
  ninguno cubierto por `DEFAULT_IGNORES`, y cambia el contenido de uno de ellos
- **THEN** ninguna de esas rutas se considera efímera
- **AND** la salida reporta `state:STALE`, `impact:minor` y `recommendedAction:continue`
- **AND** `changedAreas` contiene el área de la ruta modificada (`.ancletorc`, `.ancleto-notes.md` o
  `src`, según el caso)

#### Scenario: Un cambio arquitectónico real sigue siendo material con rutas efímeras presentes

- **WHEN** el estado incluye rutas efímeras y se elimina un archivo material como `Dockerfile`,
  mientras alguna ruta efímera también cambia
- **THEN** la salida reporta `impact:material` y `recommendedAction:regenerate`
- **AND** `materialReasons` incluye `archivo material eliminado: Dockerfile`

#### Scenario: Un bump de version bajo ruleVersion:2 con rutas efímeras presentes sigue READY

- **WHEN** el estado persistido declara `ruleVersion: 2`, incluye rutas efímeras y el único cambio
  real del árbol es el valor de la clave `version` de primer nivel del `package.json` de la raíz
- **THEN** la salida reporta `state:READY`, `impact:none` y `recommendedAction:continue`
- **AND** `changedAreas`, `materialReasons`, `notes` y `affectedDocs` quedan vacíos

#### Scenario: El seed-map presente y affectedDocs conservan su contrato con rutas efímeras

- **WHEN** el estado sólo cambió en rutas efímeras y existe un `seed-map.json` válido en el
  directorio de salida cuyos documentos mapean a las áreas `.ancleto` o `.discovery-map.json`
- **THEN** la salida reporta `seedMapPresent:true` y `affectedDocs:[]`
- **AND** `changedAreas` es `[]`

#### Scenario: Un cambio de contenido bajo documentation es READY

- **WHEN** el estado persistido incluye rutas bajo `documentation/` y cambia sólo el contenido de una
  de ellas
- **THEN** la salida reporta `state:READY`, `impact:none` y `recommendedAction:continue`
- **AND** `changedAreas`, `materialReasons`, `notes` y `affectedDocs` son `[]`

#### Scenario: La ausencia completa de documentation en un clon fresco deja el estado READY

- **WHEN** el estado persistido lista rutas bajo `documentation/` y esas rutas no existen en el árbol
  actual, como en un clon fresco
- **THEN** la salida reporta `state:READY`, `impact:none` y `recommendedAction:continue`
- **AND** `materialReasons` no contiene `area raiz eliminada: documentation`
- **AND** `changedAreas`, `materialReasons`, `notes` y `affectedDocs` son `[]`

#### Scenario: Un cambio de contenido bajo audit logs es READY

- **WHEN** el estado persistido incluye rutas bajo `audit logs/` y cambia sólo el contenido de una de
  ellas
- **THEN** la salida reporta `state:READY`, `impact:none` y `recommendedAction:continue`
- **AND** `changedAreas`, `materialReasons`, `notes` y `affectedDocs` son `[]`

#### Scenario: La ausencia completa de audit logs en un clon fresco deja el estado READY

- **WHEN** el estado persistido lista rutas bajo `audit logs/` y esas rutas no existen en el árbol
  actual, como en un clon fresco
- **THEN** la salida reporta `state:READY`, `impact:none` y `recommendedAction:continue`
- **AND** `materialReasons` no contiene `area raiz eliminada: audit logs`
- **AND** `changedAreas`, `materialReasons`, `notes` y `affectedDocs` son `[]`

#### Scenario: Las rutas con nombre parecido a documentation no son efímeras

- **WHEN** cambia el contenido de `docs/documentation/x.md`, `documentation-extra/x.md` o
  `src/documentation/x.js`, ninguna anclada a la raíz como directorio efímero
- **THEN** ninguna de esas rutas se considera efímera
- **AND** la salida reporta `state:STALE`, `impact:minor` y `recommendedAction:continue`
- **AND** `changedAreas` contiene el área de la ruta modificada (`docs`, `documentation-extra` o
  `src`, según el caso)

#### Scenario: Un cambio real junto con churn de documentation y audit logs es minor con el área real

- **WHEN** el estado persistido incluye rutas bajo `documentation/` y `audit logs/`, cambia contenido
  en ambas áreas y además se modifica un archivo no material existente bajo `src`, por ejemplo
  `src/app.js`
- **THEN** la salida reporta `state:STALE`, `impact:minor` y `recommendedAction:continue`
- **AND** `changedAreas` es exactamente `['src']`
- **AND** `materialReasons` es `[]`

#### Scenario: Los cambios de contenido en docs y aspec siguen contando como frescura

- **WHEN** cambia el contenido de un archivo existente bajo `docs/` o bajo `aspec/`
- **THEN** la salida reporta `state:STALE`, `impact:minor` y `recommendedAction:continue`
- **AND** `changedAreas` contiene `docs` o `aspec`, según el caso
- **AND** `materialReasons` es `[]`

#### Scenario: El estado persistido sigue listando documentation y audit logs en sources

- **WHEN** el estado persistido fue generado con el writer sin cambios e incluye rutas bajo
  `documentation/` y `audit logs/` en `sources` y en `fileHashes`
- **THEN** el estado conserva esas entradas crudas y completas
- **AND** `discovery --check` las excluye del cálculo de frescura sin haberlas borrado del estado
- **AND** el comando no reescribe ni migra el estado

#### Scenario: Sin --gate el comando conserva el comportamiento advisory

- **WHEN** se ejecuta `ancleto discovery --check` sin `--gate` en un estado bloqueante como `STALE`
  con `impact:material` o `MISSING`
- **THEN** sale con exit code 0 y la salida mantiene el contrato JSON actual
- **AND** `--allow-stale` sin `--gate` no modifica el exit code ni la salida

#### Scenario: --gate falla ante STALE material o seed ausente

- **WHEN** se ejecuta `ancleto discovery --check --gate` sobre un proyecto en `STALE` con
  `impact:material` o en estado `MISSING`
- **THEN** el comando sale con exit code no-cero
- **AND** la salida JSON se imprime igual que sin `--gate` y el comando no escribe archivos

#### Scenario: --gate no bloquea en READY, STALE minor ni PARTIAL

- **WHEN** se ejecuta `ancleto discovery --check --gate` sobre un proyecto en `READY`, `STALE` con
  `impact:minor` o `PARTIAL`
- **THEN** el comando sale con exit code 0

#### Scenario: --gate --allow-stale sale 0 y deja constancia del estado aceptado

- **WHEN** se ejecuta `ancleto discovery --check --gate --allow-stale` sobre un proyecto en un estado
  que `--gate` bloquearía
- **THEN** el comando sale con exit code 0
- **AND** la salida JSON incluye `acknowledged: true`
- **AND** la salida JSON se imprime igual que sin los flags y el comando no escribe archivos
