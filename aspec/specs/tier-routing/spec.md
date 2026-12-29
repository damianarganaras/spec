# Spec: tier-routing

## Purpose

TBD

## Requirements

### Requirement: Recomendación pura de tier de modelo en src/core/tier-routing.js

`src/core/tier-routing.js` SHALL exponer una recomendación pura y determinista de tier de modelo
que mapea riesgo (`low`, `medium`, `high`) y tipo de paso a un tier `0..3`:

- Tier 0 (código, sin modelo): `state`, `pack`, `guard`, `verify`, `conformity`, `risk`, `archive`,
  `memory-fts`, en cualquier nivel de riesgo.
- Tier 1 (rápido/barato): `triage`, `extract`, `summary`, `general` con riesgo `low`/`medium`; con
  riesgo `high` escalan a Tier 2.
- Tier 2 (default): `spec-authoring`, `implementation`, `tests` en cualquier riesgo.
- Tier 3 (razonador profundo): `architecture-decision`, `seed-generation` siempre, y `review` con
  riesgo `high` (con `low`/`medium`, `review` es Tier 2).
- Paso desconocido: Tier 2 con riesgo `low`/`medium` y Tier 3 con riesgo `high`; nunca desciende a
  Tier 0 ni Tier 1.
- Riesgo ausente o inválido SHALL normalizarse a `high` (fail-closed).

El módulo NO SHALL importar `node:child_process`, NO SHALL leer archivos para recomendar el tier y
NO SHALL declarar `TIERS` ni `TIER_CHAINS`: la resolución de modelos concretos SHALL delegarse en
`resolveTierModels`/`model-catalog` de `src/core/tier-models.js`, que sigue siendo el dueño único de
las tablas de modelos. La recomendación SHALL ser determinista y sin efectos secundarios.

#### Scenario: Pasos deterministas quedan en Tier 0

- **WHEN** se recomienda un tier para cualquiera de `state`, `pack`, `guard`, `verify`, `conformity`, `risk`, `archive`, `memory-fts` con riesgo `low`, `medium` o `high`
- **THEN** el tier recomendado es `0`

#### Scenario: Mapeo de pasos simples, default y profundos

- **WHEN** se recomienda para `triage`/`general` con riesgo `low` o `medium`
- **THEN** el tier es `1`
- **AND** `triage`/`general` con riesgo `high` recomiendan tier `2`
- **AND** `spec-authoring`, `implementation` y `tests` recomiendan tier `2` en cualquier riesgo
- **AND** `architecture-decision` y `seed-generation` recomiendan tier `3`

#### Scenario: Review escala según riesgo y el default es fail-closed

- **WHEN** se recomienda para `review` con riesgo `low` o `medium` y con riesgo `high`
- **THEN** devuelve tier `2` y tier `3` respectivamente
- **AND** `review` con riesgo ausente o inválido se normaliza a `high` y devuelve tier `3`
- **AND** un paso desconocido devuelve tier `2` con riesgo `low`/`medium` y tier `3` con riesgo `high`

#### Scenario: Resolución de modelos sin duplicar tablas

- **WHEN** se resuelven modelos concretos para el tier recomendado
- **THEN** la resolución delega en `resolveTierModels`/`model-catalog` y no re-declara `TIERS` ni `TIER_CHAINS`
- **AND** `tier-routing.js` no importa `node:child_process` ni lee archivos para recomendar el tier

### Requirement: Exposición aditiva del ruteo de tier en ancleto risk y ancleto state next

`ancleto risk --json` y `ancleto state next --json` SHALL exponer la recomendación de tier como un
campo nuevo `routing` con la forma `{ tier, step, risk, reason, models }`, sin cambiar nombre, tipo
ni valor de ningún campo existente (los payloads reales no incluyen `schemaVersion`).

En `ancleto risk --json`, `risk` SHALL ser el nivel calculado por el scorer y `step` SHALL derivarse
de `recommendedPath`: `fast-lane` → `general` y `spec-required` → `implementation`; `models` SHALL
resolverse best-effort vía `resolveTierModels`/`model-catalog` y quedar en `null` si la resolución
no está disponible, sin hacer fallar el comando. En `ancleto state next --json`, `step` SHALL
derivarse del próximo paso (`approve-contract` → `spec-authoring`, `commit-checkpoint` →
`implementation`, `tester-pass` → `tests`, `reviewer-verdict` → `review`, cierre/archivo o
`next: null` → `state`/`archive`) con riesgo normalizado a `high` (fail-closed); su `routing` NO
SHALL leer el catálogo (`models: null`) para preservar el objetivo de latencia `< 50 ms` del
control plane.

#### Scenario: `ancleto risk --json` conserva la forma existente y agrega `routing`

- **WHEN** se ejecuta `ancleto risk --files README.md --json`
- **THEN** la salida conserva `ok`, `risk`, `recommendedPath`, `paths` y `signals` con los mismos nombres, tipos y valores
- **AND** agrega `routing` con tier `1`, step `general` y `risk: "low"`

#### Scenario: `ancleto risk --json` con rutas de código de alto riesgo

- **WHEN** se ejecuta `ancleto risk --files src/core/state.js --json`
- **THEN** `recommendedPath` sigue siendo `"spec-required"` y `routing.step` es `"implementation"` con tier `2`

#### Scenario: `ancleto state next --json` agrega `routing` según el próximo paso

- **WHEN** el change está en estado `implementing` (próximo paso `tester-pass`) y se ejecuta `ancleto state next --json`
- **THEN** los campos existentes (`change`, `state`, `next`, `pendingGates`, `parallelActions`, `events`, `inferred`) no cambian
- **AND** `routing` expone tier `2` con step `tests`
- **AND** en el paso `reviewer-verdict` expone tier `3` con step `review` y `models: null`

#### Scenario: La latencia de `state next` se mantiene bajo 50 ms

- **WHEN** se ejecuta el test de latencia en proceso de `ancleto state next`
- **THEN** el camino sigue cumpliendo `< 50 ms` y no lee el catálogo de modelos
