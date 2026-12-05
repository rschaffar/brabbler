# 0023 — Nix-native package and service acceptance

> **Superseded.** This record is historical. Its still-valid rules are restated in [ADR 0025](0025-browser-and-deployment-acceptance.md#retained-rules-from-earlier-acceptance-records).

## Status

Accepted; scheduling superseded by [ADR 0024](0024-disjoint-parallel-acceptance-lanes.md); VM placement superseded and remaining rules consolidated into [ADR 0025](0025-browser-and-deployment-acceptance.md).

## Historical decision

Use two Nix-owned testing levels on native Linux: sandboxed core/static/plugin checks, and complete browser/terminal acceptance of the actual production package inside one NixOS VM with real, pinned Home Manager integration. Keep cached and fresh results distinct, build production packages only in isolated Nix builders, and forbid development-server, in-place or npm-based acceptance.

## Current state

The single-VM browser placement and sequential scheduling are gone. Package, sandbox, Home Manager, input, credential, cached-versus-fresh and retention rules survive in ADR 0025.

The full original record is in Git history: `git show 2f63e05f:docs/adr/0023-nix-native-package-acceptance.md`.
