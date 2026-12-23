# Proposal: Bootstrap de spec canónica para capability nueva en specs merge

## Problem

Un change que introduce una capability nueva declara su delta bajo
`aspec/changes/<slug>/specs/<capability>/spec.md` con `## ADDED Requirements`, pero al archivar
`ancleto specs merge --change <slug>` falla cerrado con `canonical spec not found` porque
`aspec/specs/<capability>/spec.md` todavía no existe (`src/cli/index.js:2938`). El flujo de archive
solo puede sincronizar mediante ese comando y prohíbe editar la spec canónica a mano, y no existe
ningún comando que cree la primera spec de una capability. El change nuevo queda no archivable salvo
intervención manual aislada.

## Proposed change

Permitir que `ancleto specs merge --change <slug>` cree `aspec/specs/<capability>/spec.md` cuando la
spec canónica no existe y el delta de esa capability es exclusivamente `ADDED` (al menos un
requirement). La spec creada usa una plantilla determinística con `# Spec: <capability>`,
`## Purpose` con `TBD` y `## Requirements` con los bloques `ADDED` del delta. Cualquier delta que
contenga `MODIFIED`, `REMOVED` o `RENAMED` sobre una capability ausente, o un delta sin operaciones,
sigue siendo fail-closed con `canonical spec not found`. La creación respeta las mismas garantías del
merge: plan fail-closed con cero escrituras ante cualquier error del lote, `--dry-run` sin escritura,
idempotencia en una segunda corrida (`changed:false`) y escritura atómica por archivo en la fase de
escritura.

## Scope

**In scope:**
- `src/core/specs-merge.js`: constructor determinístico del texto canónico inicial a partir de un delta `ADDED`-only.
- `src/cli/index.js`: planificar creación cuando falta la spec canónica y el delta es `ADDED`-only; crear el directorio en la fase de escritura; reporte y `--dry-run` consistentes.
- Specs canónicas: `aspec/specs/spec-sync/spec.md` y `aspec/specs/prompt-contracts/spec.md`.
- Contratos y skills que describen el sync del archive y `ancleto specs merge`: `skills/ancleto-sync-specs/SKILL.md`, `skills/ancleto-archive/SKILL.md`, `skills/ancleto-bulk-archive/SKILL.md`, `agents/documenter.md`.
- Tests unitarios y de CLI del merge.

**Out of scope:**
- Crear un subcomando nuevo (`specs init` / `specs bootstrap`) o cambios en `specs check`.
- Permitir creación de capability desde deltas con `MODIFIED`, `REMOVED` o `RENAMED`.
- Backfill de capabilities existentes sin spec canónica.
- Cambios en el modo standalone de `ancleto-sync-specs` y `@documenter` fuera del archive.

## Risks

- **Regresión de fail-closed:** permitir creación podría abrir la puerta a merges ambiguos. Mitigación: solo `ADDED` con al menos una operación y sin errores de parseo; cualquier otro caso conserva exit code 2 y cero escrituras.
- **No idempotencia en segunda corrida:** una plantilla no determinística o con `Purpose` variable rompería `changed:false`. Mitigación: plantilla fija con `TBD` y test explícito de segunda corrida byte a byte.
- **Escrituras parciales en lote:** crear un directorio/spec de una capability mientras otra falla violaría la atomicidad del plan. Mitigación: crear en la fase de plan solo en memoria y recién escribir (mkdir + write) en la fase de escritura, después de validar todo el lote.
- **Deriva entre skills y CLI:** las skills actuales dicen no crear capability nueva. Mitigación: actualizar los contratos y las skills en el mismo change.

## Decisiones

- **memory_key:** specs-merge-bootstrap-added-only
  **Elección:** que `ancleto specs merge` cree la spec canónica ausente sólo cuando el delta de la capability es exclusivamente `ADDED` con al menos un requirement.
  **Descartado:** un comando separado `specs init`/`specs bootstrap` o la creación manual por el agente.
  **Justificación:** el archive sólo puede escribir `aspec/specs/**` invocando `specs merge`; ampliar ese comando mantiene una única vía de escritura y conserva fail-closed para `MODIFIED`/`REMOVED`/`RENAMED` sobre capability ausente.
  **Refs:**
  - spec:spec-sync#Merge determinístico de delta specs sobre specs canónicos existentes
  - spec:prompt-contracts#Sync de delta al archivar ruteado por specs merge
  - path:src/cli/index.js
  - path:src/core/specs-merge.js
  **Estado:** propuesto

- **memory_key:** specs-merge-bootstrap-template
  **Elección:** la spec canónica inicial se renderiza con `# Spec: <capability>`, `## Purpose` = `TBD` y `## Requirements` con los bloques `ADDED` del delta.
  **Descartado:** omitir `## Purpose` o inferirlo del H1 del delta.
  **Justificación:** `specs merge` y `specs check` esperan una sección `## Requirements`; la skill `ancleto-sync-specs` ya prescribe un Purpose breve con `TBD` si es desconocido, y una plantilla fija garantiza determinismo e idempotencia.
  **Refs:**
  - spec:spec-sync#Merge determinístico de delta specs sobre specs canónicos existentes
  - path:skills/ancleto-sync-specs/SKILL.md
  - path:src/core/specs-merge.js
  **Estado:** propuesto
