# 0013 — Live Git settings without persistent tasks

> **Superseded.** This record describes a removed design and does not define current behavior.

## Status

Accepted 2026-10-04; superseded by [ADR 0014](0014-remove-managed-git-workflow.md) before its implementation phase completed.

## Historical decision

New Git invocations resolve live Global → canonical Project → Chat × Project settings instead of settings captured into persistent tasks. Captured task choices, task Apply/adoption, duplicate early preferences and automatic worktree/chat continuation were retired. Saving settings affects later invocations only and never starts Git or retries an operation.

## Current state

The managed Workflow was removed instead of completing this migration (ADR 0014). The optional Git plugin resolves live settings in its own way ([ADR 0016](0016-session-git-policy.md)).

The full original record, including its rationale and implementation history, is in Git history:
`git show 2f63e05f:docs/adr/0013-live-git-settings.md`.
