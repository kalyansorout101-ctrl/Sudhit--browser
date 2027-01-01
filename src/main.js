"use strict";
const { app, BrowserWindow, shell, ipcMain, safeStorage } = require("electron");
const path = require("node:path");
const { BackendManager } = require("./backend-manager");

let mainWindow = null;
let backendManager = null;

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 900,
    minWidth: 360,
    minHeight: 600,
    title: "SUDHIT Browser",
    backgroundColor: "#10131c",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: true
    }
  });

  mainWindow.loadFile(path.join(__dirname, "index.html"));
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  mainWindow.on("closed", () => { mainWindow = null; });
}

function requireManager() {
  if (!backendManager) throw new Error("Backend manager is not initialized yet.");
  return backendManager;
}

ipcMain.handle("runtime:status", async () => requireManager().status());
ipcMain.handle("runtime:preferences", async () => requireManager().getPreferences());
ipcMain.handle("runtime:save-preferences", async (_event, input) => {
  if (!input || typeof input !== "object") throw new Error("Invalid preferences.");
  return requireManager().updatePreferences(input);
});
ipcMain.handle("runtime:start", async (_event, engine) => {
  if (typeof engine !== "string") throw new Error("Select an engine.");
  return requireManager().start(engine);
});
ipcMain.handle("runtime:stop", async (_event, engine) => {
  if (typeof engine !== "string") throw new Error("Select an engine.");
  return requireManager().stop(engine);
});
ipcMain.handle("runtime:setup", async (_event, input) => {
  return requireManager().runSetup({ installAirLLM: input?.installAirLLM === true });
});
ipcMain.handle("runtime:models", async (_event, engine) => {
  if (!["openclaw", "omnirouter", "airllm"].includes(engine)) throw new Error("Unknown engine.");
  return requireManager().models(engine);
});
ipcMain.handle("runtime:chat", async (_event, input) => {
  if (!input || typeof input !== "object") throw new Error("Invalid AI request.");
  return requireManager().chat({
    prompt: input.prompt,
    backend: input.backend,
    model: input.model,
    autoFallback: input.autoFallback
  });
});
ipcMain.handle("runtime:run-openclaw-agent", async (_event, input) => {
  if (!input || typeof input !== "object") throw new Error("Invalid OpenClaw agent task.");
  return requireManager().runOpenClawAgent({
    prompt: input.prompt,
    model: input.model,
    timeoutSeconds: input.timeoutSeconds
  });
});
ipcMain.handle("runtime:stop-openclaw-agent", async () => requireManager().stopOpenClawAgent());
ipcMain.handle("runtime:start-desktop-node", async () => requireManager().startDesktopNode());
ipcMain.handle("runtime:stop-desktop-node", async () => requireManager().stopDesktopNode());
ipcMain.handle("runtime:pairing-state", async () => requireManager().getOpenClawPairingState());
ipcMain.handle("runtime:approve-device", async (_event, requestId) => requireManager().approveOpenClawDevice(requestId));
ipcMain.handle("runtime:reject-device", async (_event, requestId) => requireManager().rejectOpenClawDevice(requestId));
ipcMain.handle("runtime:approve-node", async (_event, requestId) => requireManager().approveOpenClawNode(requestId));
ipcMain.handle("runtime:reject-node", async (_event, requestId) => requireManager().rejectOpenClawNode(requestId));
ipcMain.handle("runtime:secure-node", async (_event, nodeId) => requireManager().setSafeNodeExecPolicy(nodeId));
ipcMain.handle("runtime:resolve-exec-approval", async (_event, input) => requireManager().resolveOpenClawApproval(input?.id, input?.decision));
ipcMain.handle("runtime:omni-providers-list", async () => requireManager().listOmniProviders());
ipcMain.handle("runtime:omni-provider-add", async (_event, input) => requireManager().addOmniProvider(input));
ipcMain.handle("runtime:omni-provider-models", async (_event, providerId) => requireManager().fetchOmniProviderModels(providerId));
ipcMain.handle("runtime:omni-groups-list", async () => requireManager().listOmniGroups());
ipcMain.handle("runtime:omni-models-list", async () => requireManager().listOmniModels());
ipcMain.handle("runtime:omni-model-add", async (_event, input) => requireManager().addOmniModel(input));
ipcMain.handle("runtime:omni-group-add", async (_event, input) => requireManager().addOmniGroup(input));
ipcMain.handle("runtime:omni-group-model-add", async (_event, input) => requireManager().addOmniModelToGroup(input?.groupId, input?.modelId, input?.weight));
ipcMain.handle("runtime:omni-model-test", async (_event, modelId) => requireManager().testOmniModel(modelId));
ipcMain.handle("runtime:omni-provider-update", async (_event, input) => requireManager().updateOmniProvider(input?.providerId, input));
ipcMain.handle("runtime:omni-provider-delete", async (_event, providerId) => requireManager().deleteOmniProvider(providerId));
ipcMain.handle("runtime:omni-model-update", async (_event, input) => requireManager().updateOmniModel(input?.id, input));
ipcMain.handle("runtime:omni-model-delete", async (_event, modelId) => requireManager().deleteOmniModel(modelId));
ipcMain.handle("runtime:omni-group-update", async (_event, input) => requireManager().updateOmniGroup(input?.groupId, input));
ipcMain.handle("runtime:omni-group-delete", async (_event, groupId) => requireManager().deleteOmniGroup(groupId));
ipcMain.handle("runtime:omni-group-model-weight", async (_event, input) => requireManager().setOmniGroupModelWeight(input?.groupId, input?.modelId, input?.weight));
ipcMain.handle("runtime:omni-group-model-remove", async (_event, input) => requireManager().removeOmniModelFromGroup(input?.groupId, input?.modelId));
ipcMain.handle("runtime:omni-settings-get", async () => requireManager().getOmniSettings());
ipcMain.handle("runtime:omni-settings-update", async (_event, input) => requireManager().updateOmniSettings(input));
ipcMain.handle("runtime:omni-logs", async (_event, input) => requireManager().listOmniLogs(input?.page, input?.pageSize));

app.whenReady().then(() => {
  backendManager = new BackendManager({
    userDataPath: app.getPath("userData"),
    resourcesPath: process.resourcesPath,
    appPath: app.getAppPath(),
    isPackaged: app.isPackaged,
    encryptSecret: value => safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(value) : null,
    decryptSecret: value => safeStorage.decryptString(value)
  });
  createMainWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

let shutdownInProgress = false;
app.on("before-quit", event => {
  if (!backendManager || shutdownInProgress) return;
  event.preventDefault();
  shutdownInProgress = true;
  void backendManager.shutdown().finally(() => app.quit());
});
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
