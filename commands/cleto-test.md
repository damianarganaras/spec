---
description: Plan, generate, heal or report coverage for test automation with the project's declared tool (Playwright when enabled)
---

Invoke the `cleto-test` skill with the Skill tool and follow it exactly; do not improvise steps.

**Input**: Optionally specify a phase (`plan`, `generate`, `heal`, `coverage`) and/or a change name after `/cleto-test` (e.g., `/cleto-test generate add-auth`). If omitted, infer from conversation context; if vague or ambiguous you MUST ask which phase and change to use.

Work Item grounding (when the request references a Work Item) is owned by `@context-resolver`.
