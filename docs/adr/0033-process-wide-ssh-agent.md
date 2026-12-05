# 0033 — Stable runtime-wide SSH routing and per-key browser verification

> **Superseded.** Browser signing and managed routing were removed by [ADR 0039](0039-remove-browser-ssh.md). The SDK subprocess hygiene amendment below is superseded by [ADR 0049](0049-sdk-command-environment-patch.md).

## Status

Accepted 2026-10-22; superseded by [ADR 0039](0039-remove-browser-ssh.md); its SDK subprocess hygiene amendment is superseded by [ADR 0049](0049-sdk-command-environment-patch.md).

## Historical decision

Replace ADR 0030's per-session binding with one launcher-owned SSH front socket published as `SSH_AUTH_SOCK`, a router that switched explicitly between native and browser backends, server-side public registrations for multiple browser keys, and per-key verification policies including a bounded session-unlock grant.

## Current state

The router, browser registrations and unlock grants are removed (ADR 0039). The install-time Pi SDK patch is now recorded in ADR 0049.

## SDK subprocess hygiene amendment (historical)

The implementation audit found that the Pi SDK (1.3.0 at the time) had no shared child-environment hook: native tools, provider/config helpers and extension execution can inherit server login/control fields. A version-scoped installation patch for Nix dependencies and the maintained npm installation filters only the server login secret (originally `PI_WEB_PASSWORD`, now `BRABBLER_PASSWORD`) and the retired SSH runtime locator from final child environments, preserving public socket inheritance, explicit isolation, session metadata and account bindings. Recognized original/patched fingerprints fence installation; startup verification is read-only and never repairs dependencies. Trusted Next workers retain their server environment. This is hygiene at maintained modular SDK boundaries, not a sandbox for arbitrary trusted extension JavaScript or a claim about separate SDK CLI bundles.

The full original record is in Git history: `git show 2f63e05f:docs/adr/0033-process-wide-ssh-agent.md`.
