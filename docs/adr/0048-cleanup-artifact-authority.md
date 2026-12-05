# ADR 0048: Cleanup artifact authority

- Status: Accepted. Consolidates ADRs [0017](0017-cleanup-artifact-approval.md),
  [0019](0019-nested-cleanup-artifacts.md) and
  [0043](0043-integrated-worktree-ignored-files.md) into one record without
  changing behavior; those records are superseded by this one.
- Revises: [ADR 0016](0016-session-git-policy.md)'s setting-only generated-root authority.
- Related: [ADR 0018](0018-size-independent-git-reviews.md) removed arbitrary
  inventory root-count and scan-size ceilings; validation is unchanged.
- Current mechanics: [Git plugin guide](../git-workflow-plugin.md#bounded-cleanup).

## Context

Ordinary development leaves ignored directories, generated regular files and
nested caches (for example `.codegraph`, `next-env.d.ts` or
`src/module/__pycache__`) in feature worktrees. The original `git_cleanup` only
accepted top-level directories already named in user settings. Observed cleanups
stopped at such artifacts before presenting an approval, and some could not be
authorized even by editing settings. Integrated feature worktrees also accumulate
unpredictable ignored outputs that users cannot enumerate in advance. Integration
preserves committed history, not ignored or uncommitted working files, so deleting
them needs explicit user authority rather than an interpretation of merge approval.

## Decision

### Three sources of artifact authority

1. **Reusable exact-path allowlist.** The version-1 `approvedArtifactRoots` setting
   lists literal worktree-relative files or directories. It is user-owned, has no
   default paths or globs, and agents cannot write it. Matching is exact
   selected-root matching, never permission inherited from a parent.
2. **One-time approval.** If any proposed artifact is absent from the effective
   allowlist, the exact cleanup requires one live browser approval, even when
   `cleanupFeature` is Allow. Ask needs only that same single card. Approve covers
   the captured artifacts, worktree and branch together and never writes settings.
   Deny, Keep choices and stronger repository requirements remain authoritative.
3. **Opt-in ignored-file policy.** The saved `ignoredArtifactPolicy` setting has the
   conservative default `exact-paths` and the explicit opt-in
   `all-in-integrated-worktree`. It uses the global → project → own-session
   hierarchy, stays separate from workflow choices, presets and `cleanupFeature`,
   and agents cannot change it for themselves. Existing settings are not migrated
   to broader authority. The allowlist and one-time approval remain available
   without this opt-in.

`artifactRoots` and the version-1 settings stay compatible: existing allowlist
entries keep their meaning, and none of these sources changes the receipt schema.

The opt-in permits permanent deletion of all safely supported ignored files and
directories **only** when `git_cleanup` removes a verified integrated linked feature
worktree, regardless of who created it. Settings help and execution cards warn that
ignored local configuration and data may be lost and that no recovery copy is made.
Operation Ask still asks; Deny and cleanup Keep choices remain authoritative. Merge
approval grants no cleanup authority or scheduling. Artifact-only cleanup, strict
`removeWorktree` and browser manual discard do not inherit the opt-in. Artifact-only
cleanup and manual discard keep exact-path authority and live confirmation,
including manual confirmation under browser Allow; strict `removeWorktree` still
refuses ignored content.

### Proposal and discovery

`artifactRoots` and `approvedArtifactRoots` accept exact slash-delimited
worktree-relative files or directories at any depth. Validate every literal
component; reject absolute, traversal, backslash and empty-component paths,
Git-metadata aliases, duplicate/aliased/overlapping explicit roots and unsafe
filesystem resources. Enumerate exact spellings and require physical directory
ancestors. Selected roots must not contain or alias tracked source; sharing an exact
tracked parent does not authorize that parent or its siblings.

Worktree removal proposes ignored artifacts server-side, including when
`artifactRoots` is empty; explicit arguments may add generated paths. Discovery is
not a statement that ignored data is disposable. Preserve Git's exact ignored paths
without promoting children to source parents. If Git reports a wholly ignored
directory containing an explicit child, show and inventory that exact ignored parent
once in the live approval, while still validating the original child's existence,
spelling and regular type. Under the opt-in, Git's fresh ignored-path enumeration,
not agent arguments or a familiar filename, determines which exact roots receive
standing permission.

### Execution and revalidation

Freeze proposed paths and their inventory before approval, and revalidate remaining
contents and identities between effects. Never discover additional paths during
execution; effect-stage enumeration may recheck ignored membership but cannot add
targets or redefine structural parents. Unselected unignored untracked paths block,
and under the opt-in they block whole-worktree removal even when listed as artifact
roots or allowlisted. Tracked changes always block removal. Relevant-setting changes
invalidate waiting or undispatched cleanup.

Nested deletion holds captured ancestor identities with Linux no-follow directory
opens and `/proc/self/fd` paths through the destructive call, so a substituted
ancestor symlink cannot redirect deletion. Where those capabilities are unavailable, refuse nested cleanup before
approval; never fall back to path traversal. Top-level cleanup remains supported.

Inventory ownership follows exact selected subtrees. Structural ancestors are frozen
separately so empty generated-only parents survive artifact-only cleanup. Source
structure, contents, identities and modes stay bound. Direct artifact-parent
size/timestamps are compared strictly through approval and before effects; after a
completed child deletion, only that child's direct parent is exempt from those
volatile-field comparisons; unaffected directories and remaining artifacts retain
strict metadata checks. Every inventory still refuses observed concurrent
metadata changes within its scan. Never refresh the whole source baseline after
deletion.

Tracked/dirty source, symlink roots, mounts, nested repositories, special files,
main/caller/active/locked/prunable worktrees, integration/ref, registration and
physical identity changes retain their protection. Internal links are inventoried
without following them. Managed-directory reservations, honest partial outcomes and
no-force/no-rollback/no-retry behavior remain. Unsafe or unsupported contents cause
retention and a concrete report, never a force-removal fallback.

### Receipts

Receipts record effective Ask/user-approved authorization for the one-time case,
with the configured operation permission's origin retained in provenance.
Authorization and partial/completed outcomes are separate durable facts. Missing UI,
rejection, cancellation or failed receipt persistence cannot authorize effects.
With all artifacts permitted, existing operation Ask/Allow behavior is unchanged.

## Consequences and limits

- A user can approve one cleanup without opening Settings or permit recurring
  artifacts in the allowlist. With the ignored-file opt-in, cleanup operation Allow
  and resolved removal choices, routine integrated cleanup needs no second click
  after a merge. Nothing enables those settings automatically.
- Global opt-in deliberately covers eligible worktrees in repositories inheriting
  it; project scope is the narrower alternative.
- Ignored status is not a generated-data or secret classifier. Users opting in accept
  loss of ignored local data, including data ignored through standard external Git
  ignore rules. Existing conservative filename/type restrictions still apply. Disabling the
  setting changes future authority but cannot recover deleted data. No backup, archive, automatic session relocation, remote deletion, rollback or retry
  is introduced.
- The parent-metadata exception cannot prove absence of transient metadata-only
  activity after a deletion. External writers remain uncoordinated; remaining
  check/use races for selected leaves and recursive artifact contents are not
  eliminated. This is neither an atomic filesystem snapshot nor an OS sandbox.
- No new permission-writing tool or persistent approval grant exists. Strict
  standalone worktree removal, the CLI and remote/publication boundaries are
  unchanged.
