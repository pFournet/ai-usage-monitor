import fs from "node:fs";
import path from "node:path";
import type { ClaudeUsage } from "./types";

export function emptyClaudeUsage(): ClaudeUsage {
  return {
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    cost: 0,
    turns: 0,
    tools: 0,
    models: new Set<string>(),
    sessions: 0
  };
}

export function readClaudeToday(claudeDir: string): ClaudeUsage {
  const projectsDir = path.join(claudeDir, "projects");
  const usage = emptyClaudeUsage();
  const sessions = todayJsonlFiles(projectsDir).filter((file) => !path.basename(file).includes("agent-"));
  usage.sessions = sessions.length;
  for (const session of sessions) {
    mergeClaudeUsage(usage, parseClaudeSession(session));
  }
  return usage;
}

function parseClaudeSession(filePath: string): ClaudeUsage {
  const usage = emptyClaudeUsage();
  for (const item of readJsonl(filePath)) {
    if (item.type !== "assistant") continue;
    usage.turns += 1;
    const message = objectValue(item.message);
    const tokenUsage = objectValue(message.usage);
    const model = stringValue(message.model);
    if (model) usage.models.add(model);
    usage.input += numberValue(tokenUsage.input_tokens);
    usage.output += numberValue(tokenUsage.output_tokens);
    usage.cacheRead += numberValue(tokenUsage.cache_read_input_tokens);
    usage.cacheWrite += numberValue(tokenUsage.cache_creation_input_tokens);
    const content = Array.isArray(message.content) ? message.content : [];
    for (const block of content) {
      if (objectValue(block).type === "tool_use") usage.tools += 1;
    }
    usage.cost = Math.max(usage.cost, numberValue(item.costUSD), numberValue(item.lastCost), usage.cost);
  }
  return usage;
}

function mergeClaudeUsage(target: ClaudeUsage, source: ClaudeUsage): void {
  target.input += source.input;
  target.output += source.output;
  target.cacheRead += source.cacheRead;
  target.cacheWrite += source.cacheWrite;
  target.cost += source.cost;
  target.turns += source.turns;
  target.tools += source.tools;
  for (const model of source.models) target.models.add(model);
}

function todayJsonlFiles(root: string): string[] {
  if (!fs.existsSync(root)) return [];
  const today = new Date().toDateString();
  const out: string[] = [];
  walk(root, (filePath) => {
    if (!filePath.endsWith(".jsonl")) return;
    try {
      if (fs.statSync(filePath).mtime.toDateString() === today) out.push(filePath);
    } catch {
      // Ignore disappearing session files.
    }
  });
  return out;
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

function numberValue(...values: unknown[]): number {
  for (const value of values) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
  }
  return 0;
}

function stringValue(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}
