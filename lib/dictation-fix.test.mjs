import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { fsCache: false, moduleCache: false });
const {
  DICTATION_FIX_MAX_CHARS,
  DictationModelError,
  dictationMaxTokens,
  buildDictationContext,
  buildDictationFixContext,
  fixDictatedText,
  parseDictationFix,
  resolveDictationModel,
} = await jiti.import("./dictation-fix.ts");
const { readDictationModel, writeDictationModel } = await jiti.import("./dictation-settings.ts");
const { resolveTitleThinkingLevel } = await jiti.import("./session-title.ts");

const model = { provider: "fixture", id: "luna", api: "openai-responses", reasoning: false };
const reasoningModel = { provider: "fixture", id: "thinker", api: "openai-responses", reasoning: true };

function assistant(text, extra = {}) {
  return {
    role: "assistant",
    content: [{ type: "text", text }],
    stopReason: "stop",
    usage: { input: 10, output: 5, cacheRead: 0, cacheWrite: 0, totalTokens: 15 },
    ...extra,
  };
}

function runtime(reply) {
  const calls = [];
  return {
    calls,
    async complete(selected, context, options) {
      calls.push({ selected, context, options });
      return typeof reply === "function" ? reply(options) : reply;
    },
  };
}

test("context keeps the newest user/assistant text within budget and drops tool traffic", () => {
  const messages = [
    { role: "user", content: "very old goal ".repeat(200) },
    ...Array.from({ length: 6 }, (_, i) => ({ role: "assistant", content: [{ type: "text", text: `middle ${i} `.repeat(150) }] })),
    { role: "toolResult", content: [{ type: "text", text: "tool output must not appear" }] },
    { role: "assistant", content: [{ type: "toolCall", name: "bash", arguments: {} }] },
    { role: "user", content: [{ type: "text", text: "Rename the GitCommit tool" }, { type: "image" }] },
    { role: "assistant", content: [{ type: "text", text: "Renamed git_commit in plugins/git." }] },
  ];
  const context = buildDictationContext(messages);
  assert.ok(context.endsWith("User: Rename the GitCommit tool\n[image]\n\nAssistant: Renamed git_commit in plugins/git."));
  assert.equal(context.includes("tool output"), false);
  assert.ok(context.length <= 4000, "bounded context");
  assert.equal(context.includes("very old goal"), false, "older turns fall out of the budget first");
  assert.equal(buildDictationContext([]), "");
});

test("request carries the draft, the context and the correction rules, with no tools or cache", async () => {
  const fake = runtime(assistant("Fix the git_commit tool."));
  const result = await fixDictatedText({ complete: fake.complete, model, text: "fix the get commit tool", conversation: "User: git_commit" });
  assert.deepEqual(result, {
    text: "Fix the git_commit tool.",
    model: { provider: "fixture", modelId: "luna" },
    usage: { input: 10, output: 5, cacheRead: 0, cacheWrite: 0, total: 15 },
  });
  const [{ selected, context, options }] = fake.calls;
  assert.equal(selected, model);
  assert.equal(context.tools, undefined);
  const user = context.messages.filter((message) => message.role === "user");
  assert.equal(user.length, 1, "one user turn");
  const prompt = user[0].content[0].text;
  assert.match(JSON.stringify(context), /never answer or carry out the prompt/, "system instruction is sent");
  assert.match(prompt, /<recent_conversation>\nUser: git_commit\n<\/recent_conversation>/);
  assert.match(prompt, /<dictated_prompt>\nfix the get commit tool\n<\/dictated_prompt>/);
  assert.match(prompt, /Do not answer, execute or comment on it/);
  assert.match(prompt, /Keep bracketed markers such as \[dictated\]/);
  assert.equal(options.cacheRetention, "none");
  assert.equal(options.reasoning, undefined, "non-reasoning models get no reasoning option");
  assert.equal(options.signal instanceof AbortSignal, true);
  assert.equal(typeof options.sessionId, "string");

  const draftContext = buildDictationFixContext("draft", "");
  assert.equal(draftContext.messages[0].content[0].text.includes("recent_conversation"), false, "a draft has no conversation section");

  const thinking = runtime(assistant("ok"));
  await fixDictatedText({ complete: thinking.complete, model: reasoningModel, text: "ok" });
  const level = resolveTitleThinkingLevel(reasoningModel);
  assert.equal(thinking.calls[0].options.reasoning, level === "off" ? undefined : level, "cheapest supported thinking level, like titles");
});

test("output cap scales for one-token-per-character scripts and respects the model limit", () => {
  assert.equal(dictationMaxTokens({ maxTokens: 0 }, "short"), 1024);
  assert.ok(dictationMaxTokens({ maxTokens: 0 }, "字".repeat(2000)) >= 3000, "CJK draft fits");
  assert.equal(dictationMaxTokens({ maxTokens: 2048 }, "字".repeat(2000)), 2048);
});

test("parsing removes echoed wrappers and keeps the user's [dictated] markers", () => {
  assert.equal(parseDictationFix("<dictated_prompt>\nFixed text\n</dictated_prompt>", "fixd text"), "Fixed text");
  assert.equal(parseDictationFix("```\nFixed text\n```", "fixd text"), "Fixed text");
  assert.equal(parseDictationFix("```js\nconst a = 1;\n```", "```js\nconst a = 1\n```"), "```js\nconst a = 1;\n```",
    "a fenced original stays fenced");
  assert.equal(parseDictationFix("Fixed text", "[dictated] [dictated] fixd text"), "[dictated] [dictated] Fixed text");
  assert.equal(parseDictationFix("Fixed text", "fixd text [dictated]"), "Fixed text [dictated]");
  assert.equal(parseDictationFix("[dictated] Fixed text", "[dictated] fixd text"), "[dictated] Fixed text");
  assert.throws(() => parseDictationFix("  ", "text"), /did not return a corrected prompt/);
});

test("model failures, truncation, cancellation and invalid input are reported, never applied", async () => {
  await assert.rejects(fixDictatedText({ complete: runtime(assistant("", { stopReason: "error", errorMessage: "quota exceeded" })).complete, model, text: "a" }), /quota exceeded/);
  await assert.rejects(fixDictatedText({ complete: runtime(assistant("partial", { stopReason: "length" })).complete, model, text: "a" }), /output limit/);
  await assert.rejects(fixDictatedText({ complete: runtime(assistant("", { stopReason: "aborted" })).complete, model, text: "a" }), /cancelled or timed out/);
  await assert.rejects(fixDictatedText({ complete: runtime(assistant("x")).complete, model, text: "  " }), /required/);
  await assert.rejects(fixDictatedText({ complete: runtime(assistant("x")).complete, model, text: "x".repeat(DICTATION_FIX_MAX_CHARS + 1) }), /exceeds/);

  const caller = new AbortController();
  const hanging = runtime((options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener("abort", () => reject(new Error("provider aborted")), { once: true });
  }));
  const pending = fixDictatedText({ complete: hanging.complete, model, text: "a", signal: caller.signal });
  caller.abort();
  await assert.rejects(pending, /cancelled or timed out/);
  await assert.rejects(fixDictatedText({ complete: hanging.complete, model, text: "a", timeoutMs: 5 }), /cancelled or timed out/);
});

test("model resolution prefers the configured model and never silently falls back from it", () => {
  const known = new Map([["fixture/luna", model], ["fixture/session", reasoningModel]]);
  const lookup = { getModel: (provider, id) => known.get(`${provider}/${id}`) };
  assert.equal(resolveDictationModel(lookup, { provider: "fixture", modelId: "luna" }, reasoningModel), model);
  assert.throws(() => resolveDictationModel(lookup, { provider: "fixture", modelId: "gone" }, reasoningModel),
    /Dictation model fixture\/gone is unavailable/);
  assert.equal(resolveDictationModel(lookup, null, reasoningModel), reasoningModel, "session model object");
  assert.equal(resolveDictationModel(lookup, null, { provider: "fixture", modelId: "luna" }), model, "draft selection");
  assert.throws(() => resolveDictationModel(lookup, null, null), (error) => error instanceof DictationModelError && /No model is selected/.test(error.message));
});

test("dictation model setting round-trips and refuses to overwrite a damaged file", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "brabbler-dictation-settings-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "brabbler", "dictation-settings.json");
  assert.equal(readDictationModel(path), null);
  const selection = { provider: "openai-codex", modelId: "gpt-5.6-luna" };
  assert.deepEqual(writeDictationModel(selection, path), selection);
  assert.deepEqual(readDictationModel(path), selection);
  assert.deepEqual(JSON.parse(await readFile(path, "utf8")), { model: selection });
  assert.equal(writeDictationModel(null, path), null);
  assert.equal(readDictationModel(path), null);
  assert.throws(() => writeDictationModel({ provider: "", modelId: "x" }, path), /Invalid dictation model/);
  await writeFile(path, '{"model":{"provider":"bad"}}');
  assert.throws(() => readDictationModel(path), /Invalid dictation settings/);
  assert.throws(() => writeDictationModel(null, path), /Invalid dictation settings/);
  assert.equal(await readFile(path, "utf8"), '{"model":{"provider":"bad"}}');
});
