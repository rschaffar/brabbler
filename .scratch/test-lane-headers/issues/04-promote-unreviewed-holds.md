# 04 — Remove exclusive headers that only mean "not reviewed"

Status: ready-for-agent

## Goal

Move former holds into the pool when nothing concrete justifies exclusivity.

## Acceptance criteria

- [ ] Each exclusive header is classified as concrete shared resource (keep) or
      unreviewed-only (candidate).
- [ ] Candidates pass at least three shuffled runs with different seeds at the
      widest admitted width, on a read-only source snapshot.
- [ ] A file that fails only under shuffle/width keeps its header with the observed
      reason; no retries or deadline increases are added.
- [ ] Results (seeds, widths, failures) are recorded under Comments.

## Notes

Depends on 01, 02 and 03.

## Comments
