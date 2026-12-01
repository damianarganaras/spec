# Proposal: Eliminar el perfil `test` (skill-first)

## Problem

El perfil `test` quedó **deprecado** en `test-automation-skill`: la metodología de automatización vive ahora en la skill tool-agnostic `cleto-test`, que detecta la herramienta del proyecto. El perfil sigue existiendo como alias retrocompatible y arrastra superficie muerta:

- flags y código de perfil (`--profile`, `SUPPORTED_PROFILES`, `profileAssetsRoot`, `installProfileOverlay`, `scaffoldTestspec`);
- un overlay que reemplaza `tester.md`/`reviewer.md` y duplica lo que la skill ya resuelve;
- comandos `cleto-test-*` y un bloque `LOCKED: test-profile` en `AGENTS.md`;
- documentación que ofrece dos caminos para lo mismo.

Mantenerlo obliga a doble mantenimiento y confunde: un tester de Selenium no debería tener que “entrar a un perfil de Playwright”.

## Proposed change

Eliminar por completo el perfil `test` y su overlay, dejando la skill `cleto-test` como único camino de automatización de tests:

- Quitar `--profile` y todo el soporte de perfiles de `install`, `init`, `upgrade` e `import` (normalizar cualquier `.ancletorc.profile: "test"` existente a `general` con aviso, sin romper).
- Eliminar `profiles/test/` (agents, commands, templates) y `scaffoldTestspec`; `testspec/` deja de crearse automáticamente (la skill decide la estructura).
- Eliminar `SUPPORTED_PROFILES`, `validProfile`, `profileAssetsRoot`, `installProfileOverlay`, `scanProfileFlag` y las ramas `profile === 'test'`.
- Limpiar el bloque `LOCKED: test-profile`, la sección del perfil en `README.md`/`docs`, y las referencias en `agents/orchestrator.md`.
- Actualizar los tests que usan `--profile test` y la matriz de hosts para que ya no esperen overlay.

## Scope

In scope:

- Remover el flag `--profile` y los perfiles del código, manifests y ayuda.
- Migración de `.ancletorc` con `profile: "test"` → `general` (aviso, no destructivo).
- Eliminar `profiles/test/`, `scaffoldTestspec` y los comandos `cleto-test-*`.
- Limpiar docs, README, `templates/AGENTS.md` y agentes.
- Actualizar `test/cli.test.js`, `test/agent-model-coherence.test.js`, `test/host-matrix.test.js` y `test/content-guards.test.js`.

Out of scope:

- Cambiar el comportamiento de la skill `cleto-test`.
- Eliminar `testspec/` de proyectos que ya lo tengan (se deja intacto).
- Cambios en el motor de memoria o el contrato de la capacidad Playwright.

## Risks

- Ruptura de proyectos que pasan `--profile test`: mitigación con aviso de deprecación previa y normalización a `general` sin abortar.
- Tests acoplados al overlay: mitigación actualizándolos en el mismo change y corriendo la matriz completa de hosts.
- Pérdida de `testspec/` en proyectos existentes: mitigación no borrando directorios ya creados.
- Cambio breaking en la CLI: mitigación documentarlo en README/CHANGELOG y en la release correspondiente.

## Decisiones

### Decisión: eliminar el perfil test por completo

- **memory_key**: `remove-test-profile-complete`
- **Elección**: eliminar `--profile`, `profiles/test/`, `scaffoldTestspec` y el overlay; `cleto-test` es el único camino.
- **Descartado**: mantener el alias indefinidamente.
- **Justificación**: el perfil duplica la skill y confunde; la migración a `general` con aviso evita romper proyectos existentes.
- **Refs**: src/cli/index.js, profiles/test/, skills/cleto-test/SKILL.md
- **Estado**: aprobado
