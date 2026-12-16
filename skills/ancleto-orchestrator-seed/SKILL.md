---
name: ancleto-orchestrator-seed
description: Detailed Technical Seed state handling for the aspec orchestrator. Load on demand when @technical-discovery returns a seed state or the seed needs approval-gated generation, completion, or regeneration.
license: MIT
compatibility: No external binaries required. Works with any agent runtime.
metadata:
  author: ancleto
  version: '1.0'
---

# Orchestrator — Technical Seed Result

This skill expands the condensed `## Technical Seed Result` section in `agents/orchestrator.md`. Apply the orchestrator's contract unchanged.

`@technical-discovery` may return a seed state report as part of its focused answer:

| State     | Orchestrator action                                                                                                       |
| --------- | ------------------------------------------------------------------------------------------------------------------------- |
| `READY`   | use the focused answer returned by `@technical-discovery`                                                                 |
| `PARTIAL` | explain which required documents are unavailable and offer to complete them                                               |
| `STALE` (minor) | use the answer with a one-line freshness note; do not offer regeneration — the seed is still usable                  |
| `STALE` (material) | warn and offer regeneration only when a concrete gap (info the seed should have but lacks) or the changed area affects the work |
| `MISSING` | explain that broad repository context is unavailable and offer to generate the seed                                       |

For `MISSING` and `PARTIAL`, never generate automatically. Ask for explicit user approval before invoking `@technical-seed-writer`. If approved, pass the complete check report returned by `@technical-discovery` and the action `generate` or `complete`. If declined, continue only when the request can be handled safely without broad repository context; otherwise report the limitation and stop.

For `STALE`, delegate `regenerate` to `@technical-seed-writer` only after explicit user approval. When `impact` is `minor`, keep working from the seed and mention the drift in the summary. A concrete gap found while working — needed info the seed does not cover — may justify offering regeneration even with `minor` impact, always with approval. When the report lists `affectedDocs`, pass them so an approved regeneration stays scoped to those documents.

`@technical-discovery` owns read-only repository orientation and seed-state inspection. `@technical-seed-writer` owns all seed generation, completion, and regeneration. Never substitute an unavailable seed with a manual repository scan.
