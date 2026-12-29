# Proposal: Telemetría CASD, routing adaptativo por tiers de modelo y fix de ventanas de consola

## Why

En Windows, cada subproceso que `@ancleto/spec` lanza (`ancleto guard`, `ancleto state`, git,
discovery, scripts de test) abre una consola negra efímera porque las llamadas a
`spawn`/`spawnSync` no pasan `windowsHide: true`. El parpadeo aparece en el plugin always-on de
OpenCode, en los comandos CLI, en los scripts de validación y en el helper de tests.

Además, el paquete v0.50.0 ya tiene las piezas sueltas del loop empírico pero no las conecta:

- `src/core/risk-scorer.js` (Change 4, puro y determinista) puntúa riesgo por rutas, y
  `src/core/tier-models.js` / `src/core/model-catalog.js` son dueños únicos de `TIERS`,
  `TIER_CHAINS`, `resolveTierModels` y `declaredModelIds`; sin embargo ningún comando traduce
  riesgo + tipo de paso a un tier recomendado. Todos los agentes usan el mismo modelo.
- La base de sesiones de OpenCode (`opencode.db`) concentra el histórico real de costo, turnos,
  tokens y herramientas, pero `ancleto stats failures` sólo la abre directo en modo read-only y
  no hay un scorecard por proyecto/change ni un puente con `scripts/eval-baseline.mjs` para el
  loop empírico CASD (telemetría → revisión/destilación offline → gate).
- `opencode.db` pesa ~18.5 GB y está en uso mientras OpenCode corre; abrirla directo es riesgoso
  y lento. Toda lectura debe hacerse sobre una copia temporal propia.

El change es el 5/5 final del Plan 10x sobre `main` v0.50.0. No toca JEV (`jev-spec`) ni el
change activo ajeno `aspec/changes/ancleto-vscode-extension/`.

## What Changes

- **R1 — `windowsHide: true` en todo subproceso hijo (prioridad #1):** agregar la opción en todas
  las llamadas `spawn`/`spawnSync`/`execFile`/`execFileSync` de `plugins/opencode/ancleto-guard.js`,
  `src/**`, `scripts/**` y `test/support/**`, preservando las demás opciones. Los wrappers o mocks
  que reenvían opciones deben conservar `windowsHide`. Los módulos puros (`model-catalog.js`,
  `tier-models.js`, `tier-routing.js` y `telemetry.js`) NO importan `node:child_process` ni agregan
  spawns.
- **R2 — `ancleto telemetry [--since 90d] [--db <path>] [--prune-days 30] [--json]`:** comando
  determinista que resuelve la ruta de la base (`ANCLETO_OPENCODE_DB` o
  `~/.local/share/opencode/opencode.db`), **copia** la base (y `-wal`/`-shm` si existen) a un
  directorio temporal propio —también cuando se pasa `--db`—, la abre con `node:sqlite`
  `DatabaseSync(..., { readOnly: true })` + `PRAGMA query_only = ON`, agrega métricas por proyecto
  y change (sesiones root/hijas, turnos assistant, tool calls, tokens input/cache_read/output/
  reasoning, costo USD, duración p50/p90, cache hit rate), limpia el temporal en `finally`, falla
  cerrado ante base ausente o esquema no soportado y soporta esquema v2
  (`session_v2`/`session_message`/`session_part`) y legacy (`session`/`message`/`part`). Mina
  `.ancleto/memory.db` en read-only (conteos, candidatos de poda) y emite un bloque `casd`
  comparable con `scripts/eval-baseline.mjs`.
- **R3 — Routing adaptativo por tiers:** nuevo módulo puro `src/core/tier-routing.js` que mapea
  riesgo (`low`/`medium`/`high`) + tipo de paso a tier 0..3 (Tier 0 determinista sin modelo; Tier 1
  rápido/barato; Tier 2 default; Tier 3 razonador profundo) y delega la resolución de modelos
  concretos en `resolveTierModels`/`model-catalog` sin declarar `TIERS`/`TIER_CHAINS`. Se expone
  como campo aditivo `routing` en `ancleto risk --json` y `ancleto state next --json`, sin cambiar
  campos existentes ni romper la latencia < 50 ms del control plane.
- **R4 — Allowlists, validación, archive y release 0.51.0:** `ancleto telemetry*` permitido en
  `@coder`, `@tester` y `@documenter`; `@technical-discovery` permanece endurecido y rechaza
  `ancleto telemetry*`; mirrors `.opencode/agents/` sincronizados vía `ancleto upgrade`; content
  guards actualizados; validaciones declaradas en verde; release MINOR 0.51.0 (`CHANGELOG.md`,
  `package.json`, `package-lock.json` root fields) y archive del change con
  `ancleto archive casd-telemetry-model-tiers --approve --allow-stale`.

## Impact

- Capacidades nuevas: `telemetry`, `tier-routing`, `windows-subprocess-hide`.
- Capacidad modificada: `agent-command-allowlists` (requirement
  `Allowlists de comandos state verify y archive en agentes habilitados`, reescrito completo con
  todos sus escenarios).
- Código: `plugins/opencode/ancleto-guard.js`, `src/cli/index.js`, `src/cli/commands/{risk,state}.js`,
  `src/cli/commands/telemetry.js` (nuevo), `src/core/telemetry.js` (nuevo),
  `src/core/tier-routing.js` (nuevo), `src/cli/commands/{guard,discovery}.js`,
  `src/core/{context-pack,validation-ledger,machine-env}.js`, `scripts/{test-affected,refresh-model-catalog}.mjs`,
  `test/support/cli.js`, `agents/{coder,tester,documenter}.md`, `test/affected-tests.json`,
  `test/content-guards.test.js`, `test/model-catalog.test.js`, `test/cli-risk.test.js`,
  `test/cli-state.test.js`, `package.json`, `package-lock.json`, `CHANGELOG.md`.
- Tests nuevos: `test/windows-hide.test.js`, `test/telemetry.test.js`,
  `test/cli-telemetry.test.js`, `test/tier-routing.test.js`.
- Riesgo de privacidad: la telemetría lee paths y métricas locales y sólo imprime en stdout/local;
  no sube datos ni escribe en `opencode.db` ni en `.ancleto/memory.db`.

### Supuestos y preguntas abiertas

- El esquema v2 de `opencode.db` se valida en implementación contra un fixture representativo y
  `PRAGMA table_info`; si faltan tablas o columnas requeridas el comando falla cerrado con error
  claro (exit 1), nunca inventa columnas.
- La memoria no registra accesos de uso; "regla sin citas/uso" se define de forma determinista
  como `type = 'rule'`, `status = 'active'`, sin bloque `Refs:` propio, no citada por otro nodo
  activo y con `created_at` más antigua que `--prune-days`.
- La atribución de sesiones a un change usa el slug del change en el título de la sesión; las no
  atribuibles se reportan aparte sin descartarse de los totales del proyecto.
- Copiar una base de ~18.5 GB es costoso; el comando es explícito/offline y una sola copia por
  invocación. Si la copia fina de WAL/SHM queda inconsistente, SQLite falla cerrado.
- E2E no aplica: el proyecto es una CLI Node/ESM sin aplicación web arrancable ni herramienta E2E
  declarada en `PRODUCT.md` → `## Project Commands`.

## Decisiones

- **memory_key:** telemetry-owner-module
  **Elección:** `src/core/telemetry.js` es dueño de resolución de ruta, copia segura a temporal, detección de esquema, agregación, minería de `.ancleto/memory.db` y bloque CASD; `src/cli/commands/telemetry.js` sólo parsea flags, imprime y define códigos de salida.
  **Descartado:** implementar la lógica dentro de `src/cli/index.js` junto a `stats failures`.
  **Justificación:** permite test determinista del núcleo con fixtures SQLite sin invocar el CLI, mantiene el módulo libre de `node:child_process` y no acopla la lectura nueva al camino legacy de `stats`.
  **Refs:** `spec:telemetry#Comando ancleto telemetry determinista y lectura segura de la base opencode`
  **Estado:** propuesto

- **memory_key:** telemetry-copy-to-temp-readonly
  **Elección:** copiar `opencode.db` (y `-wal`/`-shm` si existen) a un directorio temporal propio antes de abrirla, también con `--db`; abrir la copia con `readOnly: true` y `PRAGMA query_only = ON`; eliminar el temporal en `finally`.
  **Descartado:** abrir la base viva directamente en read-only o copiar sólo el archivo principal sin WAL/SHM.
  **Justificación:** la base real pesa ~18.5 GB y está en uso; copiar el conjunto principal + WAL/SHM da consistencia de lectura y garantiza que nunca se abre la fuente ni se dejan artefactos temporales. El mismo camino con `--db` hace uniformes los tests y fixtures.
  **Refs:** `spec:telemetry#Comando ancleto telemetry determinista y lectura segura de la base opencode`
  **Estado:** propuesto

- **memory_key:** tier-routing-pure-module
  **Elección:** módulo puro `src/core/tier-routing.js` que mapea riesgo + tipo de paso a tier 0..3 y delega la resolución de modelos concretos en `resolveTierModels`/`model-catalog`; no declara `TIERS` ni `TIER_CHAINS` y no importa `node:child_process`.
  **Descartado:** extender `src/core/risk-scorer.js` con tablas de modelos o duplicar `TIERS`/`TIER_CHAINS` dentro del scorer o del comando.
  **Justificación:** `tier-models.js` sigue siendo el dueño único de las tablas de modelos y `model-catalog.js` del snapshot; el scorer permanece puro y sólo de rutas. Menor complejidad y cumple los guards de `agent-model-tiers` que prohíben `child_process` en módulos puros.
  **Refs:** `spec:tier-routing#Recomendación pura de tier de modelo en src/core/tier-routing.js`
  **Estado:** propuesto

- **memory_key:** additive-routing-exposure
  **Elección:** exponer la recomendación como campo `routing` nuevo en `ancleto risk --json` y en `ancleto state next --json`; conservar intactos todos los campos y tipos existentes, y en `state next` no leer el catálogo para sostener la latencia < 50 ms.
  **Descartado:** cambiar `recommendedPath`/`next` a un objeto con tier, agregar campos con tipos nuevos a los existentes o crear un comando `tier` separado.
  **Justificación:** el contrato actual está cubierto por tests de forma exacta y por el orquestador; un campo aditivo es compatible y auditable. Resolver modelos en `state next` agregaría I/O de disco a un camino medido.
  **Refs:** `spec:tier-routing#Exposición aditiva del ruteo de tier en ancleto risk y ancleto state next`
  **Estado:** propuesto

- **memory_key:** telemetry-allowlist-role-scoped
  **Elección:** agregar `ancleto telemetry*` a las allowlists de `@coder`, `@tester` y `@documenter`; `@technical-discovery` mantiene su deny-list endurecida y rechaza `telemetry*`; mirrors sincronizados sólo vía `ancleto upgrade`.
  **Descartado:** habilitar `ancleto telemetry*` a todos los agentes con bash o dejarlo sólo en el orquestador.
  **Justificación:** sigue el patrón de `ancleto risk*` (comando read-only de diagnóstico) y mantiene el principio de menor privilegio; el agente endurecido no gana comandos nuevos.
  **Refs:** `spec:agent-command-allowlists#Allowlists de comandos state verify y archive en agentes habilitados`
  **Estado:** propuesto

- **memory_key:** windows-hide-all-subprocesses
  **Elección:** pasar `windowsHide: true` en todas las llamadas `spawn`/`spawnSync`/`execFile`/`execFileSync` del plugin, `src/**`, `scripts/**` y `test/support/**`, con un guard estático en tests que falla si algún call site de esos árboles no lo incluye.
  **Descartado:** arreglar sólo el plugin o sólo el comando `guard`.
  **Justificación:** cualquier subproceso de la CLI, scripts o helpers puede abrir una consola negra en Windows; cubrir todos los call sites elimina el parpadeo de raíz sin cambiar comportamiento ni requerir dependencias.
  **Refs:** `spec:windows-subprocess-hide#windowsHide en todo subproceso hijo de ancleto`
  **Estado:** propuesto
