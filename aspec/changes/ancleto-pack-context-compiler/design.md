# Design: `ancleto pack` (Context Compiler) y plugin `ancleto-guard.js` always-on

## 1. Arquitectura general

```
CLI (src/cli/index.js)
 ├── comando `pack` → src/cli/commands/pack.js   (parseo de flags, salida texto/JSON, exit codes)
 │        └── src/core/context-pack.js            (compilador determinista, secciones, presupuesto)
 │                 ├── src/core/affected-set.js
 │                 ├── src/core/discovery-freshness.js
 │                 ├── src/core/memory/engine.js
 │                 ├── src/core/machine-env.js
 │                 ├── src/core/guard.js (parseProjectCommands)
 │                 └── src/core/test-selection.js (si aplica)
 └── instalación/upgrade/check → assets por host (AGENT_TARGETS + installedPaths)
          └── host opencode: materializa plugins/opencode/ancleto-guard.js en .opencode/plugins/

OpenCode config del repo (opencode.json) → "plugins": ["./plugins/opencode"]
OpenCode runtime → hook tool.execute.before → ancleto guard --json --command <cmd>
```

Reglas:

- El plugin NO reimplementa las 5 reglas: ya delega en `ancleto guard` (`src/core/guard.js`).
- `src/core/context-pack.js` es lógica pura/injectable (lee filesystem/git mediante parámetros o
  helpers inyectables) para tests deterministas sin depender del árbol real.
- Cero dependencias de runtime nuevas en `package.json`.
- Todo path mostrado es relativo al root del proyecto y con separador `/`.

## 2. Activar el plugin OpenCode always-on

### 2.1 Configuración del repositorio

`opencode.json` (raíz) agrega:

```json
{
  "plugins": ["./plugins/opencode"]
}
```

OpenCode ya resuelve `plugins` por ruta al directorio del paquete (`plugins/opencode/package.json`
expone `ancleto-guard.js`). `plugins/opencode/README.md` y el README del repo documentan el wiring
como comportamiento por defecto y su opt-out (`options.enabled: false` o quitar la entrada).

### 2.2 Modelo de assets de `install`/`upgrade`/`check`

- `AGENT_TARGETS.opencode` suma la categoría `plugins` con destino `.opencode/plugins` (el archivo
  `ancleto-guard.js` se materializa como `.opencode/plugins/ancleto-guard.js`; OpenCode autodescubre
  `.opencode/plugins/`).
- `install` y `upgrade` para host `opencode` copian el asset desde el paquete (`plugins/opencode/`)
  y lo registran en `installedPaths` (nueva clave `plugins`), manteniendo idempotencia byte-a-byte
  y el flujo común de `installAssetFiles`.
- `ancleto check` valida contenido/ausencia del plugin materializado y reporta drift con el mismo
  formato que las otras categorías (`check*Content`), sin cambiar el exit code más allá del contrato
  existente de mirrors.
- `package.json` → `files` incluye `"plugins"` para que el paquete publicado provea el asset.
- Ningún otro host recibe la categoría `plugins`.

### 2.3 Hook y presupuesto

El plugin mantiene `tool.execute.before` para `bash`/`shell`, invoca
`node <cliEntry> guard --json --command <cmd>` con `shell: false` y `ANCLETO_GUARD_BIN` como
override. Si `guard` bloquea, lanza `Error("ancleto guard: <reglas>")`; si no está disponible, warn y
fail-open. El objetivo `<50 ms` se mide sobre la evaluación determinista del guard (la lógica pura
`evaluateGuard` es sub-milisegundo; el spawn de Node agrega overhead de arranque). Se documenta la
medición real sin alterar el contrato del hook; se evita trabajo adicional por comando (sin lecturas
de `PRODUCT.md` más allá de lo que el CLI ya hace).

### 2.4 Allowlists de agentes

Agregar `'ancleto pack*': allow` en:

- `agents/technical-discovery.md`: después de `'*': deny` (junto a los allows existentes).
- `agents/coder.md`, `tester.md`, `documenter.md`: antes de las reglas `deny` (el orden no cambia el
  efecto de los denies existentes, que siguen siendo la última coincidencia).
- `agents/technical-seed-writer.md`: antes de `'*git push*': deny` y demás denies.

No se agrega a `@context-resolver` (grounding de Work Item, no explora el repo) ni a agentes sin
`bash: true`.

## 3. `ancleto pack`

### 3.1 CLI

```
ancleto pack --topic "<change|pregunta>"
             [--change <slug>] [--files a,b,c] [--budget 6000]
             [--scope <seccion[,seccion...]>] [--json] [--help|-h]
```

- `--topic` obligatorio; ausente → exit code 2 + uso en stderr.
- `--budget` default `6000` (tokens), entero ≥ 0; inválido → exit 2.
- `--scope` acepta subconjunto de `state,specs,memory,env,diff,files,checks,seed`; inválido → exit 2.
- `--json` emite JSON parseable; sin `--json` emite texto Markdown con encabezados de sección fijos.
- `--help`/`-h` imprime uso y termina 0 sin escribir.
- El comando se registra en el dispatch de `src/cli/index.js` y en `SUBCOMMAND_HELP`.

### 3.2 Salida y orden de secciones

Orden fijo e inmutable:

1. `STATE`: branch actual, `HEAD` (sha corto), `git status --short` compactado, changes activos en
   `aspec/changes/` (directorios con `proposal.md`/`tasks.md`, excluyendo `archive`, ordenados).
2. `SPECS`: capacidades relevantes al `--topic` (match determinista por nombre/título/contenido de
   `aspec/specs/*/spec.md`) + delta del change activo si `--change <slug>` o si hay un único change
   que matchea el topic.
3. `MEMORY`: ítems activos filtrados por topic vía FTS5 de `src/core/memory/engine.js`
   (`createReadonlyMemoryEngine` → `searchMemory`), previews acotados; respeta presupuesto.
4. `ENV`: resumen de 1 línea de `.ancleto/machine-env.md` (shell, line endings, herramientas).
   Ausente → nota explícita.
5. `DIFF`: archivos sin commit + resumen de diff (`git diff --stat` y diff acotado).
6. `FILES`: archivos relevantes = `--files` si vino, si no seeds desde diff/cambios + `computeAffectedSet`;
   se muestran `ruta:linea` u outline acotado por presupuesto.
7. `CHECKS`: comandos declarados en `PRODUCT.md` → `## Project Commands` vía
   `parseProjectCommands` de `src/core/guard.js`.
8. `SEED`: frescura (`READY`/`PARTIAL`/`STALE`/`MISSING`) e impacto vía
   `src/core/discovery-freshness.js` + estado de `discovery --check`.

### 3.3 Determinismo y KV-cache

- Sin `Date.now()` ni timestamps; sin rutas absolutas; sin orden de `readdir`/`git` no normalizado.
- Toda lista se ordena con comparación estable (lexicográfica o por score determinista con desempate
  lexicográfico).
- Encabezados y separadores constantes: `## STATE`, `## SPECS`, ... con `\n`.
- Prueba de contrato: dos invocaciones consecutivas sobre el mismo árbol producen bytes idénticos.

### 3.4 Presupuesto y truncamiento

- Medida: tokens estimados con `CHARS_PER_TOKEN` (misma convención que
  `src/core/memory/working-context.js`), sin tokenizer externo.
- Asignación determinista por prioridad fija: `STATE` → `SEED` → `CHECKS` → `ENV` → `SPECS` →
  `MEMORY` → `DIFF` → `FILES`. Cada sección escribe hasta agotar el remanente; el ítem que no entra
  completo se omite (no se parte a mitad de línea) y se registra.
- Salida JSON:

```json
{
  "topic": "...",
  "sections": ["state","specs","memory","env","diff","files","checks","seed"],
  "budget": 6000,
  "used": 4120,
  "truncated": false,
  "omitted": [],
  "seed": { "state": "STALE", "impact": "minor" },
  "content": "..."
}
```

`omitted` es una lista de `{ "section": "...", "item": "...", "reason": "budget|scope" }`.
`truncated` es `true` si `omitted.length > 0` por budget. Con `--scope`, las secciones no pedidas se
reportan como `reason: "scope"` y no se renderizan.

### 3.5 Errores y degradación

- Sin git: `STATE`/`DIFF` declaran `no disponible (sin .git)` y siguen.
- Sin memoria: `MEMORY` declara ausencia; sin `.ancletorc` no falla.
- Sin seed: `SEED` reporta `MISSING` según `discovery-freshness`.
- Errores de flags → exit 2; fallo de lectura de sección aislado no aborta el pack completo.

## 4. Tests

- `test/context-pack.test.js`: compilador puro — orden de secciones, determinismo byte-a-byte,
  presupuesto/`truncated`/`omitted`, `--scope`, degradación sin git/memoria/seed.
- `test/cli-pack.test.js`: contrato CLI — flags, `--help`, `--json`, exit codes, salida texto.
- `test/guard-plugin.test.js`: actualizar expectativas opt-in → always-on, config del repo, error
  estructurado, fail-open, idempotencia de materialización.
- `test/host-matrix.test.js`: reflejar la categoría `plugins` del host `opencode` si cambia el modelo
  de assets; confirmar que otros hosts no la reciben.
- `test/content-guards.test.js`: allowlist `ancleto pack*` y preservación de denies (last-match-wins).
- `test/test-selection.test.js` y `test/affected-tests.json`: couplings de los archivos/tests nuevos.

## 5. Documentación y release

- `README.md`, `README.es.md`, `plugins/opencode/README.md` actualizados a always-on + opt-out.
- Release `0.46.0`: `package.json` (`version`, `files` con `plugins`), `package-lock.json` (sólo
  `version` raíz y `packages[""].version`), `CHANGELOG.md`, mirrors `.opencode/**` regenerados por
  `ancleto upgrade` / verificados por `ancleto check`.

## 6. Non-goals

- Regenerar el seed o `docs/technical-discovery/**`.
- Cambiar reglas/contratos de `ancleto guard`.
- Reescribir prompts de agentes más allá de allowlists.
- Tocar `JEV/**` o `aspec/changes/ancleto-vscode-extension/**`.
