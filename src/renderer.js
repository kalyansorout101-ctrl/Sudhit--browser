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
    tab.view.style.display = active ? "flex" : "none";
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
  document.getElementById("home")?.remove();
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
