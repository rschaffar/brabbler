import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import { NextResponse } from "next/server";
import type { AgentSession, ModelRuntime } from "@earendil-works/pi-coding-agent";
import { prepareAccountModelRuntime } from "@/lib/account-model-runtime";
import { buildDictationContext, fixDictatedText, resolveDictationModel, validateDictationText } from "@/lib/dictation-fix";
import { isDictationModelSelection, readDictationModel } from "@/lib/dictation-settings";
import { getAllowedFileRoots, isExistingFilePathAllowed } from "@/lib/file-access";
import { createModelRuntimeWithExtensions } from "@/lib/model-runtime";
import { getProjectAccounts, validateAccountSelection, type AccountSelection } from "@/lib/provider-accounts";
import { hasJsonContentType, isApiRequestAllowed } from "@/lib/request-security";
import { acquireModelRuntimeUse } from "@/lib/session-model-refresh";
import { getRpcSession, startRpcSession } from "@/lib/rpc-manager";
import { resolveSessionPath } from "@/lib/session-reader";

export const dynamic = "force-dynamic";

class RequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Existing session: its runtime, accounts, model and recent conversation. */
async function fixInSession(sessionId: string, text: string, signal: AbortSignal) {
  const filePath = await resolveSessionPath(sessionId);
  if (!filePath) throw new RequestError("Session not found", 404);
  const existing = getRpcSession(sessionId);
  const { session } = existing?.isAlive() ? { session: existing } : await startRpcSession(sessionId, filePath, undefined);
  await session.waitUntilReady?.();
  const inner = session.inner as unknown as AgentSession;
  const agent = inner.agent;
  const releaseRuntime = acquireModelRuntimeUse(inner.modelRuntime);
  try {
    const model = resolveDictationModel(inner.modelRuntime, readDictationModel(), agent.state.model);
    return await fixDictatedText({
      runtime: inner.modelRuntime,
      model,
      text,
      conversation: buildDictationContext([...agent.state.messages]),
      signal,
      baseOptions: { transport: agent.transport, thinkingBudgets: agent.thinkingBudgets, maxRetryDelayMs: agent.maxRetryDelayMs },
    });
  } finally {
    releaseRuntime();
  }
}

/** New-session draft: no conversation yet; the draft's model and account choice. */
async function fixInDraft(body: Record<string, unknown>, text: string, signal: AbortSignal) {
  if (typeof body.cwd !== "string" || !body.cwd) throw new RequestError("cwd or sessionId is required", 400);
  const cwd = resolve(body.cwd);
  const cwdStat = await stat(cwd).catch(() => null);
  if (!cwdStat?.isDirectory()) throw new RequestError(`Not a directory: ${cwd}`, 400);
  if (!isExistingFilePathAllowed(cwd, await getAllowedFileRoots())) throw new RequestError("Access denied", 403);
  if (body.model !== undefined && body.model !== null && !isDictationModelSelection(body.model)) {
    throw new RequestError("Invalid model", 400);
  }
  let accounts: AccountSelection;
  if (body.accounts === undefined || body.accounts === null) accounts = await getProjectAccounts(cwd);
  else if (isRecord(body.accounts)) accounts = body.accounts as AccountSelection;
  else throw new RequestError("Invalid account selection", 400);
  validateAccountSelection(accounts);
  // Global extensions only: a draft must not run untrusted project extension code.
  const runtime: ModelRuntime = await createModelRuntimeWithExtensions(
    Object.keys(accounts).length ? prepareAccountModelRuntime(accounts) : undefined,
  );
  const model = resolveDictationModel(runtime, readDictationModel(), body.model as { provider: string; modelId: string } | null | undefined);
  return fixDictatedText({ runtime, model, text, signal });
}

export async function POST(req: Request) {
  if (!isApiRequestAllowed(req)) return NextResponse.json({ error: "Untrusted API request" }, { status: 403 });
  if (!hasJsonContentType(req)) return NextResponse.json({ error: "Content-Type must be application/json" }, { status: 415 });
  try {
    const body: unknown = await req.json().catch(() => null);
    if (!isRecord(body)) throw new RequestError("Invalid request", 400);
    let text: string;
    try { text = validateDictationText(body.text); } catch (error) { throw new RequestError((error as Error).message, 400); }
    const result = typeof body.sessionId === "string" && body.sessionId
      ? await fixInSession(body.sessionId, text, req.signal)
      : await fixInDraft(body, text, req.signal);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: error instanceof RequestError ? error.status : 500 },
    );
  }
}
