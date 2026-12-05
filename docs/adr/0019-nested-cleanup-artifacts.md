# ADR 0019: Exact nested generated-artifact cleanup

> **Superseded.** The rules of this record now live, unchanged, in [ADR 0048](0048-cleanup-artifact-authority.md).

## Status

Accepted; revised by 0043; consolidated into and superseded by [ADR 0048](0048-cleanup-artifact-authority.md).

## Historical decision

Extend exact artifact paths below the top level with strict literal-component validation, never promoting nested ignored children to tracked parents. Delete nested paths through held no-follow ancestor directory handles, refusing nested cleanup where that capability is unavailable.

The full original record is in Git history: `git show f002d8d9:docs/adr/0019-nested-cleanup-artifacts.md`.
