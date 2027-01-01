"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { BackendManager } = require("../src/backend-manager");

function makeManager() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sudhit-runtime-test-"));
  const manager = new BackendManager({
    userDataPath: root,
    resourcesPath: path.join(root, "resources"),
    appPath: path.join(root, "app"),
    isPackaged: false
  });
  return { manager, root };
}

test("runtime manager defaults to browser mode and automatic fallback", async t => {
  const { manager, root } = makeManager();
  t.after(async () => {
    await manager.shutdown();
    fs.rmSync(root, { recursive: true, force: true });
  });

  assert.deepEqual(manager.getPreferences(), {
    primaryBackend: "browser",
    autoFallback: true,
    model: "",
    airllmModel: ""
  });
});

test("runtime preferences persist validated user selections", async t => {
  const { manager, root } = makeManager();
  t.after(async () => {
    await manager.shutdown();
    fs.rmSync(root, { recursive: true, force: true });
  });

  const saved = manager.updatePreferences({
    primaryBackend: "omnirouter",
    autoFallback: false,
    model: "my-code-model",
    airllmModel: "org/local-model",
    ports: { openclaw: 1 }
  });
  assert.equal(saved.primaryBackend, "omnirouter");
  assert.equal(saved.autoFallback, false);
  assert.equal(saved.model, "my-code-model");
  assert.equal(saved.airllmModel, "org/local-model");

  const reloaded = new BackendManager({
    userDataPath: root,
    resourcesPath: path.join(root, "resources"),
    appPath: path.join(root, "app"),
    isPackaged: false
  });
  assert.deepEqual(reloaded.getPreferences(), saved);
  assert.equal(reloaded.port("openclaw"), 18789);
  await reloaded.shutdown();
});

test("runtime paths resolve from application resources when packaged", async t => {
  const { manager, root } = makeManager();
  t.after(async () => {
    await manager.shutdown();
    fs.rmSync(root, { recursive: true, force: true });
  });

  const packaged = new BackendManager({
    userDataPath: root,
    resourcesPath: path.join(root, "resources"),
    appPath: path.join(root, "app"),
    isPackaged: true
  });
  assert.equal(
    packaged.runtimeFile(path.join("runtime", "airllm", "server.py")),
    path.join(root, "resources", "runtime", "airllm", "server.py")
  );
  await packaged.shutdown();
});

test("OpenClaw gateway token is stable within one manager instance", async t => {
  const { manager, root } = makeManager();
  t.after(async () => {
    await manager.shutdown();
    fs.rmSync(root, { recursive: true, force: true });
  });

  const first = await manager.getOpenClawToken();
  const second = await manager.getOpenClawToken();
  assert.equal(first, second);
  assert.match(first, /^[a-f0-9]{64}$/);
});

test("OmniRouter request routes reject absolute URLs and traversal", async t => {
  const { manager, root } = makeManager();
  t.after(async () => {
    await manager.shutdown();
    fs.rmSync(root, { recursive: true, force: true });
  });

  await assert.rejects(manager.omniRequest("https://example.com/api/providers"), /Unsupported OmniRouter route/);
  await assert.rejects(manager.omniRequest("/api/../secret"), /Invalid OmniRouter route/);
});
