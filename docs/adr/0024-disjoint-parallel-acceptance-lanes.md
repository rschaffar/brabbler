# 0024 — Disjoint coverage and bounded parallel acceptance lanes

> **Superseded.** This record is historical. Its still-valid rules are restated in [ADR 0025](0025-browser-and-deployment-acceptance.md#retained-rules-from-earlier-acceptance-records).

## Status

Accepted; shared-VM placement and lane resource profiles superseded by [ADR 0025](0025-browser-and-deployment-acceptance.md).

## Historical decision

Replace sequential browser scheduling with explicit disjoint scenario ownership and bounded, isolated lanes inside one NixOS guest, each with its own user, home, port and real Home Manager service. Remove duplicated helper chains without weakening substantive assertions, and guard omissions with a separately enumerated coverage contract and success-only runtime receipts.

## Current state

Per-lane users and services inside a shared guest are gone; browser groups now run in separate ordinary Nix sandboxes. Disjoint ownership, the independent coverage contract, success-only receipts and fail-closed evidence survive in ADR 0025.

The full original record is in Git history: `git show 2f63e05f:docs/adr/0024-disjoint-parallel-acceptance-lanes.md`.
