# Spec delta: ola1-guards-c2-mirrors-check — prompt-contracts

## ADDED Requirements

### Requirement: Guards C2 semánticos y estables ante el recorte de prompts

Los guards de contenido de `test/content-guards.test.js` clasificados como `C2` SHALL asertar
contratos semánticos, de contrato CLI/frontmatter o anclas estables (keywords de comportamiento,
tokens de contrato CLI, frontmatter o headings contractuales) en lugar de fijar la prosa literal de
`agents/orchestrator.md` o `templates/AGENTS.md`. De este modo, extraer bloques no-núcleo de
`agents/orchestrator.md` a skills on-demand sin cambiar el contrato NO SHALL romper falsamente la
suite. Los guards deterministas clasificados `C1` y la parte determinista de `C3` —referencias
válidas, specs canónicas, permisos/frontmatter, no-delete, no tools ajenas, `machine-env` sin
valores sensibles y allowlist— SHALL conservarse intactos con sus garantías. Cada guard migrado
SHALL conservar la salvaguarda que cubría y SHALL fallar cuando el invariante se elimina en una
copia scratch. `test/content-guards.test.js` NO SHALL contener directivas `eslint-disable` y
`test/linter-config.test.js` SHALL seguir en verde.

#### Scenario: Recorte de prosa no rompe los guards C2

- **WHEN** se extrae un bloque no-núcleo de `agents/orchestrator.md` a una skill on-demand sin cambiar el contrato
- **THEN** los guards `C2` no fallan por ausencia de prosa literal
- **AND** la garantía semántica o de contrato asociada sigue verificada

#### Scenario: Guards deterministas permanecen intactos

- **WHEN** se revisa el diff de `test/content-guards.test.js`
- **THEN** los guards `C1` y la parte determinista de `C3` conservan sus aserciones y garantías
- **AND** no se elimina ninguna comprobación de referencias válidas, permisos/frontmatter, no-delete, allowlist o `machine-env`

#### Scenario: Cero supresiones del linter

- **WHEN** se ejecuta `npm run lint`
- **THEN** queda en exit 0
- **AND** `test/content-guards.test.js` no contiene directivas `eslint-disable`
- **AND** `test/linter-config.test.js` sigue en verde

#### Scenario: La mutación prueba el guard migrado

- **WHEN** el invariante cubierto por un guard migrado se quita en una copia scratch
- **THEN** el guard falla
- **AND** cuando el invariante está presente, el guard pasa
