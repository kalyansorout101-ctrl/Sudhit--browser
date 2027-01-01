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
  chat: input => ipcRenderer.invoke("runtime:chat", input),
  runOpenClawAgent: input => ipcRenderer.invoke("runtime:run-openclaw-agent", input),
  stopOpenClawAgent: () => ipcRenderer.invoke("runtime:stop-openclaw-agent"),
  omniProviders: () => ipcRenderer.invoke("runtime:omni-providers-list"),
  addOmniProvider: input => ipcRenderer.invoke("runtime:omni-provider-add", input),
  omniProviderModels: providerId => ipcRenderer.invoke("runtime:omni-provider-models", providerId),
  omniGroups: () => ipcRenderer.invoke("runtime:omni-groups-list"),
  omniModels: () => ipcRenderer.invoke("runtime:omni-models-list"),
  addOmniModel: input => ipcRenderer.invoke("runtime:omni-model-add", input),
  addOmniGroup: input => ipcRenderer.invoke("runtime:omni-group-add", input),
  addOmniModelToGroup: input => ipcRenderer.invoke("runtime:omni-group-model-add", input),
  testOmniModel: modelId => ipcRenderer.invoke("runtime:omni-model-test", modelId)
}));
