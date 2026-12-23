---
node: units/cli-install
kind: dossier
read_when: "cómo el CLI inicializa e instala el framework, rutas por host, adaptación de frontmatter, MCP, tiers, capacidad Playwright, skill cleto-test, guard determinístico, plugin OpenCode, matriz offline de hosts y diagnósticos"
covers: [instalación, hosts, frontmatter, MCP, tiers, Playwright, cleto-test, guard, plugin OpenCode, templates, import-export, import de memoria, matriz de hosts, check, doctor, judge, publicación, working-context]
sources: ["src/cli/index.js", "src/cli/commands/memory.js", "src/cli/commands/discovery.js", "src/cli/commands/guard.js", "src/cli/lib/flags.js", "src/cli/ui.js", "src/core/adapters/frontmatter.js", "src/core/guard.js", "src/core/model-declarations.js", "src/core/model-catalog.js", "src/core/tier-models.js", "src/core/judge.js", "src/core/machine-env.js", "agents/**", "commands/**", "skills/**", "templates/**", "plugins/opencode/**", "aspec/specs/playwright/spec.md", "aspec/specs/test-automation/spec.md", "aspec/specs/guard/spec.md", "aspec/specs/opencode-guard-plugin/spec.md", "aspec/changes/archive/2026-11-30-test-automation-skill/**", "aspec/changes/archive/2026-11-30-remove-test-profile/**", "aspec/changes/archive/2026-12-16-ancleto-guard-cli-opencode-pilot/**", "opencode.json", "package.json", ".github/workflows/publish.yml", "test/host-matrix.test.js"]
generatedAt: 2026-12-23T15:04:39.335Z
pluginVersion: 0.46.0
skillVersion: '2.3'
---

# Unidad: CLI e instalación

## Propósito

`src/cli/index.js` es el entry point único del paquete (4.608 líneas) y el dueño del ciclo de
vida: inicializa un proyecto, instala o actualiza los assets en el layout nativo de cada host,
configura el MCP, aplica el tier de modelos, resuelve la capacidad Playwright, importa/exporta
proyectos y expone los diagnósticos. `src/cli/commands/{memory,discovery,guard}.js` concentran los
handlers de esos tres subcomandos (0.45.0), `src/cli/lib/flags.js` comparte el parseo de
`--flag valor`, `src/cli/ui.js` aporta la UI de terminal.

## Recorrido relevante

### Instalación / inicialización

1. **Resolver alcance y host**: `install` detecta si se ejecuta dentro de un proyecto ancleto
   (`.ancletorc`) o si opera global; `--global` fuerza el alcance global. `resolveAgent` elige el
   host (`opencode`, `antigravity`, `commandcode`, `claude`, `vscode`, `copilot`, `cursor`, `roo`).
2. **Rechazar flags retirados**: `rejectProfileFlag` aborta con exit 1 si aparece `--profile`, con
   el mensaje que deriva a la skill `cleto-test`. `install`, `init`, `upgrade` e `import` lo
   invocan.
3. **Resolver tier antes de escribir**: `resolveTierMap` usa el catálogo y `tier-models.js`; si
   ningún candidato está disponible, aborta sin materializar un ID inventado. El tier solo se
   aplica a mirrors de opencode (los demás hosts eliminan `model:` o emiten `inherit`).
4. **Resolver Playwright**: `resolvePlaywrightConfig` combina flag > respuesta del wizard >
   manifiesto; `--playwright-browser` valida `chrome|firefox|webkit|msedge`. Con `--no-mcp` no se
   pregunta, no se instala navegador y `--with-playwright` se ignora con aviso.
5. **Materializar assets**: `installAgentAssets` copia `agents/`, `commands/`, `skills/` y
   `templates/` al destino del host (`AGENT_TARGETS`/descriptor único). Antigravity empaqueta
   commands como skills (`<n>/SKILL.md`); copilot/vscode comparten `.github/prompts`.
6. **Adaptar frontmatter**: `copyDirTransformed` usa `adaptFrontmatter(content, host, assetKind,
   name)`; el adaptador es el único dueño de la transformación.
7. **Mergear templates**: `copyTemplates` reconcilia bloques planos legados y luego mergea solo los
   bloques `LOCKED` de `AGENTS.md`/`PRODUCT.md`; el contenido local fuera de ellos se preserva.
8. **Configurar MCP**: `setupHostMcp` resuelve el destino del host y hace merge no destructivo. El
   servidor propio `ancleto-memory` se agrega junto con los servidores por defecto (y `playwright`
   si la capacidad está habilitada).
9. **Persistir**: escribe `.ancletorc` (manifiesto + `installedPaths` + `playwright` +
   `profile: 'general'`), el estado de tier (`.opencode/.ancleto-tier`) y refresca `machine-env.md`
   y `working-context.md` de forma best-effort. El refresh del working-context usa el presupuesto
   resuelto por `working-context.js`; un fallo no aborta el lifecycle, pero tampoco persiste un
   bloque degradado.

`init` agrega el scaffold de `aspec/`, la migración de `openspec/` legacy y el registro global del
proyecto. `upgrade` materializa la canónica sin aplicar tier. `update` reintenta la instalación
sobre el manifiesto existente.

### Capacidad Playwright + skill `cleto-test` (0.44.0)

- **Flags**: `--with-playwright`, `--no-playwright`, `--playwright-browser <b>` en `install` e
  `init`; en TTY sin flag ni estado persistido se pregunta.
- **Manifiesto**: persiste `playwright: { enabled, browser }` en `.ancletorc`. `export`/`import`
  propagan la clave y `flags.playwright`.
- **MCP**: `buildDefaultMcp` agrega `playwright = { type: 'local', enabled: true, command:
  ['npx','-y','@playwright/mcp@latest','--browser',<b>] }`. `refreshCopilotMcp`,
  `refreshCommandCodeMcp`, `upgrade` e `import` lo reconstruyen a partir de `.ancletorc` o de la
  entrada existente.
- **Navegador**: `installPlaywrightBrowser` corre `npx playwright install <b>` (fail-soft);
  `ANCLETO_SKIP_PLAYWRIGHT_INSTALL=1` lo omite. Una reinstalación sin cambios no re-descarga.
- **Deshabilitar**: `--no-playwright` llama a `removeHostMcpEntry(..., 'playwright')` porque el
  merge normal es no destructivo.
- **Skill**: `skills/cleto-test/SKILL.md` + `commands/cleto-test.md` (fases `plan`/`generate`/
  `heal`/`coverage`, detección de herramienta). La política transversal vive en
  `templates/AGENTS.md` → `LOCKED: test-automation` y la leen `skills/ancleto-propose/SKILL.md`,
  `agents/spec-writer.md`, `commands/cleto-apply.md` y `commands/cleto-verify.md`.
- **Perfil `test` eliminado**: no hay `profiles/`, ni overlay de tester/reviewer, ni comandos
  `cleto-test-*`, ni `scaffoldTestspec`. Un `.ancletorc` con `profile: "test"` dispara aviso y se
  normaliza a `general`; el bundle de export escribe siempre `profile: 'general'`.
- **Specs**: `aspec/specs/playwright/spec.md` y `aspec/specs/test-automation/spec.md` (la spec
  `test-profile` fue eliminada con sus tres requirements).

Evidencia: `src/cli/index.js` (`scanPlaywrightFlag`, `scanPlaywrightBrowserFlag`,
`resolvePlaywrightConfig`, `mcpEntryBrowser`, `installPlaywrightBrowser`, `removeHostMcpEntry`,
`rejectProfileFlag`), `src/core/model-declarations.js` (sin `profiles/`),
`aspec/changes/archive/2026-11-30-test-automation-skill/`,
`aspec/changes/archive/2026-11-30-remove-test-profile/`.

### Guard determinístico y plugin OpenCode (0.45.0)

- **Evaluación pura**: `src/core/guard.js` expone `evaluateGuard` y `GUARD_RULES` con 5 reglas
  deterministas y sin I/O: `declarative-validation` (contra `PRODUCT.md` →
  `## Project Commands`, sin bypass), `commit-scope` (file-set permitido, no-push, ramas
  protegidas `main`/`master`), `no-delete` (comandos destructivos y paths protegidos como `specs`,
  `AGENTS.md`, `PRODUCT.md`, `.ancletorc`, `aspec/**`), `artifacts-language-keywords` (idioma y
  keywords canónicos) y `seed-freshness` (`READY`/`STALE minor` pasan; `MISSING`/`STALE
  material` bloquean).
- **Comando**: `src/cli/commands/guard.js` lee los archivos/estado necesarios, reutiliza
  `src/cli/lib/flags.js` y emite `--json` (`version`, `status`, `rules[]` con `findings[]`) o texto
  legible. Flags: `--change`, `--command`, `--action commit|push`, `--branch`, `--files`,
  `--allowed`, `--delete`, `--check`, `--bypass`, `--product`, `--lang`. Exit `0` si pasa, no-cero
  si bloquea; `--help` no ejecuta ni escribe.
- **Plugin opt-in**: `plugins/opencode/ancleto-guard.js` no lo instala el CLI
  (`install/update/upgrade` no copian `plugins/`). Se activa agregando `"./plugins/opencode"` a
  `plugins` en `opencode.json(c)` o copiándolo bajo `.opencode/plugins/`. Hook
  `tool.execute.before` (V1 `server()` / V2 `setup()`) sobre tools `bash`/`shell` → invoca
  `ancleto guard --json --command <comando>` con `process.execPath` y `shell: false`; bloquea con
  error si el guard falla, y es **fail-open** con `console.warn` si el entry no está disponible,
  falla o devuelve salida inválida. No reimplementa reglas ni muta prompts/tools/archivos.
- **Specs**: `aspec/specs/guard/spec.md` y `aspec/specs/opencode-guard-plugin/spec.md`; changes
  archivados `2026-12-16-ancleto-guard-cli-opencode-pilot/**`.
- Evidencia: `src/core/guard.js`, `src/cli/commands/guard.js`, `plugins/opencode/README.md`,
  `test/guard.test.js`, `test/cli-guard.test.js`, `test/guard-plugin.test.js`.

### Matriz de hosts y ciclo de vida (0.43.1)

`test/host-matrix.test.js` es una matriz determinista y **offline** sobre los 8 hosts declarados ×
`init`/`install`/`update`/`upgrade`/`import --repair` (sin bundle). No invoca hosts reales,
binarios de host ni red. Verifica:

- destino nativo y convención de nombre por asset (incluido `.agent.md` de vscode y `.prompt.md` de
  copilot/vscode);
- cobertura soportada (cursor/roo sin agents ni commands; copilot sin skills);
- MCP por host y ausencia de `.opencode/opencode.json` en hosts sin destino;
- templates `LOCKED` actualizados y `EXTENSIBLE` preservado;
- idempotencia y no destrucción entre ejecuciones;
- deriva de manifiesto entre `init`/`upgrade` repetidos.

Dos decisiones del test importan para cambios futuros: usa un mapa `HOSTS` propio como **oráculo
independiente** del descriptor de producción, y fija tier `normal` (no `minimo`) para que la
aplicación de tier sea observable. Change archivado:
`aspec/changes/archive/2026-11-21-ch-10-host-matrix-hardening/`; requirement promovido a
`aspec/specs/agent-install-routing/spec.md`.

### Import / export de proyecto

- `export` produce un bundle portátil con allowlist: no copia `opencode.json` (rutas absolutas),
  `.ancleto-tier`, `memory.db`, `service.json` ni la config global. Incluye
  `playwright: {enabled,browser}` si está habilitado y escribe `profile: 'general'`.
- `import` restaura templates/assets/manifiesto, repara el MCP del host (incluida la entrada
  `playwright`) y aplica el tier solo en opencode. Un fallo del catálogo se resuelve **antes** del
  primer write para no dejar el import a medio aplicar.

### `memory import` (0.43.0)

`memoryImport` (en `src/cli/commands/memory.js`) lee el JSON, ejecuta `validateImportEntries` como
pre-check y recién después crea el engine. Un archivo inválido (incluido `scope` no-string) reporta
`ancleto: import invalido: …` con exit 1 **sin abrir ni crear la base**; el mismo contrato lo
aplica el dry-run. Evidencia: `src/cli/commands/memory.js`, `src/core/memory/engine.js`.

### Diagnósticos

- `check`: valida assets esperados, huérfanos, frontmatter contra el adaptador, deriva de tier,
  catálogo de modelos, MCP del host, spec canónicas y entorno de máquina. Desde 0.45.0 compara el
  contenido de los mirrors `.opencode/` (agents/commands/skills) contra la adaptación de la fuente
  canónica y emite un aviso advisory con `ancleto upgrade` sin cambiar el exit code
  (`test/cli-check-mirrors.test.js`). Es advisory: las divergencias no cambian el exit; los
  faltantes sí.
- `doctor`: valida la configuración MCP del host activo y cae a la config global solo si no hay
  destino de proyecto.
- `judge`: adaptador advisory a `jev-spec` (ver `integrations.md`).
- `guard`: evaluación read-only de 5 reglas; ver sección anterior.

### Release

Un tag `v*` dispara `.github/workflows/publish.yml` (lint, tests, publish idempotente, Release y
canary no bloqueante); desde 0.44.1 usa Trusted Publishing/OIDC sin token de npm
(`aspec/specs/npm-publishing/spec.md`, `test/publish-workflow.test.js`). El árbol está en
`0.46.0` (MINOR del bootstrap de spec `ADDED`-only en `specs merge`). Los tags locales existentes
son `v0.45.0` (`564df57`) y `v0.45.1` (`d3ef8ef`), del 2026-12-16; `CHANGELOG.md` describe 0.45.0
como MINOR de las Olas 0–2, 0.45.1 como patch del README bilingüe y 0.46.0 como MINOR del
bootstrap de specs. El tag de `0.46.0` queda pendiente; la verificación del tarball en npm no se
ejecutó en esta generación.

## Reglas, contratos y riesgos

- **Un único dueño del frontmatter**: `src/core/adapters/frontmatter.js`. Agregar una rama de
  transformación en otro archivo duplica el contrato.
- **Hosts sin formato documentado**: cursor/roo y hosts desconocidos son passthrough con aviso;
  nunca se inventa un ID de tool.
- **Assets no soportados**: se omiten con aviso no bloqueante y no dejan rastro en
  `installedPaths`.
- **MCP no destructivo**: se preservan servidores y claves existentes; un JSON inválido se avisa
  sin sobrescribir. La única excepción es `removeHostMcpEntry` para deshabilitar Playwright.
- **Tiers**: el estado de tier puede quedar “huérfano” si no hay agentes locales donde aplicarlo;
  `check` lo advierte. `gratis` tiene un único modelo conocido y normaliza un `gratisModel`
  desconocido.
- **Templates `LOCKED`**: un bloque mal formado no se toca; las firmas legadas solo se eliminan con
  coincidencia exacta.
- **Working-context en lifecycle**: el refresh es best-effort y comparte el render/presupuesto con
  `memory context`; el lifecycle no debe persistir un bloque degradado.
- **Pre-check de `memory import`**: la validación se hace antes de abrir la base para no crear
  `.ancleto/memory.db` ante un archivo inválido; no reimplementar el esquema en el CLI.
- **Playwright**: opt-in, zero-deps, fail-soft, idempotente; el navegador inválido aborta con exit
  1; `--no-playwright` remueve la entrada MCP; `--no-mcp` desactiva toda la capacidad.
- **Perfiles extintos**: no reintroducir `--profile` ni un overlay equivalente; la metodología
  vive en la skill `cleto-test` y la política en `LOCKED: test-automation`.
- **Matriz offline**: cualquier cambio de ruteo debe pasar `test/host-matrix.test.js`; actualizar
  el oráculo `HOSTS` para “hacer pasar” una regresión rompe el contrato.
- **Guard y plugin**: `src/core/guard.js` no tiene I/O ni dependencias y no ejecuta comandos; el
  plugin `plugins/opencode/ancleto-guard.js` no reimplementa reglas, no se instala por defecto y es
  fail-open con aviso. El entry JS de `ancleto` se resuelve por `ANCLETO_GUARD_BIN`, opción `bin`,
  `node_modules/@ancleto/spec` o el repo.
- **Modularización del CLI**: los handlers de `memory`, `discovery` y `guard` viven en
  `src/cli/commands/*.js`; `src/cli/index.js` solo despacha. Cambios en esos archivos tienen
  couplings propios en `test/affected-tests.json`.
- **Drift de mirrors**: el contenido de `.opencode/` se regenera con `ancleto upgrade`; `check`
  avisa si difiere de la adaptación esperada, sin bloquear.
- **Riesgo principal**: `src/cli/index.js` sigue concentrando lifecycle e instalación (4.608
  líneas); los cambios deben aislarse por subcomando y apoyarse en `src/core/**` y
  `src/cli/commands/**`.
- **Contrato alineado (resuelto en 0.44.0)**: la spec `agent-model-tiers` y
  `src/core/model-declarations.js` coinciden en que las fuentes de IDs declarados son sólo
  `agents/*.md` y `opencode.json`; ya no se nombra `profiles/` como fuente.

## Paths clave

| Path | Rol |
| --- | --- |
| `src/cli/index.js` | Dispatch, instalación, MCP, tiers, Playwright, import/export y diagnósticos |
| `src/cli/commands/{memory,discovery,guard}.js` | Handlers de `memory`, `discovery` y `guard` extraídos en 0.45.0 |
| `src/cli/lib/flags.js` | Parseo compartido de `--flag valor` |
| `src/cli/ui.js` | Banner animado y menús TTY |
| `src/core/guard.js` | Evaluación pura de las 5 reglas deterministas |
| `plugins/opencode/ancleto-guard.js` | Plugin OpenCode opt-in que delega en `ancleto guard` |
| `src/core/adapters/frontmatter.js` | Transformación de frontmatter por host |
| `src/core/tier-models.js` | Tabla de tiers, cadenas y resolución |
| `src/core/model-declarations.js` | Collector de declaraciones versionadas de modelo (sin `profiles/`) |
| `src/core/model-catalog.js` | Helpers puros del catálogo |
| `src/core/judge.js` | Adaptador advisory a `jev-spec` |
| `src/core/machine-env.js` | Detección de shell/EOL/tools y exclusión git |
| `src/core/memory/working-context.js` | Render y presupuesto del artefacto refrescado por el lifecycle |
| `src/core/memory/engine.js` | `validateImportEntries`, usado como pre-check por el CLI |
| `skills/cleto-test/SKILL.md`, `commands/cleto-test.md` | Skill y comando de test automation |
| `templates/AGENTS.md` → `LOCKED: test-automation` | Política transversal de planificación E2E |
| `test/host-matrix.test.js` | Matriz offline de 8 hosts × operaciones de ciclo de vida |
| `agents/**`, `commands/**`, `skills/**`, `templates/**` | Superficie instalable (sin `profiles/`) |
| `package.json` | Bins, versión, engines y scripts |
| `.github/workflows/publish.yml` | Pipeline de publicación y Release |
| `aspec/backlog.md` | Estado de release y seguimiento de deuda |
