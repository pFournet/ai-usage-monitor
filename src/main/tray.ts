import { Menu, nativeImage, shell, Tray } from "electron";
import type { MenuItemConstructorOptions } from "electron";
import { codexConsumedTokens } from "./codex";
import { formatCost, formatMTokens, formatPercent, formatTokens, quotaBar, quotaBarPercent, resetIn } from "./format";
import type { AppSettings, UsageSnapshot } from "./types";

const CLAUDE_ICON = "✳";
const CODEX_ICON = "➤";
const TRAY_ICON_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 18 18">
  <path fill="black" d="M9 1.6 10.9 6.9 16.4 9 10.9 11.1 9 16.4 7.1 11.1 1.6 9 7.1 6.9z"/>
</svg>
`)}`;

export class UsageTray {
  private readonly tray: Tray;

  constructor(
    private readonly getSettings: () => AppSettings,
    private readonly openSettings: () => void,
    private readonly refreshNow: () => Promise<void>,
    private readonly quit: () => void
  ) {
    const image = nativeImage.createFromDataURL(TRAY_ICON_SVG);
    image.setTemplateImage(true);
    this.tray = new Tray(image);
    this.tray.setToolTip("AI Usage Monitor");
  }

  update(snapshot: UsageSnapshot): void {
    const settings = this.getSettings();
    this.tray.setTitle(titleFor(snapshot, settings));
    this.tray.setContextMenu(menuFor(snapshot, settings, {
      openSettings: this.openSettings,
      refreshNow: this.refreshNow,
      quit: this.quit
    }));
  }
}

function titleFor(snapshot: UsageSnapshot, settings: AppSettings): string {
  const claudeTotal = snapshot.claude.input + snapshot.claude.output;
  const codexTotal = codexConsumedTokens(snapshot.codex, settings.tokenMode === "includeCached");
  const parts: string[] = [];
  if (settings.displayMode === "both" || settings.displayMode === "claude") {
    parts.push(`${CLAUDE_ICON} ${formatPercent(snapshot.claudeQuota.h5Util, 100)} ${formatMTokens(claudeTotal)}`);
  }
  if (settings.displayMode === "both" || settings.displayMode === "codex") {
    parts.push(`${CODEX_ICON} ${formatPercent(snapshot.codex.primaryPercent)} ${formatMTokens(codexTotal)}`);
  }
  return parts.length > 0 ? parts.join(" · ") : "AI Usage";
}

function menuFor(
  snapshot: UsageSnapshot,
  settings: AppSettings,
  actions: { openSettings: () => void; refreshNow: () => Promise<void>; quit: () => void }
): Menu {
  const template: MenuItemConstructorOptions[] = [
    { label: "Today", enabled: false },
    ...todayItems(snapshot, settings),
    { type: "separator" },
    { label: "Claude Code", enabled: false },
    ...quotaItems(snapshot, settings),
    { type: "separator" },
    { label: "Codex", enabled: false },
    ...codexLimitItems(snapshot, settings),
    { type: "separator" },
    { label: modelsLabel(snapshot), enabled: false },
    { type: "separator" },
    { label: "Settings...", click: actions.openSettings },
    { label: "Refresh", click: () => void actions.refreshNow() },
    { label: "Open ~/.claude", click: () => void shell.openPath(settings.claudeDir.replace(/^~(?=\/|$)/, process.env.HOME || "")) },
    { label: "Open ~/.codex", click: () => void shell.openPath(settings.codexDir.replace(/^~(?=\/|$)/, process.env.HOME || "")) },
    { type: "separator" },
    { label: "Quit", click: actions.quit }
  ];
  return Menu.buildFromTemplate(template);
}

function todayItems(snapshot: UsageSnapshot, settings: AppSettings): MenuItemConstructorOptions[] {
  const claudeTotal = snapshot.claude.input + snapshot.claude.output;
  const includeCached = settings.tokenMode === "includeCached";
  const codexTotal = codexConsumedTokens(snapshot.codex, includeCached);
  const codexInput = includeCached ? snapshot.codex.input : Math.max(snapshot.codex.input - snapshot.codex.cachedInput, 0);
  const items: MenuItemConstructorOptions[] = [];
  if (settings.displayMode === "both" || settings.displayMode === "claude") {
    items.push({
      label: `${CLAUDE_ICON} Claude: ${formatTokens(claudeTotal)} (${formatTokens(snapshot.claude.input)} in / ${formatTokens(snapshot.claude.output)} out) · ${formatCost(snapshot.claude.cost)}`,
      enabled: false
    });
  }
  if (settings.displayMode === "both" || settings.displayMode === "codex") {
    const cached = settings.tokenMode === "showCached" ? ` / ${formatTokens(snapshot.codex.cachedInput)} cached` : "";
    items.push({
      label: `${CODEX_ICON} Codex: ${formatTokens(codexTotal)} (${formatTokens(codexInput)} in / ${formatTokens(snapshot.codex.output)} out${cached})`,
      enabled: false
    });
  }
  items.push(
    { label: `${snapshot.claude.sessions + snapshot.codex.sessions} sessions (${snapshot.claude.sessions} Claude / ${snapshot.codex.sessions} Codex)`, enabled: false },
    { label: `${snapshot.claude.turns + snapshot.codex.turns} turns (${snapshot.claude.turns} Claude / ${snapshot.codex.turns} Codex)`, enabled: false },
    { label: `${snapshot.claude.tools + snapshot.codex.tools} tool calls (${snapshot.claude.tools} Claude / ${snapshot.codex.tools} Codex)`, enabled: false }
  );
  return items;
}

function quotaItems(snapshot: UsageSnapshot, settings: AppSettings): MenuItemConstructorOptions[] {
  const items: MenuItemConstructorOptions[] = [];
  if (settings.quotaDisplay === "both" || settings.quotaDisplay === "5h") {
    items.push({ label: `5h: ${quotaBar(snapshot.claudeQuota.h5Util)}`, enabled: false });
  }
  if (settings.quotaDisplay === "both" || settings.quotaDisplay === "7d") {
    items.push({ label: `7d: ${quotaBar(snapshot.claudeQuota.d7Util)}`, enabled: false });
  }
  const resets = [
    snapshot.claudeQuota.h5Reset ? `5h→${resetIn(snapshot.claudeQuota.h5Reset)}` : null,
    snapshot.claudeQuota.d7Reset ? `7d→${resetIn(snapshot.claudeQuota.d7Reset)}` : null
  ].filter(Boolean);
  items.push({ label: `Reset: ${resets.join(" · ") || "--"}`, enabled: false });
  if (snapshot.claudeQuota.error) items.push({ label: `Status: ${snapshot.claudeQuota.error}`, enabled: false });
  else if (snapshot.claudeQuota.status) items.push({ label: `Status: ${snapshot.claudeQuota.status}`, enabled: false });
  return items;
}

function codexLimitItems(snapshot: UsageSnapshot, settings: AppSettings): MenuItemConstructorOptions[] {
  const items: MenuItemConstructorOptions[] = [];
  if (settings.quotaDisplay === "both" || settings.quotaDisplay === "5h") {
    items.push({ label: `5h: ${quotaBarPercent(snapshot.codex.primaryPercent)}`, enabled: false });
  }
  if (settings.quotaDisplay === "both" || settings.quotaDisplay === "7d") {
    items.push({ label: `7d: ${quotaBarPercent(snapshot.codex.secondaryPercent)}`, enabled: false });
  }
  const resets = [
    snapshot.codex.resetPrimary ? `5h→${resetIn(snapshot.codex.resetPrimary)}` : null,
    snapshot.codex.resetSecondary ? `7d→${resetIn(snapshot.codex.resetSecondary)}` : null
  ].filter(Boolean);
  items.push({ label: `Reset: ${resets.join(" · ") || "--"}`, enabled: false });
  if (snapshot.codex.plan) items.push({ label: `Plan: ${snapshot.codex.plan}`, enabled: false });
  return items;
}

function modelsLabel(snapshot: UsageSnapshot): string {
  return snapshot.models.length > 0 ? `Models: ${snapshot.models.join(", ")}` : "Models: no calls today";
}
