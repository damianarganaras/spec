# Tasks: Skill `cleto-test` + capacidad Playwright

## Fase 1 — Capacidad Playwright en install/init

- [x] Agregar `scanPlaywrightFlag`/`scanPlaywrightBrowserFlag` en `src/cli/index.js` con validación de navegador (`chrome`, `firefox`, `webkit`, `msedge`) y soporte `--with-playwright`, `--no-playwright`, `--playwright-browser <b>`.
- [x] Extender `buildDefaultMcp({ withEngram, withPlaywright, playwrightBrowser })` para emitir `mcp.playwright = { type: 'local', enabled: true, command: ['npx', '-y', '@playwright/mcp@latest', '--browser', <b>] }` sólo cuando esté habilitado.
- [x] Propagar Playwright en `refreshCopilotMcp`, `refreshCommandCodeMcp`, `upgradeCmd` y export/import usando el estado de `.ancletorc`, sin pisar entradas existentes.
- [x] Agregar en `install` (TTY) la pregunta "¿Habilitar Playwright? [No/Si]" y, si es Sí, `selectOption` de navegador; idempotencia: usar `.ancletorc.playwright` existente y aplicar override sólo con flags.
- [x] Agregar la misma pregunta en `initProject` (TTY) y persistir con `writeManifest({ playwright: { enabled, browser } })`.
- [x] Implementar la instalación del binario `npx playwright install <browser>` fail-soft: en éxito informar; en fallo advertir por stderr y continuar sin abortar el install.
- [x] Actualizar `INSTALL_USAGE`, `SUBCOMMAND_HELP.init` y la ayuda global con las nuevas flags.
- [x] Tests: `test/mcp.test.js` (entrada playwright con/sin flag), `test/cli.test.js` (parseo de flags e idempotencia de manifest), `test/host-matrix.test.js` (propagación por host).

## Fase 2 — Skill `cleto-test` tool-agnostic

- [x] Crear `skills/cleto-test/SKILL.md` con detección de framework (`.ancletorc.playwright`, `PRODUCT.md ## Project Commands`, `package.json`, configs) y las fases `plan`, `generate`, `heal`, `coverage`; declarar Playwright como adapter soportado y usar el MCP cuando esté habilitado.
- [x] Crear `commands/cleto-test.md` como wrapper que invoca la skill con el modo/fase y evita improvisar pasos (patrón de los demás comandos `cleto-*`).
- [x] Verificar que `installAgentAssets` materializa la skill y el comando en todos los hosts sin cambios de routing (usa `skills/` y `commands/`).
- [x] Marcar como deprecados los comandos `profiles/test/commands/cleto-test-*` y `profiles/test/agents/*`, con nota de migración a la skill, sin romper su instalación actual.
- [x] Tests: `test/content-guards.test.js` (frontmatter/estructura de la skill y del comando) y `test/cli.test.js` (la skill y el comando se instalan en el host).

## Fase 3 — Política de planificación y ruteo

- [x] Agregar el bloque `<!-- LOCKED: test-automation -->` en `templates/AGENTS.md` con la regla de viabilidad (tool-agnostic) y verificar que `mergeLocked` lo inserta en proyectos existentes.
- [x] Actualizar `skills/ancleto-propose/SKILL.md` para leer la política y, cuando sea viable, incluir tareas E2E en `tasks.md`; cuando no, registrar `E2E no viable: <motivo>`.
- [x] Actualizar `agents/spec-writer.md` para que `tasks.md` separe tareas de implementación y de test E2E siguiendo la misma política.
- [x] Actualizar `agents/orchestrator.md` para rutear el trabajo de test automation a la skill `cleto-test` cuando aplique, manteniendo el perfil `test` como camino deprecado.
- [x] Actualizar `agents/tester.md`, `commands/cleto-apply.md` y `commands/cleto-verify.md` para referenciar la skill y la detección de herramienta en lugar de asumir Playwright por perfil.
- [x] Tests: `test/cli.test.js` (merge del bloque LOCKED en un AGENTS.md existente) y `test/content-guards.test.js` (referencias y keywords del bloque).

## Fase 4 — Deprecación del perfil `test` y cierre

- [x] Actualizar el delta `specs/test-profile/spec.md` para reflejar la deprecación a alias y el ruteo hacia la skill.
- [x] Documentar en `README.md` y `docs/` la nueva capacidad Playwright, la skill `cleto-test` y la deprecación del perfil.
- [x] Correr validaciones declaradas: `npm run lint` y `npm test` (rutas explícitas durante el desarrollo; suite completa al cerrar).
- [x] Verificar manualmente `ancleto init` e `install` en TTY (con y sin Playwright) y en modo no interactivo con flags.
