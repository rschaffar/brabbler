# 0007 — Session-scoped Git workflow preferences and bounded local Git review

> **Superseded.** This record describes a removed design and does not define current behavior.

## Status

Accepted; revised by ADRs 0010–0013; superseded by [ADR 0014](0014-remove-managed-git-workflow.md).

## Historical decision

A self-contained managed Git workflow inside Pi Web: project-level Git policy defaults snapshotted into each new chat, a hidden extension that gave the agent workflow guidance, sidebar worktree creation from an explicit local base, guarded agent commits, read-only Git comparisons, explicitly authorized verification and separately approved local merges. A browser selection was never allowed to authorize an unseen integration, deletion or remote publication.

## Current state

The managed Workflow was removed (ADR 0014). The optional [Git Workflow plugin](../git-workflow-plugin.md) is a separate, later design.

The full original record, including its rationale and implementation history, is in Git history:
`git show 2f63e05f:docs/adr/0007-session-git-workflow.md`.
