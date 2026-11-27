import assert from "node:assert/strict";
import test from "node:test";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, {
  jsx: { runtime: "automatic" },
  tsconfigPaths: true,
});
const React = await jiti.import("react");
const { renderToStaticMarkup } = await jiti.import("react-dom/server");
const {
  MessageView,
  ThinkingBlock,
  getModelDisplayName,
  getTokenEstimateText,
  getToolCallInputText,
  replaceUserMessageText,
} = await jiti.import("./MessageView.tsx");
const { I18nProvider } = await jiti.import("@/hooks/useI18n");
const { splitFinalAssistantBlocks } = await jiti.import("@/lib/message-display");

function renderMessage(message, props = {}) {
  return renderToStaticMarkup(
    React.createElement(
      I18nProvider,
      null,
      React.createElement(MessageView, { message, ...props }),
    ),
  );
}

const timestamp = Date.parse("2026-01-02T13:04:05.000Z");
test("shows a saved shell output truncation error without offering a missing download", () => {
  const message = { role: "bashExecution", command: "printf example", output: "last line", exitCode: 0,
    truncated: true, timestamp, excludeFromContext: true };
  const props = { sessionId: "shell-session" };
  const failed = renderMessage({ ...message, fullOutputError: "Disk quota exceeded" }, props);
  assert.match(failed, /Output truncated\. Could not save the full output: Disk quota exceeded/);
  assert.doesNotMatch(failed, /view full output|download full output|bash-output/);
  const saved = renderMessage({ ...message, fullOutputPath: "/tmp/retained.log" }, props);
  assert.match(saved, /\/api\/agent\/shell-session\/bash-output\?path=%2Ftmp%2Fretained\.log&amp;download=1/);
  assert.doesNotMatch(saved, /Could not save/);
});

const timestampedAssistant = {
  role: "assistant",
  content: [{ type: "text", text: "Timestamped answer" }],
  timestamp,
  usage: { input: 100, output: 20, cacheRead: 30, cacheWrite: 0, cost: { total: 0.0123 } },
};

test("only settled user/assistant media embeds carry originating read-session identity", () => {
  const props = { cwd: "/workspace", sessionId: "origin-session", onOpenFile() {} };
  for (const message of [
    { role: "user", content: "![Recording](/outside/take.wav)" },
    { role: "assistant", content: [{ type: "text", text: "![Recording](/outside/take.wav)" }] },
  ]) {
    const html = renderMessage(message, props);
    assert.match(html, /Load audio: Recording/);
    assert.match(html, /type=download&amp;sessionId=origin-session/);
    assert.doesNotMatch(html, /<audio|<video|<img/);
  }
  assert.doesNotMatch(renderMessage({ role: "assistant", content: [{ type: "text", text: "![Recording](take.wav)" }] }, { ...props, isStreaming: true }), /Load audio|<audio|<img/);
  assert.doesNotMatch(renderMessage({ role: "custom", customType: "other", content: [{ type: "text", text: "![Recording](take.wav)" }] }, props), /Load audio/);
});

test("shows the stored assistant timestamp directly after cost and before Copy by default", () => {
  const html = renderMessage(timestampedAssistant);
  assert.match(html, /100 in · 20 out · 30 cache R · \$0\.0123<\/div><time /);
  assert.match(html, /<time dateTime="2026-01-02T13:04:05\.000Z"/);
  assert.match(html, /<\/time><button[^>]*title="Copy message"/);
  assert.equal((html.match(/<time /g) ?? []).length, 1);
});

test("shows timestamps on consecutive assistant messages and tool-call-only messages", () => {
  const toolMessage = {
    ...timestampedAssistant,
    content: [{ type: "toolCall", toolCallId: "timestamp-tool", toolName: "bash", input: { command: "echo test" } }],
  };
  for (const message of [timestampedAssistant, { ...timestampedAssistant, timestamp: timestamp + 1000 }, toolMessage]) {
    const html = renderMessage(message);
    assert.ok(html.includes(`<time dateTime="${new Date(message.timestamp).toISOString()}"`));
  }
});

test("shows the stored streaming timestamp without exposing unfinished usage", () => {
  const html = renderMessage(timestampedAssistant, { isStreaming: true });
  assert.match(html, /<time dateTime="2026-01-02T13:04:05\.000Z"/);
  assert.doesNotMatch(html, /\$0\.0123|title="Copy message"/);
});

test("can hide the duplicated process-prefix timestamp of a split final entry", () => {
  const html = renderMessage(timestampedAssistant, { showTimestamp: false });
  assert.doesNotMatch(html, /<time /);
});

test("does not invent timestamps for messages with missing or invalid dates", () => {
  for (const value of [undefined, NaN, Infinity, 1e20]) {
    const html = renderMessage({ ...timestampedAssistant, timestamp: value });
    assert.doesNotMatch(html, /<time |Invalid Date/);
  }
  assert.match(renderMessage({ ...timestampedAssistant, timestamp: 0 }), /dateTime="1970-01-01T00:00:00\.000Z"/);
});

test("preserves the existing user message timestamp", () => {
  const html = renderMessage({ role: "user", content: "Timestamped user", timestamp });
  const date = new Date(timestamp);
  const expectedTime = date.toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" });
  assert.ok(html.includes(expectedTime));
});

test("updates a reused message when its written files change", () => {
  const props = { message: { role: "assistant", content: [] } };
  const { compare } = MessageView(props).type;
  assert.equal(compare(props, props), true);
  assert.equal(compare(props, { ...props, writtenFiles: [{ path: "/tmp/result.txt" }] }), false);
});

test("projects only a message's own results before the memoized boundary", () => {
  const results = new Map(Array.from({ length: 2000 }, (_, i) => [String(i), {
    role: 'toolResult', toolCallId: String(i), content: [{ type: 'text', text: `result ${i}` }],
  }]));
  let retainedEntries = 0;
  for (let i = 0; i < results.size; i++) {
    const message = { role: 'assistant', content: [{ type: 'toolCall', toolCallId: String(i), toolName: 'read', input: {} }] };
    // This outer adapter is a pure element projection, not a fake hook mount.
    const projected = MessageView({ message, toolResults: results });
    assert.equal(projected.props.toolResults === results, false, 'memoized child cannot retain transcript map');
    assert.equal(projected.props.toolResults.size, 1, 'one relevant result per child');
    assert.equal(projected.props.toolResults.get(String(i)) === results.get(String(i)), true, 'no payload copy');
    retainedEntries += projected.props.toolResults.size;
  }
  assert.equal(retainedEntries, 2000, 'linear retained result references across all children');
  for (const message of [{ role: 'user', content: 'hello' }, { role: 'assistant', content: [{ type: 'text', text: 'done' }] }]) {
    assert.equal(MessageView({ message, toolResults: results }).props.toolResults, undefined, 'non-tool message retains no result map');
  }
});

test("message-local memoization still updates its own result but ignores unrelated changes", () => {
  const message = { role: 'assistant', content: [{ type: 'toolCall', toolCallId: 'own', toolName: 'read', input: {} }] };
  const result = { role: 'toolResult', toolCallId: 'own', content: [{ type: 'text', text: 'first' }] };
  const source = new Map([['own', result]]);
  const first = MessageView({ message, toolResults: source });
  source.set('unrelated', { ...result, toolCallId: 'unrelated' });
  const unrelated = MessageView({ message, toolResults: source });
  assert.equal(first.type.compare(first.props, unrelated.props), true);
  source.set('own', { ...result, content: [{ type: 'text', text: 'updated' }] });
  const changed = MessageView({ message, toolResults: source });
  assert.equal(first.type.compare(first.props, changed.props), false);
  assert.equal(first.props.toolResults.get('own') === result, true, 'later source mutation cannot change retained projection');
});

test("does not scan unrelated tool results to render tool durations", () => {
  class LookupOnlyResults extends Map {
    [Symbol.iterator]() { assert.fail('whole-chat results must not be scanned by each message'); }
  }
  const message = { role: 'assistant', timestamp, content: [{ type: 'toolCall', toolCallId: 'own', toolName: 'read', input: { path: '/example.txt' } }] };
  const results = new LookupOnlyResults([['own', { role: 'toolResult', toolCallId: 'own', timestamp: timestamp + 3000, content: [] }]]);
  assert.match(renderMessage(message, { toolResults: results }), /3s/);
});

test("matches response model aliases and otherwise includes the provider", () => {
  const names = {
    "gateway:claude-sonnet-5": "Sonnet 5",
    "custom-api:GLM-5.3": "GLM 5.3",
  };

  assert.equal(getModelDisplayName("gateway", "anthropic/claude-sonnet-5", names), "Sonnet 5");
  assert.equal(getModelDisplayName("CUSTOM-API", "glm-5.3", names), "GLM 5.3");
  assert.equal(getModelDisplayName("gateway", "unknown-model", names), "gateway/unknown-model");
});

test("previews the first thinking line and reveals the full text with the saved default", () => {
  const previousWindow = globalThis.window;
  try {
    for (const expanded of [false, true]) {
      globalThis.window = { localStorage: { getItem: () => String(expanded) } };
      const html = renderToStaticMarkup(React.createElement(
        I18nProvider,
        null,
        React.createElement(ThinkingBlock, {
          block: { type: "thinking", thinking: "**Independent reasoning**\n\nDetailed second line." },
          blockIndex: 2,
          duration: 3,
        }),
      ));
      assert.match(html, new RegExp(`aria-expanded="${expanded}"`));
      assert.equal((html.match(/>[^<]*Independent reasoning[^<]*</g) ?? []).length, 1);
      assert.equal(html.includes("Detailed second line."), expanded);
      assert.match(html, /aria-label="Thinking: /);
      assert.match(html, /3s/);
    }
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});

test("shows deferred thinking previews without loading the full content", () => {
  const html = renderMessage({
    role: "assistant",
    content: [{ type: "thinking", thinking: "Historical first line", deferred: true }],
  });
  assert.match(html, />Historical first line<\/span>/);
  assert.match(html, /aria-expanded="false"/);
});

test("marks only the matched text block after splitting thinking and the final answer", () => {
  const message = {
    role: "assistant",
    content: [
      { type: "thinking", thinking: "" },
      { type: "thinking", thinking: "Thinking about the result" },
      { type: "text", text: "Process text" },
      { type: "toolCall", toolCallId: "read-1", toolName: "read", input: {} },
      { type: "text", text: "First answer" },
      { type: "text", text: "Matched brabbler-cwd-spark answer" },
    ],
  };
  const { processBlocks, answerBlocks } = splitFinalAssistantBlocks(message);
  for (const index of [2, 4, 5]) {
    const searchBlock = message.content[index];
    for (const content of [processBlocks, answerBlocks]) {
      const html = renderMessage({ ...message, content }, { searchBlock });
      assert.equal((html.match(/data-search-target="true"/g) ?? []).length, content.includes(searchBlock) ? 1 : 0);
      if (content.includes(searchBlock)) {
        assert.match(html, new RegExp(`data-search-target="true">(?:(?!data-message-text)[\\s\\S])*${searchBlock.text}`));
      }
    }
  }
});

test("keeps streamed tool input out of collapsed markup while counting it", () => {
  const block = {
    type: "toolCall",
    toolCallId: "call-write-1",
    toolName: "write",
    input: {},
    rawInput: '{"path":"/tmp/file","content":"secret-stream-fragment',
  };
  const html = renderMessage({
    role: "assistant",
    provider: "anthropic",
    model: "claude-test",
    content: [block],
  }, { isStreaming: true });

  assert.match(html, /write/);
  assert.match(html, /Generating parameters/);
  assert.doesNotMatch(html, /secret-stream-fragment/);
  assert.equal(getToolCallInputText(block), block.rawInput);
  assert.equal(getTokenEstimateText(block), block.rawInput);
});

test("renders subagents as standard tool calls with only an extra session button", () => {
  const block = {
    type: "toolCall",
    toolCallId: "call-agent-1",
    toolName: "Agent",
    input: {
      subagent_type: "Explore",
      prompt: "Find the parser",
      description: "Find parser",
    },
  };
  const result = {
    role: "toolResult",
    toolCallId: block.toolCallId,
    content: [{ type: "text", text: "Parser is in lib/parser.ts" }],
    details: {
      kind: "brabbler-subagent",
      sessionId: "child-session",
      profile: "Explore",
      description: "Find parser",
      status: "completed",
      runInBackground: false,
      createdAt: "2026-01-01T00:00:00.000Z",
    },
  };
  const html = renderMessage({
    role: "assistant",
    provider: "anthropic",
    model: "claude-test",
    content: [block],
  }, {
    toolResults: new Map([[block.toolCallId, result]]),
    onOpenSession() {},
  });

  assert.match(html, /border:1px solid rgba\(34,197,94,0\.25\)/);
  assert.match(html, />Agent</);
  assert.match(html, />Explore</);
  assert.match(html, /aria-label="Open sub-agent session"/);
  assert.doesNotMatch(html, />completed</);
  assert.doesNotMatch(html, />Find parser</);

  const ordinaryHtml = renderMessage({
    role: "assistant",
    provider: "anthropic",
    model: "claude-test",
    content: [{ ...block, toolCallId: "call-extension-1", toolName: "extension_tool" }],
  }, {
    toolResults: new Map(),
    onOpenSession() {},
  });
  assert.doesNotMatch(ordinaryHtml, /Open sub-agent session/);
});

const COMPLETE_SKILL_EXPANSION = `<skill name="review" location="/skills/review/SKILL.md">
References are relative to /skills/review.

Review the supplied files.
</skill>

src/main.ts`;

test("renders a provider error when the assistant message has no content", () => {
  const html = renderMessage({
    role: "assistant",
    provider: "openai",
    model: "gpt-test",
    content: [],
    stopReason: "error",
    errorMessage: "OpenAI API error (403): <html>request forbidden</html>",
  });

  assert.match(html, /role="alert"/);
  assert.match(html, /Error: OpenAI API error \(403\)/);
  assert.match(html, /&lt;html&gt;request forbidden&lt;\/html&gt;/);
});

test("renders a truncation notice for stopReason length", () => {
  const html = renderMessage({
    role: "assistant",
    provider: "anthropic",
    model: "claude-test",
    content: [{ type: "thinking", thinking: "Long reasoning chain" }],
    stopReason: "length",
  });

  assert.match(html, /role="alert"/);
  assert.match(html, /output limit/i);
  assert.match(html, /follow-up/i);
});

test("renders a truncation notice for thinking-only messages with stopReason length", () => {
  const html = renderMessage({
    role: "assistant",
    provider: "anthropic",
    model: "claude-test",
    content: [],
    stopReason: "length",
  });

  assert.match(html, /role="alert"/);
  assert.match(html, /output limit/i);
});

test("renders partial assistant content before the provider error", () => {
  const html = renderMessage({
    role: "assistant",
    provider: "openai",
    model: "gpt-test",
    content: [{ type: "text", text: "Partial response" }],
    stopReason: "error",
    errorMessage: "Connection closed",
  });

  assert.match(html, /Partial response/);
  assert.match(html, /Error: Connection closed/);
});

test("marks persisted assistant messages with their source entry", () => {
  const html = renderMessage({
    role: "assistant",
    provider: "openai",
    model: "gpt-test",
    content: [{ type: "text", text: "Select this response" }],
  }, { entryId: "assistant-entry" });

  assert.match(html, /data-message-role="assistant"/);
  assert.match(html, /data-entry-id="assistant-entry"/);
});

test("renders a complete SDK skill expansion as a compact command", () => {
  const html = renderMessage({
    role: "user",
    content: COMPLETE_SKILL_EXPANSION,
  });

  assert.match(html, /\/skill:review/);
  assert.match(html, /src\/main\.ts/);
  assert.match(html, /aria-expanded="false"/);
  assert.doesNotMatch(html, /Review the supplied files/);
});

test("does not collapse incomplete skill-looking user text", () => {
  const html = renderMessage({
    role: "user",
    content: '<skill name="review" location="/skills/review/SKILL.md">\nordinary user text',
  });

  assert.match(html, /ordinary user text/);
  assert.doesNotMatch(html, /aria-expanded/);
});

test("keeps attached images when restoring a compact command for editing", () => {
  const image = {
    type: "image",
    source: { type: "base64", media_type: "image/png", data: "QUJDRA==" },
  };
  const restored = replaceUserMessageText({
    role: "user",
    content: [{ type: "text", text: COMPLETE_SKILL_EXPANSION }, image],
  }, "/skill:review src/main.ts");

  assert.deepEqual(restored.content, [
    { type: "text", text: "/skill:review src/main.ts" },
    image,
  ]);
});

test("renders user-message images as buttons that open a larger preview", () => {
  const html = renderMessage({
    role: "user",
    content: [
      { type: "text", text: "inspect this" },
      { type: "image", data: "YWJj", mimeType: "image/png" },
    ],
    timestamp: Date.now(),
  });

  assert.match(html, /<button[^>]+aria-label="Preview image"[^>]*>/);
  assert.match(html, /<img[^>]+src="data:image\/png;base64,YWJj"/);
});

test("marks apply_patch returned failures as errors even when isError is unset", () => {
  const block = {
    type: "toolCall",
    toolCallId: "call-patch-1",
    toolName: "apply_patch",
    input: {
      input: "*** Begin Patch\n*** Update File: src/a.ts\n-old\n+new\n*** End Patch",
    },
  };
  const failed = {
    role: "toolResult",
    toolCallId: block.toolCallId,
    content: [{ type: "text", text: "apply_patch failed.\nRecovery: MUST read src/a.ts before retrying." }],
    details: {
      result: { appliedFiles: [], failures: [{ filePath: "src/a.ts", message: "context mismatch" }] },
    },
  };
  const html = renderMessage({
    role: "assistant",
    provider: "openai",
    model: "gpt-test",
    content: [block],
  }, { toolResults: new Map([[block.toolCallId, failed]]) });

  assert.match(html, /border:1px solid rgba\(248,113,113,0\.45\)/);
  assert.match(html, />apply_patch</);
  assert.doesNotMatch(html, /border:1px solid rgba\(34,197,94,0\.25\)/);
});

test("renders custom-message images as buttons that open a larger preview", () => {
  const html = renderMessage({
    role: "custom",
    customType: "extension",
    content: [{ type: "image", data: "YWJj", mimeType: "image/png" }],
    timestamp: Date.now(),
  });

  assert.match(html, /<button[^>]+aria-label="Preview image"[^>]*>/);
  assert.match(html, /<img[^>]+src="data:image\/png;base64,YWJj"/);
});

test("shows tool-result images while the tool details stay collapsed", () => {
  const block = {
    type: "toolCall",
    toolCallId: "call-shot-1",
    toolName: "page_screenshot",
    input: { tabId: 7 },
  };
  const result = {
    role: "toolResult",
    toolCallId: block.toolCallId,
    content: [
      { type: "text", text: "captured-1280x720" },
      { type: "image", data: "YWJj", mimeType: "image/png" },
    ],
  };
  const html = renderMessage({
    role: "assistant",
    provider: "anthropic",
    model: "claude-test",
    content: [block],
  }, { toolResults: new Map([[block.toolCallId, result]]) });

  assert.match(html, /<button[^>]+aria-label="Preview image"[^>]*>/);
  assert.match(html, /<img[^>]+src="data:image\/png;base64,YWJj"/);
  assert.doesNotMatch(html, /captured-1280x720/);
  assert.doesNotMatch(html, /"tabId"/);
});
