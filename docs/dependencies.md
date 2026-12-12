# Dependency maintenance

Root and demo have independent manifests and lockfiles. Refresh both deliberately;
compare resolved versions, not just manifest ranges. Preserve the Pi SDK package
pins and native PTY pin unless their contracts have been evaluated separately.
Lockfile changes also require updating `nix/npm-deps.nix`. Nix realizes matching
built dependencies automatically for packages and acceptance. Writable manual-development
shells still enforce their checkout dependency marker; never bypass it.

## Pi SDK 1.10.0 checkpoint (2026-12-11)

All eight coordinated Pi packages move from **1.9.1 to 1.10.0**. Published
archive integrity matches the lock. Other resolved versions, the demo and
private test-support locks, and Nix inputs are unchanged. The application and
SDK keep exact Undici **8.12.4**; the host and Pi TypeBox versions stay separate.
Fresh full and runtime-only root npm audits still report the low minimatch
advisory (`GHSA-3924-r96c-gp9w`) and its Pi parent. Pi still pins **11.0.9**;
there is no new override or whole-artifact security claim.

All twelve modular environment targets are byte-identical. The manifest,
helper and complete **94-entry** standalone inventory are requalified without
expanding the patch or deletion scope. The private configuration and runtime
MCP bridge modules and pi-mcp runtime code are unchanged; both version guards
advance to 1.10.0.

Pi adds GPT-6.3 Astra for OpenAI and Codex (without Off/Minimal), uses reported
llama.cpp template reasoning levels, and fixes the system-prompt model section
after a switch. Brabbler continues to use the SDK's model capabilities and
Codex reasoning adapter. The standalone TUI performance changes do not imply
a browser rendering improvement.

Code-mode no longer infers which MCP servers to wait for before executing.
Pending namespaces allow broad tool discovery to answer while the connection
is in progress; named calls wait inside the script. Existing extension API
forwarding preserves Pi's readiness handling without a new host shim or
additional tool authority. Extensions relying on the old `reachesTools`
callback to register tools late should declare a pending namespace instead.
A real SDK regression gates a synthetic server's tool registration and checks
that discovery returns while a named call waits and dispatches only after
registration.

Complete fresh Linux acceptance passed **545 core files / 4,925 tests /
14 suites**, **26 browser/terminal groups / 61 receipts**, and the genuine Home
Manager VM. `nix run --no-write-lock-file .#test -- all` took **504s** including
realization, with twelve effective core workers and four overlapping browser
sandboxes. Core took 381.7s (377.9s file-execution window); browser took 417.2s
(135.9s support realization, 5.6s definition publication, 275.7s group-client
window); service took 78.2s including realization (20.9s guest evidence interval).
The level durations overlap and are not additive. Focused SDK tests had already
realized modules and the static outputs.

Full-run content/mode SHA-256:
`e1e6b0e01c2a7fba408614a4a893d17e69be8803be2cc3e377cace739151fc95`.
A review-driven test-only cleanup change subsequently restored fixture globals
even on shutdown failure. That exact file passed all **31** tests and static
checks in **48s** (focused snapshot
`09be8c4b0d0763b6118931fce5d6288a09bf381e8a3313da7bd91d52dec8d430`).
The application and archive Nix output paths were unchanged; this is not a new
full run.

The exact archive passed ordinary Linux x86_64 / Node **24.22.2** container smoke
in **14.2s** (**16s** including container launch and preparation). Production
install, SDK policy, auth/restart/rotation, HTTP PTY and source/notice checks
passed. Application SHA-256:
`43cc8108daa157b0d0586817ab9d57c2282bde848ddc8b328f00fb32f62ff413`.
Source archive SHA-256 (unchanged):
`d7213b6a8a2be8c8ca196180c4e50067c8472b035276d4a13e5ac48ee56a381d`.
The owner deferred native macOS smoke for local integration; it remains a
publication gate. No native Windows or live-provider verification is claimed.

## Application dependency compatibility (2026-12-11)

Complete fresh Linux acceptance of Mermaid, Next, Pierre and host TypeBox passed
**545 core files / 4,924 tests / 14 suites**, **26 browser/terminal groups /
61 receipts**, and the genuine Home Manager VM. `nix run --no-write-lock-file
.#test -- all` took **439s**, selecting eight effective core workers and four
overlapping browser sandboxes. Core took 371.2s (367.7s file-execution window);
browser took 361.9s (95.4s support realization, 7.0s definition publication,
259.5s group-client window); service took 70.5s including realization (19.8s
of guest evidence). The level durations overlap and are not additive. Focused
checks below had already realized npm modules and the current static outputs.

The full-run content/mode SHA-256 was
`a2f1d73a299de27d289b349749391859415b62c6fc0fbae2e70e5e1c8a72aab0`.
Only this evidence changed afterward. Fresh lock-only audits report the same two
linked low-severity records in root and none in demo; the private support lock
is unchanged.

The Linux application's `.tgz` SHA-256 is
`8869f20f8ba355b7f0b004260548a846696f1f29d715ea1ee69ac491e0769f3b`.
Its packed members contain no separate native or WebAssembly payloads. The
Linux Nix module tree does contain the safe-image worker, libvips and Pierre's
patch WebAssembly file. The archive's dependency notices match their recorded
hashes for the inspected packages, and its ELK locator and source archive match
elkjs/ELK **0.12.1**. This inventory check is not a full audit of bundled code or
an ordinary-runtime portable-install smoke test.

Focused checks: the Mermaid-only packaged Markdown group and both KaTeX lock
checks passed; the Next candidate passed 21 guard/transport/dependency/lint
checks; the Pierre/TypeBox candidate passed 57 focused tests after replacing the
removed export that blocked the first typecheck. Demo passed its independent
clean install, type generation, typecheck, lint (existing unused-locale warning)
and 10 search/lint regression tests. No native macOS/Windows or live-provider
verification is claimed.

## Diff viewer and host schema refresh (2026-12-11)

Root updates Pierre Diffs to **1.7.3** (with its new `@pierre/patches`
**0.0.1** dependency, Highlights **0.7.0** and Theme **2.1.0**) and the
host's TypeBox to **1.4.9**. The SDK keeps its separately resolved TypeBox
**1.3.27**. The strict patch parser and `CodeView` stay in production. Pierre
replaces its line-splitting regex with the public `splitWithNewlines` helper;
the host keeps the same newline-preserving immutable context comparison. Pierre also removed
the private line iterator used by a test; the hydration regression now counts
actual split and unified lines from its public renderer. A truncated
second file must be refused without returning the first file as a partial list.

## Next framework refresh (2026-12-11)

Root/demo update Next and `eslint-config-next` from **16.4.6 to 16.5.1**.
The regular Next dependency `@next/safe-image-optimization` **0.0.5** adds
optional platform workers, and the optional sharp resolution moves to **0.35.6**.
No image, build-engine, request-header guard, proxy or compression configuration
changes. Both app and demo keep `images.unoptimized`; this does not establish
whether native bytes are redistributed. The Next ESLint preset's TypeScript
peer range remains compatible with **6.0.3** and excludes TypeScript 7. The
existing ESLint plugin peer-support exception still applies.

## Nix input refresh (2026-12-11)

Nixpkgs `a349d4b3ce421fa2a68b233bf13609665ebf0884` supplies Node **24.22.3**,
Chromium **159.0.8154.58** and Git **2.56.1**, replacing **24.22.2**,
**157.0.8103.38** and **2.56.0**. Shared Brotli remains **1.2.1**. Home
Manager moves to `24e60be4c1e46ad242ef55631be1eabcb5f4065e` and still follows
the project's nixpkgs input; the fixture's Home Manager state version is
unchanged. Both npm cache hashes match under the old and new Nix inputs.
The portable archive smoke workflow retains its independent Node **24.22.2** pin.

Complete fresh Linux acceptance of the combined npm and Nix changes passed
**545 core files / 4,924 tests / 14 suites**, **26 browser/terminal groups /
61 receipts**, and the genuine Home Manager VM. `nix run --no-write-lock-file
.#test -- all` took **509s** including realization and selected 12 effective
core workers and four overlapping browser sandboxes. Core took 425.0s (345.2s
file-execution window); browser took 423.3s (140.2s support realization, 12.7s
definition publication, 270.3s group-client window); service took 77.7s
including realization (19.3s guest evidence interval). These intervals overlap
and are not additive. The npm-only checks below predated this run; the full run
still realized the new toolchain and production package.

The full-run content/mode SHA-256 was
`b4832df40050aec9eb9304f694b5ef503895ffa5d5ae143c3ff2504b5c83abed`.
Only this evidence changed afterward. No native macOS/Windows or live-provider
verification is claimed.

## npm maintenance refresh (2026-12-11)

Root/demo update js-yaml to **5.6.0**, ESLint to **10.17.0** (within the
new `^10.16.0` range), PostCSS to **8.5.35**, Node 24 typings to **24.19.5**
and React typings to **19.3.3**. Root updates Mammoth to **1.13.1** and
Playwright/playwright-core to **1.66.0**. Private test support updates jsdom to
**31.2.0**, which requires Undici **8.14.1** in that independent lock. The app
and Pi still use Undici **8.12.4**. Both Nix npm-cache hashes use fetcher format 2.
The Pi, Next/preset, Mermaid/ELK, Pierre, TypeBox, native PTY and TypeScript
pins or resolutions are unchanged.

Both locks resolve Mermaid's transitive DOMPurify to **3.5.1** without changing
Mermaid. Demo resolves lint-only cross-spawn to **7.1.2**, matching root's
existing version. TypeScript-ESLint **8.75.0** removes the old minimatch 10.x
branch in both locks. Demo resolves minimatch **11.0.12**; root shares Pi's
exact **11.0.9** pin and adds no override. Fresh lock-only registry audits
report two low-severity records in both the root full and runtime-only views
(one minimatch advisory, `GHSA-3924-r96c-gp9w`, and its Pi parent); demo and
test support report no findings. This is not whole-artifact security clearance.
The existing lint peer-support exception still applies.

Mammoth now uses argparse **3.0.3**, removing its old `sprintf-js` dependency.
The DOCX regression still proves that plain and styled conversions do not load
the CLI parser; it also checks that `sprintf-js` is no longer resolvable.
The separate Next lint glob-boundary regression remains unchanged.

On the npm-only candidate, both focused Nix core files passed (10 tests plus
static checks). The independent demo clean install took 8s; type generation,
typecheck, lint and its 10 search/lint regression tests passed in a further 21s
with the existing unused-locale warning. Complete acceptance with the new Nix
pins is recorded above.

## Pi SDK 1.9.1 checkpoint (2026-12-11)

The four direct Pi pins and all eight coordinated packages move from **1.8.0**
to **1.9.1**. No external resolution changes; Undici, TypeBox, Node, native PTY
and the independent demo lock are unchanged. The published tarballs match the
lock integrity values.

All twelve child-environment targets are byte-identical to 1.8.0, so their
recipes and original/patched hashes are unchanged. The manifest fingerprint,
patch ID and helper are requalified for 1.9.1. The standalone exclusion now
covers **94** entries. Both MCP guards move to exact 1.9.1. The bridged
coding-agent MCP modules are byte-identical. pi-mcp's stdio transport now also
terminates a server's leftover process group when the server exits on its own.
See [SDK installation policy](sdk-command-environment.md).

Notable upstream behavior changes, none requiring a host adaptation:

- The system prompt gains a `model` section that names the model of the next
  request and follows model switches.
- Code-mode moves its tool listing into a `codemode` system prompt section and
  adds `api()` lookup. The `codemode.inlineBudget` default drops from 3000 to 0;
  Brabbler does not set it. While Code-mode is active, MCP servers are listed
  there instead of in `mcp_servers`.
- `getAllTools()` reports each tool's `outputSchema`. Models may carry `label`
  and `rank`; fuzzy model matching prefers the lowest rank.
- Catalog updates remove several models, including Copilot's `gemini-4-argon`.
  The Git plugin's Copilot schema regression now uses `gemini-4-hydrogen`,
  which still uses the OpenAI-completions API. Radius defaults to
  `deepseek-v4.1-flash`.
- Pi adds a built-in `google-ai-ultra` OAuth provider. Brabbler lists providers
  by declared OAuth support, so its Models panel offers this sign-in unchanged.
  Pi's source describes its OAuth client as approved by Google for Pi only and
  says forks and other apps must register their own client. The owner chose to
  keep the SDK behavior for this upgrade; revisit before relying on it. Its
  sign-in sends an `info` event with Google's data-use terms and link; Brabbler
  shows that as a transient progress message without the link.

Session format remains v3. No credential or settings migration is required;
Pi adds only an optional `radiusIntroShown` interactive setting.

Fresh public lock-only audits match the 1.8.0 base lock exactly. The full graph
reports **9 package findings**: 7 moderate in the TypeScript-ESLint minimatch
chain (`GHSA-g3hv-75wg-m249`), the high transitive DOMPurify finding and a low
finding on coding-agent. The runtime-only graph reports 3: DOMPurify, plus
minimatch 11.0.9's low `GHSA-3924-r96c-gp9w` and its coding-agent parent.
Pi 1.9.1 still pins that minimatch version; no override is added. This is not
whole-artifact security clearance.

Complete fresh Linux acceptance passed **545 core files / 4,924 tests / 14 suites**,
all **26 browser/terminal groups / 61 receipts**, and the genuine Home Manager VM.
Bare `nix run --no-write-lock-file .#test -- all` took **436s** end-to-end,
selecting 12 core workers and four overlapping browser sandboxes. Core took
310.7s; browser took 359.6s (115.4s support realization, 4.8s definition
publication, 239.3s group-client window); service took 69.2s including
realization. These envelopes are not additive. An earlier separate core run
stopped on the superseded Copilot model fixture; the package build and earlier
focused work had already realized dependencies, so this is not a cold-cache benchmark.

The full-run content/mode SHA-256 is
`6c1aba11e8ad59aa57b0ec8869493fd8160ad140810ef0fabd22e0587f64a433`.
Afterwards only this evidence and two review clarifications in this section
changed. Independent review found no blocking issue. No live-provider, native
macOS/Windows or installed-service verification is claimed.

## Pi SDK 1.8.0 checkpoint (2026-12-04)

The four direct Pi pins and all eight coordinated packages move from **1.7.0**
to **1.8.0**. Pi updates cross-spawn to **7.1.2** and minimatch to **11.0.9**;
Undici, TypeBox, Node, native PTY and the independent demo lock are unchanged.
The runtime-only registry audit no longer reports the affected cross-spawn,
minimatch or dependent Pi packages. It still reports a pre-existing high finding
in transitive DOMPurify. The full graph also retains seven moderate findings in
the TypeScript-ESLint minimatch chain. This is not whole-artifact security clearance.

The twelve-target child-environment patch preserves Pi's new Git Bash command
transport and the standalone exclusion covers **92** entries. Both MCP guards
move to exact 1.8.0. The native legacy/stateless paths retain the admitted
environment and no-OAuth policy. On retirement, the transport rejects late
requests without throwing through Pi's subscription abort handler.
See [SDK installation policy](sdk-command-environment.md) and [native tools](native-session-tools.md).

Pi keeps session format v3 but defers creating the session directory until
first write. Brabbler prepares it for setup-only sessions, subagents and moves;
reopened sessions keep placing descendants alongside the source transcript.
The browser follows the SDK's acknowledged branch, including an empty branch
when editing a root user message. Custom `models.json` entries for OpenRouter's chat-completions image API must
rename `openrouter-images` to `openrouter-chat-images`. Pi migrates saved model
catalogs, not custom definitions. Brabbler's native Code-mode still disables model tools.

## Maintenance refresh (2026-11-16; verified)

Root/demo update ESLint **10.14.0 → 10.15.0** and PostCSS **8.5.32 → 8.5.33**.
Root additionally updates Playwright **1.65.0 → 1.65.1** (with matching
playwright-core) and direct TypeBox **1.4.6 → 1.4.7**. Private test support updates
jsdom **31.0.0 → 31.0.1**. Both Nix dependency-cache hashes use fetcher format 2.
Pi SDK **1.5.2**, its nested TypeBox **1.3.27**, native PTY, compiler, Node runtime,
Node typings, flake inputs and existing overrides remain unchanged.

ESLint and its config-array **0.23.6** dependency now use minimatch **11.0.8**.
Normalize both independent locks to the offline clean-install layout: hoist that
fixed version and retain minimatch **10.2.6** only beneath TypeScript-ESLint's
parser dependency. The SDK keeps its exact minimatch **11.0.3**. Online lock-only
resolution initially retained the opposite placement, which Nix's offline
`npm ci` rejected. The corrected graph follows npm's offline solver while retaining
public license/funding metadata; no forced peer resolution, minimatch override,
unrelated refresh or lint-rule suppression is introduced. Keep the existing
ESLint-plugin peer-support exception below.

Fresh public lock-only audits report **7 moderate package findings** in each
root/demo full graph, down from 9; all remain in the TypeScript-ESLint minimatch
chain (`GHSA-g3hv-75wg-m249`). Both runtime-only audits and private support report
zero findings. These counts include affected parents, not seven independent
advisories. Nix retains development modules, so this is not whole-artifact security
clearance.

Complete fresh Linux acceptance passed **534 core files / 4,669 tests / 14 suites**,
all **26 browser/terminal groups / 61 receipts**, and the genuine Home Manager VM.
`nix run --no-write-lock-file .#test -- all --workers 4 --jobs 12` ran in **545s**,
including in-run realization, with twelve requested/effective core workers and
four browser sandboxes overlapping. Core took 390.9s (93.4s before lifecycle;
296.2s file-execution window). Browser took 398.3s (136.3s support realization,
7.3s definition publication, 254.7s group-client window). Service took 139.7s,
including realization, with a 73.1s guest evidence interval. Overlapping envelopes
are not additive. Dependency-cache preparation and the initial cache-format hash
mismatch/offline lock-placement refusals preceded this successful run; they are
not application-test failures or cold-cache benchmark evidence.

Independent demo installation took 8s; type generation, typecheck, lint, two search
regressions and eight actual-config lint probes passed in a further 20s against
its separate lock. Independent review found no scope or lock-placement issue.
The verified snapshot's content/mode SHA-256 is
`df2787c4416b6949d5a5321fc77a7ab43c12608ebfc63e3588d282cb428f36eb`.
Subsequent changes only document these results, not a new application-suite run.
No host-service activation, publication, native macOS or live-provider verification
is claimed.

## Pi SDK 1.7.0 checkpoint (2026-11-27; Linux verified)

The four direct Pi pins and all eight coordinated packages move from **1.6.0**
to **1.7.0**. Pi AI upgrades `@google/genai` to **3.6.1** and adds a direct AWS
credential-provider pin, **3.972.82**. Its exact version is nested and does not
replace Bedrock's existing resolution. Undici, TypeBox, Node, native PTY and the
independent demo lock are unchanged.

The twelve-target child-environment patch now filters the two new Windows shell
launches. The complete standalone exclusion covers **90** entries. Both private
MCP bridge modules are byte-identical; both package guards move to exact 1.7.0.
The native HTTP fixture exercises a split SSE response with a string request ID.
See [SDK installation policy](sdk-command-environment.md).

The Codex speed adapter still mirrors native reasoning options. The SDK now uses
the initial Codex effort at the top level and sends later changes as transcript
updates. Brabbler surfaces Pi's saved Bash truncation error when there is no full
output file. Session format remains v3. Pi migrates `showCacheMissNotices` to four
`notices` fields in memory, with explicit new values winning; a subsequent
settings save persists the migration. Pi 1.6.0 will not read those new fields if
rolled back. The SDK removed install telemetry; the obsolete opt-outs are no
longer present in Brabbler's fixtures. Standalone terminal resume and codemode
model tools are not enabled by this upgrade. Pi now reports stored credentials
as configured only when they resolve for a known provider; the save/remove
regression registers a synthetic provider instead of relying on the old behavior.

Fresh public lock-only audits report the same **7 moderate package findings** in
the TypeScript-ESLint minimatch chain (`GHSA-g3hv-75wg-m249`) and **zero** in the
runtime-only graph. This is not whole-artifact security clearance.

Complete fresh Linux acceptance passed **543 core files / 4,920 tests / 14 suites**,
**26 browser/terminal groups / 61 receipts**, and the genuine Home Manager VM.
`nix run --no-write-lock-file .#test -- all --workers 4 --jobs 12` took **472s**
end-to-end, with 12 requested/effective core workers and four browser sandboxes
overlapping. Core took 390.3s (40.8s before the core lifecycle; 348.1s file window).
Browser took 395.1s (97.2s support realization, 8.3s definition publication,
289.6s group-client window). Service took 69.4s including realization, with an
18.6s guest evidence interval. These envelopes are not additive. Earlier focused
runs prepared dependencies and static outputs; the first full attempt stopped
on the superseded credential fixture, which then passed focused verification.

The full-run content/mode SHA-256 is
`598d311123ac51410e1197f4eebaf5167d62fad3aceab209d79e3d23ff472833`;
only this evidence and the release summary were added after the run. The exact
archive passed ordinary Linux x86_64 / Node 24.22.2 container smoke in **16.4s**
(18.1s including artifact realization and prep). Native macOS verification is
owner-deferred until publication. No live-provider or native Windows execution
is claimed.

## Pi SDK 1.6.0 checkpoint (2026-11-22; verified)

The four direct Pi pins and all eight coordinated resolved packages move from
**1.5.2 to 1.6.0**. Upstream pi-ai requires `@google/genai` **2.32.0** and `openai`
**7.59.0**; the lock solver also moves `ws` to **8.23.0**. No other resolution,
independent demo dependency, Node/toolchain, native PTY or application version
changes. Existing TypeBox and streaming-only cache-warming policies stay.

SDK 1.6.0 itself declares Undici **8.12.4**. The coding-agent-scoped override is
therefore removed, following the 1.5.0 precedent; the direct pin and the runtime
guard's exact 8.12.4 requirement remain.

Nine of the twelve command-environment targets are byte-identical to 1.5.2. The
exec, grep and find modules changed for unrelated reasons (signal exit codes,
anchored find path patterns, schema wording). All recipes still apply unchanged;
only their original/patched hashes move. The manifest, helper version/hash and
complete **85-entry** standalone bundle digest are requalified from the published
archive. Both private MCP guards move to exact 1.6.0; the bridged validator and
runtime modules are byte-identical, and pi-mcp only adds `mcpServerSummary`.
See [SDK installation policy](sdk-command-environment.md).

No public SDK symbol used by Brabbler was removed. The removed
`resolveModelScope` and `restoreModelFromSession` exports are unused here.
Notable upstream behavior changes: `pi.exec()` reports `128 + signal` instead of
0 for signal-ended commands, find path patterns are relative to the search
directory, GPT-6.2 Sol becomes the default for the OpenAI/Azure/Codex providers,
and extension `render()` output is read-only. The new
`AgentSessionRuntime.takeUnreportedDiagnostics()` is not yet surfaced by
Brabbler; that would be a separate feature. No credential, settings or session
format migration is required.

Two host adaptations follow upstream behavior changes, each with a regression
that fails against the 1.5.2-era code:

- The session speed adapter mirrors the native Codex simple adapter's new
  thinking-Off effort (`none`). Otherwise models with mid-conversation effort
  updates would lose 1.6.0's prompt-cache fix when thinking is toggled. See
  [model speed](model-speed.md).
- `getLastAssistantText()` now skips text-less failed or tool-only replies. A
  resumed subagent's failed run could therefore report the previous run's answer.
  Subagent results now read only the current run's entries. See
  [session contracts](session-internals.md).

Complete fresh Linux acceptance passed **544 core files / 4,915 tests / 14 suites**,
all **26 browser/terminal groups / 61 receipts**, and the genuine Home Manager VM.
`nix run --no-write-lock-file .#test -- all --workers 4 --jobs 4` ran in **524s**,
including in-run realization. About 35–37 GiB RAM was available, below the 43 GiB
estimate for twelve overlapping core workers, so four core workers (requested and
effective) overlapped four browser sandboxes. Core took 518.5s; browser took 401.9s
(74.6s support realization, 7.0s definition publication, about 320s group-client
window); service took 72.5s. Overlapping envelopes are not additive. Focused
SDK/subagent/speed checks ran earlier, so this is not a cold-cache benchmark.

The full-run source content/mode SHA-256 is
`dc006387e813daf3fded70ab5b5e1a8f7a950889267436e22012a670bef3cbab`; the
production output is `9aiymapsx021bdh3vpbysrysgmmnm2wg-brabbler-0.1.0`.
Afterwards, only review-driven documentation wording and a stricter
configuration-update assertion in `lib/session-model-speed-runtime.test.mjs`
changed; that file passed again (7 tests). Application bytes and the production
derivation are unchanged. The exact archive passed ordinary Linux x86_64 /
Node 24.22.2 container smoke in **19s**. Independent review confirmed the
pins, fingerprints, lock scope and both host adaptations. Native macOS archive
verification is again owner-deferred to publication. No live-provider
certification is claimed.

## Pi SDK 1.5.2 checkpoint (2026-11-16; verified)

The four direct Pi pins and all eight coordinated resolved packages move from
**1.5.1 to 1.5.2**. No unrelated lock resolution, independent demo dependency,
Node/toolchain, native PTY or application version changes. The coding-agent-scoped
Undici override moves to 1.5.2 while retaining resolved **8.12.4** against upstream's
8.12.3 declaration. Existing TypeBox and streaming-only cache-warming policies stay.

All twelve command-environment target modules are byte-identical to 1.5.1; exact
recipes and original/patched hashes remain unchanged. Requalify the manifest,
helper version/hash and complete **85-entry** standalone bundle digest from the
published archive. Both private MCP guards remain exact-version checks at 1.5.2,
not broadened compatibility ranges. See [SDK installation policy](sdk-command-environment.md).

Upstream fixes Anthropic OAuth's reported Claude Code version and interactive
missing-folder session fork/import handling. This is not an installed-service
activation, a new Brabbler relocation feature or a credential migration.
Complete fresh Linux acceptance passed **534 core files / 4,669 tests / 14 suites**,
all **26 browser/terminal groups / 61 receipts**, and the genuine Home Manager VM.
`nix run --no-write-lock-file .#test -- all --workers 4 --jobs 12` ran in **467s**,
with twelve requested/effective core workers and four browser sandboxes overlapping.
Core took 284.5s (1.8s before lifecycle; 281.3s file window); browser took 354.8s
(118.3s support realization, 5.3s definition publication, 231.2s group-client window);
service took 106.1s including realization, with a 59.3s guest evidence interval.
These overlapping envelopes are not additive. Earlier focused checks prepared
modules/static outputs; this is not a cold-cache benchmark comparison.

The exact archive passed ordinary Linux x86_64 / Node 24.22.2 container smoke in
**18s**, including SDK installation policy, auth/restart/rotation, HTTP PTY and
source/notices. Independent review confirmed all pins/fingerprints and no required
host API or persistent-format adaptation. Subsequent changes are documentation
only; application bytes and the production derivation remain identical to the
verified snapshot. No new live-provider certification is claimed. Native macOS
archive verification is explicitly owner-deferred to publication for this update.
The [upgrade record](plans/archived/2026-11-16_pi-sdk-1.5.2-upgrade-plan.md) binds
source identity, initial realization refusal, evidence and scope. Older results
below remain historical, not this candidate's acceptance.

## Dependency refresh (2026-11-10; verified)

The receiving candidate updates Node to **24.22.2**, coordinated Pi packages to
**1.5.1**, Next/eslint-config-next to **16.4.6**, Pierre to **1.6.4**, Mermaid to
**12.3.0** (elkjs **0.12.1**), Playwright to **1.65.0**, direct TypeBox to **1.4.6**,
web-push to **4.0.0**, private jsdom to **31.0.0** and typescript-eslint to **8.72.2**.
Root/demo locks remain independent. TypeScript 6.0.3, Node-24 typings, native PTY,
KaTeX 0.19.1 and the security-fixed Undici 8.12.4 pin remain unchanged.

Nixpkgs `f4a03c008967841f2a0b3cb7c436fc6fc31671f6` supplies the real Node slim
runtime and shared **Brotli 1.2.1**. The latter includes the release-branch
cherry-pick of decoder fix `0ed4268a4401abcb4472096340477cf4af7d1a2b`.
No custom runtime overlay or wrapper-only version change is used. Home Manager's
pin and `nixpkgs.follows` remain unchanged. Runtime probes confirm Node 24.22.2,
shared Brotli 1.2.1, ordinary roundtrips and malformed-input rejection; these are
not a whole-library security audit or a replacement for complete acceptance.

Pi's twelve-target environment policy is rebased to actual 1.5.1 bytes. Three
original target hashes change (bash, grep and find); grep's recipe preserves its
new search-directory cwd. The standalone exclusion now fingerprints **85** entries.
Move the parent-scoped Undici override with coding-agent 1.5.1: upstream still
pins 8.12.3, while Brabbler requires resolved 8.12.4. TypeBox 1.4.6 is the host's
separate module; the SDK retains its exact nested 1.3.27. Actual host-tool tests
cover schema coercion and invalid-input refusal across that boundary.

The private MCP bridge keeps Pi's configuration validator but obtains the moved
namespace helper from pi-mcp's public entry. Both configuration and runtime paths
verify exact installed SDK/transport versions. Parsing constructs no transports
or credential stores; evaluating the public MCP module is no longer avoided.

**Owner-selected defaults:** preserve streaming-only cache warming when no valid
global choice is saved, rather than silently adopting Pi 1.5.1's idle warming.
`lib/sdk-settings.ts` changes only each session's in-memory getter, including
subagents; it never writes operator settings. Explicit off/streaming/idle choices
remain live, and project settings cannot opt an operator into paid warming.

Next 16.4.6 fixes singleton Content-Type forwarding. The owner selected native
compression, so the temporary compressor adapter/preload is removed, not repinned.
Unknown-length small JSON/error bodies may now be compressed; the old application
1 KiB selection is not a wire-level cutoff. Preserve decoded Web bodies, actual
wire gzip and refusal, no-transform, production SSE/media and HEAD/bodyless checks.
The independent pre-framework authentication request-header guard remains.

Pierre's parser now takes `{ throwOnError: true }`, retaining strict patch
refusal. web-push 4 uses named ESM exports; the app uses its namespace, preserving
VAPID configuration and notification semantics. Private jsdom 31 canonicalizes
zero CSS lengths to `0px` and simplifies same-unit `min()` operands. Mounted tests
keep strict values and original geometry, including a separate 400px-cap input;
no production layout is changed to suit the emulator. The shared mount owns the
initial document `pageshow`, and scoped clock fixtures separate jsdom's rendering
interval from application policy timers. Mermaid's new ELK family has its
own source seed, runtime sources and original notices; old PR955 materials are
not relabelled. See [source availability](../public/third-party/SOURCE-AVAILABILITY.md).

Fresh lock-only audits report **9 moderate package findings** in each root/demo
full graph, all in the minimatch lint chain (`GHSA-g3hv-75wg-m249`), and **zero
runtime-only findings**. Private test support reports zero. Counts include affected
parents, not nine independent advisories; TypeScript-eslint's patch does not clear
that chain. No forced downgrade, minimatch-major override or audit suppression is
introduced. Nix retains development modules, so runtime-only classification is not
whole-artifact security clearance.

The exact archive passed ordinary Linux/Node 24.22.2 installation/auth/PTY/source
smoke in an isolated container. The owner explicitly deferred a new native macOS
archive smoke to the publication gate for this bounded local integration; Linux
is not macOS evidence.

Complete Linux acceptance passed **534 core files / 4,638 tests / 14 suites**,
all **26 browser/terminal groups / 61 receipts**, and the genuine Home Manager
VM. The three fresh commands ran separately: core **304s** (12 requested/effective
workers), browser **350s** (four sandboxes) and service **99s**. Core's pre-lifecycle
envelope was 33.0s and test-file window 265.2s; browser support/manifest preparation
was 81.5s/5.0s and group-client window 257.6s; the VM proof window was 20.9s.
Earlier focused runs prepared dependencies, so these are not cold-cache or combined
command timings. A later test-only disposal-capture review fix passed its complete
changed file, support and cleanup controls (**37 tests / 42s**) with current static
checks; unchanged core evidence is not relabelled as a new-tip execution. Exact
package/modules/source/archive output identities match across the snapshots.

Separate demo typegen/typecheck/lint, two search regressions and eight actual-config
lint probes passed (24s after installation). Independent review findings about
rendering-clock handle ownership and exceptional disposal ordering are resolved.
The [maintenance record](plans/archived/2026-11-10_dependency-refresh-plan.md)
binds scope, inputs, failure/control dispositions and limits. Historical results
below are not new acceptance, native macOS evidence, publication or installed-service
activation.

## Security/runtime maintenance (2026-11-07; historical baseline)

The 2026-11-07 dependency baseline uses **Next/eslint-config-next 16.4.5** and
**Undici 8.12.4**. The [Next release](https://github.com/vercel/next.js/releases/tag/v16.4.5)
fixes seven moderate advisories; the [Undici release](https://github.com/nodejs/undici/releases/tag/v8.12.4)
fixes six vulnerabilities, including a high-severity redirect/cache issue. This
supersedes the earlier 8.12.3 security disposition below. Registry audits reported
no runtime matches before this update, but that did not establish absence of the
subsequently reviewed upstream issues. Updating dependencies is not a claim that
every advisory was reachable in Brabbler.

Pi remains **1.5.0**. The direct Undici pin and exact
`@earendil-works/pi-coding-agent@1.5.0 → undici: $undici` override resolve both
modular consumers to **8.12.4**. This is a reviewed downstream exception to the
SDK's exact 8.12.3 declaration, not an upstream manifest change. Startup requires
the new resolution; the twelve-target environment patch, SDK manifest/helper
fingerprints and 83-entry standalone exclusion are unchanged. Keep the pre-framework
request-header guard; a Next version bump alone does not retire that boundary.

### Next compression lifecycle

The temporary 16.4.5 compressor profile is retired by the 16.4.6 update above.
The earlier failure, retraction and exact guarded workaround remain recorded in
the [historical maintenance plan](plans/archived/2026-11-07_runtime-maintenance-plan.md).
On future Next upgrades, recheck Web-response framing, header representation and
native compression through the real HTTP fixture, launch checks and installed
catalogue/detail browser bridge, then complete all three Nix acceptance levels.
Do not restore precompressed Web response bodies or weaken the separate request
header guard. Native compression may include small unknown-length responses;
no-transform, decoded bytes, gzip refusal, SSE/media and bodyless framing remain
explicit obligations.

Nixpkgs advances to `1d060086d60cb76a40cf37109f979d88a5bd6396`, and Home Manager to
`2c0c1f01521469cf0271180c453c79782d53c2f6`, retaining `nixpkgs.follows`. Their selected
Chromium/Git/Python definitions advance to **156.0.8078.79 / 2.56.0 / 3.14.8**.
The selected runtime remains **Node 24.21.0**, from the ordinary refreshed
Nixpkgs recipe, without equivalent Node-core security backports. The maintainer
explicitly deferred the Node 24.22.2/shared-Brotli update after stopping its partial
source build. No runtime overlay or successful Node-build claim is included;
refreshing these flake inputs is not a Node security update.

The deferred Node/shared-Brotli implementation is superseded by the upstream
recipe selected above; complete candidate acceptance remains its verification
gate. The interrupted older source-build trial remains historical and supplies
no finished-runtime evidence.

Root/demo use **Tailwind and its PostCSS adapter 4.3.5**, **PostCSS 8.5.32**,
**KaTeX 0.19.1**, **ESLint 10.14.0** and **typescript-eslint 8.72.1**. Root additionally
updates **remark-cjk-friendly 2.3.4** and **semver 7.8.6**. Matching native/platform
packages, Lightning CSS 1.33.0, magic-string 1.4.5 and the CJK serializer move through
their owning declarations. The root lock adds a nested SDK semver 7.8.5, preserving
that upstream exact pin rather than overriding it. Existing licenses remain in
their families (including Lightning CSS MPL-2.0); inspect actual redistribution
and retain notices as described below.

The eight coordinated Pi packages, TypeBox 1.3.27, native PTY, TypeScript 6.0.3,
Node-24 typings, Mermaid/ELK, Pierre, Playwright, private jsdom and web-push remain
held. Latest lint parents still request minimatch 10.2.6: updating ESLint does not
fix the ten known moderate lint-chain matches. No minimatch-major override, forced
peer resolution, lint suppression or security-clean claim is introduced. Existing
ESLint-plugin peer-support exceptions and the KaTeX adapter override remain.

The settled maintenance candidate passed complete fresh Linux Nix acceptance:
**529 core files / 4,495 tests / 14 suites**, all **26 browser/terminal groups /
60 receipts**, and the genuine Home Manager deployment VM in **404 seconds**.
Four core workers/four browser sandboxes overlapped; available RAM was below the
43-GiB twelve/four admission estimate. Preparation, execution windows, exact inputs,
retained failures and proof limits are recorded in the
[maintenance record](plans/archived/2026-11-07_runtime-maintenance-plan.md).
The later archival/status update is not a new application-suite run.

## Pi SDK 1.5.0 compatibility checkpoint (2026-11-07)

The four direct Pi pins and all coordinated packages resolve exactly **1.5.0**:
agent-core, ai, coding-agent, tui, codemode, mcp, telemetry and the newly introduced
**pi-schema**. That SDK-only checkpoint left Node 24.21.0, TypeScript 6.0.3,
native PTY, flake inputs and the independent demo lock unchanged. TypeBox **1.3.27**, already used by the
SDK, is now an explicit runtime dependency: ordinary SDK consumers import `Type`
from `typebox`, not pi-ai. The SDK's extension loader still aliases legacy imports
for external extensions.

Tool arguments now use pi-schema's JSON Schema validation and coercion, including
optional-null removal and singleton-to-array conversion for plain JSON Schema/MCP
tools. TypeBox-only refinements, codecs, JavaScript-only types and registered custom
formats are not validation boundaries. Brabbler's schemas use ordinary JSON Schema;
execution-time policy, permission and action-dependent checks remain required.
Validation diagnostics use the new SDK wording.

At that checkpoint, upstream coding-agent pinned fixed **Undici 8.12.3**. The
application used the same direct pin, and the old 1.4-only override was removed
rather than forcing an older library. The later security update above supersedes
that resolution. The exact twelve-target environment patch and private MCP version
guards are rebased to 1.5. The standalone CLI/bundle remains unsupported and excluded
from this owned installation; its new **83-entry** inventory is fingerprinted in
full. This exclusion is a support boundary, not a claim that 1.5's bundle retains
the old Undici vulnerabilities. Six patch targets changed upstream; the exec and
browser recipes preserve the new output-cap implementation and root working
directory respectively. See [installation policy](sdk-command-environment.md).

Other dependency changes are SDK-required minimatch **11.0.3** and its
`@isaacs/nonrecursive-glob-match` **1.1.0** dependency (BlueOak-1.0.0); pi-schema is
MIT. Unrelated resolved versions are preserved. A fresh lock-only public npm audit
reports **10 moderate package findings**, all through the unchanged development
minimatch **10.2.6** lint chain (`GHSA-g3hv-75wg-m249`). The same-registry base audit
reports 11, including the old SDK parent; the upgraded SDK uses fixed minimatch.
The corresponding `--omit=dev` audit reports zero findings. No forced downgrade,
new blanket override or audit ignore is applied. Nix retains
development dependencies, so development classification is not artifact absence
or whole-service security clearance. Revisit the lint chain on its next maintenance
pass; older clean-audit counts below are dated evidence.

Adopt upstream incremental argument parsing, UTF-8-safe/capped `pi.exec()` output,
summary OAuth/thinking/context-edit fixes, session-write rollback and catalog
updates. Package-install failures are now reported as extension warnings while
other packages continue loading; successful session creation is not proof that an
external permission extension loaded. No new session format is introduced (JSONL remains v3). Catalog changes are not
live-provider entitlement evidence. Preserve account-local runtimes, explicit tool
pins, native worker retirement and the session-local Codex speed adapter; external
extensions need their own review. Installed-service activation and publication are
not part of a dependency update.

The settled 1.5 candidate passed complete fresh Linux Nix acceptance: **528 core
files / 4,483 tests / 14 suites**, all **26 browser/terminal groups / 60 receipts**,
and the genuine Home Manager deployment VM in **488 seconds**, including in-run
realization. Four core workers/four browser sandboxes overlapped; available RAM
was below the twelve/four admission estimate. Exact input identities, preparation
and execution intervals, the initial focused assertion failure and proof limits
are recorded in the [upgrade record](plans/archived/2026-11-07_pi-sdk-1.5-upgrade-plan.md).
This is synthetic Linux acceptance, not a new portable macOS smoke or live-provider
certification.

## Brabbler 0.1.0 release checkpoint (2026-10-28)

This checkpoint supersedes older present-tense advisory counts below; dated
maintenance evidence remains historical, not a new candidate run.

The coordinated Pi SDK remains **1.4.0**. A parent/version-scoped npm override
`@earendil-works/pi-coding-agent@1.4.0 → undici: $undici` resolves its modular
Undici to the existing direct **8.12.2** pin, instead of the upstream exact 8.10.2.
This is a reviewed downstream compatibility exception, not upstream's declaration.
The lock solver removed only the affected nested entry; no unrelated resolution
changed. The Nix cache hash was regenerated from actual realization.

The affected 8.10.2 range had these eight advisories (8.x fixes from 8.12.2):
`GHSA-4qv8-2p9j-2685`, `GHSA-f72v-6w45-q472`, `GHSA-xjj6-f33q-929c`,
`GHSA-4w7w-5xrc-9h26`, `GHSA-2m5v-pch6-74hx`, `GHSA-qrxm-fqhp-jwvm`,
`GHSA-9fm3-97px-rjf6`, `GHSA-55wc-3pg8-jfw6`. The last five were additional to
our older three-ID review. An override does **not** rebuild the SDK's affected
standalone bundles. The owner therefore approved exact-inventory exclusion of
SDK `dist/bundle/` and its CLI link from Brabbler-owned installations. Installation
and read-only startup verification live in `bin/sdk-runtime-policy.js`; no shared
or separately installed upstream Pi CLI is modified. See [release scope](release.md).

The earlier braces `GHSA-vfj7-8cjw-p6xm` and sprintf-js
`GHSA-hp3w-g68c-fv3c` records were withdrawn on October 23 and October 22,
respectively. Their absence is **not** an upgrade fix. Existing defensive boundary
tests remain useful; do not add blanket audit ignores or downgrade the SDK.

Fresh public `npm audit --json --package-lock-only --ignore-scripts`, full and
`--omit=dev`, completed for root and demo with **zero reported findings**, exit 0,
on 2026-10-28. Empty user/global configs and isolated environment/cache were used.
Root lock SHA-256: `9ce2e04f8d75aac6f999b2ea04b9f6da97d1691c14a9d9699b6f773ab05d60cf`;
demo: `d5cba47655563f060e0caa4fd7dc16e8ee675dac3695cbc6ca48cd21822a2dcd`.
This is registry advisory matching, not whole-artifact security/license clearance.

Portable distribution uses the prebuilt archive as its **own application root**:
extract, then `npm ci --omit=dev`. npm ignores a dependency package's overrides,
so direct installation of Brabbler into another npm project is unsupported and
was correctly refused by the SDK guard in the first portability spike. The
archive's generated shrinkwrap preserves the reviewed root lock. A subsequent
clean non-Nix Linux/Node 24.21.0 spike passed install, SDK checks, auth and HTTP PTY;
final candidate acceptance and native macOS verification remain separate gates.

## Renderer and HTTP follow-ups

Source/fence highlighting continues to use locked `react-syntax-highlighter` **16.1.2**, with no new parser/highlighter library, direct transitive dependency, manifest/lock/hash or toolchain change. Lazy loading uses its own `dist/esm/prism` entry; synchronous rendering uses `dist/esm/prism-light` and `dist/esm/create-element`. Same-core registration, aliases, escaped failure behavior and deep-import packaging are regression/production-package acceptance obligations on future dependency upgrades. The shared grammar import is not a source-content cache. No new-library maintenance exception is introduced.

The root app pins runtime `remark-cjk-friendly` **2.3.4** (parse-only extension) and direct development `@types/mdast` **4.0.4** for CJK emphasis/autolink compatibility. Currency safety wraps remark-math tokenization rather than rewriting source, preserving code/escapes/source coordinates. Root manifests/lock and the Nix npm-cache hash move together. The original renderer port left SDK, native PTY and flake/toolchain pins unchanged; the input refresh above is separate. The static demo retains its independent renderer sources/manifests; this is an application port, not a demo redesign.

`instrumentation-node.ts` reads global `httpIdleTimeoutMs` once at startup using SDK-compatible agent-directory resolution and a nonblocking regular-file reader. Missing/invalid settings keep the default; numeric zero or `disabled` disables idle header/body timeouts. Project settings cannot change this process-wide startup setting. Undici 8.12.4 explicitly uses CONNECT for proxied HTTP as well as HTTPS and a **2,000 ms address-family attempt window**, not a total connection deadline. Keep error listeners, fetch-override preservation and once-only configuration. Synthetic tests exercise CONNECT, stalled-body timeout, NO_PROXY and option propagation; native SDK parity tests resolve the agent directory without inspecting operator settings.

A historical `npm audit --omit=dev --json` on the follow-up lock reported **3 moderate runtime findings** in the Mammoth/argparse/sprintf-js chain. That dated result is superseded by the release checkpoint above, including advisory withdrawals; it is not the current count or a security-clean claim.

## Runtime classification and locking

The root manifest declares the 13 shipped renderer/preview libraries as runtime
`dependencies`: ansi_up, katex, mammoth, mermaid, react-markdown,
react-syntax-highlighter, rehype-katex, rehype-raw, rehype-sanitize,
remark-frontmatter, remark-gfm, remark-math and remark-cjk-friendly. Demo already classified its shared
renderers this way. Types, compiler/lint tooling, CSS build tooling and Playwright
remain development-only. Moving classification preserves resolved versions but
adds these packages and their transitives to downstream production npm installs.
Nix retains development modules (`dontNpmPrune`), so this is not a packaging or
launcher redesign. Release-time artifact checks still apply.

Keep proper-lockfile **4.1.2** despite its low release frequency. Account/auth,
preferences, activity, project trust and plugin settings rely on its async/sync,
retry and stale-lock semantics. Credential writes share the SDK's auth-file lock
protocol; the SDK uses the same package/version. Release age alone does not
justify a replacement. Any future replacement must prove cross-process and SDK
interoperability, including the existing stale-delete/concurrent-login regression.

## Pi SDK 1.4.0 compatibility

The four direct Pi package pins and coordinated MCP, codemode and telemetry
packages resolve exactly **1.4.0**, without older SDK copies. Selective lock-only
resolution uses strict engines and disabled lifecycle scripts; no force flags,
new overrides or peer edits are needed. The existing ESLint peer warnings remain
as documented below. The only added external resolution is pi-tui's
`marked-cjk-friendly` **0.1.2** (MIT, Node >=18, peer marked >=15); all other
external resolutions are unchanged. Demo has no Pi dependency and retains its
independent manifests/lock. Node 24.21.0, TypeScript 6.0.3, native PTY, locking/math
pins and flake inputs are unchanged.

The exact twelve-target [child-environment patch](sdk-command-environment.md)
and both private MCP version guards move together with the SDK. Their reviewed
upstream helpers retain their interfaces; neither a broad version bypass nor a
new engine is needed. Native owners now abort already-admitted queued executions
on retirement and drain their results before disposal. This is not worker-exit
proof; SDK capacity remains held until actual exit. Public tree navigation also
reapplies the session-wide explicit builtin pin without reactivating SDK-inactive
extensions. These host boundaries have real native red/green regressions.

SDK 1.4 removes fixed compaction/branch-summary output caps; model/context limits
apply instead. Compaction reserve still controls its trigger, and branch reserve
still controls input-history selection. Larger possible summaries are not a
cost/latency guarantee. Truncated recovery persists paired assistant/result
omissions while retaining raw history; the JSONL v3 format and session-manager
implementation are unchanged. Responses tool updates can retain removed
declarations on the wire; execution remains constrained by current host/SDK
admission. Retry/413 and blank-tool-output fixes are adopted without changing host
account/catalog or Codex speed policies. No changed Pi-AI telemetry/transcript/
user-agent API consumer was found in the repository; external extensions require
their own compatibility review. Upgrade checks use synthetic providers/transport,
not live entitlement or cache-hit measurements.

The 2026-10-27 combined candidate passed complete Nix acceptance: **525 core files /
4,307 tests**, **26 browser/terminal groups / 59 receipts**, and the genuine Home
Manager deployment VM in **441s**, with twelve core workers/four browser sandboxes.
The [archived execution record](plans/archived/2026-10-27_pi-sdk-1.4-upgrade-plan.md)
retains exact candidate/source/package identities, phase intervals, failed runs and
review limits. This is synthetic acceptance, not host deployment or live-provider
certification.

A fresh 2026-10-27 lock-only `npm audit --json` reports the SDK's unchanged nested
Undici **8.10.2** for [EventSource parser memory growth](https://github.com/advisories/GHSA-4qv8-2p9j-2685),
[SRI algorithm-token bypass](https://github.com/advisories/GHSA-f72v-6w45-q472) and
[excessive content-encoding error handling](https://github.com/advisories/GHSA-xjj6-f33q-929c).
The highest severity is high; coding-agent is also reported as an affected parent.
That nested resolution was already present with SDK 1.3. The root application's
Undici **8.12.2** is fixed for those ranges. Modular SDK `http-dispatcher.js`
loads the nested library but its dispatcher/global-fetch installation is invoked
by standalone CLI/RPC entrypoints, not the maintained embedded session path; Pi
Desk's own instrumentation/dispatcher uses the root library. This bounded import/
call review is not whole-artifact or arbitrary-extension reachability proof.
Retain the nested advisory and reassess on the next SDK/dispatcher change rather
than applying npm's suggested SDK downgrade or an unreviewed override. The older
braces/sprintf-js matching below describes its dated checkpoint, not this fresh
audit's results; no security-clean claim follows from either scope.

SDK 1.2.0 introduced personalized OpenRouter catalogs via `/models/user` and
persisted model lists, limits and prices. Additional accounts continue to require
both credentials and a catalog store bound to the same
immutable complete account-ID snapshot, never reuse or seed from the Pi-default
store. `lib/account-model-runtime.ts` owns this boundary; ordinary Pi-default
routes retain CLI-compatible storage. See [Model/account contracts](model-internals.md).

Focused regressions extend `lib/provider-accounts.test.mjs` and
`lib/model-catalog-refresh*.test.mjs`: synthetic disk-backed A/B/default catalogs,
offline reopening, pending-login ownership, refresh joining/serialization and
metadata-only invalidation. All catalog HTTP is stubbed; these tests do not replace
parent-owned static, session, browser, terminal or plugin acceptance on SDK upgrades.

The 1.3 review found no required application API migration. Account/catalog,
preflight/disposal, resource discovery and native Codex tier-pricing implementations
remain compatible; keep the guarded launch lifecycle and reported-`fast` pricing
shim rather than removing them on a version-number assumption. All seven packages
retain Node **>=22.19.0**, MIT licensing and their external dependency declarations;
coordinated internal Pi edges are now exact **1.3.0** instead of `^1.2.0`.

Notable upstream behavior changes:

- Resumed default-tool sessions restore their transcript tool loadout. Explicit
  persisted Brabbler tool selections and Chat-only restrictions still take precedence.
- Ambiguous model scopes can include multiple providers with warnings; Brabbler's
  stricter exact-ambiguity rejection remains intentional. The settings editor
  reflects both SDK matches for repair; disabling one writes an explicit surviving
  reference with its thinking pin intact. The migration regression checks both
  owners, ambiguous-start refusal, exact repair and the last-model guard.
- Malformed complete tool arguments carry `argumentsError` and are refused before
  execution instead of executing a partially parsed prefix. Cross-model reasoning
  is omitted from outgoing provider context; saved history is not rewritten.
- Codemode defaults to **two live workers across sessions per SDK module
  instance**, counting cancelled workers until actual exit. SDK 1.4 queues at
  capacity for up to 60 seconds (or a shorter script deadline) and exposes
  `PI_CODEMODE_MAX_WORKERS` for explicit operator configuration. The host does not
  raise that limit; cancellation acknowledgement is not worker-settlement proof.
- Kimi Coding now uses OpenAI Chat Completions with a default endpoint ending in
  `/coding/v1`; custom base-URL overrides must include `/v1`. OpenCode's bundled
  endpoints move from `/zen` to `/inference`. No local settings or credentials are
  inspected or rewritten by the upgrade.

A fresh root advisory match after the SDK update still returns only the two
braces/sprintf-js records below, with no Pi-package match. This is not live-provider,
exploitability or complete artifact-license certification. Existing context tests
cover change detection but not an independently asserted complete discovery-order
plus Chat-only provider request; wire/SSE tests do not join a real partial tool
stream and reconnect in one regression. These remain bounded coverage opportunities,
not observed SDK failures or reasons to weaken the existing acceptance baseline.

## Compatible maintenance pass (2026-10-16)

Root/demo resolve coordinated Next and eslint-config-next **16.4.2**, React and
react-dom **19.3.1**, and js-yaml **5.5.0**. Root additionally resolves Undici
**8.12.2** and Playwright **1.64.1**. Ordinary selective npm updates refresh the
allowed transitive graph, including Shiki **4.5.0**, Zod **4.6.7** and JSZip
**3.10.2**, without force/legacy-peer-deps flags or new overrides. Selection
excluded the SDK family: published caret ranges would otherwise admit SDK 1.3
transitives despite the four direct 1.2.0 pins. Its seven-package **1.2.0** hold
was subsequently superseded by the separately authorized coordinated **1.3.0**
upgrade described above.

Next 16.4.2 includes the 16.4.1 security fixes and further bundler fixes; React
and Undici updates include transport/security hardening. The YAML update also
rejects invalid unquoted punctuation-leading scalars and advances its argparse
dependency. These are normal package changes, not proof of complete security.
No application API migration or lint-rule suppression is intended by this pass.

Nix inputs stay on their existing tracks: nixpkgs advances to
`55bfb4d7437bd4e09ab7cba58a43bd68eb310044`, Home Manager to
`640725978b99076e18e069f6e7d2959124584f8f`. Node remains **22.23.3**; Chromium
advances within 155 from **155.0.8059.39** to **155.0.8059.79**, including published
security fixes. Home Manager's stricter `useGlobalPkgs` validation does not require
a change to this project's VM/service configuration; `home.stateVersion` is not
raised. Updating this project lock does not update any installed host Nix daemon
or activate a host service. Chromium 155 remains an executable override rather
than Playwright's bundled Chromium 156; complete packaged browser acceptance owns
compatibility, not a matching-major assumption. Upstream Chromium already has
further fixes beyond this Nix channel's package.

### Pre-framework authentication boundary (2026-10-20)

The Next **16.4.2** checkpoint showed a proxy-middleware bypass for a matching build-ID revalidation header. The application does not rely on a distributed build ID as an authentication secret: supported serving entrypoints preload `bin/request-header-guard.js` to reject that unused external protocol before framework dispatch, without modifying immutable packages. This mitigates the application exposure, not the dependency implementation itself. On Node/Next upgrades, review the scoped HTTP/HTTPS dispatch wrapper and Next's reconstruction of dev-worker preload options; preserve the propagation and genuine installed-package regressions. Bare dependency-level/custom serving omits this boundary. See [ADR 0026](adr/0026-request-and-file-reference-boundaries.md).

### Remaining version choices

At the registry checkpoint, **36/43 root** and **25/27 demo** direct dependencies
matched npm's latest tag before the separate SDK upgrade. The four root Pi SDK
holds (1.2.0 versus 1.3.0) are now resolved. Remaining deliberate choices are
native PTY's tested 1.2.0-beta.15 rather than a downgrade to stable 1.1.0, Node 24
typings rather than Node 26, and TypeScript 6 rather than 7. Keep proper-lockfile
4.1.2 and the tested KaTeX exception described below. Older transitives constrained
by parents or major ranges are not an
instruction to add overrides or replace working libraries. Later registry
releases require another inventory, not a perpetual-currentness claim.

## Node 24 and TypeScript 6 baseline

The Nix development, update, package, core/fresh-runner and VM fixture
toolchains use **Node 24.22.3** from the selected upstream Nixpkgs recipe,
including shared Brotli 1.2.1. The package and native modules share that runtime,
including a fresh node-pty rebuild. Core's fail-closed runtime-major check requires
**24**, not a permissive 22-or-24 fallback. The launcher and root/demo manifests
require **Node >=24.0.0**; the portable smoke workflow independently selects **24.22.2**. This
intentionally ends the app's advertised Node 22 baseline rather than pairing Node
24 typings with a promise of Node 22 support. Actual complete acceptance targets
the pinned Linux runtime, not every newer version accepted by the minimum check.

Root/demo resolve **@types/node 24.19.5**, **TypeScript 6.0.3** and its Node-typing
support dependency **undici-types 7.24.6**. The original Node/TypeScript adoption
left runtime libraries, SDK/native PTY/locking/math pins, ESLint rules, TypeScript
configuration, Nix inputs and Home Manager state version unchanged. The later
maintenance above refreshes selected libraries and inputs, not that compiler contract. Ordinary engine-strict npm
resolution needs no force/legacy-peer-deps flags or changed peer declarations.

The Node-only trial preserved TypeScript 5/Node 22 typings; its static checks and
28 selected SDK/runtime cases passed. The independent compiler-only trial preserved
Node 22/its typings and passed root typegen/typecheck/lint plus eight real-config
lint probes; its separate demo install, asset preparation, static checks and ten
regressions passed with the existing unused-locale warning. These are focused
experiments, not complete acceptance of the combined adopted candidate. Current
commands and complete acceptance remain owned by [Testing](testing.md).

## Lint compatibility and deferred compiler major

**Earlier ESLint 10 hold withdrawn after verification:** root and demo resolve
ESLint **10.14.0** with Next **16.4.5** presets; existing lint configuration and
rule settings are unchanged. The earlier hold
treated plugin peer-range exclusions as a runtime blocker; that conclusion was
too strong. Next documents ESLint 10 compatibility and supplies compatibility
adapters. Normal npm installation and clean `npm ci` reproduce the lint toolchain
without force or legacy-peer-deps flags, changed peer declarations, overrides for
ESLint, or disabled rules.

This remains a **plugin peer-support exception**: eslint-plugin-import 2.32.0,
eslint-plugin-react 7.37.5 and eslint-plugin-jsx-a11y 6.10.2 exclude ESLint 10 from
their published peer ranges, so npm emits peer warnings. Next's compatibility
support and local verification do not change those upstream declarations or
certify every rule. Revisit the exception when the plugins publish native support;
do not suppress warnings or replace the preset solely to remove metadata lag.
Existing React Hooks rule settings are unchanged by this upgrade.

`lib/eslint-compatibility.test.mjs` exercises the actual selected project config,
not a reduced test preset: invalid accessibility attributes, missing image text,
React keys and conditional Hooks, anonymous exports, explicit TypeScript `any`,
Next image checks, and a clean typed-JSX control. The root sandboxed Nix core suite
discovers it automatically. A focused root run is
`nix run .#test -- core --file lib/eslint-compatibility.test.mjs`.
Run it independently against the demo's installed dependencies from `demo/` with
`node --test ../lib/eslint-compatibility.test.mjs`; that separate demo-maintenance
probe is not an alternative application-acceptance path. Both projects retain
their original file selection and enabled rule options in the migration comparison.
See [Next's ESLint guide](https://nextjs.org/docs/app/api-reference/config/eslint).

**TypeScript 5 hold withdrawn; TypeScript 7 remains deferred:** typescript-eslint
8.72.1 declares TypeScript `>=4.8.4 <6.1.0`, which includes the adopted **6.0.3**
but excludes 7. Root/demo compatibility trials required no source changes, compiler
suppression or lint-rule changes. TypeScript 7 still needs a separate migration
assessment, not a declaration that it necessarily fails. Node types now follow the
selected **Node 24** runtime; js-yaml 5 supplies its own types, so external YAML
typings are unnecessary.

## Advisory disposition (2026-10-16)

After the compatible update pass, a fresh public npm bulk-advisory query against
every resolved root/demo version still found **two root records across two
packages**, and **one demo record**. The earlier Next, js-yaml, KaTeX, DOMPurify,
sharp, source-map-js and brace-expansion matches are absent from these candidate
lockfiles. This is advisory matching, not a
complete security audit or proof of absence of vulnerabilities.

| Remaining package | Scope | Disposition |
| --- | --- | --- |
| braces 3.0.3, [GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm), high | Both locks; development-only micromatch path, physically retained by Nix | Deeply nested attacker-controlled pattern strings can exhaust recursive AST walkers. Latest 3.0.3 remains affected (`<=3.0.3`), with no fixed release identified. Current Next lint configs omit the `settings.next.rootDir` setting that invokes this glob path. Retain the advisory; this is not a patched parser or a general untrusted-pattern safety claim. |
| sprintf-js 1.0.3, [GHSA-hp3w-g68c-fv3c](https://github.com/advisories/GHSA-hp3w-g68c-fv3c), moderate | Root; Mammoth's nested argparse dependency, runtime-classified and physically present | Attacker-controlled format strings can supply unchecked numeric precision, causing `RangeError` and potentially aborting an uncaught operation. Latest 1.1.3 remains affected (`<=1.1.3`). Mammoth's conversion library does not load its CLI argparse/formatter branch; no preview-to-format-string path was found. Retain the advisory rather than calling the package fixed or audit-clean. |

The braces path in both locks is `eslint-config-next → @next/eslint-plugin-next
→ fast-glob → micromatch → braces`; upgrading the Next preset did not remove it.
The sprintf-js path is `mammoth → argparse → sprintf-js`. Neither library is a
direct application dependency. Development-only classification does not establish
absence from Nix's dependency output, which deliberately retains dev modules.
### Version-scoped reachability review (2026-10-16)

The actual root chain is Mammoth **1.13.0 → nested argparse 1.0.10 → sprintf-js
1.0.3**. The separate root argparse **3.0.3** used by js-yaml has no sprintf-js
dependency. Mammoth's Node `lib/index.js` conversion entry does not load argparse
or sprintf-js; only its separate `bin/mammoth` CLI imports the parser. The app's
single Mammoth import in `app/api/files/[...path]/route.ts` invokes `convertToHtml`
with a selected file and fixed image/external-access options, never CLI arguments
or a formatter template. Document text, filenames and embedded Mammoth style maps
are converter/parser inputs, not sprintf format parameters. Percent characters
inside substituted values are not recursively interpreted as format strings.

A bounded child-process probe converted two tiny stored-ZIP DOCX inputs, including
a successfully applied embedded style map, while interception refused any argparse
or sprintf-js load. Neither branch was requested during conversion. Separate
positive interception controls refused both modules before executing them. No
vulnerable precision payload or real formatter call was used. This corroborates
the inspected library/CLI separation, not all possible documents, bundler outputs
or independent consumers. The 10 MiB compressed-file gate, external-file restriction
and preview CSP are not claimed as advisory-specific defenses or ZIP-bomb bounds.

For braces, the installed runtime reverse-dependency closure is the single Next
lint chain above; package-author development metadata (for example Mermaid's own
micromatch devDependency) is not a consumer runtime edge. Within the installed
Next lint plugin, only `no-html-link-for-pages` uses `getRootDirs()`. That helper
calls fast-glob solely for explicitly configured `settings.next.rootDir` strings
or string-array entries. Both tracked root/demo configs leave it absent, so the
ordinary cwd is returned literally without glob parsing. Filenames and JSX hrefs
are used as path/matching data, not fed back as brace-pattern templates.

`lib/dependency-advisory-boundary.test.mjs` persists both isolated probes with
small in-memory fixtures, positive interception controls, a child memory/output
cap and a short timeout. Hooks live only in the probe children, never production.
These tests guard the observed boundaries and must be reviewed on dependency
upgrades; they do not test vulnerability payloads or certify unrelated consumers.

A bounded helper probe confirmed zero glob calls for a literal cwd containing
shallow braces. Harmless explicit string/array settings triggered the stubbed glob
export as positive controls; no real glob or recursive brace parser was executed.
This confirms the configuration gate, not a repaired parser. Keep future rootDir
patterns trusted and bounded; input length and expansion range limits alone do
not establish nesting-depth safety.

**Disposition:** affected installed packages remain tracked, but no ordinary
HTTP/preview/session/file-content path to either vulnerable input was identified
under these exact sources/configs. No audit ignore, forced override, lint-rule
removal, library replacement or runtime-module pruning is warranted solely by
these findings. Agents' arbitrary shell commands, executable lint configs,
extensions/plugins and other consumers can intentionally invoke installed parsers;
those are separate trust scenarios, not automatic unauthenticated app-input paths.
Reassess after dependency/config/import or packaging changes. This is bounded
source and sentinel evidence, not a whole-service security audit, formal proof,
live deployment observation or complete bundled-code inventory.

This guide owns revisiting these two exposures and deferred majors on dependency
refreshes. Do not add blanket audit ignores or call this candidate audit-clean.
Nix input vulnerabilities and complete distributed-artifact review are separate.

## Redistribution licenses

Lockfile classification is not a license exemption. Root, Nix and demo artifacts
need notices based on what is actually redistributed, including bundled code.
Preserve MIT/ISC/BSD copyright/license texts and Apache licenses/applicable NOTICE
material. Notable expressions include Mammoth BSD-2-Clause, JSZip
`MIT OR GPL-3.0-or-later` (use MIT), DOMPurify `MPL-2.0 OR Apache-2.0` (use
Apache-2.0), and Pako `MIT AND Zlib` (both obligations). Argparse 3 records
**PSF-2.0** as an attribution correction; preserve applicable Python/PSF notices
for shipped copies rather than treating the old lockfile label as authoritative.

Review source-availability obligations for MPL components (including web-push and
Lightning CSS) and LGPL source/relinking obligations for redistributed libvips.
Mermaid **12.4.1** resolves elkjs **0.12.1** and uses ELK by default; it is not an
unused optional engine in Brabbler. ELK/elkjs declare EPL-2.0 OR GPL-3.0-or-later;
continue the EPL option and retain secondary-license notices plus EMF-GWT's
independent EPL-1.0 notices. The separate checksummed `brabbler-sources` output
supplies upstream-declared ELK 0.12.1, editable elkjs/build sources, declared
runtime source JARs and source-bearing GWT adapters. No PR955 patches apply.
Publishing provenance does not identify the worker's external compilation inputs;
that documented limit is not a legal certification or independent regeneration.

The inspected application archive externalizes web-push and contains neither
Lightning CSS nor libvips native payloads; trace references alone are not payload.
Reassess if an artifact actually redistributes them, including any separately
published Nix/native closure. `images.unoptimized` or optional feature use alone
would not prove absence. The archive ships a human-readable notice, full legal
texts, a build-dependency notice collection (which can include unbundled packages)
and its exact source locator/hash. Verify the final packed bytes and served paths,
not only the first-party/asset notices or lock labels.
[Release](release.md) owns final artifact inspection; no full license-compliance
certification or production artifact review is implied by development acceptance.

## Mermaid migration

Root/demo resolve Mermaid **12.4.1**, which fixes hangs in several diagram
types. Its Node >=22.12 requirement fits the application's >=24.0.0
requirement. Only Mermaid's resolved version changes: keep DOMPurify **3.5.1**,
elkjs **0.12.1**, the matching ELK source asset and the existing renderer
configuration. Desktop/mobile browser coverage exercises math, themes,
source/preview, zoom, SVG exports, polling and live diagram updates. This does
not certify every Mermaid diagram grammar or optional layout engine.

## KaTeX compatibility exception

Both manifests pin KaTeX **0.19.1** and use `"katex": "$katex"` in `overrides`.
This deliberately applies the security-fixed renderer to rehype-katex and Mermaid
as well as the direct CSS/font dependency. Updating only the direct package leaves
vulnerable nested copies. The conditional inherited-trust vulnerability
[GHSA-238p-pmpm-9mq7](https://github.com/advisories/GHSA-238p-pmpm-9mq7)
is fixed from 0.18.2; it requires pre-existing prototype pollution.

This is **outside the adapters' declared upstream ranges**: rehype-katex 7.0.1
requests `^0.16.0`, and Mermaid 12.4.1 requests `^0.18.0`. It is a narrowly tested local
compatibility exception, not upstream support or proof that all formulas work.
Keep the exact pin until adapter releases support a fixed renderer, then remove
the override after verifying every resolved copy and CSS alignment again.

`nix/check-math-dependencies.mjs` persistently guards both independent manifests
and lockfiles without installed modules. `lib/math-dependency.test.mjs` additionally
guards the root renderer/CSS identity, inherited-trust rejection and public API.
MarkdownBody/minimap tests exercise the rehype path. The browser file-preview
fixture adds inline/display/malformed/untrusted math, Mermaid math labels,
light/dark rendering, valid SVG downloads and state-preserving polling. Preserve
raw-HTML sanitization before math rendering and Mermaid `securityLevel: "strict"`.

Focused iteration:

```sh
nix run .#test -- core --file lib/math-dependency.test.mjs --file components/MarkdownBody.test.mjs --file components/ChatMinimap.test.mjs --file components/MermaidBlock.test.mjs
nix run .#test -- e2e --group markdown
```

These are not complete acceptance. Follow [Testing](testing.md) for the final
complete sandboxed core/plugin, browser/terminal and genuine deployment VM baseline.
