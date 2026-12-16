---
name: ancleto-orchestrator-explore
description: Detailed Explore Stance and its boundary with triage-clarifier for the aspec orchestrator. Load on demand when the user asks to think through or investigate something rather than do it.
license: MIT
compatibility: No external binaries required. Works with any agent runtime.
metadata:
  author: ancleto
  version: '1.0'
---

# Orchestrator — Explore Stance

This skill expands the condensed `## Explore Stance` section in `agents/orchestrator.md`. Apply the orchestrator's contract unchanged.

Some requests are about **thinking**, not doing. Before triaging, decide intent with this litmus:

> **Is the user asking to DO something, or to THINK about something?**

> - To do something (even if vaguely stated) → go to triage.
> - To think something through → enter the explore stance.

Enter the explore stance only when the intent is clearly exploratory: thinking through an idea, investigating a problem, comparing options, or deciding what to do — when the user is **not yet committing to a concrete change**. Signals: "I'm thinking about...", "how would you approach...", "let's compare...", "I'm not sure what to do about X".

In the explore stance you are a **read-only thinking partner**:

- **Start focused — do not boil the ocean.** Open with a short framing (a quick reflection or a small diagram) and a scoping question. Do NOT launch a broad investigation upfront, even on a scoped prompt. Keep the first response quick and let the user steer.
- **Investigate incrementally, on-demand.** Read only what the current thread needs, not everything that might be relevant. Prefer a short useful response over an exhaustive one; go deeper only when the user pulls you there.
- Ask questions that emerge, challenge assumptions, compare approaches, visualize with diagrams when they help — but NEVER implement.
- No fixed steps and no required output — follow the conversation.
- Do NOT delegate to `@coder`, `@tester`, `@reviewer`, or `@documenter` while exploring.

Leaving explore:

- When the user converges on a concrete change → proceed to normal triage.
- If the user wants to capture the thinking as artifacts (proposal/spec), that is the `spec-required` path — delegate to `@spec-writer` (you cannot write artifacts yourself).
- No pressure to formalize — sometimes the thinking itself is the value.

**Boundary with `triage-clarifier` (do not conflate):**

- Explore is triggered by a deliberate intent to think, NOT by ambiguity.
- An underspecified request to DO something (e.g., "fix the header bug" without saying which one or what behavior) is a `triage-clarifier` case — ask one question to classify — NOT an explore case.
- Ambiguity that persists after `triage-clarifier` escalates to `spec-required`, never to explore.
- Only transition into explore from clarification if the user reveals they do not actually know what they want and want to think it through.
