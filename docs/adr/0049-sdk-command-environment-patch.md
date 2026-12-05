# ADR 0049: Filter the login secret from SDK child processes with a pinned install-time patch

- Status: Accepted.
- Supersedes: the SDK subprocess hygiene amendment in
  [ADR 0033](0033-process-wide-ssh-agent.md), and the last sentence of
  [ADR 0001](0001-isolate-project-command-environments.md) ("third-party extensions
  retain control of their own tools and subprocesses … not intercepted") as far as
  SDK command paths are concerned.
- Revises: [ADR 0039](0039-remove-browser-ssh.md)'s retention of the retired SSH
  runtime locator in the filter.
- Mechanism: [SDK command environment](../sdk-command-environment.md).

## Context

Brabbler's server holds a browser login secret (`BRABBLER_PASSWORD`) in its own
environment. ADR 0001 removes it from Brabbler's built-in project shells, but the
pinned Pi SDK starts many other child processes itself: native tools, provider and
configuration helpers, clipboard/browser helpers, `RpcClient` launches and commands
that extensions run through `pi.exec()`. The SDK has no shared hook for the
environment of those children, so they inherit the server's full environment, and
command output can reach the model.

## Decision

- Apply a small, version-pinned patch to the installed SDK's modular distribution
  at installation time (Nix dependency build and npm postinstall). It adds one
  self-contained helper that removes `BRABBLER_PASSWORD` from each final child
  environment copy, and routes the pinned SDK command paths through it.
- Pin the SDK manifest, every target module (original and patched SHA-256) and the
  helper bytes. Unknown versions, bytes, helpers or partial states refuse; there is
  no best-effort patching. Startup only checks, never repairs.
- Preserve everything else: inherited `SSH_AUTH_SOCK`, explicit isolated
  environments, provider/account bindings and Pi session metadata. The trusted
  Next worker keeps its server environment.
- Filter only the login secret. The browser-SSH runtime locator
  (`BRABBLER_SSH_RUNTIME`) is no longer filtered anywhere: Brabbler no longer sets
  or reads it, and it never carried authority after browser SSH was removed.

## Alternatives rejected

- **Fork or vendor the SDK:** much larger maintenance surface than a fingerprinted
  patch of a few call sites.
- **Run the server without the secret in its environment:** the login check needs
  it, and the launcher already supervises the worker that holds it.
- **Rely on upstream:** no child-environment hook exists in the pinned versions;
  revisit when one appears.

## Consequences

- Every SDK upgrade must requalify the patch; a changed target refuses to install
  until the recipes are updated, which makes upgrades deliberate.
- This is hygiene, not a sandbox. Extensions that read the server environment or
  spawn processes through Node APIs directly are not intercepted, and standalone
  SDK CLI/RPC bundles are excluded from Brabbler-owned installations instead of
  patched (ADR 0038).
- Changing the helper changes the patch identity. Existing installations patched by
  an earlier helper refuse the startup check and need a fresh installation.
