---
node: inventory
kind: inventory
read_when: "verificar el alcance documentado de la semilla"
generatedAt: 2026-12-01T00:20:45.402Z
pluginVersion: 0.44.0
skillVersion: '2.3'
---

# Alcance documentado

| Alcance | Documento | Motivo |
| --- | --- | --- |
| `src/cli/**` | `overview.md`, `units/cli-install.md` | Entry point, dispatch y ciclo de vida |
| `src/core/adapters/**` | `units/cli-install.md` | Transformación de frontmatter por host |
| `src/core/discovery*.js` | `units/discovery-engine.md` | Topología, globs y estado del seed |
| `src/core/repomix-tier.js` | `units/discovery-engine.md` | Presupuesto de tokens y argumentos del pack |
| `src/core/affected-set.js`, `src/core/test-selection.js` | `units/discovery-engine.md` | Impacto y tests afectados |
| `src/core/model-*.js`, `src/core/model-*.json`, `src/core/tier-models.js` | `units/discovery-engine.md` | Catálogo y resolución de modelos |
| `src/core/memory/**` | `units/memory-engine.md` | Persistencia, recall BM25-first, presupuesto del working-context, validación del import, MCP y operaciones |
| `src/core/specs-merge.js` | `decisions.md` | Merge de delta specs |
| `src/core/machine-env.js`, `src/core/judge.js` | `integrations.md`, `decisions.md` | Integraciones locales |
| `agents/**`, `commands/**`, `skills/**`, `templates/**` | `units/cli-install.md` | Superficie de producto instalable (sin `profiles/`) |
| `skills/cleto-test/**`, `commands/cleto-test.md` | `units/cli-install.md`, `overview.md` | Skill de test automation tool-agnostic |
| `templates/AGENTS.md` → `LOCKED: test-automation` | `units/cli-install.md`, `decisions.md` | Política transversal de planificación E2E |
| `scripts/**` | `units/discovery-engine.md` | Consumidores de afectados y catálogo |
| `test/host-matrix.test.js` | `units/cli-install.md`, `decisions.md` | Evidencia de la matriz offline de hosts |
| `test/**` | `unknowns.md` | Incluido en el pack; no se auditó la cobertura ni se ejecutó la suite |
| `aspec/changes/archive/2026-11-30-test-automation-skill/**` | `units/cli-install.md`, `overview.md`, `decisions.md` | Capacidad Playwright + skill `cleto-test` |
| `aspec/changes/archive/2026-11-30-remove-test-profile/**` | `units/cli-install.md`, `overview.md`, `decisions.md` | Eliminación del perfil `test` |
| `aspec/specs/playwright/spec.md`, `aspec/specs/test-automation/spec.md` | `overview.md`, `decisions.md` | Specs canónicas de la capacidad y la skill |
| `aspec/specs/agent-model-tiers/spec.md` | `units/discovery-engine.md`, `unknowns.md` | Fuente de IDs declarados; alineada con el collector (`agents/*.md` + `opencode.json`) |
| `aspec/changes/archive/**` | `units/_map.md`, `decisions.md` | Historial de decisiones (incluye matriz, baseline, trigger y cambios de memoria) |
| `aspec/**`, `CHANGELOG.md` | `overview.md`, `decisions.md` | Artefactos SDD, specs y estado de release |
| `docs/baseline/**` | `overview.md`, `units/_map.md` | Baseline CH-00 (read-only) |
| `.github/workflows/**` | `integrations.md` | Publicación npm y Release |
| `docs/technical-discovery/**` | `index.md`, `inventory.md` | Este seed |
| `.opencode/**`, `.ancleto/**`, `documentation/**` | `unknowns.md` | Estado local o material legado, excluidos del pack por `.gitignore` |

## Exclusiones deliberadas

- El pack de esta generación **no** incluyó `.opencode/**`, `.ancleto/**`, `documentation/**` ni
  `node_modules/**` (gitignored). Sí incluyó `test/**`, `docs/**` y `aspec/**`.
- `profiles/**` **ya no existe** en el repositorio (eliminado en 0.44.0): no hay superficie que
  documentar y su ausencia es parte de la topología observada.
- `.ancletorc` no se parseó ni se editó (regla de la skill); sus valores efectivos de `discovery`,
  `memory.maxTokens`, `memory.criticalKeys`, `azure.enabled`, `playwright` y `agent` no se
  verificaron. `.ancletorc` sí participa del walk de frescura como archivo raíz.
- El `outputDir` del seed se omite del walk de frescura: reescribir estos documentos no genera
  deriva ni `affectedDocs`.
- No se auditó archivo por archivo la superficie instalable; se describe por directorio y
  entry point.
