# Proposal: Skill `cleto-test` + capacidad Playwright

## Problem

Hoy la automatización de tests está modelada como un **perfil** (`profile: test`) que reemplaza `tester.md` y `reviewer.md` e instala comandos `cleto-test-*`. Eso obliga a un mindset y a un framework (Playwright) aunque un developer o tester puede usar cualquier herramienta (Selenium, Cypress, etc.). Además no existe forma de habilitar Playwright como **capacidad**: no hay MCP de Playwright, no se instala el navegador, y el paso de `propose` no tiene ninguna señal de que haya una herramienta de testeo disponible para planear tests E2E cuando sea viable.

La consecuencia: el flujo de testeo queda acoplado a un perfil monolítico, y los changes generales nunca incorporan tareas de E2E aunque el proyecto tenga con qué ejecutarlas.

## Proposed change

Separar el dominio en tres capas independientes:

1. **Capacidad Playwright (opcional, por proyecto)**: en `install` e `init` se pregunta si habilitar Playwright; si se acepta, se pregunta el navegador, se persiste `playwright: { enabled, browser }` en `.ancletorc`, se registra el MCP `playwright` en el host y se instala el binario del navegador (`npx playwright install <browser>`, fail-soft). Flags no interactivos: `--with-playwright`, `--no-playwright`, `--playwright-browser <b>`. El MCP se lanza con `npx -y @playwright/mcp@latest --browser <b>`; **no** se agregan dependencias al `package.json` del proyecto (se preserva el contrato zero-dependencies).

2. **Política de planificación (en `templates/AGENTS.md` como bloque `LOCKED` + `propose`/`spec-writer`)**: si hay una herramienta de test declarada (`.ancletorc.playwright.enabled`, `PRODUCT.md ## Project Commands` o `package.json`/configs) y el change toca comportamiento web visible y la app es arrancable, `tasks.md` SHALL incluir tareas de test E2E; si no, se registra `E2E no viable: <motivo>` sin inventar tests. La política es tool-agnostic.

3. **Skill `cleto-test` (tool-agnostic)**: reemplaza conceptualmente al perfil `test`. Detecta el framework del proyecto y ejecuta las fases planning / generation / healing / coverage. Playwright es un adapter soportado (y usa el MCP cuando está habilitado); Selenium u otras herramientas se detectan por configuración. Se distribuye como skill + comando wrapper `cleto-test`, igual que el resto del lifecycle.

El perfil `test` queda **deprecado**: se conserva como alias retrocompatible (persiste `profile: test`, instala el overlay actual) para no romper proyectos existentes, y su eliminación se planifica en un change de seguimiento. La documentación y el ruteo nuevo apuntan a la skill.

## Scope

In scope:

- Preguntas TTY en `install` e `init` para habilitar Playwright y elegir navegador (`chrome | firefox | webkit | msedge`).
- Flags `--with-playwright`, `--no-playwright`, `--playwright-browser <b>`; idempotencia (re-install respeta `.ancletorc`, los flags hacen override).
- Persistencia `playwright: { enabled, browser }` en `.ancletorc` vía `writeManifest`.
- Registro del MCP `playwright` en `buildDefaultMcp` y propagación a todos los hosts vía `setupHostMcp`, incluidos `refreshCopilotMcp`, `refreshCommandCodeMcp` y export/import.
- Instalación del binario del navegador con `npx playwright install <browser>`, fail-soft (aviso, no aborta el install).
- Skill `skills/cleto-test/SKILL.md` (tool-agnostic) + comando `commands/cleto-test.md`.
- Bloque `LOCKED: test-automation` en `templates/AGENTS.md` con la política de viabilidad.
- Ajustes en `ancleto-propose`, `agents/spec-writer.md`, `agents/orchestrator.md`, `agents/tester.md`, `commands/cleto-apply.md` y `commands/cleto-verify.md` para leer la política y delegar a la skill.
- Deprecación documentada del perfil `test` y de sus comandos `cleto-test-*`.
- Tests en `test/mcp.test.js`, `test/cli.test.js`, `test/host-matrix.test.js` y `test/content-guards.test.js`.

Out of scope:

- Eliminar el perfil `test` y su overlay (change de seguimiento).
- Instalar `@playwright/test` u otra dependencia de test en el proyecto del usuario.
- Implementar adapters reales para Selenium/Cypress más allá de la detección y el contrato de la skill.
- Cambios en el motor de memoria, tiers o contratos de datos existentes.

## Risks

- Descarga del binario del navegador en `install` (~100–300 MB): mitigación con opt-in explícito, mensaje de progreso y fail-soft que no aborta el install.
- `@latest` sin pin en el MCP de Playwright: mitigación consistente con el MCP de Azure existente; se deja anotado para un pin futuro.
- Registrar el MCP en hosts con esquemas distintos: mitigación reutilizando `setupHostMcp` y las conversiones ya existentes, más tests de matriz de hosts.
- Que el MCP se pierda en `upgrade`/`import`/`refresh`: mitigación incluyendo Playwright en todos los caminos que reconstruyen desde `buildDefaultMcp`.
- Divergencia entre la skill y el perfil deprecado: mitigación con un único dueño de la metodología (la skill) y el perfil reducido a alias.

## Decisiones

### Decisión: skill-first para automatización de tests

- **memory_key**: `test-automation-skill-not-profile`
- **Elección**: modelar la automatización como skill `cleto-test` tool-agnostic y deprecar el perfil `test` a alias retrocompatible.
- **Descartado**: seguir usando un perfil que reemplaza agentes y ata la herramienta.
- **Justificación**: un tester puede usar Selenium, Cypress u otra herramienta; la capacidad debe ser ortogonal al mindset instalado y cargarse on-demand.
- **Refs**: `profiles/test/`, `skills/`, `commands/`
- **Estado**: aprobado

### Decisión: Playwright como capacidad independiente del perfil

- **memory_key**: `playwright-capability-independent`
- **Elección**: `playwright: { enabled, browser }` en `.ancletorc`, independiente de `profile`.
- **Descartado**: acoplar Playwright a `--profile test`.
- **Justificación**: habilita planear/ejecutar E2E en proyectos `general` y mantiene ortogonales los ejes de perfil y herramienta.
- **Refs**: `.ancletorc`, `src/cli/index.js`
- **Estado**: aprobado

### Decisión: MCP por npx sin mutar el proyecto

- **memory_key**: `playwright-mcp-npx-no-project-deps`
- **Elección**: registrar `playwright` con `npx -y @playwright/mcp@latest --browser <b>` e instalar sólo el binario del navegador; no tocar `package.json`.
- **Descartado**: agregar `@playwright/test` como dependencia del proyecto durante el install.
- **Justificación**: preserva el contrato zero-dependencies y evita mutar el manifiesto del usuario; el binario es lo único necesario para que el MCP maneje el navegador.
- **Refs**: `buildDefaultMcp`, `setupHostMcp`
- **Estado**: aprobado

### Decisión: política de viabilidad en AGENTS.md

- **memory_key**: `test-viability-policy`
- **Elección**: regla tool-agnostic en `LOCKED: test-automation` de `templates/AGENTS.md`, leída por propose/spec-writer; planear E2E sólo si hay herramienta y app arrancable, si no registrar el motivo.
- **Descartado**: duplicar la regla en cada skill o exigir `playwright.config.*` como condición.
- **Justificación**: un único punto de verdad evita divergencia entre `propose`, `ff`, `new` y `apply`.
- **Refs**: `templates/AGENTS.md`, `skills/ancleto-propose/SKILL.md`, `agents/spec-writer.md`
- **Estado**: aprobado
