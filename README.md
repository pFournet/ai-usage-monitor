# AI Usage Monitor

macOS menubar app for local AI assistant usage, quota, and token consumption.

The app reads:

- Claude Code usage from `~/.claude`
- Codex usage from `~/.codex/sessions`
- Claude Code quota from your Claude Code OAuth login in Keychain, or `ANTHROPIC_API_KEY`

## Install

```bash
git clone <repo-url>
cd ai-usage-monitor
npm install
```

## Run In Foreground

```bash
npm run dev
```

## Launch At Login

```bash
npm run setup
```

`setup` builds the app, installs a runnable copy here, and starts it with launchd:

```text
~/Library/Application Support/AI Usage Monitor
```

Stop the app and remove launch at login:

```bash
npm run stop
```

## Settings

Open the tray menu and choose `Settings...`.

Available settings:

- Menu bar display: Claude only, Codex only, or both.
- Token display: consumed only, include cached input, or show cached separately.
- Quota windows: 5h only, 7d only, or both.
- Claude and Codex data directories.
- Refresh interval.

## Logs

Launch-at-login logs are written to:

```text
/tmp/ai-usage-monitor.log
/tmp/ai-usage-monitor.err
```

## Notes

- The menubar title shows per-tool usage, not merged usage.
- The dropdown starts with Today usage, with Claude and Codex consumption shown separately.
- Codex displayed consumption excludes cached input tokens by default; cached input can be shown separately in the settings.
