import { app } from "electron";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AppSettings } from "./types";

const DEFAULT_REFRESH_SECONDS = 30;

export function expandHome(value: string): string {
  if (value === "~") return os.homedir();
  if (value.startsWith("~/")) return path.join(os.homedir(), value.slice(2));
  return value;
}

export function compactHome(value: string): string {
  const home = os.homedir();
  if (value === home) return "~";
  if (value.startsWith(`${home}/`)) return `~/${value.slice(home.length + 1)}`;
  return value;
}

export function defaultSettings(): AppSettings {
  return {
    displayMode: "both",
    tokenMode: "showCached",
    quotaDisplay: "both",
    claudeDir: "~/.claude",
    codexDir: "~/.codex",
    refreshSeconds: DEFAULT_REFRESH_SECONDS
  };
}

export class SettingsStore {
  private readonly filePath: string;
  private value: AppSettings;

  constructor() {
    this.filePath = path.join(app.getPath("userData"), "config.json");
    this.value = this.read();
  }

  get path(): string {
    return this.filePath;
  }

  get(): AppSettings {
    return { ...this.value };
  }

  update(next: Partial<AppSettings>): AppSettings {
    this.value = normalizeSettings({ ...this.value, ...next });
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.writeFileSync(this.filePath, `${JSON.stringify(this.value, null, 2)}\n`);
    return this.get();
  }

  private read(): AppSettings {
    try {
      const raw = fs.readFileSync(this.filePath, "utf8");
      return normalizeSettings({ ...defaultSettings(), ...JSON.parse(raw) });
    } catch {
      return defaultSettings();
    }
  }
}

function normalizeSettings(settings: AppSettings): AppSettings {
  return {
    ...settings,
    refreshSeconds: Math.max(10, Math.min(600, Math.trunc(settings.refreshSeconds || DEFAULT_REFRESH_SECONDS)))
  };
}
