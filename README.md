[Versión en español](README.es.md)

# @ancleto/spec

`@ancleto/spec` (CLI aliases: `ancleto`, `aspec`) is a lightweight orchestrator for AI-assisted software development under **SDD (Spec-Driven Development)**. It lives inside your coding host — OpenCode first-class, plus Claude, VS Code, Cursor, Roo, Antigravity, Copilot and Command Code — and installs the agents, skills, commands and templates needed to work with specs, persistent project memory and deterministic guardrails.

Current release: **0.47.0** (Node.js >= 24).

## Quick start (2 minutes)

```bash
npm i -g @ancleto/spec

cd /path/to/your/repo
ancleto init        # creates .ancletorc, aspec/, AGENTS.md, PRODUCT.md and configures the host
ancleto upgrade     # re-applies templates and skills after a CLI update
```

`ancleto init` configures the project interactively (in a TTY) and registers it in the local project list. If you prefer the project to carry its own copy of agents and skills instead of relying on the global install:

```bash
ancleto install --project .
```

When the host is selected with `--agent`, the CLI resolves the `layout nativo a materializar` for that host and applies the `pipeline de adaptación de frontmatter` where required. Shared assets live under `.agents/skills`, the common `punto de lectura compartido` across hosts.

After updating the CLI, run `ancleto upgrade` inside each project to refresh templates, skills and host mirrors without overwriting your customizations.

## What the 0.47.0 release gives you

- **SDD flow with a lightweight orchestrator and 9 on-demand skills** (`ancleto-orchestrator-*`) in OpenCode. The orchestrator loads only the skill a step needs, keeping the prompt small and predictable.
- **Persistent memory engine (SQLite + FTS5)** in `.ancleto/memory.db`, with local rules and decisions, `searchMemory` / `recordRule` / `recordDecision` MCP tools, and a compact `.ancleto/working-context.md`.
- **Technical discovery seed** under `docs/technical-discovery/`, with freshness checks in `ancleto discovery --check` and opt-in gating via `--gate` / `--allow-stale`.
- **Deterministic guard (Layer 1)** in the `ancleto guard` CLI plus an always-on, non-invasive OpenCode plugin under `plugins/opencode/`, and a deterministic `ancleto pack` context compiler (fixed sections, explicit budget).
- **Validation and diagnostics**: `ancleto check` verifies installed files, `.opencode/` mirrors and host drift; `ancleto specs check` validates canonical spec keywords; `ancleto specs merge --change <name>` applies deltas and creates the canonical spec for a new capability whose delta is exclusively `ADDED`.
- **8 supported hosts**: `opencode`, `claude`, `vscode`, `antigravity`, `cursor`, `roo`, `copilot` and `commandcode`, each with its native layout.
- **Test automation capability** with the `cleto-test` skill and optional Playwright setup (`--with-playwright`).

## SDD workflow

The orchestrator (`@orchestrator`) classifies each request and loads the matching on-demand skill:

| Skill | When it is loaded |
|---|---|
| `ancleto-orchestrator-triage` | Classify the request: `spec-required`, `direct-implementation`, `direct-test-only` or `clarification-needed`. |
| `ancleto-orchestrator-path-a` | Procedure for a full SDD change (artifacts, verify, archive). |
| `ancleto-orchestrator-path-b` | Procedure for direct implementation (no change). |
| `ancleto-orchestrator-intake` | Work Item intake, Resolved Context Envelope and artifact language. |
| `ancleto-orchestrator-team-memory` | Recall, recording and promotion of repository memory. |
| `ancleto-orchestrator-seed` | Technical seed freshness and approval-gated regeneration. |
| `ancleto-orchestrator-machine-env` | Machine environment hints (shell, line endings, available tools). |
| `ancleto-orchestrator-explore` | Investigate or think through a problem without implementing. |
| `ancleto-orchestrator-communication` | Checkpoints and reporting style. |

The lifecycle is driven by the `ancleto-*` skills (`new`, `propose`, `apply`, `verify`, `archive`, `bulk-archive`, `continue`, `explore`, `ff`, `onboard`, `workflow`, plus helpers such as `ancleto-commit`, `ancleto-pr`, `ancleto-review`, `ancleto-security`, `ancleto-sync-specs`, `ancleto-update` and `cleto-test`). In hosts that expose slash commands, they are available as `/cleto-new`, `/cleto-propose`, `/cleto-apply`, `/cleto-verify`, `/cleto-archive`, and so on.

## Memory and compact working context

The repository memory lives in `.ancleto/memory.db` (native SQLite with FTS5 and BM25 ranking; no vector database). `.ancleto/working-context.md` is rendered in a compact format:

- `memory_key` entries listed in `.ancletorc` under `memory.criticalKeys` are rendered in **full prose** (this repository declares 7 critical keys).
- Every other active project rule is rendered only as a `- [key]` index entry, without prose.
- `<ProjectTopology>` is materialized from day zero, even before any rule exists.
- The file is refreshed at lifecycle points (`init`, `install --project`, `upgrade`, `memory context --out`) and on-write when a memory write changes the block.
- Rules with scope `project` are injected proactively; decisions remain reactive and are retrieved with `searchMemory`.

The same engine can be used from the terminal:

```bash
ancleto memory search "validation commands" --limit 5
ancleto memory search "validation commands" --expand --json
ancleto memory record repo-validation-commands --type rule --scope project \
  --content "Run npm run lint and npm test before closing a task." --json
ancleto memory context --scope project --out .ancleto/working-context.md
```

`memory search` is read-only and supports preview, `--expand`, `--keys`, `--required` and `--json`. `memory record <memory_key>` validates references fail-closed, stores the node (source `cli:record`) and refreshes the working context.

Repository memory (`.ancleto/memory.db`) is shared with the team through the repo. Agent memory (for example engram, enabled with `--with-engram`) stores session notes and is never mixed with repository rules.

## Technical discovery seed

`ancleto discovery --check` reports the state of the technical seed and its configuration:

```bash
ancleto discovery --check # Estado del technical seed (READY / STALE / PARTIAL / MISSING) + config
ancleto discovery --check --gate
ancleto discovery --check --gate --allow-stale
```

- States: `READY`, `STALE`, `PARTIAL`, `MISSING`.
- `--gate` is opt-in and exits non-zero only when the seed blocks: `MISSING` or a material `STALE`.
- `--allow-stale` only applies together with `--gate`: it exits `0` and marks the report as `acknowledged: true`.
- `--check` also returns `affectedDocs`, the seed documents whose areas changed, so an approved regeneration rewrites only those documents.

## Guard: deterministic Layer 1

`ancleto guard` is a deterministic, read-only gate. It does not modify files, does not execute the actions it evaluates and adds no runtime dependencies (the pure evaluation lives in `src/core/guard.js`).

```bash
ancleto guard --json
ancleto guard --help
ancleto guard --command "git push origin main" --branch main
```

It evaluates five rules:

| Rule | What it checks |
|---|---|
| `declarative-validation` | The project declares validations in `PRODUCT.md` → `## Project Commands`; blocks missing configured checks and silent bypasses, recording omissions instead of inventing commands. |
| `commit-scope` | Scoped commits, no push, protected branches (`main`, `master`) and allowed file set. |
| `no-delete` | Destructive commands and deletion of protected specs or files. |
| `artifacts-language-keywords` | Artifact language (`.ancletorc` → `language`) and canonical literals (`Requirement`, `Scenario`, `WHEN`, `THEN`, `SHALL`, `ADDED/MODIFIED/REMOVED/RENAMED Requirements`). |
| `seed-freshness` | Seed state: `READY` or minor `STALE` passes; `MISSING` or material `STALE` blocks only with `--gate` or in close/archive/release operations (never in development read/test/lint/build commands). |

**Exit codes**: `0` when the global status passes, non-zero when it blocks. With `--json` it emits parseable JSON (`version`, `status`, `rules[]` with `findings[]`); without it, a readable per-rule report. See `ancleto guard --help` for all flags (`--change`, `--command`, `--action`, `--branch`, `--files`, `--allowed`, `--delete`, `--check`, `--bypass`, `--product`, `--lang`).

### Always-on OpenCode plugin

Under `plugins/opencode/` there is a minimal **always-on** shim that connects OpenCode with `ancleto guard`. The repository config references it in `opencode.json` (`"plugins": ["./plugins/opencode"]`), and `ancleto install` / `ancleto upgrade` for the `opencode` host materialize it idempotently at `.opencode/plugins/ancleto-guard.js`; `ancleto check` reports its absence or content drift. See [`plugins/opencode/README.md`](plugins/opencode/README.md).

- **What it does**: a `tool.execute.before` hook on shell tools (`bash` / `shell`) delegates to `ancleto guard --json --command <command>`; if the guard blocks, it throws a structured error with the blocking rules and evaluated command; if the CLI fails, it fails open with a warning. A fail-open `tool.execute.after` hook records the result in the Validation Ledger when the command matches a validation declared in `PRODUCT.md` → `## Project Commands`, and `stateNext` exposes `ancleto state next --json` without LLM turns.
- **Non-invasive**: it does not reimplement rules, does not mutate the system prompt or tool definitions (preserving OpenCode's `prompt cache`), injects no dynamic text/timestamps, and writes no files except the optional ledger entry.
- **Deactivation**: remove the plugin entry from `opencode.json(c)` (or remove the copy under `.opencode/plugins/`), or set `options.enabled: false` on the plugin entry. The CLI `ancleto guard` keeps working independently.

## Context pack: `ancleto pack`

`ancleto pack` compiles a deterministic, read-only context pack for a topic in a single CLI invocation:

```bash
ancleto pack --topic "<change|question>" [--change <slug>] [--files a,b,c] [--budget 6000] [--scope specs,memory] [--json]
```

- **Flags**: `--topic` (required), `--change <slug>` (includes active delta specs), `--files a,b,c` (overrides the affected set), `--budget <tokens>` (default `6000`, deterministic `CHARS_PER_TOKEN` estimate), `--scope <sections>` (subset of `state,specs,memory,env,diff,files,checks,seed`), `--json`, and `--help`/`-h`.
- **Fixed sections and order**: `STATE`, `SPECS`, `MEMORY`, `ENV`, `DIFF`, `FILES`, `CHECKS`, `SEED`.
- **Budget and truncation**: allocation priority is `STATE → SEED → CHECKS → ENV → SPECS → MEMORY → DIFF → FILES`; items that do not fit are omitted whole (never cut mid-line) and listed in `omitted`.
- **JSON contract**: `topic`, `sections`, `budget`, `used`, `truncated`, `omitted` (`{ section, item, reason: "budget" | "scope" }`), `seed`, and `content`. `truncated` is `true` when items were omitted by budget; `--scope` renders only the requested sections and reports the excluded ones with `reason: "scope"`.
- **Determinism**: the same repository state produces byte-identical output — no timestamps, no absolute paths, and stable ordering of lists and sections. `SEED` is computed in-process from `src/core/discovery-freshness.js` (`READY`, `PARTIAL`, `STALE`, `MISSING` + `impact`).
- **Core reuse**: `STATE`/`DIFF` use `git` with `--porcelain -z` and `core.quotepath=false` (renames and paths with spaces/non-ASCII included), `MEMORY` uses the existing FTS5 engine, `ENV` summarizes `.ancleto/machine-env.md`, `FILES` uses `computeAffectedSet` or `--files`, and `CHECKS` parses `PRODUCT.md` → `## Project Commands`. `STATE` also includes the deterministic state machine status of the active change (or `--change`): current state, pending gates and next action, read in-process from `src/core/state.js` without spawning or creating `.state.json`.

## Deterministic control plane: `state`, `verify --ledger`, `archive`

The change lifecycle is deterministic and does not depend on LLM interpretation:

```bash
ancleto state [--change <slug>] [--json]
ancleto state next [--change <slug>] [--json]
ancleto state transition <event> [--change <slug>] [--approve] [--json]
ancleto verify --ledger [--change <slug>] [--json]
ancleto archive <slug> [--approve] [--allow-stale] [--json]
```

- **State machine**: persisted per change in `aspec/changes/<slug>/.state.json` (deterministic, no timestamps). States: `proposed → contracted → implementing → verifying → reviewing → archiving → archived`. Events: `approve-contract`, `commit-checkpoint`, `tester-pass`, `reviewer-verdict`, `archive`; human gates (`approve-contract`, `archive`) require `--approve`. Without `.state.json`, `proposed` is inferred without writing. `state next` returns `{ change, state, next, pendingGates }` with the suggested command/agent in under 50 ms (no LLM, no network).
- **Validation Ledger**: `ancleto verify --ledger` compiles/updates `aspec/changes/<slug>/validation-ledger.json` from `PRODUCT.md` → `## Project Commands`, `affected-set.js` and `test-selection.js`, and exits non-zero on any failing declared command. `--ledger` is mandatory.
- **Archive**: `ancleto archive <slug> --approve` runs specs merge → preflight (seed freshness gate + canonical keywords) → read-only extraction of promotion candidates from `proposal.md ## Decisiones` → move to `aspec/changes/archive/YYYY-MM-DD-<slug>/` and leaves `.state.json` in `archived`. `--allow-stale` only exempts the seed gate and is recorded in the report; the command never writes `.ancleto/memory.db`.

## Validation and diagnostics

```bash
ancleto check                       # installed files vs manifest; warnings for drift and broken MCP
ancleto specs check                 # canonical keywords in SDD artifacts
ancleto specs check --change <name> --json
ancleto specs merge --change <name> [--dry-run] [--json]
```

`ancleto check` verifies installed assets against the manifest, compares `.opencode/` mirrors with expected content and frontmatter and reports drift as a warning, flags `.ancletorc` version mismatches (suggesting `ancleto upgrade`), broken MCP commands and model catalog staleness. `ancleto specs check` validates canonical keyword literals (`### Requirement:`, `WHEN`, `THEN`, `SHALL`) and canonical delta headings. `ancleto specs merge --change <name>` applies the delta over the canonical specs idempotently and fail-closed; when the capability has no canonical spec and its delta is exclusively `ADDED`, it creates `aspec/specs/<capability>/spec.md`.

## Hosts and `--agent`

`ancleto init --agent <name>` or `ancleto install --agent <name>` selects the target host. Each host receives its native layout; assets a host does not support are adapted or skipped with a warning. The 8 supported hosts are `opencode`, `claude`, `vscode`, `antigravity`, `cursor`, `roo`, `copilot` and `commandcode`. The mirror of OpenCode assets lives under `.opencode/` and is checked by `ancleto check` for content drift.

## Guía de .gitignore

The framework does **not** manage your `.gitignore`: es una decisión del proyecto. As a reference, this combination works well with Ancleto:

| Path | Recommendation | Why |
|---|---|---|
| `aspec/` | **Version** | Source of truth: specs and archived change history. |
| `.ancleto/` | **Ignore** | Local SQLite database (memory and working context); each teammate regenerates it. |
| `.ancletorc` | **Team decision** | Versioning aligns project configuration; ignore it if each member customizes it. |

Common mistake: ignoring `aspec/` together with `.ancleto/`. Local memory is disposable; the source of truth is not.

## Proyectos con ancleto

When you install ancleto in a project (`install --project`, `init` or `update`), the CLI records it in the global registry `~/.config/ancleto/projects.json`:

```bash
ancleto projects                              # list registered projects
ancleto projects info                         # current project status
ancleto projects scan "D:/Repos D/Proyectos"  # discover and register existing projects
ancleto projects prune                        # remove deleted or moved projects
ancleto projects update                       # interactive update of outdated projects
ancleto projects update --all                 # update all without prompting
```

## Usage stats (OpenCode)

`ancleto stats` reads the OpenCode session database and reports real consumption per session, including tokens de entrada/salida/razonamiento/cache, cost and subagents. Use `--session <id>` for a per-agent breakdown and `--since YYYY-MM-DD` to compare before and after an optimization. Solo funciona con opencode (`ancleto stats failures` classifies OpenCode tool failures).

## Model catalog refresh

The model catalog lives at `src/core/model-catalog.json`. To refresh it from the source repository:

1. **Dry run**: run `node scripts/refresh-model-catalog.mjs`. The script classifies every provider result as `ok`, `partial`, `binary-missing`, `network-unavailable` or similar.
2. **Candidate**: review the output. When `--write` is not passed, the proposal is written to `.ancleto/model-catalog.candidate.json`, which is **not committed** (`.ancleto/` is local).
3. **Write**: run the script with `--write` to replace the catalog only when the dry run is clean. The regression test is [`test/model-catalog-discovery.test.js`](test/model-catalog-discovery.test.js).

The refresh script rechaza el candidato automáticamente si `opencode/big-pickle` deja de costar 0, so a free-tier change cannot silently alter the catalog.

## Test automation

`cleto-test` (`/cleto-test`) detects the test tool declared by the project (`.ancletorc` → `playwright.enabled`, `PRODUCT.md` → `## Project Commands`, or the framework dependency/configuration) and runs the planning, generation, healing and coverage phases. Playwright is a supported adapter; Selenium, Cypress or any other declared tool are equally valid.

```bash
ancleto init --with-playwright --playwright-browser chrome
ancleto install --with-playwright --playwright-browser firefox
```

Enabling Playwright persists `playwright: { enabled, browser }` in `.ancletorc`, registers the `playwright` MCP (`npx -y @playwright/mcp@latest --browser <b>`) and downloads the browser binary (`npx playwright install <b>`, fail-soft). It does not add dependencies to the project's `package.json`.

## CLI reference (highlights)

```bash
ancleto init [--agent <name>] [--tier <level>] [--lang <code>] [--exclude <globs>] [--with-azure] [--with-playwright]
ancleto install [--project <dir>] [--tier <level>] [--agent <name>] [--no-mcp] [--with-engram] [--with-playwright]
ancleto update [--global]
ancleto upgrade
ancleto check
ancleto doctor
ancleto export [--tar <file>] / ancleto import <file>
ancleto projects [list|info|scan|prune|update] [--json]
ancleto memory context [--scope X] [--out <file>]
ancleto memory search [query] [--query X] [--type rule|decision] [--limit N] [--expand] [--keys ...] [--required ...] [--json]
ancleto memory record <memory_key> --type <rule|decision> --content <text> [--scope project|feature|task] [--json]
ancleto memory list [--type X] [--scope X] [--all] [--json]
ancleto memory doctor [--rebuild]
ancleto memory curate [--json] [--strict]
ancleto memory snapshot --out <file.db> [--force] [--json]
ancleto memory merge --target <key> --sources <k1,k2,...> [--dry-run] [--json]
ancleto mcp
ancleto discovery --check [--gate] [--allow-stale]
ancleto discovery [--compress] [--include <glob>] [--ignore <glob>] [--token-budget <n>]
ancleto guard [--gate] [--json] [--change <name>] [--command <text>] [--branch <name>]
ancleto state [--change <slug>] [--json]
ancleto state next [--change <slug>] [--json]
ancleto state transition <event> [--change <slug>] [--approve] [--json]
ancleto verify --ledger [--change <slug>] [--json]
ancleto archive <slug> [--approve] [--allow-stale] [--json]
ancleto specs check [--change <name>] [--json]
ancleto specs merge --change <name> [--dry-run] [--json]
ancleto stats [--session <id>] [--since YYYY-MM-DD] / ancleto stats failures
```

`ancleto doctor` diagnoses the environment (Node, `node:sqlite`, OpenCode configuration). `ancleto mcp` starts the stdio memory MCP server exposing `searchMemory`, `recordRule` and `recordDecision`.

## License

MIT.
