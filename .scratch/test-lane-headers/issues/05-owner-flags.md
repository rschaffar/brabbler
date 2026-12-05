# 05 — Optional: move test-design owner lists into header flags

Status: needs-triage

## Goal

Replace `MIGRATED_OWNERS` and `BEHAVIORAL_OWNERS` in `nix/test-design.mjs` with
header flags in the owning files, removing the second central per-file list.

## Acceptance criteria

- [ ] Flags use the same header style as lane headers and are validated.
- [ ] The set of files checked by each rule is identical before and after.
- [ ] Design tests pass.

## Notes

Optional; decide after 02 whether the header style works well.

## Comments
