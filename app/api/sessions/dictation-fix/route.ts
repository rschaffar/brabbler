import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import { NextResponse } from "next/server";
import { createAgentSessionServices, getAgentDir, type AgentSession } from "@earendil-works/pi-coding-agent";
import { createAccountModelRuntime } from "@/lib/account-model-runtime";
import {
  DictationModelError,
  buildDictationContext,
  fixDictatedText,
  resolveDictationModel,
  validateDictationText,
  type DictationComplete,
} from "@/lib/dictation-fix";
import { isDictationModelSelection, readDictationModel } from "@/lib/dictation-settings";
import { getAllowedFileRoots, isExistingFilePathAllowed } from "@/lib/file-access";
import { projectTrustReloadOptions } from "@/lib/project-trust";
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

/** Existing session: its request pipeline, accounts, model and recent conversation. */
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
    // Same path as generated titles: the agent's stream function carries the
    // session's provider hooks, retry/timeout settings and client identity.
    const complete: DictationComplete = async (selected, context, options) => {
      const apiKey = await agent.getApiKey?.(selected.provider);
      const stream = await agent.streamFunction(selected, context, { ...options, ...(apiKey ? { apiKey } : {}) });
      return stream.result();
    };
    return await fixDictatedText({
      complete,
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

/** New-chat draft: no conversation yet; the draft's cwd, model and account choice. */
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
  try { validateAccountSelection(accounts); } catch (error) { throw new RequestError((error as Error).message, 400); }
  // Same runtime composition as /api/models for this cwd, so every model the
  // picker offers resolves here; project extensions load only when trusted.
  const agentDir = getAgentDir();
  const trustReloadOptions = projectTrustReloadOptions(cwd, agentDir);
  const modelRuntime = Object.keys(accounts).length ? await createAccountModelRuntime(accounts, { agentDir }) : undefined;
  const { modelRuntime: runtime } = await createAgentSessionServices({
    cwd,
    agentDir,
    ...(modelRuntime ? { modelRuntime } : {}),
    ...(trustReloadOptions ? { resourceLoaderReloadOptions: trustReloadOptions } : {}),
  });
  const model = resolveDictationModel(runtime, readDictationModel(), body.model as { provider: string; modelId: string } | null | undefined);
  return fixDictatedText({ complete: (selected, context, options) => runtime.completeSimple(selected, context, options), model, text, signal });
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
    const status = error instanceof RequestError ? error.status : error instanceof DictationModelError ? 409 : 500;
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status });
  }
}
