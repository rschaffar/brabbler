# Spec: Test lane classification declared in each test file

Status: ready-for-agent

## Problem

Core test scheduling is driven by `nix/test-lanes.json`: one hand-written entry
(F, N or E plus a long prose reason) or "hold" per discovered `*.test.mjs` file.

- The runner treats F and N identically; only E (exclusive) changes scheduling
  (`nix/test-runner.mjs`, `schedule`).
- Reasons of 500–2,000 characters describe test internals far from the tests.
- Every added, renamed or deleted test must edit the central file; roughly one in
  three recent commits touched it, and it is a merge-conflict hot spot.
- About 76 holds and 18 reviewed E files run as serial barriers. Many holds can
  never close because their reason is "not reviewed yet", not a concrete shared
  resource.

ADRs 0032 and 0034 currently require this explicit per-file review with an
exclusive fallback for unknown files.

## Decision (agreed with the maintainer)

- **Two classes:** *pool* (default) and *exclusive*.
- A test file declares exclusivity itself, with a one-line header comment and a
  short concrete reason, for example
  `// test-lane: exclusive — binds a fixed loopback port`.
- No header means pool. The central `nix/test-lanes.json` is removed.
- Pooling by default is made safe by isolation, not by prose review: each file
  already runs in its own Node process with a private HOME, XDG, TMP and agent
  directory; the remaining shared hazard, the writable source snapshot, becomes
  read-only during core execution.
- Hidden interference is detected by deliberate shuffled and wide runs, not by
  up-front review.

## Requirements

1. Core execution runs against a read-only source snapshot. Tests that currently
   write into the source tree are fixed to use their private roots.
2. The runner reads lane headers from test files; the header must appear in the
   leading comment block, be unique, and carry a non-empty reason. Malformed
   headers fail planning with an actionable error.
3. The first conversion is behavior-preserving: every file that is E or a hold
   today gets an exclusive header with a one-line reason; every F/N file gets no
   header. The planned exclusive set before and after conversion is identical.
4. Duration estimates (`estimatedMs`, currently on about 230 entries) only order
   the pool. Decide during ticket 02 whether to keep them as an optional header,
   derive them otherwise, or drop them; measure the tail-time effect of dropping.
5. Unused manifest features (`expectedCases`, which no entry uses) are retired.
6. The runner gains a seeded shuffle option for pool order, used for interference
   detection. Normal acceptance order stays deterministic.
7. Exclusive headers whose only justification is "not yet reviewed" are removed
   once shuffled/wide detection runs pass; headers naming a concrete shared
   resource stay.
8. `nix/test-design.mjs` enforces header syntax. Its `MIGRATED_OWNERS` and
   `BEHAVIORAL_OWNERS` arrays may move to header flags in the same style
   (optional, ticket 05).
9. A new ADR (reserved number **0051**) records the decision and supersedes the
   per-file manifest rules of ADRs 0032 and 0034. `docs/testing.md`,
   `docs/test-writing.md` and `docs/test-ownership.md` are updated.

## Out of scope

- Browser/terminal and deployment acceptance scheduling.
- Changing test bodies, assertions or deadlines beyond what the read-only source
  snapshot requires.
- Acceptance width defaults (handled separately).

## Risks and stop conditions

- **Hidden interference after pooling.** Mitigation: read-only source, seeded
  shuffle and wide detection runs before removing exclusive headers. Stop and keep
  the header if a file fails only under shuffle/width.
- **Flaky detection.** A failure under shuffle is a finding to diagnose, not a
  reason to add retries or longer deadlines.
- **Tail time.** Dropping estimates may lengthen the pool tail; requirement 4
  decides with a measurement.
- Rollback is a revert of the runner change; no persistent data is involved.

## Dependencies

- The planned removal of the immutable audit JSON and its test (separate change)
  should land first, so this work does not have to keep that test working.

## Verification

Each ticket lists focused checks. The final candidate requires complete acceptance
as defined in `docs/testing.md` (runner/harness change), plus the recorded
shuffled/wide detection runs.
