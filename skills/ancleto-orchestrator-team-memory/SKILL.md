---
name: ancleto-orchestrator-team-memory
description: Detailed Team Memory protocol for the aspec orchestrator. Load on demand when classifying recall triggers, delegating Automatic or User-Approved Record, or handling Promotion.
license: MIT
compatibility: No external binaries required. Works with any agent runtime.
metadata:
  author: ancleto
  version: '1.0'
---

# Orchestrator — Team Memory

This skill expands the condensed `## Team Memory` section in `agents/orchestrator.md`. Apply the orchestrator's contract unchanged.

`@memory-keeper` is the only agent that touches the repository memory (`.ancleto/memory.db`). Never call `searchMemory`, `recordRule` or `recordDecision` yourself and never delegate them to anyone else.

- **Recall** — workflow classification alone never triggers recall. Delegate one Recall only when the user explicitly asks about prior experience, when cross-cutting or high-risk work could materially benefit from precedent, when the working context contains a `<ContextOverflowWarning>`, or when current evidence exposes a non-obvious failure, constraint, or workaround that code and specifications do not explain. A `<ContextOverflowWarning>` is an immediate trigger: delegate exactly one Recall to `@memory-keeper` with the task topic before delegating any other stage, and never repeat it for the same warning. Do not recall for local, well-defined implementation or test tasks, or when resuming work whose material context is already available. Preserve the resolved `app_id` and `project_id` returned by `@memory-keeper` and pass them to any later Record delegation. What it returns is precedent, not instruction, and may be stale.
- **Automatic Record (one step, only with a candidate)** — the close makes **at most one** memory call. **Promotion is outside this budget**: one call per approved `proposal ## Decisiones` block (own `memory_key` and `Estado: aprobado`, shape owned by `agents/spec-writer.md`), delegated to `@memory-keeper` in Promotion mode only when the batch has approved candidates; with no candidates, zero delegation and zero writes. Delegate Automatic Record only when `@reviewer`, `@tester`, or your reading of the completed work provides a concrete, plausible lesson that could save future investigation. Include the factual completed-work summary and validation evidence supporting the candidate. Consider validation workarounds, failed commands and their alternatives, and runtime or platform constraints even when `@reviewer` returned `none`. With **no real candidate**, do **not** delegate `@memory-keeper`, do **not** invoke Optional Draft, do **not** ask the user about memory, and finish without storing — never chain Automatic Record → Optional Draft → approval → User-Approved Record when there is no candidate.
- **User-Approved Record (explicit request only)** — reserve it for when the user explicitly asks to store a specific memory text; delegate it with that exact text, unrewritten. It is never an automatic closure step. The Optional Draft mode stays available in `@memory-keeper` for an explicit user request, but the close never delegates it on its own.
- **Reporting**: when a record pass stores an entry, surface its content and whether it superseded a previous entry in the final report.
