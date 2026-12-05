# ADR 0043: Explicit ignored-file disposal for integrated worktrees

> **Superseded.** The rules of this record now live, unchanged, in [ADR 0048](0048-cleanup-artifact-authority.md).

## Status

Accepted; consolidated into and superseded by [ADR 0048](0048-cleanup-artifact-authority.md).

## Historical decision

Add the opt-in `ignoredArtifactPolicy=all-in-integrated-worktree`, which lets cleanup permanently delete all safely supported ignored files only when removing a verified integrated linked feature worktree, without a second approval card.

The full original record is in Git history: `git show f002d8d9:docs/adr/0043-integrated-worktree-ignored-files.md`.
