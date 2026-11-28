# Architecture and source map

Implementation reference moved from `AGENTS.md`; repository-relative code paths remain unchanged. Read the relevant section before modifying that area. Focused user guides and ADRs linked below retain their existing scopes. [ADR 0042](adr/0042-browser-memory-lifetimes.md) records reader-aware retention, preview disposal and disposable Mermaid realm tradeoffs.

## Architecture

```
Browser                Next.js Server              AgentSession (in-process)
  │                        │                               │
  ├─ GET /api/sessions ────▶ reads ~/.pi/agent/sessions/   │
  ├─ GET /api/sessions/[id] reads .jsonl file directly     │
  ├─ GET /api/agent/running ───────▶ running id snapshot   │
  │                        │                               │
  ├─ send message ─────────▶ POST /api/agent/[id]          │
  │                        │   startRpcSession() ─────────▶│ createAgentSession()
  │                        │   session.send(cmd) ─────────▶│ session.prompt()
  │                        │                               │
  ├─ SSE connect ──────────▶ GET /api/agent/[id]/events    │
  │                        │   session.onEvent() ◀─────────│ session.subscribe()
  │◀── data: {...} ─────────│                               │
```

**Session browsing** (read-only): reads `.jsonl` files through SDK `SessionManager` helpers and `lib/session-reader.ts` — no AgentSession created.
Guided reading appends explicit step context to the current existing composer;
normal Send is a separate action. Recording is retired and old sidecars/browser
recovery remain untouched. [ADR 0041](adr/0041-guided-reading-and-notebook-authoring.md)
and [the notebook guide](review-notebooks.md) own reading and handoff boundaries.

**Sending a message**: `startRpcSession()` in `lib/rpc-manager.ts` creates an AgentSession in-process.

---

## File Map

```
app/api/
  acceptance/route.ts             GET project queue/logs | POST configured managed runs, cancellation and browser configuration/recovery
  sessions/route.ts               GET  list all sessions
  sessions/[id]/route.ts          GET/PATCH/DELETE session
  sessions/[id]/move/route.ts     POST relocate an idle session family to another cwd
  starred-sessions/route.ts        GET list | POST set/import stars
  scratchpad/route.ts              GET/PUT Global/Project notes; selected-project resolution and legacy session compatibility
  activity/review/route.ts         POST acknowledge/import settled completions
  sessions/[id]/context/route.ts  GET ?leafId= — context for a specific leaf
  agent/new/route.ts              POST { cwd, message, toolNames?, provider?, modelId? }
  agent/[id]/route.ts             GET state | POST any command
  agent/[id]/events/route.ts      GET SSE stream
  agent/running/route.ts          GET currently-running session ids
  auth/api-key/[provider]/route.ts POST/DELETE provider API key storage
  auth/login/[provider]/route.ts  GET OAuth/device-code SSE | POST manual code
  auth/logout/[provider]/route.ts POST OAuth logout
  auth/providers/route.ts         GET OAuth and API-key provider lists
  cwd/validate/route.ts           POST validate/select a cwd
  default-cwd/route.ts            POST create ~/brabbler-cwd-YYYYMMDD
  files/[...path]/route.ts        GET file contents for viewer
  home/route.ts                   GET user home directory
  models/route.ts                 GET { models, modelList, defaultModel }
  models/enabled/route.ts         GET/PUT enabledModels switches for the Models panel
  models/refresh/route.ts         POST fetch provider catalogs from pi.dev on demand
  models-config/route.ts          GET/PUT — read/write ~/.pi/agent/models.json
  models-config/catalog/route.ts  GET models.dev pricing presets
  models-config/discover/route.ts POST fetch a configured provider's upstream model list
  models-config/test/route.ts     POST test a configured model/provider
  agent-resources/route.ts        GET scoped desired inventory/actual receipt | PATCH own choice or explicit selected Apply
  plugins/route.ts                GET native package metadata | retired POST actions: 410
  plugins/bundled/route.ts        GET/PATCH existing Built-in features permissions/settings
  skills/route.ts                 GET native loaded skills | retired frontmatter PATCH: 410
  skills/content/route.ts         GET independently admitted selectionKey or legacy loaded-skill Markdown/contained references
  skills/install/route.ts         retired POST: 410; package contents/registration belong to Pi/Nix
  skills/search/route.ts          retired GET/POST: 410
  skills/check/route.ts           retired POST: 410
  skills/update/route.ts          retired POST: 410
  subagents/settings/route.ts     GET/PUT built-in subagent feature setting
  worktrees/route.ts              GET/POST/DELETE git worktrees (explicit local base/tip on creation)
  git/explorer/route.ts           GET worktree-scoped read-only history/commit/file patch and explicit endpoint comparisons
  review-notebook/route.ts        GET bounded declared folder / selected text+byte-digest or binary asset; no writes/discovery
  review-data/route.ts            retired GET/POST: 410 without body/history access
  web-auth/route.ts               GET status | POST login | DELETE logout (browser password)
  plugins/check/route.ts          retired POST: 410
  project-trust/route.ts          GET/POST canonical project resource trust
  sessions/search/route.ts        GET session search
  sessions/[id]/state/route.ts    GET live wrapper state when the session is running
  sessions/[id]/auto-name/route.ts POST generate a session title
  sessions/title-model/route.ts      GET/PUT server-wide title model preference
  sessions/dictation-fix/route.ts    POST correct a dictated composer draft (session or new draft)
  sessions/dictation-model/route.ts  GET/PUT server-wide dictation fix model preference
  terminal/route.ts               POST create a terminal session
  terminal/[id]/route.ts          GET stream | POST input/resize | DELETE kill
  cwd/browse/route.ts             GET browse allowed cwd directories
  app-update/route.ts             GET local version; external update discovery disabled
  file-index/route.ts             GET file list for @-mentions
  git/status/route.ts             GET changed files for a cwd
  git/diff/route.ts               GET diff for one changed file
  provider-usage/query/route.ts   POST provider usage quotas
  push/config/route.ts            GET VAPID public key for push subscriptions
  push/subscribe/route.ts         POST register a push subscription
  tools/settings/route.ts         GET/PUT shell tool settings (PowerShell on Windows)
  native-tools/route.ts           inert global/project MCP catalogue, per-server defaults and optional already-live status

bin/
  next-launch.js       shared installed/npm auth checks and child-process supervision; native agent inheritance
  command-env.js        child hygiene for server login/control fields, preserving public socket and account env
  build-mermaid-renderer.mjs build-time locked Mermaid/CSS asset, isolated package builder or manual dev shell
  patch-sdk-command-env.js install-only exact-version SDK patcher and read-only startup verifier
  sdk-command-env-payload.js twelve modular SDK recipes/original-patched fingerprints and self-contained filter

lib/
  agent-client.ts      typed fetch helper for /api/agent commands
  draft-store.ts       local draft persistence helpers
  scratchpad.ts        bounded personal-note wire contract
  scratchpad-server.ts private locked atomic notes, content revisions and read-only canonical project identity
  scratchpad-client.ts per-note autosave, same-tab recovery and undo/redo ownership
  file-access.ts       allowed file roots for /api/files and worktrees
  file-paths.ts        client/server path encoding helpers
  model-context.ts     managed-model budget draft normalization, clearing and provider routing
  session-usage-reader.ts  non-writing disk usage snapshots; SDK legacy normalization only in memory
  agent-usage.ts       bounded single-flight family usage polling and qualified aggregation
  file-tab.ts          file/view domain types, independent of tab presentation
  file-workspace.ts    pure split geometry, group/view navigation, previews and history
  file-workspace-store.ts current parked snapshots without shell-level scroll notifications
  file-edit-sessions.ts browser-local single-editor ownership; never authorization
  file-drop.ts         client-safe file/directory drop classification and destination routing
  explorer-upload.ts   owned browser upload/preflight/conflict lifecycle and abortable transport
  file-upload.ts       server flat-name/conflict validation and staged filesystem writes
  enabled-models.ts    pure minimal-edit engine for the `enabledModels` pattern list
  enabled-models-runtime.ts  SDK adapter: per-pattern resolution, provider kinds, settings IO
  markdown.ts          shared Markdown pipelines/source-preserving normalization
  markdown-compat.ts   currency/CJK parsing and document-scoped fragment/heading helpers
  message-signatures.ts  copy-on-write browser projection, never provider/durable mutation
  transcript-retention.ts reader-aware live-tail suffix budget and dependency protection
  mermaid-render-client.ts bounded one-realm diagram admission and disposable frame/port lifetime
  mermaid-renderer-entry.ts trusted child-only Mermaid entry, bundled separately from parent application
  subagent-extension-selectors.ts  alias ownership/longest-match grants and conservative denials
  delimited-table.ts   client-safe CSV/TSV parsing and virtual table layout
  node-cli.ts          locate bundled npm-cli.js / npx-cli.js so npm/npx spawn without a shell (Windows npm.cmd)
  npx.ts               retained npx helper; no Skills & extensions install action
  plugin-updates.ts    retained package/version helpers; update-check endpoint retired
  pi-types.ts          local structural types for pi SDK objects
  acceptance/         verified project snapshots, private profiles, durable one-slot coordinator, owned Linux supervisor and session tools
  agent-resources/selection.ts  own Global/Project/Session resolution and group/package gates
  agent-resources/context.ts    canonical native-context, registered-project and own saved-session admission
  agent-resources/catalog-metadata.ts bounded inert producer v1 schema/reader
  agent-resources/catalog.ts    public native inventory + metadata binding, including excluded members
  agent-resources/preferences.ts private locked choices/import receipts and one-time current-own Session copy
  agent-resources/native-import.ts proven first-use Global/Project import; native files remain read-only
  agent-resources/api.ts         canonical inventory/CAS facade, saved child/tool inspection ceilings and Apply admission
  agent-resources/runtime.ts     fixed saved snapshot + public SDK whole-record/skill filtering composition
  agent-resources/live.ts        actual runtime receipts and explicit action seam; no scheduler/save notifications
  rpc-manager.ts      AgentSessionWrapper + registry + startRpcSession + selected explicit resource Apply
  btw-runtime.ts      saved BTW creation/context refresh, creation-time own resource-choice copy
  subagent-runtime.ts child construction/profile snapshot, own choice copy and queue/cleanup/result ownership
  session-reader.ts   SessionManager wrappers + path cache + buildSessionContext adapter
  session-move.ts     staged JSONL relocation + fork/subagent path repair
  starred-sessions-server.ts  server-owned star list + serialized atomic edits
  activity-review-server.ts  durable bounded completion and review ledger
  subagent-settings.ts  read/write ~/.pi/agent/agents/settings.json
  native-resource-defaults.ts pure per-server/Code-mode preferences, legacy fallback and exact-grant projection
  project-native-resources.ts private locked defaults, revisions and repository-incarnation binding
  tool-presets.ts     PRESET_NONE/READ_ONLY/DEFAULT/FULL + getPresetFromTools()
  tool-preset-preference.ts  browser-persisted default for fresh sessions
  types.ts            shared TypeScript types
  normalize.ts        normalizeToolCalls() — field name mismatch between file format and our types
  worktree.ts         project/worktree resolution and git worktree operations
  git-explorer.ts       session-independent bounded selected-worktree history/commit/patch/source reads
  review-notebook.ts    unchanged v1 declarative review schema, literal ranges and read-only references
  guided-review.ts      Markdown-AST manifest/step/evidence parser and bounded package validation
  guided-review-server.ts independently root-authorized bounded regular text/binary snapshots
  guided-review-assets.ts fixed local raster/PDF MIME/signature/byte admission policy
  guided-reader-state.ts activation-local target/step state and bounded exact per-file DiffReviewModel retention
  notebook-step-context.ts bounded explicit step/reference chat context, displayed-definition SHA-256
  notebook-authoring.ts bounded outline/step reads and destination-bound synchronous step saves
  notebook-authoring-extension.ts direct native inspect/update/reference tools with live grant checks
  notebook-tool-policy.ts removal-only read/edit projection for ordinary/child/saved tool selections
  notebook-reference-refresh.ts explicit-map proposals, combined preflight and per-file metadata writes
  notebook-reference-git.ts immutable excerpt/first-parent/endpoint/complete-inventory evidence axes
  git-read-scope.ts    opt-in aggregate read budgets, helper suppression and joined cancellation
  review-handoff.ts    current existing-session composer contract; no session start/send API
  git-graph-layout.ts   adapted MIT active-lane graph layout (see git-graph-layout.LICENSE)

components/
  ScratchpadPanel.tsx native two-editor personal Notes modal
  AppShell.tsx        outer layout + URL/session state + retained terminal tabs
  AcceptancePanel.tsx project acceptance recipes, shared queue/status/logs and explicit controls
  FileWorkspace.tsx   scoped file groups, stable view hosts, routing and responsive projection
  LocalFileLink.tsx   resolved-local-link actions shared by chat and file Markdown
  SessionSidebar.tsx  session tree + FileExplorer
  ChatWindow.tsx      chat composition + completion sound wrapper
  GitExplorer.tsx    local-branch visual history for sidebar-selected worktree
  GitExplorerPanel.tsx  wide graph/detail sidecar beside chat
  GitCommitViewer.tsx  committed-file patches and copy controls inside Git panel, no checkout reads
  CommittedPatchDiff.tsx  split/unified/raw single-file Git renderer using @pierre/diffs
  GitPatchStack.tsx   collapsible file diffs and shared view controls for Explorer/approvals
  BlockingCard.tsx   shared compact bounded shell for live blocking requests
  ChatInput.tsx       input bar + model/thinking/tools/compact controls
  MessageView.tsx     renders one message (user/assistant/toolCall/toolResult)
  BranchNavigator.tsx in-session branch switcher
  ChatMinimap.tsx     scroll minimap alongside the message list
  MarkdownBody.tsx    markdown renderer
  ReviewNotebookBlock.tsx opt-in lazy pinned source/commit fences, shared explicit guided activation, Explorer navigation
  GuidedReviewReader.tsx explicit Files entry, chapter/step/target navigation, two evidence readers and displayed-snapshot identity
  QuestionFields.tsx  shared presentation/selection for live questions
  FileMarkdownBody.tsx shared stable sanitized file prose/code/link presentation (guided automatic images/cards disabled)
  NotebookBinaryEvidence.tsx selected bounded raster/PDF response owner; typed blob URLs revoked on exit
  NativeDocumentPreview.tsx shared native PDF / sandboxed DOCX presenter, separate from FileViewer lifecycle
  ModelsConfig.tsx    modal for editing models.json (opened from sidebar bottom)
  EnabledModelsSection.tsx  model switches inside ModelsConfig, backed by enabledModels
  ModelContextWindow.tsx  compact managed-model context-budget draft field
  AgentsConfig.tsx    built-in subagent toggle + agent profile editor
  PluginsConfig.tsx   bundled-only Built-in features settings (existing plugin IDs/storage)
  SkillsConfig.tsx    Skills & extensions hierarchy, own scoped choices, saved/actual status and explicit Apply
  SkillInstructions.tsx  independently admitted bounded read-only skill Markdown reader
  DelimitedTable.tsx  row-virtualized CSV/TSV preview in the existing file scroll pane
  TerminalPanel.tsx   retained PTY/xterm with live appearance and touch-key toolbar
  FileExplorer.tsx    file tree inside sidebar
  FileIcons.tsx       file icon helpers
  FileViewer.tsx      file content in a tab
  TabBar.tsx          presentational tab strip for file groups and outer Files/terminals

hooks/
  useAgentSession.ts  messages + streaming + SSE + fork/navigate/reconciliation logic
  useAudio.ts         completion sound + browser AudioContext unlock
  useStreamingSelector.ts  batched subscriptions without parent per-chunk renders
  useTerminalTheme.ts best-effort shared browser terminal palette
  useFileEditSession.tsx per-view binding to shared draft/save ownership
  useDragDrop.ts      shared drag/drop state
  useIsMobile.ts      responsive breakpoint hook
  useTheme.ts         theme state and shared light/dark palette classification
  useFontPreferences.ts browser-local live interface/mono families and base weights
```

---

## CSS Variables (`app/globals.css`)

```
--bg --bg-panel --bg-hover --bg-selected --border
--text --text-muted --text-dim
--accent --user-bg --tool-bg
--font-ui --font-mono --font-ui-default --font-mono-default
--font-ui-weight --font-mono-weight
```
