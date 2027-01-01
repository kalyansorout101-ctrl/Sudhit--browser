const address = document.getElementById("address");
const page = document.getElementById("page");
const tabTitle = document.getElementById("tabTitle");
const status = document.getElementById("status");
const tabsBar = document.querySelector(".tabs");
const tabs = [];
let activeId = null;
let nextId = 1;
const AI_SITES = {
  "chatgpt.com": "ChatGPT", "claude.ai": "Claude",
  "grok.com": "Grok", "gemini.google.com": "Gemini"
};
function normalizeInput(value) {
  const text = value.trim();
  if (!text) return "";
  if (/^(https?:\/\/)/i.test(text)) return text;
  if (/^(localhost|127\.0\.0\.1)(:\d+)?([/?#].*)?$/i.test(text)) return "http://" + text;
  if (/^[\w-]+(\.[\w-]+)+(:\d+)?([/?#].*)?$/i.test(text) && !text.includes(" ")) return "https://" + text;
  return "https://www.google.com/search?q=" + encodeURIComponent(text);
}
function getActive() { return tabs.find(tab => tab.id === activeId); }
function setStatus(message) { status.textContent = message; }
function createTab(url = "") {
  const id = nextId++;
  const view = document.createElement("webview");
  view.setAttribute("partition", "persist:sudhit-browser-tab-" + id);
  view.setAttribute("webpreferences", "contextIsolation=yes,nodeIntegration=no,sandbox=yes");
  view.setAttribute("allowpopups", "");
  view.style.display = "none";
  page.appendChild(view);
  const tab = { id, view, url, title: "New tab", button: null };
  const button = document.createElement("div");
  button.className = "tab";
  button.innerHTML = '<i class="tab-dot"></i><span></span><button aria-label="Close tab" title="Close tab" style="margin-left:auto;border:0;background:none;color:inherit;cursor:pointer">×</button>';
  button.querySelector("span").textContent = tab.title;
  button.addEventListener("click", event => {
    if (event.target.tagName === "BUTTON") { event.stopPropagation(); closeTab(id); }
    else activateTab(id);
  });
  tabsBar.insertBefore(button, document.getElementById("homeBtn"));
  tab.button = button;
  tabs.push(tab);
  view.addEventListener("did-navigate", event => updateTabLocation(tab, event.url));
  view.addEventListener("did-navigate-in-page", event => updateTabLocation(tab, event.url));
  view.addEventListener("page-title-updated", event => {
    tab.title = event.title || "New tab";
    button.querySelector("span").textContent = tab.title.slice(0, 24);
    if (activeId === id) tabTitle.textContent = tab.title;
  });
  view.addEventListener("did-fail-load", event => {
    if (event.errorCode !== -3) setStatus("Page could not load: " + event.errorDescription);
  });
  view.addEventListener("new-window", event => createTab(event.url));
  activateTab(id);
  if (url) navigate(url);
  return tab;
}
function updateTabLocation(tab, url) {
  tab.url = url;
  if (activeId === tab.id) address.value = url;
}
function activateTab(id) {
  activeId = id;
  for (const tab of tabs) {
    const active = tab.id === id;
    tab.view.style.display = active && Boolean(tab.url) ? "flex" : "none";
    tab.button.classList.toggle("active", active);
  }
  const tab = getActive();
  if (!tab) return;
  address.value = tab.url || "";
  tabTitle.textContent = tab.title;
  const home = document.getElementById("home");
  if (home) home.style.display = tab.url ? "none" : "flex";
}
function closeTab(id) {
  const index = tabs.findIndex(tab => tab.id === id);
  if (index < 0) return;
  const [tab] = tabs.splice(index, 1);
  tab.view.remove();
  tab.button.remove();
  if (activeId === id) {
    if (tabs.length) activateTab(tabs[Math.max(0, index - 1)].id);
    else createTab();
  }
}
function navigate(value) {
  const url = normalizeInput(value);
  if (!url) return;
  let tab = getActive();
  if (!tab) tab = createTab();
  tab.url = url;
  address.value = url;
  tab.view.loadURL(url);
  setStatus("Opening " + url);
}
document.getElementById("go").addEventListener("click", () => navigate(address.value));
address.addEventListener("keydown", event => { if (event.key === "Enter") navigate(address.value); });
document.getElementById("back").addEventListener("click", () => { const v = getActive()?.view; if (v?.canGoBack()) v.goBack(); });
document.getElementById("forward").addEventListener("click", () => { const v = getActive()?.view; if (v?.canGoForward()) v.goForward(); });
document.getElementById("reload").addEventListener("click", () => getActive()?.view.reload());
document.getElementById("homeBtn").addEventListener("click", () => createTab());
document.querySelectorAll("[data-url]").forEach(button => button.addEventListener("click", () => navigate(button.dataset.url)));
document.getElementById("homeGo").addEventListener("click", () => navigate(document.getElementById("homeAddress").value));
document.getElementById("homeAddress").addEventListener("keydown", event => {
  if (event.key === "Enter") navigate(event.currentTarget.value);
});
async function copyText(text) {
  if (!text.trim()) { setStatus("Nothing to copy yet."); return; }
  try {
    await navigator.clipboard.writeText(text);
    setStatus("Copied to clipboard.");
  } catch {
    setStatus("Clipboard permission was blocked. Select the text and press Ctrl+C.");
  }
}
document.getElementById("copyPrompt").addEventListener("click", () => copyText(document.getElementById("prompt").value));
document.getElementById("copyReply").addEventListener("click", () => copyText(document.getElementById("reply").value));
document.getElementById("clearPrompt").addEventListener("click", () => { document.getElementById("prompt").value = ""; setStatus("Prompt cleared."); });
document.getElementById("clearReply").addEventListener("click", () => { document.getElementById("reply").value = ""; setStatus("Response cleared."); });
document.addEventListener("keydown", event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "l") {
    event.preventDefault(); address.focus(); address.select();
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "t") {
    event.preventDefault(); createTab();
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "w" && tabs.length > 1) {
    event.preventDefault(); closeTab(activeId);
  }
});
createTab();


// Optional local/cloud AI engines. Browser copy/paste remains the default.
const engineSelect = document.getElementById("engineSelect");
const modelName = document.getElementById("modelName");
const autoFallback = document.getElementById("autoFallback");
const engineStatus = document.getElementById("engineStatus");
const footerEngineStatus = document.getElementById("footerEngineStatus");
const startEngineButton = document.getElementById("startEngine");
const refreshEnginesButton = document.getElementById("refreshEngines");
const runEngineButton = document.getElementById("runEngine");

function showEngineMessage(message) {
  engineStatus.textContent = message;
  if (footerEngineStatus) footerEngineStatus.textContent = message.slice(0, 90);
}

async function saveEnginePreferences() {
  if (!window.sudhitRuntime) return;
  const selected = engineSelect.value;
  const model = modelName.value.trim();
  const preferences = {
    primaryBackend: selected,
    autoFallback: autoFallback.checked
  };
  if (selected === "airllm") preferences.airllmModel = model;
  else preferences.model = model;
  await window.sudhitRuntime.savePreferences(preferences);
}

async function refreshEngineStatus() {
  if (!window.sudhitRuntime) {
    showEngineMessage("Runtime bridge unavailable. Start SUDHIT Browser as a desktop app.");
    return;
  }
  try {
    const result = await window.sudhitRuntime.status();
    const names = { openclaw: "OpenClaw", omnirouter: "OmniRouter", airllm: "AirLLM" };
    const lines = Object.entries(result.engines || {}).map(([id, item]) => {
      const state = item.running ? "ONLINE" : item.installed ? "installed · stopped" : "not installed";
      return names[id] + ": " + state;
    });
    showEngineMessage(lines.join("\n") || "No backend status available.");
  } catch (error) {
    showEngineMessage("Status check failed: " + error.message);
  }
}

async function loadEnginePreferences() {
  if (!window.sudhitRuntime) return;
  try {
    const prefs = await window.sudhitRuntime.preferences();
    if (prefs.primaryBackend) engineSelect.value = prefs.primaryBackend;
    modelName.value = prefs.primaryBackend === "airllm" ? (prefs.airllmModel || "") : (prefs.model || "");
    autoFallback.checked = Boolean(prefs.autoFallback);
  } catch (error) {
    showEngineMessage("Could not load engine preferences: " + error.message);
  }
  await refreshEngineStatus();
}

engineSelect.addEventListener("change", async () => {
  if (window.sudhitRuntime) {
    try {
      const prefs = await window.sudhitRuntime.preferences();
      modelName.value = engineSelect.value === "airllm" ? (prefs.airllmModel || "") : (prefs.model || "");
    } catch {}
  }
  await saveEnginePreferences();
  if (engineSelect.value === "browser") {
    showEngineMessage("Browser copy/paste mode is ready. No API keys are needed.");
  } else if (engineSelect.value === "airllm" && !modelName.value.trim()) {
    showEngineMessage("Enter a local AirLLM model ID before starting the local engine.");
  }
});
modelName.addEventListener("change", () => { void saveEnginePreferences(); });
autoFallback.addEventListener("change", () => { void saveEnginePreferences(); });

refreshEnginesButton.addEventListener("click", refreshEngineStatus);

document.getElementById("stopEngine").addEventListener("click", async () => {
  const selected = engineSelect.value;
  if (!["openclaw", "omnirouter", "airllm"].includes(selected)) {
    showEngineMessage("Choose a specific engine to stop.");
    return;
  }
  const button = document.getElementById("stopEngine");
  button.disabled = true;
  try {
    const result = selected === "openclaw"
      ? await window.sudhitRuntime.stopOpenClawAgent()
      : await window.sudhitRuntime.stop(selected);
    showEngineMessage(result.message || "Stop requested.");
    await refreshEngineStatus();
  } catch (error) {
    showEngineMessage("Could not stop engine: " + error.message);
  } finally {
    button.disabled = false;
  }
});

startEngineButton.addEventListener("click", async () => {
  const selected = engineSelect.value;
  if (selected === "browser") {
    showEngineMessage("Browser mode does not need a background engine.");
    return;
  }
  if (!window.sudhitRuntime) return showEngineMessage("Runtime bridge unavailable.");
  startEngineButton.disabled = true;
  try {
    await saveEnginePreferences();
    let targets = [selected];
    if (selected === "auto") {
      targets = ["openclaw", "omnirouter"];
      const prefs = await window.sudhitRuntime.preferences();
      const status = await window.sudhitRuntime.status();
      if (prefs.airllmModel && status.engines?.airllm?.installed) targets.push("airllm");
    }
    const results = await Promise.all(targets.map(async id => {
      try { return { id, ...(await window.sudhitRuntime.start(id)) }; }
      catch (error) { return { id, ok: false, message: error.message }; }
    }));
    showEngineMessage(results.map(x => x.id + ": " + x.message).join("\n"));
    await refreshEngineStatus();
  } finally {
    startEngineButton.disabled = false;
  }
});

runEngineButton.addEventListener("click", async () => {
  const prompt = document.getElementById("prompt").value.trim();
  if (!prompt) {
    showEngineMessage("Enter a prompt first.");
    document.getElementById("prompt").focus();
    return;
  }
  const selected = engineSelect.value;
  if (selected === "browser") {
    await copyText(prompt);
    showEngineMessage("Prompt copied. Paste it into ChatGPT, Claude, Grok or Gemini, then paste the reply below.");
    return;
  }
  if (!window.sudhitRuntime) return showEngineMessage("Runtime bridge unavailable.");
  if (selected === "airllm") {
    try {
      const snapshot = await window.sudhitRuntime.status();
      const local = snapshot.engines?.airllm;
      if (!local?.installed) {
        showEngineMessage("AirLLM is not installed. Use Install backends and choose the optional AirLLM package first.");
        return;
      }
      if (!local.running) {
        showEngineMessage("Start AirLLM first. Its model will load when the first request is sent.");
        return;
      }
      if (local.data && local.data.loaded === false) {
        const proceed = window.confirm(
          "This is the first request to the selected AirLLM model. It may download several GB of model weights and use substantial disk space, memory and GPU/CPU time. The exact requirements depend on the model. Continue?"
        );
        if (!proceed) return;
      }
    } catch (error) {
      showEngineMessage("Could not verify the local AirLLM status: " + error.message);
      return;
    }
  }
  runEngineButton.disabled = true;
  runEngineButton.textContent = "Working…";
  showEngineMessage("Sending the task to " + selected + "…");
  try {
    await saveEnginePreferences();
    const result = await window.sudhitRuntime.chat({
      prompt,
      backend: selected,
      model: modelName.value.trim(),
      autoFallback: autoFallback.checked
    });
    if (result.manual) {
      await copyText(prompt);
      showEngineMessage(result.message + " Prompt copied for manual use.");
    } else if (result.ok) {
      document.getElementById("reply").value = result.text;
      showEngineMessage("Reply from " + result.engine + (result.fallbackUsed ? " (automatic fallback)" : "") + ".");
    } else {
      const details = (result.failures || []).map(x => x.engine + ": " + x.message).join(" · ");
      showEngineMessage(result.message + (details ? "\n" + details : ""));
    }
  } catch (error) {
    showEngineMessage("AI request failed: " + error.message);
  } finally {
    runEngineButton.disabled = false;
    runEngineButton.textContent = "Run prompt with selected engine";
  }
});


document.getElementById("loadModels").addEventListener("click", async () => {
  const engine = engineSelect.value;
  if (!["openclaw", "omnirouter", "airllm"].includes(engine)) {
    showEngineMessage("Choose an API or local engine to load its model list.");
    return;
  }
  const button = document.getElementById("loadModels");
  button.disabled = true;
  try {
    const models = await window.sudhitRuntime.models(engine);
    const list = document.getElementById("modelSuggestions");
    list.replaceChildren();
    for (const item of models) {
      const option = document.createElement("option");
      option.value = item.id || item.name || "";
      option.label = item.owned_by || item.object || "";
      if (option.value) list.appendChild(option);
    }
    showEngineMessage(models.length + " model(s) available from " + engine + ". Select or type a model ID.");
  } catch (error) {
    showEngineMessage("Could not load models: " + error.message);
  } finally {
    button.disabled = false;
  }
});

document.getElementById("installEngines").addEventListener("click", async () => {
  if (!window.sudhitRuntime) return showEngineMessage("Runtime bridge unavailable.");
  const installAirLLM = document.getElementById("installAirLLM").checked;
  const confirmed = window.confirm(
    "Install OpenClaw and OmniRouter into SUDHIT's local application data folder?" +
    (installAirLLM ? "\n\nThis will also install AirLLM and its Python dependencies. Model weights are not downloaded yet." : "\n\nAirLLM will remain optional and can be installed later.") +
    "\n\nThis downloads software and dependencies from their upstream repositories."
  );
  if (!confirmed) return;
  const button = document.getElementById("installEngines");
  button.disabled = true;
  try {
    const result = await window.sudhitRuntime.setup({ installAirLLM });
    showEngineMessage(result.message + (result.logPath ? "\nLog: " + result.logPath : ""));
  } catch (error) {
    showEngineMessage("Setup could not start: " + error.message);
  } finally {
    button.disabled = false;
  }
});

void loadEnginePreferences();

const runOpenClawAgentButton = document.getElementById("runOpenClawAgent");
const stopOpenClawAgentButton = document.getElementById("stopOpenClawAgent");

runOpenClawAgentButton.addEventListener("click", async () => {
  const prompt = document.getElementById("prompt").value.trim();
  if (!prompt) {
    showEngineMessage("Enter an OpenClaw agent task first.");
    document.getElementById("prompt").focus();
    return;
  }
  if (!window.sudhitRuntime) return showEngineMessage("Runtime bridge unavailable.");
  const approved = window.confirm(
    "Run this task through the local OpenClaw agent?\n\nThe agent can use the tools enabled in its configuration, which may include file access, browser interaction and computer control. Shell commands should follow OpenClaw's approval policy. Only continue with a task you understand.\n\nA STOP control is available in this panel."
  );
  if (!approved) return;
  runOpenClawAgentButton.disabled = true;
  runOpenClawAgentButton.textContent = "Agent working…";
  showEngineMessage("OpenClaw agent is working. This may take several minutes.");
  try {
    await saveEnginePreferences();
    const result = await window.sudhitRuntime.runOpenClawAgent({
      prompt,
      model: modelName.value.trim(),
      timeoutSeconds: 300
    });
    if (result.ok) {
      document.getElementById("reply").value = result.text || "OpenClaw completed the run without a text reply.";
      showEngineMessage("OpenClaw agent task completed. Review its actions and result before accepting changes.");
    } else {
      showEngineMessage(result.message + (result.stderr ? "\n" + result.stderr : ""));
    }
  } catch (error) {
    showEngineMessage("OpenClaw agent failed: " + error.message);
  } finally {
    runOpenClawAgentButton.disabled = false;
    runOpenClawAgentButton.textContent = "Run OpenClaw agent task";
  }
});

stopOpenClawAgentButton.addEventListener("click", async () => {
  if (!window.sudhitRuntime) return showEngineMessage("Runtime bridge unavailable.");
  stopOpenClawAgentButton.disabled = true;
  try {
    const result = await window.sudhitRuntime.stopOpenClawAgent();
    showEngineMessage(result.message);
  } catch (error) {
    showEngineMessage("STOP request failed: " + error.message);
  } finally {
    stopOpenClawAgentButton.disabled = false;
  }
});

const omniStatus = document.getElementById("omniStatus");
const omniProviderSelect = document.getElementById("omniProviderSelect");
const omniGroupSelect = document.getElementById("omniGroupSelect");
const omniModelSelect = document.getElementById("omniModelSelect");
const omniModelOptions = document.getElementById("omniModelOptions");

function setOmniStatus(message) {
  omniStatus.textContent = message;
}

function setOptions(select, items, placeholder, valueField, labelFn) {
  const previous = select.value;
  select.replaceChildren();
  const first = document.createElement("option");
  first.value = "";
  first.textContent = placeholder;
  select.appendChild(first);
  for (const item of items) {
    const option = document.createElement("option");
    option.value = String(item[valueField]);
    option.textContent = labelFn(item);
    select.appendChild(option);
  }
  if (items.some(item => String(item[valueField]) === previous)) select.value = previous;
}

let omniProvidersCache = [];
let omniGroupsCache = [];
let omniModelsCache = [];

async function refreshOmniManagement() {
  if (!window.sudhitRuntime) return;
  try {
    const [providers, groups, models] = await Promise.all([
      window.sudhitRuntime.omniProviders(),
      window.sudhitRuntime.omniGroups(),
      window.sudhitRuntime.omniModels()
    ]);
    omniProvidersCache = Array.isArray(providers) ? providers : [];
    omniGroupsCache = Array.isArray(groups) ? groups : [];
    omniModelsCache = Array.isArray(models) ? models : [];
    setOptions(omniProviderSelect, omniProvidersCache, "Select a provider", "id",
      p => p.name + " · " + p.model_count + " model(s)");
    setOptions(omniGroupSelect, omniGroupsCache, "Select a group", "id",
      g => g.name + (g.is_default ? " · default" : ""));
    setOptions(omniModelSelect, omniModelsCache, "Select a configured model", "id",
      m => m.name + " · " + m.model_id);
    setOptions(document.getElementById("omniRoutingModel"), omniModelsCache, "Select routing model", "id",
      m => m.name + " · " + m.model_id);
    setOmniStatus(omniProvidersCache.length + " provider(s), " + omniModelsCache.length + " model(s), " + omniGroupsCache.length + " group(s).");
    await refreshOmniSettings();
  } catch (error) {
    setOmniStatus("OmniRouter setup required: " + error.message);
  }
}

async function refreshOmniSettings() {
  try {
    const settings = await window.sudhitRuntime.omniSettings();
    document.getElementById("omniSmartRouting").checked = Boolean(settings.smart_routing_enabled);
    document.getElementById("omniRoutingModel").value = settings.routing_model_id ? String(settings.routing_model_id) : "";
    document.getElementById("omniContextTurns").value = String(settings.routing_context_turns ?? 3);
    document.getElementById("omniTimeout").value = String(settings.timeout_s ?? 60);
    document.getElementById("omniTimeoutAction").value = settings.timeout_action || "error";
    document.getElementById("omniDisableThreshold").value = String(settings.auto_disable_threshold ?? 3);
    document.getElementById("omniDisableMinutes").value = String(settings.auto_disable_duration_min ?? 120);
    document.getElementById("omniPinConsume").checked = Boolean(settings.pin_model_consume_turn);
  } catch (error) {
    setOmniStatus("Could not load router settings: " + error.message);
  }
}

omniProviderSelect.addEventListener("change", () => {
  const item = omniProvidersCache.find(x => String(x.id) === omniProviderSelect.value);
  if (!item) return;
  document.getElementById("omniProviderName").value = item.name || "";
  document.getElementById("omniProviderUrl").value = item.base_url || "";
  document.getElementById("omniProviderEnabled").checked = Boolean(item.enabled);
  document.getElementById("omniProviderKey").value = "";
});

omniModelSelect.addEventListener("change", () => {
  const item = omniModelsCache.find(x => String(x.id) === omniModelSelect.value);
  if (!item) return;
  document.getElementById("omniModelId").value = item.model_id || "";
  document.getElementById("omniModelName").value = item.name || "";
  document.getElementById("omniModelVision").checked = Boolean(item.has_vision);
  document.getElementById("omniModelEnabled").checked = Boolean(item.enabled);
  document.getElementById("omniProviderSelect").value = String(item.provider_id || "");
});

omniGroupSelect.addEventListener("change", () => {
  const group = omniGroupsCache.find(x => String(x.id) === omniGroupSelect.value);
  const modelId = Number(omniModelSelect.value);
  const membership = group?.models?.find(x => Number(x.model_id) === modelId);
  document.getElementById("omniGroupWeight").value = String(membership?.weight ?? 1);
  if (group) {
    document.getElementById("omniGroupName").value = group.name || "";
    document.getElementById("omniGroupDescription").value = group.description || "";
    document.getElementById("omniGroupPollingOrder").value = group.polling_order || "sequential";
  }
});

document.getElementById("omniAddProvider").addEventListener("click", async () => {
  const name = document.getElementById("omniProviderName").value.trim();
  const baseUrl = document.getElementById("omniProviderUrl").value.trim();
  const apiKeyInput = document.getElementById("omniProviderKey");
  const apiKey = apiKeyInput.value;
  if (!name || !baseUrl || !apiKey) {
    setOmniStatus("Enter provider name, base URL and its API key.");
    return;
  }
  const confirmSave = window.confirm(
    "Save this provider in OmniRouter? The upstream API key is stored in OmniRouter's local SQLite database in plaintext."
  );
  if (!confirmSave) return;
  const button = document.getElementById("omniAddProvider");
  button.disabled = true;
  try {
    const result = await window.sudhitRuntime.addOmniProvider({ name, baseUrl, apiKey });
    apiKeyInput.value = "";
    document.getElementById("omniProviderName").value = "";
    document.getElementById("omniProviderUrl").value = "";
    setOmniStatus("Saved provider " + result.name + ". The key field has been cleared.");
    await refreshOmniManagement();
    if (result.id) omniProviderSelect.value = String(result.id);
  } catch (error) {
    setOmniStatus("Provider was not saved: " + error.message);
  } finally {
    button.disabled = false;
  }
});

document.getElementById("omniFetchModels").addEventListener("click", async () => {
  const providerId = omniProviderSelect.value;
  if (!providerId) return setOmniStatus("Select a provider first.");
  const button = document.getElementById("omniFetchModels");
  button.disabled = true;
  try {
    const result = await window.sudhitRuntime.omniProviderModels(providerId);
    const models = Array.isArray(result.models) ? result.models : [];
    setOptions(omniModelOptions, models, "Choose a fetched model ID", "id",
      m => m.id + (m.owned_by ? " · " + m.owned_by : ""));
    setOmniStatus(models.length + " upstream model ID(s) found.");
  } catch (error) {
    setOmniStatus("Could not fetch model IDs: " + error.message);
  } finally {
    button.disabled = false;
  }
});

omniModelOptions.addEventListener("change", () => {
  const id = omniModelOptions.value;
  if (id) {
    document.getElementById("omniModelId").value = id;
    if (!document.getElementById("omniModelName").value.trim()) {
      document.getElementById("omniModelName").value = id;
    }
  }
});

document.getElementById("omniAddModel").addEventListener("click", async () => {
  const providerId = omniProviderSelect.value;
  const modelId = document.getElementById("omniModelId").value.trim();
  const name = document.getElementById("omniModelName").value.trim() || modelId;
  const button = document.getElementById("omniAddModel");
  button.disabled = true;
  try {
    const result = await window.sudhitRuntime.addOmniModel({
      providerId, modelId, name,
      hasVision: document.getElementById("omniModelVision").checked
    });
    setOmniStatus("Added model " + result.name + ". Add it to a model group to include it in automatic routing.");
    await refreshOmniManagement();
    if (result.id) omniModelSelect.value = String(result.id);
  } catch (error) {
    setOmniStatus("Model was not added: " + error.message);
  } finally {
    button.disabled = false;
  }
});

document.getElementById("omniAddGroup").addEventListener("click", async () => {
  const input = document.getElementById("omniGroupName");
  const name = input.value.trim();
  if (!name) return setOmniStatus("Enter a name for the new group.");
  try {
    const result = await window.sudhitRuntime.addOmniGroup({ name });
    input.value = "";
    setOmniStatus("Created group " + result.name + ".");
    await refreshOmniManagement();
    if (result.id) omniGroupSelect.value = String(result.id);
  } catch (error) {
    setOmniStatus("Group was not created: " + error.message);
  }
});

document.getElementById("omniAttachModel").addEventListener("click", async () => {
  const groupId = omniGroupSelect.value;
  const modelId = omniModelSelect.value;
  if (!groupId || !modelId) return setOmniStatus("Select both a group and a configured model.");
  try {
    await window.sudhitRuntime.addOmniModelToGroup({ groupId, modelId, weight: 1 });
    setOmniStatus("Model added to the selected group with weight 1.");
    await refreshOmniManagement();
  } catch (error) {
    setOmniStatus("Could not add model to group: " + error.message);
  }
});


document.getElementById("omniUpdateProvider").addEventListener("click", async () => {
  const providerId = omniProviderSelect.value;
  if (!providerId) return setOmniStatus("Select a provider first.");
  const input = {
    providerId,
    name: document.getElementById("omniProviderName").value,
    baseUrl: document.getElementById("omniProviderUrl").value,
    apiKey: document.getElementById("omniProviderKey").value,
    enabled: document.getElementById("omniProviderEnabled").checked
  };
  try {
    await window.sudhitRuntime.updateOmniProvider(input);
    document.getElementById("omniProviderKey").value = "";
    setOmniStatus("Provider updated. The key field has been cleared.");
    await refreshOmniManagement();
  } catch (error) {
    setOmniStatus("Provider update failed: " + error.message);
  }
});

document.getElementById("omniDeleteProvider").addEventListener("click", async () => {
  const providerId = omniProviderSelect.value;
  const item = omniProvidersCache.find(x => String(x.id) === providerId);
  if (!item) return setOmniStatus("Select a provider first.");
  if (!window.confirm("Delete provider '" + item.name + "' and its configured models? This cannot be undone.")) return;
  try {
    await window.sudhitRuntime.deleteOmniProvider(providerId);
    setOmniStatus("Provider deleted.");
    await refreshOmniManagement();
  } catch (error) {
    setOmniStatus("Provider could not be deleted: " + error.message);
  }
});

document.getElementById("omniUpdateModel").addEventListener("click", async () => {
  const modelId = omniModelSelect.value;
  if (!modelId) return setOmniStatus("Select a configured model first.");
  try {
    await window.sudhitRuntime.updateOmniModel({
      id: modelId,
      providerId: omniProviderSelect.value,
      modelId: document.getElementById("omniModelId").value,
      name: document.getElementById("omniModelName").value,
      hasVision: document.getElementById("omniModelVision").checked,
      enabled: document.getElementById("omniModelEnabled").checked
    });
    setOmniStatus("Model settings updated.");
    await refreshOmniManagement();
  } catch (error) {
    setOmniStatus("Model update failed: " + error.message);
  }
});

document.getElementById("omniTestModel").addEventListener("click", async () => {
  const modelId = omniModelSelect.value;
  if (!modelId) return setOmniStatus("Select a model to test.");
  try {
    const result = await window.sudhitRuntime.testOmniModel(modelId);
    setOmniStatus(result.message || (result.ok ? "Model is reachable." : "Model test failed."));
  } catch (error) {
    setOmniStatus("Model test failed: " + error.message);
  }
});

document.getElementById("omniDeleteModel").addEventListener("click", async () => {
  const modelId = omniModelSelect.value;
  const item = omniModelsCache.find(x => String(x.id) === modelId);
  if (!item) return setOmniStatus("Select a model first.");
  if (!window.confirm("Delete model '" + item.name + "' from OmniRouter? Group links to it will also be removed.")) return;
  try {
    await window.sudhitRuntime.deleteOmniModel(modelId);
    setOmniStatus("Model deleted.");
    await refreshOmniManagement();
  } catch (error) {
    setOmniStatus("Model could not be deleted: " + error.message);
  }
});

document.getElementById("omniSetGroupWeight").addEventListener("click", async () => {
  const groupId = omniGroupSelect.value;
  const modelId = omniModelSelect.value;
  if (!groupId || !modelId) return setOmniStatus("Select both a group and model.");
  const weight = Number(document.getElementById("omniGroupWeight").value);
  if (!Number.isInteger(weight) || weight < 0 || weight > 100) return setOmniStatus("Weight must be an integer from 0 to 100.");
  try {
    await window.sudhitRuntime.setOmniGroupModelWeight({ groupId, modelId, weight });
    setOmniStatus("Model weight updated. Weight 0 disables it in this group.");
    await refreshOmniManagement();
  } catch (error) {
    setOmniStatus("Could not set weight: " + error.message);
  }
});

document.getElementById("omniRemoveGroupModel").addEventListener("click", async () => {
  const groupId = omniGroupSelect.value;
  const modelId = omniModelSelect.value;
  if (!groupId || !modelId) return setOmniStatus("Select both a group and model.");
  try {
    await window.sudhitRuntime.removeOmniModelFromGroup({ groupId, modelId });
    setOmniStatus("Model removed from the selected group.");
    await refreshOmniManagement();
  } catch (error) {
    setOmniStatus("Could not remove model from group: " + error.message);
  }
});

document.getElementById("omniUpdateGroup").addEventListener("click", async () => {
  const groupId = omniGroupSelect.value;
  if (!groupId) return setOmniStatus("Select a group first.");
  try {
    await window.sudhitRuntime.updateOmniGroup({
      groupId,
      name: document.getElementById("omniGroupName").value,
      description: document.getElementById("omniGroupDescription").value,
      pollingOrder: document.getElementById("omniGroupPollingOrder").value
    });
    setOmniStatus("Group settings updated.");
    await refreshOmniManagement();
  } catch (error) {
    setOmniStatus("Group update failed: " + error.message);
  }
});

document.getElementById("omniDeleteGroup").addEventListener("click", async () => {
  const groupId = omniGroupSelect.value;
  const group = omniGroupsCache.find(x => String(x.id) === groupId);
  if (!group) return setOmniStatus("Select a group first.");
  if (group.is_default) return setOmniStatus("The default group cannot be deleted.");
  if (!window.confirm("Delete group '" + group.name + "'? Its models remain configured in OmniRouter.")) return;
  try {
    await window.sudhitRuntime.deleteOmniGroup(groupId);
    setOmniStatus("Group deleted.");
    await refreshOmniManagement();
  } catch (error) {
    setOmniStatus("Group could not be deleted: " + error.message);
  }
});

document.getElementById("omniSaveSettings").addEventListener("click", async () => {
  const numeric = id => Number(document.getElementById(id).value);
  const routingModel = document.getElementById("omniRoutingModel").value;
  const settings = {
    smart_routing_enabled: document.getElementById("omniSmartRouting").checked,
    routing_context_turns: numeric("omniContextTurns"),
    timeout_s: numeric("omniTimeout"),
    timeout_action: document.getElementById("omniTimeoutAction").value,
    auto_disable_threshold: numeric("omniDisableThreshold"),
    auto_disable_duration_min: numeric("omniDisableMinutes"),
    pin_model_consume_turn: document.getElementById("omniPinConsume").checked
  };
  if (routingModel) settings.routing_model_id = Number(routingModel);
  try {
    await window.sudhitRuntime.updateOmniSettings(settings);
    setOmniStatus("OmniRouter settings saved.");
    await refreshOmniSettings();
  } catch (error) {
    setOmniStatus("Settings were not saved: " + error.message);
  }
});

document.getElementById("omniRefreshLogs").addEventListener("click", async () => {
  const output = document.getElementById("omniLogOutput");
  try {
    const result = await window.sudhitRuntime.omniLogs({ page: 1, pageSize: 50 });
    const items = Array.isArray(result.items) ? result.items : [];
    output.textContent = items.length
      ? items.map(item => [
          item.timestamp || "",
          (item.level || "").toUpperCase(),
          item.event || "",
          item.message || "",
          item.detail || ""
        ].filter(Boolean).join(" · ")).join("\n")
      : "No router logs yet.";
  } catch (error) {
    output.textContent = "Could not load router logs: " + error.message;
  }
});



// Explicit opt-in OpenClaw desktop node. Device pairing and command-surface
// approval are separate; SUDHIT never auto-approves either request.
let desktopPairingState = {
  deviceRequests: [],
  pairedDevices: [],
  nodeRequests: [],
  nodes: [],
  approvals: [],
  errors: []
};

const deviceRequestSelect = document.getElementById("deviceRequestSelect");
const nodeRequestSelect = document.getElementById("nodeRequestSelect");
const execApprovalSelect = document.getElementById("execApprovalSelect");
const deviceRequestDetails = document.getElementById("deviceRequestDetails");
const nodeRequestDetails = document.getElementById("nodeRequestDetails");
const execApprovalDetails = document.getElementById("execApprovalDetails");
const desktopNodeStatus = document.getElementById("desktopNodeStatus");

function prettyDesktopData(value) {
  return JSON.stringify(value, null, 2).slice(0, 7000);
}

async function refreshDesktopPairing() {
  if (!window.sudhitRuntime) return;
  const button = document.getElementById("refreshPairing");
  button.disabled = true;
  try {
    desktopPairingState = await window.sudhitRuntime.pairingState();
    const devices = desktopPairingState.deviceRequests || [];
    const nodeRequests = desktopPairingState.nodeRequests || [];
    const approvals = desktopPairingState.approvals || [];
    setOptions(deviceRequestSelect, devices, "No pending device requests", "requestId",
      item => (item.displayName || item.deviceId || "Unknown device") +
        " · " + (item.roles || [item.role].filter(Boolean)).join(", "));
    setOptions(nodeRequestSelect, nodeRequests, "No pending node requests", "requestId",
      item => (item.displayName || item.nodeId || "Desktop node") +
        " · " + (Array.isArray(item.commands) ? item.commands.length : 0) + " command(s)");
    setOptions(execApprovalSelect, approvals, "No pending approvals", "id",
      item => (item.kind || "approval") + " · " + (item.summary || item.id).slice(0, 70));

    deviceRequestDetails.textContent = devices.length
      ? prettyDesktopData(devices.find(x => x.requestId === deviceRequestSelect.value) || devices[0])
      : "No device request is waiting. Start the desktop node, then refresh.";
    nodeRequestDetails.textContent = nodeRequests.length
      ? prettyDesktopData(nodeRequests.find(x => x.requestId === nodeRequestSelect.value) || nodeRequests[0])
      : "No command-surface request yet. Approve the device first, then refresh.";
    execApprovalDetails.textContent = approvals.length
      ? prettyDesktopData(approvals.find(x => x.id === execApprovalSelect.value) || approvals[0])
      : "No pending shell or tool approvals.";
    desktopNodeStatus.textContent = (desktopPairingState.nodes || []).length
      ? (desktopPairingState.nodes || []).map(node => [
          (node.displayName || node.nodeId) + " [" + (node.connected ? "CONNECTED" : "offline") + "]",
          "ID: " + node.nodeId,
          "Approval: " + (node.approvalState || "unknown"),
          "Commands: " + (node.commands || []).join(", "),
          "Computer capability: " + (node.computerUse ? "advertised" : "not advertised")
        ].join("\n")).join("\n\n")
      : "No paired node is currently visible.";
    if (desktopPairingState.errors?.length) {
      setEngineMessage("Pairing status warning: " + desktopPairingState.errors.join(" | "));
    }
  } catch (error) {
    desktopNodeStatus.textContent = "Pairing refresh failed: " + error.message;
  } finally {
    button.disabled = false;
  }
}

deviceRequestSelect.addEventListener("change", () => {
  const item = desktopPairingState.deviceRequests.find(x => x.requestId === deviceRequestSelect.value);
  deviceRequestDetails.textContent = item ? prettyDesktopData(item) : "Select a pending device request.";
});
nodeRequestSelect.addEventListener("change", () => {
  const item = desktopPairingState.nodeRequests.find(x => x.requestId === nodeRequestSelect.value);
  nodeRequestDetails.textContent = item ? prettyDesktopData(item) : "Select a pending node request.";
});
execApprovalSelect.addEventListener("change", () => {
  const item = desktopPairingState.approvals.find(x => x.id === execApprovalSelect.value);
  execApprovalDetails.textContent = item ? prettyDesktopData(item) : "Select a pending approval.";
});

document.getElementById("startDesktopNode").addEventListener("click", async () => {
  const consent = window.confirm(
    "Start the OpenClaw Windows desktop node in this signed-in desktop session?\n\nIt requests desktop-related commands from the local Gateway. Nothing is paired or approved automatically. Screen snapshots can include private information visible on your monitor. Windows CUA support is experimental."
  );
  if (!consent) return;
  const button = document.getElementById("startDesktopNode");
  button.disabled = true;
  try {
    const result = await window.sudhitRuntime.startDesktopNode();
    showEngineMessage(result.message || "Desktop node start requested.");
    await refreshDesktopPairing();
  } catch (error) {
    showEngineMessage("Desktop node could not start: " + error.message);
  } finally {
    button.disabled = false;
  }
});

document.getElementById("stopDesktopNode").addEventListener("click", async () => {
  const result = await window.sudhitRuntime.stopDesktopNode();
  showEngineMessage(result.message || "Desktop node stop requested.");
  await refreshDesktopPairing();
});

document.getElementById("refreshPairing").addEventListener("click", refreshDesktopPairing);

document.getElementById("approveDevice").addEventListener("click", async () => {
  const id = deviceRequestSelect.value;
  const item = desktopPairingState.deviceRequests.find(x => x.requestId === id);
  if (!item) return showEngineMessage("Select a current pending device request.");
  const roles = item.roles || [item.role].filter(Boolean);
  const scopes = item.scopes || [];
  const approved = window.confirm(
    "Approve this local device connection?\n\nDevice: " + (item.displayName || item.deviceId) +
    "\nRole: " + roles.join(", ") +
    "\nScopes: " + scopes.join(", ") +
    "\nAddress: " + (item.remoteIp || "not reported") +
    "\n\nThis only permits the device to connect. A second, separate command-surface approval is still required."
  );
  if (!approved) return;
  try {
    const result = await window.sudhitRuntime.approveDevice(id);
    showEngineMessage(result.message || "Device approval submitted. Refresh for the command-surface request.");
    await refreshDesktopPairing();
  } catch (error) {
    showEngineMessage("Device approval failed: " + error.message);
  }
});

document.getElementById("rejectDevice").addEventListener("click", async () => {
  const id = deviceRequestSelect.value;
  const item = desktopPairingState.deviceRequests.find(x => x.requestId === id);
  if (!item) return showEngineMessage("Select a current pending device request.");
  if (!window.confirm("Reject the pairing request from " + (item.displayName || item.deviceId) + "?")) return;
  try {
    await window.sudhitRuntime.rejectDevice(id);
    showEngineMessage("Device request rejected.");
    await refreshDesktopPairing();
  } catch (error) {
    showEngineMessage("Could not reject device request: " + error.message);
  }
});

document.getElementById("applySafeNodePolicy").addEventListener("click", async () => {
  const id = nodeRequestSelect.value;
  const item = desktopPairingState.nodeRequests.find(x => x.requestId === id);
  if (!item?.nodeId) return showEngineMessage("Select a current node request with a node ID first.");
  const approved = window.confirm(
    "Apply SUDHIT's safer shell policy to node " + (item.displayName || item.nodeId) + "?\n\nSecurity: allowlist\nAsk: on commands not already allowed\nFallback when no one can answer: deny\nPermanent allow rules: disabled\nInitial allowlist: empty\n\nThis is separate from approving screen and mouse/keyboard capabilities."
  );
  if (!approved) return;
  try {
    const result = await window.sudhitRuntime.secureNode(item.nodeId);
    showEngineMessage(result.message || (result.ok ? "Safe node policy applied." : "Safe node policy failed."));
    await refreshDesktopPairing();
  } catch (error) {
    showEngineMessage("Could not apply the safe node policy: " + error.message);
  }
});

document.getElementById("approveNodeCommands").addEventListener("click", async () => {
  const id = nodeRequestSelect.value;
  const item = desktopPairingState.nodeRequests.find(x => x.requestId === id);
  if (!item) return showEngineMessage("Select a current pending node command request.");
  const commands = Array.isArray(item.commands) ? item.commands : [];
  const approved = window.confirm(
    "Approve this node's requested command surface?\n\nNode: " + (item.displayName || item.nodeId) +
    "\nRequested commands:\n" + commands.join("\n") +
    "\n\ncomputer.act can click and type on the desktop; screen.snapshot can capture the display. If system.run is listed, commands must use the safe allowlist/ask-on-miss policy. Only continue if this is your own PC and you accept desktop control."
  );
  if (!approved) return;
  try {
    const result = await window.sudhitRuntime.approveNode(id);
    showEngineMessage(result.message || (result.ok ? "Node command approval submitted." : "Node command approval failed."));
    await refreshDesktopPairing();
  } catch (error) {
    showEngineMessage("Node command approval failed: " + error.message);
  }
});

document.getElementById("rejectNodeCommands").addEventListener("click", async () => {
  const id = nodeRequestSelect.value;
  const item = desktopPairingState.nodeRequests.find(x => x.requestId === id);
  if (!item) return showEngineMessage("Select a current pending node command request.");
  if (!window.confirm("Reject all newly requested commands from " + (item.displayName || item.nodeId) + "?")) return;
  try {
    await window.sudhitRuntime.rejectNode(id);
    showEngineMessage("Node command request rejected.");
    await refreshDesktopPairing();
  } catch (error) {
    showEngineMessage("Could not reject node command request: " + error.message);
  }
});

document.getElementById("allowExecOnce").addEventListener("click", async () => {
  const id = execApprovalSelect.value;
  const item = desktopPairingState.approvals.find(x => x.id === id);
  if (!item) return showEngineMessage("Select a current pending approval.");
  const approved = window.confirm(
    "Allow this exact command or tool request once?\n\n" + (item.summary || prettyDesktopData(item)) +
    "\n\nThis does not create a permanent allow rule."
  );
  if (!approved) return;
  try {
    const result = await window.sudhitRuntime.resolveExecApproval({ id, decision: "allow-once" });
    showEngineMessage(result.message || "One-time approval submitted.");
    await refreshDesktopPairing();
  } catch (error) {
    showEngineMessage("Could not allow this request: " + error.message);
  }
});

document.getElementById("denyExec").addEventListener("click", async () => {
  const id = execApprovalSelect.value;
  const item = desktopPairingState.approvals.find(x => x.id === id);
  if (!item) return showEngineMessage("Select a current pending approval.");
  if (!window.confirm("Deny this command or tool request?\n\n" + (item.summary || item.id))) return;
  try {
    await window.sudhitRuntime.resolveExecApproval({ id, decision: "deny" });
    showEngineMessage("Request denied.");
    await refreshDesktopPairing();
  } catch (error) {
    showEngineMessage("Could not deny this request: " + error.message);
  }
});

void refreshDesktopPairing();
void refreshOmniManagement();

