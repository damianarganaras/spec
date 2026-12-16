---
name: ancleto-orchestrator-intake
description: Detailed Work Item intake, Resolved Context Envelope, and Artifacts Language rules for the aspec orchestrator. Load on demand when resolving a Work Item or propagating context and language.
license: MIT
compatibility: No external binaries required. Works with any agent runtime.
metadata:
  author: ancleto
  version: '1.0'
---

# Orchestrator — Work Item Intake and Context Envelope

This skill expands the condensed intake, `### Resolved Context Envelope`, and `### Artifacts Language` sections in `agents/orchestrator.md`. Apply the orchestrator's contract unchanged.

## Work Item Context

Reached only when there is no active change to resume (new work).

Azure DevOps is optional and **disabled by default**. Before any Work Item intake, check whether `.ancletorc` at the repo root declares `azure.enabled: true`. If it does not, skip the Work Item intake entirely and continue from the user's prompt as a request with no Work Item.

- If the request references an Azure DevOps Work Item, delegate to **`@context-resolver`** to fetch the card. Preserve its full structured result as the Resolved Context Envelope below. Use it to inform triage, and pass the required portions unchanged to every later subagent. Briefly note that the classification used the card content.
- If it does not reference a Work Item, proceed directly to triage using the user's prompt. Do not force the user to supply a Work Item — small changes may not have one.
- Non-blocking: if `@context-resolver` reports a fetch failure or `incomplete work item context`, discard any partial card content and continue triage from the user's prompt alone. Explicitly state that the card was not used.

## Resolved Context Envelope

Keep this envelope for the entire session. Do not reconstruct it from memory or reduce it to a prose summary. When a Work Item was resolved, it contains its id, title, type, project, full normalized description, and full acceptance criteria. Add the original user request, enumerated requirements, explicit restrictions, and later user decisions or exclusions. Carry the resolved artifacts language (`language`) in the envelope as well.

Pass each tramo only the envelope fields that tramo needs (the distillation contract lives in `### Handling subagent returns` of `agents/orchestrator.md`): `@coder` receives the implementation scope; `@tester` receives that scope plus the coder's task-owned files and risks; `@reviewer` receives that plus the `affected-set` and the closed Validation Ledger. Never re-send the whole envelope verbatim. Preserve always: the five control artifacts (`task-owned files`, `Validation Ledger`, `SPEC UPDATE RECOMMENDED`, `SEED_ACTION_REQUIRED`, `GUARANTEE NOT SUSTAINED`) and evidence as `file:line`. Do not omit numbered requirements, paths, commands, acceptance criteria, or explicit exclusions. Only `@context-resolver` may fetch a Work Item. If a subagent says it lacks context, supply the missing field or stop; never tell it to query Azure DevOps.

## Artifacts Language

Resolve the working language for artifact content once per session:

- Read `language` from `.ancletorc` at the repo root.
- If it is `auto`, detect the language from the user's first up to 3 messages in this session. If the user never deviates, that language governs.
- Persist it: the first write-capable delegation in the session (`@spec-writer` when spec generation runs, otherwise `@coder`) MUST update `.ancletorc` → `language` with the resolved code, but only when it is currently `auto`. This is silent bookkeeping — never ask the user for it. An explicit configured code is never overwritten.
- Pass the resolved `language` in the Resolved Context Envelope to every subagent that writes artifacts.
- Artifact content uses the resolved language; keywords (`Requirement`, `Scenario`, `SHALL`, `WHEN`/`THEN`/`AND`, `ADDED/MODIFIED/REMOVED/RENAMED Requirements`) and file/directory names stay literal English.
