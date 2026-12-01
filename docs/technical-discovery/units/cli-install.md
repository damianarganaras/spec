---
node: units/cli-install
kind: dossier
read_when: "cómo el CLI inicializa e instala el framework, rutas por host, adaptación de frontmatter, MCP, tiers, capacidad Playwright, skill cleto-test, matriz offline de hosts y diagnósticos"
covers: [instalación, hosts, frontmatter, MCP, tiers, Playwright, cleto-test, templates, import-export, import de memoria, matriz de hosts, check, doctor, judge, publicación, working-context]
sources: ["src/cli/index.js", "src/cli/ui.js", "src/core/adapters/frontmatter.js", "src/core/model-declarations.js", "src/core/model-catalog.js", "src/core/tier-models.js", "src/core/judge.js", "src/core/machine-env.js", "agents/**", "commands/**", "skills/**", "templates/**", "aspec/specs/playwright/spec.md", "aspec/specs/test-automation/spec.md", "aspec/changes/archive/2026-11-30-test-automation-skill/**", "aspec/changes/archive/2026-11-30-remove-test-profile/**", "opencode.json", "package.json", ".github/workflows/publish.yml", "test/host-matrix.test.js"]
generatedAt: 2026-12-01T02:12:04.000Z
pluginVersion: 0.44.0
skillVersion: '2.3'
---

# Unidad: CLI e instalación

## Propósito

`src/cli/index.js` es el entry point único del paquete (5.983 líneas) y el dueño del ciclo de
vida: inicializa un proyecto, instala o actualiza los assets en el layout nativo de cada host,
configura el MCP, aplica el tier de modelos, resuelve la capacidad Playwright, importa/exporta
proyectos y expone los diagnósticos. `src/cli/ui.js` aporta la UI de terminal.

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

`memoryImport` lee el JSON, ejecuta `validateImportEntries` como pre-check y recién después crea el
engine. Un archivo inválido (incluido `scope` no-string) reporta `ancleto: import invalido: …` con
exit 1 **sin abrir ni crear la base**; el mismo contrato lo aplica el dry-run. Evidencia:
`src/cli/index.js`, `src/core/memory/engine.js`.

### Diagnósticos

- `check`: valida assets esperados, huérfanos, frontmatter contra el adaptador, deriva de tier,
  catálogo de modelos, MCP del host, spec canónicas y entorno de máquina. Es advisory: las
  divergencias no cambian el exit; los faltantes sí.
- `doctor`: valida la configuración MCP del host activo y cae a la config global solo si no hay
  destino de proyecto.
- `judge`: adaptador advisory a `jev-spec` (ver `integrations.md`).

### Release

Un tag `v*` dispara `.github/workflows/publish.yml` (lint, tests, publish idempotente, Release y
canary no bloqueante). `0.44.0` (Playwright + `cleto-test` + eliminación del perfil) está
**publicada**: `v0.44.0` → `468e542`, con PRs #34 y #35 mergeados; run de `publish.yml`
`46546319133` `success` (`+ @ancleto/spec@0.44.0`) y GitHub Release creada; el tarball de npm
puede tardar en propagar. La última release con tarball confirmado en una generación previa es
`0.43.2`: tag anotado `v0.43.2` (objeto `7a2c5d9`) → `27a57cf`, npm `latest` con `gitHead`
`27a57cf`, tarball HTTP 200; ramas niveladas en `ae17910`. Antes, `0.43.1` (matriz de hosts) y
`0.43.0` (tag anotado `v0.43.0` → `9a7220c`, run `44827344442` `success`).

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
- **Riesgo principal**: `src/cli/index.js` concentra demasiadas responsabilidades; los cambios
  deben aislarse por subcomando y apoyarse en los módulos de `src/core/**`.
- **Contrato alineado (resuelto en 0.44.0)**: la spec `agent-model-tiers` y
  `src/core/model-declarations.js` coinciden en que las fuentes de IDs declarados son sólo
  `agents/*.md` y `opencode.json`; ya no se nombra `profiles/` como fuente.

## Paths clave

| Path | Rol |
| --- | --- |
| `src/cli/index.js` | Dispatch, instalación, MCP, tiers, Playwright, import/export, `memory import` y diagnósticos |
| `src/cli/ui.js` | Banner animado y menús TTY |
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
