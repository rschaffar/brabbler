import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { browserInputs, createCoverage, groups, scenarios, selectGroup, validateInventory } from "../e2e/scenarios.mjs";

// Independent inventory transcribed from the reviewed 34ac894 browser suite,
// NOT generated from scenarios/groups. A row records the historical complete
// chain, not a mandate to retain it. Reviewed current step/input dispositions may
// split/retire duplicate work; inputs distinguish locale/storage/height/context.
const oldCoverage = {
  state: ["api-append-accounts@service", "agents-reload@default", "durable-account@default"],
  history: ["reading-chain@legacy-desktop", "reading-chain@legacy-mobile"],
  "extension-dialogs": ["full@legacy-desktop", "full@legacy-mobile"],
  "mobile-sidebar": ["archive-search-restore-move@legacy-mobile"],
  worktrees: ["full@en-desktop", "full@en-mobile-tall"],
  "session-launch": ["full@en-desktop", "full@en-mobile-tall"],
  "running-forks": ["full@en-desktop", "full@en-mobile-tall"],
  "model-speed": ["exercise@en-desktop", "fresh@en-desktop", "exercise@en-mobile-tall", "fresh@en-mobile-tall"],
  trust: ["full@en-desktop", "full@en-mobile-tall"],
  "git-plugin": ["full@en-desktop", "full@en-mobile-tall"],
  appearance: ["full@numeric-wide", "full@legacy-desktop"],
  timestamps: ["full@en-desktop", "full@en-mobile-tall", "full@legacy-desktop", "full@legacy-mobile"],
  "diff-context": ["explorer-then-merge@legacy-desktop"],
  markdown: ["preview-then-line-links@legacy-desktop", "preview-then-line-links@legacy-mobile"],
  "file-edit": ["panel-diff-edit@legacy-desktop", "panel-diff-edit@legacy-mobile"],
  archive: ["inline-restore@legacy-mobile"],
  privacy: ["full@legacy-desktop", "full@legacy-tablet", "full@legacy-mobile"],
  activity: ["worktree-interruption-subagents@legacy-desktop", "worktree-interruption-subagents@legacy-tablet", "worktree-interruption-subagents@legacy-mobile"],
  accounts: ["created-deleted@legacy-desktop", "created-deleted@legacy-mobile", "shared-device@en-desktop", "shared-device@en-mobile-short"],
  questions: ["registration-and-dialog@legacy-desktop", "registration-and-dialog@legacy-mobile"],
  "session-links": ["copy-follow@legacy-desktop", "copy-follow@legacy-mobile"],
  bulk: ["archive-restore-delete@legacy-desktop", "archive-restore-delete@legacy-mobile"],
  move: ["full-picker@legacy-desktop", "full-picker@legacy-mobile"],
};
const oldSelectors = {
  state: "E2E_STATE_ONLY", history: "E2E_HISTORY_ONLY", "extension-dialogs": "E2E_EXTENSION_DIALOGS_ONLY", "mobile-sidebar": "E2E_MOBILE_SIDEBAR_ONLY",
  worktrees: "E2E_WORKTREE_MANAGER_ONLY", "session-launch": "E2E_SESSION_LAUNCH_ONLY", "running-forks": "E2E_RUNNING_FORKS_ONLY", "model-speed": "E2E_MODEL_SPEED_ONLY",
  trust: "E2E_TRUST_ONLY", "git-plugin": "E2E_GIT_WORKFLOW_PLUGIN_ONLY", appearance: "E2E_CHAT_APPEARANCE_ONLY", timestamps: "E2E_TIMESTAMPS_ONLY",
  "diff-context": "E2E_DIFF_CONTEXT_ONLY", markdown: "E2E_MARKDOWN_ONLY", "file-edit": "E2E_FILE_EDIT_ONLY", archive: "E2E_ARCHIVE_ONLY",
  privacy: "E2E_PROJECT_PRIVACY_ONLY", activity: "E2E_ACTIVITY_ONLY", accounts: "E2E_ACCOUNT_ONLY", questions: "E2E_ASK_USER_ONLY",
  "session-links": "E2E_SESSION_LINK_ONLY", bulk: "E2E_BULK_ONLY", move: "E2E_MOVE_ONLY",
};
const expectedScenarios = Object.fromEntries(Object.entries(oldCoverage).map(([owner, chains]) => [owner, chains.map(chain => `${owner}/${chain}`)]));
const currentExpectedScenarios = { ...expectedScenarios,
  state: ["state/api-append-accounts-gzip-v2@service", "state/agents-reload@default", "state/durable-account@default"],
  timestamps: ["timestamps/usage-time-geometry-v3@en-desktop", "timestamps/process-hit-test-v3@en-mobile-tall", "timestamps/usage-time-geometry-v3@legacy-desktop", "timestamps/process-hit-test-v3@legacy-mobile"],
  accounts: ["accounts/created-device-owner-v3@legacy-desktop", "accounts/created-device-owner-v3@legacy-mobile", "accounts/shared-device-owner-v3@en-desktop", "accounts/shared-device-owner-v3@en-mobile-short"],
  "session-launch": ["session-launch/feedback-and-independent-native-v3@en-desktop", "session-launch/independent-native-compact-v2@en-mobile-tall"],
  trust: ["trust/worktree-caller-cwd-reset-native-v5@en-desktop", "trust/worktree-compact-restriction-native-v5@en-mobile-tall"],
  privacy: ["privacy/native-owned-v3@legacy-desktop", "privacy/native-owned-v3@legacy-tablet", "privacy/native-owned-v3@legacy-mobile"],
  bulk: ["bulk/native-selection-mutations-v2@legacy-desktop", "bulk/native-selection-mutations-v2@legacy-mobile"],
  "mobile-sidebar": ["mobile-sidebar/compact-search-native-rename-restore-move-v4@legacy-mobile"],
  history: ["history/reading-branch-native-v9@legacy-desktop", "history/reading-version-lower-v8@legacy-mobile"],
  markdown: ["markdown/render-files-native-v11@legacy-desktop", "markdown/browser-memory-lifetimes-v1@legacy-desktop", "markdown/render-touch-wiring-v9@legacy-mobile"],
  "running-forks": ["running-forks/canonical-quote-stop-v2@en-desktop", "running-forks/btw-tool-enabled-v2@en-desktop", "running-forks/first-user-quote-stop-v3@en-mobile-tall", "running-forks/btw-tool-enabled-v2@en-mobile-tall"],
  "diff-context": ["diff-context/d409-render-merge-v2@legacy-desktop"],
  move: ["move/picker-selected-worktree-v3@legacy-desktop", "move/picker-selected-worktree-v3@legacy-mobile"],
  worktrees: ["worktrees/git-backed-loss-review-v5@en-desktop", "worktrees/git-backed-modal-review-v4@en-mobile-tall"],
  // Independently written current expectations; historical oldCoverage is immutable.
  activity: ["activity/main-review-toolbar-v7@legacy-desktop", "activity/main-review-responsive-v6@legacy-tablet", "activity/main-review-navigation-v7@legacy-mobile"],
  appearance: ["appearance/legacy-width-bridge-v2@numeric-wide", "appearance/layout-native-v3@legacy-desktop", "appearance/notes-project-native-v2@en-desktop", "appearance/notes-project-touch-layout-v2@en-mobile-short"],
  auth: ["auth/local-cli-login-and-ssh-absence@en-desktop"],
  "native-tools": ["native-tools/selected-runtime-native-v2@en-desktop", "native-tools/modal-layout@en-mobile-tall"],
  "model-speed": ["model-speed/native-wiring-v3@en-desktop", "model-speed/native-fresh-v2@en-desktop", "model-speed/native-wiring-v3@en-mobile-tall", "model-speed/native-fresh-v2@en-mobile-tall"],
  "git-plugin": ["git-plugin/git-backed-review-v12@en-desktop", "git-plugin/git-backed-review-v12@en-mobile-tall"],
  "file-edit": ["file-edit/native-upload-preview-release-v6@legacy-desktop", "file-edit/native-upload-preview-release-v6@legacy-mobile"],
  questions: ["questions/native-publication-design-v4@legacy-desktop", "questions/compact-native-design-v4@legacy-mobile"],
  "extension-dialogs": ["extension-dialogs/wrap-resource-apply-v3@legacy-desktop", "extension-dialogs/compact-wrap-native-v2@legacy-mobile"],
};

function scratch(t) {
  const directory = mkdtempSync(join(tmpdir(), "e2e-coverage-contract-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}
const receiptAt = directory => JSON.parse(readFileSync(join(directory, "coverage.json"), "utf8"));

test("reviewed old acceptance union has one exact owner per scenario/input and no general aggregate", () => {
  assert.deepEqual(scenarios, currentExpectedScenarios);
  assert.equal(Object.values(expectedScenarios).flat().length, 52);
  assert.equal(new Set(Object.values(scenarios).flat()).size, 60);
  const expectedGroups = Object.fromEntries(Object.entries(oldSelectors).map(([owner, selector]) => [owner, { suite: "browser", selector }]));
  expectedGroups.terminal = { suite: "terminal", selector: null };
  expectedGroups.auth = { suite: "browser", selector: "E2E_AUTH_ONLY" };
  expectedGroups["native-tools"] = { suite: "browser", selector: "E2E_NATIVE_TOOLS_ONLY" };
  assert.deepEqual(groups, expectedGroups);
  assert.equal(Object.keys(groups).length, 26);
  validateInventory();
  const duplicate = structuredClone(groups);
  duplicate.history.selector = duplicate.state.selector;
  assert.throws(() => validateInventory(duplicate), /Duplicate browser selector/);
  const unselected = structuredClone(groups);
  unselected.history.selector = null;
  assert.throws(() => validateInventory(unselected), /explicit selector/);
  assert.throws(() => validateInventory({ ...groups, general: { suite: "browser", selector: null } }), /owners/);
});

test("reviewed inputs preserve viewport heights, touch, locale and both legacy/fresh preferences", () => {
  assert.deepEqual(browserInputs, {
    default: { options: {} },
    "legacy-desktop": { options: { viewport: { width: 1280, height: 800 }, locale: "zh-CN", hasTouch: false, isMobile: false }, piLocale: "zh-CN" },
    "legacy-tablet": { options: { viewport: { width: 700, height: 800 }, locale: "zh-CN", hasTouch: false, isMobile: false }, piLocale: "zh-CN" },
    "legacy-mobile": { options: { viewport: { width: 390, height: 844 }, locale: "zh-TW", hasTouch: true, isMobile: true }, piLocale: "zh-TW" },
    "en-desktop": { options: { viewport: { width: 1280, height: 800 }, locale: "en-US", hasTouch: false, isMobile: false } },
    "en-mobile-tall": { options: { viewport: { width: 390, height: 844 }, locale: "en-US", hasTouch: true, isMobile: true } },
    "en-mobile-short": { options: { viewport: { width: 390, height: 600 }, locale: "en-US", hasTouch: true, isMobile: true } },
    "numeric-wide": { options: { viewport: { width: 2560, height: 1100 }, locale: "en-US" }, chatWidth: "820" },
  });
});

test("selector bijection rejects missing, unknown, multiple and non-one values before fixture effects", () => {
  for (const [owner, selector] of Object.entries(oldSelectors)) assert.equal(selectGroup({ [selector]: "1", E2E_BASE_URL: "http://127.0.0.1:30142" }), owner);
  assert.throws(() => selectGroup({}), /Exactly one/);
  for (const value of ["0", "", "true", undefined]) assert.throws(() => selectGroup({ E2E_HISTORY_ONLY: value }), /must equal 1/);
  for (const env of [{ E2E_UNKNOWN_ONLY: "1" }, { E2E_UNKNOWN_ONLY: "0", E2E_HISTORY_ONLY: "1" }]) assert.throws(() => selectGroup(env), /Unknown E2E selector/);
  for (const second of ["0", "1", ""]) assert.throws(() => selectGroup({ E2E_STATE_ONLY: "1", E2E_HISTORY_ONLY: second }), /Exactly one/);
});

test("completion receipts require the independent exact expected set for every browser group", async t => {
  for (const [owner, expected] of Object.entries(currentExpectedScenarios)) {
    const directory = scratch(t);
    const coverage = createCoverage(owner, directory);
    assert.deepEqual(receiptAt(directory).completed, []);
    for (const [index, id] of expected.entries()) {
      assert.equal(await coverage.run(id, async () => index), index);
      assert.deepEqual(receiptAt(directory).completed, expected.slice(0, index + 1));
    }
    coverage.finish();
    assert.deepEqual(receiptAt(directory), { version: 1, group: owner, expected, completed: expected, status: "passed", active: null });
    assert.throws(() => coverage.finish(), /did not finish successfully/);
  }
});

test("completion rejects omissions, duplicates, unowned and out-of-order IDs without executing them", async t => {
  const directory = scratch(t), coverage = createCoverage("history", directory);
  let executed = 0;
  const first = "history/reading-branch-native-v9@legacy-desktop", second = "history/reading-version-lower-v8@legacy-mobile";
  assert.throws(() => coverage.finish(), /Incomplete scenario coverage/);
  await assert.rejects(coverage.run("timestamps/full@legacy-desktop", async () => executed++), /Unowned scenario/);
  await assert.rejects(coverage.run(second, async () => executed++), /Scenario ordering/);
  assert.equal(executed, 0);
  await coverage.run(first, async () => executed++);
  await assert.rejects(coverage.run(first, async () => executed++), /Duplicate scenario/);
  assert.equal(executed, 1);
  assert.throws(() => coverage.finish(), /Incomplete scenario coverage/);
  assert.deepEqual(receiptAt(directory).completed, [first]);
  assert.equal(receiptAt(directory).status, "running");
});

test("pending or failed scenario operations never produce successful completion or permit retries", async t => {
  const directory = scratch(t), coverage = createCoverage("history", directory);
  const first = "history/reading-branch-native-v9@legacy-desktop", second = "history/reading-version-lower-v8@legacy-mobile";
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const pending = coverage.run(first, async () => { await gate; return 42; });
  assert.deepEqual(receiptAt(directory).completed, []);
  assert.equal(receiptAt(directory).active, first);
  assert.throws(() => coverage.finish(), /Scenario still active/);
  await assert.rejects(coverage.run(first, async () => assert.fail("duplicate must not execute")), /Duplicate scenario/);
  await assert.rejects(coverage.run(second, async () => assert.fail("concurrent must not execute")), /serially/);
  release();
  assert.equal(await pending, 42);
  const original = new Error("original operation failure");
  await assert.rejects(coverage.run(second, async () => { throw original; }), error => error === original);
  assert.deepEqual(receiptAt(directory).completed, [first]);
  assert.equal(receiptAt(directory).active, second);
  assert.equal(receiptAt(directory).status, "failed");
  assert.equal(receiptAt(directory).error, original.message);
  assert.throws(() => coverage.finish(), /did not finish successfully/);
  await assert.rejects(coverage.run(second, async () => assert.fail("no retry")), /already closed/);
  const interrupted = createCoverage("archive", scratch(t));
  interrupted.fail(new Error("fixture acquisition interrupted"));
  assert.throws(() => interrupted.finish(), /did not finish successfully/);
});
