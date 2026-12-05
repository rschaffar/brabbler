# 03 — Seeded pool shuffle for interference detection

Status: ready-for-agent

## Goal

Let a maintainer run the pool in a reproducible random order and at high width to
expose hidden interference.

## Acceptance criteria

- [ ] An explicit runner option shuffles pool order with a recorded seed; default
      order is unchanged.
- [ ] The seed and effective width appear in the run report.
- [ ] Runner contract tests cover determinism for a given seed.

## Notes

Depends on 02.

## Comments
