import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";

const home = os.homedir();
const repoRoot = path.resolve(new URL("..", import.meta.url).pathname);
const installDir = path.join(home, "Library", "Application Support", "AI Usage Monitor");
const launchAgentsDir = path.join(home, "Library", "LaunchAgents");
const plistPath = path.join(launchAgentsDir, "com.ai-usage-monitor.app.plist");
const logPath = "/tmp/ai-usage-monitor.log";
const errPath = "/tmp/ai-usage-monitor.err";

fs.mkdirSync(installDir, { recursive: true });
fs.mkdirSync(launchAgentsDir, { recursive: true });
copyIntoInstall("package.json");
copyIntoInstall("dist");
copyIntoInstall("src/renderer");
copyIntoInstall("node_modules");

try {
  execFileSync("launchctl", ["unload", plistPath], { stdio: "ignore" });
} catch {
  // The job may not be loaded yet.
}

const electronCli = path.join(installDir, "node_modules", "electron", "cli.js");
const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.ai-usage-monitor.app</string>
  <key>ProgramArguments</key>
  <array>
    <string>${escapeXml(process.execPath)}</string>
    <string>${escapeXml(electronCli)}</string>
    <string>${escapeXml(installDir)}</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <dict>
    <key>SuccessfulExit</key>
    <false/>
  </dict>
  <key>ThrottleInterval</key>
  <integer>10</integer>
  <key>StandardOutPath</key>
  <string>${logPath}</string>
  <key>StandardErrorPath</key>
  <string>${errPath}</string>
</dict>
</plist>
`;

fs.writeFileSync(plistPath, plist);
execFileSync("launchctl", ["load", plistPath], { stdio: "inherit" });
console.log("AI Usage Monitor installed and started.");
console.log(`LaunchAgent: ${plistPath.replace(home, "~")}`);
console.log(`Logs: ${logPath}, ${errPath}`);

function copyIntoInstall(relativePath) {
  const from = path.join(repoRoot, relativePath);
  const to = path.join(installDir, relativePath);
  if (!fs.existsSync(from)) return;
  fs.rmSync(to, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.cpSync(from, to, { recursive: true, verbatimSymlinks: true });
}

function escapeXml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
