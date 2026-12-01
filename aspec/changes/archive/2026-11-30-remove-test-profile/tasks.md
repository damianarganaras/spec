# Tasks: Eliminar el perfil `test`

## Fase 1 — Código

- [x] Quitar `SUPPORTED_PROFILES`, `DEFAULT_PROFILE`, `scanProfileFlag`, `validProfile`, `profileAssetsRoot`, `installProfileOverlay` y `scaffoldTestspec` de `src/cli/index.js`.
- [x] Quitar `--profile` de `install`, `init`, `upgrade` e `import`; normalizar `.ancletorc.profile === 'test'` a `general` con aviso (no abortar).
- [x] Quitar las ramas `profile === 'test'` y el campo `profile` del manifiesto (o fijarlo a `general` por compatibilidad).
- [x] Actualizar `INSTALL_USAGE`, `SUBCOMMAND_HELP.init`, la ayuda global y el aviso de deprecación.

## Fase 2 — Activos y docs

- [x] Eliminar `profiles/test/` (agents, commands, templates).
- [x] Quitar el bloque `LOCKED: test-profile` de `templates/AGENTS.md` y el párrafo de perfil de `agents/orchestrator.md`.
- [x] Actualizar `README.md`, `docs/guia-configuracion.md` y `docs/instalacion-manual.md` para eliminar `--profile test`.

## Fase 3 — Specs y tests

- [x] Delta `specs/test-profile/spec.md` con `## REMOVED Requirements` para los tres requirements del perfil.
- [x] Actualizar `test/cli.test.js`, `test/agent-model-coherence.test.js`, `test/host-matrix.test.js` y `test/content-guards.test.js` (sin `--profile`, sin overlay, sin `testspec/`).
- [x] Correr `npm run lint` y `npm test` completos.
- [x] Verificar manualmente `ancleto init` con un `.ancletorc` con `profile: "test"` (migra a `general` con aviso).
