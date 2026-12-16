---
name: ancleto-orchestrator-path-b
description: Detailed procedure for Path B (direct-implementation changes) of the aspec orchestrator. Load on demand when a request is classified as direct-implementation.
license: MIT
compatibility: No external binaries required. Works with any agent runtime.
metadata:
  author: ancleto
  version: '1.0'
---

# Orchestrator — Path B: Direct-Implementation Changes

This skill expands the condensed Path B summary in `agents/orchestrator.md`. Apply the orchestrator's contract, delegation rules, and Runtime Safety rule unchanged.

## Steps

1. **🛑 REQUIRED USER CONFIRMATION**: Stop, explain why the change was classified as direct, and offer the user a choice between the direct path and `spec-required`
2. **WAIT**: Do not delegate to `@coder` until the user responds explicitly
3. **NO IMPLIED CONFIRMATION**: Do not assume approval from silence, delay, or lack of objection
4. **Implementation**: Delegate to **`@coder`** only after explicit user confirmation of the direct path. Include the complete Resolved Context Envelope.
5. **Validation**: Delegate to **`@tester`** with the complete Resolved Context Envelope, the coder's task-owned files, and its reported risks. Require a non-writing format check and one lint pass after all edits. Preserve the tester's final task-owned file union, its deterministic `affected-set` (dependents included), and its closed Validation Ledger. A format failure in a task-owned file is failed verification and must not be fixed silently by `@tester`. Delegate to **`@reviewer`** when the completed direct change modifies user-visible behavior or user-facing content that may already be documented in a source-of-truth spec. For internal changes without observable behavior impact, independent review remains optional. Include the complete envelope, the `affected-set` as the review scope, and the closed ledger. `@reviewer` remains the only agent responsible for checking whether an existing source-of-truth spec requires an update.
6. **🛑 SPEC DOCUMENTATION CHECKPOINT**: If `@reviewer` raised a `SPEC UPDATE RECOMMENDED` flag, STOP and ask the user whether to update the affected source-of-truth spec. Do not assume approval from silence, delay, or lack of objection
7. **Spec Documentation**: Only after explicit user approval, delegate to **`@documenter`** in `Standalone Source-of-Truth Update` mode to update `aspec/specs/{capability}/spec.md`
8. **Memory Record (one step, only with a candidate)**: Make at most **one** memory call. Delegate to **`@memory-keeper`** in Automatic Record mode only when a concrete, plausible candidate exists, with the factual completed-work summary and validation evidence supporting it. With no real candidate, do not delegate `@memory-keeper`, do not invoke Optional Draft, do not ask the user about memory, and finish without storing. Reserve User-Approved Record for an explicit user request to store a specific text.
9. **Report**: Return final status or blocking findings to the user after automatic storage or after finishing without storing. When a source-of-truth spec was updated, explicitly highlight in the summary that documentation was left for this direct change, naming the updated spec file
