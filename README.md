<div align="center">

# ANCLETO (aspec)

**Orquestador SDD (Spec-Driven Development) y toolkit personal asistido por IA**

[![Version](https://img.shields.io/npm/v/%40ancleto/spec?style=flat-square&label=version&color=4f46e5)](https://www.npmjs.com/package/@ancleto/spec)
[![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A5%2024-43853D?style=flat-square&logo=node.js&logoColor=white)](#requisitos)
[![Dependencies](https://img.shields.io/badge/dependencies-0-0d9488?style=flat-square)](#requisitos)
[![Agents](https://img.shields.io/badge/agents-10-334155?style=flat-square)](#caracter%C3%ADsticas-principales)
[![Skills](https://img.shields.io/badge/skills-18-06b6d4?style=flat-square)](#caracter%C3%ADsticas-principales)

<sub>Descubrimiento técnico, memoria persistente y control estricto de tokens para tu IDE.</sub>

</div>

---

## Tabla de contenidos

- [¿Qué es Ancleto?](#qué-es-ancleto)
- [¿Por qué fue creado?](#por-qué-fue-creado)
- [Características principales](#características-principales)
- [Requisitos](#requisitos)
- [Instalación](#instalación)
- [Instalación manual (sin npm)](docs/instalacion-manual.md)
- [Hosts soportados y layouts por agente](#hosts-soportados-y-layouts-por-agente)
- [Guía de .gitignore](#guía-de-gitignore)
- [Configuración y tiers de costo](#configuración-y-tiers-de-costo)
- [Uso rápido](#uso-rápido)
- [Proyectos con ancleto](#proyectos-con-ancleto)
- [Referencia de comandos CLI](#referencia-de-comandos-cli)
- [Motor de memoria persistente](#motor-de-memoria-persistente)
- [Comandos del ciclo SDD en tu IDE](#comandos-del-ciclo-sdd-en-tu-ide)
- [Test automation: skill `cleto-test` + Playwright](#test-automation-skill-cleto-test--playwright)
- [Portabilidad entre máquinas](#portabilidad-entre-máquinas)
- [Azure DevOps (opcional)](#azure-devops-opcional)
- [Referencia: agentes y modelos por tier](#referencia-agentes-y-modelos-por-tier)

---

## ¿Qué es Ancleto?

**Ancleto** (alias de CLI: `aspec`) es un orquestador ligero para desarrollo de software asistido por IA bajo el paradigma **SDD (Spec-Driven Development)**.

Vive dentro de tu entorno de desarrollo (OpenCode, Claude, Cursor, VS Code, Roo, etc.) y automatiza tres cosas que normalmente hacés a mano:

- **Especificar** — escritura guiada de especificaciones y planes de implementación.
- **Descubrir** — relevamiento topológico del repositorio y empaquetado de contexto.
- **Recordar** — retención de decisiones técnicas y reglas del proyecto entre sesiones.

Todo envuelto en una CLI interactiva construida bajo una política estricta de **cero dependencias**.

## ¿Por qué fue creado?

Al trabajar en repositorios complejos con asistentes de IA aparecen tres problemas recurrentes:

1. **Memoria frágil.** Los agentes olvidan convenciones y decisiones arquitectónicas apenas se limpia la ventana de contexto.
2. **Costo oculto.** Empaquetar un monorepo entero para dar contexto consume presupuestos de tokens y encarece cada consulta.
3. **Falta de método.** Cada agente improvisa, sin un ciclo de vida definido: especificación → revisión → implementación → verificación.

Ancleto resuelve esto centralizando las reglas de negocio en un motor de memoria local (`node:sqlite`), empaquetando el contexto según tu nivel de suscripción (tiers) y orquestando **10 subagentes nativos** para que el código que escribe la IA respete tus estándares.

---

## Características principales

**Catálogo multi-agente (10 agentes)** — Orchestrator, Coder, Tester, Spec-Writer, Reviewer, Documenter, Technical-Discovery, Technical-Seed-Writer, Memory-Keeper y Context-Resolver. Cada uno con su modelo asignado según el tier.

**Motor de memoria persistente (FTS5)** — Base local SQLite (`.ancleto/memory.db`) que expone al LLM herramientas para registrar y recuperar reglas arquitectónicas y decisiones pasadas. Sin bases vectoriales.

**Discovery engine** — Escáner topológico que genera `.discovery-map.json` y empaqueta el repositorio vía Repomix con presupuesto de tokens dinámico según el tier.

**Gestión de tiers de costo** — Control explícito sobre qué modelos y cuánto contexto se envía: `normal`, `minimo` y `gratis`.

**Agentic aspec engine** — Sin binarios externos. Las 11 skills del ciclo de vida (`new`, `propose`, `apply`, `verify`, `archive`, `bulk-archive`, `continue`, `explore`, `ff`, `onboard`, `workflow`) más las auxiliares (`ancleto-commit`, `ancleto-pr`, `triage-clarifier`, entre otras) se instalan e inyectan nativamente en tu IDE.

**Wizard interactivo** — Banner animado y menús navegables con flechas en `init` e `install`, sin librerías pesadas.

**Hosts e IDEs (8)** — opencode, claude, vscode, antigravity, cursor, roo, copilot y commandcode, cada uno con su layout nativo (Copilot: prompts en `.github/prompts` + MCP en `copilot-mcp.json`; Command Code: `.commandcode/*` + MCP en `.mcp.json`).

**Capacidad Playwright + skill `cleto-test`** — `--with-playwright` habilita el MCP de Playwright y el navegador en `.ancletorc`; la skill `cleto-test` (`/cleto-test`) planea, genera, repara y mide cobertura con la herramienta de test declarada (Playwright, Selenium, Cypress u otra).

**Portabilidad entre máquinas** — `ancleto export`/`import` mudan el proyecto regenerando el MCP local (`import --repair` repara rutas rotas sin bundle).

---

## Requisitos

| Requisito | Detalle |
|---|---|
| **Node.js ≥ 24.0.0** | Obligatorio: el motor de memoria usa el módulo nativo `node:sqlite`. |
| **Repomix** | Opcional: se resuelve vía `npx` cuando no está instalado globalmente. |

---

## Instalación

```bash
# Global (disponible en todos tus proyectos)
npm install -g @ancleto/spec

# O desde la propia CLI
ancleto install

# Acotada a un proyecto (inyecta templates y .opencode/)
ancleto install --project /ruta/repo

# Sin modificar la configuración MCP de tu IDE
ancleto install --no-mcp

# Actualizar conservando tus personalizaciones
ancleto update
```

> El instalador configura por defecto el MCP de **memoria propia** (`ancleto-memory`) y **caveman**. El MCP externo **engram** ya no se agrega por defecto: sumalo con `--with-engram` si además querés esa memoria. Si un binario no está en tu sistema, se omite con un warning sin interrumpir el flujo.

### Costo en tokens de los MCP

Los MCP no son gratis en contexto: la lista de herramientas de cada servidor viaja en **cada** request, se usen o no. Medición local:

| MCP | Herramientas | Tokens por request |
|---|---|---|
| `ancleto-memory` (memoria propia) | 3 | ~500 |
| caveman | 5 | ~830 |
| engram (solo con `--with-engram`) | 18 | ~4.900 |

Cómo bajarlo:

- Instalá con `--no-mcp` si no querés ninguno.
- Evitá `--with-engram` salvo que uses esa memoria: es el que más pesa (9× la memoria propia).
- Podés deshabilitar cualquier servidor en tu `opencode.json`: `"mcp": { "engram": { "enabled": false } }`.

Para medir el consumo **real** por sesión (no estimado): `ancleto stats` lee la base de sesiones de opencode y reporta tokens de entrada/salida/razonamiento/cache, costo y subagentes por sesión. Con `--session <id>` desglosa por agente y con `--since YYYY-MM-DD` permite comparar antes/después de una optimización. Solo funciona con opencode.

---

## Hosts soportados y layouts por agente

`--agent <nombre>` selecciona **el layout nativo a materializar** (el directorio y la convención de
nombre de cada asset) y el **pipeline de adaptación de frontmatter** de ese host. No arbitra qué
descubre cada host: si dos hosts leen el mismo directorio, el descubrimiento compartido es un efecto
del host (el CLI no deduplica ni elige un "ganador").

| Host (`--agent`) | skills | agents | commands |
|---|---|---|---|
| `opencode` (default) | `.opencode/skills/<n>/SKILL.md` | `.opencode/agents/<n>.md` | `.opencode/commands/<n>.md` |
| `claude` | `.claude/skills/<n>/SKILL.md` | `.claude/agents/<n>.md` (adaptado) | `.claude/commands/<n>.md` |
| `vscode` (VS Code / Copilot) | `.github/skills/<n>/SKILL.md` | `.github/agents/<n>.agent.md` | `.github/prompts/<n>.prompt.md` |
| `antigravity` | `.agents/skills/<n>/SKILL.md` | `.agents/agents/<n>.md` (adaptado) | `.agents/skills/<n>/SKILL.md` (como skill) |
| `cursor` | `.cursor/skills/<n>/SKILL.md` | — | — |
| `roo` | `.roo/skills/<n>/SKILL.md` | — | — |
| `copilot` | — | `.github/prompts/<n>.prompt.md` | `.github/prompts/<n>.prompt.md` |
| `commandcode` | `.commandcode/skills/<n>/SKILL.md` | `.commandcode/agents/<n>.md` (adaptado) | `.commandcode/commands/<n>.md` |

Cada host recibe sus skills en **su** directorio nativo. **`.agents/skills` es un punto de lectura
compartido** —lo leen opencode, Cursor, VS Code y Antigravity—, no un destino universal: Claude lee
`.claude/skills` y Roo, `.roo/skills`. Por eso el CLI no escribe todas las skills en `.agents/skills`.

**Antigravity** no tiene directorio de commands de proyecto; sus `/cleto-*` se materializan como
**command-skills** en `.agents/skills/<n>/SKILL.md` (los Workflows están deprecados a favor de Agent
Skills), por eso `installedPaths.commands` queda vacío para este host. Sus `agents` se escriben en
`.agents/agents/<n>.md` con el frontmatter adaptado: `name` inyectado, `tools` como **lista** de ids
verificados de Antigravity (`read`→`view_file`, `edit`→`replace_file_content`, `grep`→`grep_search`,
`bash`→`run_command`, `todowrite`→`manage_task`), `mode`→`mainAgent`/`subagent`,
`commandExecutionPolicy: sandbox` y `model: inherit` (el tier no reescribe modelos de Antigravity). Una
tool de opencode sin id verificado se **omite con aviso** (`skip tool '<k>': no verified Antigravity id
for agent '<n>'`): un id inexistente cuelga el subagent. Los ids que sólo existen en el SDK
(`find_file`, `edit_file`, `search_web`, `read_url_content`, …), los de comunidad (`write_to_file`,
`multi_replace_file_content`, …) y los de delegación (`invoke_subagent`, `start_subagent`,
`define_subagent`) **no** se emiten. Las claves de MCP declaradas dentro de `tools` (`mcpServers`,
`mcp_*`, `call_mcp_tool`) caen en **omisión con aviso** y `call_mcp_tool` queda **prohibido**; el uso
de MCP se expresa por `mcpServers`/`.agents/mcp_config.json`, nunca como tool id. El campo `skill` no
es una tool: se cubre con el surfaceo automático de skills de Antigravity.

**Command Code** (CLI `cmd`) usa su layout nativo por asset bajo `.commandcode/`: skills en
`.commandcode/skills/<n>/SKILL.md` (Agent Skills, verbatim), agents en `.commandcode/agents/<n>.md`
(frontmatter adaptado) y commands en `.commandcode/commands/<n>.md` (el body es el prompt, copia
verbatim). Sus agents adaptan el frontmatter de opencode: `name` inyectado, `description` preservado,
`mode`/`color`/`temperature`/`permission` eliminados, `model` **omitido** (el host hereda el modelo de
sesión; elegilo con `/model`, el tier no lo reescribe) y `tools` como **lista** de ids verificados
(`read`→`read_file`, `write`→`write_file`, `edit`→`edit_file`, `bash`→`shell_command`, `grep`→`grep`,
`glob`→`glob`, `webfetch`→`web_fetch`, `websearch`→`web_search`, `todowrite`→`todo_write`). Las tools
de memoria (`searchMemory`/`recordRule`/`recordDecision`) se emiten con la convención MCP de Command
Code (`mcp__ancleto-memory__<tool>`). Una clave sin id verificado se omite con aviso
(`skip tool '<k>': no verified Command Code id for agent '<n>'`). A diferencia de otros hosts, en
Command Code `tools` **omitido** significa "ninguna tool": si el agent de origen no declara `tools`,
se emite `tools: "*"` (el default de opencode es "todas"). El body de los commands invoca "the Skill
tool" (no se transforma); en Command Code el equivalente es `/skill:<name>`.

Los assets que un host no soporta (por ejemplo `agents`/`commands` de `cursor` y `roo`)
**no se escriben** y el instalador avisa por `stderr`
(`skip agents: not supported by host 'cursor'`) sin abortar. La instalación es **aditiva y no
destructiva**: instalar con otro agente escribe en su base y preserva los layouts previos, y el
manifiesto `.ancletorc.installedPaths` acumula la unión de los destinos realmente escritos.

La **configuración MCP específica de host** está fuera de alcance con **dos excepciones**: para
`agent: antigravity` el CLI genera o mergea (no destructivo) el MCP de workspace
`.agents/mcp_config.json` con esquema `{ "mcpServers": { "<n>": { "command", "args", "env" } } }`, y
para `agent: commandcode` el MCP de proyecto `.mcp.json` con esquema
`{ "mcpServers": { "<n>": { "transport": "stdio", "command", "args", "env" } } }`; en ambos casos
incluye el servidor de memoria `ancleto-memory`, preserva `mcpServers` preexistentes y no pisa
homónimos. `.mcp.json` sólo lo gestiona `commandcode` (para `claude` sigue fuera de alcance), al igual
que `.vscode/mcp.json` (VS Code) y el MCP global de Antigravity. `claude` se soporta con adaptación de
frontmatter obligatoria para `agents`
(se omiten `model`/`tools` sin equivalencia verificada y las claves
`mode`/`color`/`temperature`/`permission`), sin MCP propio. **Copilot** instala agents y commands
como prompt files en `.github/prompts/*.prompt.md` (mismo adapter, sin `model:`) y su MCP en
`copilot-mcp.json` (merge en install, regeneración de rotas en upgrade, nunca toca tu
`copilot-instructions.md`); el modelo lo elegís en el picker —el tier solo marca el nivel de
esfuerzo—. Tanto `init` como `install --project`
configuran el MCP del host en la misma ejecución; `--no-mcp` lo omite.

---

## Guía de .gitignore

El framework **no gestiona tu `.gitignore`**: es una decisión del proyecto. Como referencia, esta es la combinación que funciona bien con Ancleto:

| Ruta | Recomendación | Por qué |
|---|---|---|
| `aspec/` | **Versionar** | Es la fuente-de-verdad: specs y el historial de changes archivados. Si se ignora, el equipo pierde el por qué de las decisiones y los agentes no tienen contexto estable. |
| `.ancleto/` | **Ignorar** | Base SQLite local (memoria del repo y working-context). Es de tu máquina; cada integrante la regenera. |
| `.ancletorc` | **Decisión del equipo** | Versionarlo alinea la configuración del proyecto (agente, tier, discovery). Ignoralo si cada integrante lo personaliza. |

> Error común: gitignorear `aspec/` junto con `.ancleto/`. La memoria local es descartable; la fuente-de-verdad, no.

---

## Proyectos con ancleto

Cuando instalás ancleto **en un proyecto** (`install --project`, `init` o `update`), el CLI lo anota en un registro global (`~/.config/ancleto/projects.json`). Así podés ver de un vistazo todos los proyectos que lo usan, sin importar desde qué terminal estés:

```bash
ancleto projects            # lista (o `ancleto list --projects`)
ancleto projects info       # estado del proyecto actual
ancleto projects scan "D:/Repos D/Proyectos"   # descubre y registra los que ya existen
ancleto projects prune      # saca del registro los borrados/movidos
ancleto projects update     # actualiza los desactualizados (selector interactivo)
ancleto projects update --all   # los actualiza todos sin preguntar
```

`projects update` detecta qué proyectos quedaron atrás de la versión del CLI y te deja elegir cuáles actualizar (espacio para marcar, `a` para todos, enter para confirmar). Actualiza cada uno en un proceso aislado, así que un proyecto roto no afecta a los demás. Es el equivalente cómodo de `cd <ruta> && ancleto update` para cada uno. En una terminal sin TTY lista los desactualizados y te recuerda usar `--all`.

La lista muestra versión instalada, origen (por proyecto vs agentes globales), tier y agente:

```
ancleto: proyectos (2 activos de 3 registrados · CLI v0.6.28)

   PROYECTO        VERSIÓN   ORIGEN    TIER      AGENTE     RUTA
  ● App Coffice    0.6.28    scoped    minimo    opencode   D:/Repos D/Proyectos/App Coffice
  ● spec           0.6.28    scoped    normal    opencode   D:/Repos D/Proyectos/ancleto/spec
  ✖ Volatile        —         muerto    —         —          D:/Repos D/tmp/volatile
```

- `●` verde: instalación por proyecto · `○` amarillo: usa agentes globales · `✖` rojo: ruta inexistente (candidata a `prune`).
- Versión en rojo = desactualizada respecto del CLI instalado.
- `--json` en todos para scripting.

El registro es tuyo y local: no viaja con el repo ni se comparte. `ANCLETO_PROJECTS_FILE` permite apuntarlo a otro lado.

---

## Configuración y tiers de costo

En la primera ejecución, un **wizard interactivo** te guía por los pasos de configuración (agente/IDE y nivel de gasto). También podés pasarlos por flags:

```bash
ancleto init --agent opencode --tier normal --lang es
```

| Tier | Qué hace |
|---|---|
| `normal` | Modelos balanceados, sin restricciones agresivas de contexto. Es el default. |
| `minimo` | El modelo pago más económico viable, con alta compresión de contexto y exclusión de tests/docs en el discovery. |
| `gratis` | Modelos gratuitos, empaquetado agresivo y límite estricto de tokens. Los diez agentes usan `opencode/big-pickle` (costo 0). |

La configuración se preserva en `.ancletorc` (raíz del proyecto) y `.ancleto-tier` (junto a la configuración instalada).

### Idioma de los artifacts

El contenido de `proposal.md`, `tasks.md` y `specs/` se escribe en el idioma de tu conversación (`auto`, el default) o en el código que fijes con `--lang`:

```bash
ancleto init --lang auto   # detecta el idioma de tus primeros mensajes y lo guarda
ancleto init --lang es     # fija español para ese proyecto
```

Con `auto`, el orquestador detecta el idioma en tus primeros hasta 3 mensajes y lo persiste en `.ancletorc` → `language`. Podés volver a `auto` o fijar otro código cuando quieras (`auto | es | en | pt`). Lo que **nunca** se traduce: los keywords (`Requirement`, `Scenario`, `SHALL`, `WHEN`/`THEN`/`AND`) y los nombres de archivos y directorios.

### Exclusiones del discovery

En la instalación interactiva elegís qué excluir del seed técnico con un menú (tests, assets pesados, docs, migraciones/seeds, lockfiles). Excluir reduce el tamaño del pack y estabiliza la detección de cambios:

```bash
ancleto init --exclude "**/*.test.*,**/*.png,docs"   # sin menú, directo
```

Se guarda en `.ancletorc` → `discovery.exclude` y se preserva en `update`/`upgrade`.

### Frescura del seed (impact)

`ancleto discovery --check` no solo dice si el seed está `STALE`: dice **qué tan grave** es el cambio con `impact`:

| `impact` | Significado | Qué pasa |
|---|---|---|
| `none` | Sin cambios | El agente trabaja normal |
| `minor` | Cambios fuera de áreas materiales (un componente, un estilo) | El agente trabaja y lo anota en el resumen; **no ofrece regenerar** |
| `material` | Cambió un config de runtime, un entry point o apareció un directorio raíz nuevo | El agente **ofrece regenerar** (solo con tu aprobación) |

La excepción: si el agente detecta un **hueco concreto** (info que el seed debería tener y no tiene, como una paleta nueva sin unidad), puede ofrecer regenerar aunque el `impact` sea `minor` — siempre con tu aprobación. Nunca regenera solo.

### Regeneración parcial

`--check` también devuelve `affectedDocs`: los documentos del seed cuyas áreas cambiaron. Cuando aprobás una regeneración sobre un reporte `minor`, el seed-writer **reescribe solo esos documentos** y deja el resto intacto (un solo pack igual, pero sin reescribir los 8 documentos + dossiers). El mapeo vive en `seed-map.json` dentro del directorio del seed y lo mantiene la skill al generar; sin ese archivo el chequeo degrada a lista vacía y la regeneración es completa.

---

## Uso rápido

El ciclo diario consiste en preparar el terreno técnico para tu agente y después usar los comandos SDD dentro del IDE.

### 1. Inicializar el repositorio

```bash
cd tu-proyecto
ancleto init              # Crea .ancletorc, aspec/, AGENTS.md y PRODUCT.md
```

`init` **no pisa** lo que ya existe: si tu repo tiene su propio `AGENTS.md` o `PRODUCT.md`, los respeta (solo fusiona los bloques `<!-- LOCKED -->` del template). Además materializa `.ancleto/working-context.md` con tus reglas activas y, desde el día cero, con el bloque `<ProjectTopology>` —aunque todavía no exista memoria—: `@ancleto/spec` lo escribe en disco y el orquestador lo lee por herramienta al inicio de la tarea (no se inyecta automáticamente al system prompt).

Si el repo trae una carpeta legacy `openspec/`, `init`, `install --project` y `upgrade` la detectan y migran su contenido a `aspec/` **por copia**, sin prompts, cuando `aspec/` no existe o sólo tiene el scaffold: conservan `openspec/` como backup y escriben el marcador `aspec/.migrated-from-openspec`. Si `aspec/` ya tiene contenido real propio no fusionan las carpetas y avisan para revisión manual, y si el marcador ya existe la corrida es un no-op silencioso.

> ¿Querés que el proyecto lleve **su propia** copia de agents/skills (sin depender de la instalación global)? Sumá `ancleto install --project .`.

### 2. Descubrir contexto técnico

```bash
ancleto discovery --check # Estado del technical seed (READY / STALE / PARTIAL / MISSING) + config
ancleto discovery         # Genera .discovery-map.json y empaqueta el repo
```

### 3. Trabajar con los comandos del IDE

```text
/cleto-new  y  /cleto-propose   planificar un feature
/cleto-verify  y  /cleto-apply  validar reglas, correr tests y aplicar el código
/cleto-archive                  consolidar el historial y registrar aprendizajes
```

---

## Referencia de comandos CLI

```bash
ancleto init [--agent <nombre>] [--tier <nivel>] [--lang <codigo>] [--exclude <globs>] [--with-azure] [--with-playwright] [--playwright-browser <b>]
                          # Configura el proyecto (interactivo en TTY)

ancleto install [--project <dir>] [--tier <nivel>] [--agent <nombre>] [--lang <codigo>] [--exclude <globs>] [--no-mcp] [--with-playwright|--no-playwright] [--playwright-browser <b>]
                          # Instala agentes, skills y templates

ancleto update            # Re-instala la última versión sobre lo existente
                          # Parado en un proyecto con .ancletorc opera sobre ESE proyecto;
                          # usá --global para forzar el alcance global

ancleto upgrade           # Re-aplica templates y skills respetando tus personalizaciones

ancleto export [--tar <archivo>]
                          # Empaqueta lo portable del proyecto (bundle + manifest.json sin rutas)

ancleto import <bundle> [--repair] | ancleto import --repair
                          # Restaura el bundle regenerando el MCP local; --repair solo arregla
                          # entradas con command inexistente

ancleto check             # Verifica la integridad de la instalación (faltantes / huérfanos)

ancleto guard [--json] [--change <nombre>] [--command <texto>] [--branch <nombre>]
              [--files <csv>] [--allowed <csv>] [--delete <csv>] [--check <csv>] [--bypass <csv>]
                          # Gate determinista read-only de 5 reglas (Capa 1):
                          # validacion declarativa, commit/no-push/ramas/file-set,
                          # destructivos/no-delete, idioma/keywords SDD y frescura del seed.
                          # --json: salida estructurada (global + detalle por regla).
                          # Exit code 0 pass / no-cero block. --help/-h sin ejecutar ni escribir.

ancleto judge [--json] [--require] [--dry-run] [--timeout <ms>]
                          # Juez semántico externo opcional (jev-spec@0.4.1):
                          # advisory y opt-in con judge.enabled en .ancletorc

ancleto specs check [--change <nombre>] [--json]
                          # Valida keywords canónicos en aspec/specs y en los deltas de un change

ancleto stats [--all] [--limit N] [--since YYYY-MM-DD] [--session <id>] [--json]
                          # Tokens por sesión de opencode (rollup de subagentes; --session desglosa por agente)

ancleto projects [list] [--json]
                          # Lista los proyectos que usan ancleto (versión, tier, origen, ruta)
ancleto projects scan <raíz> [--dry-run] [--json]
                          # Descubre y registra proyectos ancleto bajo una raíz
ancleto projects prune [--dry-run] [--json]
                          # Quita del registro los proyectos borrados o movidos
ancleto projects info [ruta] [--json]
                          # Estado de un proyecto (versión, memoria, seed, changes activos)
ancleto projects update [--all] [--json]
                          # Actualiza los desactualizados (selector interactivo);
                          # --all sin preguntar. Igual que "cd <ruta> && ancleto update"

ancleto doctor            # Diagnostica el entorno (Node, node:sqlite, opencode.json)

ancleto memory context [--scope <project|feature|task>] [--out <archivo>]
                          # Muestra el bloque de memoria activa del proyecto

ancleto memory list [--type rule|decision] [--scope project|feature|task] [--all] [--json]
                          # Lista los nodos de memoria (read-only: no toca la base)

ancleto memory doctor [--rebuild]
                          # Diagnostica la base de memoria (read-only por defecto);
                          # --rebuild es el único camino que escribe y reconstruye el índice FTS5

ancleto memory curate [--json] [--strict]
                          # Reporta refs rotas, refs no verificables y duplicados exactos sin escribir la base

ancleto memory snapshot --out <archivo.db> [--force] [--json]
                          # Copia consistente de la base vía VACUUM INTO

ancleto memory merge --target <key> --sources <k1,k2,...> [--dry-run] [--json]
                          # Fusiona nodos fuente en el target y supersede los sources

ancleto mcp               # Servidor MCP de memoria propia (stdio): lo consume tu IDE

ancleto discovery [--compress] [--include <glob>] [--ignore <glob>] [--token-budget <n>]
                          # Empaqueta el repo con Repomix según tu tier
```

---

## Guard determinista (`ancleto guard`)

`ancleto guard` es un gate **determinista y read-only**: no muta archivos, no ejecuta las acciones que evalúa y no agrega dependencias de runtime (la evaluación pura vive en `src/core/guard.js`, sin I/O). Reporta un estado global y el detalle por regla; con `--json` emite JSON parseable (`version`, `status`, `rules[]` con `findings[]`), y sin `--json` un reporte legible por regla.

| Regla | Qué verifica |
|---|---|
| `declarative-validation` | Que el proyecto declare sus validaciones en `PRODUCT.md` → `## Project Commands`: reporta los checks declarados, bloquea checks configurados ausentes y bypass silenciosos, y registra la omisión sin inventar comandos. |
| `commit-scope` | Bloquea `git push`, commits sobre ramas protegidas (`main`/`master`) y archivos fuera del file-set permitido. |
| `no-delete` | Bloquea comandos destructivos (`rm -rf`, `git reset --hard`, `git clean -fd`) y el borrado de specs o archivos protegidos. |
| `artifacts-language-keywords` | Valida idioma configurado (`.ancletorc` → `language`) y literales canónicos (`Requirement`, `Scenario`, `WHEN`, `THEN`, `SHALL`, `ADDED/MODIFIED/REMOVED/RENAMED Requirements`) en artifacts SDD; reporta el archivo afectado. |
| `seed-freshness` | Reutiliza el cálculo de `ancleto discovery --check` (sin duplicar reglas de impacto y sin regenerar el seed): bloquea `MISSING` o `STALE` con `impact: material`; permite `READY` o `STALE` con `impact: minor`. |

- **Exit codes**: `0` cuando todas las reglas pasan; no-cero cuando alguna bloquea.
- **Ayuda**: `ancleto guard --help` / `ancleto guard -h` muestra el uso sin ejecutar ni escribir.
- **Read-only**: ninguna regla escribe archivos ni dispara git push/commit/borrados.

### Piloto opt-in de OpenCode (Capa 2)

Bajo `plugins/opencode/` existe un shim minimalista **opt-in** (no se activa ni se instala por defecto: `ancleto install`/`upgrade` no lo copian ni lo referencian). Ver [`plugins/opencode/README.md`](plugins/opencode/README.md).

- **Qué hace**: hook `tool.execute.before` sobre tools de shell (`bash`/`shell`) que delega en `ancleto guard --json --command <comando>`; si el guard bloquea, lanza el error; si el CLI falla, **fail-open** con aviso.
- **No invasivo**: no reimplementa las reglas, no muta el system prompt ni las definiciones de tools (preserva el prompt cache de OpenCode) y no escribe archivos.
- **Activación explícita**: agregar `"./plugins/opencode"` en `plugins` de `opencode.json(c)`, o copiar/enlazar el directorio bajo `.opencode/plugins/`.
- **Desactivación**: quitar la entrada de `plugins` (o borrar la copia en `.opencode/plugins/`), o usar `{ "package": "./plugins/opencode", "options": { "enabled": false } }`.

---

## Juez semántico opcional (advisory)

`ancleto judge` envuelve el binario externo `jev-spec` (pin `jev-spec@0.4.1`) para producir una señal semántica por requirement. Es **opt-in y está deshabilitado por defecto**: solo corre con `judge.enabled: true` en `.ancletorc`; sin eso reporta `skipped` y sale 0.

- Es **advisory**: nunca es gate de `check`, de `specs merge` ni del archive.
- La credencial se lee solo de `TYPESAFE_AI_API_KEY`, nunca de `.ancletorc`.
- Toda corrida humana que invoca el binario avisa que el código puede enviarse a un servicio de terceros; `--dry-run` imprime el comando sin ejecutar el binario ni su config.
- Exit codes, límites y rollback: [`docs/jev-advisory-judge.md`](docs/jev-advisory-judge.md).

---

## Motor de memoria persistente

No hay bases de datos vectoriales: es **SQLite nativo** con búsqueda full-text (FTS5) y ranking BM25, en `.ancleto/memory.db`.

Funciona en tres piezas que comparten el mismo archivo:

| Pieza | Qué hace |
|---|---|
| **Almacenamiento** | Reglas y decisiones con supersesión atómica por `memory_key` (una sola activa por clave). |
| **Tools del LLM** (`ancleto mcp`) | Servidor MCP local, sin dependencias, que expone tres herramientas a tu IDE. |
| **CLI** | `ancleto memory context` materializa el bloque `<ProjectMemoryRules>`, `ancleto memory list` permite inspeccionar los nodos sin escribir, y `ancleto memory doctor` verifica integridad (read-only por defecto; `--rebuild` reconstruye el índice FTS5); `ancleto memory curate` reporta refs rotas, refs no verificables y duplicados exactos sin escribir la base. |

| Herramienta | Función |
|---|---|
| `searchMemory` | Recupera decisiones y reglas previas. Búsqueda léxica (FTS5/BM25) con fallback tolerante: intenta términos exactos y, si no hay coincidencia, reintenta por prefijos, así el lenguaje natural también encuentra. El modo por defecto devuelve **preview** (prefijo literal de hasta 240 caracteres por nodo, `limit` 5 y `content_truncated`); `expand: true` devuelve el payload completo, `keys` expande selectivo y falla si la clave pedida no está en la página, y `required` es una entrada de la llamada que falla si excede el límite o el presupuesto. Contrato completo en el bloque `LOCKED: memory-protocol` de `AGENTS.md`. |
| `recordRule` | Guarda una regla o restricción permanente. |
| `recordDecision` | Registra el *por qué* de una decisión. |

Cada entrada tiene un `scope`: `project` (default), `feature` o `task`. Solo las **reglas** activas con scope `project` entran en `<ProjectMemoryRules>`; las **decisiones** con scope `project` se recuperan reactivamente con `searchMemory` y no se inyectan de forma proactiva. `@ancleto/spec` escribe los bloques `<ProjectMemoryRules>` y `<ProjectTopology>` en `.ancleto/working-context.md` en disco desde el día cero —incluso sin reglas previas— y el orquestador lee ese archivo por herramienta al inicio de la tarea; no se inyectan automáticamente en el system prompt.

> El mismo motor se puede consultar a mano desde la terminal: `ancleto memory context --scope project`. El archivo `.ancleto/working-context.md` que lee el orquestador se regenera en los lifecycle points (`init`, `install --project`, `upgrade` y `memory context --out`) —desde el día cero, con el bloque `<ProjectTopology>` aunque todavía no exista memoria— y también **on-write**, cuando una escritura altera el bloque: al registrar una `rule` con scope `project` por MCP, al superseder una `memory_key` existente (sin importar `type` ni `scope`), o al importar reglas con `ancleto memory import`. Conviene leerlo una sola vez al inicio de la tarea: no hace falta releerlo después de escrituras en mitad de tarea, así se cuida el prompt cache. `ancleto memory doctor` reporta además si el working-context quedó **desactualizado o ausente** (chequeo advisory, no altera el exit code).

**Dos memorias, sin mezcla.** La memoria **del repositorio** (esta, `.ancleto/memory.db`) guarda reglas y decisiones del proyecto y se comparte con el equipo. Si el runtime expone además una memoria **del agente** (por ejemplo engram, habilitable con `--with-engram`), esa guarda notas de sesión, no del repo. **Una entrada vive en una sola**: si un futuro agente del equipo debería encontrarla, va al repo.

---

## Comandos del ciclo SDD en tu IDE

Una vez instalado, tu IDE expone el ciclo de vida completo como comandos barra:

| Comando | Para qué sirve |
|---|---|
| `/cleto-new` | Iniciar la especificación de un feature. |
| `/cleto-propose` | Proponer el diseño técnico. |
| `/cleto-ff` | Avanzar rápido con el contexto ya recuperado. |
| `/cleto-apply` | Aplicar el código del change. |
| `/cleto-verify` | Verificar reglas, tests y memoria antes de cerrar. En modo `aspec Change`, cuando el proposal declara garantías de efecto sobre estado, verifica además que se sostengan bajo el modelo real; si no, emite `GUARANTEE NOT SUSTAINED` (`CRITICAL`) y el orquestador bloquea el archive. |
| `/cleto-review` | Revisar código del scope por duplicación, redundancia, mala ubicación y código sin uso. |
| `/cleto-security` | Realizar una auditoría de seguridad integral en el proyecto o change. |
| `/cleto-sync` | Sincronizar las specs con el estado del repositorio. |
| `/cleto-archive` | Archivar el change y registrar aprendizajes. |
| `/cleto-continue` | Retomar un change con artefactos pendientes. |
| `/cleto-explore` | Explorar un problema sin comprometerse a implementar. |
| `/cleto-onboard` | Recorrer el ciclo completo en modo tutorial. |
| `/cleto-bulk-archive` | Archivar varios changes juntos. |
| `/cleto-recall` | Recuperar memoria del proyecto antes de empezar. |
| `/cleto-transplant` | Mudar el proyecto entre máquinas (export/import). |

Para test automation usá la skill `/cleto-test` (ver abajo).

---

## Test automation: skill `cleto-test` + Playwright

La automatización de tests es una **capacidad** independiente del perfil. La skill `cleto-test` (`/cleto-test`) detecta la herramienta de test declarada por el proyecto —`.ancletorc` → `playwright.enabled`, `PRODUCT.md` → `## Project Commands`, o la dependencia/config del framework— y ejecuta las fases planning / generation / healing / coverage. Playwright es un adapter soportado; Selenium, Cypress u otra herramienta declarada son igual de válidos.

```bash
# Habilitar la capacidad Playwright (MCP + navegador) en el proyecto
ancleto init --with-playwright --playwright-browser chrome
ancleto install --with-playwright --playwright-browser firefox
ancleto install --no-playwright        # deshabilitar
```

Habilitar Playwright persiste `playwright: { enabled, browser }` en `.ancletorc`, registra el MCP `playwright` (`npx -y @playwright/mcp@latest --browser <b>`) y descarga el binario del navegador (`npx playwright install <b>`, fail-soft: si falla, avisa y no aborta). No agrega dependencias al `package.json` del proyecto.

Con una herramienta declarada y una app arrancable, el paso de `propose` agrega tareas de test E2E a `tasks.md` cuando el change toca comportamiento web visible; si no es viable, registra `E2E no viable: <motivo>`. La regla vive en el bloque `LOCKED: test-automation` de `AGENTS.md`.

---

## Portabilidad entre máquinas

Al copiar un proyecto de una PC a otra, las rutas absolutas del MCP se rompen (caso real: Windows → Linux). Para mudarlo:

```bash
ancleto export --tar traslado.tgz   # en origen, antes de copiar
ancleto import traslado.tgz         # en destino, regenera el MCP local + doctor
ancleto import --repair             # sin bundle: repara entradas con command inexistente
```

El bundle lleva solo lo portable (manifiesto con intención MCP, sin rutas ni secretos: nunca incluye credenciales, `service.json`, global ni `memory.db`). El import no pisa entradas MCP sanas.

---

## Azure DevOps (opcional)

Por defecto los comandos asumen **GitHub** (`ancleto-pr`). Si usás Azure DevOps:

```bash
ancleto init --with-azure
```

Esto escribe `azure.enabled: true` en tu `.ancletorc`. Después completá la sección de Azure en `PRODUCT.md` e instalá la extensión con `az extension add --name azure-devops`.

---

## Referencia: agentes y modelos por tier

Los 10 agentes instalados y el modelo que usa cada uno según tu tier. El **default publicado** es el
valor `model:` de los archivos canónicos `agents/*.md` (`opencode-go/deepseek-v4.1-flash`),
que es lo que materializa `ancleto upgrade`. NO es el tier que selecciona un `install` sin `--tier`:
ese tier por defecto es `normal`. Al instalar en el host `opencode`, el tier elegido se escribe en la
línea `model:` de cada agente (los adaptadores de claude/vscode/copilot/commandcode quitan `model:` y
antigravity emite `model: inherit`), y `ancleto check` avisa cuando el tier configurado aplicaría un
modelo distinto al canónico.

| Agente | `normal` | `minimo` | `gratis` |
|---|---|---|---|
| orchestrator | `opencode-go/qwen3.7-plus` | `opencode-go/deepseek-v4.1-flash` | ver nota |
| coder | `opencode-go/minimax-m3` | `opencode-go/deepseek-v4.1-flash` | ver nota |
| tester | `opencode-go/deepseek-v4.1-flash` | `opencode-go/deepseek-v4.1-flash` | ver nota |
| spec-writer | `opencode-go/qwen3.7-plus` | `opencode-go/deepseek-v4.1-flash` | ver nota |
| reviewer | `opencode-go/qwen3.8-max` | `opencode-go/deepseek-v4.1-flash` | ver nota |
| technical-discovery | `opencode-go/deepseek-v4.1-flash` | `opencode-go/deepseek-v4.1-flash` | ver nota |
| technical-seed-writer | `opencode-go/minimax-m3` | `opencode-go/deepseek-v4.1-flash` | ver nota |
| memory-keeper | `opencode-go/deepseek-v4.1-flash` | `opencode-go/deepseek-v4.1-flash` | ver nota |
| context-resolver | `opencode-go/deepseek-v4.1-flash` | `opencode-go/deepseek-v4.1-flash` | ver nota |
| documenter | `opencode-go/deepseek-v4.1-flash` | `opencode-go/deepseek-v4.1-flash` | ver nota |

El tier `minimo` resuelve cada agente por una cadena de preferencia contra el catálogo verificado
(`src/core/model-catalog.json`): `opencode-go/deepseek-v4.1-flash` →
`opencode/deepseek-v4.1-flash-free`. Se escribe el primer
candidato disponible; con la cabeza disponible, aplicarlo sobre la canónica sigue siendo un no-op.
Si ningún candidato está disponible, `install`/`init`/`import` abortan con un error explícito sin
escribir un modelo inexistente. El snapshot se refresca manualmente desde el repositorio fuente con
`node scripts/refresh-model-catalog.mjs`. Los tiers `normal` y `gratis` conservan sus proveedores
actuales.

**Tier `gratis`.** Los 10 agentes usan `opencode/big-pickle` (costo 0), el único modelo gratuito
conocido. Un valor legacy o desconocido en `.ancletorc` (`gratisModel`) se ignora y se normaliza al
gratis resuelto; no se agrega la clave cuando no existía.

**Agentes primarios.** El tier `gratis` está pensado para que lo usen los subagentes. Un modelo free
sobre un agente primario custom (`mode: primary`) puede responder
`403 free tier can only be used from within OpenCode`; por eso `init`, `install`, `update` e
`import` emiten un aviso no bloqueante al aplicar el tier sobre un primario, y `check` lo reporta
cuando detecta ese estado en el frontmatter. Un override de `opencode.json`
(`agent.<nombre>.model`) queda fuera del alcance de esa detección.

### Mantenimiento del catálogo de modelos

El snapshot `src/core/model-catalog.json` es la fuente de disponibilidad que consume la resolución de
tiers. Se refresca **a mano** desde una máquina de mantenimiento con `opencode` instalado; nunca corre
en `install`, `update`, `init`, `import`, `check`, la suite de tests ni CI.

`scripts/` vive sólo en el repositorio fuente y **no se publica** en el paquete instalado: todos los
comandos de esta sección se ejecutan desde un clon del repositorio, no desde `node_modules`.

1. **Descubrimiento (dry-run).** Ejecutá `node scripts/refresh-model-catalog.mjs`. El script enumera
   todos los proveedores de `opencode models --refresh`, consulta cada uno con
   `opencode models <provider> --verbose --refresh`, calcula el diff contra el snapshot vigente y
   valida la forma del candidato. El reporte se imprime siempre con fecha, método, proveedores y
   estado.
2. **Clasificación.** El estado es uno de `available`, `binary-missing`, `network-unavailable` o
   `partial`. Sólo `available` permite escribir: si falta el binario, la salida contiene
   `Failed to fetch models.dev` o algún proveedor falla, el script sale con error y no reemplaza el
   snapshot.
3. **Candidato.** Con `available` y validaciones en verde, el reporte candidato queda en
   `.ancleto/model-catalog.candidate.json`. Ese archivo **no se commitea**: `.ancleto/` es local.
4. **Revisión.** Revisá el diff impreso (altas, bajas y cambios de `cost`/`limit`) y confirmá que no
   hay IDs duplicados ni sin prefijo de proveedor. El script rechaza el candidato automáticamente si
   `opencode/big-pickle` deja de costar 0; no es una verificación manual.
5. **Escritura explícita.** Sólo después de revisar, ejecutá
   `node scripts/refresh-model-catalog.mjs --write` para reemplazar el snapshot de forma atómica
   (temporal + rename). El dry-run nunca modifica `src/core/model-catalog.json`.
6. **Commit.** Versioná el snapshot actualizado junto con el diff revisado y corré los guards
   (`test/model-catalog-discovery.test.js`, `test/model-catalog.test.js`, `test/content-guards.test.js`)
   antes de cerrar.

Mini-sesión de investigación para cambios de catálogo: usá `technical-discovery` para el análisis
acotado del diff (proveedores/IDs/costos que cambian y su impacto en los tiers) y `memory-keeper`
para registrar la decisión de refresco. Son agentes/skills existentes; no hace falta crear uno nuevo.
