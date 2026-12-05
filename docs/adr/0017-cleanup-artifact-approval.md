# ADR 0017: One-time cleanup artifact approval and reusable file/directory allowlist

> **Superseded.** The rules of this record now live, unchanged, in [ADR 0048](0048-cleanup-artifact-authority.md).

## Status

Accepted 2026-10-08; revised by 0018, 0019 and 0043; consolidated into and superseded by [ADR 0048](0048-cleanup-artifact-authority.md).

## Historical decision

Accept literal top-level files or directories as cleanup artifacts. Propose ignored artifacts server-side, require one live approval for any artifact absent from a user-owned, agent-unwritable exact allowlist even under Allow, freeze proposed paths before approval and revalidate between effects.

The full original record is in Git history: `git show f002d8d9:docs/adr/0017-cleanup-artifact-approval.md`.
