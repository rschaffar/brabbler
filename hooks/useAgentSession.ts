"use client";

import { useState, useCallback, useRef, useEffect, useLayoutEffect, useMemo, useReducer, type SetStateAction } from "react";
import type {
  AgentMessage,
  BlockingExtensionUiRequest,
  ExtensionStatusItem,
  ExtensionUiRequest,
  ExtensionWidgetItem,
  SessionInfo,
  SessionEntry,
  SessionTreeNode,
  ToolResultMessage,
  UserMessage,
} from "@/lib/types";
import { isBlockingExtensionUiRequest } from "@/lib/browser-notifications";
import { isHistoryOnlySession } from "@/lib/session-directory";
import { clearQuestionDraft, reconcileQuestionDrafts } from "@/lib/question-set-drafts";
import { useI18n } from "./useI18n";
import { normalizeToolCalls } from "@/lib/normalize";
import { completedMessageUpdate, mergeCanonicalTranscript } from "@/lib/live-transcript";
import { retainTranscriptTail } from "@/lib/transcript-retention";
import { deferMessageThinking, deferToolResultBase64Images } from "@/lib/session-context";
import { isModelSpeed, type ModelSpeed } from "@/lib/model-speed";
import { appendOperationReceipt, collapseOperationReceipts, operationReceiptMessage } from "@/lib/operation-receipts";
import { appendInteractionReceipt, interactionReceiptMessage, mergeInteractionReceiptHistory, receiptBranchContains } from "@/lib/interaction-receipts";
import { isPromptRejectedError, sendAgentCommand } from "@/lib/agent-client";
import {
  deleteSessionViewSnapshot,
  getSessionViewSnapshot,
  setSessionViewSnapshot,
} from "@/lib/session-view-cache";
import { clearDraft, rekeyDraft, restoreDraftSubmission } from "@/lib/draft-store";
import { getPreferredToolPreset, setPreferredToolPreset } from "@/lib/tool-preset-preference";
import { CONFIGURED_TOOL_PRESET, getPresetFromToolNames, getToolNamesForPreset, type ToolEntry, type ToolPreset } from "@/lib/tool-presets";
import type { SessionStatsInfo } from "@/lib/pi-types";
import { mergeSessionStats, type SessionFileStats } from "@/lib/session-stats";
import { userMessageKey } from "@/lib/prompt-recovery";
import { AgentEventConnection } from "@/lib/agent-event-connection";
import { createAgentSessionMaintenanceScope } from "@/lib/agent-session-maintenance";
import { agentSessionPolicyClock, type AgentSessionPolicyClock } from "@/lib/agent-session-policy-clock";
import { isSystemMessageEvent } from "@/lib/agent-event-wire";
import { getToolExecutionProgress } from "@/lib/tool-execution-progress";
import { updateExtensionWidgets } from "@/lib/extension-widgets";
import {
  CHAT_SCROLL_REATTACH_TOLERANCE,
  CHAT_SCROLL_TAIL_TOLERANCE,
  getLiveFollowAttached,
  shouldShowScrollToLatest,
} from "@/lib/chat-lazy-load";
import {
  createStreamingStore,
  type ClientAssistantMessageEvent,
} from "@/lib/streaming-message";

import { NO_NATIVE_RESOURCES, validateNativeResourceSelection, type NativeResourceSelection } from "@/lib/session-native-resources";

export interface SessionData {
  sessionId: string;
  filePath: string;
  totalActiveMs: number;
  tree: SessionTreeNode[];
  leafId: string | null;
  toolNames?: string[];
  nativeResources?: NativeResourceSelection;
  modelSpeed?: ModelSpeed;
  /** Opaque freshness token for the session view cache (summary tree reads). */
  snapshotRevision?: string | null;
  /** "summary" when `tree` carries the body-free navigation format. */
  treeFormat?: "summary";
  context: {
    messages: AgentMessage[];
    entryIds: string[];
    oldestEntryId: string | null;
    hasMore: boolean;
    thinkingLevel: string;
    model: { provider: string; modelId: string } | null;
  };
  /** Cumulative usage over ALL session-file entries (incl. compacted history). */
  stats?: SessionFileStats;
  /** True when GET ?force=1 dropped a stale live wrapper and rebuilt from disk. */
  wrapperRebuilt?: boolean;
  possibleInterruptedRun?: { runId: string; startedAt: string } | null;
}

type NavigationResult = { cancelled: true } | { cancelled: false; leafId: string | null };
function navigationAcknowledged(result: NavigationResult | null | undefined): result is Extract<NavigationResult, { cancelled: false }> {
  return result?.cancelled === false && (result.leafId === null || typeof result.leafId === "string");
}

interface AgentEvent {
  type: string;
  [key: string]: unknown;
}

interface CompactCommandResult {
  tokensBefore?: number;
  estimatedTokensAfter?: number;
}

interface LastAssistantTextResponse {
  text?: string;
}

type AgentStateResponse = {
  nativeResources?: NativeResourceSelection;
  model?: { provider: string; id: string };
  modelDefinitionRefresh?: { refreshing: boolean; error?: string };
  contextUsage?: { percent: number | null; contextWindow: number; tokens: number | null } | null;
  systemPrompt?: string;
  thinkingLevel?: string;
  modelSpeed?: ModelSpeed;
  isStreaming?: boolean;
  isPromptRunning?: boolean;
  isBashRunning?: boolean;
  isCompacting?: boolean;
  autoCompactionEnabled?: boolean;
  extensionStatuses?: ExtensionStatusItem[];
  extensionWidgets?: ExtensionWidgetItem[];
  queuedMessages?: { steering?: string[]; followUp?: string[] } | null;
};

export interface QueuedMessages {
  steering: string[];
  followUp: string[];
}

function normalizeQueuedMessages(q?: { steering?: string[]; followUp?: string[] } | null): QueuedMessages {
  return { steering: q?.steering ?? [], followUp: q?.followUp ?? [] };
}

interface UiTranscript { messages: AgentMessage[]; entryIds: string[] }
/** Empty IDs represent not-yet-persisted live messages, not navigation targets. */
function alignEntryIds(messages: AgentMessage[], entryIds: string[]): string[] {
  return Array.from({ length: messages.length }, (_, index) => entryIds[index] ?? "");
}

type ExtensionUiDialogRequest = Extract<ExtensionUiRequest, { method: "select" | "confirm" | "input" | "editor" | "ask_user" | "ask_user_batch" | "plugin_card" }>;
type ExtensionUiCustomRequest = Extract<ExtensionUiRequest, { method: "custom" }>;
export type NoticeType = "info" | "success" | "warning" | "error";

export type NoticeItem = {
  id: string;
  message: string;
  type: NoticeType;
  exiting?: boolean;
};

type NoticeState = {
  visible: NoticeItem[];
  pending: NoticeItem[];
};

type NoticeAction =
  | { type: "add"; notice: NoticeItem }
  | { type: "mark_oldest_exiting" }
  | { type: "remove"; id: string };

export type AgentPhase =
  | { kind: "waiting_model" }
  | { kind: "running_command" }
  | { kind: "running_tools"; tools: { id: string; name: string; progress?: string }[] }
  | null;

export interface CompactResultInfo {
  reason: "manual" | "threshold" | "overflow" | "auto" | string;
  tokensBefore: number;
  estimatedTokensAfter: number;
}

export interface SlashCommandInfo {
  name: string;
  description?: string;
  source: "extension" | "prompt" | "skill";
  sourceInfo?: {
    path: string;
    source: string;
    scope: "user" | "project" | "temporary";
    origin: "package" | "top-level";
    baseDir?: string;
  };
}

export type BuiltinSlashCommandResult =
  | { handled: false }
  | { handled: true; message?: string; error?: string; action?: "openSessionStats" };

export interface UseAgentSessionOptions {
  session: SessionInfo | null;
  sessionRunning?: boolean;
  newSessionCwd: string | null;
  newSessionDraftKey: string | null;
  /** Explicit New, not a passive project welcome composer. */
  persistNewSession?: boolean;
  onAgentEnd?: () => void;
  onRecoveryDismissed?: () => void;
  onAttentionNeeded?: (request: BlockingExtensionUiRequest) => void;
  onSessionCreated?: (session: SessionInfo, sourceDraftKey: string) => void;
  onSessionForked?: (newSessionId: string) => void;
  modelsRefreshKey?: number;
  onAccountSelectionChange?: (accounts: Readonly<Record<string, string>>) => void;
  /** Instance-owned elapsed-policy capability; default remains native time. */
  policyClock?: AgentSessionPolicyClock;
  /** Passive grace-only native handle observation; observer must not throw.
   * No observer means no added promise handlers, timer wrappers or policy. */
  onGraceTimer?: (handle: ReturnType<typeof setTimeout>) => void;
  chatInputRef?: React.RefObject<ChatInputHandle | null>;
  onBranchDataChange?: (tree: SessionTreeNode[], activeLeafId: string | null, onLeafChange: (leafId: string | null) => void) => void;
  onSystemPromptChange?: (prompt: string | null) => void;
  onSystemToolsChange?: (tools: ToolEntry[] | null) => void;
  /** Registers an action that lazily starts the session and loads its prompt and tools. */
  onSystemInfoLoaderChange?: (loader: (() => Promise<void>) | null) => void;
  onSessionStatsPanelOpen?: () => void;
  setToolPreset?: (preset: ToolPreset) => void;
  deferInitialScroll?: boolean;
}

export type ThinkingLevelOption = "auto" | "off" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max";
type ConcreteThinkingLevel = Exclude<ThinkingLevelOption, "auto">;

function asConcreteThinkingLevel(value?: string | null): ConcreteThinkingLevel | null {
  if (!value || value === "auto") return null;
  return value as ConcreteThinkingLevel;
}

const PROMPT_SETTLE_INITIAL_DELAY_MS = 800;
const PROMPT_SETTLE_POLL_MS = 600;
const PROMPT_SETTLE_MAX_MS = 20_000;
const EVENT_STREAM_IDLE_GRACE_MS = 30_000;
const AGENT_STATE_RECONCILE_MS = 15_000;
const MODEL_SPEED_REQUEST_TIMEOUT_MS = 10_000;
const BASH_STATE_RECONCILE_MS = 1_000;
const EVENT_STREAM_READY_TIMEOUT_MS = 60_000;
const EVENT_STREAM_RECONNECT_DELAY_MS = 1_000;
const SESSION_LEASE_RENEW_INTERVAL_MS = 30_000;
// Retry temporary model-list failures without requiring a page refresh.
const MODELS_RETRY_DELAYS_MS = [2_000, 5_000, 10_000];
const MAX_NOTICES = 5;
const NOTICE_VISIBLE_MS = 5000;
const NOTICE_EXIT_ANIMATION_MS = 180;
function createNoticeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function markOldestNoticeExiting(notices: NoticeItem[]): NoticeItem[] {
  const index = notices.findIndex((notice) => !notice.exiting);
  if (index === -1) return notices;
  return notices.map((notice, i) => (
    i === index ? { ...notice, exiting: true } : notice
  ));
}

function fillPendingNotices(visible: NoticeItem[], pending: NoticeItem[]): NoticeState {
  let nextVisible = visible;
  let nextPending = pending;
  while (nextPending.length > 0 && nextVisible.length < MAX_NOTICES) {
    const [next, ...rest] = nextPending;
    nextVisible = [...nextVisible, next];
    nextPending = rest;
  }
  if (nextPending.length > 0 && !nextVisible.some((notice) => notice.exiting)) {
    nextVisible = markOldestNoticeExiting(nextVisible);
  }
  return { visible: nextVisible, pending: nextPending };
}

function noticeReducer(state: NoticeState, action: NoticeAction): NoticeState {
  switch (action.type) {
    case "add": {
      if (state.visible.some((notice) => notice.exiting) || state.visible.length >= MAX_NOTICES) {
        return {
          visible: state.visible.some((notice) => notice.exiting)
            ? state.visible
            : markOldestNoticeExiting(state.visible),
          pending: [...state.pending, action.notice],
        };
      }
      return { ...state, visible: [...state.visible, action.notice] };
    }
    case "mark_oldest_exiting":
      return { ...state, visible: markOldestNoticeExiting(state.visible) };
    case "remove": {
      const visible = state.visible.filter((notice) => notice.id !== action.id);
      return fillPendingNotices(visible, state.pending);
    }
    default:
      return state;
  }
}

function readCompactResult(result: unknown, reason: string): CompactResultInfo | null {
  if (!result || typeof result !== "object") return null;
  const r = result as CompactCommandResult;
  if (typeof r.tokensBefore !== "number" || typeof r.estimatedTokensAfter !== "number") return null;
  return { reason, tokensBefore: r.tokensBefore, estimatedTokensAfter: r.estimatedTokensAfter };
}

export interface ChatInputHandle {
  focus: () => void;
  insertText: (text: string) => void;
  insertIfEmpty: (content: string) => void;
  replaceMessage: (message: UserMessage) => void;
  prependText: (text: string) => void;
  addImages: (files: File[]) => void;
  rekeyDraft: (previousKey: string, nextKey: string) => void;
  restoreSubmission: (text: string, images?: Array<{ data: string; mimeType: string }>, targetDraftKey?: string) => void;
}

export interface AttachedImage {
  data: string;
  mimeType: string;
  previewUrl: string;
}

type SelectedModel = { provider: string; modelId: string };
type ModelEntry = { id: string; name: string; provider: string };
type ModelsResponse = {
  models: Record<string, string>;
  modelList?: ModelEntry[];
  defaultModel?: SelectedModel | null;
  defaultThinkingLevel?: string | null;
  modelThinkingDefaults?: Record<string, string | null>;
  thinkingLevels?: Record<string, string[]>;
  thinkingLevelMaps?: Record<string, Record<string, string | null>>;
  thinkingLevelPins?: Record<string, string>;
  modelError?: string;
  modelScopeWarnings?: string[];
};

type SlashCommandsResponse = {
  commands?: SlashCommandInfo[];
};

export function useAgentSession(opts: UseAgentSessionOptions) {
  const { t } = useI18n();
  const policyClock = opts.policyClock ?? agentSessionPolicyClock;
  const onGraceTimerRef = useRef(opts.onGraceTimer);
  onGraceTimerRef.current = opts.onGraceTimer;
  const [maintenanceWork] = useState(() => createAgentSessionMaintenanceScope({
    reportUnexpected: (name, error) => { console.error(`Unexpected agent-session maintenance (${name}):`, error); },
  }));
  const {
    session, newSessionCwd, newSessionDraftKey, onAgentEnd, onRecoveryDismissed, onAttentionNeeded, onSessionCreated, onSessionForked,
    modelsRefreshKey, onAccountSelectionChange, onBranchDataChange, onSystemPromptChange, onSystemToolsChange, onSystemInfoLoaderChange, onSessionStatsPanelOpen,
  } = opts;

  const isNew = session === null && newSessionCwd !== null;

  const [data, setData] = useState<SessionData | null>(null);
  const [loading, setLoading] = useState(!isNew);
  const [error, setError] = useState<string | null>(null);
  const [possibleInterruptedRun, setPossibleInterruptedRun] = useState<{ runId: string; startedAt: string } | null>(null);
  const [activeLeafId, setActiveLeafId] = useState<string | null>(null);
  // One state update keeps synthetic anchors and their IDs atomic, including
  // events batched with live messages that do not have persisted IDs yet.
  const transcriptRevisionRef = useRef(0);
  const pendingHistoryReadsRef = useRef(0);
  const [retentionCheck, setRetentionCheck] = useState(0);
  const retentionAllowedRef = useRef(!opts.deferInitialScroll);
  const activeToolCallsRef = useRef(new Set<string>());
  const historyWindowRevisionRef = useRef(0);
  const [{ messages, entryIds }, updateTranscript] = useState<UiTranscript>({ messages: [], entryIds: [] });
  const setTranscript = useCallback((update: SetStateAction<UiTranscript>) => {
    transcriptRevisionRef.current += 1;
    updateTranscript(update);
  }, []);
  const setMessages = useCallback((update: SetStateAction<AgentMessage[]>) => {
    setTranscript((current) => {
      const next = typeof update === "function" ? update(current.messages) : update;
      return { messages: next, entryIds: alignEntryIds(next, current.entryIds) };
    });
  }, [setTranscript]);
  const setEntryIds = useCallback((update: SetStateAction<string[]>) => {
    setTranscript((current) => ({ ...current, entryIds: alignEntryIds(current.messages, typeof update === "function" ? update(current.entryIds) : update) }));
  }, [setTranscript]);
  const [activeToolResults, setActiveToolResults] = useState<Map<string, ToolResultMessage>>(new Map());
  const [historyCursor, setHistoryCursor] = useState<string | null>(null);
  const [hasEarlierMessages, setHasEarlierMessages] = useState(false);
  const [streamingStore] = useState(createStreamingStore);
  const dispatch = streamingStore.dispatch;
  const [agentRunning, setAgentRunning] = useState(false);
  const [bashRunning, setBashRunning] = useState(false);
  const [pendingBash, setPendingBash] = useState<{ command: string; excludeFromContext: boolean } | null>(null);
  const [modelNames, setModelNames] = useState<Record<string, string>>({});
  const [modelList, setModelList] = useState<ModelEntry[]>([]);
  const [modelError, setModelError] = useState<string | null>(null);
  const [modelDefinitionError, setModelDefinitionError] = useState<string | null>(null);
  const [modelScopeWarnings, setModelScopeWarnings] = useState<string[]>([]);
  const [modelThinkingLevels, setModelThinkingLevels] = useState<Record<string, string[]>>({});
  const [modelThinkingLevelMaps, setModelThinkingLevelMaps] = useState<Record<string, Record<string, string | null>>>({});
  const [newSessionModel, setNewSessionModel] = useState<SelectedModel | null>(null);
  const [newSessionDefaultModel, setNewSessionDefaultModel] = useState<SelectedModel | null>(null);
  const [toolPreset, setToolPreset] = useState<ToolPreset>(CONFIGURED_TOOL_PRESET);
  const toolPresetRef = useRef(toolPreset);
  toolPresetRef.current = toolPreset;
  const [newSessionThinkingLevel, setNewSessionThinkingLevel] = useState<ConcreteThinkingLevel | null>(null);
  const [newSessionDefaultThinkingLevel, setNewSessionDefaultThinkingLevel] = useState<ConcreteThinkingLevel | null>(null);
  const [currentThinkingOverride, setCurrentThinkingOverride] = useState<ConcreteThinkingLevel | null>(null);
  const [liveThinkingLevel, setLiveThinkingLevel] = useState<ConcreteThinkingLevel | null>(null);
  const [modelSpeed, setModelSpeed] = useState<ModelSpeed>("standard");
  const [modelSpeedChanging, setModelSpeedChanging] = useState(false);
  const [modelSpeedRecovery, setModelSpeedRecovery] = useState<string | null>(null);
  const [retryInfo, setRetryInfo] = useState<{ attempt: number; maxAttempts: number; errorMessage?: string } | null>(null);
  const [contextUsage, setContextUsage] = useState<{ percent: number | null; contextWindow: number; tokens: number | null } | null>(null);
  const [systemPrompt, setSystemPrompt] = useState<string | null>(null);
  const [forkingEntryId, setForkingEntryId] = useState<string | null>(null);
  const [currentModelOverride, setCurrentModelOverride] = useState<{ provider: string; modelId: string } | null>(null);
  const [liveModel, setLiveModel] = useState<{ provider: string; modelId: string } | null>(null);
  const [pendingModel, setPendingModel] = useState<{ provider: string; modelId: string } | null>(null);
  const [modelSwitching, setModelSwitching] = useState(false);
  const [isCompacting, setIsCompacting] = useState(false);
  // Compaction can start/end within one prompt. New events, commands and reads
  // invalidate older snapshots independently of the prompt's run generation.
  const compactionVersionRef = useRef(0);
  // Manual POST admission and its SSE start describe one phase. Only a new
  // inactive -> active transition changes ownership; its end still permits the
  // POST to publish its result, but a later phase invalidates that completion.
  const compactionPhaseRef = useRef({ active: false, generation: 0 });
  const setCompactionState = useCallback((active: boolean) => {
    if (active && !compactionPhaseRef.current.active) compactionPhaseRef.current.generation += 1;
    compactionPhaseRef.current.active = active;
    compactionVersionRef.current += 1;
    setIsCompacting(active);
  }, []);
  const [autoCompactionEnabled, setAutoCompactionEnabled] = useState(true);
  const [compactError, setCompactError] = useState<string | null>(null);
  const [compactResult, setCompactResult] = useState<CompactResultInfo | null>(null);
  const [agentPhase, setAgentPhase] = useState<AgentPhase>(null);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [slashCommands, setSlashCommands] = useState<SlashCommandInfo[]>([]);
  const [slashCommandsLoading, setSlashCommandsLoading] = useState(false);
  const [noticeState, dispatchNotice] = useReducer(noticeReducer, { visible: [], pending: [] });
  const [sessionStatsOverride, setSessionStatsOverride] = useState<SessionStatsInfo | null>(null);
  const [extensionDialog, setExtensionDialog] = useState<ExtensionUiDialogRequest | null>(null);
  const [extensionCustomUi, setExtensionCustomUi] = useState<ExtensionUiCustomRequest | null>(null);
  const [extensionStatuses, setExtensionStatuses] = useState<ExtensionStatusItem[]>([]);
  const [extensionWidgets, setExtensionWidgets] = useState<ExtensionWidgetItem[]>([]);
  const [queuedMessages, setQueuedMessages] = useState<QueuedMessages>({ steering: [], followUp: [] });

  const eventConnectionRef = useRef<AgentEventConnection | null>(null);
  const eventStreamGraceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const eventStreamGraceGenerationRef = useRef(0);
  const eventStreamGraceActiveRef = useRef(false);
  const sessionIdRef = useRef<string | null>(session?.id ?? null);
  const sessionPropIdRef = useRef<string | null>(session?.id ?? null);
  // False while the session carries no tool selection of its own, so its loadout
  // follows settings.json defaultTools and the picker must say so rather than
  // labelling it with whichever preset the resolved tools happen to match.
  const sessionToolsPinnedRef = useRef(false);
  const agentRunningRef = useRef(false);
  const sdkAgentActiveRef = useRef(false);
  const rpcPromptPendingRef = useRef(false);
  const notifiedPromptRunIdRef = useRef(-1);
  const bashRunningRef = useRef(false);
  const bashRecoveryIdRef = useRef(0);
  const handleAgentEventRef = useRef<((event: AgentEvent) => void) | null>(null);
  const initialScrollDoneRef = useRef(Boolean(opts.deferInitialScroll));
  const pendingScrollToBottomRef = useRef(false);
  const isNearBottomRef = useRef(true);
  const previousScrollTopRef = useRef(0);
  const liveFollowFrameRef = useRef<number | null>(null);
  const executeBashRef = useRef<(command: string, excludeFromContext: boolean) => Promise<void> | undefined>(undefined);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const ensuringNewSessionRef = useRef<Promise<string | null> | null>(null);
  const newSessionPromotedRef = useRef(false);
  const nativeToolsApplyingRef = useRef(false);
  const newSessionModelOverrideRef = useRef<SelectedModel | null>(null);
  const newSessionAccountsRef = useRef<Record<string, string> | null>(null);
  const thinkingLevelOverrideRef = useRef<ConcreteThinkingLevel | null>(null);
  const modelSpeedRef = useRef<ModelSpeed>("standard");
  const modelSpeedRevisionRef = useRef(0);
  const modelSpeedChangingRef = useRef(false);
  const thinkingLevelPinsRef = useRef<Record<string, string>>({});
  const defaultThinkingLevelRef = useRef<ConcreteThinkingLevel | null>(null);
  const modelThinkingDefaultsRef = useRef<Record<string, string | null> | null>(null);
  const promptRunIdRef = useRef(0);
  const optimisticUserMessageKeyRef = useRef<string | null>(null);
  const modelSwitchPendingRef = useRef(false);
  const modelSelectionVersionRef = useRef(0);
  const modelsRequestVersionRef = useRef(0);
  const loadModelsRef = useRef<((signal?: AbortSignal) => Promise<void>) | null>(null);
  const draftKeyAliasesRef = useRef(new Map<string, string>());
  const sessionHookMountedRef = useRef(true);
  // In-flight session reads, keyed by session id (or force:<id> for fresh reads).
  const loadFlightsRef = useRef(new Map<string, Promise<unknown>>());
  // Latest settled view state, readable from the unmount cleanup without
  // re-subscribing it. Assigned every render like sessionPropIdRef below.
  const dataRef = useRef<SessionData | null>(null);
  const messagesRef = useRef<AgentMessage[]>([]);
  const entryIdsRef = useRef<string[]>([]);
  const activeLeafIdRef = useRef<string | null>(null);
  const branchViewRevisionRef = useRef(0);
  const historyCursorRef = useRef<string | null>(null);
  const hasEarlierMessagesRef = useRef(false);

  sessionPropIdRef.current = session?.id ?? null;
  dataRef.current = data;
  messagesRef.current = messages;
  entryIdsRef.current = entryIds;
  activeLeafIdRef.current = activeLeafId;
  historyCursorRef.current = historyCursor;
  hasEarlierMessagesRef.current = hasEarlierMessages;

  if (!eventConnectionRef.current) {
    eventConnectionRef.current = new AgentEventConnection({
      createSource: (sid) => new EventSource(`/api/agent/${encodeURIComponent(sid)}/events`),
      onEvent: (event) => handleAgentEventRef.current?.(event as AgentEvent),
      shouldMaintain: (sid) => (
        sessionHookMountedRef.current
        && sessionIdRef.current === sid
        && (
          agentRunningRef.current
          || eventStreamGraceActiveRef.current
          || sessionPropIdRef.current === sid
        )
      ),
      readinessTimeoutMs: EVENT_STREAM_READY_TIMEOUT_MS,
      reconnectDelayMs: EVENT_STREAM_RECONNECT_DELAY_MS,
      onMaintenanceWork: (work) => { maintenanceWork.observe("event-maintenance", work); },
      onUnexpectedError: (error) => {
        console.error("Failed to maintain the agent event stream:", error);
      },
    });
  }

  const setToolPresetState = opts.setToolPreset ?? setToolPreset;
  const existingSessionId = session?.id;

  useLayoutEffect(() => {
    if (!existingSessionId && (!isNew || sessionIdRef.current)) return;
    // Layout hydration must reach startup even if React flushes the initial
    // passive effects before committing this state update.
    toolPresetRef.current = getPreferredToolPreset();
    setToolPresetState(toolPresetRef.current);
  }, [existingSessionId, isNew, setToolPresetState]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const container = scrollContainerRef.current;
    if (!container) return;
    // Scroll the chat container itself instead of scrolling a sentinel element
    // into view: that propagates to every scrollable ancestor, and on mobile
    // the keyboard-shifted document layer visibly jumps the whole app while
    // streaming content follows the tail.
    container.scrollTo({ top: container.scrollHeight, behavior });
    previousScrollTopRef.current = container.scrollTop;
    const resumeRetention = !retentionAllowedRef.current;
    retentionAllowedRef.current = true;
    if (resumeRetention) setRetentionCheck(current => current + 1);
  }, []);

  // StreamingReply invokes this after its chunk has reached the DOM. The SSE
  // frame alone can run before React commits the new content.
  const followLiveOutput = useCallback(() => {
    if (!pendingScrollToBottomRef.current && isNearBottomRef.current) {
      scrollToBottom("auto");
    }
  }, [scrollToBottom]);

  const currentModel = currentModelOverride ?? liveModel ?? data?.context.model ?? pendingModel ?? null;
  const displayModel = isNew
    ? (newSessionModel ?? newSessionDefaultModel)
    : currentModel ?? (data?.context.messages.length === 0 ? newSessionDefaultModel : null);
  const contextThinkingLevel = asConcreteThinkingLevel(
    data?.context.thinkingLevel && data.context.thinkingLevel !== "off"
      ? data.context.thinkingLevel
      : null,
  );
  const currentThinkingLevel = currentThinkingOverride ?? liveThinkingLevel ?? contextThinkingLevel;
  const displayThinkingLevel = isNew
    ? (newSessionThinkingLevel ?? newSessionDefaultThinkingLevel)
    : currentThinkingLevel ?? (data?.context.messages.length === 0 ? newSessionDefaultThinkingLevel : null);
  const composerDraftKey = session?.id ?? newSessionDraftKey ?? undefined;

  const syncLiveModel = useCallback((state: AgentStateResponse | undefined, speedRevision: number) => {
    setModelDefinitionError(state?.modelDefinitionRefresh?.error ?? null);
    if (isModelSpeed(state?.modelSpeed) && speedRevision === modelSpeedRevisionRef.current && !modelSpeedChangingRef.current) {
      modelSpeedRef.current = state.modelSpeed;
      setModelSpeed(state.modelSpeed);
    }
    setLiveModel(state?.model
      ? { provider: state.model.provider, modelId: state.model.id }
      : null);
    if (state?.thinkingLevel !== undefined) {
      setLiveThinkingLevel(asConcreteThinkingLevel(state.thinkingLevel));
    }
  }, []);

  const resolveComposerDraftKey = useCallback((key: string | undefined) => {
    if (!key) return undefined;
    let resolved = key;
    const visited = new Set<string>();
    while (!visited.has(resolved)) {
      visited.add(resolved);
      const next = draftKeyAliasesRef.current.get(resolved);
      if (!next) break;
      resolved = next;
    }
    return resolved;
  }, []);

  const restoreSubmission = useCallback((
    text: string,
    images: AttachedImage[] | undefined,
    targetDraftKey: string | undefined,
  ) => {
    const draftImages = images?.map(({ data, mimeType }) => ({ data, mimeType }));
    const destinationDraftKey = resolveComposerDraftKey(targetDraftKey);
    if (
      !sessionHookMountedRef.current
      && !newSessionPromotedRef.current
      && !opts.persistNewSession
      && targetDraftKey === newSessionDraftKey
    ) return;
    const input = sessionHookMountedRef.current ? opts.chatInputRef?.current : null;
    if (input) {
      input.restoreSubmission(text, draftImages, destinationDraftKey);
    } else if (destinationDraftKey) {
      restoreDraftSubmission(destinationDraftKey, text, draftImages);
    }
  }, [newSessionDraftKey, opts.chatInputRef, opts.persistNewSession, resolveComposerDraftKey]);

  const sessionStats = useMemo(() => {
    if (sessionStatsOverride) {
      return {
        ...sessionStatsOverride,
        totalActiveMs: data?.totalActiveMs,
        ...(contextUsage ? { contextUsage } : {}),
      };
    }
    const fileStats = data?.stats;
    const stats = mergeSessionStats(fileStats, data?.context.messages ?? [], messages);
    if (stats.tokens.total === 0 && messages.length === 0 && !fileStats) return null;
    return {
      sessionFile: data?.filePath || undefined,
      sessionId: sessionIdRef.current ?? session?.id ?? "",
      sessionName: session?.name,
      ...stats,
      totalActiveMs: data?.totalActiveMs,
      ...(contextUsage ? { contextUsage } : {}),
    } satisfies SessionStatsInfo;
  }, [messages, sessionStatsOverride, contextUsage, data?.context.messages, data?.filePath, data?.totalActiveMs, data?.stats, session?.id, session?.name]);

  useLayoutEffect(() => {
    // Deliberate scrollback is user-owned growth. Never shrink that window or
    // compete with an in-flight page/restore; returning to the live tail opts
    // back into retention. No SSE/session runtime lifetime changes here.
    if (!retentionAllowedRef.current || !isNearBottomRef.current || pendingHistoryReadsRef.current) return;
    const current = { messages, entryIds };
    const retained = retainTranscriptTail(current, activeToolCallsRef.current, undefined, agentRunningRef.current || rpcPromptPendingRef.current || sdkAgentActiveRef.current);
    if (retained === current) return;
    const cursor = retained.entryIds[0];
    historyWindowRevisionRef.current++;
    setTranscript(retained);
    historyCursorRef.current = cursor;
    hasEarlierMessagesRef.current = true;
    setHistoryCursor(cursor);
    setHasEarlierMessages(true);
    setData(previous => previous ? { ...previous,
      stats: mergeSessionStats(previous.stats, previous.context.messages, messages),
      context: { ...previous.context, ...retained, oldestEntryId: cursor, hasMore: true },
    } : previous);
    // The old cache must not remain a second owner of the discarded window.
    if (sessionIdRef.current) deleteSessionViewSnapshot(sessionIdRef.current);
    pendingScrollToBottomRef.current = true;
  }, [messages, entryIds, retentionCheck, setTranscript]);

  const loadSession = useCallback(async (sid: string, showLoading = false, includeState = false, options?: { force?: boolean; fresh?: boolean; confirmedIdle?: boolean; navigationLeaf?: string | null }, shouldApply?: () => boolean) => {
    const selectionVersionAtRead = modelSelectionVersionRef.current;
    // Single-flight: concurrent reads for the same session (mount + SSE settle +
    // reconcile) share one request unless the caller asks for a fresh read.
    // fresh bypasses client coalescing; force also probes disk for external writes.
    const flightKey = options?.force ? `force:${sid}` : sid;
    const inflight = options?.force || options?.fresh || shouldApply ? undefined : loadFlightsRef.current.get(flightKey);
    if (inflight) return await inflight;
  const flight = (async (): Promise<unknown> => {
    const speedRevisionAtRead = modelSpeedRevisionRef.current;
    const viewLeafAtRead = activeLeafIdRef.current;
    const viewRevisionAtRead = branchViewRevisionRef.current;
    const followsLiveAtRead = viewLeafAtRead === (dataRef.current?.leafId ?? null);
    if (!showLoading && !followsLiveAtRead) return "superseded";
    if (!shouldApply) pendingHistoryReadsRef.current += 1;
    let messagesLoaded = false;
    try {
      if (showLoading) setLoading(true);
      const params = new URLSearchParams({ deferThinking: "1", deferMedia: "1", tree: "summary" });
      if (options?.force) params.set("force", "1");
      const res = await fetch(`/api/sessions/${encodeURIComponent(sid)}?${params}`);
      if (sessionIdRef.current !== sid) return null;
      if ((shouldApply && !shouldApply()) || branchViewRevisionRef.current !== viewRevisionAtRead
        || modelSelectionVersionRef.current !== selectionVersionAtRead) return "superseded";
      if (res.status === 404) {
        if (showLoading) {
          setData(null);
          setActiveLeafId(null);
          setMessages([]);
          setEntryIds([]);
          setHistoryCursor(null);
          setHasEarlierMessages(false);
          setPossibleInterruptedRun(null);
          setError(null);
        }
        deleteSessionViewSnapshot(sid);
        return null;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const d = await res.json() as SessionData;
      if ((shouldApply && !shouldApply()) || branchViewRevisionRef.current !== viewRevisionAtRead
        || modelSelectionVersionRef.current !== selectionVersionAtRead) return "superseded";
      if (sessionIdRef.current !== sid) return null;
      const navigationRead = options?.navigationLeaf !== undefined;
      if (navigationRead && d.leafId !== options?.navigationLeaf) return "superseded";
      // Freshness check: when the disk snapshot is unchanged (same opaque
      // revision), keep any history the user already paged in instead of
      // collapsing back to the fresh 50-entry window. The state hooks then
      // only need the server's tree/leaf/stats — never a history reset.
      const cached = getSessionViewSnapshot(sid);
      const revisionUnchanged = Boolean(
        d.snapshotRevision
        && cached?.revision === d.snapshotRevision
        && cached.entryIds.length >= (d.context.entryIds ?? []).length,
      );
      const preserveReader = !showLoading && !isNearBottomRef.current && messagesRef.current.length > 0
        && followsLiveAtRead && receiptBranchContains(d.tree, d.leafId, viewLeafAtRead);
      let canonical = d.context;
      if (preserveReader) {
        // Recover missed events too. Fill a gap back to the loaded reader before
        // joining windows; never concatenate disjoint saved ranges silently.
        const known = new Set(entryIdsRef.current.filter(Boolean));
        while (known.size && !canonical.entryIds.some(id => known.has(id)) && canonical.hasMore && canonical.oldestEntryId) {
          const cursor = canonical.oldestEntryId;
          const query = new URLSearchParams({ deferThinking: "1", deferMedia: "1", before: cursor });
          if (d.leafId) query.set("leafId", d.leafId);
          const olderResponse = await fetch(`/api/sessions/${encodeURIComponent(sid)}/context?${query}`);
          if (!olderResponse.ok) throw new Error(`HTTP ${olderResponse.status}`);
          const older = await olderResponse.json() as { context: SessionData["context"] };
          if (sessionIdRef.current !== sid || branchViewRevisionRef.current !== viewRevisionAtRead
            || modelSelectionVersionRef.current !== selectionVersionAtRead || (shouldApply && !shouldApply())) return "superseded";
          if (older.context.oldestEntryId === cursor) throw new Error("History cursor did not advance");
          canonical = { ...canonical, ...collapseOperationReceipts({
            messages: [...older.context.messages, ...canonical.messages], entryIds: [...older.context.entryIds, ...canonical.entryIds],
          }), oldestEntryId: older.context.oldestEntryId, hasMore: older.context.hasMore };
        }
      }
      // An unchanged live revision can still follow a different local preview.
      // Never retain preview messages as extras of an acknowledged navigation.
      const preserveWindow = !navigationRead && (revisionUnchanged || preserveReader);
      const keepUnpersisted = !options?.confirmedIdle && (rpcPromptPendingRef.current || sdkAgentActiveRef.current);
      const reader = preserveWindow ? mergeCanonicalTranscript({ messages: messagesRef.current, entryIds: entryIdsRef.current }, canonical, keepUnpersisted) : null;
      const persistedMessages = canonical.messages;
      const nextData = reader ? { ...d,
        stats: mergeSessionStats(d.stats, canonical.messages, [...canonical.messages, ...reader.extraMessages]),
        context: { ...d.context, ...collapseOperationReceipts(reader.transcript),
          oldestEntryId: historyCursorRef.current, hasMore: hasEarlierMessagesRef.current },
      } : { ...d, context: canonical };
      dataRef.current = nextData;
      if (speedRevisionAtRead === modelSpeedRevisionRef.current && !modelSpeedChangingRef.current) {
        modelSpeedRef.current = isModelSpeed(d.modelSpeed) ? d.modelSpeed : "standard";
        setModelSpeed(modelSpeedRef.current);
      }
      activeLeafIdRef.current = d.leafId;
      setData(nextData);
      setActiveLeafId(d.leafId);
      if (preserveWindow) {
        setTranscript(current => collapseOperationReceipts(mergeCanonicalTranscript(current, canonical, keepUnpersisted).transcript));
      } else {
        historyWindowRevisionRef.current++;
        const preserveRecentReceipts = followsLiveAtRead && branchViewRevisionRef.current === viewRevisionAtRead
          && receiptBranchContains(d.tree, d.leafId, viewLeafAtRead);
        const latestSnapshotTimestamp = persistedMessages.reduce((latest, message) =>
          Number.isFinite(message.timestamp) ? Math.max(latest, message.timestamp!) : latest, -Infinity);
        setTranscript((current) => {
          const saved = { messages: persistedMessages, entryIds: alignEntryIds(persistedMessages, d.context.entryIds ?? []) };
          // A slow canonical snapshot must not erase a receipt emitted after it
          // was captured. Never carry receipts across a branch-view change.
          return preserveRecentReceipts ? mergeInteractionReceiptHistory(saved, current, latestSnapshotTimestamp) : saved;
        });
        historyCursorRef.current = canonical.oldestEntryId;
        hasEarlierMessagesRef.current = canonical.hasMore;
        setHistoryCursor(canonical.oldestEntryId);
        setHasEarlierMessages(canonical.hasMore);
      }
      // Tool-preset state is independent of the view cache: it must be applied
      // on every read, cached window or not (#700).
      sessionToolsPinnedRef.current = d.toolNames !== undefined;
      setToolPresetState(d.toolNames !== undefined ? getPresetFromToolNames(d.toolNames) : CONFIGURED_TOOL_PRESET);
      setCurrentModelOverride((current) => modelSwitchPendingRef.current ? current : null);
      setCurrentThinkingOverride(null);
      setError(null);
      if (d.treeFormat === "summary" && d.snapshotRevision) {
        setSessionViewSnapshot({
          sessionId: sid,
          revision: d.snapshotRevision,
          messages: nextData.context.messages,
          entryIds: nextData.context.entryIds,
          leafId: d.leafId,
          oldestEntryId: nextData.context.oldestEntryId,
          hasMore: nextData.context.hasMore,
          summaryTree: d.tree,
          thinkingLevel: d.context.thinkingLevel,
          modelSpeed: d.modelSpeed,
          model: d.context.model,
          stats: nextData.stats,
          totalActiveMs: d.totalActiveMs,
          loadedEntryIds: nextData.context.entryIds,
        });
      }
      if (d.wrapperRebuilt) {
        eventConnectionRef.current?.close();
        eventConnectionRef.current?.maintain(sid);
      }
      if (!includeState && d.context.thinkingLevel && d.context.thinkingLevel !== "off") {
        setLiveThinkingLevel(asConcreteThinkingLevel(d.context.thinkingLevel));
      }

      setPossibleInterruptedRun(d.possibleInterruptedRun ?? null);
      messagesLoaded = true;
      if (showLoading) setLoading(false);
      if (!includeState) return navigationRead ? true : null;

      try {
        const stateRes = await fetch(`/api/sessions/${encodeURIComponent(sid)}/state`);
        if (!stateRes.ok) throw new Error(`HTTP ${stateRes.status}`);
        const agentState = await stateRes.json() as { running: boolean; state?: AgentStateResponse };
        if (sessionIdRef.current !== sid || modelSelectionVersionRef.current !== selectionVersionAtRead) return null;

        const liveState = agentState.state;
        syncLiveModel(liveState, speedRevisionAtRead);
        if (liveState) {
          if (liveState.contextUsage !== undefined) setContextUsage(liveState.contextUsage ?? null);
          if (liveState.systemPrompt !== undefined) setSystemPrompt(liveState.systemPrompt ?? null);
          if (liveState.extensionStatuses !== undefined) setExtensionStatuses(liveState.extensionStatuses ?? []);
          if (liveState.extensionWidgets !== undefined) setExtensionWidgets(liveState.extensionWidgets ?? []);
          if (liveState.queuedMessages !== undefined) setQueuedMessages(normalizeQueuedMessages(liveState.queuedMessages));
          if (liveState.autoCompactionEnabled !== undefined) setAutoCompactionEnabled(liveState.autoCompactionEnabled ?? true);
        } else if (!agentState.running) {
          setQueuedMessages({ steering: [], followUp: [] });
        }
        return agentState;
      } catch (e) {
        console.error("Failed to load agent state:", e);
        return null;
      }
    } catch (e) {
      if ((shouldApply && !shouldApply()) || modelSelectionVersionRef.current !== selectionVersionAtRead) return "superseded";
      setError(String(e));
      return "error";
    } finally {
      if (!shouldApply) pendingHistoryReadsRef.current -= 1;
      if (sessionHookMountedRef.current) setRetentionCheck(current => current + 1);
      if (showLoading && !messagesLoaded) setLoading(false);
    }
    })();
    if (!options?.force && !options?.fresh && !shouldApply) loadFlightsRef.current.set(flightKey, flight);
    flight.finally(() => {
      if (loadFlightsRef.current.get(flightKey) === flight) loadFlightsRef.current.delete(flightKey);
    });
    return await flight;
  }, [setToolPresetState, syncLiveModel, setMessages, setEntryIds, setTranscript]);

  const reconcileInteractionReceipts = useCallback(async function reconcileReceipts(sid: string, receiptEntry?: SessionEntry): Promise<void> {
    const viewLeaf = activeLeafIdRef.current;
    const viewRevision = branchViewRevisionRef.current;
    const minimumTimestamp = messagesRef.current.find((message) => Number.isFinite(message.timestamp))?.timestamp ?? -Infinity;
    // A null leaf supplies no ancestry anchor. A regular canonical read can
    // advance it, but a receipt-only read must not follow another tab's branch.
    if (!viewLeaf || viewLeaf !== dataRef.current?.leafId) return;
    try {
      const params = new URLSearchParams({ deferThinking: "1", deferMedia: "1", ancestorId: viewLeaf });
      if (receiptEntry) params.set("leafId", receiptEntry.id);
      const response = await fetch(`/api/sessions/${encodeURIComponent(sid)}/context?${params}`);
      if (!response.ok) return;
      const history = await response.json() as { context: SessionData["context"] };
      if (!sessionHookMountedRef.current || sessionIdRef.current !== sid || branchViewRevisionRef.current !== viewRevision
        || activeLeafIdRef.current !== (dataRef.current?.leafId ?? null)) return;
      if (activeLeafIdRef.current !== viewLeaf) {
        // A canonical read can advance past the receipt while verification is
        // in flight. Read the current branch from its new anchor: retaining the
        // old receipt leaf would invert ancestry. Only merge receipts returned
        // by that verified branch, never blindly append the captured entry.
        await reconcileReceipts(sid);
        return;
      }
      // Merge only durable cards. Ordinary live messages must not be loaded
      // ahead of their SSE message_end and then appended a second time.
      setTranscript((current) => {
        const reconciled = mergeInteractionReceiptHistory(current, history.context, minimumTimestamp);
        return receiptEntry ? appendInteractionReceipt(reconciled, receiptEntry) : reconciled;
      });
    } catch {
      // The next connection or normal settlement read restores saved history.
    }
  }, [setTranscript]);

  const loadContext = useCallback(async (sid: string, leafId: string | null, before?: string | null, options?: { tail?: number; signal?: AbortSignal }) => {
    const windowRevision = historyWindowRevisionRef.current;
    const branchRevision = branchViewRevisionRef.current;
    if (before) retentionAllowedRef.current = false;
    transcriptRevisionRef.current += 1;
    pendingHistoryReadsRef.current += 1;
    try {
      const params = new URLSearchParams({ deferThinking: "1", deferMedia: "1" });
      if (leafId) params.set("leafId", leafId);
      // Page upward: ask the server for the `tail` ancestors preceding `before`,
      // then prepend them. Omitting `before` fetches the most-recent `tail`.
      if (before) params.set("before", before);
      if (options?.tail) params.set("tail", String(options.tail));
      const url = `/api/sessions/${encodeURIComponent(sid)}/context?${params}`;
      const res = await fetch(url, { signal: options?.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const d = await res.json() as { context: SessionData["context"] };
      if (sessionIdRef.current !== sid || options?.signal?.aborted || !sessionHookMountedRef.current
        || activeLeafIdRef.current !== leafId || historyWindowRevisionRef.current !== windowRevision
        || branchViewRevisionRef.current !== branchRevision || (before && historyCursorRef.current !== before)) return;
      historyCursorRef.current = d.context.oldestEntryId;
      hasEarlierMessagesRef.current = d.context.hasMore;
      if (!before) historyWindowRevisionRef.current++;
      setHistoryCursor(d.context.oldestEntryId);
      setHasEarlierMessages(d.context.hasMore);
      setData((prev) => {
        if (!prev || prev.sessionId !== sid) return prev;
        const context = before ? collapseOperationReceipts({
          ...prev.context,
          messages: [...d.context.messages, ...prev.context.messages],
          entryIds: [...d.context.entryIds, ...prev.context.entryIds],
          oldestEntryId: d.context.oldestEntryId,
          hasMore: d.context.hasMore,
        }) : d.context;
        return { ...prev, context };
      });
      if (before) {
        // Older page: prepend so scroll position stays anchored.
        setTranscript((current) => collapseOperationReceipts({
          messages: [...d.context.messages, ...current.messages],
          entryIds: [...d.context.entryIds, ...current.entryIds],
        }));
      } else {
        setMessages(d.context.messages);
        setEntryIds(d.context.entryIds ?? []);
      }
      return d.context;
    } catch (e) {
      if (!options?.signal?.aborted) console.error("Failed to load context:", e);
    } finally {
      pendingHistoryReadsRef.current -= 1;
      if (sessionHookMountedRef.current) setRetentionCheck(current => current + 1);
    }
  }, [setMessages, setEntryIds, setTranscript]);

  const loadTools = useCallback(async (sid: string) => {
    try {
      const tools = await sendAgentCommand<ToolEntry[]>(sid, { type: "get_tools" });
      if (!tools || !sessionHookMountedRef.current || sessionIdRef.current !== sid) return null;
      const { getPresetFromTools } = await import("@/lib/tool-presets");
      if (!sessionHookMountedRef.current || sessionIdRef.current !== sid) return null;
      setToolPresetState(sessionToolsPinnedRef.current ? getPresetFromTools(tools) : CONFIGURED_TOOL_PRESET);
      onSystemToolsChange?.(tools);
      return tools;
    } catch (e) {
      console.error("Failed to load tools:", e);
      return null;
    }
  }, [onSystemToolsChange, setToolPresetState]);

  const promoteNewSession = useCallback((messageCount = 0, firstMessage = "(no messages)") => {
    const sid = sessionIdRef.current;
    if (!isNew || !newSessionCwd || !sid || newSessionPromotedRef.current) return;
    newSessionPromotedRef.current = true;
    const provisionalDraftKey = newSessionDraftKey;
    if (!provisionalDraftKey) return;
    if (provisionalDraftKey !== sid) {
      draftKeyAliasesRef.current.set(provisionalDraftKey, sid);
      const input = sessionHookMountedRef.current ? opts.chatInputRef?.current : null;
      if (input) input.rekeyDraft(provisionalDraftKey, sid);
      else rekeyDraft(provisionalDraftKey, sid);
    }
    onSessionCreated?.({
      id: sid,
      path: "",
      cwd: newSessionCwd,
      name: undefined,
      created: new Date().toISOString(),
      modified: new Date().toISOString(),
      messageCount,
      firstMessage,
      transient: true,
    }, provisionalDraftKey);
  }, [isNew, newSessionCwd, newSessionDraftKey, onSessionCreated, opts.chatInputRef]);

  const ensureNewSession = useCallback(async (nativeResources?: NativeResourceSelection) => {
    if (sessionIdRef.current) return sessionIdRef.current;
    if (!isNew || !newSessionCwd) return sessionIdRef.current;
    if (ensuringNewSessionRef.current) return ensuringNewSessionRef.current;

    const promise = (async () => {
      // Only send explicit user overrides. The server resolves the current
      // enabledModels scope atomically with AgentSession construction.
      const selectedModel = newSessionModelOverrideRef.current;
      const selectedThinkingLevel = thinkingLevelOverrideRef.current;
      const selectedModelSpeed = modelSpeedRef.current;
      const selectedSpeedRevision = modelSpeedRevisionRef.current;
      if (selectedModel) setPendingModel(selectedModel);
      // Undefined means the user never overrode the loadout: omit the field entirely
      // so pi resolves settings.json defaultTools instead of being pinned to ours (#700).
      const toolNames = getToolNamesForPreset(toolPresetRef.current);
      sessionToolsPinnedRef.current = toolNames !== undefined;
      const res = await fetch("/api/agent/new", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cwd: newSessionCwd,
          type: "ensure_session",
          modelSpeed: selectedModelSpeed,
          ...(nativeResources !== undefined ? { nativeResources } : {}),
          ...(newSessionAccountsRef.current ? { accounts: newSessionAccountsRef.current } : {}),
          ...(toolNames !== undefined ? { toolNames } : {}),
          ...(selectedModel ? { provider: selectedModel.provider, modelId: selectedModel.modelId } : {}),
          ...(selectedThinkingLevel
            ? { thinkingLevel: selectedThinkingLevel }
            : {}),
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const result = await res.json() as {
        sessionId: string;
        model?: SelectedModel | null;
        thinkingLevel?: ThinkingLevelOption;
        modelSpeed?: ModelSpeed;
      };
      const realId = result.sessionId;
      sessionIdRef.current = realId;
      // Anonymous composer reads cannot certify the new session's account scope.
      // Reload metadata for the captured binding; loadModels owns visible errors.
      const modelRefresh = loadModelsRef.current?.().catch(() => {});
      if (modelRefresh) maintenanceWork.observe("creation-models", modelRefresh);
      if (isModelSpeed(result.modelSpeed) && modelSpeedRevisionRef.current === selectedSpeedRevision) {
        modelSpeedRef.current = result.modelSpeed;
        setModelSpeed(result.modelSpeed);
      }
      if (result.model && newSessionModelOverrideRef.current === selectedModel) {
        setPendingModel(result.model);
        if (!selectedModel) setNewSessionDefaultModel(result.model);
      }
      if (
        result.thinkingLevel
        && thinkingLevelOverrideRef.current === selectedThinkingLevel
      ) {
        setLiveThinkingLevel(asConcreteThinkingLevel(result.thinkingLevel));
        if (!selectedThinkingLevel) {
          setNewSessionDefaultThinkingLevel(asConcreteThinkingLevel(result.thinkingLevel));
        }
      }
      return realId;
    })();

    ensuringNewSessionRef.current = promise;
    try {
      return await promise;
    } finally {
      ensuringNewSessionRef.current = null;
    }
  }, [isNew, newSessionCwd, maintenanceWork]);

  // Explicit New is durable without a prompt. Share the same single-flight
  // initialization as Send/System, including Strict Mode effect replay. A late
  // response still rekeys the outgoing draft; AppShell guards visible adoption.
  useEffect(() => {
    if (!opts.persistNewSession || !isNew) return;
    maintenanceWork.observe("eager-creation", ensureNewSession().then(() => promoteNewSession()).catch((error: unknown) => {
      if (sessionHookMountedRef.current) setError(String(error));
    }));
  }, [opts.persistNewSession, isNew, ensureNewSession, promoteNewSession, maintenanceWork]);

  // Opening the System or Tools panel may initialize an otherwise dormant
  // session. This is deliberately a non-prompt command: it creates no message
  // or model run, but lets users inspect the exact prompt before sending one.
  const loadSystemInfo = useCallback(async () => {
    const sid = sessionIdRef.current ?? await ensureNewSession();
    if (!sid) return;

    const speedRevision = modelSpeedRevisionRef.current;
    const [state] = await Promise.all([
      sendAgentCommand<AgentStateResponse>(sid, { type: "get_state" }),
      loadTools(sid),
    ]);
    if (!sessionHookMountedRef.current || sessionIdRef.current !== sid) return;
    syncLiveModel(state, speedRevision);
    setSystemPrompt(state.systemPrompt ?? "");
  }, [ensureNewSession, loadTools, syncLiveModel]);

  const loadSlashCommands = useCallback(async () => {
    const sid = sessionIdRef.current ?? await ensureNewSession();
    if (!sid) {
      setSlashCommands([]);
      return [] as SlashCommandInfo[];
    }
    setSlashCommandsLoading(true);
    try {
      const data = await sendAgentCommand<SlashCommandsResponse>(sid, { type: "get_commands" });
      const commands = data?.commands ?? [];
      setSlashCommands(commands);
      return commands;
    } catch (e) {
      console.error("Failed to load slash commands:", e);
      setSlashCommands([]);
      return [] as SlashCommandInfo[];
    } finally {
      setSlashCommandsLoading(false);
    }
  }, [ensureNewSession]);

  const cancelEventStreamGrace = useCallback(() => {
    eventStreamGraceGenerationRef.current += 1;
    eventStreamGraceActiveRef.current = false;
    if (eventStreamGraceTimerRef.current) {
      clearTimeout(eventStreamGraceTimerRef.current);
      eventStreamGraceTimerRef.current = null;
    }
  }, []);

  const closeEvents = useCallback(() => {
    eventConnectionRef.current?.close();
  }, []);

  const ensureEventsConnected = useCallback((sid: string) => (
    eventConnectionRef.current!.ensureConnected(sid)
  ), []);

  const historyOnly = isHistoryOnlySession(session);
  const maintainEventsConnected = useCallback((sid: string) => {
    // History viewing must not create/reopen a runtime in a missing working folder.
    if (!historyOnly) eventConnectionRef.current!.maintain(sid);
  }, [historyOnly]);

  // Keep the selected session warm even while its agent is idle. The SSE lease
  // is renewed separately below and expires if the browser disappears.
  useEffect(() => {
    const sid = session?.id;
    if (!sid) return;
    // React Strict Mode re-runs every effect after a simulated unmount, in
    // declaration order. The mount-only effect below flips this ref to false
    // in its cleanup and only restores it when it re-runs *after* this one,
    // so without re-asserting it here shouldMaintain() refuses the connection
    // and the selected session never opens its event stream.
    sessionHookMountedRef.current = true;
    maintainEventsConnected(sid);
    return () => {
      if (sessionIdRef.current === sid) eventConnectionRef.current?.close();
    };
  }, [maintainEventsConnected, session?.id]);

  useEffect(() => {
    const sid = session?.id;
    if (!sid || historyOnly) return;
    let disposed = false;
    let renewing = false;

    const renewLease = async () => {
      if (disposed || renewing) return;
      renewing = true;
      try {
        const response = await fetch(`/api/agent/${encodeURIComponent(sid)}/lease`, {
          method: "POST",
          cache: "no-store",
        });
        if (!response.ok || disposed) return;
        const result = await response.json() as { renewed?: number };
        if (
          !disposed
          && result.renewed === 0
          && sessionIdRef.current === sid
          && sessionPropIdRef.current === sid
        ) {
          closeEvents();
          maintainEventsConnected(sid);
        }
      } catch {
        // Retry on the next interval; the SSE connection remains the primary path.
      } finally {
        renewing = false;
      }
    };

    const stopInterval = policyClock.interval("session-lease", SESSION_LEASE_RENEW_INTERVAL_MS, () => { maintenanceWork.observe("lease-renewal", renewLease()); });
    const onVisible = () => {
      if (document.visibilityState === "visible") maintenanceWork.observe("lease-renewal", renewLease());
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      disposed = true;
      stopInterval();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [closeEvents, historyOnly, maintainEventsConnected, session?.id, maintenanceWork, policyClock]);

  const respondToExtensionUi = useCallback(async (
    request: ExtensionUiDialogRequest,
    response: { value: string } | { confirmed: boolean } | { action: string; details?: string } | { cancelled: true } | { answer: import("@/lib/ask-user").AskUserAnswer } | { answers: import("@/lib/question-set").SetAnswer[] },
  ) => {
    const sid = sessionIdRef.current;
    const batch = request.method === "ask_user_batch";
    if (!batch) setExtensionDialog((current) => current?.id === request.id ? null : current);
    if (!sid) { if (batch) throw new Error("Session unavailable"); return; }
    try {
      const result = await sendAgentCommand<{ accepted?: boolean }>(sid, {
        type: "extension_ui_response",
        id: request.id,
        ...response,
      }, batch ? { signal: policyClock.questionSetAcknowledgementDeadline(15_000) } : undefined);
      if (batch && sessionIdRef.current === sid) {
        setExtensionDialog((current) => current?.id === request.id ? null : current);
        maintenanceWork.observe("receipt-reconciliation", reconcileInteractionReceipts(sid));
        if (result?.accepted === false) dispatchNotice({ type: "add", notice: {
          id: createNoticeId(), type: "info", message: t("chat.questionsAlreadySettled"),
        } });
      }
    } catch (e) {
      if (batch) throw e;
      console.error("Failed to send extension UI response:", e);
    }
  }, [reconcileInteractionReceipts, t, maintenanceWork, policyClock]);

  const sendExtensionCustomInput = useCallback(async (request: ExtensionUiCustomRequest, data: string) => {
    const sid = sessionIdRef.current;
    if (!sid) return;
    try {
      await sendAgentCommand(sid, {
        type: "extension_ui_input",
        id: request.id,
        data,
      });
    } catch (e) {
      console.error("Failed to send extension custom UI input:", e);
    }
  }, []);

  const addNotice = useCallback((notice: { id?: string; message: string; type?: NoticeType }) => {
    const message = notice.message.trim();
    if (!message) return;
    dispatchNotice({
      type: "add",
      notice: {
        id: notice.id ?? createNoticeId(),
        message,
        type: notice.type ?? "info",
      },
    });
  }, []);

  const handleExtensionUiRequest = useCallback((request: ExtensionUiRequest) => {
    if (isBlockingExtensionUiRequest(request)) onAttentionNeeded?.(request);

    switch (request.method) {
      case "select":
      case "confirm":
      case "input":
      case "editor":
      case "ask_user":
      case "ask_user_batch":
      case "plugin_card":
        setExtensionDialog(request);
        break;
      case "notify": {
        addNotice({
          id: request.id,
          message: request.message,
          type: request.notifyType ?? "info",
        });
        break;
      }
      case "setStatus":
        setExtensionStatuses((prev) => {
          const rest = prev.filter((item) => item.key !== request.statusKey);
          return request.statusText !== undefined
            ? [...rest, { key: request.statusKey, text: request.statusText }]
            : rest;
        });
        break;
      case "setWidget":
        setExtensionWidgets((prev) => updateExtensionWidgets(
          prev,
          request.widgetKey,
          request.widgetLines,
          request.widgetPlacement,
        ));
        break;
      case "setTitle":
        if (request.title) document.title = request.title;
        break;
      case "set_editor_text":
        opts.chatInputRef?.current?.insertText(request.text);
        break;
      case "custom":
        setExtensionCustomUi((current) => {
          if (request.closed) return current?.id === request.id ? null : current;
          return request;
        });
        break;
    }
  }, [addNotice, onAttentionNeeded, opts.chatInputRef]);

  const settleUiStage = useCallback(() => {
    const wasRunning = agentRunningRef.current;
    agentRunningRef.current = false;
    activeToolCallsRef.current.clear();
    setRetentionCheck(current => current + 1);
    setAgentRunning(false);
    setAgentPhase(null);
    setRetryInfo(null);
    setActiveToolResults(new Map());
    dispatch({ type: "end" });
    return wasRunning;
  }, [dispatch]);

  const notifyPromptStage = useCallback((runId: number) => {
    if (notifiedPromptRunIdRef.current === runId) return false;
    notifiedPromptRunIdRef.current = runId;
    onAgentEnd?.();
    return true;
  }, [onAgentEnd]);

  const scheduleEventStreamClose = useCallback((sid: string) => {
    if (sessionPropIdRef.current === sid) {
      cancelEventStreamGrace();
      return;
    }
    cancelEventStreamGrace();
    eventStreamGraceActiveRef.current = true;
    const generation = eventStreamGraceGenerationRef.current;

    const readServerIdle = async () => {
      if (
        generation !== eventStreamGraceGenerationRef.current
        || sessionIdRef.current !== sid
        || !eventStreamGraceActiveRef.current
      ) return;

      try {
        const speedRevision = modelSpeedRevisionRef.current;
        const compactionVersion = compactionVersionRef.current;
        const res = await fetch(`/api/agent/${encodeURIComponent(sid)}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json() as { running?: boolean; state?: AgentStateResponse };
        if (
          generation !== eventStreamGraceGenerationRef.current
          || sessionIdRef.current !== sid
          || !eventStreamGraceActiveRef.current
        ) return;

        const state = data.state;
        syncLiveModel(state, speedRevision);
        const promptActive = Boolean(data.running && state && (state.isStreaming || state.isPromptRunning));
        if (promptActive) {
          eventStreamGraceActiveRef.current = false;
          eventStreamGraceTimerRef.current = null;
          sdkAgentActiveRef.current = Boolean(state?.isStreaming);
          rpcPromptPendingRef.current = Boolean(state?.isPromptRunning);
          agentRunningRef.current = true;
          setAgentRunning(true);
          setAgentPhase(state?.isStreaming ? { kind: "waiting_model" } : { kind: "running_command" });
          return;
        }

        if (data.running && state?.isCompacting) {
          if (compactionVersion === compactionVersionRef.current) setCompactionState(true);
          eventStreamGraceTimerRef.current = setTimeout(() => void checkServerIdle(), PROMPT_SETTLE_POLL_MS);
          onGraceTimerRef.current?.(eventStreamGraceTimerRef.current);
          return;
        }

        eventStreamGraceActiveRef.current = false;
        eventStreamGraceTimerRef.current = null;
        closeEvents();
      } catch {
        // Keep the stream alive while state cannot be verified.
        if (
          generation !== eventStreamGraceGenerationRef.current
          || sessionIdRef.current !== sid
          || !eventStreamGraceActiveRef.current
        ) return;
        eventStreamGraceTimerRef.current = setTimeout(() => void checkServerIdle(), PROMPT_SETTLE_POLL_MS);
        onGraceTimerRef.current?.(eventStreamGraceTimerRef.current);
      }
    };

    // Passive observation of the complete existing read/catch/rearm chain.
    const checkServerIdle = () => maintenanceWork.observe("grace-state", readServerIdle());
    eventStreamGraceTimerRef.current = setTimeout(() => void checkServerIdle(), EVENT_STREAM_IDLE_GRACE_MS);
    onGraceTimerRef.current?.(eventStreamGraceTimerRef.current);
  }, [cancelEventStreamGrace, closeEvents, syncLiveModel, setCompactionState, maintenanceWork]);

  const finishPromptWithoutStream = useCallback(async (sid: string | null = sessionIdRef.current, runId = promptRunIdRef.current) => {
    // Bail out before loadSession too: a stale finish for a previous run
    // must not overwrite the messages of the run currently streaming.
    if (promptRunIdRef.current !== runId) return;
    try {
      if (sid) await loadSession(sid, false, false, { fresh: true, confirmedIdle: true }, () => promptRunIdRef.current === runId);
    } finally {
      if (promptRunIdRef.current !== runId) return;
      const promptWasPending = rpcPromptPendingRef.current;
      const agentWasActive = sdkAgentActiveRef.current;
      rpcPromptPendingRef.current = false;
      sdkAgentActiveRef.current = false;
      optimisticUserMessageKeyRef.current = null;
      const wasRunning = settleUiStage();
      if (promptWasPending) {
        notifyPromptStage(runId);
      } else if (agentWasActive && wasRunning) {
        onAgentEnd?.();
      }
      if (sid) scheduleEventStreamClose(sid);
    }
  }, [loadSession, notifyPromptStage, onAgentEnd, scheduleEventStreamClose, settleUiStage]);

  const waitForPromptSettlement = useCallback(async (sid: string, runId?: number) => {
    await delay(PROMPT_SETTLE_INITIAL_DELAY_MS);
    const startedAt = Date.now();

    while (agentRunningRef.current && Date.now() - startedAt < PROMPT_SETTLE_MAX_MS) {
      if (runId !== undefined && promptRunIdRef.current !== runId) return;
      try {
        const speedRevision = modelSpeedRevisionRef.current;
        const res = await fetch(`/api/agent/${encodeURIComponent(sid)}`);
        if (res.ok) {
          const data = await res.json() as { running?: boolean; state?: AgentStateResponse };
          const state = data.state;
          syncLiveModel(state, speedRevision);
          if (!data.running || !state || (!state.isStreaming && !state.isPromptRunning)) {
            await finishPromptWithoutStream(sid, runId);
            return;
          }
        }
      } catch {
        // SSE remains the primary completion path.
      }
      await delay(PROMPT_SETTLE_POLL_MS);
    }
  }, [finishPromptWithoutStream, syncLiveModel]);

  const waitForBashSettlement = useCallback(async (sid: string) => {
    const recoveryId = bashRecoveryIdRef.current + 1;
    bashRecoveryIdRef.current = recoveryId;

    while (
      bashRunningRef.current
      && bashRecoveryIdRef.current === recoveryId
      && sessionIdRef.current === sid
    ) {
      await delay(BASH_STATE_RECONCILE_MS);
      try {
        const speedRevision = modelSpeedRevisionRef.current;
        const res = await fetch(`/api/agent/${encodeURIComponent(sid)}`);
        if (!res.ok) continue;
        const data = await res.json() as { state?: AgentStateResponse };
        syncLiveModel(data.state, speedRevision);
        if (data.state?.isBashRunning) continue;

        await loadSession(sid);
        if (bashRecoveryIdRef.current !== recoveryId || sessionIdRef.current !== sid) return;
        bashRunningRef.current = false;
        setBashRunning(false);
        setPendingBash(null);
        return;
      } catch {
        // Keep polling while the page is mounted; network recovery is transparent.
      }
    }
  }, [loadSession, syncLiveModel]);

  // Reconcile client streaming state with the server. When SSE events are
  // missed (network drop, mobile tab backgrounded, half-open connection),
  // agent_end never arrives and the UI stays in streaming state forever.
  // If the server reports idle while we still think it's running, finish
  // through the same settlement path used by non-streaming prompts.
  const reconcileAgentState = useCallback(async (sid: string) => {
    if ((!agentRunningRef.current && !isCompacting) || sessionIdRef.current !== sid) return;
    const compactionVersion = ++compactionVersionRef.current;
    const runId = promptRunIdRef.current;
    const speedRevision = modelSpeedRevisionRef.current;
    try {
      const res = await fetch(`/api/agent/${encodeURIComponent(sid)}`);
      if (!res.ok) return;
      const data = await res.json() as { running?: boolean; state?: AgentStateResponse };
      // A slow response can straddle a run boundary (previous run finished
      // and the user already started the next one while this request was in
      // flight) — everything in it is stale, drop it.
      if (sessionIdRef.current !== sid || promptRunIdRef.current !== runId
        || compactionVersion !== compactionVersionRef.current) return;
      const state = data.state;
      syncLiveModel(state, speedRevision);
      // Mirror compaction state unconditionally: a missed compaction_end
      // would otherwise leave the "Stop compaction" UI stuck. No state
      // (wrapper destroyed) means nothing is compacting.
      setCompactionState(state?.isCompacting ?? false);
      setAutoCompactionEnabled(state?.autoCompactionEnabled ?? true);
      setQueuedMessages(normalizeQueuedMessages(state?.queuedMessages));
      const busy = data.running && state
        && (state.isStreaming || state.isPromptRunning || state.isCompacting);
      if (busy) {
        sdkAgentActiveRef.current = Boolean(state.isStreaming);
        rpcPromptPendingRef.current = Boolean(state.isPromptRunning);
        return;
      }
      if (!agentRunningRef.current) return;
      if (state) {
        if (state.contextUsage !== undefined) setContextUsage(state.contextUsage ?? null);
        if (state.systemPrompt !== undefined) setSystemPrompt(state.systemPrompt ?? null);
        if (state.extensionStatuses !== undefined) setExtensionStatuses(state.extensionStatuses ?? []);
        if (state.extensionWidgets !== undefined) setExtensionWidgets(state.extensionWidgets ?? []);
      }
      await finishPromptWithoutStream(sid, runId);
    } catch {
      // Network still down — the next poll / visibility / online tick retries.
    }
  }, [finishPromptWithoutStream, syncLiveModel, isCompacting, setCompactionState]);

  // Recovery net for missed SSE events: while the agent is running or compacting, verify
  // against the server periodically and whenever the tab returns to the
  // foreground or the network comes back.
  useEffect(() => {
    if (!agentRunning && !isCompacting) return;
    const reconcile = () => {
      // Read the ref on every tick: for brand-new sessions the id is
      // assigned only after ensure_session returns.
      const sid = sessionIdRef.current;
      if (sid) maintenanceWork.observe("agent-state-recovery", reconcileAgentState(sid));
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") reconcile();
    };
    const stopInterval = policyClock.interval("agent-state", AGENT_STATE_RECONCILE_MS, reconcile);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", reconcile);
    return () => {
      compactionVersionRef.current += 1;
      stopInterval();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", reconcile);
    };
  }, [agentRunning, isCompacting, reconcileAgentState, maintenanceWork, policyClock]);

  useEffect(() => {
    agentRunningRef.current = agentRunning;
  }, [agentRunning]);

  const handleAgentEvent = useCallback((event: AgentEvent) => {
    switch (event.type) {
      case "model_speed_change": {
        if (isModelSpeed(event.modelSpeed)) {
          modelSpeedRevisionRef.current += 1;
          modelSpeedRef.current = event.modelSpeed;
          setModelSpeed(event.modelSpeed);
        }
        break;
      }
      case "connected": {
        dispatch({ type: "end" });
        if (sessionIdRef.current && Array.isArray(event.pendingQuestionSetIds) && event.pendingQuestionSetIds.every((id) => typeof id === "string")) {
          const pendingIds = event.pendingQuestionSetIds as string[];
          reconcileQuestionDrafts(sessionIdRef.current, pendingIds);
          setExtensionDialog((current) => current?.method === "ask_user_batch" && !pendingIds.includes(current.id) ? null : current);
        }
        // Completed receipts are session entries, not replayable live requests.
        // Reconcile missed history even when another client answered while offline.
        if (sessionIdRef.current) maintenanceWork.observe("receipt-reconciliation", reconcileInteractionReceipts(sessionIdRef.current));
        if (event.isStreaming === true) {
          cancelEventStreamGrace();
          sdkAgentActiveRef.current = true;
          agentRunningRef.current = true;
          setAgentRunning(true);
          setAgentPhase({ kind: "waiting_model" });
        }
        break;
      }
      case "agent_start":
        cancelEventStreamGrace();
        sdkAgentActiveRef.current = true;
        agentRunningRef.current = true;
        setAgentRunning(true);
        setAgentPhase({ kind: "waiting_model" });
        dispatch({ type: "start" });
        break;
      case "agent_end":
        // One logical prompt can emit multiple agent_end events before retrying,
        // compacting, or continuing messages queued by extension handlers.
        // Keep the stream open until prompt_done/agent_settled and the idle grace.
        if (!agentRunningRef.current) break;
        setAgentPhase(null);
        setRetryInfo(null);
        dispatch({ type: "end" });
        if (sessionIdRef.current) {
          const sid = sessionIdRef.current;
          const speedRevision = modelSpeedRevisionRef.current;
          maintenanceWork.observe("agent-end-history", loadSession(sid));
          maintenanceWork.observe("agent-end-state", fetch(`/api/agent/${encodeURIComponent(sid)}`)
            .then((r) => r.json())
            .then((d: { state?: AgentStateResponse }) => {
              if (!sessionHookMountedRef.current || sessionIdRef.current !== sid) return;
              syncLiveModel(d.state, speedRevision);
              if (d.state?.contextUsage !== undefined) setContextUsage(d.state.contextUsage ?? null);
              if (d.state?.systemPrompt !== undefined) setSystemPrompt(d.state.systemPrompt ?? null);
              if (d.state?.extensionStatuses !== undefined) setExtensionStatuses(d.state.extensionStatuses ?? []);
              if (d.state?.extensionWidgets !== undefined) setExtensionWidgets(d.state.extensionWidgets ?? []);
              // Aborted turns can leave messages queued in pi (delivered with the
              // next turn); dead wrapper (no state) means the queue is gone.
              setQueuedMessages(normalizeQueuedMessages(d.state?.queuedMessages));
            })
            .catch(() => {}));
        }
        break;
      case "agent_settled": {
        const agentWasActive = sdkAgentActiveRef.current;
        sdkAgentActiveRef.current = false;
        if (!agentWasActive || rpcPromptPendingRef.current) break;

        const sid = sessionIdRef.current;
        const wasRunning = settleUiStage();
        setCompactionState(false);
        if (sid) {
          maintenanceWork.observe("settled-history", loadSession(sid));
          scheduleEventStreamClose(sid);
        }
        if (wasRunning) onAgentEnd?.();
        break;
      }
      case "prompt_done":
        {
          const runId = promptRunIdRef.current;
          const promptWasPending = rpcPromptPendingRef.current;
          rpcPromptPendingRef.current = false;
          optimisticUserMessageKeyRef.current = null;
          const firstNotification = notifyPromptStage(runId);
          if (!promptWasPending && !firstNotification) break;

          const sid = sessionIdRef.current;
          if (sid) maintenanceWork.observe("settled-history", loadSession(sid));
          // An extension-injected agent may already have started before the
          // command's prompt_done. Keep that active stage visible and let its
          // agent_settled event perform the next completion transition.
          if (!sdkAgentActiveRef.current) {
            settleUiStage();
            if (sid) scheduleEventStreamClose(sid);
          }
        }
        break;
      case "prompt_error":
        addNotice({ type: "error", message: (event.errorMessage as string | undefined) ?? "Command failed" });
        break;
      case "extension_error":
        addNotice({
          type: "error",
          message: (event.error as string | undefined) ?? "Extension command failed",
        });
        break;
      case "message_start":
      case "message_update": {
        // Ignore streaming events arriving after this run already finished
        // (e.g. SSE data buffered while the tab was frozen, flushed after
        // reconcile) — they would resurrect a ghost streaming bubble.
        if (!agentRunningRef.current) break;
        // Transcript system messages (prompt and tool loadout) are filtered
        // server-side; keep them out of the chat should one arrive.
        if (isSystemMessageEvent(event)) break;
        if (event.type === "message_start") {
          const msg = event.message as AgentMessage | undefined;
          if (msg?.role === "user") break;
          if (msg?.role === "assistant") {
            dispatch({ type: "snapshot", message: msg });
            if (msg.content.length > 0) setAgentPhase(null);
          } else if (msg) {
            setAgentPhase(null);
          }
        } else {
          const delta = event.assistantMessageEvent as ClientAssistantMessageEvent | undefined;
          if (delta) {
            dispatch({ type: "delta", event: delta });
            if (delta.type !== "toolcall_start" && delta.type !== "toolcall_delta") {
              setAgentPhase(null);
            }
          }
        }
        // Live-follow the streaming output only when the user is already near
        // the bottom of the message list. If they scrolled up, leave them there.
        if (!pendingScrollToBottomRef.current && isNearBottomRef.current && liveFollowFrameRef.current === null) {
          // Defer the scroll so React has time to update the DOM with the new
          // streaming content; otherwise scrollIntoView may target stale layout.
          liveFollowFrameRef.current = requestAnimationFrame(() => {
            liveFollowFrameRef.current = null;
            if (isNearBottomRef.current) scrollToBottom("auto");
          });
        }
        break;
      }
      case "message_end": {
        // Same late-event guard: after reconcile finished this run,
        // loadSession already loaded this message from the session file —
        // appending it again would duplicate it.
        if (!agentRunningRef.current) break;
        if (isSystemMessageEvent(event)) break;
        const completed = event.message as AgentMessage | undefined;
        if (completed && completed.role === "user") {
          // Delivered steering/follow-up messages surface here as user
          // messages. The run's initial prompt also emits one, but handleSend
          // already appended it optimistically. Consume only the still-adjacent
          // optimistic bubble; later same-text queue deliveries must render.
          const delivered = normalizeToolCalls(completed);
          const optimisticKey = optimisticUserMessageKeyRef.current;
          optimisticUserMessageKeyRef.current = null;
          setTranscript(completedMessageUpdate(delivered, typeof event.entryId === "string" ? event.entryId : "", optimisticKey));
        } else if (completed) {
          const entryId = typeof event.entryId === "string" ? event.entryId : "";
          let display = normalizeToolCalls(completed);
          if (entryId && sessionIdRef.current) display = deferMessageThinking(deferToolResultBase64Images(display, sessionIdRef.current, entryId));
          setTranscript(completedMessageUpdate(display, entryId));
        }
        dispatch({ type: "end" });
        setAgentPhase({ kind: "waiting_model" });
        break;
      }
      case "tool_execution_start": {
        if (typeof event.parentToolCallId === "string" && event.parentToolCallId) break;
        const id = event.toolCallId as string;
        const name = event.toolName as string;
        activeToolCallsRef.current.add(id);
        setAgentPhase((prev) => {
          const tools = prev?.kind === "running_tools" ? [...prev.tools] : [];
          if (!tools.some((t) => t.id === id)) tools.push({ id, name });
          return { kind: "running_tools", tools };
        });
        break;
      }
      case "tool_execution_update": {
        if (typeof event.parentToolCallId === "string" && event.parentToolCallId) break;
        const id = event.toolCallId as string;
        const name = event.toolName as string;
        const partialResult = event.partialResult as Partial<ToolResultMessage> | undefined;
        const content = partialResult?.content;
        if ((name === "bash" || name === "powershell" || name === "codemode") && Array.isArray(content)) {
          setActiveToolResults((prev) => {
            const next = new Map(prev);
            next.set(id, {
              role: "toolResult",
              toolCallId: id,
              toolName: name,
              content,
              isError: partialResult?.isError,
              details: partialResult?.details,
            });
            return next;
          });
        }
        const progress = getToolExecutionProgress(event.partialResult);
        setAgentPhase((prev) => {
          const tools = prev?.kind === "running_tools" ? [...prev.tools] : [];
          const existing = tools.find((tool) => tool.id === id);
          const updated = {
            id,
            name: name || existing?.name || "tool",
            progress: progress ?? existing?.progress,
          };
          return {
            kind: "running_tools",
            tools: [...tools.filter((tool) => tool.id !== id), updated],
          };
        });
        break;
      }
      case "tool_execution_end": {
        if (typeof event.parentToolCallId === "string" && event.parentToolCallId) break;
        const id = event.toolCallId as string;
        activeToolCallsRef.current.delete(id);
        setActiveToolResults((prev) => {
          if (!prev.has(id)) return prev;
          const next = new Map(prev);
          next.delete(id);
          return next;
        });
        setAgentPhase((prev) => {
          if (prev?.kind !== "running_tools") return prev;
          const tools = prev.tools.filter((t) => t.id !== id);
          if (tools.length === 0) return { kind: "waiting_model" };
          return { kind: "running_tools", tools };
        });
        break;
      }
      case "queue_update":
        setQueuedMessages({
          steering: [...((event.steering as string[] | undefined) ?? [])],
          followUp: [...((event.followUp as string[] | undefined) ?? [])],
        });
        break;
      case "auto_retry_start":
        setRetryInfo({ attempt: event.attempt as number, maxAttempts: event.maxAttempts as number, errorMessage: event.errorMessage as string | undefined });
        break;
      case "auto_retry_end":
        setRetryInfo(null);
        break;
      case "auto_compaction_start":
      case "compaction_start":
        setCompactionState(true);
        setCompactError(null);
        setCompactResult(null);
        break;
      case "auto_compaction_end":
      case "compaction_end":
        setCompactionState(false);
        if (event.errorMessage) {
          setCompactError(event.errorMessage as string);
          setCompactResult(null);
        } else if (!event.aborted) {
          setCompactResult(readCompactResult(event.result, (event.reason as string | undefined) ?? "auto"));
          if (sessionIdRef.current) maintenanceWork.observe("compaction-history", loadSession(sessionIdRef.current));
        }
        break;
      case "operation_receipt": {
        const entry = event.entry as SessionEntry;
        if (!entry || !operationReceiptMessage(entry)) break;
        if (activeLeafIdRef.current === (dataRef.current?.leafId ?? null)) {
          if (entry.parentId === activeLeafIdRef.current) {
            setTranscript((current) => appendOperationReceipt(current, entry));
          } else if (sessionIdRef.current) {
            maintenanceWork.observe("receipt-reconciliation", reconcileInteractionReceipts(sessionIdRef.current, entry));
          }
        }
        break;
      }
      case "interaction_receipt": {
        const entry = event.entry as SessionEntry;
        const message = entry && interactionReceiptMessage(entry);
        if (!message) break;
        if (activeLeafIdRef.current === (dataRef.current?.leafId ?? null)) {
          if (entry.parentId === activeLeafIdRef.current) {
            setTranscript((current) => appendInteractionReceipt(current, entry));
          } else if (sessionIdRef.current) {
            // Other clients can move the shared wrapper without updating our
            // local refs. Verify ancestry before admitting a remote descendant.
            maintenanceWork.observe("receipt-reconciliation", reconcileInteractionReceipts(sessionIdRef.current, entry));
          }
        }
        const receipt = message.details as import("@/lib/interaction-receipts").InteractionReceipt;
        if (sessionIdRef.current) clearQuestionDraft(sessionIdRef.current, receipt.request.id);
        setExtensionDialog((current) => current?.id === receipt.request.id ? null : current);
        break;
      }
      case "extension_ui_request":
        handleExtensionUiRequest(event as ExtensionUiRequest);
        break;
      case "extension_ui_closed":
        if (sessionIdRef.current && typeof event.id === "string") clearQuestionDraft(sessionIdRef.current, event.id);
        setExtensionDialog((current) => current?.id === event.id ? null : current);
        break;
    }
  }, [dispatch, addNotice, cancelEventStreamGrace, handleExtensionUiRequest, loadSession, notifyPromptStage, onAgentEnd, scheduleEventStreamClose, scrollToBottom, settleUiStage, syncLiveModel, setCompactionState, setTranscript, reconcileInteractionReceipts, maintenanceWork]);
  handleAgentEventRef.current = handleAgentEvent;

  const handleSend = useCallback(async (message: string, images?: AttachedImage[]) => {
    if (modelSpeedChangingRef.current) return;
    const trimmedMessage = message.trim();
    if (!trimmedMessage && !images?.length) return;
    if (agentRunningRef.current || bashRunningRef.current) {
      restoreSubmission(message, images, composerDraftKey);
      return;
    }
    const isSlashCommandPrompt = !images?.length && trimmedMessage.startsWith("/");

    const isBashCommand = !images?.length && trimmedMessage.startsWith("!");
    if (isBashCommand) {
      const isExcluded = trimmedMessage.startsWith("!!");
      const bashCmd = (isExcluded ? trimmedMessage.slice(2) : trimmedMessage.slice(1)).trim();
      if (!bashCmd) {
        restoreSubmission(message, images, composerDraftKey);
        return;
      }
      await executeBashRef.current?.(bashCmd, isExcluded);
      return;
    }

    const promptRunId = promptRunIdRef.current + 1;
    cancelEventStreamGrace();
    rpcPromptPendingRef.current = true;

    const imageBlocks = images?.map((img) => ({ type: "image" as const, source: { type: "base64" as const, media_type: img.mimeType, data: img.data } }));
    const userMsg: AgentMessage = {
      role: "user",
      content: imageBlocks?.length
        ? [...(message.trim() ? [{ type: "text" as const, text: message }] : []), ...imageBlocks]
        : message,
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, userMsg]);
    optimisticUserMessageKeyRef.current = userMessageKey(userMsg);
    promptRunIdRef.current = promptRunId;
    agentRunningRef.current = true;
    setAgentRunning(true);
    setAgentPhase(isSlashCommandPrompt ? { kind: "running_command" } : { kind: "waiting_model" });
    dispatch({ type: "start" });
    pendingScrollToBottomRef.current = true;

    const piImages = images?.map((img) => ({ type: "image" as const, data: img.data, mimeType: img.mimeType }));
    let sentSessionId: string | null = null;
    let promptRequestStarted = false;

    try {
      if (isNew && newSessionCwd) {
        const selectedModel = newSessionModel;
        const existingSid = sessionIdRef.current ?? await ensuringNewSessionRef.current;
        const sid = existingSid ?? await ensureNewSession();

        if (!sid) throw new Error("Unable to create a session for the prompt");
        sentSessionId = sid;
        if (selectedModel) {
          setPendingModel(selectedModel);
          if (existingSid) {
            await sendAgentCommand(sid, { type: "set_model", provider: selectedModel.provider, modelId: selectedModel.modelId });
          }
        }
        await ensureEventsConnected(sid);
        promptRequestStarted = true;
        await sendAgentCommand(sid, {
          type: "prompt",
          message,
          ...(piImages?.length ? { images: piImages } : {}),
        });
        promoteNewSession(1, message);
      } else if (session) {
        sentSessionId = session.id;
        await ensureEventsConnected(session.id);
        promptRequestStarted = true;
        await sendAgentCommand(session.id, {
          type: "prompt",
          message,
          ...(piImages?.length ? { images: piImages } : {}),
        });
      } else {
        throw new Error("No active session for the prompt");
      }
      if (isSlashCommandPrompt && sentSessionId) {
        maintenanceWork.observe("prompt-settlement", waitForPromptSettlement(sentSessionId, promptRunId));
      }
    } catch (e) {
      console.error("Failed to send message:", e);
      const definitivelyRejected = !promptRequestStarted || isPromptRejectedError(e);
      // A transport/proxy failure after dispatch is ambiguous: the server may
      // have accepted the prompt before the response was lost. Keep SSE alive
      // until server state confirms the run is idle.
      if (!definitivelyRejected && sentSessionId) {
        maintenanceWork.observe("prompt-settlement", waitForPromptSettlement(sentSessionId, promptRunId));
        return;
      }
      rpcPromptPendingRef.current = false;
      setMessages((prev) => {
        const optimisticIndex = prev.lastIndexOf(userMsg);
        return optimisticIndex === -1
          ? prev
          : [...prev.slice(0, optimisticIndex), ...prev.slice(optimisticIndex + 1)];
      });
      addNotice({ type: "error", message: e instanceof Error ? e.message : String(e) });
      restoreSubmission(message, images, composerDraftKey);
      optimisticUserMessageKeyRef.current = null;
      // Rejection only describes this submission. Another tab or an event we
      // missed may still have a real run active for the same session, so keep
      // its SSE connection until server state says the wrapper is idle.
      if (sentSessionId) {
        const reconciliation = reconcileAgentState(sentSessionId);
        maintenanceWork.observe("rejected-prompt-reconciliation", reconciliation);
        return;
      }
      agentRunningRef.current = false;
      closeEvents();
      setAgentRunning(false);
      setAgentPhase(null);
      dispatch({ type: "end" });
    }
  }, [dispatch, isNew, newSessionCwd, newSessionModel, session, ensureNewSession, ensureEventsConnected, promoteNewSession, waitForPromptSettlement, addNotice, cancelEventStreamGrace, closeEvents, composerDraftKey, reconcileAgentState, restoreSubmission, setMessages, maintenanceWork]);

  const executeBash = useCallback(async (command: string, excludeFromContext: boolean) => {
    if (agentRunningRef.current || bashRunningRef.current) return;
    const inputText = `${excludeFromContext ? "!!" : "!"}${command}`;
    bashRunningRef.current = true;
    setPendingBash({ command, excludeFromContext });
    setBashRunning(true);
    try {
      const sid = sessionIdRef.current ?? session?.id ?? await ensureNewSession();
      if (!sid) throw new Error("Unable to create a session for the shell command");
      await sendAgentCommand(sid, {
        type: "bash",
        command,
        excludeFromContext,
      });
      await loadSession(sid);
      promoteNewSession(1, inputText);
    } catch (e) {
      console.error("Failed to execute shell command:", e);
      addNotice({ type: "error", message: e instanceof Error ? e.message : String(e) });
      restoreSubmission(inputText, undefined, composerDraftKey);
    } finally {
      bashRunningRef.current = false;
      setPendingBash(null);
      setBashRunning(false);
    }
  }, [addNotice, composerDraftKey, ensureNewSession, loadSession, promoteNewSession, restoreSubmission, session]);
  executeBashRef.current = executeBash;

  const handleAbort = useCallback(async () => {
    const sid = sessionIdRef.current;
    if (!sid) return;
    if (bashRunningRef.current) {
      try {
        await sendAgentCommand(sid, { type: "abort_bash" });
      } catch (e) {
        console.error("Failed to abort bash:", e);
      }
      return;
    }
    try {
      await sendAgentCommand(sid, { type: "abort" });
    } catch (e) {
      console.error("Failed to abort:", e);
    }
  }, []);

  const handleFork = useCallback(async (entryId: string) => {
    const sid = sessionIdRef.current;
    if (!sid) return;
    setForkingEntryId(entryId);
    try {
      const result = await sendAgentCommand<{ cancelled?: boolean; newSessionId?: string }>(sid, {
        type: "fork",
        entryId,
      });
      const { cancelled, newSessionId } = result ?? {};
      if (!cancelled && newSessionId) {
        onSessionForked?.(newSessionId);
      }
    } catch (e) {
      console.error("Fork failed:", e);
    } finally {
      setForkingEntryId(null);
    }
  }, [onSessionForked]);

  const handleNavigate = useCallback(async (entryId: string): Promise<boolean> => {
    if (bashRunningRef.current) return false;
    const sid = sessionIdRef.current;
    if (!sid) return false;
    const revision = ++branchViewRevisionRef.current;
    const current = () => sessionHookMountedRef.current && sessionIdRef.current === sid && branchViewRevisionRef.current === revision;
    transcriptRevisionRef.current += 1;
    pendingHistoryReadsRef.current += 1;
    try {
      const result = await sendAgentCommand<NavigationResult>(sid, {
        type: "navigate_tree",
        targetId: entryId,
      });
      if (!navigationAcknowledged(result) || !current()) return false;
      const applied = await loadSession(sid, true, false, { navigationLeaf: result.leafId }, current);
      return applied === true && current();
    } catch (e) {
      console.error("Failed to navigate:", e);
      return false;
    } finally {
      pendingHistoryReadsRef.current -= 1;
    }
  }, [loadSession]);

  const handleLeafChange = useCallback(async (leafId: string | null) => {
    if (bashRunningRef.current) return;
    const revision = ++branchViewRevisionRef.current;
    setActiveLeafId(leafId);
    activeLeafIdRef.current = leafId;
    const sid = sessionIdRef.current;
    if (!sid) return;
    const current = () => sessionHookMountedRef.current && sessionIdRef.current === sid && branchViewRevisionRef.current === revision;
    pendingHistoryReadsRef.current += 1;
    try {
      await loadContext(sid, leafId);
      if (leafId && current() && activeLeafIdRef.current === leafId) {
        const result = await sendAgentCommand<NavigationResult>(sid, { type: "navigate_tree", targetId: leafId }).catch(() => null);
        if (!navigationAcknowledged(result) || !current() || activeLeafIdRef.current !== leafId) return;
        if (result.leafId !== leafId) {
          // Pi can move a user/custom selection to its parent, including null.
          await loadSession(sid, true, false, { navigationLeaf: result.leafId }, current);
        } else {
          setData(previous => previous?.sessionId === sid ? { ...previous, leafId } : previous);
        }
      }
    } finally {
      pendingHistoryReadsRef.current -= 1;
    }
  }, [loadContext, loadSession]);

  const handleSessionAccountChange = useCallback(async (provider: string, accountId: string | null, selection: Record<string, string>) => {
    // The eager request already captured its account snapshot. Apply this
    // explicit change to the resulting session, never just a now-unused ref.
    const sid = sessionIdRef.current ?? await ensuringNewSessionRef.current;
    if (!sessionHookMountedRef.current) throw new Error("Session selection changed");
    if (!sid) {
      newSessionAccountsRef.current = Object.freeze({ ...selection });
      onAccountSelectionChange?.(newSessionAccountsRef.current);
      return;
    }
    const response = await fetch("/api/auth/accounts/selection", {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope: "session", sessionId: sid, provider, accountId }),
    });
    const result = await response.json() as { sessionId?: string; error?: string };
    if (!response.ok || !result.sessionId) throw new Error(result.error ?? "Could not switch account");
    if (!sessionHookMountedRef.current || sessionIdRef.current !== sid) return;
    sessionIdRef.current = result.sessionId;
    newSessionAccountsRef.current = Object.freeze({ ...selection });
    onAccountSelectionChange?.(newSessionAccountsRef.current);
  }, [onAccountSelectionChange]);

  const handleModelChange = useCallback(async (provider: string, modelId: string) => {
    if (modelSwitchPendingRef.current) return;
    const version = ++modelSelectionVersionRef.current;
    const current = (sid: string | null) => sessionHookMountedRef.current
      && modelSelectionVersionRef.current === version && sessionIdRef.current === sid;
    const reloadModelOptions = async () => {
      try { await loadModelsRef.current?.(); }
      catch { /* loadModels retains its visible error; native selection may already be durable. */ }
    };
    if (isNew) {
      // Serialize before optimistic updates or waiting for composer creation.
      // A second click must not display a choice that was never sent.
      modelSwitchPendingRef.current = true;
      setModelSwitching(true);
      let sid = sessionIdRef.current;
      const speedRevision = modelSpeedRevisionRef.current;
      const acceptState = (state: AgentStateResponse) => {
        syncLiveModel(state, speedRevision);
        if (state.model) {
          const actual = { provider: state.model.provider, modelId: state.model.id };
          newSessionModelOverrideRef.current = actual;
          setNewSessionModel(actual);
          setPendingModel(actual);
        }
        if (state.thinkingLevel !== undefined) {
          const level = asConcreteThinkingLevel(state.thinkingLevel);
          if (thinkingLevelOverrideRef.current === null) setNewSessionDefaultThinkingLevel(level);
          else { thinkingLevelOverrideRef.current = level; setNewSessionThinkingLevel(level); }
        }
      };
      try {
        const selectedModel = { provider, modelId };
        newSessionModelOverrideRef.current = selectedModel;
        setNewSessionModel(selectedModel);
        setPendingModel(selectedModel);
        if (thinkingLevelOverrideRef.current === null) {
          const key = `${provider}/${modelId}`;
          const pinned = thinkingLevelPinsRef.current[key];
          const defaults = modelThinkingDefaultsRef.current;
          setNewSessionDefaultThinkingLevel(asConcreteThinkingLevel(pinned)
            ?? (defaults === null ? defaultThinkingLevelRef.current : asConcreteThinkingLevel(defaults[key])));
        }
        sid = sid ?? await ensuringNewSessionRef.current;
        if (!sid || !current(sid)) return;
        await sendAgentCommand(sid, { type: "set_model", provider, modelId });
        if (!current(sid)) return;
        const state = await sendAgentCommand<AgentStateResponse>(sid, { type: "get_state" });
        if (current(sid)) {
          acceptState(state);
          await reloadModelOptions();
        }
      } catch (e) {
        if (!current(sid)) return;
        addNotice({ type: "error", message: `Failed to switch model: ${e instanceof Error ? e.message : String(e)}` });
        if (sid) {
          // Lost acknowledgements are not proof of rejection for warmed composers.
          try {
            const state = await sendAgentCommand<AgentStateResponse>(sid, { type: "get_state" });
            if (current(sid)) { acceptState(state); await reloadModelOptions(); }
          } catch { /* Keep the visible failure; never invent an effective model. */ }
        }
      } finally {
        if (current(sid)) { modelSwitchPendingRef.current = false; setModelSwitching(false); }
      }
      return;
    }
    const sid = sessionIdRef.current;
    if (!sid || modelSwitchPendingRef.current) return;
    const target = { provider, modelId };
    const previousOverride = currentModelOverride;
    modelSwitchPendingRef.current = true;
    setCurrentModelOverride(target);
    setModelSwitching(true);
    try {
      const selected = await sendAgentCommand<{ provider: string; id: string }>(sid, { type: "set_model", provider, modelId });
      if (!current(sid)) return;
      setModelDefinitionError(null);
      setLiveModel({ provider: selected.provider, modelId: selected.id });
      // Pi persists model_change synchronously. Reload the canonical session so
      // the model, thinking level, and active leaf all advance together.
      modelSwitchPendingRef.current = false;
      await loadSession(sid, false, true, { fresh: true });
      if (current(sid)) await reloadModelOptions();
    } catch (e) {
      if (!current(sid)) return;
      console.error("Failed to set model:", e);
      modelSwitchPendingRef.current = false;
      setCurrentModelOverride(previousOverride);
      addNotice({
        type: "error",
        message: `Failed to switch model: ${e instanceof Error ? e.message : String(e)}`,
      });
      // A failed response can still follow a server-side write (for example, a
      // dropped connection), so let the session file settle the displayed model.
      await loadSession(sid, false, true, { fresh: true });
      if (current(sid)) await reloadModelOptions();
    } finally {
      if (current(sid)) {
        modelSwitchPendingRef.current = false;
        setModelSwitching(false);
      }
    }
  }, [addNotice, currentModelOverride, isNew, loadSession, setNewSessionModel, syncLiveModel]);

  const handleCompact = useCallback(async () => {
    const sid = sessionIdRef.current;
    if (!sid || isCompacting) return;
    setCompactionState(true);
    const compactionGeneration = compactionPhaseRef.current.generation;
    setCompactError(null);
    setCompactResult(null);
    try {
      const result = await sendAgentCommand<CompactCommandResult>(sid, { type: "compact" });
      if (compactionGeneration !== compactionPhaseRef.current.generation) return;
      setCompactResult(readCompactResult(result, "manual"));
      await loadSession(sid, true);
    } catch (e) {
      if (compactionGeneration !== compactionPhaseRef.current.generation) return;
      setCompactError(e instanceof Error ? e.message : String(e));
      setCompactResult(null);
    } finally {
      if (compactionGeneration === compactionPhaseRef.current.generation) setCompactionState(false);
    }
  }, [isCompacting, loadSession, setCompactionState]);

  // Corrects a dictated draft without sending it; the composer owns applying the result.
  const handleFixDictation = useCallback(async (text: string, signal?: AbortSignal): Promise<string> => {
    const sid = sessionIdRef.current;
    const body = sid ? { text, sessionId: sid } : {
      text,
      cwd: newSessionCwd ?? session?.cwd ?? "",
      model: displayModel ?? null,
      ...(newSessionAccountsRef.current ? { accounts: newSessionAccountsRef.current } : {}),
    };
    const response = await fetch("/api/sessions/dictation-fix", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      ...(signal ? { signal } : {}),
    });
    const result: unknown = await response.json().catch(() => null);
    const record = result && typeof result === "object" ? result as { text?: unknown; error?: unknown } : {};
    if (!response.ok || typeof record.text !== "string") {
      throw new Error(typeof record.error === "string" ? record.error : `Dictation correction failed (HTTP ${response.status})`);
    }
    return record.text;
  }, [newSessionCwd, session?.cwd, displayModel]);

  const loadModels = useCallback(async (signal?: AbortSignal) => {
    if (historyOnly) return;
    const requestVersion = ++modelsRequestVersionRef.current;
    const selectionVersion = modelSelectionVersionRef.current;
    const sid = sessionIdRef.current;
    const accounts = newSessionAccountsRef.current;
    const current = () => requestVersion === modelsRequestVersionRef.current
      && selectionVersion === modelSelectionVersionRef.current && sid === sessionIdRef.current
      && accounts === newSessionAccountsRef.current && sessionHookMountedRef.current;
    const modelCwd = newSessionCwd ?? session?.cwd ?? "";
    const modelsParams = new URLSearchParams();
    if (modelCwd) modelsParams.set("cwd", modelCwd);
    if (sessionIdRef.current) modelsParams.set("sessionId", sessionIdRef.current);
    else if (newSessionAccountsRef.current) modelsParams.set("accounts", JSON.stringify(newSessionAccountsRef.current));
    const modelsUrl = `/api/models?${modelsParams}`;
    let d: ModelsResponse;
    try {
      const res = await fetch(modelsUrl, signal ? { signal } : undefined);
      if (!res.ok) {
        let detail = "";
        try {
          const body: unknown = await res.json();
          if (body && typeof body === "object" && "error" in body && typeof body.error === "string") {
            detail = body.error;
          }
        } catch (e) {
          if (e instanceof DOMException && e.name === "AbortError") throw e;
          // Non-JSON error responses fall back to the HTTP status.
        }
        throw new Error(detail || `Failed to load models (HTTP ${res.status})`);
      }
      d = await res.json() as ModelsResponse;
      signal?.throwIfAborted();
    } catch (e) {
      if (!current()) return;
      if (!signal?.aborted && !(e instanceof DOMException && e.name === "AbortError")) {
        setModelError(e instanceof Error ? e.message : String(e));
      }
      throw e;
    }
    if (!current()) return;
    setModelNames(d.models);
    setModelError(d.modelError ?? null);
    setModelScopeWarnings(d.modelScopeWarnings ?? []);
    setModelThinkingLevels(d.thinkingLevels ?? {});
    setModelThinkingLevelMaps(d.thinkingLevelMaps ?? {});
    const nextModelList = d.modelList ?? [];
    setModelList(nextModelList);
    const displayDefaultModel = d.defaultModel
      ? nextModelList.find((m) => m.id === d.defaultModel?.modelId && m.provider === d.defaultModel?.provider)
      : undefined;
    setNewSessionDefaultModel(displayDefaultModel
      ? { provider: displayDefaultModel.provider, modelId: displayDefaultModel.id }
      : null);
    thinkingLevelPinsRef.current = d.thinkingLevelPins ?? {};
    defaultThinkingLevelRef.current = asConcreteThinkingLevel(d.defaultThinkingLevel);
    modelThinkingDefaultsRef.current = d.modelThinkingDefaults ?? null;
    if (isNew && !sessionIdRef.current && thinkingLevelOverrideRef.current === null) {
      // Explicit model intent can still inherit that target's shared thinking default.
      // null in a present map means automatic, never the previous model's scalar.
      const target = newSessionModelOverrideRef.current ?? (displayDefaultModel
        ? { provider: displayDefaultModel.provider, modelId: displayDefaultModel.id } : null);
      const key = target ? `${target.provider}/${target.modelId}` : "";
      setNewSessionDefaultThinkingLevel(asConcreteThinkingLevel(d.thinkingLevelPins?.[key])
        ?? (d.modelThinkingDefaults === undefined ? defaultThinkingLevelRef.current : asConcreteThinkingLevel(d.modelThinkingDefaults[key])));
    }
  }, [historyOnly, isNew, newSessionCwd, session?.cwd]);
  loadModelsRef.current = loadModels;

  const handleBuiltinSlashCommand = useCallback(async (text: string): Promise<BuiltinSlashCommandResult> => {
    if (!text.startsWith("/")) return { handled: false };
    const match = text.match(/^\/([^\s]+)(?:\s+([\s\S]*))?$/);
    if (!match) return { handled: false };

    const [, commandName, rawArgs = ""] = match;
    const args = rawArgs.trim();
    const sid = sessionIdRef.current ?? await ensureNewSession();
    const complete = (result: BuiltinSlashCommandResult): BuiltinSlashCommandResult => {
      if (!result.handled) return result;
      if (result.error) {
        addNotice({ type: "error", message: result.error });
      } else if (result.action !== "openSessionStats") {
        addNotice({ type: "success", message: result.message ?? "Command completed" });
      }
      return result;
    };

    let compactionGeneration: number | undefined;
    try {
      switch (commandName) {
        case "compact": {
          if (!sid || isCompacting) return complete({ handled: true, error: "No active session to compact" });
          setCompactionState(true);
          compactionGeneration = compactionPhaseRef.current.generation;
          setCompactError(null);
          setCompactResult(null);
          const result = await sendAgentCommand<CompactCommandResult>(sid, {
            type: "compact",
            ...(args ? { customInstructions: args } : {}),
          });
          if (compactionGeneration === compactionPhaseRef.current.generation) {
            setCompactResult(readCompactResult(result, "manual"));
            if (await loadSession(sid, true)) promoteNewSession();
          }
          return complete({ handled: true, message: "Compacted context" });
        }

        case "auto-compact": {
          if (!sid) return complete({ handled: true, error: "No active session" });
          // Read the live wrapper (this POST starts it if idle) so the toggle
          // follows settings.json, not the React default of `true`.
          const liveState = await sendAgentCommand<AgentStateResponse>(sid, { type: "get_state" });
          const nextEnabled = !(liveState?.autoCompactionEnabled ?? true);
          await sendAgentCommand(sid, {
            type: "set_auto_compaction",
            enabled: nextEnabled,
          });
          setAutoCompactionEnabled(nextEnabled);
          return complete({
            handled: true,
            message: nextEnabled
              ? "Auto-compaction enabled"
              : "Auto-compaction disabled",
          });
        }

        case "reload": {
          if (!sid) return complete({ handled: true, error: "No active session to reload" });
          await sendAgentCommand(sid, { type: "reload" });
          await Promise.all([
            loadSession(sid, false, true),
            loadTools(sid),
            loadSlashCommands(),
            loadModels(),
          ]);
          return complete({ handled: true, message: "Reloaded session resources" });
        }

        case "name": {
          if (!sid) return complete({ handled: true, error: "No active session to name" });
          if (!args) return complete({ handled: true, error: "Usage: /name <name>" });
          await sendAgentCommand(sid, { type: "set_session_name", name: args });
          if (await loadSession(sid)) promoteNewSession();
          return complete({ handled: true, message: `Session renamed to ${args}` });
        }

        case "session": {
          if (!sid) return complete({ handled: true, error: "No active session" });
          const stats = await sendAgentCommand<SessionStatsInfo>(sid, { type: "get_session_stats" });
          if (stats) {
            setSessionStatsOverride(stats);
          }
          onSessionStatsPanelOpen?.();
          return complete({ handled: true, action: "openSessionStats" });
        }

        case "copy": {
          if (!sid) return complete({ handled: true, error: "No active session" });
          const data = await sendAgentCommand<LastAssistantTextResponse>(sid, { type: "get_last_assistant_text" });
          const textToCopy = data?.text ?? "";
          if (!textToCopy) return complete({ handled: true, error: "No assistant message to copy" });
          await navigator.clipboard.writeText(textToCopy);
          return complete({ handled: true, message: "Copied last assistant message" });
        }

        case "clone": {
          if (!sid) return complete({ handled: true, error: "No active session to clone" });
          if (agentRunningRef.current || bashRunningRef.current) {
            return complete({ handled: true, error: "Cannot clone while the session is running" });
          }
          const result = await sendAgentCommand<{ cancelled?: boolean; newSessionId?: string }>(sid, {
            type: "clone",
            leafId: activeLeafId,
          });
          if (result?.cancelled || !result?.newSessionId) {
            return complete({ handled: true, error: "Cannot clone an empty or unsaved session" });
          }
          const completed = complete({ handled: true, message: "Cloned current session branch" });
          onSessionForked?.(result.newSessionId);
          return completed;
        }

        default:
          return { handled: false };
      }
    } catch (e) {
      return complete({ handled: true, error: e instanceof Error ? e.message : String(e) });
    } finally {
      if (compactionGeneration !== undefined && compactionGeneration === compactionPhaseRef.current.generation) {
        setCompactionState(false);
      }
    }
  }, [activeLeafId, addNotice, ensureNewSession, isCompacting, loadModels, loadSession, loadSlashCommands, loadTools, promoteNewSession, onSessionForked, onSessionStatsPanelOpen, setCompactionState]);

  // Let AgentSession.prompt decide atomically whether to queue against the
  // current run or start a new turn if it settled while the request was in
  // flight. Direct steer/followUp calls can strand a message in an idle queue.
  const sendStreamingPrompt = useCallback(async (
    message: string,
    behavior: "steer" | "followUp",
    images?: AttachedImage[],
  ) => {
    const sid = sessionIdRef.current;
    const restore = () => restoreSubmission(message, images, composerDraftKey);
    if (!sid) {
      restore();
      addNotice({ type: "error", message: "No active session for the queued message" });
      return;
    }
    const piImages = images?.map((img) => ({ type: "image" as const, data: img.data, mimeType: img.mimeType }));
    try {
      await sendAgentCommand(sid, {
        type: "prompt",
        message,
        streamingBehavior: behavior,
        ...(piImages?.length ? { images: piImages } : {}),
      });
    } catch (e) {
      console.error("Failed to submit streaming prompt:", e);
      // A transport failure after dispatch is ambiguous: the server may have
      // accepted the queued prompt before the response was lost. Restoring in
      // that case would invite a duplicate turn.
      if (isPromptRejectedError(e)) restore();
      addNotice({
        type: "error",
        message: e instanceof Error ? e.message : String(e),
      });
    }
  }, [addNotice, composerDraftKey, restoreSubmission]);

  const handleSteer = useCallback(async (message: string, images?: AttachedImage[]) => {
    await sendStreamingPrompt(message, "steer", images);
  }, [sendStreamingPrompt]);

  const handlePromptWithStreamingBehavior = useCallback(async (
    message: string,
    behavior: "steer" | "followUp",
    images?: AttachedImage[],
  ) => {
    await sendStreamingPrompt(message, behavior, images);
  }, [sendStreamingPrompt]);

  const handleFollowUp = useCallback(async (message: string, images?: AttachedImage[]) => {
    await sendStreamingPrompt(message, "followUp", images);
  }, [sendStreamingPrompt]);

  const handleAbortCompaction = useCallback(async () => {
    const sid = sessionIdRef.current;
    if (!sid) return;
    try {
      await sendAgentCommand(sid, { type: "abort_compaction" });
    } catch (e) {
      console.error("Failed to abort compaction:", e);
    }
  }, []);

  const handleRecallQueue = useCallback(async () => {
    const sid = sessionIdRef.current;
    if (!sid) return;
    try {
      const result = await sendAgentCommand<{ steering?: string[]; followUp?: string[] }>(sid, { type: "clear_queue" });
      // clearQueue also emits an empty queue_update, but that only reaches us
      // while SSE is connected — clear locally so idle recalls update the UI.
      setQueuedMessages({ steering: [], followUp: [] });
      const texts = [...(result?.steering ?? []), ...(result?.followUp ?? [])];
      if (texts.length > 0) {
        opts.chatInputRef?.current?.prependText(texts.join("\n\n"));
      }
    } catch (e) {
      console.error("Failed to recall queued messages:", e);
      addNotice({ type: "error", message: "Failed to recall queued messages" });
    }
  }, [opts.chatInputRef, addNotice]);

  const handleModelSpeedChange = useCallback(async (nextSpeed: ModelSpeed) => {
    if (!isModelSpeed(nextSpeed) || modelSpeedChangingRef.current || agentRunningRef.current || bashRunningRef.current || isCompacting || modelSwitching) return;
    const previousSpeed = modelSpeedRef.current;
    modelSpeedRevisionRef.current += 1;
    const revision = modelSpeedRevisionRef.current;
    modelSpeedRef.current = nextSpeed;
    setModelSpeed(nextSpeed);
    modelSpeedChangingRef.current = true;
    setModelSpeedChanging(true);
    let sid = sessionIdRef.current;
    let needsRecovery = false;
    const recoverCurrentSession = () => {
      const currentId = sessionIdRef.current;
      if (!sessionHookMountedRef.current || !currentId) return;
      needsRecovery = true;
      setModelSpeedRecovery(currentId);
    };
    try {
      sid ??= await ensuringNewSessionRef.current;
      if (!sid) return;
      const result = await sendAgentCommand<{ modelSpeed: ModelSpeed }>(sid, { type: "set_model_speed", modelSpeed: nextSpeed }, {
        signal: policyClock.modelSpeedDeadline(MODEL_SPEED_REQUEST_TIMEOUT_MS),
      });
      if (!isModelSpeed(result?.modelSpeed)) throw new Error("Invalid model speed response");
      if (!sessionHookMountedRef.current) return;
      if (sessionIdRef.current !== sid) {
        recoverCurrentSession();
        return;
      }
      if (modelSpeedRevisionRef.current === revision) {
        modelSpeedRef.current = result.modelSpeed;
        setModelSpeed(result.modelSpeed);
      }
      setData((current) => current ? { ...current, modelSpeed: modelSpeedRef.current } : current);
    } catch (e) {
      if (!sessionHookMountedRef.current) return;
      sid = sessionIdRef.current ?? sid;
      if (sid) {
        // A lost response is NOT proof that the server rejected the write. Keep
        // Send blocked until an authoritative read (or newer SSE) confirms it.
        try {
          const speedRevision = modelSpeedRevisionRef.current;
          const state = await sendAgentCommand<AgentStateResponse>(sid, { type: "get_state" }, {
            signal: policyClock.modelSpeedDeadline(MODEL_SPEED_REQUEST_TIMEOUT_MS),
          });
          if (!isModelSpeed(state?.modelSpeed)) throw new Error("Invalid model speed response");
          if (!sessionHookMountedRef.current) return;
          if (sessionIdRef.current !== sid) {
            recoverCurrentSession();
            return;
          }
          if (speedRevision === modelSpeedRevisionRef.current) {
            modelSpeedRef.current = state.modelSpeed;
            setModelSpeed(state.modelSpeed);
          }
          setData((current) => current ? { ...current, modelSpeed: modelSpeedRef.current } : current);
          if (modelSpeedRef.current === nextSpeed) return;
        } catch {
          recoverCurrentSession();
        }
      } else if (modelSpeedRevisionRef.current === revision) {
        // No initialized session: only the local composer value changed.
        modelSpeedRef.current = previousSpeed;
        setModelSpeed(previousSpeed);
      }
      addNotice({ type: "error", message: e instanceof Error ? e.message : String(e) });
    } finally {
      if (!needsRecovery) {
        // Also invalidate reads begun DURING the save. On dormant composers
        // there may be no SSE event to advance the revision on confirmation.
        modelSpeedRevisionRef.current += 1;
        modelSpeedChangingRef.current = false;
        if (sessionHookMountedRef.current) setModelSpeedChanging(false);
      }
    }
  }, [addNotice, isCompacting, modelSwitching, policyClock]);

  useEffect(() => {
    if (!modelSpeedRecovery) return;
    let cancelled = false;
    let pendingRead: AbortController | null = null;
    const reconcileSpeed = async (force = false) => {
      if (cancelled || document.visibilityState !== "visible") return;
      if (pendingRead) {
        if (!force) return;
        pendingRead.abort();
      }
      const sid = sessionIdRef.current;
      if (sid !== modelSpeedRecovery) {
        // A transient wrapper may have been recreated by Tools or Accounts.
        setModelSpeedRecovery(sid);
        if (!sid) {
          modelSpeedRevisionRef.current += 1;
          modelSpeedChangingRef.current = false;
          setModelSpeedChanging(false);
        }
        return;
      }
      const controller = new AbortController();
      pendingRead = controller;
      const speedRevision = modelSpeedRevisionRef.current;
      try {
        const state = await sendAgentCommand<AgentStateResponse>(sid, { type: "get_state" }, {
          signal: AbortSignal.any([controller.signal, policyClock.modelSpeedDeadline(MODEL_SPEED_REQUEST_TIMEOUT_MS)]),
        });
        if (cancelled || pendingRead !== controller || controller.signal.aborted || !sessionHookMountedRef.current) return;
        if (sessionIdRef.current !== sid) {
          setModelSpeedRecovery(sessionIdRef.current);
          if (!sessionIdRef.current) {
            modelSpeedRevisionRef.current += 1;
            modelSpeedChangingRef.current = false;
            setModelSpeedChanging(false);
          }
          return;
        }
        if (speedRevision !== modelSpeedRevisionRef.current || !isModelSpeed(state?.modelSpeed)) return;
        modelSpeedRef.current = state.modelSpeed;
        setModelSpeed(state.modelSpeed);
        setData((current) => current ? { ...current, modelSpeed: state.modelSpeed } : current);
        setModelSpeedRecovery(null);
        modelSpeedRevisionRef.current += 1;
        modelSpeedChangingRef.current = false;
        setModelSpeedChanging(false);
      } catch {
        // Keep Send blocked, retrying on visible-tab polls and network recovery.
      } finally {
        if (pendingRead === controller) pendingRead = null;
      }
    };
    const retry = () => { maintenanceWork.observe("speed-recovery", reconcileSpeed()); };
    const reconnect = () => { maintenanceWork.observe("speed-recovery", reconcileSpeed(true)); };
    retry();
    const stopInterval = policyClock.interval("speed-recovery", AGENT_STATE_RECONCILE_MS, retry);
    document.addEventListener("visibilitychange", reconnect);
    window.addEventListener("online", reconnect);
    return () => {
      cancelled = true;
      pendingRead?.abort();
      stopInterval();
      document.removeEventListener("visibilitychange", reconnect);
      window.removeEventListener("online", reconnect);
    };
  }, [modelSpeedRecovery, maintenanceWork, policyClock]);

  const handleThinkingLevelChange = useCallback(async (level: ThinkingLevelOption) => {
    if (level === "auto") {
      thinkingLevelOverrideRef.current = null;
      setNewSessionThinkingLevel(null);
      setCurrentThinkingOverride(null);
      return;
    }
    if (isNew) {
      thinkingLevelOverrideRef.current = level;
      setNewSessionThinkingLevel(level);
    } else {
      setCurrentThinkingOverride(level);
    }
    const sid = sessionIdRef.current ?? await ensuringNewSessionRef.current;
    if (!sid) return;
    try {
      await sendAgentCommand(sid, { type: "set_thinking_level", level });
      if (sessionHookMountedRef.current && sessionIdRef.current === sid) {
        setLiveThinkingLevel(level);
        setCurrentThinkingOverride(null);
      }
    } catch (e) {
      console.error("Failed to set thinking level:", e);
      setCurrentThinkingOverride(null);
    }
  }, [isNew]);

  const handleNativeResourcesChange = useCallback(async (requested: NativeResourceSelection): Promise<NativeResourceSelection> => {
    if (nativeToolsApplyingRef.current || (!sessionIdRef.current && ensuringNewSessionRef.current)) throw new Error(t("nativeTools.busy"));
    const nativeResources = validateNativeResourceSelection(requested);
    nativeToolsApplyingRef.current = true;
    const context = sessionPropIdRef.current;
    let sid: string | null = null;
    const current = () => sessionHookMountedRef.current && sessionPropIdRef.current === context && sessionIdRef.current === sid;
    try {
      const existingSid = sessionIdRef.current;
      // Send an explicit draft override at creation: opting out must never first
      // connect the project default. Refuse adoption of an in-flight ensure above.
      sid = existingSid ?? await ensureNewSession(nativeResources);
      if (!sid || !current()) throw new Error(t("nativeTools.sessionChanged"));
      cancelEventStreamGrace(); closeEvents();
      const result = existingSid
        ? await sendAgentCommand<{ sessionId: string; nativeResources: NativeResourceSelection }>(sid, {
          type: "set_native_resources", nativeResources,
        })
        : { sessionId: sid, nativeResources: (await sendAgentCommand<AgentStateResponse>(sid, { type: "get_state" })).nativeResources };
      if (!current()) throw new Error(t("nativeTools.sessionChanged"));
      if (result.sessionId !== sid) throw new Error(t("nativeTools.identityChanged"));
      const actual = validateNativeResourceSelection(result.nativeResources);
      deleteSessionViewSnapshot(sid);
      setData(value => value ? { ...value, nativeResources: actual } : value);
      setSlashCommands([]); setExtensionStatuses([]); setExtensionWidgets([]);
      const speedRevision = modelSpeedRevisionRef.current;
      const [state] = await Promise.all([sendAgentCommand<AgentStateResponse>(sid, { type: "get_state" }), loadTools(sid)]);
      if (current()) { setSystemPrompt(state.systemPrompt ?? ""); syncLiveModel(state, speedRevision); }
      return actual;
    } catch (failure) {
      // Reconcile an uncertain acknowledgement, never retry the mutation. Only
      // update selection metadata; keep the transcript/navigation/draft untouched.
      if (sid && current()) {
        try {
          const response = await fetch(`/api/sessions/${encodeURIComponent(sid)}?tree=summary&tail=1`, { cache: "no-store" });
          if (response.ok) {
            const saved = await response.json() as SessionData;
            if (current()) setData(value => value ? { ...value, nativeResources: saved.nativeResources ?? NO_NATIVE_RESOURCES } : value);
          }
        } catch { /* The dialog retains an explicit unconfirmed state. */ }
        try {
          const speedRevision = modelSpeedRevisionRef.current;
          const modelRevision = modelSelectionVersionRef.current;
          const response = await fetch(`/api/agent/${encodeURIComponent(sid)}?tools=1`, { cache: "no-store" });
          if (response.ok) {
            const live = await response.json() as { running?: boolean; state?: AgentStateResponse; tools?: ToolEntry[] };
            if (current()) {
              setSlashCommands([]);
              setExtensionStatuses(live.state?.extensionStatuses ?? []); setExtensionWidgets(live.state?.extensionWidgets ?? []);
              setSystemPrompt(live.state?.systemPrompt ?? null);
              if (modelSelectionVersionRef.current === modelRevision) syncLiveModel(live.state, speedRevision);
              if (live.tools) {
                setToolPresetState(sessionToolsPinnedRef.current ? getPresetFromToolNames(live.tools.filter(tool => tool.active).map(tool => tool.name)) : CONFIGURED_TOOL_PRESET);
                onSystemToolsChange?.(live.tools);
              } else if (!live.running) onSystemToolsChange?.([]);
            }
          }
        } catch { /* No runtime is opened merely to repair a failed status read. */ }
      }
      throw failure;
    } finally {
      nativeToolsApplyingRef.current = false;
      if (sid && current()) maintainEventsConnected(sid);
    }
  }, [t, ensureNewSession, cancelEventStreamGrace, closeEvents, loadTools, syncLiveModel, maintainEventsConnected, onSystemToolsChange, setToolPresetState]);

  const handleToolPresetChange = useCallback(async (preset: ToolPreset) => {
    const toolNames = getToolNamesForPreset(preset);
    setPreferredToolPreset(preset);
    toolPresetRef.current = preset;
    setToolPresetState(preset);
    const sid = sessionIdRef.current ?? await ensuringNewSessionRef.current;
    if (!sid) {
      sessionToolsPinnedRef.current = toolNames !== undefined;
      return;
    }
    try {
      // Omitting toolNames retracts the session's pin so it follows the configured
      // defaults again; the server rebuilds the session to resolve them.
      const result = await sendAgentCommand<{ sessionId?: string; recreated?: boolean }>(sid, {
        type: "set_tools",
        ...(toolNames !== undefined ? { toolNames } : {}),
      });
      sessionToolsPinnedRef.current = toolNames !== undefined;
      const activeSessionId = result?.sessionId ?? sid;
      if (activeSessionId !== sid || result?.recreated) {
        cancelEventStreamGrace();
        closeEvents();
        sessionIdRef.current = activeSessionId;
        if (result?.recreated && sessionPropIdRef.current === activeSessionId) {
          maintainEventsConnected(activeSessionId);
        }
      }
      setSlashCommands([]);
      setExtensionStatuses([]);
      setExtensionWidgets([]);
      const speedRevision = modelSpeedRevisionRef.current;
      const [state] = await Promise.all([
        sendAgentCommand<AgentStateResponse>(activeSessionId, { type: "get_state" }),
        loadTools(activeSessionId),
      ]);
      if (sessionHookMountedRef.current && sessionIdRef.current === activeSessionId) {
        setSystemPrompt(state.systemPrompt ?? "");
        syncLiveModel(state, speedRevision);
      }
    } catch (e) {
      console.error("Failed to set tools:", e);
    }
  }, [cancelEventStreamGrace, closeEvents, loadTools, maintainEventsConnected, setToolPresetState, syncLiveModel]);

  const scrollToMessage = useCallback((element: HTMLElement, viewportOffset = 16) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    if (liveFollowFrameRef.current !== null) {
      cancelAnimationFrame(liveFollowFrameRef.current);
      liveFollowFrameRef.current = null;
    }
    initialScrollDoneRef.current = true;
    pendingScrollToBottomRef.current = false;
    isNearBottomRef.current = false;
    container.scrollTo({
      top: element.getBoundingClientRect().top
        - container.getBoundingClientRect().top
        + container.scrollTop
        - viewportOffset,
      behavior: "instant",
    });
    previousScrollTopRef.current = container.scrollTop;
  }, []);

  const handleScrollPositionChange = useCallback(() => {
    const container = scrollContainerRef.current;
    if (container) {
      const { scrollTop, clientHeight, scrollHeight } = container;
      const isAgentRunning = agentRunningRef.current;
      const wasAttached = isNearBottomRef.current;
      const isAttached = getLiveFollowAttached(
        wasAttached,
        previousScrollTopRef.current,
        scrollTop,
        clientHeight,
        scrollHeight,
        isAgentRunning
          ? CHAT_SCROLL_REATTACH_TOLERANCE
          : CHAT_SCROLL_TAIL_TOLERANCE,
      );
      isNearBottomRef.current = isAttached;
      if (isAttached) {
        retentionAllowedRef.current = true;
        if (!wasAttached) setRetentionCheck(current => current + 1);
      }
      previousScrollTopRef.current = scrollTop;
      const shouldShow = shouldShowScrollToLatest(scrollTop, clientHeight, scrollHeight);
      setShowScrollToBottom((previous) => (previous === shouldShow ? previous : shouldShow));
      if (!wasAttached && isAttached && isAgentRunning) {
        scrollToBottom("auto");
      } else if (!isAttached && liveFollowFrameRef.current !== null) {
        cancelAnimationFrame(liveFollowFrameRef.current);
        liveFollowFrameRef.current = null;
      }
    }
  }, [scrollToBottom]);

  const dismissPossibleInterruption = useCallback(async () => {
    const sid = sessionIdRef.current;
    const run = possibleInterruptedRun;
    if (!sid || !run) return;
    try {
      const response = await fetch(`/api/sessions/${encodeURIComponent(sid)}/recovery`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runId: run.runId }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const result = await response.json() as { possibleInterruptedRun: SessionData["possibleInterruptedRun"] };
      if (sessionIdRef.current === sid) {
        setPossibleInterruptedRun((current) => current?.runId === run.runId ? result.possibleInterruptedRun ?? null : current);
        onRecoveryDismissed?.();
      }
    } catch (error) {
      addNotice({ type: "error", message: `Could not dismiss interruption notice: ${String(error)}` });
    }
  }, [possibleInterruptedRun, addNotice, onRecoveryDismissed]);

  // Load session on mount
  useEffect(() => {
    sessionHookMountedRef.current = true;
    modelSelectionVersionRef.current += 1;
    modelSwitchPendingRef.current = false;
    setModelSwitching(false);
    setModelDefinitionError(null);
    if (session) {
      sessionIdRef.current = session.id;
      // Snapshot fast path: show the cached history window immediately, then
      // run the normal forced read in the background as the freshness check.
      // Only the settled history fields are restored — no streaming, queue, or
      // run state — and the background read remains authoritative.
      const cached = getSessionViewSnapshot(session.id);
      if (cached) {
        const cachedData: SessionData = {
          sessionId: session.id,
          modelSpeed: cached.modelSpeed ?? "standard",
          filePath: "",
          totalActiveMs: cached.totalActiveMs ?? 0,
          tree: cached.summaryTree as SessionData["tree"],
          leafId: cached.leafId,
          context: {
            messages: cached.messages,
            entryIds: cached.entryIds,
            oldestEntryId: cached.oldestEntryId,
            hasMore: cached.hasMore,
            thinkingLevel: cached.thinkingLevel,
            model: cached.model,
          },
          stats: cached.stats as SessionData["stats"],
        };
        dataRef.current = cachedData;
        activeLeafIdRef.current = cached.leafId;
        setData(cachedData);
        modelSpeedRef.current = cachedData.modelSpeed ?? "standard";
        setModelSpeed(modelSpeedRef.current);
        setActiveLeafId(cached.leafId);
        setMessages(cached.messages);
        setEntryIds(cached.entryIds);
        setHistoryCursor(cached.oldestEntryId);
        setHasEarlierMessages(cached.hasMore);
        setError(null);
        setLoading(false);
      }
      const compactionVersion = ++compactionVersionRef.current;
      maintenanceWork.observe("mount-session", loadSession(session.id, !cached, !historyOnly, { force: true }).then((loadedAgentState) => {
        if (!sessionHookMountedRef.current || sessionIdRef.current !== session.id) return;
        const agentState = loadedAgentState as { running: boolean; state?: AgentStateResponse } | null;
        if (agentState?.running && !historyOnly) {
          maintenanceWork.observe("mount-tools", loadTools(session.id));
          if (agentState.state?.isStreaming || agentState.state?.isPromptRunning) {
            sdkAgentActiveRef.current = Boolean(agentState.state.isStreaming);
            rpcPromptPendingRef.current = Boolean(agentState.state.isPromptRunning);
            agentRunningRef.current = true;
            setAgentRunning(true);
            setAgentPhase(agentState.state.isStreaming ? { kind: "waiting_model" } : { kind: "running_command" });
            dispatch({ type: "resume" });
            if (!agentState.state.isStreaming && agentState.state.isPromptRunning) {
              maintenanceWork.observe("mount-prompt-settlement", waitForPromptSettlement(session.id));
            }
          }
          if (agentState.state?.isBashRunning) {
            bashRunningRef.current = true;
            setBashRunning(true);
            maintenanceWork.observe("mount-bash-settlement", waitForBashSettlement(session.id));
          }
        }
        if (agentState?.state) {
          if (agentState.state.isCompacting !== undefined && compactionVersion === compactionVersionRef.current) {
            setCompactionState(agentState.state.isCompacting);
          }
          if (agentState.state.contextUsage !== undefined) setContextUsage(agentState.state.contextUsage ?? null);
          if (agentState.state.systemPrompt !== undefined) setSystemPrompt(agentState.state.systemPrompt ?? null);
          if (agentState.state.extensionStatuses !== undefined) setExtensionStatuses(agentState.state.extensionStatuses ?? []);
          if (agentState.state.extensionWidgets !== undefined) setExtensionWidgets(agentState.state.extensionWidgets ?? []);
          if (agentState.state.queuedMessages !== undefined) setQueuedMessages(normalizeQueuedMessages(agentState.state.queuedMessages));
        }
      }));
    }
    const compactionPhase = compactionPhaseRef.current;
    return () => {
      sessionHookMountedRef.current = false;
      const abandonedDraftKey = isNew && !opts.persistNewSession ? newSessionDraftKey : null;
      if (abandonedDraftKey) {
        queueMicrotask(() => {
          if (!sessionHookMountedRef.current && !newSessionPromotedRef.current) {
            clearDraft(abandonedDraftKey);
          }
        });
      }
      // Persist the settled view of the outgoing session so switching back can
      // restore it instantly. Only when the cached window still covers every
      // entry the UI has loaded (paged-in history included).
      const sid = sessionIdRef.current;
      const currentData = dataRef.current;
      if (sid && currentData && currentData.sessionId === sid && currentData.snapshotRevision) {
        const existing = getSessionViewSnapshot(sid);
        const entryIds = entryIdsRef.current;
        const coverable = !existing || entryIds.every((id) => existing.entryIds.includes(id) || (existing.loadedEntryIds ?? []).includes(id));
        if (coverable) {
          setSessionViewSnapshot({
            sessionId: sid,
            revision: currentData.snapshotRevision,
            messages: messagesRef.current,
            entryIds: entryIdsRef.current,
            leafId: activeLeafIdRef.current,
            oldestEntryId: historyCursorRef.current,
            hasMore: hasEarlierMessagesRef.current,
            summaryTree: currentData.tree,
            thinkingLevel: currentData.context.thinkingLevel,
            modelSpeed: modelSpeedRef.current,
            model: currentData.context.model,
            stats: currentData.stats,
            totalActiveMs: currentData.totalActiveMs,
            loadedEntryIds: entryIdsRef.current,
          });
        } else {
          deleteSessionViewSnapshot(sid);
        }
      }
      if (liveFollowFrameRef.current !== null) {
        cancelAnimationFrame(liveFollowFrameRef.current);
        liveFollowFrameRef.current = null;
      }
      bashRecoveryIdRef.current += 1;
      compactionPhase.generation += 1;
      cancelEventStreamGrace();
      closeEvents();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    onSystemPromptChange?.(systemPrompt);
  }, [systemPrompt, onSystemPromptChange]);

  useEffect(() => {
    onSystemInfoLoaderChange?.(loadSystemInfo);
    return () => onSystemInfoLoaderChange?.(null);
  }, [loadSystemInfo, onSystemInfoLoaderChange]);

  useEffect(() => {
    if (!onBranchDataChange) return;
    onBranchDataChange(data?.tree ?? [], activeLeafId, handleLeafChange);
  }, [data?.tree, activeLeafId, handleLeafChange, onBranchDataChange]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    previousScrollTopRef.current = container.scrollTop;
    container.addEventListener("scroll", handleScrollPositionChange, { passive: true });
    return () => {
      container.removeEventListener("scroll", handleScrollPositionChange);
    };
  }, [messages.length, loading, handleScrollPositionChange]);

  useLayoutEffect(() => {
    if (messages.length > 0) {
      if (pendingScrollToBottomRef.current) {
        pendingScrollToBottomRef.current = false;
        initialScrollDoneRef.current = true;
        isNearBottomRef.current = true;
        scrollToBottom("instant");
      } else if (!initialScrollDoneRef.current) {
        initialScrollDoneRef.current = true;
        scrollToBottom("instant");
      } else if (isNearBottomRef.current) {
        scrollToBottom("auto");
      }
    }
  }, [messages.length, agentRunning, scrollToBottom]);

  // Load the model list with bounded retries; loadModels exposes each failure.
  useEffect(() => {
    const controller = new AbortController();
    maintenanceWork.observe("initial-models", (async () => {
      for (let attempt = 0; ; attempt++) {
        try {
          await loadModels(controller.signal);
          return;
        } catch (e) {
          if (controller.signal.aborted) return;
          if (e instanceof DOMException && e.name === "AbortError") return;
          if (attempt >= MODELS_RETRY_DELAYS_MS.length) return;
          await policyClock.modelRetryDelay(MODELS_RETRY_DELAYS_MS[attempt]);
          if (controller.signal.aborted) return;
        }
      }
    })());
    return () => controller.abort();
  }, [loadModels, modelsRefreshKey, maintenanceWork, policyClock]);

  useEffect(() => {
    if (!compactResult) return;
    const t = setTimeout(() => setCompactResult(null), 6000);
    return () => clearTimeout(t);
  }, [compactResult]);

  // Pause notice expiry while hovered or focused.
  // The remainingMs/startedAt/oldestId refs implement a true pause-and-resume instead of resetting the 5s timer.
  const [pausedNoticeId, setPausedNoticeId] = useState<string | null>(null);
  const noticeRemainingMsRef = useRef(NOTICE_VISIBLE_MS);
  const noticeTimerStartedAtRef = useRef<number | null>(null);
  const noticeOldestIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (noticeState.visible.length === 0) {
      noticeOldestIdRef.current = null;
      return;
    }
    const exiting = noticeState.visible.find((notice) => notice.exiting);
    if (exiting) {
      const t = setTimeout(() => {
        dispatchNotice({ type: "remove", id: exiting.id });
      }, NOTICE_EXIT_ANIMATION_MS);
      return () => clearTimeout(t);
    }
    const oldest = noticeState.visible[0];
    if (!oldest) return;
    // Oldest visible notice changed; restart the countdown
    if (noticeOldestIdRef.current !== oldest.id) {
      noticeOldestIdRef.current = oldest.id;
      noticeRemainingMsRef.current = NOTICE_VISIBLE_MS;
    }
    if (noticeState.visible.some((notice) => notice.id === pausedNoticeId)) return;
    noticeTimerStartedAtRef.current = Date.now();
    const t = setTimeout(() => {
      dispatchNotice({ type: "mark_oldest_exiting" });
    }, noticeRemainingMsRef.current);
    return () => {
      clearTimeout(t);
      // Accrue the elapsed time so the countdown resumes from the remaining time
      if (noticeTimerStartedAtRef.current !== null) {
        noticeRemainingMsRef.current = Math.max(
          0,
          noticeRemainingMsRef.current - (Date.now() - noticeTimerStartedAtRef.current),
        );
        noticeTimerStartedAtRef.current = null;
      }
    };
  }, [noticeState.visible, pausedNoticeId]);

  useEffect(() => {
    setSessionStatsOverride(null);
  }, [messages.length, contextUsage?.tokens, contextUsage?.percent, contextUsage?.contextWindow]);

  const thinkingLevel: ThinkingLevelOption = displayThinkingLevel ?? "auto";

  return {
    // State
    data, loading, error, possibleInterruptedRun, dismissPossibleInterruption, activeLeafId, messages, activeToolResults, entryIds, historyCursor, hasEarlierMessages, streamingStore,
    agentRunning, modelNames, modelList, modelError: modelDefinitionError ?? modelError, modelScopeWarnings, modelThinkingLevels, modelThinkingLevelMaps, newSessionModel, toolPreset, thinkingLevel, modelSpeed, modelSpeedChanging,
    retryInfo, contextUsage, systemPrompt, forkingEntryId,
    isCompacting, compactError, compactResult, currentModel, displayModel, modelSwitching, sessionStats, autoCompactionEnabled,
    slashCommands, slashCommandsLoading, queuedMessages,
    notices: noticeState.visible, extensionDialog, extensionCustomUi, extensionStatuses, extensionWidgets, respondToExtensionUi, sendExtensionCustomInput,
    isAutoModelSelection: isNew && newSessionModel === null,
    isAutoThinkingSelection: isNew && newSessionThinkingLevel === null,
    agentPhase,
    isNew,
    showScrollToBottom,
    // Refs
    sessionIdRef, scrollContainerRef,
    initialScrollDoneRef,
    // Joins only named observed client maintenance (including its continuations).
    // Not React cleanup, all hook work, public commands, future timers or native/server closure.
    whenMaintenanceSettled: maintenanceWork.whenSettled,
    // Actions
    handleSend, handleAbort, handleFork, handleNavigate, handleModelChange, handleSessionAccountChange, loadModels,
    handleCompact, handleSteer, handleFollowUp, handlePromptWithStreamingBehavior, handleAbortCompaction,
    handleRecallQueue,
    handleBuiltinSlashCommand,
    handleFixDictation,
    setNoticePaused: setPausedNoticeId,
    handleToolPresetChange, handleNativeResourcesChange, handleThinkingLevelChange, handleModelSpeedChange, loadTools, loadSlashCommands, setActiveLeafId, setData, setMessages, loadContext,
    scrollToBottom, followLiveOutput, scrollToMessage,
    dispatch, setAgentRunning, setForkingEntryId,
    bashRunning, pendingBash,
    // Subscriptions
    handleAgentEventRef,
  };
}
