"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { validateGatewayUrl } = require("../src/openclaw-browser");
const { TASKS } = require("../src/dev-manager");

test("OpenClaw browser control accepts loopback HTTP only", () => {
  assert.equal(validateGatewayUrl("http://127.0.0.1:18791"), "http://127.0.0.1:18791");
  assert.throws(() => validateGatewayUrl("https://example.com"), /loopback/);
  assert.throws(() => validateGatewayUrl("http://192.168.1.5:18791"), /loopback/);
});
test("development runner exposes only fixed allowlisted tasks", () => {
  assert.deepEqual(Object.keys(TASKS).sort(), ["git-status", "npm-build", "npm-install", "npm-test"]);
  for (const task of Object.values(TASKS)) {
    assert.equal(typeof task.bin, "string");
    assert.ok(Array.isArray(task.args));
  }
});
