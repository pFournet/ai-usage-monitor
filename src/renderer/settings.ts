type Settings = {
  displayMode: "both" | "claude" | "codex";
  tokenMode: "consumed" | "includeCached" | "showCached";
  quotaDisplay: "both" | "5h" | "7d";
  claudeDir: string;
  codexDir: string;
  refreshSeconds: number;
};

export {};

declare global {
  interface Window {
    aiUsageMonitor: {
      getSettings(): Promise<Settings>;
      updateSettings(patch: Partial<Settings>): Promise<Settings>;
      getUsage(): Promise<unknown>;
      refreshUsage(): Promise<unknown>;
      onUsageUpdate(callback: (snapshot: unknown) => void): () => void;
    };
  }
}

const fields = {
  displayMode: document.querySelector<HTMLSelectElement>("#displayMode"),
  tokenMode: document.querySelector<HTMLSelectElement>("#tokenMode"),
  quotaDisplay: document.querySelector<HTMLSelectElement>("#quotaDisplay"),
  claudeDir: document.querySelector<HTMLInputElement>("#claudeDir"),
  codexDir: document.querySelector<HTMLInputElement>("#codexDir"),
  refreshSeconds: document.querySelector<HTMLInputElement>("#refreshSeconds"),
  refresh: document.querySelector<HTMLButtonElement>("#refresh"),
  usage: document.querySelector<HTMLPreElement>("#usage")
};

void boot();

async function boot(): Promise<void> {
  const settings = await window.aiUsageMonitor.getSettings();
  renderSettings(settings);
  await renderUsage(await window.aiUsageMonitor.getUsage());
  window.aiUsageMonitor.onUsageUpdate((snapshot: unknown) => void renderUsage(snapshot));
  for (const [key, field] of Object.entries(fields)) {
    if (!field || key === "refresh" || key === "usage") continue;
    field.addEventListener("change", () => void saveSettings());
  }
  fields.refresh?.addEventListener("click", async () => {
    await renderUsage(await window.aiUsageMonitor.refreshUsage());
  });
}

function renderSettings(settings: Settings): void {
  if (fields.displayMode) fields.displayMode.value = settings.displayMode;
  if (fields.tokenMode) fields.tokenMode.value = settings.tokenMode;
  if (fields.quotaDisplay) fields.quotaDisplay.value = settings.quotaDisplay;
  if (fields.claudeDir) fields.claudeDir.value = settings.claudeDir;
  if (fields.codexDir) fields.codexDir.value = settings.codexDir;
  if (fields.refreshSeconds) fields.refreshSeconds.value = String(settings.refreshSeconds);
}

async function saveSettings(): Promise<void> {
  const settings = await window.aiUsageMonitor.updateSettings({
    displayMode: fields.displayMode?.value as Settings["displayMode"],
    tokenMode: fields.tokenMode?.value as Settings["tokenMode"],
    quotaDisplay: fields.quotaDisplay?.value as Settings["quotaDisplay"],
    claudeDir: fields.claudeDir?.value || "~/.claude",
    codexDir: fields.codexDir?.value || "~/.codex",
    refreshSeconds: Number(fields.refreshSeconds?.value || 30)
  });
  renderSettings(settings);
}

async function renderUsage(snapshot: unknown): Promise<void> {
  if (!fields.usage) return;
  fields.usage.textContent = JSON.stringify(snapshot, null, 2);
}
