# Design: Paralelismo DAG, fast-lane de conformidad, scorer de riesgo y fix de guard

## 1. Resumen de arquitectura

Todas las piezas nuevas viven en el núcleo determinista existente (`src/core/*`), sin dependencias de
runtime ni red, y se exponen por comandos CLI delgados que reutilizan `flagValue`
(`src/cli/lib/flags.js`) y el dispatch de `src/cli/index.js`. Los cambios son aditivos sobre el
contrato de estado actual, agregan dos comandos (`ancleto conformity`, `ancleto risk`) y corrigen
la clasificación de operaciones de cierre en `guard.js`.

Mapa de archivos:

| Archivo | Cambio |
|---|---|
| `src/core/state.js` | `nextAction` agrega `parallelActions`; helper `parallelActionsFor(state)` exportable |
| `src/core/guard.js` | `isClosingOperation` clasifica por ejecutable real del segmento |
| `src/core/spec-citations.js` (nuevo) | Resolvedor único de citas `spec:<capability>#<requirement>` |
| `src/core/archive.js` | Reutiliza `spec-citations.js` en el preflight de citas |
| `src/core/conformity.js` (nuevo) | Validación + generación atómica de `proposal.md` y `.state.json` |
| `src/cli/commands/conformity.js` (nuevo) | Contrato CLI de `ancleto conformity` |
| `src/core/risk-scorer.js` (nuevo) | Scorer puro de riesgo por rutas |
| `src/cli/commands/risk.js` (nuevo) | Contrato CLI de `ancleto risk` |
| `src/cli/index.js` | Dispatch, `HELP` y `SUBCOMMAND_HELP` de los dos comandos nuevos |
| `agents/{coder,tester,documenter,orchestrator}.md` | Allowlists + contrato de orquestación/fast-lanes |
| `skills/ancleto-orchestrator-playbook/SKILL.md`, `skills/ancleto-workflow/SKILL.md`, `skills/triage-clarifier/SKILL.md` | Expansión de flujos con punteros, sin duplicar texto normativo |
| `.opencode/agents/*.md` | Mirrors regenerados sólo con `ancleto upgrade` |
| `test/**` | Tests unitarios/CLI/content guards y `test/affected-tests.json` |

## 2. `ancleto state next --json`: campo aditivo `parallelActions` (R1)

### 2.1 Contrato JSON

`nextAction({ change, state })` mantiene `base = { change, state, next, pendingGates }` y agrega
`parallelActions` como array; `schemaVersion` sigue en `1` y ningún campo existente cambia de tipo,
nombre o semántica.

Ejemplo para un change en `contracted`:

```json
{
  "change": "mi-change",
  "state": "contracted",
  "next": {
    "action": "commit-checkpoint",
    "event": "commit-checkpoint",
    "gate": false,
    "suggestedCommand": "ancleto state transition commit-checkpoint --change mi-change",
    "suggestedAgent": "coder"
  },
  "pendingGates": [],
  "parallelActions": [
    {
      "id": "coder-implementation",
      "agent": "coder",
      "action": "implement",
      "scope": ["src/**"],
      "event": null,
      "readOnly": false
    },
    {
      "id": "tester-tests",
      "agent": "tester",
      "action": "write-tests",
      "scope": ["test/**"],
      "event": null,
      "readOnly": false
    },
    {
      "id": "seed-check",
      "agent": "technical-discovery",
      "action": "seed-check",
      "scope": ["docs/technical-discovery/**"],
      "event": null,
      "readOnly": true
    }
  ]
}
```

### 2.2 Tabla por estado

| Estado | `parallelActions` (orden canónico) |
|---|---|
| `proposed` | `[]` |
| `contracted` | `coder-implementation`, `tester-tests`, `seed-check` |
| `implementing` | `coder-implementation`, `tester-tests`, `seed-check`, `reviewer-checkpoint` |
| `verifying`, `reviewing`, `archiving`, `archived` | `[]` |

`reviewer-checkpoint` tiene forma
`{ id: 'reviewer-checkpoint', agent: 'reviewer', action: 'review-checkpoint', scope: ['affected-set'], event: null, readOnly: true }`.

### 2.3 Invariantes

- Determinismo puro: la salida depende sólo de `change` y `state`; sin reloj, red ni disco adicional.
- Orden fijo de ids y propiedades; dos ejecuciones para el mismo estado producen JSON idéntico.
- Compatibilidad: consumidores actuales que ignoran campos desconocidos siguen funcionando; los tests
  existentes de `state next` se amplían para verificar que `change`, `state`, `next`, `pendingGates`
  conservan sus valores y que `parallelActions` está siempre presente.
- `parallelActions` es elegibilidad consultiva: no crea eventos, no transiciona estados y no aprueba
  gates humanos. El objetivo de latencia `< 50 ms` de `state next` se conserva (sólo construcción de
  objetos en memoria).
- Propiedad disjunta: `coder-implementation` escribe sólo `src/**`; `tester-tests` escribe sólo
  `test/**`; `seed-check` y `reviewer-checkpoint` son read-only (`docs/technical-discovery/**` y
  `affected-set`). Ningún par de ramas paralelas comparte ruta escribible.

### 2.4 Orden de orquestación y review incremental

1. `approve-contract` aprobado → estado `contracted`.
2. El orquestador consulta `ancleto state next --json` y, si `parallelActions` contiene ramas
   elegibles con propiedad disjunta, delega en paralelo:
   - `@coder` implementa sobre `src/**`.
   - `@tester` deriva tests del delta spec sobre `test/**` (sin esperar a que `@coder` termine).
   - seed check read-only vía `@technical-discovery` (no escribe `docs/technical-discovery/`).
3. Si una tarea requiere escribir una ruta fuera de la propiedad de su rama (por ejemplo `@tester`
   necesita un fixture fuera de `test/**`), esa rama se serializa y el orquestador reporta el
   solapamiento; no se relaja la propiedad.
4. En `implementing`, tras cada `commit-checkpoint` congelado, `@reviewer` puede ejecutarse en
   paralelo (read-only sobre `affected-set`) sin esperar al final del change; su hallazgo no bloquea
   la siguiente rama de implementación pero se registra en el ledger/artefactos de control.
5. El flujo base y el orden de archive/finalización no cambian.

Documentación: `agents/orchestrator.md` → sección de Path A (Implementation/Testing) y
`skills/ancleto-orchestrator-playbook/SKILL.md` → Path A. El detalle operativo vive en el playbook;
`agents/orchestrator.md` conserva el contrato y el puntero, sin duplicar texto. Los anchors de
`test/content-guards.test.js` se actualizan en la misma tarea.

## 3. `ancleto conformity` (R2)

### 3.1 Forma del comando

```
ancleto conformity --ref 'spec:<capability>#<requirement>' --slug <slug> [--json] [--help|-h]
```

- `--ref` (requerido): string con gramática `spec:<capability>#<requirement>`; `capability` debe ser
  un nombre de directorio válido bajo `aspec/specs/<capability>/`. `requirement` es el título exacto
  (trim) de un `### Requirement:` de `aspec/specs/<capability>/spec.md`.
- `--slug` (requerido): slug de change válido según la validación existente (`isValidChangeSlug`).
- `--json`: salida JSON parseable por STDOUT.
- `--help`/`-h`: uso por STDOUT, exit `0`, sin escrituras.

### 3.2 Resolución compartida y fail-closed

Se extrae de `src/core/archive.js` la lógica de resolución de citas a `src/core/spec-citations.js`:
`parseSpecCitation(raw)` y `resolveSpecCitation({ rootDir, ref })` (devuelve
`{ capability, requirement, specPath, titles }` o un error con `code`). `archive.js` y
`conformity.js` la consumen; una sola fuente para el preflight y el fast-lane.

Matriz fail-closed (todas sin escrituras y con exit `2`):

| Condición | `error.code` |
|---|---|
| flags faltantes o desconocidos | `INVALID_ARGS` |
| `--slug` inválido | `INVALID_SLUG` |
| `--ref` con gramática inválida | `INVALID_REF` |
| capability inexistente o `spec.md` ausente | `CITATION_NOT_FOUND` |
| título de Requirement inexistente en la spec | `CITATION_NOT_FOUND` |
| `aspec/changes/<slug>/` ya existe | `CHANGE_EXISTS` |

Errores inesperados de escritura: exit `1`, `error.code: 'WRITE_FAILED'`.

### 3.3 Salidas

Éxito (`--json`):

```json
{
  "ok": true,
  "slug": "mi-slug",
  "ref": {
    "raw": "spec:control-plane-state#Acción siguiente determinista con ancleto state next y gates explícitos",
    "capability": "control-plane-state",
    "requirement": "Acción siguiente determinista con ancleto state next y gates explícitos"
  },
  "files": [
    "aspec/changes/mi-slug/proposal.md",
    "aspec/changes/mi-slug/.state.json"
  ],
  "state": "proposed"
}
```

Error (`--json`): `{ "ok": false, "error": { "code": "...", "message": "..." } }` por STDERR o
STDOUT de forma consistente con los comandos existentes (definir en implementación una sola
convención y probarla), exit no-cero (`2` validación/resolución, `1` escritura).

### 3.4 Generación atómica y bajo 50 ms

- Se crea `aspec/changes/<slug>/` sólo después de validar cita y slug.
- `proposal.md` mínima (determinística, sin timestamps ni rutas absolutas): encabezado
  `# Proposal: <slug>` y secciones `## Why`, `## What Changes`, `## Impact` con texto plantilla que
  incluye la cita literal `spec:<capability>#<requirement>` en backticks (necesaria para el preflight
  del archive), sin generar `specs/` ni `## Decisiones` vacío.
- `.state.json`: `{ "schemaVersion": 1, "change": "<slug>", "state": "proposed", "events": [] }`,
  escrito con el mismo formato/serialización determinista de `writeState` (escritura temporal +
  `renameSync`, sin timestamps ni paths absolutos).
- Si falla cualquiera de las dos escrituras, se limpia lo escrito y se reporta error (sin dejar
  change parcial).
- Presupuesto de rendimiento: `< 50 ms` medido en test CLI (mismo patrón que `state next`).
- No transiciona estado ni aprueba gates: `approve-contract` y `archive` siguen exigiendo
  `--approve`. El change resultante es de conformidad (sin delta + cita resoluble) y archive informa
  `sin delta`.

### 3.5 Integración en prompts y allowlists

- `agents/orchestrator.md` (Triage Rules / Spec Generation): el path de conformidad documenta
  `ancleto conformity` como generación determinista del esqueleto; si el comando falla cerrado, se
  corrige la cita o se agrega delta (`spec-required`). Se permite omitir `@spec-writer` en este
  camino.
- `skills/ancleto-orchestrator-playbook/SKILL.md`: detalle de invocación y del archive `sin delta`.
- `skills/ancleto-workflow/SKILL.md` y `skills/triage-clarifier/SKILL.md`: puntero mínimo a la nueva
  vía, sin repetir la definición canónica de conformidad.
- Allowlists (ver §6).

## 4. `src/core/risk-scorer.js` y `ancleto risk` (R3)

### 4.1 API pura

```js
export function scoreRisk({ paths = [] } = {})
// -> { risk: 'low' | 'medium' | 'high',
//      recommendedPath: 'fast-lane' | 'spec-required',
//      signals: [{ id, level, path, reason }],
//      normalizedPaths: [...] }
```

Determinista, sin `fs`/`git`/red/tiempo; ordena señales y rutas de forma estable
(`localeCompare` o comparación de código, una sola vez definida). `paths` vacío se normaliza a lista
vacía y se trata como caso fail-closed.

### 4.2 Señales y umbrales (allowlist explícita)

Ruta (POSIX, relativa a la raíz del repo):

| Señal | Nivel | Rutas |
|---|---|---|
| `docs-allowlist` | `low` | `README.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `docs/**/*.md`, `aspec/backlog.md` |
| `implementation-path` | `high` | `src/**`, `agents/**`, `skills/**`, `commands/**`, `templates/**`, `plugins/**`, `scripts/**`, `aspec/specs/**`, `aspec/changes/**`, `.github/**` |
| `manifest-config` | `high` | `package.json`, `package-lock.json`, y cualquier ruta fuera de la allowlist documental, fuera de `test/**` y con extensión `.js`, `.mjs`, `.cjs`, `.ts`, `.json`, `.yml`, `.yaml`, `.sh`, `.ps1` |
| `test-path` | `medium` | `test/**` (prevalece sobre `manifest-config`: una ruta de test nunca emite señal `high` por extensión) |
| `unknown-path` | `medium` | cualquier ruta no clasificada por las señales anteriores |
| `no-paths` | `medium` | lista de rutas vacía |

Umbral:

- `risk = 'high'` si existe ≥1 señal `high`.
- si no hay `high`, `risk = 'medium'` si existe ≥1 señal `medium`.
- `risk = 'low'` sólo si hay ≥1 ruta y todas emitieron señales `low`.
- `recommendedPath = 'fast-lane'` sólo cuando `risk === 'low'`; `medium` y `high` producen
  `spec-required`.

### 4.3 CLI `ancleto risk`

```
ancleto risk [--files <csv>] [--base <ref>] [--json] [--help|-h]
```

- `--files`: lista separada por comas de rutas repo-relative con `/`; evita invocar git y hace el
  comando testeable sin repo git.
- Sin `--files`: obtiene las rutas cambiadas con git combinando el diff (`git diff --name-only`
  contra `--base <ref>` o `HEAD`) con los archivos no trackeados
  (`git ls-files --others --exclude-standard --full-name`), y deduplica la unión. `--files` tiene
  precedencia y omite la invocación de git. Si `git diff` o `git ls-files` no está disponible o
  falla, exit `2` con `{ ok: false, error: { code: 'GIT_UNAVAILABLE', message } }` y el orquestador
  escala fail-closed a `spec-required`.
- `--json` éxito:
  `{ "ok": true, "risk": "...", "recommendedPath": "...", "paths": [...], "signals": [...] }`.
- Exit codes: `0` con clasificación calculada (incluido `medium`/`high`), `2` uso o entrada inválida
  o fallo de git, `1` error inesperado; `--help`/`-h` exit `0` sin escrituras. Comando read-only.

### 4.4 Integración en Path B

En `agents/orchestrator.md` (Triage/Path B) y `skills/ancleto-orchestrator-playbook/SKILL.md`
(Path B):

- Ejecutar `ancleto risk --json` antes de cerrar el ruteo.
- `recommendedPath: 'fast-lane'` (`low`): colapsar Path B docs/typo a `ancleto pack` + `npm run lint`
  + commit (sin abrir change aspec).
- `recommendedPath: 'spec-required'` (`medium`/`high`) o comando fallido: escalar automáticamente a
  Path A (`spec-required`), reportando la señal que disparó el escalamiento; no editar código ni
  omitir spec.
- Content guards actualizados para anclar este contrato.

## 5. Fix de `guard.js`: clasificación por ejecutable real (R4)

Comportamiento actual defectuoso: `isClosingOperation` recorre `splitCommandSegments(command)` y
aplica regexes (`/\bancleto\s+archive\b/i`, `npm publish`, `git push`) al texto completo del
segmento, incluyendo argumentos entrecomillados como `--body '...'`. Sólo `git commit`/`git tag` se
excluyen vía `gitSubcommand`.

Diseño del fix en `src/core/guard.js`:

- Tokenizar cada segmento de forma quote-aware (reutilizar la tokenización existente de
  `gitSubcommand` o extraer un helper de tokens de segmento).
- Determinar el ejecutable real: primera palabra que no sea asignación de entorno (`FOO=bar`) ni
  prefijo de opciones globales; mirar el comando real (`git`, `npm`, `ancleto`, o shell).
- Clasificar sólo:
  - `ancleto`: tokens `archive ...` o `state transition archive ...`.
  - `npm`: subcomando real `publish` (primer token no-opción después de `npm`).
  - `git`: subcomando real `push` (reusar `gitSubcommand`, que ya saltea valores de opciones
    globales `-C`, `-c`, `--git-dir`, etc.); `commit`/`tag` y otros subcomandos son desarrollo.
  - Envoltorios de shell con `-c` (`sh -c`, `bash -c`): desenvolver el string de payload y evaluar
    recursivamente con el mismo clasificador (preserva `sh -c "git push"` como cierre).
- Cualquier otro ejecutable (`orca`, `echo`, `node`, etc.) NO SHALL clasificarse como cierre aunque
  sus argumentos contengan `ancleto archive`, `git push` o `npm publish`.
- El parámetro `action` explícito (`push`, `publish`, `archive`) conserva la semántica actual.
- Integración: `evaluateSeedFreshness` sigue invocando `isClosingOperation(input.command ?? seedInput.command, input.action ?? seedInput.action)`; con la nueva clasificación, un comando `orca orchestration send ... --body '... ancleto archive ...'` deja de bloquear el gate de seed.

Casos de test de regresión (ampliar `test/guard.test.js`):

- `orca orchestration send --body 'no ejecutar ancleto archive todavía'` → `false`; con seed
  `STALE`/`material` o `MISSING` el gate no bloquea ese comando.
- `orca ... --body 'git push'` y `echo "npm publish"` → `false`.
- `git push`, `git push origin feat`, `npm publish`, `npm publish --access public`,
  `ancleto archive slug`, `ancleto state transition archive --change x`, `sh -c "git push"` →
  `true`.
- `git commit -m "ancleto archive"`, `git tag -m "npm publish" v1`, `ancleto state next`,
  `ancleto discovery --check`, `node --version`, `npm test`, `git status --short` → `false`.
- Multi-segmento: `git commit -m x && git push` → `true`; `orca ... --body 'ancleto archive' && git status` → `false`.

## 6. Allowlists y mirrors (R1/R2/R3)

Frontmatter de `agents/*.md` (orden last-match-wins; las deny-lists de `git push`, `npm publish`,
ramas protegidas y destructivos permanecen al final):

| Agente | Entradas allow a agregar |
|---|---|
| `agents/coder.md` | `'ancleto conformity*': allow`, `'ancleto risk*': allow` |
| `agents/tester.md` | `'ancleto conformity*': allow`, `'ancleto risk*': allow` |
| `agents/documenter.md` | `'ancleto conformity*': allow`, `'ancleto risk*': allow` |
| `agents/technical-discovery.md` | ninguna: conserva allowlist endurecida y rechaza `ancleto conformity*` y `ancleto risk*` |
| agentes sin `bash: true` (`spec-writer`, `reviewer`, `orchestrator`, etc.) | ninguna |

Los mirrors `.opencode/agents/*.md` NO se editan a mano: se regeneran con
`node src/cli/index.js upgrade` y se verifican con `node src/cli/index.js check` y
`test/content-guards.test.js`.

## 7. Validación, archive y release 0.50.0

- Validaciones declaradas (sólo `PRODUCT.md` → `## Project Commands`): `npm run lint`, `npm test`
  (`node --test "test/*.test.js"`). Invocaciones acotadas usan rutas explícitas, nunca `node --test`
  desnudo.
- Comprobaciones de cierre: `node src/cli/index.js specs check`,
  `node src/cli/index.js check`, `npm pack --dry-run`, `node scripts/eval-baseline.mjs`.
- Tests nuevos/actualizados: `test/guard.test.js`, `test/state.test.js`, `test/cli-state.test.js`,
  `test/conformity.test.js`, `test/cli-conformity.test.js`, `test/risk-scorer.test.js`,
  `test/cli-risk.test.js`, `test/content-guards.test.js`, `test/affected-tests.json` (couplings de
  módulos nuevos hacia sus suites).
- Contenido de `test/content-guards.test.js`: agregar aserciones de las allowlists nuevas, del
  contrato de paralelismo/fast-lanes en orquestador/playbook y de la ausencia de duplicación; los
  content guards se actualizan en las mismas tareas que cambian los prompts.
- Archive: `ancleto archive dag-parallelism-fast-lane --approve --allow-stale`; promoción de
  decisiones aprobadas desde `proposal.md ## Decisiones`.
- Release `0.50.0`: actualizar `package.json` (`version: 0.50.0`), los 2 campos raíz de versión de
  `package-lock.json` (sin `npm install --package-lock-only`), `CHANGELOG.md`; sincronizar mirrors con
  `node src/cli/index.js upgrade`; actualizar `aspec/backlog.md`. Commit en
  `feat/dag-parallelism-fast-lane`; sin `git push` ni `npm publish`.

## 8. Riesgos y mitigaciones

- **Colisión de edición en paralelo**: mitigado por scopes disjuntos (`src/**` vs `test/**` vs
  read-only) y serialización obligatoria ante solapamiento.
- **Compatibilidad de `state next`**: campo aditivo, `schemaVersion: 1`; tests de contrato cubren
  campos existentes.
- **By-pass de spec por falsos `low`**: allowlist explícita mínima y default `medium`/fail-closed;
  cualquier extensión de código o config fuera de `test/**` es `high` y `test/**` es `medium`.
- **Divergencia archive/conformity**: resolvedor único compartido en `src/core/spec-citations.js`.
- **Regresión de `guard.js`**: tests existentes de `sh -c`, git commit/tag y comandos de desarrollo
  se conservan y amplían.
- **Content guards desactualizados**: cada cambio de prompt/skill/allowlist incluye su tarea de
  actualización de `test/content-guards.test.js`.
