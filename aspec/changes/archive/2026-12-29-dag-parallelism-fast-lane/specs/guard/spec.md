# Delta: guard

## ADDED Requirements

### Requirement: Clasificación de operación de cierre por ejecutable real

`isClosingOperation` en `src/core/guard.js` SHALL clasificar una operación como de cierre/release
sólo a partir del comando ejecutable real de cada segmento y NO SHALL hacerlo por texto contenido en
argumentos o mensajes. Un segmento SHALL clasificarse como cierre únicamente cuando el ejecutable
real sea `ancleto` (subcomando `archive` o `state transition archive`), `npm` (subcomando `publish`)
o `git` (subcomando real `push`), respetando el parseo quote-aware existente y los valores de
opciones globales de git (`-C`, `-c`, `--git-dir`, `--work-tree`, `--namespace`, `--config-env`).
Los comandos cuyo ejecutable no sea `ancleto`, `npm` o `git` (por ejemplo `orca orchestration send
... --body '... ancleto archive ...'`) NO SHALL clasificarse como cierre aunque sus argumentos
contengan palabras como `archive`, `push` o `publish`. Los mensajes de commit y tag de git (`git
commit -m`, `git tag -m`) NO SHALL clasificarse como cierre. El envoltorio de shell con `-c` (`sh
-c`, `bash -c`) SHALL desenvolver su payload y evaluarlo recursivamente para conservar la detección
de comandos de cierre reales. El parámetro `action` explícito (`push`, `publish`, `archive`) SHALL
conservar su comportamiento. La evaluación de frescura del seed SHALL usar esta clasificación, de
modo que un comando no-`ancleto`/`npm`/`git` con texto de archivo en su mensaje NO SHALL bloquear el
gate cuando el seed esté `STALE` con `impact: material` o `MISSING`.

#### Scenario: Comando orca con texto de archivo no es operación de cierre

- **WHEN** se evalúa `isClosingOperation` con `orca orchestration send --body 'no ejecutar ancleto archive todavía'`
- **THEN** el resultado es `false`
- **AND** un comando `echo "npm publish"` o un `orca ... --body 'git push'` también devuelven `false`

#### Scenario: Operaciones de cierre reales siguen clasificándose

- **WHEN** se evalúa `isClosingOperation` con `git push`, `npm publish`, `ancleto archive slug` o `ancleto state transition archive --change x`
- **THEN** el resultado es `true`
- **AND** `git commit -m "ancleto archive"`, `git tag -m "npm publish" v1` y `ancleto state next` devuelven `false`

#### Scenario: Envoltorio `sh -c` conserva la detección

- **WHEN** se evalúa `isClosingOperation` con `sh -c "git push"`
- **THEN** el resultado es `true`

#### Scenario: Gate de seed no bloquea un comando orca con seed stale material

- **WHEN** el seed está `STALE` con `impact: material` o `MISSING` y se evalúa `ancleto guard` con el comando `orca orchestration send --body '... ancleto archive ...'`
- **THEN** la regla de frescura NO SHALL bloquear y el exit code es `0` si las demás reglas pasan
- **AND** el hallazgo reporta el estado y el impacto como no bloqueante sin regenerar el seed
