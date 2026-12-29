# Proposal: `ancleto pack` (Context Compiler) y plugin `ancleto-guard.js` always-on

## Contexto

Hoy `@ancleto/spec` tiene el código determinista y los módulos de cálculo, pero no están cableados al
flujo del host ni consolidados en una sola invocación:

- El plugin OpenCode `plugins/opencode/ancleto-guard.js` implementa los 5 guards deterministas en
  `tool.execute.before`, pero hoy es **opt-in** y no está referenciado por ninguna configuración ni
  materializado por `install`/`upgrade`; los guards no corren solos.
- El contexto por stage (estado del repo, specs, memoria, entorno, diff, archivos, checks, seed) se
  arma con múltiples lecturas/llamadas encadenadas por el LLM (20+ round-trips por stage), inflando
  TTFT y gastando turnos que el código ya puede resolver de forma determinista. El seed técnico está
  desactualizado (`generatedAt 2026-12-01`, `pluginVersion 0.44.0` vs árbol `0.45.1`) y no debe
  regenerarse en este cambio.

La fuente de verdad del contexto ya existe en `src/core/` (`affected-set.js`,
`discovery-freshness.js`, `memory/engine.js`, `machine-env.js`, `test-selection.js`, `guard.js`).
Este cambio los conecta en un único compilador de contexto y activa el guard always-on en OpenCode
sin agregar dependencias de runtime ni cambiar los contratos existentes.

## Propuesta

### Entregable A — Plugin `ancleto-guard.js` always-on en OpenCode

- Cablear el plugin existente en la configuración OpenCode del repo (`opencode.json` → `plugins` con
  `"./plugins/opencode"`) para que los 5 guards deterministas corran automáticamente en
  `tool.execute.before`, con 0 turnos LLM, sin acceso a red, error estructurado cuando bloquea y
  overhead acotado (medición real incluyendo el arranque del proceso Node documentada en
  `plugins/opencode/README.md`; sin promesa dura de milisegundos); ante fallo o ausencia del CLI
  mantiene el fail-open actual.
- Extender el modelo de assets del host `opencode` en `install`/`upgrade`/`check`: materializar el
  plugin en `.opencode/plugins/` (autodescubierto por OpenCode), registrarlo en `installedPaths` y
  verificar drift/ausencia en `check` de forma idempotente. Otros hosts no reciben el plugin.
- Incluir `plugins/` en `package.json` → `files` para que el paquete publicado pueda materializarlo.
- Actualizar documentación (`README.md`, `README.es.md`, `plugins/opencode/README.md`) y tests de
  `guard-plugin`/`host-matrix`/`content-guards` al nuevo comportamiento always-on (con opt-out
  explícito `options.enabled: false` y sin mutar prompts ni definiciones de tools).

### Entregable B — `ancleto pack` (Context Compiler)

Comando único:

`ancleto pack --topic "<change|pregunta>" [--change <slug>] [--files a,b,c] [--budget 6000] [--scope ...] [--json]`

- Emite un pack determinista con 8 secciones en orden fijo, byte-estable (sin timestamps ni orden
  ambiguo, 100% KV-cache friendly): `STATE`, `SPECS`, `MEMORY`, `ENV`, `DIFF`, `FILES`, `CHECKS`,
  `SEED`.
- `MEMORY` reutiliza FTS5 de `src/core/memory/engine.js`; `FILES` reutiliza `src/core/affected-set.js`
  o `--files` con `file:line`/outline; `CHECKS` parsea `PRODUCT.md` → `## Project Commands` con
  `parseProjectCommands` de `src/core/guard.js`; `ENV` resume `.ancleto/machine-env.md`; `SEED`
  reporta `READY`/`PARTIAL`/`STALE` vía import directo en proceso de
  `src/core/discovery-freshness.js` (sin spawn del CLI); `STATE`/`DIFF`/`FILES` usan `git` con
  PowerShell 5.1 compatible (sin `rg`), parseando `git status --porcelain -z` (o
  `core.quotepath=false` + split de renames) para que renames y paths con espacios sean seeds
  válidos de `affected-set`.
- `--budget` en tokens con la convención determinista ya usada (`CHARS_PER_TOKEN`): si se excede,
  `truncated: true` y lista explícita de ítems omitidos para reintentar con `--scope`.
- Reutilizar módulos core sin nuevas dependencias de runtime y sin tocar `JEV/` ni
  `aspec/changes/ancleto-vscode-extension/`.
- Habilitar `ancleto pack*` en el allowlist de bash de los agentes habilitados
  (`technical-discovery`, `coder`, `tester`, `documenter`, `technical-seed-writer`), respetando
  last-match-wins y las denegaciones de ramas protegidas/no-push; en `technical-discovery`, agregar
  denys posteriores para metacaracteres/encadenamiento de shell que impidan `ancleto pack ... && git push`.

### Entregable C — Verificación, archive y preparación de release `0.46.0`

- Tests afectados + suite completa en verde, lint limpio, `ancleto check` sin drift de mirrors.
- Archive del change con merge determinístico de los deltas a `aspec/specs/`.
- Preparación de release minor `0.46.0`: `package.json`, `package-lock.json` (sólo los dos campos
  raíz de versión), `CHANGELOG.md`, mirrors/CLI sincronizados. Push/publish quedan listos y
  commiteados; si el deny-list los bloquea, se deja documentado.

## Requisitos

Deltas de spec:

- `specs/context-pack/spec.md` (capability nueva `context-pack`): compilador determinista, salida
  estable, presupuesto/truncamiento con `--scope`, reutilización de módulos core y allowlist de
  agentes.
- `specs/opencode-guard-plugin/spec.md`: REMOVED del requisito opt-in; ADDED del requisito
  always-on cableado por `install`/`upgrade`/`check`; MODIFIED del requisito de documentación para
  reflejar activación always-on y opt-out.

## No objetivos

- Regenerar el seed técnico (`docs/technical-discovery/**`) o el archivo de Repomix.
- Tocar `JEV/**`, `aspec/changes/ancleto-vscode-extension/**` ni proyectos de terceros.
- Agregar dependencias de runtime o tooling que requiera `rg`.
- Cambiar el contrato de `ancleto guard` ni duplicar sus 5 reglas en el plugin.
- Reescribir prompts/contratos de agentes más allá de las allowlists de bash.
- Publicar en npm si el deny-list lo impide (queda commiteado y listo).

## Riesgos

- **Romper la matriz de hosts:** mitigado limitando la wirencia del plugin al host `opencode`,
  manteniendo idempotencia byte-a-byte y ajustando `host-matrix` para reflejar el asset nuevo.
- **Reactivar opt-in en tests/documentación:** mitigado con tasks explícitas de actualización de
  `guard-plugin.test.js`, `content-guards.test.js`, `README.md`, `README.es.md` y
  `plugins/opencode/README.md`.
- **Salida no determinista del pack:** mitigado fijando orden de secciones, ordenamiento de listas y
  prohibición de timestamps/rutas absolutas, con test de dos ejecuciones byte-idénticas.
- **Truncamiento silencioso o budget excedido:** mitigado con `truncated`, `omitted` y `--scope`.
- **Overhead del hook y arranque de Node:** el plugin invoca un proceso `node` por comando; el
  arranque del proceso (win32/PowerShell 5.1/Node 24) domina la latencia y no es una promesa de
  milisegundos verificable. Mitigado definiendo un contrato verificable (determinista, 0 turnos LLM,
  sin red, overhead acotado, fail-open) y documentando la medición real en
  `plugins/opencode/README.md`; cualquier valor en ms se etiqueta como objetivo medido, no como
  SHALL.
- **Conflicto con `opencode.json` del usuario:** `install`/`upgrade` materializa en
  `.opencode/plugins/` (autodescubierto) sin reescribir la config del proyecto; el `plugins` del
  repo se versiona acá.

## Validación planificada

Comandos declarados en `PRODUCT.md` → `## Project Commands`:

- `npm run lint`
- `npm test`
- Validaciones acotadas con rutas explícitas: `node --test test/context-pack.test.js test/cli-pack.test.js test/guard-plugin.test.js test/delta-spec-structure.test.js`
- `node src/cli/index.js specs check --change ancleto-pack-context-compiler`
- `node src/cli/index.js check`
- `node src/cli/index.js guard --help` y verificación de `ancleto pack --help` / `--json`

## Autorización de paths

- `aspec/changes/ancleto-pack-context-compiler/**` (y `aspec/changes/archive/*-ancleto-pack-context-compiler/**` al archivar)
- `aspec/specs/context-pack/spec.md` y `aspec/specs/opencode-guard-plugin/spec.md` (sólo vía sync/archive)
- `src/core/context-pack.js`, `src/cli/commands/pack.js`, `src/cli/index.js`
- `plugins/opencode/**`
- `opencode.json`
- `agents/technical-discovery.md`, `agents/coder.md`, `agents/tester.md`, `agents/documenter.md`, `agents/technical-seed-writer.md`
- `.opencode/agents/**`, `.opencode/commands/**`, `.opencode/skills/**` (mirrors regenerados por `upgrade`)
- `test/context-pack.test.js`, `test/cli-pack.test.js`, `test/guard-plugin.test.js`, `test/host-matrix.test.js`, `test/content-guards.test.js`, `test/test-selection.test.js`, `test/affected-tests.json`
- `README.md`, `README.es.md`, `plugins/opencode/README.md`
- `package.json`, `package-lock.json` (sólo los dos campos raíz `version`), `CHANGELOG.md`
- `aspec/backlog.md`

Fuera de alcance (prohibido tocar): `aspec/changes/ancleto-vscode-extension/**`, `JEV/**`,
`docs/technical-discovery/**`.

## Decisiones

- **memory_key:** opencode-guard-plugin-always-on-host-asset
  **Elección:** activar el plugin always-on cableándolo en `opencode.json` (`plugins: ["./plugins/opencode"]`) y materializándolo por `install`/`upgrade` del host `opencode` en `.opencode/plugins/` (autodescubierto), con verificación de drift en `check`.
  **Descartado:** editar automáticamente el `opencode.json` de cada proyecto durante `install`/`upgrade` o mantener el opt-in manual.
  **Justificación:** evita mutar la config del usuario, es idempotente con el modelo de assets por host y permite a `check` detectar ausencia/drift; `plugins/` se publica en el paquete para proyectos nuevos.
  **Refs:** `spec:opencode-guard-plugin#Plugin de guard OpenCode always-on cableado por install/upgrade/check`, `spec:opencode-guard-plugin#Delegación en ancleto guard sin mutar prompts ni tools`
  **Estado:** aprobado (aprobado por Damián, autorización ejecución end-to-end Plan 10x)

- **memory_key:** context-pack-secciones-fijas-deterministas
  **Elección:** un único comando `ancleto pack` con 8 secciones en orden fijo (`STATE`, `SPECS`, `MEMORY`, `ENV`, `DIFF`, `FILES`, `CHECKS`, `SEED`), salida sin timestamps ni rutas absolutas y listas ordenadas de forma determinista.
  **Descartado:** varios comandos por dominio o resúmenes generados por LLM dentro del pack.
  **Justificación:** una sola llamada reduce round-trips, y la estabilidad byte-a-byte habilita KV-cache y tests de igualdad exacta.
  **Refs:** `spec:context-pack#Compilador de contexto determinista en una invocación`, `spec:context-pack#Estabilidad byte a byte y compatibilidad con KV-cache`
  **Estado:** aprobado (aprobado por Damián, autorización ejecución end-to-end Plan 10x)

- **memory_key:** context-pack-presupuesto-truncamiento-explicito
  **Elección:** `--budget` en tokens con la estimación determinista `CHARS_PER_TOKEN` existente; al exceder, `truncated: true` y `omitted` explícito con secciones/ítems, reintentable con `--scope`.
  **Descartado:** truncar en silencio o exceder el presupuesto para “no perder contexto”.
  **Justificación:** el presupuesto es observable y auditable, sin tokenizer externo ni dependencias nuevas.
  **Refs:** `spec:context-pack#Presupuesto determinista con truncamiento explícito y fallback --scope`
  **Estado:** aprobado (aprobado por Damián, autorización ejecución end-to-end Plan 10x)

- **memory_key:** context-pack-reutiliza-modulos-core
  **Elección:** componer el pack reutilizando `affected-set`, `discovery-freshness`, `memory/engine`, `machine-env`, `test-selection` y `parseProjectCommands` de `guard.js`.
  **Descartado:** implementar parsers/probes nuevos o un motor de contexto paralelo.
  **Justificación:** mantiene una sola fuente de verdad para cada cálculo y preserva 0 dependencias de runtime.
  **Refs:** `spec:context-pack#Reutilización de módulos core y cero dependencias runtime`
  **Estado:** aprobado (aprobado por Damián, autorización ejecución end-to-end Plan 10x)

- **memory_key:** context-pack-allowlist-bash-last-match-wins
  **Elección:** agregar `'ancleto pack*': allow` en `agents/technical-discovery.md`, `coder.md`, `tester.md`, `documenter.md` y `technical-seed-writer.md`, siempre antes de las reglas de deny existentes.
  **Descartado:** abrir `'*': allow` en `technical-discovery` o dejar `pack` sin allowlist.
  **Justificación:** respeta el modelo last-match-wins de OpenCode y preserva las denegaciones de `git push`, reset, rebase, etc.
  **Refs:** `spec:context-pack#Allowlist de ancleto pack en agentes habilitados`, `spec:guard#Regla de commit acotado, no-push y ramas protegidas`
  **Estado:** aprobado (aprobado por Damián, autorización ejecución end-to-end Plan 10x)
