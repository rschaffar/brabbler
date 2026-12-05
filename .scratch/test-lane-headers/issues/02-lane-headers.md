# 02 — Read lane headers and remove the central manifest

Status: ready-for-agent

## Goal

Replace `nix/test-lanes.json` with per-file headers, behavior-preserving.

## Acceptance criteria

- [ ] `planFiles` (or its replacement) reads `// test-lane: exclusive — <reason>`
      from each test's leading comment block; no header means pool.
- [ ] Malformed, duplicate or reason-less headers fail planning with the file path.
- [ ] Conversion script output: every current E file and hold carries an exclusive
      header with a one-line reason; F/N files carry none. A check proves the
      planned exclusive set is identical before and after.
- [ ] `estimatedMs` decision recorded (keep as optional header, derive, or drop),
      with a measured tail-time comparison if dropped.
- [ ] `expectedCases` support removed with its tests.
- [ ] `nix/test-lanes.json` deleted; `nix/sources.nix` and `nix/test-design.mjs`
      updated; runner and design tests pass.
- [ ] Focused checks plus a full `core` run pass.

## Notes

Depends on the audit-JSON removal landing first. Independent of ticket 01.

## Comments
