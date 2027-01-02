"use strict";

const LOOPBACK = new Set(["127.0.0.1", "localhost", "::1"]);
function validateGatewayUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error("OpenClaw Gateway URL is invalid."); }
  if (url.protocol !== "http:" || !LOOPBACK.has(url.hostname.toLowerCase())) {
    throw new Error("For safety, OpenClaw browser control must use HTTP on loopback.");
  }
  return url.toString().replace(/\/+$/, "");
}

class OpenClawBrowser {
  constructor() { this.baseUrl = "http://127.0.0.1:18791"; this.token = ""; this.profile = "openclaw"; this.enabled = false; }
  configure({ baseUrl, token, profile }) {
    this.baseUrl = validateGatewayUrl(baseUrl || this.baseUrl);
    if (typeof token !== "string" || token.length > 512) throw new Error("Invalid OpenClaw token.");
    this.token = token;
    this.profile = typeof profile === "string" && /^[a-zA-Z0-9_-]{1,48}$/.test(profile) ? profile : "openclaw";
    this.enabled = true;
    return { configured: true, baseUrl: this.baseUrl, profile: this.profile };
  }
  async request(path, method = "GET", body) {
    if (!this.enabled) throw new Error("Connect to your local OpenClaw Gateway first.");
    const url = new URL(path, this.baseUrl);
    url.searchParams.set("profile", this.profile);
    const headers = {};
    if (this.token) headers.authorization = "Bearer " + this.token;
    if (body !== undefined) headers["content-type"] = "application/json";
    const response = await fetch(url, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(12000)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error?.message || data.message || ("OpenClaw HTTP " + response.status));
    return data;
  }
  status() { return this.request("/"); }
  tabs() { return this.request("/tabs"); }
  open(url) {
    const target = new URL(url);
    if (!["http:", "https:"].includes(target.protocol)) throw new Error("Only HTTP and HTTPS browser URLs are allowed.");
    return this.request("/tabs/open", "POST", { url: target.toString() });
  }
  navigate(url, targetId) {
    const target = new URL(url);
    if (!["http:", "https:"].includes(target.protocol)) throw new Error("Only HTTP and HTTPS browser URLs are allowed.");
    return this.request("/navigate", "POST", { url: target.toString(), ...(targetId ? { targetId } : {}) });
  }
  snapshot(targetId) { return this.request("/snapshot" + (targetId ? "?targetId=" + encodeURIComponent(targetId) : "")); }
  screenshot(targetId) { return this.request("/screenshot", "POST", targetId ? { targetId } : {}); }
}
module.exports = { OpenClawBrowser, validateGatewayUrl };
