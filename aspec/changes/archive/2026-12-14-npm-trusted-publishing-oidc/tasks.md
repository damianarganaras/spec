# Tasks: npm-trusted-publishing-oidc

> Orden de ejecución: secciones 1-3 son implementación, 4 es validación, 5 es el cierre de rama y
> PR, y 6 el cierre aspec. Las validaciones usan solo los comandos declarados en `PRODUCT.md` →
> `## Project Commands`.

## 1. Workflow de publicación (OIDC)

- [x] 1.1 En `.github/workflows/publish.yml`, bloque `permissions`: conservar `contents: write` y
  agregar `id-token: write`.
- [x] 1.2 En el step `actions/setup-node@v5`: conservar `node-version: 24` y
  `package-manager-cache: false`; quitar `registry-url: https://registry.npmjs.org`.
- [x] 1.3 En el paso `Publish to npm`: quitar el bloque
  `env: NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}`.
- [x] 1.4 Conservar el guard de idempotencia
  (`npm view "@ancleto/spec@${PKG_VERSION}" version`) y `npm publish --access public`; no agregar
  `--provenance`. Opcional: registrar `npm --version` inmediatamente antes de `npm publish` como
  evidencia de que Node 24 trae una versión de npm compatible con OIDC.
- [x] 1.5 Verificar que los triggers siguen siendo `push` de tags `v*` y `workflow_dispatch`, y que
  ningún paso del job referencia `NPM_TOKEN`/`NODE_AUTH_TOKEN`.

## 2. Documentación

- [x] 2.1 En `docs/technical-discovery/setup.md`: quitar la fila `NODE_AUTH_TOKEN` de "Variables de
  entorno" y declarar Trusted Publishing (OIDC) en la fila "Publicar (CI)", sin token de npm.
- [x] 2.2 En `docs/technical-discovery/integrations.md` → "Publicación": reemplazar
  `Variables: NODE_AUTH_TOKEN y GITHUB_TOKEN/GH_TOKEN` por la autenticación OIDC del publish más
  `GITHUB_TOKEN`/`GH_TOKEN` para el Release; aclarar que `setup-node` no fija `registry-url`.
- [x] 2.3 Buscar `NPM_TOKEN` y `NODE_AUTH_TOKEN` en `docs/technical-discovery/**`, `PRODUCT.md` y
  `test/**`: ninguna pieza vigente debe presentarlos como credencial de publicación. Las menciones
  históricas en `CHANGELOG.md`, `aspec/backlog.md` y `aspec/changes/archive/**` se dejan intactas y
  se registra la revisión.

## 3. Guard de regresión

- [x] 3.1 Crear `test/publish-workflow.test.js` que lea `.github/workflows/publish.yml` y afirme:
  `permissions` con `contents: write` e `id-token: write`; `setup-node@v5` con `node-version: 24`,
  `package-manager-cache: false` y sin `registry-url`; el paso de publicación sin
  `NODE_AUTH_TOKEN` ni `secrets.NPM_TOKEN`; el guard `npm view` y `npm publish --access public`
  presentes.
- [x] 3.2 En el mismo test, afirmar que `docs/technical-discovery/setup.md` e
  `integrations.md` mencionan Trusted Publishing/OIDC y no declaran `NODE_AUTH_TOKEN` como
  credencial de publicación.
- [x] 3.3 Declarar `test/publish-workflow.test.js` en `test/affected-tests.json` con un coupling
  cuyos triggers sean `.github/workflows/publish.yml`,
  `docs/technical-discovery/setup.md` y `docs/technical-discovery/integrations.md`. El test no
  tiene arista de import a `src/`, así que el manifiesto es su única vía de selección y el guard de
  `test/test-selection.test.js` exige la declaración.

## 4. Validación

- [x] 4.1 Ejecutar `npm run lint` → sin errores.
- [x] 4.2 Ejecutar
  `node --test test/publish-workflow.test.js test/linter-config.test.js test/test-selection.test.js`
  → verde.
- [x] 4.3 Ejecutar la suite declarada `npm test` → verde.
- [x] 4.4 Ejecutar `node src/cli/index.js specs check --change npm-trusted-publishing-oidc` →
  canónico (exit 0).
- [x] 4.5 Review SDD con `@reviewer` sobre el diff del change; resolver los hallazgos antes de
  pushear.

## 5. Cierre de rama y PR

- [x] 5.1 Crear los commits convencionales en `chore/npm-trusted-publishing-oidc` (por ejemplo
  `chore(ci): publicar con Trusted Publishing OIDC`), sin `git add -A`.
- [ ] 5.2 Pushear la rama y abrir el PR contra `main` con el alcance y los gates corridos.
- [ ] 5.3 Mergear a `main` tras el review; el merge no dispara `publish.yml` (solo tags `v*` y
  `workflow_dispatch`).
- [x] 5.4 Confirmar que no se ejecutó ninguna acción prohibida: sin bump de `package.json`, sin tag
  `v*`, sin `gh workflow run publish.yml`, sin tocar el secreto `NPM_TOKEN` y sin cambios JEV.

## 6. Cierre aspec

- [x] 6.1 Actualizar `aspec/backlog.md` con lo hecho, lo descartado y lo pendiente, incluida la
  verificación del handshake OIDC real en el próximo release con tag.
- [x] 6.2 Archivar el change con `/cleto-archive` para sincronizar el delta a
  `aspec/specs/npm-publishing/spec.md` y chequear la frescura del seed.
