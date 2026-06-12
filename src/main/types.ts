export type DisplayMode = "both" | "claude" | "codex";
export type TokenMode = "consumed" | "includeCached" | "showCached";
export type QuotaDisplay = "both" | "5h" | "7d";

export interface AppSettings {
  displayMode: DisplayMode;
  tokenMode: TokenMode;
  quotaDisplay: QuotaDisplay;
  claudeDir: string;
  codexDir: string;
  refreshSeconds: number;
}

export interface ClaudeUsage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  cost: number;
  turns: number;
  tools: number;
  models: Set<string>;
  sessions: number;
}

export interface CodexUsage {
  input: number;
  output: number;
  cachedInput: number;
  reasoning: number;
  total: number;
  turns: number;
  tools: number;
  models: Set<string>;
  sessions: number;
  primaryPercent: number | null;
  secondaryPercent: number | null;
  resetPrimary: number | null;
  resetSecondary: number | null;
  plan: string | null;
}

export interface ClaudeQuota {
  h5Util: number | null;
  d7Util: number | null;
  h5Reset: number | null;
  d7Reset: number | null;
  status: string | null;
  error: string | null;
  lastCheck: number | null;
}

export interface UsageSnapshot {
  claude: ClaudeUsage;
  codex: CodexUsage;
  claudeQuota: ClaudeQuota;
  models: string[];
}
