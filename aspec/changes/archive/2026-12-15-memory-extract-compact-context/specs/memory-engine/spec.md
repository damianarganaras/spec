# Spec delta: memory-extract-compact-context — memory-engine

## ADDED Requirements

### Requirement: Working-context compacto con críticas en prosa e índice de reglas activas

El render de `<ProjectMemoryRules>` en `buildWorkingContext` SHALL renderizar las reglas activas del
scope inyectado en dos formas dentro del mismo bloque XML: las reglas declaradas en `required`
(críticas) SHALL conservar su prosa completa, y el resto de las reglas activas SHALL renderizarse
como una entrada de índice compacta con la forma `- [memory_key]` sin prosa ni bloque `refs:`.

La estructura XML del bloque (`<ProjectMemoryRules>`, etiqueta de datos no confiables y cierre
`</ProjectMemoryRules>`), el orden determinístico de inyección, el filtro por scope y la política de
refresh del working-context SHALL conservarse sin cambios. El wrapper público
`renderWorkingContextBlock` SHALL seguir canalizando el render por `buildWorkingContext`.

Mientras el índice compacto quepa en el presupuesto resuelto, el render NO SHALL omitir ninguna
regla activa del scope: toda regla activa SHALL aparecer al menos con su `memory_key`. Las reglas
críticas SHALL seguir siendo fail-closed: si no existen como `rule` activa del scope o no entran en
el presupuesto como prosa completa, la generación SHALL fallar con un error que nombre la
`memory_key`. El contenido almacenado de los nodos NO SHALL modificarse.

#### Scenario: Una regla no crítica se renderiza como índice compacto

- **WHEN** una regla activa del scope inyectado no está declarada en `memory.criticalKeys` y tiene prosa en su `content`
- **THEN** el bloque `<ProjectMemoryRules>` la muestra como `- [memory_key]` sin su prosa
- **AND** el `content` almacenado del nodo sigue intacto

#### Scenario: Las reglas críticas conservan su prosa completa

- **WHEN** una regla activa del scope inyectado está declarada en `memory.criticalKeys` y tiene prosa en su `content`
- **THEN** el bloque `<ProjectMemoryRules>` la renderiza con su prosa completa
- **AND** aparece antes que las entradas del índice compacto en el orden determinístico de inyección

#### Scenario: Las reglas activas no se truncan en silencio con el presupuesto por defecto

- **WHEN** un proyecto tiene reglas activas del scope que exceden el presupuesto si se renderizaran con prosa completa, pero cuyo índice compacto entra en el presupuesto por defecto de 4000 tokens
- **THEN** el bloque incluye las `memory_key` de todas las reglas activas del scope
- **AND** las no críticas aparecen como entradas `- [memory_key]` sin prosa
- **AND** el bloque no excede `maxTokens × CHARS_PER_TOKEN`

#### Scenario: El bloque sigue siendo XML bien formado y determinístico

- **WHEN** se construye el bloque con reglas críticas y no críticas
- **THEN** el bloque empieza con `<ProjectMemoryRules>` y cierra con `</ProjectMemoryRules>`
- **AND** dos construcciones consecutivas sobre el mismo estado producen el mismo bloque

#### Scenario: En modo sin tope todas las reglas activas aparecen

- **WHEN** el presupuesto resuelto es `0` o `"unlimited"`
- **THEN** el bloque incluye las `memory_key` de todas las reglas activas del scope
- **AND** las críticas se muestran en prosa completa y el resto como índice compacto
- **AND** no se emite `<ContextOverflowWarning>`

#### Scenario: El wrapper público del render no cambia

- **WHEN** un consumidor invoca `renderWorkingContextBlock` o `writeWorkingContext`
- **THEN** el render se canaliza por `buildWorkingContext`
- **AND** la ruta de escritura y la política de refresh del working-context se mantienen sin cambios

### Requirement: Compatibilidad del MCP `ancleto-memory` con el working-context compacto

El servidor MCP `ancleto-memory` SHALL conservar exactamente sus 3 tools —`searchMemory`,
`recordRule` y `recordDecision`— con sus nombres, argumentos y semánticas vigentes. La compactación
del working-context y la exposición de operaciones por CLI NO SHALL cambiar el contrato MCP: las
escrituras MCP SHALL seguir refrescando el working-context con la misma política y la lectura MCP
SHALL conservar el preview por defecto y la expansión completa de `searchMemory`.

#### Scenario: El MCP conserva sus tres tools

- **WHEN** se lista el catálogo de tools del servidor MCP `ancleto-memory`
- **THEN** contiene exactamente `searchMemory`, `recordRule` y `recordDecision`
- **AND** ninguna tool fue renombrada, eliminada ni reemplazada

#### Scenario: Las escrituras MCP siguen refrescando el working-context

- **WHEN** una tool MCP de escritura registra un nodo que afecta el bloque proactivo
- **THEN** el working-context se refresca mediante `renderWorkingContextBlock` / `buildWorkingContext`
- **AND** el bloque resultante usa el formato compacto

#### Scenario: `searchMemory` MCP conserva su contrato de lectura

- **WHEN** se invoca la tool MCP `searchMemory` sin `expand` y luego con `expand: true`
- **THEN** el modo por defecto devuelve el preview con `content_truncated`
- **AND** `expand: true` devuelve el `content` completo del nodo

## MODIFIED Requirements

### Requirement: Invariancia de la firma y del comportamiento por defecto de `buildWorkingContext`

La compactación del render de `<ProjectMemoryRules>` NO SHALL cambiar la firma pública de
`buildWorkingContext` ni su comportamiento por defecto: la firma SHALL seguir siendo
`(scope, maxTokens = MAX_TOKENS, cwd = process.cwd(), { required = [] } = {})`, el parámetro `cwd`
SHALL conservar el default `process.cwd()`, y cuando exista un resumen de topología en la raíz
recibida el bloque SHALL anteponer `<ProjectTopology>` a `<ProjectMemoryRules>`. Cuando no exista
topología, el bloque SHALL empezar con `<ProjectMemoryRules>` si hay reglas activas y SHALL devolver
`null` cuando no hay reglas activas. La corrección de aislamiento SHALL vivir exclusivamente en los
tests. El formato interno de las reglas dentro de `<ProjectMemoryRules>` se rige por
`Working-context compacto con críticas en prosa e índice de reglas activas`.

#### Scenario: La firma pública se conserva

- **WHEN** un llamador invoca `buildWorkingContext(scope, maxTokens, cwd, { required })` con los argumentos vigentes
- **THEN** la función acepta la misma cantidad y forma de argumentos
- **AND** el cuarto argumento sigue siendo opcional

#### Scenario: La llamada sin raíz explícita conserva el default

- **WHEN** se invoca `buildWorkingContext(scope)` sin el tercer argumento
- **THEN** la topología se lee desde `process.cwd()`, sin cambios de comportamiento

#### Scenario: La topología sigue precediendo al bloque de reglas

- **WHEN** la raíz recibida contiene un `.discovery-map.json` válido
- **THEN** el bloque resultante empieza con `<ProjectTopology>`
- **AND** `<ProjectMemoryRules>` aparece después de `<ProjectTopology>`

#### Scenario: Sin topología el bloque de reglas encabeza

- **WHEN** la raíz recibida no contiene un `.discovery-map.json` válido
- **THEN** el bloque resultante empieza con `<ProjectMemoryRules>` cuando hay reglas activas
- **AND** es `null` cuando no hay reglas activas

### Requirement: Aviso de overflow accionable para el orquestador

El `<ContextOverflowWarning>` emitido por `buildWorkingContext` SHALL nombrar únicamente capacidades
que el orquestador tiene: SHALL indicar que se delegue un Recall a `@memory-keeper` con el topic de
la tarea. El texto del aviso NO SHALL mencionar `searchMemory`.

El presupuesto del bloque SHALL ser configurable. El render SHALL resolver un `maxTokens` efectivo
con esta precedencia: (1) la variable de entorno `ANCLETO_WORKING_CONTEXT_TOKENS`, cuando está
definida y no vacía; (2) `memory.maxTokens` de `.ancletorc`; (3) el default de 4000 tokens. Los
valores `0` o `"unlimited"` NO SHALL aplicarse al default. La lectura de la configuración SHALL ser
tolerante: NO SHALL lanzar y NO SHALL impedir el render.

Cuando el presupuesto resuelto es `0` o `"unlimited"`, el bloque SHALL incluir todas las `memory_key`
activas del scope, el bloque NO SHALL emitir `<ContextOverflowWarning>` ni el registro de reglas
omitidas por consola, y el presupuesto NO SHALL aplicarse. El modo sin tope SHALL ser un estado
explícito del render y NO SHALL confundirse con un presupuesto finito por debajo del piso
estructural.

El bloque completo `<ProjectMemoryRules>` —wrapper, etiqueta de datos no confiables, reglas
incluidas y `<ContextOverflowWarning>`— SHALL respetar el presupuesto `maxTokens × CHARS_PER_TOKEN`
cuando el presupuesto es finito. Antes de cortar entradas del índice compacto, el render SHALL
reservar para el aviso `min(1.500, 15% de maxChars)` caracteres, acotado a `maxChars`. Por debajo
del piso que exige el wrapper y el aviso mínimo, el render NO SHALL incluir reglas y SHALL conservar
un bloque XML bien formado.

Con el render compacto, el aviso y el corte SHALL aplicar sólo cuando ni siquiera el índice compacto
con todas las `memory_key` activas no requeridas entra en el presupuesto (límites extremos). Antes
de cortar entradas del índice, las reglas críticas declaradas en `required` SHALL tener su prosa
completa reservada; si una requerida no entra, la generación SHALL fallar. Las reglas no requeridas
que no entren como entrada de índice SHALL ser las únicas omitidas y las únicas objeto del aviso.

El aviso SHALL conservar el conteo de reglas omitidas y el registro por consola, y SHALL nombrar las
`memory_key` de las reglas omitidas en el mismo orden determinístico de inyección, hasta un tope de
40 claves. Si la reserva de caracteres o el tope dejan claves sin listar, el aviso SHALL agregar el
sufijo `+N`, donde `N` es la cantidad de reglas omitidas que no se listaron. El orden de las claves
listadas SHALL ser el orden determinístico de inyección.

Las reglas declaradas en `required` NO SHALL contarse como omitidas ni listarse en el aviso: o se
incluyen su prosa completa, o la generación falla. El aviso SHALL gobernar únicamente las reglas no
requeridas que no entran en el presupuesto.

Para una configuración, un entorno y un estado de BD fijos, el bloque renderizado y el conjunto de
reglas omitidas SHALL ser determinísticos.

#### Scenario: El aviso apunta a la delegación accionable

- **WHEN** el bloque de reglas se trunca por el límite de tamaño
- **THEN** el `<ContextOverflowWarning>` indica delegar un Recall a `@memory-keeper` con el topic de la tarea
- **AND** conserva la cantidad de reglas omitidas en el texto

#### Scenario: El aviso no nombra una tool ausente

- **WHEN** se genera el `<ContextOverflowWarning>`
- **THEN** el texto no menciona `searchMemory`
- **AND** un test asevera esa ausencia

#### Scenario: El resto del aviso no cambia

- **WHEN** se trunca el bloque de reglas
- **THEN** el aviso se registra por consola con el conteo de reglas omitidas
- **AND** el recorte sigue gobernado por el presupuesto resuelto y `CHARS_PER_TOKEN`

#### Scenario: El presupuesto incluye el aviso

- **WHEN** se construye el bloque con un presupuesto finito que cubre el piso fijo del wrapper y del aviso mínimo
- **THEN** la longitud total del bloque `<ProjectMemoryRules>`, incluido el `<ContextOverflowWarning>`, es menor o igual a `maxTokens × CHARS_PER_TOKEN`
- **AND** el aviso no desborda el presupuesto que reservó

#### Scenario: Las claves omitidas se listan

- **WHEN** el bloque se trunca en un límite extremo y hay reglas no requeridas omitidas
- **THEN** el `<ContextOverflowWarning>` incluye las `memory_key` de las reglas omitidas
- **AND** las lista en el orden determinístico de inyección

#### Scenario: El tope se señala con +N

- **WHEN** hay más de 40 reglas omitidas, o la reserva de caracteres no alcanza para listarlas todas
- **THEN** el aviso lista como máximo las claves que caben en el tope y en la reserva
- **AND** agrega el sufijo `+N` con la cantidad de reglas omitidas no listadas

#### Scenario: Una regla requerida no aparece como omitida

- **WHEN** el bloque se construye con `required` y hay reglas no requeridas que no entran en el presupuesto
- **THEN** el aviso lista únicamente las `memory_key` omitidas no requeridas
- **AND** ninguna `memory_key` declarada en `required` aparece en el aviso ni en el conteo

#### Scenario: Con el presupuesto normal no hay reglas omitidas

- **WHEN** el presupuesto efectivo alcanza para las reglas críticas en prosa y el índice compacto de todas las reglas activas no críticas
- **THEN** el bloque incluye todas las `memory_key` activas del scope
- **AND** no se emite `<ContextOverflowWarning>` ni registro de reglas omitidas

#### Scenario: Un límite extremo conserva el aviso literal

- **WHEN** el presupuesto finito no alcanza ni para el índice compacto de las reglas activas no críticas
- **THEN** el bloque conserva un `<ContextOverflowWarning>` con el literal `rules omitted.`
- **AND** el texto no menciona `searchMemory`

#### Scenario: El default es de 4.000 tokens

- **WHEN** no hay `ANCLETO_WORKING_CONTEXT_TOKENS` ni `memory.maxTokens` en `.ancletorc`
- **THEN** el presupuesto efectivo es de 4000 tokens
- **AND** el bloque `<ProjectMemoryRules>` no excede 16.000 caracteres

#### Scenario: La configuración del proyecto fija el presupuesto

- **WHEN** `.ancletorc` declara `memory.maxTokens` con un entero positivo
- **THEN** el presupuesto efectivo es ese entero
- **AND** el corte y la reserva del aviso se calculan sobre `maxTokens × 4`

#### Scenario: El override de entorno prevalece sobre el proyecto

- **WHEN** `ANCLETO_WORKING_CONTEXT_TOKENS` está definida con un valor válido y `.ancletorc` también declara `memory.maxTokens`
- **THEN** el presupuesto efectivo es el del entorno
- **AND** `memory.maxTokens` no se aplica

#### Scenario: Un valor inválido o ausente cae al default

- **WHEN** el valor del entorno o de `.ancletorc` es no entero, negativo, no numérico o de tipo inesperado, o la configuración no existe
- **THEN** el presupuesto efectivo es de 4000 tokens
- **AND** el render no falla ni lanza por la configuración

#### Scenario: Sin tope se incluyen todas las reglas

- **WHEN** el presupuesto resuelto es `0` o `"unlimited"` y las reglas activas exceden cualquier presupuesto finito
- **THEN** el bloque incluye todas las `memory_key` activas del scope
- **AND** el bloque es XML bien formado
- **AND** no se emite `<ContextOverflowWarning>` ni el registro de reglas omitidas por consola

#### Scenario: Determinismo con presupuesto configurado

- **WHEN** se renderiza dos veces el bloque con la misma configuración, el mismo entorno y un estado de BD sin cambios
- **THEN** el bloque y el conjunto de reglas incluidas son idénticos

### Requirement: Render del bloque proactivo sin el bloque `refs:`

El render de `<ProjectMemoryRules>` en `buildWorkingContext` NO SHALL mostrar el bloque `refs:`
completo —la línea `refs:` y sus entradas— en ninguna regla. Para las reglas críticas
(`required`) SHALL mostrar sólo la **prosa** de su `content`; para las reglas activas no críticas
SHALL mostrar únicamente la entrada de índice compacta `- [memory_key]`, sin prosa y sin `refs:`.

El `content` **almacenado** SHALL permanecer intacto con sus refs: el recorte SHALL aplicarse
únicamente en el render del bloque proactivo y NO SHALL persistirse ni propagarse a otras salidas.
La lectura de operador, `export`, `list`, las tools MCP y `searchMemory` con `expand: true` —que
devuelve el `content` byte a byte— NO SHALL cambiar. El modo preview por defecto de `searchMemory`
conserva su contrato existente. Las refs se resuelven bajo demanda y NO SHALL consumir el
presupuesto fijo (`maxChars`) del bloque. El orden determinístico, el filtro de nodos, la
compactación y el `<ContextOverflowWarning>` de límites extremos SHALL conservarse.

#### Scenario: Una regla crítica con `refs:` se renderiza como prosa sin el bloque

- **WHEN** una regla activa crítica del scope inyectado tiene un `content` compuesto por prosa seguida de un bloque `refs:` válido
- **THEN** el bloque `<ProjectMemoryRules>` muestra la prosa de esa regla
- **AND** el bloque NO muestra la línea `refs:` ni sus entradas
- **AND** el `content` almacenado del nodo sigue conteniendo el bloque `refs:`

#### Scenario: Una regla no crítica con `refs:` se renderiza como índice compacto

- **WHEN** una regla activa no crítica del scope inyectado tiene un `content` con prosa y un bloque `refs:` válido
- **THEN** el bloque `<ProjectMemoryRules>` la muestra como `- [memory_key]`
- **AND** no muestra su prosa ni la línea `refs:` ni sus entradas
- **AND** el `content` almacenado del nodo sigue conteniendo su prosa y el bloque `refs:`

#### Scenario: La ausencia de `refs:` no altera el formato compacto

- **WHEN** una regla activa no crítica del scope inyectado tiene un `content` sin bloque `refs:`
- **THEN** el bloque `<ProjectMemoryRules>` la renderiza como `- [memory_key]`
- **AND** no agrega ni quita texto a la entrada del índice

#### Scenario: Las demás salidas conservan las refs

- **WHEN** se lee el mismo nodo por `export`, `list`, las tools MCP o `searchMemory` con `expand: true`
- **THEN** el `content` devuelto incluye su bloque `refs:`
- **AND** el orden, el filtro y el aviso de truncamiento del bloque proactivo no cambian

### Requirement: Conjunto crítico estable del working-context

La configuración del proyecto SHALL poder declarar un conjunto de `memory_key` críticas en
`.ancletorc`, bajo la clave aditiva `memory.criticalKeys`. El renderer del working-context SHALL leer
esa lista en sus dos puntos de render (`renderWorkingContextBlock` y `refreshWorkingContextOnWrite`)
y SHALL pasarla como `required` a `buildWorkingContext`. Las claves declaradas SHALL inyectarse
primero, en el orden declarado, sin que una regla no crítica pueda desplazarlas, y SHALL renderizarse
en prosa completa (fail-closed), mientras que las reglas activas no críticas se renderizan como
índice compacto `- [memory_key]` sin prosa.

La lectura SHALL ser tolerante: si la clave está ausente, no es un array o contiene entradas que no
son strings, el valor efectivo SHALL ser la lista vacía y el comportamiento SHALL ser el del render
compacto sin claves críticas.

Si una `memory_key` declarada no existe como `rule` activa del scope inyectado, o no entra en el
presupuesto como prosa completa, la generación SHALL fallar con un error que nombre la `memory_key`.
En la superficie explícita `ancleto memory context` (incluido `--out`) el proceso SHALL salir con
código distinto de cero y NO SHALL sobrescribir el archivo de working-context previo. El refresh de
lifecycle (`init`, `install`, `upgrade`) y la superficie on-write del MCP SHALL mantener el fallo
visible con `console.warn` nombrando la `memory_key` y NO SHALL escribir un bloque degradado; el
refresh on-write SHALL propagar el error de render a su llamador, y el llamador del MCP SHALL
registrarlo con `console.warn` y continuar best-effort. Las superficies que aplican una escritura y
refrescan el working-context como efecto derivado, `memory merge` y `memory consolidate --apply`,
SHALL salir con código distinto de cero cuando ese refresh falla por una clave crítica, y NO SHALL
reportar éxito con el bloque derivado desactualizado.

Este requirement NO SHALL alterar el literal de `Aviso de overflow accionable para el orquestador`:
el texto, el conteo, el tope de claves y los consumidores de `<ContextOverflowWarning>` permanecen
iguales para límites extremos.

#### Scenario: Las claves críticas se inyectan siempre primero

- **WHEN** `.ancletorc` declara `memory.criticalKeys` con claves que son `rule` activas del scope inyectado
- **THEN** esas reglas se ordenan al frente del bloque, en el orden declarado
- **AND** se renderizan en prosa completa

#### Scenario: Las reglas no críticas no desplazan a las críticas

- **WHEN** una regla no crítica tiene mayor prioridad de orden (por recencia o por `memory_key`) que una crítica
- **THEN** la crítica sigue apareciendo primero en el bloque
- **AND** la no crítica aparece como entrada `- [memory_key]` del índice compacto después de las críticas

#### Scenario: Una clave crítica faltante o que no entra en prosa falla

- **WHEN** una `memory_key` declarada en `memory.criticalKeys` no existe como `rule` activa del scope inyectado, está inactiva o no entra en el presupuesto de la construcción
- **THEN** la generación falla con un error que nombra esa `memory_key`
- **AND** no se escribe ni actualiza `.ancleto/working-context.md`

#### Scenario: La CLI explícita falla sin sobrescribir el archivo previo

- **WHEN** `ancleto memory context`, con o sin `--out`, encuentra el error de una clave crítica
- **THEN** el proceso termina con código distinto de cero
- **AND** el mensaje de error nombra la `memory_key`
- **AND** el archivo de working-context previo, si existía, queda sin cambios

#### Scenario: El lifecycle y el on-write advierten sin escribir un bloque degradado

- **WHEN** un refresh de lifecycle (`init`, `install`, `upgrade`) o el refresh on-write del MCP encuentra el error de una clave crítica
- **THEN** el refresh de lifecycle o el llamador del on-write emite `console.warn` nombrando la `memory_key`
- **AND** no se escribe un bloque degradado en el archivo de working-context

#### Scenario: Sin la clave de configuración rige el render compacto

- **WHEN** `memory.criticalKeys` está ausente, no es un array o es inválida
- **THEN** el valor efectivo es la lista vacía
- **AND** todas las reglas activas del scope se renderizan como índice compacto `- [memory_key]` en el orden determinístico vigente
- **AND** el aviso de overflow sigue disponible sólo para límites extremos
