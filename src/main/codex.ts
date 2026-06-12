import fs from "node:fs";
import path from "node:path";
import type { CodexUsage } from "./types";

export function emptyCodexUsage(): CodexUsage {
  return {
    input: 0,
    output: 0,
    cachedInput: 0,
    reasoning: 0,
    total: 0,
    turns: 0,
    tools: 0,
    models: new Set<string>(),
    sessions: 0,
    primaryPercent: null,
    secondaryPercent: null,
    resetPrimary: null,
    resetSecondary: null,
    plan: null
  };
}

export function readCodexToday(codexDir: string): CodexUsage {
  const sessionsDir = path.join(codexDir, "sessions");
  const usage = emptyCodexUsage();
  const sessions = todayCodexSessions(sessionsDir);
  usage.sessions = sessions.length;
  for (const session of sessions) {
    mergeCodexUsage(usage, parseCodexSession(session));
  }
  const configuredModel = codexConfigModel(codexDir);
  if (configuredModel) usage.models.add(configuredModel);
  return usage;
}

export function codexConsumedTokens(usage: CodexUsage, includeCached: boolean): number {
  if (includeCached) return usage.total || usage.input + usage.output;
  return Math.max(usage.input - usage.cachedInput, 0) + usage.output;
}

function todayCodexSessions(sessionsDir: string): string[] {
  if (!fs.existsSync(sessionsDir)) return [];
  const now = new Date();
  const datedDir = path.join(
    sessionsDir,
    String(now.getFullYear()),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0")
  );
  if (fs.existsSync(datedDir)) return directJsonlFiles(datedDir);
  const today = now.toDateString();
  const out: string[] = [];
  walk(sessionsDir, (filePath) => {
    if (!filePath.endsWith(".jsonl")) return;
    try {
      if (fs.statSync(filePath).mtime.toDateString() === today) out.push(filePath);
    } catch {
      // Ignore disappearing session files.
    }
  });
  return out.sort();
}

function parseCodexSession(filePath: string): CodexUsage {
  const usage = emptyCodexUsage();
  let lastTotal: Record<string, unknown> | null = null;
  for (const item of readJsonl(filePath)) {
    const payload = objectValue(item.payload);
    if (item.type === "session_meta") {
      const model = stringValue(payload.model) ?? stringValue(payload.model_slug);
      if (model) usage.models.add(model);
      continue;
    }
    if (item.type === "response_item") {
      const payloadType = payload.type;
      if (payloadType === "function_call" || payloadType === "web_search_call") usage.tools += 1;
      const model = stringValue(payload.model);
      if (model) usage.models.add(model);
      continue;
    }
    if (item.type !== "event_msg" || payload.type !== "token_count") continue;
    usage.turns += 1;
    const info = objectValue(payload.info);
    const totalTokenUsage = objectValue(info.total_token_usage);
    if (Object.keys(totalTokenUsage).length > 0) lastTotal = totalTokenUsage;
    const limits = objectValue(payload.rate_limits);
    const primary = objectValue(limits.primary);
    const secondary = objectValue(limits.secondary);
    usage.primaryPercent = latestNumber(primary.used_percent, usage.primaryPercent);
    usage.secondaryPercent = latestNumber(secondary.used_percent, usage.secondaryPercent);
    usage.resetPrimary = latestNumber(primary.resets_at, usage.resetPrimary);
    usage.resetSecondary = latestNumber(secondary.resets_at, usage.resetSecondary);
    usage.plan = stringValue(limits.plan_type) ?? usage.plan;
  }
  if (lastTotal) {
    usage.input = numberValue(lastTotal.input_tokens);
    usage.output = numberValue(lastTotal.output_tokens);
    usage.cachedInput = numberValue(lastTotal.cached_input_tokens);
    usage.reasoning = numberValue(lastTotal.reasoning_output_tokens);
    usage.total = numberValue(lastTotal.total_tokens) || usage.input + usage.output;
  }
  return usage;
}

function mergeCodexUsage(target: CodexUsage, source: CodexUsage): void {
  target.input += source.input;
  target.output += source.output;
  target.cachedInput += source.cachedInput;
  target.reasoning += source.reasoning;
  target.total += source.total;
  target.turns += source.turns;
  target.tools += source.tools;
  for (const model of source.models) target.models.add(model);
  target.primaryPercent = source.primaryPercent ?? target.primaryPercent;
  target.secondaryPercent = source.secondaryPercent ?? target.secondaryPercent;
  target.resetPrimary = source.resetPrimary ?? target.resetPrimary;
  target.resetSecondary = source.resetSecondary ?? target.resetSecondary;
  target.plan = source.plan ?? target.plan;
}

function codexConfigModel(codexDir: string): string | null {
  const configPath = path.join(codexDir, "config.toml");
  try {
    for (const line of fs.readFileSync(configPath, "utf8").split(/\r?\n/)) {
      if (!line.trim().startsWith("model ")) continue;
      return line.split("=").slice(1).join("=").trim().replace(/^["']|["']$/g, "") || null;
    }
  } catch {
    // Optional config file.
  }
  return null;
}

function directJsonlFiles(root: string): string[] {
  try {
    return fs.readdirSync(root)
      .filter((name) => name.endsWith(".jsonl"))
      .map((name) => path.join(root, name))
      .sort();
  } catch {
    return [];
  }
}

function walk(root: string, visit: (filePath: string) => void): void {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const fullPath = path.join(root, entry.name);
    if (entry.isDirectory()) walk(fullPath, visit);
    else if (entry.isFile()) visit(fullPath);
  }
}

function readJsonl(filePath: string): Record<string, unknown>[] {
  try {
    return fs.readFileSync(filePath, "utf8")
      .split(/\r?\n/)
      .filter(Boolean)
      .flatMap((line) => {
        try {
          return [JSON.parse(line) as Record<string, unknown>];
        } catch {
          return [];
        }
      });
  } catch {
    return [];
  }
}

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function numberValue(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function latestNumber(value: unknown, fallback: number | null): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function stringValue(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}
