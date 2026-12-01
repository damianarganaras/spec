---
name: cleto-test
description: Plan, generate, heal and report coverage for test automation using the project's declared test tool. Use for test-only work or the testing stage of a change. Playwright is a supported adapter (driven through the Playwright MCP when enabled); other tools are detected from the project.
license: MIT
compatibility: No external binaries required by ancleto. Uses the project's own test runner; the Playwright MCP is used only when enabled in .ancletorc.
metadata:
  author: ancleto
  version: '1.0'
---

# aspec Test

Plan, generate, heal and report coverage for test automation, tool-agnostic. No ancleto binaries required.

**Artifacts language**: follow the `LOCKED: artifacts-language` block in `AGENTS.md` (single source of truth for artifact language and literal keywords).

**Input**: optionally a phase (`plan`, `generate`, `heal`, `coverage`) and a change name. If the phase or change is ambiguous, ask; never guess.

## Step 1 — Detect the test tool

Read the project's declared test setup before doing anything else:

- `.ancletorc` → `playwright: { enabled, browser }` (capability enabled by ancleto).
- `PRODUCT.md` → `## Project Commands` (the declared test command).
- `package.json` → `devDependencies`/`dependencies` and `scripts` (Playwright, Cypress, Selenium, Jest, Vitest, etc.).
- Config files at the repo root (`playwright.config.*`, `cypress.config.*`, etc.).

Record what you found as the **detected tool** and the **test command**. Do not invent a command the project does not declare. If nothing is declared, the tool is `none` and only planning/coverage are viable.

## Step 2 — Run the requested phase

### `plan`

1. Read the approved change artifacts (or the orchestrator brief).
2. Define the coverage target: critical flows, edge cases, regressions.
3. If the detected tool is `none`, plan in analysis-only mode and say so.
4. Record the plan as test tasks in the change's `tasks.md` (implementation tasks separate from test tasks). Do not write test code yet.

### `generate`

1. Load the approved plan.
2. If the detected tool is `none`, stop and report instead of generating runnable tests.
3. Generate one test per plan item following the repository's existing patterns; introduce a new pattern only when none exists.
4. Report untestable items as gaps — never skip them silently.

### `heal`

1. Reproduce the failure first, running the single failing test, not the whole suite.
2. Diagnose: product bug vs stale test vs environment issue.
3. Fix the smaller side: update the test when the behavior change was intentional; touch product code only within the approved scope, otherwise escalate for reclassification.
4. Re-run to green and report cause, side fixed, and commands run.

### `coverage`

1. Read the source-of-truth specs (and active deltas).
2. Map each requirement to existing automation (static analysis is enough).
3. Output a prioritized gap list: requirements without automation, tests without a backing requirement.
4. Do not write new tests here; propose them via `plan` when asked.

## Playwright adapter

When `.ancletorc` declares `playwright.enabled: true` (and the MCP is available):

- Use the Playwright MCP tools to navigate and interact with the running application to confirm selectors and flows before generating or healing tests.
- Do not require `playwright.config.*` as a precondition: the capability is what enables this adapter.
- The browser is the one persisted in `.ancletorc` (`playwright.browser`).
- Generation still writes tests in the project's test framework and layout; the MCP informs them, it does not replace the runner.

## Guardrails

- Detect before assuming; a project may use Selenium, Cypress or any other tool.
- Never fabricate a test command or a framework the project does not declare.
- Keep test tasks separate from implementation tasks in `tasks.md`.
- Report viability explicitly: when tests cannot run, say why.
