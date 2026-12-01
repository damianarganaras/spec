# Spec: playwright

## Requirements

### Requirement: Habilitación opcional de Playwright en install e init

The system SHALL preguntar si habilitar Playwright durante `install` e `init` interactivos, persistir la elección en `.ancletorc` y permitir forzarla o desactivarla por flags en modo no interactivo.

#### Scenario: Habilitar Playwright por wizard

- **WHEN** se ejecuta `ancleto install` o `ancleto init` en un TTY y el usuario responde "Sí" a habilitar Playwright
- **THEN** se pregunta el navegador (`chrome`, `firefox`, `webkit`, `msedge`)
- **AND** se persiste `playwright: { enabled: true, browser: <elegido> }` en `.ancletorc`

#### Scenario: Deshabilitar Playwright por flag

- **WHEN** se ejecuta `ancleto install --no-playwright`
- **THEN** no se registra el MCP de Playwright ni se instala un navegador
- **AND** `.ancletorc.playwright.enabled` queda en `false`

#### Scenario: Idempotencia en reinstalación

- **WHEN** `.ancletorc` ya declara `playwright.enabled` y se vuelve a ejecutar `install` sin flags
- **THEN** se conserva la capacidad configurada sin volver a preguntar

### Requirement: Registro e instalación del MCP de Playwright

The system SHALL registrar el MCP de Playwright en el host configurado e instalar el binario del navegador elegido cuando la capacidad está habilitada, sin agregar dependencias de runtime al proyecto.

#### Scenario: Registro del MCP en el host

- **WHEN** `playwright.enabled` es verdadero
- **THEN** se agrega la entrada `playwright` con comando `npx -y @playwright/mcp@latest --browser <elegido>` al MCP del host
- **AND** la entrada se propaga a todos los hosts soportados por `setupHostMcp`

#### Scenario: Instalación fail-soft del navegador

- **WHEN** falla `npx playwright install <browser>`
- **THEN** se emite una advertencia y el `install` continúa sin abortar

#### Scenario: Sin mutación del proyecto

- **WHEN** se habilita Playwright
- **THEN** no se agregan `@playwright/test` ni otras dependencias al `package.json` del proyecto

#### Scenario: Preservación en upgrade e import

- **WHEN** un proyecto con Playwright habilitado ejecuta `upgrade` o `import`
- **THEN** la entrada MCP de Playwright se conserva o se regenera y no se pierde
