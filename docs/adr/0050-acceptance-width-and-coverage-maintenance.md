# ADR 0050: Automatic acceptance widths and lighter coverage maintenance

- Status: Accepted.
- Supersedes: [ADR 0035](0035-twelve-core-acceptance-experiment.md), and the
  width rules of [ADR 0032](0032-opt-in-acceptance-widths-and-reviewed-test-batches.md)
  (opt-in browser widths through eight and the recommended four/four profile).
  ADR 0032's reviewed core batches remain in force.
- Revises: [ADR 0034](0034-behavioral-test-ownership-and-feedback.md)'s retention
  of the immutable lane audit snapshot.

## Context

- **Widths.** The recommended full-acceptance invocation had become
  `all --workers 4 --jobs 12`, sized for one 32-CPU host, while bare `all` used two
  core workers and the Acceptance template used four/four. Contributors had to know
  which flags to pass and when to fall back. Admission already measured effective
  CPU/memory, so the flags mostly restated what the runner could compute. An opt-in
  eight-sandbox browser profile was never measured and its plan stayed open.
- **Coverage maintenance.** `lib/e2e-coverage.test.mjs` asserted the browser
  suite's source text and helper order with regular expressions and kept growing
  lists of retired scenario IDs. Every browser change had to edit it, and the
  retired-ID lists duplicated what the exact expected scenario set already rejects.
  A committed "immutable" lane audit JSON carried its own guard test, although Git
  history already preserves it.

## Decision

### Widths

- Bare `nix run .#test -- all` is the normal fresh full acceptance invocation.
- Browser sandboxes are capped at **four**; without `--workers` the widest admitted
  width up to four is used.
- Without `--jobs`, the runner tries core widths **12, 8, 4, 2** in order and uses
  the first whose combined estimate (both core builders, browser sandboxes and
  host headroom) still lets core overlap the browser and deployment levels. If none
  fits, the levels run serially with four core workers.
- Explicit `--workers 1..4` and `--jobs 1..32` remain for concrete resource or
  concurrency reasons. `selection.json` records whether the core width was
  automatic (`auto-overlap`, `auto-serial`) or `explicit`.
- The Acceptance editor template keeps its explicit four/four profile so its
  declared CPU/memory budget stays accurate.

### Coverage maintenance

- The browser coverage contract keeps the independently written scenario/input
  inventory, the selector bijection and the runtime success-only receipt checks
  (exact expected order, no omissions, duplicates, unowned IDs or retries).
- Source-text and helper-order assertions over e2e scripts are removed. Scenario
  order is enforced at runtime by the receipts; the order of helpers inside one
  scenario is owned by the scenario body and review, not by a text matcher.
- Per-ID retired-scenario lists are not kept. The exact expected set already
  rejects any retired ID before its callback runs.
- The 2026-10-22 lane audit snapshot and its guard test are removed from the tree;
  Git history retains them.

## Consequences

- One command works on any admitted host; smaller machines get a serial or
  narrower run instead of a refusal or a manual fallback decision.
- The eight-sandbox experiment is retired without measurement; core builds still
  use up to twelve Nix cores per build when wider core selections are admitted.
- Admission remains an estimate, not a reservation. Coordinating other heavy
  workloads is still the operator's job, and deadlines never change with width.
  The browser level re-checks its sandbox budget against live resources when it
  starts; on a host just above an overlap threshold, competing load can still make
  that check refuse, exactly as with explicit wide flags before.
- A browser-suite refactor no longer has to keep source text matching a regular
  expression. The cost is that helper order inside a scenario is no longer checked
  mechanically; a reordered prerequisite must be caught by the scenario's own
  assertions or by review.
