# Plugin always-on de OpenCode — `ancleto guard`

Shim minimalista y **always-on** que conecta OpenCode con `ancleto guard` (Capa 1
determinista). La configuración del repositorio lo referencia en `opencode.json`
(`"plugins": ["./plugins/opencode"]`) y `ancleto install` / `ancleto upgrade` del host
`opencode` lo materializan de forma idempotente en `.opencode/plugins/ancleto-guard.js`
(OpenCode autodescubre `.opencode/plugins/`). `ancleto check` detecta su ausencia o
drift de contenido.

## Qué hace

- Hook `tool.execute.before` (V1 `server()` y V2 `setup()`): intercepta solo tools
  de shell (`bash`/`shell`) e invoca el entry JS de `ancleto guard` con Node y
  `shell: false`, pasando `guard --json --command <comando>` como argv array. El
  runner se resuelve con `process.execPath` en un host Node; en runtimes Bun o
  binarios compilados (como `opencode.exe`) usa `ANCLETO_NODE` si está definido o
  `node`/`node.exe` del `PATH`. El comando evaluado nunca se interpreta en un shell
  ni se ejecuta.
- Si el guard bloquea (exit code 1 con payload JSON válido de reglas), lanza un error
  estructurado con las reglas bloqueantes y el comando evaluado (propiedades `code`,
  `command`, `rules` y `report`), y bloquea la tool; si sale 0, deja pasar sin cambios.
- **Fail-open**: si el entry de `ancleto guard` no está disponible, falla el spawn,
  el exit code no corresponde a un bloqueo estructurado, o la salida es inválida o
  sin reglas bloqueantes, avisa por `console.warn` y no bloquea.
- No reimplementa las cinco reglas: toda la evaluación vive en `ancleto guard`
  (0 turnos LLM; la evaluación determinista es sub-milisegundo y el overhead real
  por comando es el arranque del proceso Node).
- **Frescura del seed acotada**: la regla `seed-stale-material` solo bloquea con
  `ancleto guard --gate` o en operaciones de release/archivo (`git push`,
  `npm publish`, `ancleto archive`, `ancleto state transition archive`);
  operaciones de desarrollo como `git commit` o `git tag` no se bloquean.
  Comandos de lectura/test/lint/build (`node --version`, `npm test`,
  `git status --short`, `ancleto discovery --check`) pasan aunque el seed esté
  `STALE` material o `MISSING`, que se reporta como hallazgo no bloqueante.
- Hook de finalización `tool.execute.after` (V1 `server()` y V2 `setup()`) **fail-open**:
  si el comando ejecutado coincide con un comando de validación declarado en
  `PRODUCT.md` → `## Project Commands`, registra su resultado en el Validation Ledger
  del change activo vía core (`src/core/validation-ledger.js`); sin turnos LLM, sin
  red y sin alterar la salida ni el exit code del comando. Cualquier error del CLI o
  del ledger se ignora y nunca bloquea.
- Expone `state next` (`stateNext`) de forma read-only delegando en `ancleto state
  next --json` (timeout acotado), sin invocar al modelo ni acceder a red.
- No muta el system prompt ni las definiciones de tools (sin hooks de transformación
  de prompt/tools), preservando el prompt cache de OpenCode; no inyecta texto
  dinámico, estado ni timestamps en el prefijo cacheado.
- No escribe `.ancleto/memory.db` ni `opencode.json`; el único registro opcional es
  el `validation-ledger.json` del change activo.

## `ancleto guard`

- **Propósito**: gate determinista y read-only con 5 reglas (validación declarativa,
  commit acotado/no-push/ramas protegidas, comandos destructivos, idioma y keywords
  de artifacts, frescura del seed).
- **Uso**: `ancleto guard --json`, `ancleto guard --gate`, `ancleto guard --help`,
  `ancleto guard --command "<cmd>"`. `--gate` hace bloqueante la frescura
  `MISSING`/`STALE material`; sin `--gate` solo bloquea en operaciones de
  cierre/archivo/release.
- **Exit codes**: `0` cuando pasa, no-cero cuando bloquea. `--json` emite JSON parseable
  (`version`, `status`, `rules[]` con `findings[]`).

## Requisitos y activación

Requisitos: el entry JS de `@ancleto/spec` (`src/cli/index.js`) disponible junto al
plugin (repo), en `node_modules/@ancleto/spec` del proyecto, o indicando
`ANCLETO_GUARD_BIN` / la opción `bin` (ruta al entry JS, directorio del paquete o bin).
El runner de Node se resuelve automáticamente (`process.execPath` en Node,
`ANCLETO_NODE` o `node` del `PATH` en hosts Bun/compilados).
Si el entry no se encuentra, el plugin falla abierto con aviso y no bloquea. OpenCode
1.18.29+ (entrypoint compatible V1) o OpenCode 2.x (entrypoint V2 `setup`).

La activación es siempre activa para el host OpenCode: el repo declara el plugin en
`opencode.json`, y `ancleto install` / `ancleto upgrade` materializan
`.opencode/plugins/ancleto-guard.js` (sin reescribir la configuración del usuario):

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    "./plugins/opencode"
  ]
}
```

## Overhead y latencia

La evaluación determinista de las 5 reglas (`evaluateGuard`) es sub-milisegundo y no
invoca al modelo (0 turnos LLM, sin acceso a red). El overhead real por comando
corresponde al arranque de un proceso `node` más la evaluación pura: el hook siempre
spawnea `ancleto guard --json`, porque el plugin no reimplementa reglas.

Medición local aproximada en este host win32 / PowerShell 5.1 / Node 24 (7 corridas
de arranque en frío y 5 del CLI completo; valores orientativos, no una promesa):

- arranque de `node -e "0"`: ~44–70 ms (promedio ~57 ms);
- `node src/cli/index.js guard --json --command "echo ok"` completo: ~358–437 ms
  (promedio ~392 ms), incluyendo el chequeo de frescura del seed.

El objetivo de diseño es overhead acotado (un proceso Node + evaluación pura), sin
trabajo adicional por comando ni lecturas extra de `PRODUCT.md`; cualquier valor en
milisegundos es una medición real del entorno, no un contrato.

El hook `tool.execute.after` solo agrega trabajo cuando el comando coincide con una
validación declarada en `PRODUCT.md` → `## Project Commands`; el resto de los comandos
no abre el ledger. La consulta `stateNext` (`ancleto state next --json`) es determinista
y se mide como objetivo < 50 ms en el repositorio (verificado por test), sin spawn de
llamadas LLM ni acceso a red.

## Cómo desactivarlo

- Quitar `"./plugins/opencode"` de `plugins` en `opencode.json(c)` (o borrar la
  copia `.opencode/plugins/ancleto-guard.js`).
- Opcional por configuración: `{ "package": "./plugins/opencode", "options": { "enabled": false } }`
  (también corta la activación sin desinstalar el archivo; desactiva los hooks `before` y `after`).

No modifica `AGENTS.md`, prompts de agentes ni definiciones de tools.
