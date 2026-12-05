# 0010 — An integrated, permission-aware Git workflow

> **Superseded.** This record describes a removed design and does not define current behavior.

## Status

Accepted; partially superseded by ADRs 0011–0013; fully superseded by [ADR 0014](0014-remove-managed-git-workflow.md).

## Historical decision

Unify the fragmented managed Git features into one Workflow: a single Global → Project → Session settings hierarchy and editor, a durable action history outside model context, a bounded coordinator for start/finish stages, explicit standing permissions with optional end-to-end automation, and durable chat cards without patch-sized model context. Exact-state validation, explicit checkout identity, recovery and the remote boundary were kept.

## Current state

The task/session binding was rejected in ADR 0011, and the whole managed Workflow was removed (ADR 0014). Durable operation receipts and settings outside the transcript reappear, in a different form, in the optional Git plugin ([ADR 0016](0016-session-git-policy.md)).

The full original record, including its rationale and implementation history, is in Git history:
`git show 2f63e05f:docs/adr/0010-integrated-git-workflow.md`.
