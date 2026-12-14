# Proposal: Migración de la publicación CI de npm a Trusted Publishing (OIDC)

## Clasificación

**Funcional con delta `ADDED`.** La autenticación de publicación cambia de un secreto de larga vida
a OIDC; la documentación operativa y la suite declarada deben reflejarlo. Ninguna capability
canónica cubre la publicación a npm: `aspec/specs/linter-standard/spec.md:60-72` solo fija el gate
de lint dentro de `publish.yml`. El delta agrega la capability nueva `npm-publishing`.

## Problema

El job `publish` de `.github/workflows/publish.yml` autentica con
`NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}` (`:52-53`) y `actions/setup-node@v5` fija
`registry-url: https://registry.npmjs.org` (`:24`). Ese par obliga a mantener y rotar un token
granulado con permiso de publicación.

Además, quitar solo el secreto no alcanza: con `registry-url` y sin `NODE_AUTH_TOKEN`, setup-node
escribe una línea `_authToken` en el `.npmrc` del runner y el handshake OIDC nativo falla
(`ENEEDAUTH`/404). El paquete es público, sin dependencias privadas, así que el registro público es
el destino por defecto y `registry-url` no aporta nada.

La documentación del seed sigue presentando `NODE_AUTH_TOKEN` como credencial de publicación
(`docs/technical-discovery/setup.md:99`, `docs/technical-discovery/integrations.md:122`), y ningún
test cubre el contrato de autenticación del workflow: `test/linter-config.test.js:61-68` solo
valida el orden `npm ci → lint → test`.

## Propuesta

Migrar el job a Trusted Publishing por OIDC (Option B), con cuatro cambios acotados al workflow:

1. **`permissions:`** — conservar `contents: write` y agregar `id-token: write`. Ese permiso es el
   que habilita el token OIDC que npm intercambia por una credencial de publicación de corta
   duración.
2. **`actions/setup-node@v5`** — conservar `node-version: 24` y `package-manager-cache: false`;
   quitar `registry-url`. Sin token, `registry-url` materializa una línea `_authToken` en `.npmrc`
   y rompe el handshake (ver Decisiones).
3. **Paso `Publish to npm`** — quitar el bloque `env: NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}`.
4. **Comando de publicación** — conservar el guard de idempotencia
   (`npm view "@ancleto/spec@${PKG_VERSION}" version` → omitir si ya existe) y
   `npm publish --access public`, sin `--provenance`: npm genera la atestación de provenance
   automáticamente cuando publica con OIDC. Opcionalmente, registrar `npm --version` justo antes
   del publish como evidencia de que Node 24 trae una versión de npm compatible con OIDC
   (>= 11.5.1).

Complementos del change:

- Alinear `docs/technical-discovery/setup.md` e `integrations.md` con OIDC.
- Agregar un guard de regresión a la suite declarada que falle si el workflow reintroduce
  `registry-url`, `NPM_TOKEN` o `NODE_AUTH_TOKEN`, y declararlo en `test/affected-tests.json`
  (el test no tiene arista de import a `src/`; sin la declaración, el guard de
  `test/test-selection.test.js:528-538` falla).

El release sigue disparándose solo por `push` de tags `v*` o `workflow_dispatch`; mergear a `main`
no publica ni crea Release.

## Capability

**`npm-publishing`** (nueva) — autenticación y ejecución de la publicación del paquete en npm desde
CI. Cubre: OIDC sin credenciales de larga vida, ausencia de `registry-url` en `setup-node`,
idempotencia con provenance automática, y coherencia entre documentación operativa y guard de
regresión. No cubre el versionado del release ni la creación del GitHub Release, que no cambian.

## Baseline / Evidencia

- `.github/workflows/publish.yml:9-10` — `permissions: contents: write` (sin `id-token`).
- `.github/workflows/publish.yml:21-25` — `setup-node@v5` con `node-version: 24`, `registry-url` y
  `package-manager-cache: false`.
- `.github/workflows/publish.yml:45-53` — guard de idempotencia, `npm publish --access public` y
  `env: NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}`.
- `.github/workflows/publish.yml:3-7` — triggers `push` de tags `v*` y `workflow_dispatch`.
- `docs/technical-discovery/setup.md:99`, `docs/technical-discovery/integrations.md:122` — el token
  como credencial de publicación.
- `test/linter-config.test.js:61-68` — único test que lee `publish.yml`; valida orden, no
  autenticación.
- Estado de partida: `package.json` 0.44.0; rama `chore/npm-trusted-publishing-oidc` creada desde
  `origin/main` @ `7b37256`; worktree limpio.

## Scope

In scope:

- Los cuatro cambios del workflow (permisos, `setup-node`, `env` del publish, comando de
  publicación).
- Alineación de `docs/technical-discovery/setup.md` e `integrations.md`.
- Guard de regresión en la suite declarada y su coupling en `test/affected-tests.json`.
- Gates de validación declarados y el proceso de rama, PR y merge.

Out of scope (explícito):

- Bump de `package.json` a 0.44.1 (ni `package-lock.json` ni `CHANGELOG.md`).
- Crear o pushear tags `v*`.
- Ejecutar `gh workflow run publish.yml`.
- Borrar o modificar el secreto `NPM_TOKEN` en GitHub.
- Cualquier cambio relacionado con JEV (juez, medición de AUC, `--require`).
- `aspec/changes/ancleto-vscode-extension/` (change ajeno).
- Regenerar el technical seed completo: solo se editan a mano los dos documentos afectados y el
  chequeo de frescura queda para el protocolo de archive.

## Garantías

- **El merge no publica**: el workflow conserva `on.push.tags: ['v*']` y `workflow_dispatch`;
  mergear a `main` no dispara `publish.yml`.
- **Idempotencia preservada**: si `npm view` resuelve la versión, no se ejecuta `npm publish`; la
  rama de omisión no cambia.
- **Sin cambio de runtime**: el change no toca `src/`, `package.json`, `package-lock.json` ni el
  contenido publicado del paquete.

## Riesgos y mitigación

- **Trusted Publisher no configurado en npmjs.com**: el handshake exige que el paquete declare este
  repositorio y el nombre del workflow (`publish.yml`). Si falta, el próximo release falla con
  `ENEEDAUTH`/404. Mitigación: prerequisito manual fuera del repo; se confirma en el próximo
  release con tag. **Riesgo residual declarado**: este change no puede probar el handshake real
  porque tiene prohibido crear tags y disparar el workflow manualmente.
- **Versión de npm sin soporte OIDC**: el handshake requiere npm >= 11.5.1; Node 24 lo trae.
  Mitigación: registrar `npm --version` antes del publish deja la evidencia en el log.
- **Cobertura estática**: lint, tests y el guard prueban la forma del workflow, no el intercambio
  OIDC. Mitigación: riesgo residual declarado; el guard solo previene la regresión del token y de
  `registry-url`.
- **Guard frágil ante reformateo del YAML**: mitigado leyendo bloques (`permissions`,
  `setup-node`, `Publish to npm`) y afirmando presencia/ausencia de claves, no un diff textual.
- **Seed stale**: editar `publish.yml` cambia el hash registrado en
  `docs/technical-discovery/.discovery-state.json`, así que `ancleto discovery --check` puede
  reportar `STALE` (impacto esperado: `minor`). Se anota al archivar; regenerar requiere aprobación
  explícita.
- **Test nuevo sin arista de import**: `test/test-selection.test.js` exige que todo test de la
  suite sin cierre a `src/` esté declarado en el manifiesto; se declara en la misma tarea del guard.

## Decisiones

- **memory_key:** npm-publish-oidc-trusted-publishing
  **Elección:** publicar con Trusted Publishing por OIDC (`id-token: write`) y eliminar
  `NPM_TOKEN`/`NODE_AUTH_TOKEN` del job.
  **Descartado:** mantener el token granulado en `secrets.NPM_TOKEN` y exportarlo como
  `NODE_AUTH_TOKEN`.
  **Justificación:** elimina un secreto de larga vida y su rotación; npm emite la atestación de
  provenance automáticamente con OIDC y el workflow corre en GitHub Actions, que soporta el
  intercambio. Requiere npm >= 11.5.1, incluido en Node 24.
  **Refs:**
  - path:.github/workflows/publish.yml
  - path:docs/technical-discovery/setup.md
  - change:npm-trusted-publishing-oidc

  **Estado:** propuesto

- **memory_key:** npm-publish-sin-registry-url
  **Elección:** quitar `registry-url` de `actions/setup-node@v5`.
  **Descartado:** conservar `registry-url: https://registry.npmjs.org` junto con OIDC.
  **Justificación:** con `registry-url` y sin `NODE_AUTH_TOKEN`, setup-node escribe una línea
  `_authToken` en `.npmrc` que rompe el handshake OIDC nativo (`ENEEDAUTH`/404); el paquete es
  público y sin dependencias privadas, así que `npm publish` resuelve el registro público por
  defecto y la configuración es redundante.
  **Refs:**
  - path:.github/workflows/publish.yml

  **Estado:** propuesto

- **memory_key:** npm-publish-env-token-removal
  **Elección:** quitar por completo el bloque `env: NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}` del
  paso `Publish to npm`.
  **Descartado:** dejar el `env` vacío o apuntarlo a un token alternativo.
  **Justificación:** la presencia de `NODE_AUTH_TOKEN` es la causa directa de que npm resuelva
  autenticación por token en lugar del handshake OIDC; eliminar el bloque es la condición para que
  el publicador nativo de OIDC tome el control. Un `env` vacío conserva una credencial declarada sin
  valor, que no aporta nada y confunde la lectura del contrato.
  **Refs:**
  - path:.github/workflows/publish.yml
  - path:docs/technical-discovery/setup.md

  **Estado:** propuesto

- **memory_key:** npm-publish-provenance-automatica
  **Elección:** mantener `npm publish --access public` sin `--provenance`.
  **Descartado:** agregar `--provenance` explícito al comando.
  **Justificación:** npm genera la atestación automáticamente cuando publica con OIDC; el flag es
  redundante y agrega una superficie que puede quedar desactualizada respecto del mecanismo real de
  autenticación.
  **Refs:**
  - path:.github/workflows/publish.yml

  **Estado:** propuesto

- **memory_key:** npm-publish-guard-ownership
  **Elección:** el guard de regresión vive en `test/publish-workflow.test.js`, declarado en
  `test/affected-tests.json` bajo los triggers del workflow y de los dos documentos.
  **Descartado:** extender `test/linter-config.test.js`, que ya lee `publish.yml`.
  **Justificación:** `linter-standard` posee el gate de lint, no la autenticación de publicación;
  un archivo por contrato evita mezclar responsabilidades y conserva intacto el oráculo del lint
  que fija el orden `npm ci → lint → test`.
  **Refs:**
  - path:test/linter-config.test.js
  - path:aspec/specs/linter-standard/spec.md
  - path:test/affected-tests.json

  **Estado:** propuesto

## Validación planeada

Comandos declarados en `PRODUCT.md` → `## Project Commands`:

- Lint: `npm run lint`.
- Tests acotados: `node --test test/publish-workflow.test.js test/linter-config.test.js test/test-selection.test.js`.
- Suite declarada: `npm test` (`node --test "test/*.test.js"`).
- Speccheck: `node src/cli/index.js specs check --change npm-trusted-publishing-oidc`.
- Review SDD: `@reviewer`.
- Format: `not-configured` (el repo no declara formatter). Typecheck: no aplica (paquete
  JavaScript sin `tsconfig.json`).

Entorno declarado: Windows PowerShell 5.1, EOL `lf` (`.ancleto/machine-env.md`).

## Open questions

Ninguna que bloquee el change. Queda una decisión externa al repositorio: confirmar en npmjs.com que
el Trusted Publisher de `@ancleto/spec` declara este repositorio y el workflow `publish.yml`. Es un
prerequisito de despliegue y se verifica en el próximo release con tag, fuera del alcance de este
change.
