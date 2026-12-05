# 0030 — Browser-backed SSH signing without global agent replacement

> **Superseded.** Browser SSH signing was removed by [ADR 0039](0039-remove-browser-ssh.md). This record does not describe current behavior.

## Status

Accepted 2026-10-21; partly superseded by [ADR 0033](0033-process-wide-ssh-agent.md); fully superseded by [ADR 0039](0039-remove-browser-ssh.md).

## Historical decision

Let a remote browser supply SSH signatures with a dedicated ES256 WebAuthn credential from its local FIDO authenticator, through a minimal identity-list/sign agent on an ephemeral private Unix socket. Sessions and terminals opted in explicitly; `SSH_AUTH_SOCK` was not replaced globally, and no signature or assertion entered session history or the model.

## Current state

Removed. Ordinary commands, sessions and terminals inherit the native or forwarded `SSH_AUTH_SOCK` (ADR 0039).

The full original record is in Git history: `git show 2f63e05f:docs/adr/0030-browser-backed-ssh-agent.md`.
