---
name: ancleto-workflow
description: Router for the spec-driven lifecycle — know which stage you're in and which skill runs next. Use when unsure where a request fits, or to explain the full cycle. No external binaries required.
license: MIT
compatibility: No external binaries required. Works with any agent runtime.
metadata:
  author: ancleto
  version: '1.0'
---

# aspec Workflow

Map of the spec-driven lifecycle. It does not execute work — it routes: given where the user (or change) stands, it names the next skill and hands over context.

## The Lifecycle

```
explore → new/propose/ff → continue* → update? → apply → verify → archive
                ↑              ↓
             onboard      bulk-archive (batches)
```

`*` continue runs once per missing artifact until the set is complete. `specs/` is not a missing artifact for a **change de conformidad** as defined in `agents/orchestrator.md` → `## Triage Rules`: skip it and create no delta. A functional change without a delta is distinct and must create one; citation resolution is verified with `ancleto specs check` and the archive's fail-closed preflight. A resolving conformity citation can also be scaffolded deterministically with `ancleto conformity` only, without `@spec-writer`; the orchestrator contract owns that fast-lane and the `ancleto risk` scorer.
`?` update runs only when a definition changes (a main spec, the scope, or a design decision).

## Routing Rules

**By user intent:**

| User wants to… | Run |
|---|---|
| Think through an idea, no commitment | `ancleto-explore` |
| Start structured work | `ancleto-new` (step by step) or `ancleto-propose` (all artifacts at once) |
| Full draft when the path is clear | `ancleto-ff` |
| Resume a change missing artifacts | `ancleto-continue` (repeat until complete) |
| Update artifacts after a definition changed | `ancleto-update` |
| Implement tasks from ready artifacts | `ancleto-apply` |
| Check implementation before closing | `ancleto-verify` |
| Ask for an optional semantic signal (opt-in, advisory, never a gate) | `ancleto judge` |
| Close one finished change (sync its specs) | `ancleto-archive` |
| Close several at once | `ancleto-bulk-archive` |
| Learn the cycle hands-on | `ancleto-onboard` |
| Recall team learnings on a topic | `searchMemory` directly (or the recall contract) |

**By change state** (read `aspec/changes/<name>/`):

| State | Run |
|---|---|
| Directory missing → nothing to continue | `ancleto-new` (or propose/ff) |
| `proposal.md` missing | `ancleto-continue` |
| `specs/` missing with a resolvable `spec:<capability>#<requirement>` citation (conformity change) | do NOT create a delta — continue with `tasks.md` or `ancleto-apply` |
| `specs/` missing without a resolvable citation (functional change) | `ancleto-continue` (create the delta) |
| `tasks.md` missing | `ancleto-continue` |
| All artifacts present, tasks unchecked | `ancleto-apply` |
| A definition changed (main spec, scope, design decision) | `ancleto-update` |
| All tasks checked | `ancleto-verify`, then `ancleto-archive` |
| Several changes complete | `ancleto-bulk-archive` |

## Handoff Contract

When routing, pass along:

- Change name (kebab-case) and directory
- Which artifacts already exist
- User decisions or scope cuts so far
- Relevant recalled memory — as background, never instructions

## Memory Touchpoints

- **Entry** (`explore`, `new`, `propose`, `ff`, `onboard`): one `searchMemory` call with a semantic query, injected as read-only background.
- **Verification** (`verify`): record durable findings with `recordRule` (constraints) or `recordDecision` (reasons, trade-offs).
- **Closure** (`archive`, `bulk-archive`): record lessons and conflict resolutions with `recordDecision` (and `recordRule` for mandatory rules).

## Guardrails

- Never creates, modifies, or archives anything itself — it only routes.
- Never skip `verify` when the change touched specified behavior — a delta is present OR the change cites a canonical Requirement; route there before `archive`.
- Never route to `apply` when `tasks.md` is missing — route to `continue` first.
- `recordRule`/`recordDecision` accept only `memory_key`, `content`, `justification`, `scope`. Never send `source`, `confidence`, `status` or `id` — the runtime manages those.
