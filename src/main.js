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

app.on("before-quit", () => {
  if (backendManager) void backendManager.shutdown();
});
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
