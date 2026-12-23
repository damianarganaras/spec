---
node: inventory
kind: inventory
read_when: "verificar el alcance documentado de la semilla"
generatedAt: 2026-12-23T14:50:08.664Z
pluginVersion: 0.45.1
skillVersion: '2.3'
---

# Alcance documentado

| Alcance | Documento | Motivo |
| --- | --- | --- |
| `src/cli/**` | `overview.md`, `units/cli-install.md` | Entry point, dispatch, comandos extraídos (`memory`, `discovery`, `guard`) y marco UI |
| `src/core/adapters/**` | `units/cli-install.md` | Transformación de frontmatter por host |
| `src/core/discovery*.js`, `src/cli/commands/discovery.js` | `units/discovery-engine.md` | Topología, globs, frescura, estado del seed y pack |
| `src/core/repomix-tier.js` | `units/discovery-engine.md` | Presupuesto de tokens y argumentos del pack |
| `src/core/affected-set.js`, `src/core/test-selection.js` | `units/discovery-engine.md` | Impacto y tests afectados |
| `src/core/model-*.js`, `src/core/model-*.json`, `src/core/tier-models.js` | `units/discovery-engine.md` | Catálogo y resolución de modelos |
| `src/core/guard.js`, `src/cli/commands/guard.js` | `units/cli-install.md`, `decisions.md` | Guard determinístico de 5 reglas y contrato CLI |
| `plugins/opencode/**` | `units/cli-install.md`, `integrations.md`, `decisions.md` | Plugin piloto opt-in de OpenCode |
| `src/core/memory/**`, `src/cli/commands/memory.js` | `units/memory-engine.md` | Persistencia, recall BM25-first, working-context compacto, validación del import, operaciones y CLI |
| `src/core/specs-merge.js` | `decisions.md` | Merge de delta specs y bootstrap `ADDED`-only de capability nueva |
| `src/core/machine-env.js`, `src/core/judge.js` | `integrations.md`, `decisions.md` | Integraciones locales |
| `agents/**`, `commands/**`, `skills/**`, `templates/**` | `units/cli-install.md` | Superficie de producto instalable (sin `profiles/`); incluye skills on-demand del orquestador |
| `skills/cleto-test/**`, `commands/cleto-test.md` | `units/cli-install.md`, `overview.md` | Skill de test automation tool-agnostic |
| `templates/AGENTS.md` → `LOCKED: test-automation` | `units/cli-install.md`, `decisions.md` | Política transversal de planificación E2E |
| `scripts/**` | `units/discovery-engine.md`, `overview.md` | Consumidores de afectados, refresco de catálogo y baseline eval |
| `test/host-matrix.test.js` | `units/cli-install.md`, `decisions.md` | Evidencia de la matriz offline de hosts |
| `test/**` | `unknowns.md` | Incluido en el pack; cobertura no auditada en esta generación |
| `aspec/changes/archive/2026-12-23-specs-merge-bootstrap-canonical/**` | `decisions.md`, `overview.md` | Bootstrap de spec canónica `ADDED`-only |
| `aspec/changes/archive/2026-12-16-ancleto-guard-cli-opencode-pilot/**` | `units/cli-install.md`, `decisions.md` | Guard CLI y plugin OpenCode |
| `aspec/changes/archive/2026-12-15-*/**`, `2026-12-16-slim-orchestrator-on-demand-skills/**` | `overview.md`, `decisions.md` | Olas 1–2 y orquestador slim |
| `aspec/changes/archive/2026-12-14-npm-trusted-publishing-oidc/**` | `integrations.md`, `units/cli-install.md` | Publicación OIDC |
| `aspec/changes/archive/2026-11-30-*` | `units/cli-install.md` | Test automation y eliminación del perfil |
| `aspec/specs/{playwright,test-automation,guard,opencode-guard-plugin,npm-publishing}/spec.md` | `overview.md`, `decisions.md` | Specs canónicas de capacidades recientes |
| `aspec/specs/{agent-model-tiers,memory-engine,memory-ops,spec-sync,prompt-contracts,cli-diagnostics}/spec.md` | `units/*`, `decisions.md` | Contratos vigentes |
| `aspec/changes/archive/**` | `units/_map.md`, `decisions.md` | Historial de decisiones |
| `aspec/**`, `CHANGELOG.md`, `README*.md` | `overview.md`, `decisions.md` | Artefactos SDD, estado de release y docs bilingües |
| `docs/baseline/**` | `overview.md`, `units/_map.md` | Baseline CH-00 (read-only) |
| `.github/workflows/**` | `integrations.md` | Publicación npm OIDC y Release |
| `docs/technical-discovery/**` | `index.md`, `inventory.md` | Este seed |
| `.opencode/**`, `.ancleto/**`, `documentation/**` | `unknowns.md` | Estado local o material legado, excluidos del pack por `.gitignore` |

## Exclusiones deliberadas

- El pack de esta generación **no** incluyó `.opencode/**`, `.ancleto/**`, `documentation/**`,
  `node_modules/**` ni `.ancleto-writer.json`/`untitled.ancleto` (ignorados/ajenos al seed). Sí
  incluyó `test/**`, `docs/**`, `aspec/**`, `plugins/**` y `scripts/**`.
- `profiles/**` **no existe** (eliminado en 0.44.0): no hay superficie que documentar.
- `.ancletorc` no se parseó ni se editó (regla de la skill); sus valores efectivos de `discovery`,
  `memory.maxTokens`, `memory.criticalKeys`, `azure.enabled`, `playwright` y `agent` no se
  verificaron. `.ancletorc` sí participa del walk de frescura como archivo raíz.
- El `outputDir` del seed se omite del walk de frescura: reescribir estos documentos no genera
  deriva ni `affectedDocs`.
- No se auditó archivo por archivo la superficie instalable; se describe por directorio y entry point.
