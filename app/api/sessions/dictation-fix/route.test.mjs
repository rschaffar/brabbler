// Whole actual dictation-fix POST with the actual correction module. Only the
// session registry/path, SDK service/account construction, trust and file-root
// policy and the provider completion are supplied; no real model, SDK session or server.
import assert from "node:assert/strict";
import * as fsPromises from "node:fs/promises";
import * as path from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createJiti } from "jiti";
import { loadBackend, next } from "../../../../lib/backend-ownership.fixture.mjs";

const jiti = createJiti(import.meta.url, { fsCache: false, moduleCache: false, alias: { "@": process.cwd() } });
const dictationFix = await jiti.import("../../../../lib/dictation-fix.ts");
const settings = await jiti.import("../../../../lib/dictation-settings.ts");

const sessionModel = { provider: "fixture", id: "session-model", api: "openai-responses", reasoning: false };
const luna = { provider: "fixture", id: "luna", api: "openai-responses", reasoning: false };

function fakeRuntime(calls, reply = "Fixed prompt") {
  const known = new Map([["fixture/session-model", sessionModel], ["fixture/luna", luna]]);
  return {
    getModel: (provider, id) => known.get(`${provider}/${id}`),
    async completeSimple(model, context, options) {
      calls.push(["complete", model.id, context, options]);
      return { role: "assistant", content: [{ type: "text", text: reply }], stopReason: "stop" };
    },
  };
}

async function route(t, { configured = null, session = "alive", allowed = true, trusted = true, projectAccounts = {}, trust = undefined, hang = false } = {}) {
  const calls = [];
  const runtime = fakeRuntime(calls);
  const draftRuntime = fakeRuntime(calls, "Fixed draft");
  const inner = {
    modelRuntime: runtime,
    agent: {
      getApiKey: async (provider) => { calls.push(["api-key", provider]); return "session-key"; },
      streamFunction: async (model, context, options) => {
        calls.push(["stream", model.id, context, options]);
        if (hang) await new Promise((_resolve, reject) => options.signal.addEventListener("abort", () => reject(new Error("provider aborted")), { once: true }));
        return { result: async () => ({ role: "assistant", content: [{ type: "text", text: "Fixed prompt" }], stopReason: "stop" }) };
      },
      state: { model: sessionModel, messages: [{ role: "user", content: "Rename the git_commit tool" }, { role: "assistant", content: [{ type: "text", text: "Done." }] }] },
      transport: "fixture-transport",
      thinkingBudgets: undefined,
      maxRetryDelayMs: 1234,
    },
  };
  const live = { isAlive: () => true, inner, waitUntilReady: async () => { calls.push(["ready"]); } };
  const { POST } = await loadBackend(new URL("./route.ts", import.meta.url), {
    "node:fs/promises": fsPromises,
    "node:path": path,
    "next/server": next,
    "@earendil-works/pi-coding-agent": {
      getAgentDir: () => "/agent",
      createAgentSessionServices: async (options) => { calls.push(["services", options]); return { modelRuntime: draftRuntime }; },
    },
    "@/lib/account-model-runtime": { createAccountModelRuntime: async (accounts, options) => { calls.push(["account-runtime", accounts, options]); return { accountRuntime: accounts }; } },
    "@/lib/project-trust": { projectTrustReloadOptions: (cwd, agentDir) => { calls.push(["trust", cwd, agentDir]); return trust; } },
    "@/lib/dictation-fix": dictationFix,
    "@/lib/dictation-settings": { ...settings, readDictationModel: () => configured },
    "@/lib/file-access": {
      getAllowedFileRoots: async () => ["/allowed"],
      isExistingFilePathAllowed: (cwd, roots) => { calls.push(["allowed", cwd, roots]); return allowed; },
    },
    "@/lib/provider-accounts": {
      getProjectAccounts: async (cwd) => { calls.push(["project-accounts", cwd]); return projectAccounts; },
      validateAccountSelection: (accounts) => { calls.push(["validate", accounts]); if (accounts.fixture === "unknown") throw new Error("Unknown account"); },
    },
    "@/lib/request-security": { hasJsonContentType: (req) => req.headers.get("content-type") === "application/json", isApiRequestAllowed: () => trusted },
    "@/lib/session-model-refresh": { acquireModelRuntimeUse: (value) => {
      assert.equal(value, runtime, "lease belongs to the session runtime");
      calls.push(["lease"]);
      return () => calls.push(["release"]);
    } },
    "@/lib/rpc-manager": {
      getRpcSession: (id) => { calls.push(["get", id]); return session === "alive" ? live : undefined; },
      startRpcSession: async (id, file) => { calls.push(["start", id, file]); return { session: live }; },
    },
    "@/lib/session-reader": { resolveSessionPath: async (id) => session === "missing" ? null : `/sessions/${id}.jsonl` },
  });
  const post = async (body, contentType = "application/json", signal = undefined) => {
    const response = await POST(new Request("http://localhost/api/sessions/dictation-fix", {
      method: "POST", headers: { "Content-Type": contentType }, ...(signal ? { signal } : {}), body: typeof body === "string" ? body : JSON.stringify(body),
    }));
    return { status: response.status, body: await response.json() };
  };
  return { post, calls, runtime };
}

test("session request uses the session runtime, its model, a lease and the recent conversation", async (t) => {
  const f = await route(t);
  const result = await f.post({ text: "rename the get commit tool", sessionId: "s1" });
  assert.deepEqual(result, { status: 200, body: { text: "Fixed prompt", model: { provider: "fixture", modelId: "session-model" } } });
  const kinds = f.calls.map(([kind]) => kind);
  assert.deepEqual(kinds, ["get", "ready", "lease", "api-key", "stream", "release"], "the agent's own request pipeline, not a bare runtime");
  const [, modelId, context, options] = f.calls.find(([kind]) => kind === "stream");
  assert.equal(options.apiKey, "session-key");
  assert.equal(modelId, "session-model");
  const prompt = context.messages.find((message) => message.role === "user").content[0].text;
  assert.match(prompt, /User: Rename the git_commit tool\n\nAssistant: Done\./);
  assert.match(prompt, /<dictated_prompt>\nrename the get commit tool\n<\/dictated_prompt>/);
  assert.equal(options.transport, "fixture-transport");
  assert.equal(options.maxRetryDelayMs, 1234);
});

test("session request uses the configured dictation model and starts a stopped session", async (t) => {
  const f = await route(t, { configured: { provider: "fixture", modelId: "luna" }, session: "stopped" });
  const result = await f.post({ text: "draft", sessionId: "s2" });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.model, { provider: "fixture", modelId: "luna" });
  assert.deepEqual(f.calls.find(([kind]) => kind === "start"), ["start", "s2", "/sessions/s2.jsonl"]);

  const missing = await route(t, { configured: { provider: "fixture", modelId: "gone" } });
  const refused = await missing.post({ text: "draft", sessionId: "s3" });
  assert.equal(refused.status, 409, "configuration problem, not a server failure");
  assert.match(refused.body.error, /Dictation model fixture\/gone is unavailable/);
  assert.deepEqual(missing.calls.map(([kind]) => kind).slice(-2), ["lease", "release"], "lease released on failure");
});

test("a cancelled browser request aborts the model request and releases the session runtime", async (t) => {
  const f = await route(t, { hang: true });
  const controller = new AbortController();
  const pending = f.post({ text: "draft", sessionId: "s4" }, "application/json", controller.signal);
  while (!f.calls.some(([kind]) => kind === "stream")) await new Promise((resolve) => setImmediate(resolve));
  controller.abort();
  const result = await pending;
  assert.equal(result.status, 500);
  assert.match(result.body.error, /cancelled or timed out/);
  assert.equal(f.calls.at(-1)[0], "release");
});

test("draft request needs an allowed directory and uses the draft model and account choice", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "brabbler-dictation-route-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const f = await route(t);
  const result = await f.post({ text: "draft text", cwd: dir, model: { provider: "fixture", modelId: "luna" }, accounts: { fixture: "acct-1" } });
  assert.deepEqual(result, { status: 200, body: { text: "Fixed draft", model: { provider: "fixture", modelId: "luna" } } });
  assert.deepEqual(f.calls.find(([kind]) => kind === "account-runtime"), ["account-runtime", { fixture: "acct-1" }, { agentDir: "/agent" }]);
  assert.deepEqual(f.calls.find(([kind]) => kind === "services")[1], { cwd: dir, agentDir: "/agent", modelRuntime: { accountRuntime: { fixture: "acct-1" } } });
  const prompt = f.calls.find(([kind]) => kind === "complete")[2].messages.find((message) => message.role === "user").content[0].text;
  assert.equal(prompt.includes("recent_conversation"), false, "a draft has no conversation");

  const projectDefault = await route(t);
  assert.equal((await projectDefault.post({ text: "draft", cwd: dir, model: { provider: "fixture", modelId: "luna" } })).status, 200);
  assert.deepEqual(projectDefault.calls.find(([kind]) => kind === "project-accounts"), ["project-accounts", dir]);
  assert.equal(projectDefault.calls.some(([kind]) => kind === "account-runtime"), false, "default credentials when the project selects no accounts");

  const gate = { resolveProjectTrust: async () => false };
  const gated = await route(t, { trust: gate });
  assert.equal((await gated.post({ text: "draft", cwd: dir, model: { provider: "fixture", modelId: "luna" } })).status, 200);
  assert.equal(gated.calls.find(([kind]) => kind === "services")[1].resourceLoaderReloadOptions, gate, "project extensions follow project trust, like /api/models");

  const denied = await route(t, { allowed: false });
  assert.equal((await denied.post({ text: "draft", cwd: dir, model: null })).status, 403);
  assert.equal(denied.calls.some(([kind]) => kind === "services"), false, "no runtime before access is granted");
  assert.equal((await f.post({ text: "draft", cwd: join(dir, "missing") })).status, 400);
  assert.equal((await f.post({ text: "draft" })).status, 400);
  assert.equal((await f.post({ text: "draft", cwd: dir, accounts: ["bad"] })).status, 400);
  assert.equal((await f.post({ text: "draft", cwd: dir, accounts: { fixture: "unknown" } })).status, 400);
  const noModel = await f.post({ text: "draft", cwd: dir, model: null });
  assert.equal(noModel.status, 409);
  assert.match(noModel.body.error, /No model is selected/);
});

test("invalid, untrusted and missing-session requests are refused before any model work", async (t) => {
  const f = await route(t, { session: "missing" });
  assert.equal((await f.post({ text: "x", sessionId: "gone" })).status, 404);
  assert.equal((await f.post({ text: "  ", sessionId: "s" })).status, 400);
  assert.equal((await f.post({ text: "x".repeat(dictationFix.DICTATION_FIX_MAX_CHARS + 1), sessionId: "s" })).status, 400);
  assert.equal((await f.post("not json")).status, 400);
  assert.equal((await f.post({ text: "x", sessionId: "s" }, "text/plain")).status, 415);
  const untrusted = await route(t, { trusted: false });
  assert.equal((await untrusted.post({ text: "x", sessionId: "s" })).status, 403);
  assert.equal([...f.calls, ...untrusted.calls].some(([kind]) => kind === "complete" || kind === "stream"), false);
});
