"use strict";
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("sudhitRuntime", Object.freeze({
  status: () => ipcRenderer.invoke("runtime:status"),
  preferences: () => ipcRenderer.invoke("runtime:preferences"),
  savePreferences: preferences => ipcRenderer.invoke("runtime:save-preferences", preferences),
  start: engine => ipcRenderer.invoke("runtime:start", engine),
  stop: engine => ipcRenderer.invoke("runtime:stop", engine),
  setup: options => ipcRenderer.invoke("runtime:setup", options),
  models: engine => ipcRenderer.invoke("runtime:models", engine),
  chat: input => ipcRenderer.invoke("runtime:chat", input)
}));
