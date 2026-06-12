#!/usr/bin/env node

const { spawn } = require("node:child_process");
const path = require("node:path");

const electron = require("electron");
const appRoot = path.resolve(__dirname, "..");
const child = spawn(electron, [appRoot], {
  detached: false,
  stdio: "inherit"
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
