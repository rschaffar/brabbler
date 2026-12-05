# 0008 — Agent-triggered Git candidate review in the chat

> **Superseded.** This record describes a removed design and does not define current behavior.

## Status

Accepted; superseded by [ADR 0014](0014-remove-managed-git-workflow.md).

## Historical decision

Replace permanent Git rows above the composer with on-demand top-bar controls and a hidden `git_workflow` agent tool. The tool showed typed in-chat cards for read-only comparisons, human-approved commits, explicitly authorized verification and separately approved exact local merges. A comparison acknowledgement or a saved preference was never treated as merge approval.

## Current state

The `git_workflow` tool and its cards were removed with the managed Workflow (ADR 0014). Exact-state approval cards survive as a principle in the optional [Git Workflow plugin](../git-workflow-plugin.md).

The full original record, including its rationale and implementation history, is in Git history:
`git show 2f63e05f:docs/adr/0008-agent-triggered-git-review.md`.
