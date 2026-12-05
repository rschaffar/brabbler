# 0020 — Per-invocation test workspaces and shared Nix dependencies

> **Superseded.** This record is historical. Its still-valid rules are restated in [ADR 0025](0025-browser-and-deployment-acceptance.md#retained-rules-from-earlier-acceptance-records).

## Status

Accepted; runner and environment mechanisms superseded by [ADR 0023](0023-nix-native-package-acceptance.md); remaining guarantees consolidated into [ADR 0025](0025-browser-and-deployment-acceptance.md).

## Historical decision

Isolate each automated acceptance invocation, not merely each Git worktree, by running from a separate verified, filtered source snapshot. Share Nix-owned dependency outputs instead of copying about one GiB of dependencies per run, and let each run owner remove only its own bulk after observed settlement.

## Current state

The development-server dependency copies, `test` shell and non-Linux `--in-place` acceptance are gone. Snapshot isolation, paused writers during export and bounded own-run retention survive in ADR 0025.

The full original record is in Git history: `git show 2f63e05f:docs/adr/0020-per-invocation-test-workspaces.md`.
