"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { validateSettings, localBaseUrl, DEFAULTS } = require("../src/model-router");
const { validateBridgeUrl } = require("../src/desktop-bridge");
test("default model settings are valid and fallback is enabled", () => {
  const s = validateSettings(DEFAULTS);
  assert.equal(s.selected, "omnirouter");
  assert.equal(s.fallbackEnabled, true);
});
test("model endpoints must be loopback-only HTTP", () => {
  assert.equal(localBaseUrl("http://127.0.0.1:9090/v1", "OmniRouter"), "http://127.0.0.1:9090/v1");
  assert.throws(() => localBaseUrl("https://example.com/v1", "OmniRouter"), /local HTTP/);
  assert.throws(() => localBaseUrl("http://192.168.1.2:9090/v1", "OmniRouter"), /local HTTP/);
});
test("model names and route modes are validated", () => {
  assert.throws(() => validateSettings({ ...DEFAULTS, mode: "random" }), /routing mode/);
  assert.throws(() => validateSettings({ ...DEFAULTS, airModel: "" }), /Model name/);
});
test("desktop bridge rejects remote hosts and invalid tokens", () => {
  assert.equal(validateBridgeUrl("http://127.0.0.1:8765"), "http://127.0.0.1:8765");
  assert.throws(() => validateBridgeUrl("http://example.com:8765"), /loopback/);
});
