---
node: integrations
kind: integrations
read_when: "sistemas externos y dependencias privadas observables"
generatedAt: 2026-12-01T02:12:04.000Z
pluginVersion: 0.44.0
skillVersion: '2.3'
---

# Integraciones

## Resumen

El runtime no tiene dependencias de paquetes. Las integraciones son **procesos locales**,
**archivos de configuración de hosts** y **servicios de publicación**; ninguna es necesaria para
que el núcleo de la CLI funcione.

| Integración | Tipo | Obligatoria | Evidencia |
| --- | --- | --- | --- |
| Repomix | Proceso local / `npx` | Solo para `discovery --compress` | `src/cli/index.js` |
| `opencode` | Proceso local + archivos | Opcional (catálogo, sesiones) | `src/cli/index.js`, `scripts/refresh-model-catalog.mjs` |
| `jev-spec` | Proceso local | Opcional y advisory | `src/core/judge.js` |
| Playwright (MCP + navegador) | Proceso local / `npx` | Opcional, solo si la capacidad está habilitada | `src/cli/index.js` |
| Git | Proceso local | Instalación / `machine-env.md` | `src/core/machine-env.js` |
| `node:sqlite` + FTS5 | Módulo nativo | Sí para memoria | `src/core/memory/database.js` |
| npm registry + GitHub | Servicios de CI | Solo publicación | `.github/workflows/publish.yml` |
| Hosts de agentes | Archivos de configuración | Según instalación | `src/cli/index.js`, `src/core/adapters/frontmatter.js` |

## Repomix

- Se invoca on-demand con `discovery --compress`; se resuelve por `PATH` o vía `npx`.
- El pack se escribe en el directorio temporal del sistema, nunca en el repo ni en `.ancleto`.
- El CLI pasa `--ignore` con los globs resueltos de `discovery.exclude`; Repomix respeta además
  `.gitignore` (por eso excluye `.opencode/`, `.ancleto/`, `documentation/` y `node_modules`). En
  esta generación el pack incluyó `test/**`, `docs/**` y `aspec/**` (incluidos los archivados).
- El estado persistido registra `packTokens` y los hashes por archivo.
- Evidencia: `src/cli/index.js`, `src/core/repomix-tier.js`, `src/core/discovery-state.js`.

## opencode

- **Catálogo de modelos**: `scripts/refresh-model-catalog.mjs` ejecuta
  `opencode models --refresh` y `opencode models <provider> --verbose --refresh`; el resultado se
  valida y se escribe en `src/core/model-catalog.json` solo con `--write`.
- **Sesiones y fallos**: `ancleto stats` lee la base de opencode (solo lectura) para reportar
  tokens, costo y fallos de tools.
- **MCP**: el servidor `ancleto-memory` se declara en la configuración del host; en opencode vive
  en `.opencode/opencode.json[c]`.
- **Modelos por agente**: `opencode.json` declara `agent.<nombre>.model`; desde 0.40.1 es la
  quinta fuente declarada del guard de integridad.
- Evidencia: `scripts/refresh-model-catalog.mjs`, `src/cli/index.js`, `opencode.json`.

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
  existe el perfil `test` y no hay ningún otro eje de configuración del installer.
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
- Evidencia: `src/core/machine-env.js`, `src/cli/index.js`.

## SQLite nativo

- `node:sqlite` con `journal_mode=WAL`, FTS5 y transacciones `DEFERRED`/`IMMEDIATE`.
- La base vive en `.ancleto/memory.db`; el snapshot usa `VACUUM INTO` sobre una conexión
  read-only.
- El score BM25 de FTS5 es la señal primaria del recall desde 0.41.0 (sin cambiar el esquema).
- Desde 0.42.0 el presupuesto del working-context es configuración (env/`.ancletorc`), no estado
  persistido. Desde 0.43.0 el import valida `scope` como string antes del bind. 0.44.0 no toca
  esta integración.
- Evidencia: `src/core/memory/database.js`, `src/core/memory/snapshot.js`,
  `src/core/memory/engine.js`, `src/core/memory/working-context.js`.

## Publicación

- `.github/workflows/publish.yml` se dispara con tags `v*` (o manualmente).
- Pasos: `npm ci`, `npm run lint`, `node --test test/*.test.js`, `npm publish --access public`
  (omite si la versión ya existe), creación del Release y canary no bloqueante del tarball.
- Estado actual: `0.44.0` está **publicada** — tag anotado `v0.44.0` (tagger `Lubonch`,
  2026-11-30 21:34 -0300) → `468e542`, con PRs #34 y #35 mergeados. El run de `publish.yml`
  `46546319133` terminó `success` con `+ @ancleto/spec@0.44.0` y se creó el GitHub Release
  `v0.44.0`. Al verificar, `npm view @ancleto/spec@0.44.0` todavía devolvía 404 por propagación del
  CDN (el canary del workflow lo marca como normal).
- La última release con tarball confirmado en una generación previa es `0.43.2` — tag anotado
  `v0.43.2` (objeto `7a2c5d9`) → `27a57cf`; npm `@ancleto/spec@0.43.2` `latest` con `gitHead`
  `27a57cf`; tarball HTTP 200; ramas `development` y `main` niveladas en `ae17910`. Antes, `0.43.1`
  (matriz de hosts), `0.43.0` (tag anotado `v0.43.0` → `9a7220c`, run `44827344442` `success`) y
  `0.42.0` (tag `v0.42.0` → `c6319c8`, run `44808502480`).
- Autenticación: publicación con Trusted Publishing (OIDC), sin token de npm ni credenciales de larga vida; `GITHUB_TOKEN`/`GH_TOKEN` para crear el Release. `actions/setup-node@v5` no fija `registry-url` (evita romper el handshake OIDC); valores omitidos.
- Evidencia: `.github/workflows/publish.yml`, `package.json`, `CHANGELOG.md`, `aspec/backlog.md`.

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
transformar para cursor/roo y hosts desconocidos. Desde 0.43.1 esta tabla se verifica con
`test/host-matrix.test.js`, un oráculo offline independiente del descriptor de producción.
Evidencia: `src/core/adapters/frontmatter.js`, `test/host-matrix.test.js`.
