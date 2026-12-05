# 01 — Run core tests against a read-only source snapshot

Status: ready-for-agent

## Goal

Make the exported source tree read-only for core test execution, so the remaining
shared mutable resource between pooled test files disappears.

## Acceptance criteria

- [ ] Core execution cannot write into the source snapshot (permissions or mount,
      whichever fits the Nix sandbox); generated state stays in per-file private roots.
- [ ] Every test that wrote into the source tree is identified from an actual run
      and fixed to use its private root, without weakening assertions.
- [ ] Runner contract tests prove a write attempt fails visibly.
- [ ] Focused runner checks and a full `core` run pass.

## Notes

Depends on nothing. Required before tickets 03–04.

## Comments
