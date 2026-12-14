# Spec: npm-publishing

## Requirements

### Requirement: Publicación npm autenticada con Trusted Publishing (OIDC)

The system SHALL autenticar la publicación de `@ancleto/spec` en npm mediante Trusted Publishing por OIDC, sin credenciales de larga vida. El workflow `.github/workflows/publish.yml` SHALL declarar `permissions` con `contents: write` e `id-token: write`, y el paso de publicación SHALL NOT declarar `NPM_TOKEN` ni `NODE_AUTH_TOKEN` en `env` ni referenciar `secrets.NPM_TOKEN` en ningún paso del job. El disparador SHALL permanecer en `push` de tags `v*` y `workflow_dispatch`, de modo que un merge a `main` no publique.

#### Scenario: Permisos OIDC declarados

- **WHEN** se inspecciona el bloque `permissions` del workflow
- **THEN** incluye `contents: write`
- **AND** incluye `id-token: write`

#### Scenario: Paso de publicación sin token de larga vida

- **WHEN** se inspecciona el paso `Publish to npm`
- **THEN** no declara `env: NODE_AUTH_TOKEN`
- **AND** ningún paso del job referencia `secrets.NPM_TOKEN`

#### Scenario: El merge a main no publica

- **WHEN** se revisa el disparador del workflow
- **THEN** se activa solo con `push` de tags `v*` o `workflow_dispatch`
- **AND** un merge a `main` no ejecuta la publicación

### Requirement: setup-node sin registry-url para no romper el handshake OIDC

The system SHALL configurar `actions/setup-node@v5` con `node-version: 24` y `package-manager-cache: false`, y SHALL NOT declarar `registry-url`. Con `registry-url` y sin `NODE_AUTH_TOKEN`, setup-node escribe una línea `_authToken` en `.npmrc` que rompe el handshake OIDC nativo (`ENEEDAUTH`/404); el paquete es público y no tiene dependencias privadas, por lo que `npm publish` resuelve el registro público por defecto.

#### Scenario: Step de setup-node sin registry-url

- **WHEN** se inspecciona el step `actions/setup-node@v5`
- **THEN** conserva `node-version: 24`
- **AND** conserva `package-manager-cache: false`
- **AND** no declara `registry-url`

#### Scenario: Publicación al registro público por defecto

- **WHEN** el workflow ejecuta `npm publish --access public`
- **THEN** el registro público de npm es el destino por defecto
- **AND** no existe un `.npmrc` generado con una línea `_authToken`

### Requirement: Publicación idempotente con provenance automática

The system SHALL mantener la publicación idempotente: el workflow SHALL consultar `npm view "@ancleto/spec@${PKG_VERSION}" version` antes de publicar y SHALL omitir `npm publish` cuando la versión ya existe. Cuando la versión no existe, SHALL ejecutar `npm publish --access public` sin `--provenance`, porque npm genera la atestación de provenance automáticamente al publicar con OIDC.

#### Scenario: Versión ya publicada

- **WHEN** `npm view "@ancleto/spec@${PKG_VERSION}" version` resuelve la versión
- **THEN** el workflow registra que la publicación se omite
- **AND** no ejecuta `npm publish`

#### Scenario: Versión nueva

- **WHEN** `npm view "@ancleto/spec@${PKG_VERSION}" version` no resuelve la versión
- **THEN** el workflow ejecuta `npm publish --access public`
- **AND** no agrega `--provenance` al comando

### Requirement: Documentación y guard de regresión alineados con OIDC

The system SHALL describir la autenticación por Trusted Publishing/OIDC en `docs/technical-discovery/setup.md` y `docs/technical-discovery/integrations.md`, y SHALL NOT presentar `NODE_AUTH_TOKEN` ni `NPM_TOKEN` como credencial de publicación en CI. La suite declarada SHALL incluir un guard que falle si el workflow reintroduce `registry-url`, `NPM_TOKEN` o `NODE_AUTH_TOKEN`, o si la documentación vuelve a presentar el token como credencial de publicación.

#### Scenario: Documentación alineada con OIDC

- **WHEN** se inspeccionan `docs/technical-discovery/setup.md` y `docs/technical-discovery/integrations.md`
- **THEN** describen la autenticación de publicación por Trusted Publishing/OIDC
- **AND** no listan `NODE_AUTH_TOKEN` como variable de publicación

#### Scenario: Guard de regresión del contrato de publicación

- **WHEN** el workflow vuelve a declarar `registry-url` o un `env` con `NPM_TOKEN`/`NODE_AUTH_TOKEN`
- **THEN** la suite declarada falla con el guard del contrato de publicación
- **AND** lo mismo ocurre si la documentación vuelve a presentar el token como credencial de publicación
