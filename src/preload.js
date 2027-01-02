"use strict";
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("sudhitAI", Object.freeze({
  listProviders: () => ipcRenderer.invoke("ai:list-providers"),
  open: (providerId) => ipcRenderer.invoke("ai:open", providerId),
  openAll: () => ipcRenderer.invoke("ai:open-all"),
  send: (providerId, prompt) => ipcRenderer.invoke("ai:send", { id: providerId, prompt }),
  collect: (providerId) => ipcRenderer.invoke("ai:collect", providerId),
  runCouncil: (prompt, providerIds, roles) => ipcRenderer.invoke("ai:run-council", { prompt, ids: providerIds, roles }),
  configureModel: (settings) => ipcRenderer.invoke("model:configure", settings),
  modelStatus: () => ipcRenderer.invoke("model:status"),
  modelChat: (messages) => ipcRenderer.invoke("model:chat", messages),
  configureDesktop: (config) => ipcRenderer.invoke("desktop:configure", config),
  desktopStatus: () => ipcRenderer.invoke("desktop:status"),
  desktopArm: (approved) => ipcRenderer.invoke("desktop:arm", approved),
  desktopStop: () => ipcRenderer.invoke("desktop:stop"),
  desktopScreen: () => ipcRenderer.invoke("desktop:screen"),
  desktopAction: (action) => ipcRenderer.invoke("desktop:action", action),

  chooseDevProject: () => ipcRenderer.invoke("dev:choose-project"),
  runDevTask: (taskId) => ipcRenderer.invoke("dev:run", taskId),
  configureOpenClaw: (c) => ipcRenderer.invoke("openclaw:configure", c),
  openClawStatus: () => ipcRenderer.invoke("openclaw:status"),
  openClawTabs: () => ipcRenderer.invoke("openclaw:tabs"),
  openClawOpen: (url) => ipcRenderer.invoke("openclaw:open", url),
  openClawSnapshot: () => ipcRenderer.invoke("openclaw:snapshot"),
  onProgress: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, detail) => callback(detail);
    ipcRenderer.on("ai:progress", listener);
    return () => ipcRenderer.removeListener("ai:progress", listener);
  }
}));
