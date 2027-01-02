"use strict";
const ALLOWED_HOSTS = new Set(["127.0.0.1", "localhost", "::1"]);
function validateBridgeUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error("Desktop bridge URL is invalid."); }
  if (url.protocol !== "http:" || !ALLOWED_HOSTS.has(url.hostname.toLowerCase())) {
    throw new Error("Desktop bridge must be a local loopback HTTP service.");
  }
  return url.toString().replace(/\/+$/, "");
}
class DesktopBridge {
  constructor() { this.baseUrl = "http://127.0.0.1:8765"; this.token = ""; this.enabled = false; this.stopped = true; }
  configure({ baseUrl, token }) {
    this.baseUrl = validateBridgeUrl(baseUrl || this.baseUrl);
    if (typeof token !== "string" || token.length < 24 || token.length > 256) throw new Error("Bridge token must be 24–256 characters.");
    this.token = token; this.enabled = true; this.stopped = true;
    return { configured: true, enabled: true, stopped: true };
  }
  async call(path, options = {}) {
    if (!this.enabled || !this.token) throw new Error("Desktop bridge is not configured.");
    const response = await fetch(this.baseUrl + path, {
      ...options, headers: { "content-type": "application/json", "x-sudhit-token": this.token, ...(options.headers || {}) },
      signal: AbortSignal.timeout(8000)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.detail || ("Desktop bridge HTTP " + response.status));
    return data;
  }
  async status() { return this.call("/health"); }
  async arm(approved) {
    if (approved !== true) throw new Error("Explicit user approval is required.");
    const result = await this.call("/arm", { method: "POST", body: "{}" });
    this.stopped = false; return result;
  }
  async stop() {
    if (!this.enabled) { this.stopped = true; return { stopped: true }; }
    try { const result = await this.call("/stop", { method: "POST", body: "{}" }); this.stopped = true; return result; }
    finally { this.stopped = true; }
  }
  async screen() {
    if (!this.enabled || this.stopped) throw new Error("Desktop control is stopped. Arm it first.");
    return this.call("/screen");
  }
  async action(action) {
    if (!this.enabled || this.stopped) throw new Error("Desktop control is stopped. Arm it first.");
    if (!action || !["click", "type", "key"].includes(action.kind)) throw new Error("Unsupported desktop action.");
    return this.call("/action", { method: "POST", body: JSON.stringify(action) });
  }
}
module.exports = { DesktopBridge, validateBridgeUrl };
