export function formatTokens(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(value);
}

export function formatMTokens(value: number): string {
  return `${(value / 1_000_000).toFixed(1)}M`;
}

export function formatCost(value: number): string {
  return value > 0.5 ? `$${value.toFixed(2)}` : `$${value.toFixed(4)}`;
}

export function formatPercent(value: number | null, scale = 1): string {
  if (value === null) return "--%";
  return `${Math.trunc(value * scale)}%`;
}

export function quotaBar(util: number | null, width = 16): string {
  if (util === null) return "--";
  const normalized = Math.max(0, Math.min(util, 1));
  const pct = Math.min(100, Math.trunc(normalized * 100));
  const filled = Math.trunc(width * normalized);
  const bar = `${"█".repeat(filled)}${"░".repeat(width - filled)}`;
  const icon = pct >= 90 ? "🔴" : pct >= 70 ? "🟠" : pct >= 50 ? "🟡" : "🟢";
  return `${icon} ${bar} ${pct}%`;
}

export function quotaBarPercent(percent: number | null, width = 16): string {
  if (percent === null) return "--";
  return quotaBar(Math.max(0, Math.min(percent, 100)) / 100, width);
}

export function resetIn(epochSeconds: number | null): string {
  if (!epochSeconds) return "?";
  const seconds = epochSeconds - Date.now() / 1000;
  if (seconds <= 0) return "now";
  const hours = Math.trunc(seconds / 3600);
  const minutes = Math.trunc((seconds % 3600) / 60);
  return hours > 0 ? `${hours}h${minutes.toString().padStart(2, "0")}m` : `${minutes}m`;
}
