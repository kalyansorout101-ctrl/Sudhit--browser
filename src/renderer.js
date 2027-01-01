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
  await window.sudhitRuntime.savePreferences({
    primaryBackend: selected,
    autoFallback: autoFallback.checked,
    model,
    airllmModel: selected === "airllm" ? model : undefined
  });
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
    const targets = selected === "auto" ? ["openclaw", "omnirouter", "airllm"] : [selected];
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
