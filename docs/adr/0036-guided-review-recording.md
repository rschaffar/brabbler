# 0036 — Guided review recording and explicit chat drafts

> **Superseded.** Replaced by [ADR 0041](0041-guided-reading-and-notebook-authoring.md), which retired notebook recording in favor of guided reading and native agent authoring.

## Status

Accepted; superseded by [ADR 0041](0041-guided-reading-and-notebook-authoring.md).

## Historical decision

Extend the guided notebook reader with a separately activated, single-reviewer record: forms, evidence and decisions stored in independently authorized native storage behind `/api/review-data`, frozen feedback batches and explicit chat drafts for handing a review back to an agent.

## Current state

Recording, forms, batch handoff and the review-data store are removed; `/api/review-data` answers with a retirement status. Saved user data was not deleted by the replacement decision.

The full original record is in Git history: `git show 2f63e05f:docs/adr/0036-guided-review-recording.md`.
