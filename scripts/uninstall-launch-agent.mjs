import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const home = os.homedir();
const plistPath = path.join(home, "Library", "LaunchAgents", "com.ai-usage-monitor.app.plist");
const installDir = path.join(home, "Library", "Application Support", "AI Usage Monitor");

try {
  execFileSync("launchctl", ["unload", plistPath], { stdio: "ignore" });
} catch {
  // The job may not be loaded.
}

fs.rmSync(plistPath, { force: true });
fs.rmSync(installDir, { recursive: true, force: true });
console.log("AI Usage Monitor stopped and removed from launch at login.");
