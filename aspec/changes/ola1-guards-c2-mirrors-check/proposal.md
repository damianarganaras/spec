# Proposal: Ola 1 Bloque 3 — guards C2 semánticos y validación de contenido de mirrors en `check`

**Funcional con delta `ADDED` en `cli-diagnostics` y `prompt-contracts`.** Se agrega a
`ancleto check` la validación de contenido de los mirrors `.opencode/` y se migran los guards
literales `C2` de `test/content-guards.test.js` a asserts semánticos/de contrato/anclas estables,
desbloqueando el recorte de `agents/orchestrator.md` en Ola 2 sin perder garantías deterministas.

## Contexto

- `test/content-guards.test.js` contiene ~94 guards clasificados `C2` que fijan prosa literal de
  `agents/orchestrator.md` (~40) y `templates/AGENTS.md` (~7), además de otros literales frágiles.
  El recorte previsto de `agents/orchestrator.md` (`52 KB → ~18–24 KB`) extrayendo bloques no-núcleo
  a skills on-demand en Ola 2 rompería falsamente esa suite.
- `ancleto check` valida la existencia de mirrors `.opencode/` de `agents`, `commands` y `skills`, y
  sólo compara el frontmatter de `agents`; no detecta drift silencioso del contenido completo, como
  los 3 agentes que diferían en la auditoría de Ola 0.
- La auditoría acordó conservar intactos los guards deterministas (`C1` y la parte determinista de
  `C3`) y migrar únicamente los guards literales `C2`.

## Propuesta

### Entregable A — Migración de guards `C2`

- Migrar los guards literales `C2` de `test/content-guards.test.js` (especialmente los de
  `agents/orchestrator.md` y `templates/AGENTS.md`) a asserts semánticos, de contrato CLI/frontmatter
  o de anclas estables (keywords, tokens de contrato, headings contractuales), de modo que extraer
  bloques no-núcleo de `agents/orchestrator.md` a skills on-demand no rompa falsamente la suite.
- Conservar intactos todos los guards deterministas (`C1` y parte determinista de `C3`):
  referencias válidas, specs canónicas, permisos/frontmatter, no-delete, no tools ajenas,
  `machine-env` sin valores sensibles y allowlist.
- Mantener 0 directivas `eslint-disable` y `test/linter-config.test.js` en verde.

### Entregable B — Contenido de mirrors en `ancleto check`

- Fortalecer `ancleto check` para comparar el contenido de los mirrors `.opencode/` de `agents`,
  `commands` y `skills` contra su fuente canónica procesada para el host (adaptación de frontmatter y
  `model:` del tier cuando exista `.opencode/.ancleto-tier`).
- Reportar cada archivo con drift como aviso advisory accionable, con ruta relativa y remedio
  `ancleto upgrade`, sin alterar el exit code ni el reporte de faltantes/huérfanos.
- No generar falsos positivos por transformaciones legítimas del host ni evaluar huérfanos o
  archivos sin fuente canónica comparable.
- Cubrir con tests dedicados (`test/cli-check-mirrors.test.js`) el caso con drift y el estado
  sincronizado en verde; registrar el test en `test/affected-tests.json`.

### Entregable C — Validación, Snapshot T4 y cierre

- Correr gates post-archive: `npm run lint`, `node --test "test/*.test.js"` (reportar
  pass/skipped/fail y duración ms), `node src/cli/index.js check`,
  `node src/cli/index.js specs check` y `node src/cli/index.js discovery --check` (sólo observación,
  sin regenerar seed).
- Ejecutar el baseline read-only con `scripts/eval-baseline.mjs` a
  `C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola1-guards/baseline-t4-guards.json` y `.md`.
- Actualizar `aspec/backlog.md` registrando el cierre de Ola 1 completa (Bloques 1, 2 y 3).
- Revisión completa con `@reviewer` hasta `APPROVE` y archive con sync de specs.

## Requisitos

- Los guards `C2` migrados conservan la salvaguarda que cubrían y fallan si el invariante se
  elimina; ningún guard determinista `C1`/`C3` pierde cobertura.
- `ancleto check` detecta drift de contenido en mirrors `.opencode/` de `agents`, `commands` y
  `skills` y reporta el aviso accionable; en estado sincronizado no emite avisos de drift.
- La validación de contenido respeta las transformaciones legítimas del host y no cambia el exit
  code de `check` ni el contrato de faltantes/huérfanos.
- `test/cli-check-mirrors.test.js` cubre drift detectado y estado sincronizado; la suite mantiene
  0 directivas `eslint-disable` y `test/linter-config.test.js` sigue verde.
- `aspec/specs/cli-diagnostics/spec.md` y `aspec/specs/prompt-contracts/spec.md` se actualizan sólo
  vía sync/archive del delta.

## No objetivos

- No podar todavía `agents/orchestrator.md` (Ola 2).
- No implementar todavía `ancleto guard` ni plugin OpenCode (Ola 2).
- No regenerar el technical seed (`docs/technical-discovery/`).
- No tocar `JEV` ni `aspec/changes/ancleto-vscode-extension/`.
- No cambiar la versión de `package.json`, no hacer `git push` ni release npm.
- No agregar dependencias externas de runtime.

## Riesgos

- **Comparación demasiado estricta:** un check byte-a-byte generaría falsos positivos por la
  adaptación de frontmatter del host o por el tier aplicado. Mitigación: comparar contra la fuente
  canónica procesada por el mismo camino de adaptación/tier y cubrir el caso legítimo con test.
- **Migración que debilita garantías:** reemplazar literales por asserts demasiado laxos podría
  ocultar regresiones. Mitigación: cada guard migrado conserva una mutación que lo rompe y la
  revisión verifica que no se eliminó ninguna garantía `C1`/`C3`.
- **Test dedicado fuera del manifiesto:** una suite nueva que spawnea el CLI sin arista de import
  abre un `manifest-gap` en `test/test-selection.test.js`. Mitigación: registrarla en el coupling
  `src/cli/**` de `test/affected-tests.json` y correr `test/test-selection.test.js`.
- **Check sobre el propio repo:** el nuevo check de contenido debe quedar en verde sobre este
  checkout; si reporta drift real, regenerar mirrors sólo con `ancleto upgrade` y documentarlo.
- **Seed desactualizado:** `discovery --check` se ejecuta en modo observación; no regenerar el seed
  sin aprobación explícita.

## Validación planificada

- `npm run lint` (exit 0, sin `eslint-disable`).
- `node --test "test/*.test.js"` con pass/skipped/fail y duración ms reportados.
- `node --test test/cli-check-mirrors.test.js`, `node --test test/content-guards.test.js` y
  `node --test test/linter-config.test.js` para validaciones puntuales.
- `node src/cli/index.js check` (sin drift inesperado en `.opencode/`).
- `node src/cli/index.js specs check` y `node src/cli/index.js discovery --check` (observación).
- Baseline read-only:
  `node scripts/eval-baseline.mjs --out C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola1-guards/baseline-t4-guards.json --markdown-out C:/Users/damia/AppData/Local/Temp/ancleto-spec-ola1-guards/baseline-t4-guards.md`.

## Autorización de paths

Permitidos para este change:

- `aspec/changes/ola1-guards-c2-mirrors-check/**`
- `test/content-guards.test.js`
- `src/cli/index.js` (y módulos de soporte internos si la implementación lo requiere)
- `test/cli-check-mirrors.test.js` (nuevo)
- `test/cli.test.js` (sólo si un test existente de `check` queda acoplado)
- `test/affected-tests.json`
- `test/test-selection.test.js` (sólo si un pin de selección lo requiere)
- `test/linter-config.test.js` (sólo si un pin lo requiere)
- `aspec/specs/**` (sólo vía sync/archive del delta)
- `aspec/backlog.md`

Fuera de autorización: `agents/orchestrator.md`, `docs/technical-discovery/**`, `JEV/**`,
`aspec/changes/ancleto-vscode-extension/**`, `package.json` (versión), `ancleto guard`/plugin
OpenCode, cualquier push o release npm.

## Decisiones

- **memory_key:** content-guards-c2-semantic-migration
  **Elección:** migrar los guards `C2` literales a asserts semánticos, de contrato CLI/frontmatter o de anclas estables, conservando intactos `C1` y la parte determinista de `C3`.
  **Descartado:** mantener los literales `C2` y postergar su migración hasta Ola 2, o recortar `agents/orchestrator.md` sin migrarlos.
  **Justificación:** desacopla el recorte de `agents/orchestrator.md` de la suite sin perder garantías deterministas ni introducir `eslint-disable`.
  **Refs:** `spec:prompt-contracts#Guards C2 semánticos y estables ante el recorte de prompts`, `path:test/content-guards.test.js`
  **Estado:** propuesto

- **memory_key:** check-mirror-content-drift
  **Elección:** validar en `ancleto check` el contenido de los mirrors `.opencode/` de `agents`, `commands` y `skills` contra la fuente canónica procesada para el host y el tier, emitiendo un aviso advisory accionable con remedio `ancleto upgrade` sin alterar el exit code.
  **Descartado:** limitar `check` a existencia/frontmatter o comparar bytes crudos ignorando las transformaciones legítimas del host.
  **Justificación:** detecta el drift silencioso de contenido observado en Ola 0 sin falsos positivos por adaptación de host ni romper el contrato no bloqueante de `check`.
  **Refs:** `spec:cli-diagnostics#check reporta drift de contenido en los mirrors de assets`, `path:src/cli/index.js`
  **Estado:** propuesto

- **memory_key:** check-content-drift-opencode-scope
  **Elección:** acotar la comparación de contenido a los mirrors `.opencode/` en este bloque, reutilizando la adaptación de host/tier para las transformaciones legítimas.
  **Descartado:** extender la validación de contenido a todos los hosts en el mismo change.
  **Justificación:** cubre el caso observado (mirrors `.opencode/`) con mínimo riesgo y deja la generalización multi-host para un change posterior.
  **Refs:** `spec:cli-diagnostics#check reporta drift de contenido en los mirrors de assets`, `path:src/cli/index.js`
  **Estado:** propuesto
