# Tasks: Bootstrap de spec canónica para capability nueva en specs merge

## 1. Core: construcción determinística de la spec canónica inicial

- [x] 1.1 Agregar en `src/core/specs-merge.js` una función exportada que reciba el texto del delta y la capability, parsee el delta con `parseDeltaSpec` y devuelva el texto canónico inicial sólo si no hay errores de parseo, hay al menos una operación y todas son `ADDED`.
- [x] 1.2 Renderizar la plantilla determinística: `# Spec: <capability>`, `## Purpose` con `TBD`, `## Requirements` y los bloques `ADDED` en el orden del delta, con salto de línea final y sin líneas en blanco extra; reutilizar la normalización/serialización existente.
- [x] 1.3 Agregar tests unitarios en `test/specs-merge.test.js`: delta `ADDED`-only crea texto válido; múltiples `ADDED`; delta con `MODIFIED`, `REMOVED`, `RENAMED` o sin operaciones no crea; delta malformado no crea; la salida es determinística.

## 2. CLI: plan y escritura de creación

- [x] 2.1 En `src/cli/index.js` (`specsMergeCommand`), cuando `aspec/specs/<capability>/spec.md` no existe, parsear el delta y planificar creación sólo si es `ADDED`-only con al menos un requirement; si no, conservar el error fail-closed `canonical spec not found`.
- [x] 2.2 Mantener el plan sin escrituras: con cualquier error en cualquier capability del lote no se escribe ninguna spec ni se crea ningún directorio; `--dry-run` reporta la creación planificada sin tocar el filesystem.
- [x] 2.3 En la fase de escritura, crear el directorio `aspec/specs/<capability>/` si falta antes de escribir; hacer que una segunda corrida reporte `changed:false` sin reescribir el archivo.
- [x] 2.4 Actualizar el texto de ayuda de `specs merge` en `src/cli/index.js` para reflejar que puede crear la spec canónica de una capability nueva con delta `ADDED`-only.
- [x] 2.5 Agregar tests de CLI en `test/cli.test.js` y/o `test/specs-merge.test.js`: capability nueva `ADDED`-only crea `spec.md`; segunda corrida `changed:false` y mismo contenido/mtime; `--dry-run` no crea nada; `MODIFIED`/`REMOVED`/`RENAMED` o delta vacío sobre capability ausente sale 2 sin escribir; lote con una capability nueva y otra fail-closed no crea ni escribe nada; `--json` conserva el reporte `ok`/`changed` existente.

## 3. Contratos, skills y agentes

- [x] 3.1 Verificar/ajustar el delta de `aspec/changes/specs-merge-bootstrap-canonical/specs/spec-sync/spec.md` (requisitos de merge, fail-closed y alcance) para documentar la creación `ADDED`-only y sus escenarios.
- [x] 3.2 Verificar/ajustar el delta de `aspec/changes/specs-merge-bootstrap-canonical/specs/prompt-contracts/spec.md` para permitir la creación `ADDED`-only durante el archive y conservar fail-closed para el resto.
- [x] 3.3 Alinear `skills/ancleto-archive/SKILL.md`, `skills/ancleto-bulk-archive/SKILL.md`, `agents/documenter.md` y `skills/ancleto-sync-specs/SKILL.md` con el comportamiento nuevo sin prometer `MODIFIED` parcial ni edición manual.

## 4. Sincronización y verificación

- [x] 4.1 Aplicar los deltas con `node src/cli/index.js specs merge --change specs-merge-bootstrap-canonical --dry-run --json` y luego sin `--dry-run`; verificar exit code 0 e idempotencia.
- [x] 4.2 Ejecutar `node src/cli/index.js specs check --json` y confirmar 0 errores.
- [x] 4.3 Ejecutar validaciones declaradas: `npm run lint` y `npm test` (o rutas explícitas acotadas durante iteración).
- [x] 4.4 Actualizar `aspec/backlog.md` con lo hecho, lo descartado y lo pendiente al cerrar la sesión.
