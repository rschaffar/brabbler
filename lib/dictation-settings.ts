import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import { writePrivateFileAtomicSync } from "./atomic-file";
import { isTitleModelSelection, type TitleModelSelection } from "./title-language";

/** Same provider/model-ID shape as the title model; resolved through the request's runtime. */
export type DictationModelSelection = TitleModelSelection;
export const isDictationModelSelection = isTitleModelSelection;

export function getDictationSettingsPath(agentDir = getAgentDir()): string {
  return join(agentDir, "brabbler", "dictation-settings.json");
}

export function readDictationModel(path = getDictationSettingsPath()): DictationModelSelection | null {
  if (!existsSync(path)) return null;
  const parsed: unknown = JSON.parse(readFileSync(path, "utf8"));
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error("Invalid dictation settings");
  const { model } = parsed as { model?: unknown };
  if (model === undefined || model === null) return null;
  if (!isDictationModelSelection(model)) throw new Error("Invalid dictation settings");
  return model;
}

export function writeDictationModel(model: DictationModelSelection | null, path = getDictationSettingsPath()): DictationModelSelection | null {
  if (model !== null && !isDictationModelSelection(model)) throw new Error("Invalid dictation model");
  // Refuse to replace a damaged file silently; the read throws first.
  readDictationModel(path);
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writePrivateFileAtomicSync(path, JSON.stringify(model ? { model: { provider: model.provider, modelId: model.modelId } } : {}, null, 2));
  return model;
}
