# Architecture decision records

Each record captures one decision and why it was made. Records are not updated
for every later change; when a decision changes, the newer record says what it
supersedes or revises, and the older record carries a banner pointing forward.
Maintained guides (linked from [AGENTS.md](../../AGENTS.md)) describe current
behavior and mechanisms in detail.

Records written before the Brabbler rename use the former name "Pi Web" and
`pi-web` / `PI_WEB_*` identifiers. They keep those names deliberately; see
[Brabbler rename](../brabbler-rename.md) for the mapping.

**Status values:** *Accepted* — in force. *Revised* — in force, but parts were
changed by the listed records. *Superseded* — historical only; the record is a
short summary, and its full original text is in Git history.

## Sessions, models and accounts

| ADR | Decision | Status |
| --- | --- | --- |
| [0001](0001-isolate-project-command-environments.md) | Isolate project command environments from the web host | Revised by 0049 |
| [0002](0002-chat-only-tool-selection.md) | Chat only is a persisted resource policy | Accepted |
| [0003](0003-built-in-subagent-toggle.md) | Built-in sub-agent activation and extension precedence | Accepted; the Plugins settings surface it mentions was later removed (see 0046) |
| [0004](0004-enabled-models-toggles.md) | Model switches make minimal `enabledModels` edits | Accepted |
| [0005](0005-built-in-subagent-disable.md) | Built-in sub-agents are switched off in settings, not shadow files | Accepted |
| [0006](0006-provider-account-binding.md) | Provider credentials bind to sessions, not a global active account | Accepted |
| [0028](0028-cooperative-session-pause.md) | Cooperative pause with explicit main-session continuation | Accepted |
| [0047](0047-tool-enabled-btw-conversations.md) | BTW conversations use ordinary tool policy | Accepted |

## Git

| ADR | Decision | Status |
| --- | --- | --- |
| [0007](0007-session-git-workflow.md) | Session-scoped managed Git workflow | Superseded by 0014 |
| [0008](0008-agent-triggered-git-review.md) | Agent-triggered Git review cards | Superseded by 0014 |
| [0009](0009-cross-worktree-agent-git-tools.md) | `workspaceBranch` selection for managed Git tools | Superseded by 0014 |
| [0010](0010-integrated-git-workflow.md) | Integrated, permission-aware managed Workflow | Superseded by 0014 |
| [0011](0011-policy-driven-git-tools.md) | Project policies and agent-driven Git operations | Superseded by 0014 |
| [0012](0012-optimistic-git-invocations.md) | Independent Git invocations and optimistic concurrency | Superseded by 0014; its principle lives on in the [Git plugin guide](../git-workflow-plugin.md#tools-and-correctness) |
| [0013](0013-live-git-settings.md) | Live Git settings without persistent tasks | Superseded by 0014 |
| [0014](0014-remove-managed-git-workflow.md) | Remove the managed Git Workflow | Accepted |
| [0015](0015-cross-repository-git-plugin-tools.md) | Git plugin tools may target any explicitly selected local repository | Revised by 0016 (settings hierarchy) |
| [0016](0016-session-git-policy.md) | Own-project session Git policy and workflow choices | Revised by 0018, 0040, 0048 |
| [0017](0017-cleanup-artifact-approval.md) | One-time cleanup artifact approval and exact-path allowlist | Superseded by 0048 |
| [0018](0018-size-independent-git-reviews.md) | Size-independent Git operation reviews | Revised by 0040 (review storage) |
| [0019](0019-nested-cleanup-artifacts.md) | Exact nested generated-artifact cleanup | Superseded by 0048 |
| [0021](0021-standalone-project-cleanup.md) | Bounded standalone project cleanup operations | Revised by 0022 |
| [0022](0022-browser-resource-discard.md) | Explicit browser resource discard and loss acknowledgment | Accepted |
| [0040](0040-git-backed-operation-reviews.md) | Operation reviews are regenerated from captured Git objects | Accepted |
| [0043](0043-integrated-worktree-ignored-files.md) | Opt-in ignored-file disposal for integrated worktrees | Superseded by 0048 |
| [0048](0048-cleanup-artifact-authority.md) | Cleanup artifact authority: allowlist, one-time approval, opt-in ignored-file policy | Accepted |

The current Git plugin rules are maintained in the [Git plugin guide](../git-workflow-plugin.md).

## Testing and acceptance

| ADR | Decision | Status |
| --- | --- | --- |
| [0020](0020-per-invocation-test-workspaces.md) | Per-invocation test workspaces | Superseded; rules retained in 0025 |
| [0023](0023-nix-native-package-acceptance.md) | Nix-native package and service acceptance | Superseded; rules retained in 0025 |
| [0024](0024-disjoint-parallel-acceptance-lanes.md) | Disjoint coverage and parallel lanes in one VM | Superseded; rules retained in 0025 |
| [0025](0025-browser-and-deployment-acceptance.md) | Three acceptance levels: core, browser sandboxes, deployment VM | Accepted (canonical acceptance record) |
| [0031](0031-project-acceptance-coordination.md) | Acceptance runs are owned independently of sessions | Accepted |
| [0032](0032-opt-in-acceptance-widths-and-reviewed-test-batches.md) | Opt-in acceptance widths and reviewed F/N/E core batches | Revised; widths superseded by 0050 |
| [0034](0034-behavioral-test-ownership-and-feedback.md) | Behavioral test ownership and efficient feedback | Revised by 0050 |
| [0035](0035-twelve-core-acceptance-experiment.md) | Twelve-core acceptance profile | Superseded by 0050 |
| [0050](0050-acceptance-width-and-coverage-maintenance.md) | Automatic acceptance widths and lighter coverage maintenance | Accepted |

## Files, security and deployment

| ADR | Decision | Status |
| --- | --- | --- |
| [0026](0026-request-and-file-reference-boundaries.md) | Request-header guard and transcript file-reference boundaries | Accepted |
| [0027](0027-file-split-workspaces.md) | File split workspaces and edit ownership | Accepted |
| [0030](0030-browser-backed-ssh-agent.md) | Browser-backed SSH signing | Superseded by 0033, then 0039 |
| [0033](0033-process-wide-ssh-agent.md) | Runtime-wide SSH routing and per-key browser verification | Superseded by 0039 and 0049 |
| [0037](0037-portable-default-on-web-authentication.md) | Portable, default-on web authentication | Accepted |
| [0038](0038-prebuilt-application-archive.md) | Prebuilt application archive and owned SDK runtime | Accepted |
| [0039](0039-remove-browser-ssh.md) | Remove browser SSH signing and managed agent selection | Accepted; locator filtering revised by 0049 |
| [0049](0049-sdk-command-environment-patch.md) | Filter the login secret from SDK child processes with a pinned install-time patch | Accepted |
| [0042](0042-browser-memory-lifetimes.md) | Browser-owned memory lifetimes | Accepted |

## Review notebooks

| ADR | Decision | Status |
| --- | --- | --- |
| [0029](0029-markdown-review-notebooks.md) | Declarative Markdown review notebooks | Accepted |
| [0036](0036-guided-review-recording.md) | Guided review recording and chat drafts | Superseded by 0041 |
| [0041](0041-guided-reading-and-notebook-authoring.md) | Guided reading and native notebook authoring | Accepted |

## Agent resources

| ADR | Decision | Status |
| --- | --- | --- |
| [0044](0044-scoped-agent-resources.md) | Scoped skill and extension selection | Revised by 0045 (application timing) |
| [0045](0045-explicit-resource-application.md) | Explicit Apply of saved resource choices | Accepted |
| [0046](0046-agent-resource-availability-only.md) | Resources control availability, not package management | Accepted |

## Removed and renumbered records

- **Former second ADR 0012**, "Review later repository movement when releasing a
  failed-check quarantine", described a recovery path of the removed managed
  Workflow. It was deleted to resolve the duplicate number; read it with
  `git show 2f63e05f:docs/adr/0012-reviewed-post-check-repository-movement.md`.
- **Former second ADR 0041**, "BTW is a presentation relationship", is now
  [ADR 0047](0047-tool-enabled-btw-conversations.md).

New records take the next free number. 0051 (test lane headers, see
`.scratch/test-lane-headers/`) is reserved.
