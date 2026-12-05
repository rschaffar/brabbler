# 0009 — Explicit same-repository worktree selection for agent Git tools

> **Superseded.** This record describes a removed design and does not define current behavior.

## Status

Accepted; superseded by [ADR 0014](0014-remove-managed-git-workflow.md).

## Historical decision

Add an optional `workspaceBranch` selector to the managed agent Git tools so a chat could commit or review in another registered linked worktree of the same repository, without moving the chat. The calling chat remained the identity and consent owner; arbitrary paths, detached checkouts and remote refs were refused.

## Current state

The tools that carried `workspaceBranch` were removed (ADR 0014). The optional Git plugin instead lets each invocation select an explicit `checkout` root, including in other repositories ([ADR 0015](0015-cross-repository-git-plugin-tools.md)).

The full original record, including its rationale and implementation history, is in Git history:
`git show 2f63e05f:docs/adr/0009-cross-worktree-agent-git-tools.md`.
