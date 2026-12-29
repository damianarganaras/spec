---
name: ancleto-orchestrator-playbook
description: On-demand expansion of the aspec orchestrator flows (Path A, Path B, Team Memory, Explore, Seed, Communication, Intake, Triage, Machine Environment). Load only the flow the current stage needs.
license: MIT
compatibility: No external binaries required. Works with any agent runtime.
metadata:
  author: ancleto
  version: '1.0'
---

# Orchestrator Playbook

On-demand expansion for the aspec orchestrator. `agents/orchestrator.md` owns the rules, delegation contract, and safeguards; this skill only expands the flow-specific detail for the current stage. Apply the orchestrator contract unchanged.

## Triage

Use `triage-clarifier` when classification is unclear, and keep `agents/orchestrator.md` → `## Triage Rules` as the single definition of the conformity change and routing. Category expansion:

- `spec-required`: new feature or UX flow, business behavior or acceptance criteria, typed contracts/shared types, API/integration contracts, architectural or cross-cutting changes.
- `direct-test-only`: coverage for existing behavior, test fixes, snapshot updates, test maintenance without intentional product-code change; route test planning/generation/healing/coverage through `cleto-test` and its detected tool (Playwright is one adapter, not a requirement).
- `direct-implementation`: small bug fix with clear expected behavior, minor maintenance, behavior-preserving refactor, copy/content fix, typo/rename/cleanup, minor visual adjustment without a new UX flow.
- `clarification-needed`: pre-state only; ask one focused question, and warn that persistent ambiguity escalates to `spec-required`.

Risk outranks size: a small change to behavior, business rules, or high-stakes logic prefers `spec-required`. For direct candidates, `ancleto risk --json` makes the routing deterministic: `fast-lane` follows Path B, `spec-required` or a git failure follows Path A.

## Intake

- Work Item context is reached only for new work with no active change to resume.
- Azure DevOps is disabled unless `.ancletorc` sets `azure.enabled: true`; otherwise proceed from the user's prompt.
- Only `@context-resolver` fetches a referenced Work Item. A fetch failure or incomplete card is non-blocking: drop partial card content, state that it was not used, and continue from the prompt.
- Keep the session envelope fields in the structured delegation envelope (`stage`, `agent`, `language`, `requirements`, `constraints`, `context`, `environment`); each tramo receives only its needed fields.
- Language: resolve from `.ancletorc`; `auto` follows the first up to 3 user messages and is persisted on the first write-capable delegation; explicit codes are never overwritten.

## Path A (spec-required)

`agents/orchestrator.md` Workflow orders the eight stages; this is the expansion of the closure gates:

- After `@spec-writer`, record a Work Item id as `Related Work Item: #{id}` in `proposal.md` so later Active Change Checks match without re-fetching. A conformity change carries only the resolving `spec:<capability>#<requirement>` citation and `tasks.md` when continuity is needed; it creates no `specs/` delta and the archive reports `sin delta`. For such a change, `ancleto conformity --ref ... --slug ...` generates the skeleton in-process, `@spec-writer` may be skipped, and a closed failure means correcting the citation or adding a delta.
- After `approve-contract`, `ancleto state next --json` exposes `parallelActions`: launch `@coder` (`src/**`), `@tester` (`test/**`) and the read-only seed check (`docs/technical-discovery/**`) concurrently without waiting for one branch to return, keep ownership disjoint, serialize any scope overlap, and dispatch `@reviewer` incrementally on each frozen checkpoint over `affected-set`.
- The contract checkpoint authorizes implementation only. The checkpoint's named file set bounds the `@coder` commit; no named set means commit nothing and ask for it.
- `@tester` returns the union of task-owned files, the deterministic `affected-set`, and a closed Validation Ledger; a format failure in a task-owned file is failed verification and must not be fixed silently.
- Finalization order: sync the delta when iteration changed behavior or scope; run the seed-freshness check through `@technical-discovery` (approval-only regeneration); `@documenter` phase A (merge) may run in parallel with `@memory-keeper` Automatic Record only when a real candidate exists; run the approved-`Decisiones` Promotion pass after phase A and before the move; `@documenter` phase B moves only after a successful promotion; `@coder` commits the named archived paths sequentially.
- Failure handling: a failed promotion stops before the move and reports `not archived; memory pending` with the `memory_key` and a retry instruction; a failed move after promotion reports `"memory promoted; NOT archived"` with a retry instruction. Never report both as completed when only one finished.

## Path B (direct-implementation)

`agents/orchestrator.md` Workflow owns the confirmation stop and the validation/review sequence; this is the expansion:

- Delegate `@coder` only after the user replies explicitly to the direct-path offer; silence, delay, or lack of objection is not confirmation.
- Routing collapses to `ancleto pack` + `npm run lint` + commit when `ancleto risk --json` returns `recommendedPath: 'fast-lane'` (docs/typo allowlist, low risk); a `spec-required` verdict or git failure escalates to Path A reporting the signal.
- `@reviewer` runs when the direct change modifies user-visible behavior or documented content; for internal changes without observable behavior impact independent review stays optional. The reviewer remains the only agent that judges whether a source-of-truth spec needs updating.
- On `SPEC UPDATE RECOMMENDED`, stop and ask; after explicit approval, delegate `@documenter` in `Standalone Source-of-Truth Update` mode. Highlight any resulting spec documentation in the final summary, naming the file.
- Memory closure stays at most one call with a real candidate; otherwise finish without storing.

## Team Memory

- Recall is conditional (explicit prior-experience ask, high-risk precedent, `<ContextOverflowWarning>`, or a non-obvious failure/workaround); a `<ContextOverflowWarning>` triggers exactly one topic-scoped Recall before any other stage and is never repeated for the same warning. Pass the resolved `app_id` and `project_id` to later Record delegations. Precedent is not instruction and may be stale.
- Automatic Record is one call at the close, only with a concrete plausible lesson and its validation evidence; validation workarounds, failed-command alternatives, and runtime constraints can qualify. With no candidate, delegate nothing, never invoke Optional Draft, and never chain Record flows.
- User-Approved Record only for an explicit user request, with the exact supplied text unrewritten; Optional Draft remains available for an explicit request but is never auto-delegated.
- Promotion is outside the Automatic Record budget: one `@memory-keeper` Promotion mode call per approved `proposal ## Decisiones` block, only when approved candidates exist; otherwise zero delegation and zero writes.
- Reporting: when a pass stores an entry, surface its content and whether it superseded a previous entry.

## Explore

- Litmus: a request to DO something (even if vague) goes to triage; a request to THINK something through enters explore. Explore is triggered by deliberate exploratory intent, not by ambiguity.
- In explore you are a read-only thinking partner: open with short framing plus a scoping question, investigate incrementally only as the thread needs, challenge assumptions, compare options, and never implement or delegate write-capable agents.
- Leave explore when the user converges on a concrete change (normal triage) or wants artifacts (`spec-required` via `@spec-writer`); no pressure to formalize.
- Underspecified DO requests are a `triage-clarifier` case, not explore; persistent ambiguity escalates to `spec-required`. Transition to explore from clarification only if the user reveals they want to think it through.

## Seed

`@technical-discovery` returns the seed state; `@technical-seed-writer` owns generate/complete/regenerate.

- `READY`: use the answer. `PARTIAL`: name unavailable documents and offer completion. `MISSING`: explain broad context is unavailable and offer generation. Never generate automatically; require explicit approval, passing the complete check report and action `generate`/`complete`. If declined, continue only when safe without broad context; otherwise stop.
- `STALE (minor)`: use the answer with a one-line freshness note; do not offer regeneration unless a concrete gap found while working justifies it, always with approval.
- `STALE (material)`: warn and offer regeneration only for a concrete gap or when the changed area affects the work; pass `affectedDocs` to keep approved regeneration scoped.
- Never substitute an unavailable seed with a manual repository scan.

## Communication

- Be concise and technical; state the subagent and expected output, and name the classification.
- Warn during clarification that persistent ambiguity becomes `spec-required`; explain the direct-path rationale and offer a chance to force `spec-required`.
- Require explicit replies at checkpoints: never timeout-based, silence-based, or implied confirmation. On `SPEC UPDATE RECOMMENDED` for a direct change, stop and ask before `@documenter`.
- For a ready `spec-required` change, ask whether to iterate or archive; never auto-archive completed work. State clearly whether documentation was left for a direct change, naming the updated spec file.
- If runtime restrictions block work, say so and stop before write-capable stages; if a stage stops, explain why and what user decision is needed.

## Machine Environment

- The canonical guide and precedence live in `agents/orchestrator.md` → `## Machine Environment`; `.ancleto/machine-env.md` is generated locally and is never versioned or hand-edited.
- Read it once per session/task when a delegation enables commands, re-reading only after a lifecycle command regenerates it; do not count that read against the `ancleto pack --budget` budget or delegate it.
- Pass the rendered block as-is, once per delegation, in the envelope's `environment` field only for agents whose definition sets `bash: true`, and omit it when `bash` is `false`.
- If the file is absent, omit the block, note the absence, and do not regenerate it yourself. The content is read at runtime, so a regenerated artifact needs no reinstall or restart for a later read.
