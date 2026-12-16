# Spec delta: slim-orchestrator-on-demand-skills — prompt-contracts

## ADDED Requirements

### Requirement: Recorte de agents/orchestrator.md a skills on-demand

Los bloques no-núcleo de `agents/orchestrator.md` (Path A, Path B, Team Memory, Explore, Seed,
Communication, Machine Environment y prosa redundante) SHALL poder extraerse a skills on-demand bajo
`skills/` para llevar `agents/orchestrator.md` al rango objetivo de ~18–24 KB, dejando en el
orquestador un núcleo limpio con punteros explícitos a la skill on-demand de cada flujo. La extracción
NO SHALL degradar la capacidad operativa del orquestador bajo `opencode-go/deepseek-v4.1-flash` ni
alterar el ruteo, el orden de los checkpoints o las salvaguardas de `prompt-contracts`.
`agents/orchestrator.md` SHALL conservar los headings y tokens contractuales que los guards vigentes
asertan —entre ellos `Resolved Context Envelope`, `### Handling subagent returns`,
`### Project memory rules per delegation`, `### Path A: Spec-Required Changes`, `### Git ownership`,
`## Active Change Check`, `## Triage Rules`, `## Team Memory`, `## Machine Environment`,
`## Project Memory Rules`, `### Contract Checkpoint`, `### MANDATORY STOPS`, `git status --short`,
`tools: bash: false`, la exención del techo de lecturas y los tokens de contrato de retorno, seed,
garantías y Team Memory— así como la prohibición de CLI `aspec` retirada y `AskUserQuestion`. Cada
skill on-demand SHALL declarar frontmatter conforme (`name`, `description`, `license`,
`compatibility`, `metadata` con `author: ancleto` y `version: '1.0'`) y SHALL materializarse en
`.opencode/skills/` mediante `ancleto upgrade`, sin agencia de registro adicional. Los guards de
`test/content-guards.test.js` NO SHALL debilitarse: sólo SHALL cambiar un assert si este delta lo
justifica, conservando su salvaguarda y su prueba por mutación, sin directivas `eslint-disable`.

#### Scenario: El orquestador se reduce y conserva su núcleo contractual

- **WHEN** se recorta `agents/orchestrator.md` a ~18–24 KB
- **THEN** los headings y tokens contractuales listados siguen presentes en `agents/orchestrator.md`
- **AND** el orquestador mantiene punteros explícitos a la skill on-demand de cada flujo
- **AND** las salvaguardas de `prompt-contracts` siguen verificadas por los guards

#### Scenario: Las skills on-demand se materializan en el mirror

- **WHEN** se ejecuta `ancleto upgrade`
- **THEN** cada skill on-demand nueva o actualizada bajo `skills/` se copia a `.opencode/skills/`
- **AND** el frontmatter cumple la convención de `skill-frontmatter-adapters`
- **AND** `ancleto check` no reporta drift de contenido en `.opencode/`

#### Scenario: El recorte no debilita los guards

- **WHEN** se revisa el diff de `test/content-guards.test.js`
- **THEN** cualquier cambio de assert está justificado por este delta y conserva su salvaguarda y su mutación
- **AND** el archivo no contiene directivas `eslint-disable`
- **AND** `test/linter-config.test.js` sigue en verde
