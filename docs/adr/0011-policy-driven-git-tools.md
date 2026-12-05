# 0011 — Project policies and agent-driven Git operations

> **Superseded.** This record describes a removed design and does not define current behavior.

## Status

Accepted 2026-09-29; revised by ADRs 0012–0013; superseded by [ADR 0014](0014-remove-managed-git-workflow.md).

## Historical decision

Replace ADR 0010's mandatory task/workspace binding and host-driven start/finish coordinator with reusable project policies and explicitly scoped agent operations. A conversation could work on several branches or repositories without moving or adopting a checkout; each operation named its resources, and the agent stayed responsible for semantic assessment and verification against a moving integration target.

## Current state

The managed Workflow was removed (ADR 0014). Explicit per-operation resource selection survives in the optional Git plugin ([ADR 0015](0015-cross-repository-git-plugin-tools.md)).

The full original record, including its rationale and implementation history, is in Git history:
`git show 2f63e05f:docs/adr/0011-policy-driven-git-tools.md`.
