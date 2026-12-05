# Opt-in acceptance widths and reviewed core batches

- Status: Revised. The width rules below (recommended four/four profile and opt-in
  browser widths through eight) are superseded by
  [ADR 0050](0050-acceptance-width-and-coverage-maintenance.md); the reviewed core
  batches remain in force. The audit snapshot named under Ownership was later
  removed from the tree (ADR 0050).

## Decision

Preserve ADR 0025's three mandatory levels, immutable package/source boundaries,
ordinary Nix browser sandboxes, genuine deployment VM, exact coverage, original
deadlines and failure/settlement checks. Supersede only its four-sandbox maximum
for explicitly requested experimental browser widths.

- Keep the recommended full-acceptance profile at four core workers/four browser
  sandboxes, the automatic browser ceiling at four, and existing bare-CLI defaults.
- Admit explicit browser widths through eight. Wider profiles are opt-in scaling
  experiments, not a new default or a claim of measured eight-wide reliability.
  Preserve per-group CPU/memory admission and whole-group isolated sandboxes.
- Match explicitly widened fresh core selections with up to eight actual Nix
  cores per build, retaining the original builder allocation as a worker cap.
  Combined admission accounts for both realization peaks and worker memory;
  insufficient headroom still refuses a selection or serializes levels as before.
  An overlapping benchmark must not silently reinterpret serialization as overlap.
- Continue using the existing F/N pool and E barrier. Promote a default-E file
  only after reviewing its actual fixture/helper effects; a separate process
  isolates globals, not the shared writable source tree or unscoped host effects.
  Preserve serial cases within each file. Missing/uncertain review remains E.
- Retain hash-bound audit evidence and file-specific reasons. Saved review data,
  successful checks and resource estimates are not new execution/Git authority,
  reservations, or proof of future changed test code.

## Evidence and limits

New unreviewed files continue to default E. Scheduling classification never weakens
substantive test bodies or assertions. Instrumented overlap checks are bounded
diagnostic evidence, not certification of arbitrary host effects or escaped
descendants; Nix remains the outer containment owner. No full eight-wide pass,
repeated causal speedup, cold-cache, ARM or CI result is claimed. The completed audit
plan retains the measured observations.

## Ownership

[Testing](../testing.md) owns current invocation, admission and measured results.
[Browser acceptance](../../e2e/README.md) owns group/fixture isolation.
The [completed audit plan](../plans/archived/2026-10-22_default-exclusive-audit-plan.md)
and `nix/test-lanes-audit-2026-10-22.json` retain the source-bound review evidence.
The global Git lifecycle still owns exact integration and separate cleanup;
experimental profiles do not change any operation permission or remote boundary.
