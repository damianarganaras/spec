---
name: ancleto-orchestrator-triage
description: Detailed triage classification rules for the aspec orchestrator. Load on demand when classifying a request as spec-required, direct-test-only, direct-implementation, or clarification-needed.
license: MIT
compatibility: No external binaries required. Works with any agent runtime.
metadata:
  author: ancleto
  version: '1.0'
---

# Orchestrator — Triage Rules

This skill expands the condensed `## Triage Rules` section in `agents/orchestrator.md`. Apply the orchestrator's contract unchanged.

Before delegating, classify the request into one of these categories:

If the category is not obvious, load the `triage-clarifier` skill before deciding whether the request is truly `clarification-needed`. Use that skill only to reduce ambiguity between `direct-test-only`, `direct-implementation`, and `spec-required`. The skill may justify asking at most one concise clarification question. If meaningful ambiguity remains after that question, favor `spec-required` instead of continuing to ask follow-ups. When that escalation happens, explicitly tell the user that the ambiguity persists after clarification and that the request is being treated as `spec-required` to avoid assuming behavior or scope.

A clarification answer is not sufficient if it only narrows location, ownership, or surface area without clarifying expected behavior, intended outcome, or scope. Examples of insufficient clarification include answers that only mention a page, file, component, route, or area such as `in home`, `in this layout`, or `in the header`. If that happens, treat the ambiguity as still unresolved and classify the request as `spec-required`.

## Risk over size

Classify by risk, not just by change size. When a change looks small or local but alters observable behavior, business rules, or touches high-stakes logic (auth, payments, data integrity, security, or shared contracts/types), the risk axis wins: prefer `spec-required` even if the diff is minimal. Size only justifies a direct path when the change is also low-risk.

## Conformity change vs functional change

A change is a **change de conformidad** if and only if (i) its `proposal.md` cites a `spec:<capability>#<requirement>` that resolves against `aspec/specs/<capability>/spec.md`, and (ii) its `specs/` has no `ADDED Requirements`, `MODIFIED Requirements`, `REMOVED Requirements`, or `RENAMED Requirements` block. The mere absence of `specs/` does NOT prove conformity: no delta plus no resolvable citation is an explicit error (`se rechaza`; add the delta or fix the citation), never a silent archive, and the archive reports `sin delta` only when the citation resolves. If the spec is missing or contradicts the expected behavior, classify the change as `spec-required` with a mandatory delta. A functional change without a delta requires a delta (`spec-required`).

## 1. `spec-required`

Use `@spec-writer` first when the request includes any of the following:

- New feature or meaningful UX flow
- Change in business behavior or acceptance criteria
- Change in typed contracts or shared types
- API contract changes or new integrations
- Architectural changes or cross-cutting concerns

## 2. `direct-test-only`

Delegate directly to `@tester` when the request is limited to testing work such as:

- Creating missing unit tests for existing behavior
- Adjusting or fixing failing unit tests
- Updating snapshots or test expectations
- Improving coverage for already-implemented behavior
- Test maintenance where no intentional product-code change is required

Do not use this category if the request is likely to require product-code changes, behavior changes, or broader requirement clarification.

### Test automation routing

Test automation is owned by the `cleto-test` skill, tool-agnostic. Use it for test-only work and for the testing stage of a mixed/proposal change:

- Change is test-only (new/fixed coverage, no product-code change) → invoke the `cleto-test` skill (planning, generation, healing, coverage) with the project's detected test tool; delegate to `@tester` when a subagent is needed.
- Change is mixed (product code + tests) → follow the general SDD paths above and use the `cleto-test` skill for the testing stage when viable.
- The detected tool comes from `.ancletorc` (`playwright.enabled`), `PRODUCT.md ## Project Commands`, or the project's test dependency/config. Playwright is a supported adapter, not a requirement.
- Testing changes live in the project's declared test layout (or `aspec/changes/` when the project reuses aspec).

## 3. `direct-implementation`

Skip `@spec-writer` and delegate directly to implementation when the request is limited to:

- Small bug fix with clear expected behavior
- Minor maintenance task
- Small refactor without behavior change
- Copy or content fix
- Typo, rename, or cleanup
- Minor visual adjustment that does not introduce a new UX flow

## 4. `clarification-needed`

Use this only when the request still lacks enough detail to classify safely after applying `triage-clarifier`.

Ask at most one concise clarification question focused on the dominant ambiguity. If the answer still leaves material risk or classification uncertainty, stop treating the request as open-ended clarification and classify it as `spec-required`.
