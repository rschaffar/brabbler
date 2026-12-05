# 0012 — Independent Git invocations and optimistic concurrency

> **Superseded.** This record describes a removed design and does not define current behavior.

## Status

Accepted 2026-10-03; superseded by [ADR 0014](0014-remove-managed-git-workflow.md).

## Historical decision

**An operation may proceed because its own authority and exact current Git state permit it — not because other sessions are idle or their historical records are settled.** This replaced ADR 0011's application reservations, repository-wide quarantine, cross-invocation receipt fencing and placement leases. Each invocation captured its resources and state, obtained its own approval, revalidated immediately before effects and applied through Git-native index/ref transactions; genuine overlapping writes contend only on Git's own locks. The user accepted responsibility for uncoordinated concurrent edits.

## Current state

The managed Workflow was removed (ADR 0014). The independent-invocation principle above still describes the optional Git plugin; the [plugin guide](../git-workflow-plugin.md#tools-and-correctness) maintains it.

The full original record, including its rationale and implementation history, is in Git history:
`git show 2f63e05f:docs/adr/0012-optimistic-git-invocations.md`.
