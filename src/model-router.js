"use strict";
const DEFAULTS = Object.freeze({
  mode: "manual",
  selected: "omnirouter",
  fallbackEnabled: true,
  omniBaseUrl: "http://127.0.0.1:9090/v1",
  omniModel: "default",
  airBaseUrl: "http://127.0.0.1:8091/v1",
  airModel: "local",
  timeoutMs: 180000
});
const latencyMs = new Map();
function localBaseUrl(value, label) {
  let url;
  try { url = new URL(value); } catch { throw new Error(label + " URL is invalid."); }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "http:" || !["127.0.0.1", "localhost", "::1"].includes(host)) {
    throw new Error(label + " must use a local HTTP address (127.0.0.1 / localhost).");
  }
  return url.toString().replace(/\/+$/, "");
}
function validateSettings(input = {}) {
  const s = { ...DEFAULTS, ...input };
  if (!["manual", "fastest"].includes(s.mode)) throw new Error("Unknown routing mode.");
  if (!["omnirouter", "airllm"].includes(s.selected)) throw new Error("Unknown model selection.");
  s.omniBaseUrl = localBaseUrl(s.omniBaseUrl, "OmniRouter");
  s.airBaseUrl = localBaseUrl(s.airBaseUrl, "AirLLM");
  for (const key of ["omniModel", "airModel"]) {
    if (typeof s[key] !== "string" || !s[key].trim() || s[key].length > 160) throw new Error("Model name is required.");
    s[key] = s[key].trim();
  }
  s.fallbackEnabled = Boolean(s.fallbackEnabled);
  s.timeoutMs = Math.max(10000, Math.min(240000, Number(s.timeoutMs) || DEFAULTS.timeoutMs));
  return s;
}
async function requestModel(baseUrl, model, messages, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = Date.now();
  try {
    const response = await fetch(baseUrl + "/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model, messages, stream: false, max_tokens: 768 }),
      signal: controller.signal
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error?.message || data.detail || ("HTTP " + response.status));
    const text = data.choices?.[0]?.message?.content;
    if (typeof text !== "string" || !text.trim()) throw new Error("The model returned an empty response.");
    return { ok: true, text, model: data.model || model, elapsedMs: Date.now() - started };
  } finally { clearTimeout(timer); }
}
async function chat(settingsInput, messages) {
  const settings = validateSettings(settingsInput);
  if (!Array.isArray(messages) || !messages.length || messages.length > 30) throw new Error("Provide 1–30 messages.");
  const clean = messages.map(m => {
    if (!m || !["system", "user", "assistant"].includes(m.role) || typeof m.content !== "string" || m.content.length > 30000) throw new Error("Invalid message.");
    return { role: m.role, content: m.content };
  });
  const other = settings.selected === "omnirouter" ? "airllm" : "omnirouter";
  const first = settings.mode === "fastest" && latencyMs.has(other) && latencyMs.has(settings.selected)
    ? (latencyMs.get(other) < latencyMs.get(settings.selected) ? other : settings.selected)
    : settings.selected;
  const second = first === "omnirouter" ? "airllm" : "omnirouter";
  const targets = [first];
  if (settings.fallbackEnabled) targets.push(second);
  const failures = [];
  for (const target of targets) {
    try {
      const result = target === "omnirouter"
        ? await requestModel(settings.omniBaseUrl, settings.omniModel, clean, settings.timeoutMs)
        : await requestModel(settings.airBaseUrl, settings.airModel, clean, settings.timeoutMs);
      latencyMs.set(target, result.elapsedMs);
      return { ...result, provider: target, fallbackUsed: target !== first, preferredBySpeed: settings.mode === "fastest" };
    } catch (error) { failures.push(target + ": " + error.message); }
  }
  throw new Error("No model responded. " + failures.join(" | "));
}
module.exports = { DEFAULTS, validateSettings, chat, localBaseUrl };
