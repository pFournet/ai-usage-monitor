import { execFile } from "node:child_process";
import type { IncomingHttpHeaders } from "node:http";
import https from "node:https";
import os from "node:os";
import { promisify } from "node:util";
import type { ClaudeQuota } from "./types";

const execFileAsync = promisify(execFile);
const KEYCHAIN_SERVICE = "Claude Code-credentials";
const OAUTH_BETA = "oauth-2025-04-20";

export function emptyClaudeQuota(): ClaudeQuota {
  return {
    h5Util: null,
    d7Util: null,
    h5Reset: null,
    d7Reset: null,
    status: null,
    error: null,
    lastCheck: null
  };
}

export async function checkClaudeQuota(): Promise<ClaudeQuota> {
  const quota = emptyClaudeQuota();
  const auth = await authHeaders();
  if (!auth) {
    quota.error = "No auth";
    return quota;
  }
  try {
    const headers = await requestQuotaHeaders(auth);
    quota.h5Util = headerNumber(headers, "anthropic-ratelimit-unified-5h-utilization");
    quota.h5Reset = headerNumber(headers, "anthropic-ratelimit-unified-5h-reset");
    quota.d7Util = headerNumber(headers, "anthropic-ratelimit-unified-7d-utilization");
    quota.d7Reset = headerNumber(headers, "anthropic-ratelimit-unified-7d-reset");
    quota.status = headerString(headers, "anthropic-ratelimit-unified-status");
    quota.lastCheck = Date.now();
  } catch (error) {
    quota.error = error instanceof Error ? error.message.slice(0, 80) : "Quota check failed";
  }
  return quota;
}

async function authHeaders(): Promise<Record<string, string> | null> {
  const oauthToken = await oauthTokenFromKeychain();
  if (oauthToken) {
    return {
      Authorization: `Bearer ${oauthToken}`,
      "anthropic-version": "2023-06-01",
      "anthropic-beta": OAUTH_BETA,
      "content-type": "application/json"
    };
  }
  if (process.env.ANTHROPIC_API_KEY) {
    return {
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json"
    };
  }
  return null;
}

async function oauthTokenFromKeychain(): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync("security", [
      "find-generic-password",
      "-a",
      process.env.USER || os.userInfo().username || "claude-code-user",
      "-w",
      "-s",
      KEYCHAIN_SERVICE
    ], { timeout: 5000 });
    const parsed = JSON.parse(stdout.trim()) as Record<string, unknown>;
    const nested = objectValue(parsed.claudeAiOauth);
    return stringValue(nested.accessToken) ?? stringValue(parsed.accessToken);
  } catch {
    return null;
  }
}

async function requestQuotaHeaders(headers: Record<string, string>): Promise<IncomingHttpHeaders> {
  const body = JSON.stringify({
    model: "claude-haiku-4-5-20251001",
    max_tokens: 1,
    messages: [{ role: "user", content: "q" }]
  });
  return new Promise((resolve, reject) => {
    const request = https.request({
      method: "POST",
      hostname: "api.anthropic.com",
      path: "/v1/messages",
      headers: {
        ...headers,
        "content-length": Buffer.byteLength(body)
      },
      timeout: 15000
    }, (response) => {
      response.resume();
      response.on("end", () => resolve(response.headers));
    });
    request.on("timeout", () => {
      request.destroy(new Error("Quota request timed out"));
    });
    request.on("error", reject);
    request.write(body);
    request.end();
  });
}

function headerNumber(headers: IncomingHttpHeaders, name: string): number | null {
  const value = headers[name];
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function headerString(headers: IncomingHttpHeaders, name: string): string | null {
  const value = headers[name];
  const raw = Array.isArray(value) ? value[0] : value;
  return raw || null;
}

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function stringValue(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}
