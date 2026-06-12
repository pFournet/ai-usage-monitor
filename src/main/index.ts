import { app, BrowserWindow, ipcMain } from "electron";
import path from "node:path";
import { checkClaudeQuota, emptyClaudeQuota } from "./anthropic";
import { readClaudeToday } from "./claude";
import { readCodexToday } from "./codex";
import { expandHome, SettingsStore } from "./settings";
import { UsageTray } from "./tray";
import type { AppSettings, ClaudeQuota, UsageSnapshot } from "./types";

let settingsStore: SettingsStore;
let tray: UsageTray;
let settingsWindow: BrowserWindow | null = null;
let currentQuota: ClaudeQuota = emptyClaudeQuota();
let refreshTimer: NodeJS.Timeout | null = null;
let quotaTimer: NodeJS.Timeout | null = null;

void app.whenReady().then(async () => {
  app.setName("AI Usage Monitor");
  settingsStore = new SettingsStore();
  registerIpc();
  tray = new UsageTray(
    () => settingsStore.get(),
    openSettingsWindow,
    refresh,
    () => app.quit()
  );
  await refreshQuota();
  await refresh();
  scheduleTimers(settingsStore.get());
});

app.on("window-all-closed", () => {
  // Keep the tray app alive when the settings window is closed.
});

function registerIpc(): void {
  ipcMain.handle("settings:get", () => settingsStore.get());
  ipcMain.handle("settings:update", async (_event, patch: Partial<AppSettings>) => {
    const settings = settingsStore.update(patch);
    scheduleTimers(settings);
    await refresh();
    return settings;
  });
  ipcMain.handle("usage:get", async () => snapshot());
  ipcMain.handle("usage:refresh", async () => {
    await refreshQuota();
    await refresh();
    return snapshot();
  });
}

function openSettingsWindow(): void {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.show();
    settingsWindow.focus();
    return;
  }
  settingsWindow = new BrowserWindow({
    width: 640,
    height: 560,
    title: "AI Usage Monitor Settings",
    resizable: false,
    minimizable: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js")
    }
  });
  settingsWindow.loadFile(path.join(__dirname, "../renderer/settings.html")).catch(() => undefined);
  settingsWindow.on("closed", () => {
    settingsWindow = null;
  });
}

async function refresh(): Promise<void> {
  const usage = snapshot();
  tray.update(usage);
  settingsWindow?.webContents.send("usage:update", serializableSnapshot(usage));
}

async function refreshQuota(): Promise<void> {
  currentQuota = await checkClaudeQuota();
}

function snapshot(): UsageSnapshot {
  const settings = settingsStore.get();
  const claude = readClaudeToday(expandHome(settings.claudeDir));
  const codex = readCodexToday(expandHome(settings.codexDir));
  return {
    claude,
    codex,
    claudeQuota: currentQuota,
    models: cleanModels([...claude.models, ...codex.models])
  };
}

function scheduleTimers(settings: AppSettings): void {
  if (refreshTimer) clearInterval(refreshTimer);
  if (quotaTimer) clearInterval(quotaTimer);
  refreshTimer = setInterval(() => void refresh(), settings.refreshSeconds * 1000);
  quotaTimer = setInterval(() => {
    void refreshQuota().then(refresh);
  }, 120_000);
}

function cleanModels(models: string[]): string[] {
  return [...new Set(models)]
    .sort()
    .map((model) => model
      .replace(/^claude-/, "")
      .replace(/^openai\//, "")
      .split("-2025")[0]
      .split("-2026")[0]);
}

function serializableSnapshot(value: UsageSnapshot): unknown {
  return {
    ...value,
    claude: { ...value.claude, models: [...value.claude.models] },
    codex: { ...value.codex, models: [...value.codex.models] }
  };
}
