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
document.getElementById("clearPrompt").addEventListener("click", () => { document.getElementById("prompt").value = ""; saveWorkspaceFields(); setStatus("Prompt cleared."); });
document.getElementById("clearReply").addEventListener("click", () => { document.getElementById("reply").value = ""; saveWorkspaceFields(); setStatus("Response cleared."); });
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

const workspaceSelect = document.getElementById("workspaceSelect");
const promptBox = document.getElementById("prompt");
const replyBox = document.getElementById("reply");
const WORKSPACE_KEY = "sudhit.workspace.data.v1";
const WORKSPACE_IDS = ["shared", "chatgpt", "claude", "grok", "gemini", "testing"];
let workspaceData = loadWorkspaceData();
let activeWorkspace = "shared";

function loadWorkspaceData() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(WORKSPACE_KEY) || "{}"); } catch {}
  return Object.fromEntries(WORKSPACE_IDS.map(id => {
    const item = saved[id] && typeof saved[id] === "object" ? saved[id] : {};
    return [id, {
      prompt: typeof item.prompt === "string" ? item.prompt : "",
      reply: typeof item.reply === "string" ? item.reply : "",
      tasks: Array.isArray(item.tasks) ? item.tasks.filter(t => t && typeof t.prompt === "string").slice(0, 30) : []
    }];
  }));
}
function persistWorkspaceData() {
  try { localStorage.setItem(WORKSPACE_KEY, JSON.stringify(workspaceData)); }
  catch { setStatus("Workspace storage is full or unavailable."); }
}
function saveWorkspaceFields() {
  workspaceData[activeWorkspace].prompt = promptBox.value;
  workspaceData[activeWorkspace].reply = replyBox.value;
  persistWorkspaceData();
}
function renderSavedTasks() {
  const list = document.getElementById("savedTasks");
  list.replaceChildren();
  const tasks = workspaceData[activeWorkspace].tasks;
  if (!tasks.length) { list.textContent = "No saved tasks in this workspace."; return; }
  for (const task of tasks.slice(0, 8)) {
    const row = document.createElement("div");
    row.className = "saved-task";
    row.textContent = new Date(task.savedAt).toLocaleString() + " · " + task.title;
    row.title = task.title;
    row.addEventListener("click", () => {
      promptBox.value = task.prompt;
      replyBox.value = task.reply || "";
      saveWorkspaceFields();
      setStatus("Saved task loaded.");
    });
    list.appendChild(row);
  }
}
function switchWorkspace(id) {
  if (!workspaceData[id]) return;
  saveWorkspaceFields();
  activeWorkspace = id;
  promptBox.value = workspaceData[id].prompt;
  replyBox.value = workspaceData[id].reply;
  renderSavedTasks();
  setStatus("Workspace changed.");
}
workspaceSelect.addEventListener("change", () => switchWorkspace(workspaceSelect.value));
promptBox.addEventListener("input", saveWorkspaceFields);
replyBox.addEventListener("input", saveWorkspaceFields);
document.getElementById("importShared").addEventListener("click", () => {
  const sharedPrompt = workspaceData.shared.prompt;
  if (!sharedPrompt.trim()) { setStatus("The shared workspace has no task yet."); return; }
  promptBox.value = sharedPrompt;
  saveWorkspaceFields();
  setStatus("Shared task copied into this workspace. Add your AI-specific instructions if needed.");
});
document.getElementById("saveTask").addEventListener("click", () => {
  const prompt = promptBox.value.trim();
  if (!prompt) { setStatus("Enter a task before saving."); return; }
  const title = prompt.replace(/\s+/g, " ").slice(0, 72);
  workspaceData[activeWorkspace].tasks.unshift({
    title, prompt: promptBox.value, reply: replyBox.value, savedAt: Date.now()
  });
  workspaceData[activeWorkspace].tasks = workspaceData[activeWorkspace].tasks.slice(0, 30);
  persistWorkspaceData();
  renderSavedTasks();
  setStatus("Task saved to this workspace.");
});
renderSavedTasks();


const modelState = document.getElementById("modelState");
function currentModelSettings() {
  return {
    mode: document.getElementById("routeMode").value,
    selected: document.getElementById("modelChoice").value,
    fallbackEnabled: document.getElementById("fallbackEnabled").checked,
    omniBaseUrl: document.getElementById("omniUrl").value.trim(),
    omniModel: document.getElementById("omniModel").value.trim(),
    airBaseUrl: document.getElementById("airUrl").value.trim(),
    airModel: document.getElementById("airModel").value.trim()
  };
}
const MODEL_SETTINGS_KEY = "sudhit.model.settings.v1";
try {
  const saved = JSON.parse(localStorage.getItem(MODEL_SETTINGS_KEY) || "null");
  if (saved && typeof saved === "object") {
    document.getElementById("routeMode").value = saved.mode || "manual";
    document.getElementById("modelChoice").value = saved.selected || "omnirouter";
    document.getElementById("fallbackEnabled").checked = saved.fallbackEnabled !== false;
    document.getElementById("omniUrl").value = saved.omniBaseUrl || "http://127.0.0.1:9090/v1";
    document.getElementById("omniModel").value = saved.omniModel || "default";
    document.getElementById("airUrl").value = saved.airBaseUrl || "http://127.0.0.1:8091/v1";
    document.getElementById("airModel").value = saved.airModel || "local";
  }
} catch {}
async function saveModelSettings() {
  const settings = currentModelSettings();
  const result = await window.sudhitAI.configureModel(settings);
  if (result.ok) localStorage.setItem(MODEL_SETTINGS_KEY, JSON.stringify(settings));
  modelState.textContent = result.ok ? "Settings saved. Selected: " + result.settings.selected : (result.message || "Could not save settings.");
  return result.ok;
}
document.getElementById("saveModelSettings").addEventListener("click", () => saveModelSettings().catch(e => modelState.textContent = e.message));
document.getElementById("checkModels").addEventListener("click", async () => {
  try {
    await saveModelSettings();
    const result = await window.sudhitAI.modelStatus();
    modelState.textContent = "OmniRouter: " + (result.providers.omnirouter.online ? "online" : "offline") +
      " · AirLLM: " + (result.providers.airllm.online ? "online" : "offline");
  } catch (e) { modelState.textContent = e.message; }
});
document.getElementById("runLocalModel").addEventListener("click", async () => {
  const prompt = promptBox.value.trim();
  if (!prompt) { modelState.textContent = "Enter a prompt first."; return; }
  try {
    await saveModelSettings();
    modelState.textContent = "Waiting for local model…";
    const result = await window.sudhitAI.modelChat([{ role: "user", content: prompt }]);
    if (!result.ok) { modelState.textContent = result.message || "Local inference failed."; return; }
    replyBox.value = (replyBox.value ? replyBox.value + "\n\n" : "") +
      "[" + result.provider + " · " + result.elapsedMs + " ms]\n" + result.text;
    saveWorkspaceFields();
    modelState.textContent = "Reply received from " + result.provider + " in " + result.elapsedMs + " ms" +
      (result.fallbackUsed ? " (automatic fallback)." : ".");
  } catch (e) { modelState.textContent = e.message; }
});

const councilState = document.getElementById("councilState");
function selectedCouncilIds() {
  return [...document.querySelectorAll("#councilTools input[type=checkbox]:checked")].map(el => el.value);
}
document.getElementById("openCouncilSites").addEventListener("click", async () => {
  const ids = selectedCouncilIds();
  if (!ids.length) { councilState.textContent = "Select at least one AI."; return; }
  const results = await Promise.all(ids.map(id => window.sudhitAI.open(id)));
  councilState.textContent = results.map(r => r.ok ? r.label + " opened" : r.label + ": " + r.message).join(" · ");
});
document.getElementById("runCouncil").addEventListener("click", async () => {
  const prompt = promptBox.value.trim();
  const ids = selectedCouncilIds();
  if (!prompt) { councilState.textContent = "Enter a task in the prompt box."; return; }
  if (!ids.length) { councilState.textContent = "Select at least one AI."; return; }
  councilState.textContent = "Opening AI windows…";
  const opened = await Promise.all(ids.map(id => window.sudhitAI.open(id)));
  const failed = opened.filter(r => !r.ok);
  if (failed.length) councilState.textContent = "Some AI sites could not open: " + failed.map(x => x.label).join(", ");
  councilState.textContent += " Submitting task and collecting responses…";
  const roles = {
    chatgpt: "Director: break down the task, define architecture and review other findings",
    claude: "Lead developer: propose implementation and exact source changes",
    grok: "Debugger: identify defects, edge cases and compatibility risks",
    gemini: "UX and QA reviewer: assess usability, tests and release readiness"
  };
  const result = await window.sudhitAI.runCouncil(prompt, ids, roles);
  const sections = (result.results || []).map(item =>
    "### " + item.label + " [" + item.status + "]\n" + (item.reply || item.message || "No response collected.")
  );
  for (const item of (result.results || [])) {
    if (workspaceData[item.id]) {
      workspaceData[item.id].prompt = prompt;
      workspaceData[item.id].reply = item.reply || item.message || "";
      workspaceData[item.id].tasks.unshift({
        title: prompt.replace(/\\s+/g, " ").slice(0, 72),
        prompt, reply: workspaceData[item.id].reply, savedAt: Date.now()
      });
      workspaceData[item.id].tasks = workspaceData[item.id].tasks.slice(0, 30);
    }
  }
  persistWorkspaceData();
  if (sections.length) replyBox.value = (replyBox.value ? replyBox.value + "\n\n" : "") + sections.join("\n\n");
  saveWorkspaceFields();
  councilState.textContent = result.message || "Council round ended. Review responses.";
});



const devProjectState = document.getElementById("devProjectState");
const devOutput = document.getElementById("devOutput");
document.getElementById("chooseDevProject").addEventListener("click", async()=>{const x=await window.sudhitAI.chooseDevProject();devProjectState.textContent=x.ok?"Project: "+x.projectDir:(x.canceled?"Selection cancelled.":x.message);});
async function runDevTask(id, label, confirmText) {
 if (confirmText && !window.confirm(confirmText)) return;
 devProjectState.textContent="Running "+label+"…";
 const x=await window.sudhitAI.runDevTask(id);
 if (!x.ok) {devProjectState.textContent=x.message;return;}
 const r=x.result; devProjectState.textContent=label+": "+(r.ok?"completed":"failed")+" · "+r.elapsedMs+" ms";
 devOutput.textContent=[r.stdout,r.stderr].filter(Boolean).join("\\n--- STDERR ---\\n").slice(-18000);
}
document.getElementById("devGitStatus").addEventListener("click",()=>runDevTask("git-status","Git status"));
document.getElementById("devRunTests").addEventListener("click",()=>runDevTask("npm-test","Tests"));
document.getElementById("devInstall").addEventListener("click",()=>runDevTask("npm-install","Dependency install","Allow npm to install dependencies in the selected project folder?"));
document.getElementById("devBuild").addEventListener("click",()=>runDevTask("npm-build","Build","Run the project's build script in the selected folder?"));
const openClawState = document.getElementById("openClawState");
document.getElementById("connectOpenClaw").addEventListener("click", async () => {
 const c = await window.sudhitAI.configureOpenClaw({baseUrl:document.getElementById("openClawUrl").value.trim(),token:document.getElementById("openClawToken").value,profile:document.getElementById("openClawProfile").value.trim()});
 if (!c.ok) { openClawState.textContent=c.message; return; }
 const s=await window.sudhitAI.openClawStatus(); openClawState.textContent=s.ok?"Connected to OpenClaw browser control.":s.message;
});
document.getElementById("checkOpenClaw").addEventListener("click", async()=>{const x=await window.sudhitAI.openClawStatus();openClawState.textContent=x.ok?"Gateway reachable.":" "+x.message;});
document.getElementById("listOpenClawTabs").addEventListener("click", async()=>{const x=await window.sudhitAI.openClawTabs();openClawState.textContent=x.ok?"Tabs: "+JSON.stringify(x.tabs).slice(0,700):x.message;});
document.getElementById("openClawNavigate").addEventListener("click", async()=>{const x=await window.sudhitAI.openClawOpen(document.getElementById("openClawNavigateUrl").value.trim());openClawState.textContent=x.ok?"Opened in OpenClaw browser.":x.message;});
document.getElementById("openClawSnapshot").addEventListener("click", async()=>{const x=await window.sudhitAI.openClawSnapshot();openClawState.textContent=x.ok?"Snapshot: "+JSON.stringify(x.result).slice(0,900):x.message;});
const desktopState = document.getElementById("desktopState");
document.getElementById("connectDesktop").addEventListener("click", async () => {
  const result = await window.sudhitAI.configureDesktop({
    baseUrl: document.getElementById("desktopUrl").value.trim(),
    token: document.getElementById("desktopToken").value
  });
  desktopState.textContent = result.ok ? "Bridge configured. It remains STOPPED until approved." : result.message;
});
document.getElementById("armDesktop").addEventListener("click", async () => {
  if (!window.confirm("Allow SUDHIT to observe and control the local desktop until you press EMERGENCY STOP?")) return;
  const result = await window.sudhitAI.desktopArm(true);
  desktopState.textContent = result.ok ? "ARMED · Desktop control enabled. Press STOP to disarm." : result.message;
});
document.getElementById("stopDesktop").addEventListener("click", async () => {
  const result = await window.sudhitAI.desktopStop();
  desktopState.textContent = result.ok ? "STOPPED · Desktop control disabled." : result.message;
  document.getElementById("desktopPreview").style.display = "none";
});

async function sendDesktopAction(action) {
  const result = await window.sudhitAI.desktopAction(action);
  desktopState.textContent = result.ok ? "Desktop action completed: " + action.kind : (result.message || "Desktop action failed.");
}
document.getElementById("desktopClick").addEventListener("click", () => {
  const x = Number(document.getElementById("clickX").value);
  const y = Number(document.getElementById("clickY").value);
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0) {
    desktopState.textContent = "Enter valid non-negative screen coordinates."; return;
  }
  sendDesktopAction({ kind: "click", x, y });
});
document.getElementById("desktopType").addEventListener("click", () => {
  const text = document.getElementById("desktopTypeText").value;
  if (!text || text.length > 2000) { desktopState.textContent = "Enter text (maximum 2,000 characters)."; return; }
  if (!window.confirm("Type this text into the active desktop window?")) return;
  sendDesktopAction({ kind: "type", text });
});
document.getElementById("desktopPressKey").addEventListener("click", () => {
  const key = document.getElementById("desktopKey").value;
  if (!window.confirm("Send the " + key + " key to the active desktop window?")) return;
  sendDesktopAction({ kind: "key", key });
});
document.getElementById("captureDesktop").addEventListener("click", async () => {
  const result = await window.sudhitAI.desktopScreen();
  if (!result.ok || !result.imageBase64) { desktopState.textContent = result.message || "Screen capture failed."; return; }
  const preview = document.getElementById("desktopPreview");
  preview.src = "data:image/png;base64," + result.imageBase64;
  preview.style.display = "block";
  desktopState.textContent = "Screen observed · " + result.width + "×" + result.height;
});


createTab();
