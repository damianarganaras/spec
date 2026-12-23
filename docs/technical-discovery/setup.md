---
node: setup
kind: setup
read_when: "preparar el entorno o ejecutar los comandos principales"
generatedAt: 2026-12-23T15:04:39.335Z
pluginVersion: 0.46.0
skillVersion: '2.3'
---

# Setup

## Requisitos

| Requisito | Valor | Evidencia |
| --- | --- | --- |
| Node.js | `>=24.0.0` (obligatorio) | `package.json` → `engines.node` |
| Módulo nativo | `node:sqlite` (memoria) | `src/core/memory/database.js` |
| Gestor de paquetes | `npm` (CI usa `npm ci`) | `.github/workflows/publish.yml` |
| Git | Requerido por instalación, `machine-env.md`, `guard` y publish | `src/core/machine-env.js`, `src/core/guard.js` |
| Repomix | Opcional y on-demand para `discovery --compress` | `src/cli/commands/discovery.js` |
| `opencode` | Opcional; para refrescar catálogo, leer sesiones en `stats` y cargar el plugin opt-in | `scripts/refresh-model-catalog.mjs`, `src/cli/commands/stats*`, `plugins/opencode/` |
| Playwright (opcional) | MCP por `npx` + binario del navegador solo si la capacidad está habilitada | `src/cli/index.js` |

## Comandos principales

| Objetivo | Comando | Fuente |
| --- | --- | --- |
| Lint | `npm run lint` | `package.json` |
| Tests | `npm test` | `package.json` |
| Tests afectados | `npm run test:affected` | `package.json`, `scripts/test-affected.mjs` |
| Matriz de hosts (offline) | `node --test test/host-matrix.test.js` (incluida en `npm test`) | `test/host-matrix.test.js` |
| CLI local | `node src/cli/index.js <comando>` | `PRODUCT.md` |
| CLI instalada | `ancleto <comando>` o `aspec <comando>` | `package.json` → `bin` |
| Estado del seed | `node src/cli/index.js discovery --check` | `src/cli/commands/discovery.js` |
| Baseline read-only | `node scripts/eval-baseline.mjs [--out json] [--markdown-out md]` | `scripts/eval-baseline.mjs` |
| Refrescar catálogo de modelos | `node scripts/refresh-model-catalog.mjs [--write]` | `scripts/refresh-model-catalog.mjs` |
| Guard determinístico | `node src/cli/index.js guard [--json] [flags]` | `src/cli/commands/guard.js` |
| Publicar (CI) | tag `v*` → `npm ci` + lint + tests + `npm publish` con Trusted Publishing (OIDC), sin token de npm | `.github/workflows/publish.yml` |

Regla del repositorio: **toda corrida de CLI usa `node src/cli/index.js ...`**. El binario del
PATH puede estar rezagado respecto del código local.

`npm run test:affected` usa el affected-set y el manifiesto `test/affected-tests.json`. Cambios en
`src/cli/**`, `commands/**` o `templates/**` seleccionan `test/host-matrix.test.js`, porque la
matriz lee assets como texto sin importarlos; los cambios en `src/cli/commands/memory.js` y
`src/core/discovery-freshness.js` tienen couplings explícitos en el manifiesto.

## Subcomandos

`init`, `install`, `update`, `upgrade`, `discovery`, `mcp`, `memory`, `specs`, `stats`,
`projects`, `check`, `doctor`, `judge`, `guard`, `list` (`PRODUCT.md`, `src/cli/index.js`).

Los bloques grandes de `memory`, `discovery` y `guard` viven en `src/cli/commands/<comando>.js`
(desde 0.45.0); `src/cli/index.js` conserva el dispatch y la ayuda, y `src/cli/lib/flags.js` es el
parser compartido de `--flag valor`. `src/cli/index.js` bajó de ~5.983 a **4.608 líneas**.

### Flags de Playwright (0.44.0)

| Flag | Efecto |
| --- | --- |
| `--with-playwright` | Habilita la capacidad: persiste `playwright: {enabled:true, browser}` y registra el MCP `playwright` |
| `--no-playwright` | Deshabilita la capacidad y **remueve** la entrada MCP `playwright` huérfana |
| `--playwright-browser <b>` | `chrome` (default), `firefox`, `webkit` o `msedge`; un valor inválido aborta con exit 1 |

En TTY sin flag ni `playwright` persistido, `install`/`init` preguntan si habilitar y el navegador.
En re-instalación sin cambios no se re-descarga el binario. Con `--no-mcp` no se pregunta nada y
`--with-playwright` se ignora con aviso (la capacidad depende de su MCP). Evidencia:
`src/cli/index.js` (`scanPlaywrightFlag`, `resolvePlaywrightConfig`, `installPlaywrightBrowser`).

### Flag retirado: `--profile` (0.44.0)

`--profile` **ya no existe**. `install`, `init`, `upgrade` e `import` lo rechazan con exit 1 y el
mensaje `ancleto: --profile ya no existe; la automatizacion de tests vive en la skill cleto-test
(usá /cleto-test)`. Un `.ancletorc` legado con `profile: "test"` no rompe la corrida: se avisa y se
normaliza a `general`; todo manifiesto nuevo se escribe con `profile: 'general'`. Evidencia:
`src/cli/index.js` (`rejectProfileFlag`), `aspec/changes/archive/2026-11-30-remove-test-profile/`.

### `ancleto guard` (0.45.0)

Evaluación **read-only y determinista** de 5 reglas (`src/core/guard.js`), sin dependencias externas
ni ejecución de los comandos evaluados:

1. validación declarativa contra `PRODUCT.md` → `## Project Commands`, sin bypass silencioso;
2. commit acotado, no-push, ramas protegidas (`main`, `master`) y file-set permitido;
3. comandos destructivos y borrado de paths protegidos (`no-delete`);
4. idioma de artifacts y keywords canónicos (`### Requirement:`, `WHEN`, `THEN`, `SHALL`);
5. frescura del seed: `READY` o `STALE` con `impact: minor` pasan; `MISSING` o `STALE` material bloquean.

Flags principales: `--json`, `--help`, `--change <nombre>`, `--command <texto>`, `--action
<commit|push>`, `--branch <nombre>`, `--files <csv>`, `--allowed <csv>`, `--delete <csv>`,
`--check <csv>`, `--bypass <csv>`, `--product <path>`, `--lang <codigo>`. Exit `0` si el estado
global pasa; no-cero si bloquea. Evidencia: `src/cli/commands/guard.js`,
`aspec/specs/guard/spec.md`.

El **plugin piloto** `plugins/opencode/ancleto-guard.js` es opt-in y no lo instalan ni copian
`install`/`update`/`upgrade`: se activa agregando `"./plugins/opencode"` a `plugins` de
`opencode.json(c)` (o copiándolo bajo `.opencode/plugins/`). Hook `tool.execute.before` sobre tools
de shell → `ancleto guard --json --command <comando>`; bloquea si el guard falla y es **fail-open**
con aviso si el CLI no está disponible. No reimplementa reglas, no muta prompts/tools y no escribe
archivos. Evidencia: `plugins/opencode/README.md`, `aspec/specs/opencode-guard-plugin/spec.md`.

### Superficies de memoria

| Subcomando | Escritura | Nota |
| --- | --- | --- |
| `memory context` | No | Renderiza topología/reglas con el presupuesto resuelto; sin base cae a día-cero |
| `memory list` | No | Lista nodos activos |
| `memory search` | No | Búsqueda FTS5 read-only; `--query`/posicional, `--type`, `--limit`, `--expand`, `--keys`, `--required`, `--json`; orden BM25-first |
| `memory record` | Sí | `memory record <memory_key> --type rule|decision --content <texto>`; refs fail-closed, `source: cli:record`, refresca working-context |
| `memory export` | No | Exporta nodos activos saneados |
| `memory import` | Sí | `--dry-run` clasifica sin escribir; pre-valida el archivo antes de abrir la base |
| `memory status` | No | Estado advisory del gap de memoria |
| `memory doctor` | No (salvo `--rebuild`) | Cinco checks de integridad + frescura advisory del working-context |
| `memory gc` | Sí (salvo `--dry-run`) | Purga superseded por antigüedad |
| `memory snapshot` | Sí | Copia consistente vía `VACUUM INTO` |
| `memory merge` | Solo con `--apply` | Dry-run default; puerta de criticidad |
| `memory consolidate` | Solo con `--apply` | Dry-run default; duplicados exactos |
| `memory curate` | No | Curaduría read-only; `--strict` cambia exit |
| `memory repair refs` | Solo con `--apply` | Dry-run default; allowlist `inexistente` |

El working-context se renderiza **compacto** (desde 0.45.0): reglas críticas en prosa completa y
resto como índice `- [memory_key]` sin prosa ni `refs:`; el aviso por overflow aplica sólo si ni el
índice compacto entra en el presupuesto. Evidencia: `aspec/specs/memory-engine/spec.md`,
`src/core/memory/working-context.js`.

## Variables de entorno

Solo se nombran; **los valores se omiten**.

| Variable | Uso | Evidencia |
| --- | --- | --- |
| `ANCLETO_WORKING_CONTEXT_TOKENS` | Override del presupuesto del working-context (entero, `0` o `"unlimited"`) | `src/core/memory/working-context.js` |
| `ANCLETO_SKIP_PLAYWRIGHT_INSTALL` | `1` omite la descarga del binario del navegador (tests/entornos sin red) | `src/cli/index.js` |
| `ANCLETO_MODEL_CATALOG` | Ruta alternativa al snapshot de catálogo (seam de test/manual) | `src/core/tier-models.js` |
| `ANCLETO_PROJECTS_FILE` | Ruta alternativa al registro global de proyectos | `src/cli/index.js` |
| `ANCLETO_GUARD_BIN` | Alternativa al entry JS de `ancleto` para el plugin OpenCode | `plugins/opencode/README.md` |
| `GITHUB_TOKEN` / `GH_TOKEN` | Creación del Release en CI | `.github/workflows/publish.yml` |
| `NO_COLOR` | Desactiva color en la salida | `src/cli/index.js` |

## Presupuesto del working-context (0.42.0/0.45.0)

Precedencia: `ANCLETO_WORKING_CONTEXT_TOKENS` (si está definida y no vacía) →
`memory.maxTokens` de `.ancletorc` → default **4000 tokens** (`maxChars = maxTokens × 4` =
16.000 caracteres). Gramática: entero positivo, `0` o `"unlimited"`. Todo valor inválido, ausente
o de tipo inesperado resuelve al default sin lanzar. Un env definido e inválido resuelve al
default y **no** cae a `.ancletorc`. `0`/`"unlimited"` desactivan el tope. El render compacto prevalece:
las no críticas entran como índice antes de aplicar el corte. Evidencia:
`src/core/memory/working-context.js`, `src/core/memory/engine.js`.

## Contrato de `memory import` (0.43.0)

El archivo JSON se valida completo antes de escribir: `memory_key`, `type`, `content`, `scope` y
`createdAt` son obligatorios; `type` es `rule` o `decision`; `createdAt` debe parsear como fecha; y
`scope` debe ser un **string con `trim()` no vacío**. Un archivo inválido rechaza el batch entero en
el dry-run y en la escritura, con `entry[i].scope invalido`; el CLI reporta
`ancleto: import invalido: …` antes de abrir (y crear) la base. Evidencia:
`src/core/memory/engine.js` (`validateImportEntries`), `src/cli/commands/memory.js`.

## Artefactos y estado local

| Artefacto | Productor | ¿Versionado? |
| --- | --- | --- |
| `.ancletorc` | `init`/`install`/`update` | Local (gitignored) |
| `.opencode/` y mirrors por host | `install`/`upgrade`/`import` | Local (gitignored) |
| `.ancleto/machine-env.md` | `init`/`install`/`upgrade` | Local, excluido vía `.git/info/exclude` |
| `.ancleto/memory.db` | Tools MCP y `memory *` | Local (no se comparte por git) |
| `.ancleto/working-context.md` | Refresh de lifecycle/memoria y `memory context` | Local |
| `.discovery-map.json` | `discovery` | Versionado |
| `docs/technical-discovery/**` | Skill de discovery | Versionado |
| `docs/baseline/**` | Cierre CH-00 (baseline read-only) | Versionado |
| `aspec/changes/**`, `aspec/specs/**`, `aspec/backlog.md` | Ciclo `/cleto-*` y cierre de release | Versionado |
| `plugins/opencode/**` | Repo (piloto opt-in, no lo instala el CLI) | Versionado |

## Convenciones operativas

- **Tiers**: `normal`, `minimo`, `gratis`; se persisten en el manifiesto y se aplican solo a los
  mirrors de `opencode` (los demás hosts eliminan o heredan `model:`).
- **Plantillas**: los bloques `LOCKED` de `AGENTS.md`/`PRODUCT.md` se mergean; el resto del
  contenido local se preserva. `templates/AGENTS.md` incluye `LOCKED: test-automation`,
  `LOCKED: memory-protocol`, `LOCKED: validation-commands` y `LOCKED: seed-freshness`.
- **Sin perfiles**: `profile: 'general'` se escribe siempre en el manifiesto y el bundle de export.
- **Memoria**: reglas y decisiones del proyecto van a `.ancleto/memory.db`; notas de sesión del
  agente no se mezclan (ver `AGENTS.md`).
- **Recall**: `searchMemory` ordena `required` → BM25 → anclaje → scope → `memory_key`; el
  fallback tolerante (OR con prefijos) solo corre si el intento preciso (AND) no devuelve nada.
- **Validaciones declarativas**: solo se ejecuta lo declarado en `PRODUCT.md` →
  `## Project Commands`; lo no declarado se omite y se registra. `ancleto guard` verifica que no
  haya bypass silencioso.
- **Secretos**: nunca copiar valores de `.ancletorc`, `opencode.json`, CI o Azure; nombrar la
  variable o el archivo y omitir el valor.
- **Release**: `package.json` está en `0.46.0` (MINOR del bootstrap de specs; `CHANGELOG.md`); los
  tags locales existentes son `v0.45.0` (`564df57`) y `v0.45.1` (`d3ef8ef`) del 2026-12-16. La
  publicación usa Trusted Publishing (OIDC) desde 0.44.1; no se verificó el tarball en npm en esta
  generación.
