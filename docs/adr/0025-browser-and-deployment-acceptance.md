# Separate browser integration from deployment acceptance

## Decision

Separate the complete browser/terminal inventory from the operating-system deployment proof. This supersedes ADRs 0023/0024, which placed every browser group in the Home Manager VM, and is the canonical acceptance-architecture record. The still-valid rules of ADRs 0020, 0023 and 0024 are restated under [Retained rules from earlier acceptance records](#retained-rules-from-earlier-acceptance-records); those records are otherwise historical. Preserve their substantive scenario/input coverage, unchanged browser deadlines, pinned production artifact/toolchain, verified source export, credential/network isolation, observed ownership and failure evidence.

Use three mandatory native-Linux levels:

1. **Core/static/plugins:** the existing ordinary Nix sandbox.
2. **Browser/terminal integration:** one ordinary Nix build sandbox per whole group, sharing the immutable production package and dependencies. Run the installed launcher through a process-backed owner, not `next dev`, a copied application, a checkout build, the installed host service or a Home Manager substitute.
3. **Deployment:** a small restricted-network, closure-only KVM guest running the real pinned Home Manager module and production user service. Prove activation-generated default-target startup, ordinary-user environment/permissions, durable session writes across explicit service restart, genuine PTY operation and final service/cgroup/TCP closure. It does not repeat the full browser inventory.

Most browser assertions require a real browser and production application, not a separate kernel. Keeping deployment proof independent avoids requiring namespace-root, nspawn, automatic UID allocation or experimental Nix cgroups merely to run browser tests. Production package construction remains inside isolated Nix builders.

## Ownership and evidence

Each complete browser group retains its within-group state chain, distinct viewports/locales/preferences, fresh physical fixtures and pinned Chromium. Independent group sandboxes may use the same loopback port because their network namespaces differ. The explicit process backend binds the exact installed package/launcher and observes its registered ChildProcess generation, errors, pipes and original POSIX process group. It never adopts a listener, searches for an application PID or invokes host/user systemd.

Process receipts deliberately **do not certify escaped descendants**. Nix owns final builder containment; an environment flag or inner passing receipt is not proof of sandbox completion. Fresh execution records host network/PID/mount namespace identities, refuses equality before launching, requires a non-root builder and loopback-only interfaces, and only accepts completed Nix realization with exact source/package/nonce/selection/coverage evidence. No new group reuses a previous group's namespace.

A diagnostic capsule may publish synthetic traces, original logs and failed-fixture evidence even when assertions fail. Its successful construction means evidence publication, not acceptance. Independent verdict checks reject failed, incomplete, wrong-source/package/nonce/group and partial-coverage capsules. Unsafe evidence or uncertain inner settlement fails the builder and retains original logs/`--keep-failed` state without widening nixbld access.

The deployment VM retains real systemd InvocationID/restart/cgroup ownership, symlink-before-host-copy validation, the synthetic host-only sentinel and TCP-refusal closure proof. Do not substitute the browser process receipt for this stronger service-specific evidence.

## Scheduling and freshness

Fresh browser admission uses deterministic duration-weighted queues and 1..4 concurrent group sandboxes. Failure closes new admission and drains already-started groups. CPU/RAM figures are conservative estimates, not reservations or manually sized guest partitions. Cacheable checks use the same group definitions under Nix's configured job budget; cached outputs are not fresh benchmarks.

The complete fresh entry point exports/verifies source once. With sufficient headroom it overlaps core with the browser level followed by the deployment VM; otherwise the three levels run serially. The browser and deployment phases do not run concurrently, and prerequisite-build peaks remain in admission. Peer failure preserves the primary error, aborts the independently owned invocation and awaits it.

## Retained rules from earlier acceptance records

These rules originate in ADRs 0020, 0023 and 0024 and remain in force:

- **Nix-owned, native Linux.** Acceptance uses Nix-owned levels on native Linux. Home Manager is pinned alongside nixpkgs and exercised through its real activation and systemd-user integration, not stubbed option evaluation or a handwritten unit. The deployment guest requires KVM; emulation is never silently substituted.
- **Isolated inputs.** Each fresh invocation runs from its own verified, allowlisted source export, excluding `.env*` and private/generated paths. Source writers pause during export; later edits are not inputs to that run. Application and test sources are filtered separately, so documentation/test-only edits do not rebuild the application and application-only edits do not reinstall modules. Manual development is separate and remains free to use its own development server.
- **Closure-only, credential-free environments.** Test environments receive their declared store closure, pinned Chromium and deterministic synthetic provider/session/repository fixtures. They never see the complete host store, host credentials, user buses, the installed host service or a working checkout's `.next`. Networking is restricted; provider traffic uses normal runtime interfaces backed by loopback fixtures.
- **Shared immutable dependencies.** Manifest/toolchain/platform-keyed dependencies (including the rebuilt native `node-pty`) are shared between the package and checks. Only the isolated production builder needs a private physical dependency copy.
- **Cached versus fresh.** `nix flake check` is cacheable declared-input acceptance. The fresh entry point exports and verifies current source and realizes the same definitions with a per-invocation nonce, executing once in the Nix sandbox — not an unsandboxed host runner or a second rebuild of an existing result. Focus is a runtime selection, not a different application build. CI executes those same definitions. Cached results are never reported as fresh execution.
- **No alternative acceptance paths.** Nix realizes declared prerequisites normally; test execution itself is offline. Do not add prerequisite-cache scanners, manual preparation, unmanaged dependencies, npm-based CI, in-place or development-server acceptance. Production builds are allowed only in isolated Nix builders, never in a working checkout. Testing never installs or activates the host service, and never authorizes integration, publication or deployment.
- **Disjoint coverage.** Scenario ownership is explicit and disjoint. A separately enumerated baseline coverage contract and success-only runtime scenario receipts guard against omissions, duplicates and invalid selections. Remove demonstrated duplication, not substantive assertions or input variants.
- **Bounded retention.** Nix owns builder containment. A run owner removes only its own runtime/cache bulk after observed settlement and successful evidence export, regardless of assertion outcome; failed assertions alone do not retain bulk, and artifacts, manifests and failed fixture state are kept. Interruption, identity replacement, mountpoints, uncertain observations, explicit `--keep-workspace` or missing collection receipts retain bulk. Failed builder trees may be retained without widening nixbld permissions. There are no wildcard or age-based reapers, and no authority over historical runs, user checkouts, backups or feature resources. Reports are not Nix GC roots.
- **Evidence is not authority.** Process observation is not OS containment, a passing assertion is not a settlement certificate, and a saved receipt is evidence, never new operation authority. Worker admission is per runner; CPU/RAM figures are estimates, not reservations.

## Alternatives rejected

- Moving the entire suite to nspawn: requires daemon-wide experimental UID/cgroup prerequisites for OS-style containers, while most tests do not need an OS boot.
- Replacing browser scenarios with unit tests: would lose real browser/runtime coverage.
- Keeping only process-backed service tests: would lose genuine Home Manager/systemd deployment proof.
- Host/development-server execution, relaxed sandboxing, retries, error suppression or longer browser deadlines: not equivalent acceptance.

## Verification boundary

Require complete core/static/plugin, every browser/terminal group/scenario and the genuine deployment VM, plus independent ownership/evidence review. Focused Chromium/PTY proofs and mocked contracts do not replace complete acceptance. Report measured commands, immutable inputs, prerequisite reuse, timing and retained diagnostics separately from historical VM-heavy results. Native ARM, CI and cold-cache timing remain unverified unless actually exercised.

Current operation belongs in [testing](../testing.md) and [browser/terminal acceptance](../../e2e/README.md).
