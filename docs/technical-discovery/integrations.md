---
node: integrations
kind: integrations
read_when: "sistemas externos y dependencias privadas observables"
generatedAt: 2026-12-23T15:04:39.335Z
pluginVersion: 0.46.0
skillVersion: '2.3'
---

# Integraciones

## Resumen

El runtime no tiene dependencias de paquetes. Las integraciones son **procesos locales**,
**archivos de configuración de hosts** y **servicios de publicación**; ninguna es necesaria para
que el núcleo de la CLI funcione.

| Integración | Tipo | Obligatoria | Evidencia |
| --- | --- | --- | --- |
| Repomix | Proceso local / `npx` | Solo para `discovery --compress` | `src/cli/commands/discovery.js` |
| `opencode` | Proceso local + archivos + plugin opt-in | Opcional (catálogo, sesiones, guard plugin) | `src/cli/index.js`, `scripts/refresh-model-catalog.mjs`, `plugins/opencode/` |
| `jev-spec` | Proceso local | Opcional y advisory | `src/core/judge.js` |
| Playwright (MCP + navegador) | Proceso local / `npx` | Opcional, solo si la capacidad está habilitada | `src/cli/index.js` |
| Git | Proceso local | Instalación / `machine-env.md` / `guard` | `src/core/machine-env.js`, `src/core/guard.js` |
| `node:sqlite` + FTS5 | Módulo nativo | Sí para memoria | `src/core/memory/database.js` |
| npm registry + GitHub | Servicios de CI | Solo publicación | `.github/workflows/publish.yml` |
| Hosts de agentes | Archivos de configuración | Según instalación | `src/cli/index.js`, `src/core/adapters/frontmatter.js` |

## Repomix

- Se invoca on-demand con `discovery --compress` desde `src/cli/commands/discovery.js`; se resuelve
  por `PATH` o vía `npx` (pin `repomix@1.18.0` cuando no es local).
- El pack se escribe en un archivo temporal del sistema (`ancleto-pack-*.txt`), nunca en el repo ni
  en `.ancleto`.
- El CLI pasa `--ignore` con los globs resueltos de `discovery.exclude`; Repomix respeta además
  `.gitignore` (por eso excluye `.opencode/`, `.ancleto/`, `documentation/` y `node_modules`). En
  esta generación el pack incluyó `test/**`, `docs/**`, `aspec/**`, `plugins/**` y `scripts/**`.
- El estado persistido registra `packTokens` y los hashes por archivo.
- Evidencia: `src/cli/commands/discovery.js`, `src/core/repomix-tier.js`,
  `src/core/discovery-state.js`.

## opencode

- **Catálogo de modelos**: `scripts/refresh-model-catalog.mjs` ejecuta
  `opencode models --refresh` y `opencode models <provider> --verbose --refresh`; el resultado se
  valida y se escribe en `src/core/model-catalog.json` solo con `--write`.
- **Sesiones y fallos**: `ancleto stats` lee la base de opencode (solo lectura) para reportar
  tokens, costo y fallos de tools.
- **MCP**: el servidor `ancleto-memory` se declara en la configuración del host; en opencode vive
  en `.opencode/opencode.json[c]`.
- **Modelos por agente**: `opencode.json` declara `agent.<nombre>.model`; es la quinta fuente
  declarada del guard de integridad de IDs.
- **Plugin piloto `ancleto guard`** (opt-in, 0.45.0): `plugins/opencode/ancleto-guard.js` expone un
  hook `tool.execute.before` (V1 `server()` y V2 `setup()`) para tools de shell. Invoca
  `ancleto guard --json --command <comando>` con `process.execPath` y `shell: false` (el comando no
  se interpreta ni se ejecuta); si el guard bloquea, lanza error; si el guard no está disponible,
  falla abierto con `console.warn`. No muta prompts ni definiciones de tools, no escribe archivos y
  no reimplementa reglas. Se habilita en `opencode.json(c)` con `plugins: ["./plugins/opencode"]`
  y se puede deshabilitar con `options.enabled: false`; el CLI `ancleto install/upgrade` no lo
  copia.
- Evidencia: `scripts/refresh-model-catalog.mjs`, `src/cli/index.js`, `opencode.json`,
  `plugins/opencode/README.md`, `aspec/specs/opencode-guard-plugin/spec.md`.

## jev-spec

- Binario externo opcional, pinneado por el release (`jev-spec@0.4.1`); se resuelve por `PATH` o
  `npx`.
- `ancleto judge` es **read-only y advisory**: no escribe archivos, no lee credenciales y no es
  gate de archive ni de conformidad.
- El argv es constante del release; no se pasan argumentos del usuario. El JSON del binario no se
  parsea: solo se consume su exit code y se transportan `stdout`/`stderr`.
- Estados: `skipped`, `unavailable`, `pass`, `fail`; `--require` solo aplica tras una sonda
  exitosa. `judge.enabled` es `false` por defecto.
- Evidencia: `src/core/judge.js`, `src/cli/index.js`.

## Playwright (capacidad opcional, 0.44.0)

- Solo se activa con `--with-playwright` o el wizard TTY; persiste
  `playwright: { enabled, browser }` en `.ancletorc`. Es una capacidad **independiente**: no
  existe el perfil `test`.
- **MCP**: `buildDefaultMcp` registra `playwright` como
  `{ type: 'local', enabled: true, command: ['npx', '-y', '@playwright/mcp@latest', '--browser', <b>] }`;
  no agrega dependencias al `package.json` del proyecto.
- **Navegador**: `installPlaywrightBrowser` ejecuta `npx playwright install <b>` con timeout y
  **fail-soft** (avisa y sigue). `ANCLETO_SKIP_PLAYWRIGHT_INSTALL=1` la omite.
- **Navegadores**: `chrome` (default), `firefox`, `webkit`, `msedge`.
- **Deshabilitar**: `--no-playwright` quita la entrada MCP huérfana (`removeHostMcpEntry`).
- **`--no-mcp`**: la capacidad no se pregunta, `installBrowser` queda en `false` y
  `--with-playwright` se ignora con aviso; el MCP es el consumidor de la capacidad.
- **Propagación**: `upgrade`, `export`/`import`, `refreshCopilotMcp` y `refreshCommandCodeMcp`
  reconstruyen el MCP con Playwright a partir de `.ancletorc` o de la entrada existente.
- **Consumo desde la skill**: `skills/cleto-test/SKILL.md` usa las tools del MCP de Playwright
  para confirmar selectores y flujos antes de generar o reparar tests, cuando la capacidad está
  habilitada; el MCP informa, no reemplaza al runner del proyecto.
- Evidencia: `src/cli/index.js` (`buildDefaultMcp`, `resolvePlaywrightConfig`,
  `installPlaywrightBrowser`, `removeHostMcpEntry`), `src/core/memory/mcp-server.js` (servidor
  propio), `aspec/specs/playwright/spec.md`, `aspec/specs/test-automation/spec.md`.

## Git

- `machine-env.md` detecta shell, fin de línea y herramientas; escribe `.ancleto/machine-env.md`
  y lo excluye localmente vía `.git/info/exclude` (nunca toca `.gitignore`).
- La detección de EOL consulta atributos/config de git y cae a la convención de plataforma.
- La migración de `openspec/` legacy usa copia no destructiva.
- `ancleto guard` lee `.git/HEAD` (read-only) para resolver la rama por defecto y evalúa reglas de
  commit/push sin ejecutar git.
- Evidencia: `src/core/machine-env.js`, `src/cli/index.js`, `src/cli/commands/guard.js`.

## SQLite nativo

- `node:sqlite` con `journal_mode=WAL`, FTS5 y transacciones `DEFERRED`/`IMMEDIATE`.
- La base vive en `.ancleto/memory.db`; el snapshot usa `VACUUM INTO` sobre una conexión
  read-only.
- El score BM25 de FTS5 es la señal primaria del recall desde 0.41.0 (sin cambiar el esquema).
- 0.42.0 hizo configurable el presupuesto del working-context; 0.43.0 valida `scope` string en
  import; 0.45.0 introduce `memory search`/`memory record` en `src/cli/commands/memory.js` y el
  render compacto del working-context. Sin cambios de schema ni de `ruleVersion`.
- Evidencia: `src/core/memory/database.js`, `src/core/memory/snapshot.js`,
  `src/core/memory/engine.js`, `src/core/memory/working-context.js`,
  `src/cli/commands/memory.js`.

## Publicación (GitHub Actions + npm)

- `.github/workflows/publish.yml` se dispara con tags `v*` (o manualmente).
- Desde 0.44.1 publica con **Trusted Publishing (OIDC)**: `permissions` con `contents: write` e
  `id-token: write`, `actions/setup-node@v5` sin `registry-url`, sin credenciales de npm de larga
  vida ni `--provenance` explícito (provenance automático); `GITHUB_TOKEN`/`GH_TOKEN` para crear el
  Release. Guard de regresión: `test/publish-workflow.test.js`.
- Pasos: `npm ci`, `npm run lint`, tests, `npm publish --access public` (omite si la versión ya
  existe), creación del Release y canary no bloqueante del tarball.
- Estado actual en el árbol: `package.json` `0.46.0` (MINOR del bootstrap de specs). Los tags
  locales existentes son `v0.45.0` (`564df57`) y `v0.45.1` (`d3ef8ef`), ambos del 2026-12-16; el
  tag de `0.46.0` queda pendiente de release. No se verificó en esta generación el tarball de npm
  ni el run de `publish.yml`.
- Evidencia: `.github/workflows/publish.yml`, `package.json`, `CHANGELOG.md`,
  `aspec/specs/npm-publishing/spec.md`, `aspec/backlog.md`.

## Hosts de agentes

Destinos nativos resueltos por un descriptor único (`src/cli/index.js`):

| Host | Agents | Commands | Skills | MCP de proyecto |
| --- | --- | --- | --- | --- |
| opencode | `.opencode/agents` | `.opencode/commands` | `.opencode/skills` | `.opencode/opencode.json[c]` |
| antigravity | `.agents/agents` | `.agents/skills/<n>/SKILL.md` | `.agents/skills` | `.agents/mcp_config.json` |
| commandcode | `.commandcode/agents` | `.commandcode/commands` | `.commandcode/skills` | `.mcp.json` |
| claude | `.claude/agents` | `.claude/commands` | `.claude/skills` | sin destino propio |
| vscode | `.github/agents/<n>.agent.md` | `.github/prompts/<n>.prompt.md` | `.github/skills` | sin destino propio |
| copilot | `.github/prompts` | `.github/prompts` | no soportado | `copilot-mcp.json` |
| cursor / roo | no soportado | no soportado | `.cursor`/`.roo` | sin formato documentado |

La adaptación de frontmatter es passthrough para opencode y skills/commands; transforma agents
para antigravity y commandcode; elimina claves gestionadas para claude/vscode/copilot; y avisa sin
transformar para cursor/roo y hosts desconocidos. Desde 0.45.0 `ancleto check` avisa además si el
contenido de un mirror `.opencode/` diverge de la fuente canónica. Desde 0.43.1 esta tabla se
verifica con `test/host-matrix.test.js`, un oráculo offline independiente del descriptor de
producción. Evidencia: `src/core/adapters/frontmatter.js`, `test/host-matrix.test.js`,
`test/cli-check-mirrors.test.js`.
