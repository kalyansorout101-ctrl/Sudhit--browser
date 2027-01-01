"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawn } = require("node:child_process");

const ENGINES = ["openclaw", "omnirouter", "airllm"];
const DEFAULTS = Object.freeze({
  version: 1,
  primaryBackend: "browser",
  autoFallback: true,
  model: "",
  airllmModel: "",
  ports: { openclaw: 18789, omnirouter: 9090, airllm: 8767 }
});

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function safePort(value, fallback) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1024 && n <= 65535 ? n : fallback;
}

class BackendManager {
  constructor({ userDataPath, resourcesPath, appPath, isPackaged, encryptSecret, decryptSecret }) {
    this.userDataPath = userDataPath;
    this.resourcesPath = resourcesPath;
    this.appPath = appPath;
    this.isPackaged = Boolean(isPackaged);
    this.encryptSecret = encryptSecret;
    this.decryptSecret = decryptSecret;
    this.root = path.join(userDataPath, "backends");
    this.configPath = path.join(userDataPath, "backend-preferences.json");
    this.logRoot = path.join(userDataPath, "logs", "backends");
    this.processes = new Map();
    this.tokens = new Map();
    this.config = this.loadConfig();
    fs.mkdirSync(this.root, { recursive: true });
    fs.mkdirSync(this.logRoot, { recursive: true });
  }

  loadConfig() {
    try {
      const saved = JSON.parse(fs.readFileSync(this.configPath, "utf8"));
      return {
        ...DEFAULTS,
        ...saved,
        ports: { ...DEFAULTS.ports, ...(saved.ports || {}) }
      };
    } catch {
      return JSON.parse(JSON.stringify(DEFAULTS));
    }
  }

  saveConfig() {
    const temp = this.configPath + ".tmp";
    fs.writeFileSync(temp, JSON.stringify(this.config, null, 2), { encoding: "utf8", mode: 0o600 });
    fs.renameSync(temp, this.configPath);
  }

  getPreferences() {
    return {
      primaryBackend: this.config.primaryBackend,
      autoFallback: Boolean(this.config.autoFallback),
      model: this.config.model || "",
      airllmModel: this.config.airllmModel || ""
    };
  }

  updatePreferences(input = {}) {
    const allowed = ["browser", "openclaw", "omnirouter", "airllm", "auto"];
    if (allowed.includes(input.primaryBackend)) this.config.primaryBackend = input.primaryBackend;
    if (typeof input.autoFallback === "boolean") this.config.autoFallback = input.autoFallback;
    if (typeof input.model === "string") this.config.model = input.model.slice(0, 200);
    if (typeof input.airllmModel === "string") this.config.airllmModel = input.airllmModel.slice(0, 200);
    this.saveConfig();
    return this.getPreferences();
  }

  port(engine) {
    return safePort(this.config.ports?.[engine], DEFAULTS.ports[engine]);
  }

  runtimeFile(relativePath) {
    if (this.isPackaged && this.resourcesPath) {
      return path.join(this.resourcesPath, relativePath);
    }
    return path.join(this.appPath, relativePath);
  }

  async getOpenClawToken() {
    if (this.tokens.has("openclaw")) return this.tokens.get("openclaw");
    let token = "";
    const encrypted = this.config.openclawTokenEncrypted;
    if (encrypted && typeof this.decryptSecret === "function") {
      try { token = this.decryptSecret(Buffer.from(encrypted, "base64")); } catch {}
    }
    if (!token) {
      token = crypto.randomBytes(32).toString("hex");
      if (typeof this.encryptSecret === "function") {
        try {
          const value = this.encryptSecret(token);
          if (value) {
            this.config.openclawTokenEncrypted = Buffer.from(value).toString("base64");
            this.saveConfig();
          }
        } catch {}
      }
    }
    this.tokens.set("openclaw", token);
    return token;
  }

  paths() {
    const openclawDir = path.join(this.root, "openclaw");
    const omniDir = path.join(this.root, "omnirouter");
    const airDir = path.join(this.root, "airllm");
    return {
      openclawDir,
      openclawMjs: path.join(openclawDir, "node_modules", "openclaw", "openclaw.mjs"),
      omniDir,
      omniPython: path.join(omniDir, ".venv", "Scripts", "python.exe"),
      omniLauncher: path.join(omniDir, "sudhit_headless.py"),
      airDir,
      airPython: path.join(airDir, ".venv", "Scripts", "python.exe"),
      airServer: this.runtimeFile(path.join("runtime", "airllm", "server.py")),
      openclawState: path.join(this.userDataPath, "openclaw-state"),
      openclawNodeState: path.join(this.userDataPath, "openclaw-node-state"),
      openclawConfig: path.join(this.userDataPath, "openclaw-managed.json"),
      nodeApprovalsFile: path.join(this.userDataPath, "openclaw-node-approvals.json"),
      nodeApprovalsMarker: path.join(this.userDataPath, "openclaw-node-approvals-applied.json")
    };
  }

  async checkHttp(engine) {
    const port = this.port(engine);
    try {
      let url;
      const headers = {};
      if (engine === "openclaw") {
        url = "http://127.0.0.1:" + port + "/v1/models";
        headers.Authorization = "Bearer " + await this.getOpenClawToken();
      } else if (engine === "omnirouter") {
        url = "http://127.0.0.1:" + port + "/v1/models";
        const key = this.readOmniKey();
        if (key) headers.Authorization = "Bearer " + key;
      } else {
        url = "http://127.0.0.1:" + port + "/health";
      }
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(1800) });
      if (!response.ok) return { installed: this.isInstalled(engine), running: false, message: "HTTP " + response.status };
      const data = await response.json().catch(() => ({}));
      return { installed: this.isInstalled(engine), running: true, message: "Connected", data };
    } catch (error) {
      return {
        installed: this.isInstalled(engine),
        running: false,
        message: this.processes.has(engine) ? "Starting…" : "Not running"
      };
    }
  }

  isInstalled(engine) {
    const p = this.paths();
    if (engine === "openclaw") return fs.existsSync(p.openclawMjs);
    if (engine === "omnirouter") return fs.existsSync(path.join(p.omniDir, "backend", "main.py")) && fs.existsSync(p.omniPython);
    return fs.existsSync(p.airPython) && fs.existsSync(p.airServer);
  }

  readOmniKey() {
    const keyPath = path.join(this.paths().omniDir, "data", "api_key.txt");
    try { return fs.readFileSync(keyPath, "utf8").trim(); } catch { return ""; }
  }

  async status() {
    const entries = await Promise.all(ENGINES.map(async engine => [engine, await this.checkHttp(engine)]));
    return {
      engines: Object.fromEntries(entries),
      preferences: this.getPreferences(),
      installRoot: this.root
    };
  }

  launch(engine, command, args, options = {}) {
    const existing = this.processes.get(engine);
    if (existing && existing.exitCode === null && !existing.killed) {
      return { ok: true, message: engine + " is already starting or running." };
    }
    const logPath = path.join(this.logRoot, engine + ".log");
    const log = fs.createWriteStream(logPath, { flags: "a" });
    let child;
    try {
      child = spawn(command, args, {
        cwd: options.cwd || this.root,
        env: { ...process.env, ...(options.env || {}) },
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
        shell: false
      });
    } catch (error) {
      log.end();
      return { ok: false, message: "Could not start " + engine + ": " + error.message };
    }
    child.stdout.on("data", chunk => log.write(chunk));
    child.stderr.on("data", chunk => log.write(chunk));
    child.on("error", error => log.write("\n[process error] " + error.message + "\n"));
    child.on("exit", (code, signal) => {
      log.write("\n[exit] code=" + code + " signal=" + signal + "\n");
      log.end();
      if (this.processes.get(engine) === child) this.processes.delete(engine);
    });
    this.processes.set(engine, child);
    return { ok: true, message: engine + " startup requested.", pid: child.pid, logPath };
  }

  async start(engine) {
    if (!ENGINES.includes(engine)) return { ok: false, message: "Unknown engine." };
    if ((await this.checkHttp(engine)).running) return { ok: true, message: engine + " is already online." };
    if (!this.isInstalled(engine)) {
      return { ok: false, message: engine + " is not installed. Run scripts/setup-backends.ps1 first." };
    }

    if (engine === "openclaw") {
      if (!this.isInstalled("omnirouter")) {
        return { ok: false, message: "OmniRouter must be installed first. Run the backend installer." };
      }
      if (!(await this.checkHttp("omnirouter")).running) {
        const routerStart = await this.start("omnirouter");
        if (!routerStart.ok) {
          return { ok: false, message: "OpenClaw needs OmniRouter as its configured model router. " + routerStart.message };
        }
        if (!(await this.checkHttp("omnirouter")).running) {
          return { ok: false, message: "OmniRouter did not become ready. Check its backend log before starting OpenClaw." };
        }
      }
    }

    let airllmAvailable = false;
    if (engine === "openclaw" && this.config.airllmModel && this.isInstalled("airllm")) {
      const localStart = await this.start("airllm");
      airllmAvailable = Boolean(localStart.ok && (await this.checkHttp("airllm")).running);
    }

    const p = this.paths();
    const port = this.port(engine);
    let launched;
    if (engine === "openclaw") {
      const token = await this.getOpenClawToken();
      fs.mkdirSync(p.openclawState, { recursive: true });
      // OpenClaw's agent runtime uses OmniRouter as its default model provider.
      // OmniRouter remains local-only; upstream provider credentials are configured separately.
      const routerKey = this.readOmniKey();
      let routerCatalog = [{ id: "auto", name: "OmniRouter Auto", reasoning: false, input: ["text"], cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, contextWindow: 32768, maxTokens: 4096 }];
      try {
        const catalogResponse = await fetch("http://127.0.0.1:" + this.port("omnirouter") + "/v1/models", {
          headers: { Authorization: "Bearer " + routerKey },
          signal: AbortSignal.timeout(5000)
        });
        if (catalogResponse.ok) {
          const catalog = await catalogResponse.json();
          const discovered = (Array.isArray(catalog.data) ? catalog.data : [])
            .filter(item => typeof item.id === "string" && item.id)
            .map(item => ({
              id: item.id,
              name: item.id,
              reasoning: false,
              input: ["text"],
              cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
              contextWindow: 32768,
              maxTokens: 4096
            }));
          if (discovered.length) routerCatalog = discovered;
          if (!routerCatalog.some(item => item.id === "auto")) {
            routerCatalog.unshift({ id: "auto", name: "OmniRouter Auto", reasoning: false, input: ["text"], cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, contextWindow: 32768, maxTokens: 4096 });
          }
        }
      } catch {}
      const managedConfig = {
        gateway: {
          mode: "local",
          bind: "loopback",
          port,
          auth: { mode: "token" },
          nodes: { pairing: { autoApproveLocal: false, sshVerify: false } }
        },
        agents: {
          defaults: {
            model: {
              primary: "omnirouter/auto",
              fallbacks: airllmAvailable ? ["airllm/" + this.config.airllmModel] : []
            },
            timeoutSeconds: 600
          }
        },
        tools: {
          profile: "full",
          exec: { mode: "ask", strictInlineEval: true }
        },
        plugins: {
          entries: {
            "browser": { enabled: true },
            "cua-computer": { enabled: true }
          }
        },
        models: {
          mode: "merge",
          providers: {
            omnirouter: {
              baseUrl: "http://127.0.0.1:" + this.port("omnirouter") + "/v1",
              api: "openai-completions",
              apiKey: routerKey || "sudhit-router-not-configured",
              timeoutSeconds: 600,
              models: routerCatalog
            },
            ...(airllmAvailable ? {
              airllm: {
                baseUrl: "http://127.0.0.1:" + this.port("airllm") + "/v1",
                api: "openai-completions",
                apiKey: "sudhit-local",
                timeoutSeconds: 600,
                models: [{
                  id: this.config.airllmModel,
                  name: "AirLLM Local",
                  reasoning: false,
                  input: ["text"],
                  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
                  contextWindow: 4096,
                  maxTokens: 1024
                }]
              }
            } : {})
          }
        }
      };
      fs.writeFileSync(p.openclawConfig, JSON.stringify(managedConfig, null, 2), { encoding: "utf8", mode: 0o600 });
      launched = this.launch(engine, "node", [
        p.openclawMjs, "gateway", "run", "--port", String(port),
        "--bind", "loopback", "--auth", "token", "--allow-unconfigured"
      ], {
        cwd: p.openclawDir,
        env: {
          OPENCLAW_STATE_DIR: p.openclawState,
          OPENCLAW_CONFIG_PATH: p.openclawConfig,
          OPENCLAW_GATEWAY_TOKEN: token,
          OPENCLAW_GATEWAY_PORT: String(port)
        }
      });
    } else if (engine === "omnirouter") {
      launched = this.launch(engine, p.omniPython, [p.omniLauncher], {
        cwd: p.omniDir,
        env: { OMNIROUTER_HOST: "127.0.0.1", OMNIROUTER_PORT: String(port) }
      });
    } else {
      if (!this.config.airllmModel) {
        return { ok: false, message: "Choose an AirLLM model in the Model field before starting the local engine." };
      }
      launched = this.launch(engine, p.airPython, [
        p.airServer, "--model", this.config.airllmModel, "--port", String(port)
      ], {
        cwd: p.airDir,
        env: { HF_HOME: path.join(p.airDir, "models") }
      });
    }
    if (!launched.ok) return launched;
    for (let attempt = 0; attempt < 24; attempt++) {
      await sleep(500);
      const health = await this.checkHttp(engine);
      if (health.running) return { ok: true, message: engine + " is online.", status: health };
      const child = this.processes.get(engine);
      if (!child || child.exitCode !== null) break;
    }
    return { ok: true, message: launched.message + " It has not passed its health check yet; check the backend log.", logPath: launched.logPath };
  }

  async stop(engine) {
    const child = this.processes.get(engine);
    if (!child || child.exitCode !== null) return { ok: true, message: engine + " is not managed by this app." };
    try {
      if (process.platform === "win32" && child.pid) {
        const killer = spawn("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
        await new Promise(resolve => killer.once("exit", resolve));
      } else {
        child.kill("SIGTERM");
      }
      this.processes.delete(engine);
      return { ok: true, message: engine + " stop requested." };
    } catch (error) {
      return { ok: false, message: "Could not stop " + engine + ": " + error.message };
    }
  }

  async omniRequest(route, method = "GET", body) {
    if (!route.startsWith("/api/") && !route.startsWith("/v1/")) {
      throw new Error("Unsupported OmniRouter route.");
    }
    if (route.includes("..") || route.includes("\\") || route.includes("://")) {
      throw new Error("Invalid OmniRouter route.");
    }
    const key = this.readOmniKey();
    if (!key) throw new Error("OmniRouter is not initialized yet. Start it first.");
    const response = await fetch("http://127.0.0.1:" + this.port("omnirouter") + route, {
      method,
      headers: {
        Authorization: "Bearer " + key,
        ...(body === undefined ? {} : { "Content-Type": "application/json" })
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(15000)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.detail || data?.error?.message || "OmniRouter returned HTTP " + response.status);
    }
    return data;
  }

  async listOmniProviders() {
    return this.omniRequest("/api/providers");
  }

  async addOmniProvider(input = {}) {
    const name = typeof input.name === "string" ? input.name.trim() : "";
    const baseUrl = typeof input.baseUrl === "string" ? input.baseUrl.trim().replace(/\/+$/, "") : "";
    const apiKey = typeof input.apiKey === "string" ? input.apiKey : "";
    if (!name || name.length > 100) throw new Error("Provider name must be 1–100 characters.");
    if (!apiKey || apiKey.length > 500) throw new Error("Provider API key is required and must be at most 500 characters.");
    let parsed;
    try { parsed = new URL(baseUrl); } catch { throw new Error("Enter a valid provider API URL."); }
    const loopbackHttp = parsed.protocol === "http:" && ["127.0.0.1", "localhost", "::1"].includes(parsed.hostname);
    if (parsed.protocol !== "https:" && !loopbackHttp) {
      throw new Error("Use an HTTPS API URL. HTTP is allowed only for a service on this same computer.");
    }
    return this.omniRequest("/api/providers", "POST", { name, base_url: baseUrl, api_key: apiKey, enabled: true });
  }

  async fetchOmniProviderModels(providerId) {
    const id = Number(providerId);
    if (!Number.isInteger(id) || id < 1) throw new Error("Select a provider first.");
    return this.omniRequest("/api/providers/" + id + "/fetch_models");
  }

  async listOmniGroups() {
    return this.omniRequest("/api/groups");
  }
  
  async listOmniModels() {
    return this.omniRequest("/api/models");
  }

  async addOmniModel(input = {}) {
    const providerId = Number(input.providerId);
    const modelId = typeof input.modelId === "string" ? input.modelId.trim() : "";
    const name = typeof input.name === "string" ? input.name.trim() : "";
    if (!Number.isInteger(providerId) || providerId < 1) throw new Error("Select a provider.");
    if (!modelId || modelId.length > 200) throw new Error("Model ID must be 1–200 characters.");
    if (!name || name.length > 200) throw new Error("Model name must be 1–200 characters.");
    return this.omniRequest("/api/models", "POST", {
      provider_id: providerId, model_id: modelId, name,
      has_vision: input.hasVision === true, enabled: true
    });
  }

  async addOmniGroup(input = {}) {
    const name = typeof input.name === "string" ? input.name.trim() : "";
    const description = typeof input.description === "string" ? input.description.trim() : "";
    if (!name || name.length > 100) throw new Error("Group name must be 1–100 characters.");
    return this.omniRequest("/api/groups", "POST", { name, description, polling_order: "sequential" });
  }

  async addOmniModelToGroup(groupId, modelId, weight = 1) {
    const group = Number(groupId);
    const model = Number(modelId);
    if (!Number.isInteger(group) || group < 1 || !Number.isInteger(model) || model < 1) {
      throw new Error("Choose a group and model.");
    }
    const safeWeight = Math.max(0, Math.min(100, Number(weight) || 1));
    return this.omniRequest("/api/groups/" + group + "/models", "POST", { model_id: model, weight: safeWeight });
  }

  async testOmniModel(modelId) {
    const id = Number(modelId);
    if (!Number.isInteger(id) || id < 1) throw new Error("Choose a model first.");
    return this.omniRequest("/api/models/" + id + "/test", "POST", {});
  }

  async updateOmniProvider(providerId, input = {}) {
    const id = Number(providerId);
    if (!Number.isInteger(id) || id < 1) throw new Error("Select a provider.");
    const body = {};
    if (typeof input.name === "string" && input.name.trim()) body.name = input.name.trim().slice(0, 100);
    if (typeof input.baseUrl === "string" && input.baseUrl.trim()) {
      let baseUrl = input.baseUrl.trim();
      while (baseUrl.endsWith("/")) baseUrl = baseUrl.slice(0, -1);
      let parsed;
      try { parsed = new URL(baseUrl); } catch { throw new Error("Enter a valid provider API URL."); }
      const localHttp = parsed.protocol === "http:" && ["127.0.0.1", "localhost", "::1"].includes(parsed.hostname);
      if (parsed.protocol !== "https:" && !localHttp) throw new Error("Use HTTPS, except for services on this same computer.");
      body.base_url = baseUrl;
    }
    if (typeof input.apiKey === "string" && input.apiKey) body.api_key = input.apiKey.slice(0, 500);
    if (typeof input.enabled === "boolean") body.enabled = input.enabled;
    if (!Object.keys(body).length) throw new Error("No provider changes were supplied.");
    return this.omniRequest("/api/providers/" + id, "PUT", body);
  }

  async deleteOmniProvider(providerId) {
    const id = Number(providerId);
    if (!Number.isInteger(id) || id < 1) throw new Error("Select a provider.");
    return this.omniRequest("/api/providers/" + id, "DELETE");
  }

  async updateOmniModel(modelId, input = {}) {
    const id = Number(modelId);
    if (!Number.isInteger(id) || id < 1) throw new Error("Select a model.");
    const body = {};
    if (Number.isInteger(Number(input.providerId)) && Number(input.providerId) > 0) body.provider_id = Number(input.providerId);
    if (typeof input.modelId === "string" && input.modelId.trim()) body.model_id = input.modelId.trim().slice(0, 200);
    if (typeof input.name === "string" && input.name.trim()) body.name = input.name.trim().slice(0, 200);
    if (typeof input.hasVision === "boolean") body.has_vision = input.hasVision;
    if (typeof input.enabled === "boolean") body.enabled = input.enabled;
    if (!Object.keys(body).length) throw new Error("No model changes were supplied.");
    return this.omniRequest("/api/models/" + id, "PUT", body);
  }

  async deleteOmniModel(modelId) {
    const id = Number(modelId);
    if (!Number.isInteger(id) || id < 1) throw new Error("Select a model.");
    return this.omniRequest("/api/models/" + id, "DELETE");
  }

  async updateOmniGroup(groupId, input = {}) {
    const id = Number(groupId);
    if (!Number.isInteger(id) || id < 1) throw new Error("Select a group.");
    const body = {};
    if (typeof input.name === "string" && input.name.trim()) body.name = input.name.trim().slice(0, 100);
    if (typeof input.description === "string") body.description = input.description.slice(0, 500);
    if (["sequential", "random"].includes(input.pollingOrder)) body.polling_order = input.pollingOrder;
    if (!Object.keys(body).length) throw new Error("No group changes were supplied.");
    return this.omniRequest("/api/groups/" + id, "PUT", body);
  }

  async deleteOmniGroup(groupId) {
    const id = Number(groupId);
    if (!Number.isInteger(id) || id < 1) throw new Error("Select a group.");
    return this.omniRequest("/api/groups/" + id, "DELETE");
  }

  async setOmniGroupModelWeight(groupId, modelId, weight = 1) {
    const group = Number(groupId);
    const model = Number(modelId);
    if (!Number.isInteger(group) || group < 1 || !Number.isInteger(model) || model < 1) {
      throw new Error("Choose a group and model.");
    }
    const safeWeight = Math.max(0, Math.min(100, Math.round(Number(weight) || 0)));
    return this.omniRequest("/api/groups/" + group + "/models/" + model, "PUT", { weight: safeWeight });
  }

  async removeOmniModelFromGroup(groupId, modelId) {
    const group = Number(groupId);
    const model = Number(modelId);
    if (!Number.isInteger(group) || group < 1 || !Number.isInteger(model) || model < 1) {
      throw new Error("Choose a group and model.");
    }
    return this.omniRequest("/api/groups/" + group + "/models/" + model, "DELETE");
  }

  async getOmniSettings() {
    const settings = await this.omniRequest("/api/settings");
    const {
      router_api_keys: _hiddenKeys,
      api_url: _upstreamApiUrl,
      ...safeSettings
    } = settings || {};
    return { ...safeSettings, api_url: "http://127.0.0.1:" + this.port("omnirouter") + "/v1" };
  }

  async updateOmniSettings(input = {}) {
    const body = {};
    if (typeof input.smart_routing_enabled === "boolean") body.smart_routing_enabled = input.smart_routing_enabled;
    for (const key of ["routing_model_id", "routing_context_turns", "timeout_s", "auto_disable_duration_min", "auto_disable_threshold"]) {
      if (Number.isInteger(Number(input[key])) && Number(input[key]) >= 0) body[key] = Number(input[key]);
    }
    if (["error", "retry", "next"].includes(input.timeout_action)) body.timeout_action = input.timeout_action;
    if (typeof input.pin_model_consume_turn === "boolean") body.pin_model_consume_turn = input.pin_model_consume_turn;
    if (!Object.keys(body).length) throw new Error("No supported OmniRouter settings were supplied.");
    await this.omniRequest("/api/settings", "PUT", body);
    return this.getOmniSettings();
  }

  async listOmniLogs(page = 1, pageSize = 50) {
    const p = Math.max(1, Math.min(10000, Number(page) || 1));
    const n = Math.max(1, Math.min(200, Number(pageSize) || 50));
    return this.omniRequest("/api/logs?page=" + p + "&page_size=" + n);
  }

  async runOpenClawCli(args, { timeoutMs = 20000, maxOutput = 1000000 } = {}) {
    const p = this.paths();
    const env = {
      ...process.env,
      OPENCLAW_STATE_DIR: p.openclawState,
      OPENCLAW_CONFIG_PATH: p.openclawConfig,
      OPENCLAW_GATEWAY_TOKEN: await this.getOpenClawToken(),
      OPENCLAW_GATEWAY_PORT: String(this.port("openclaw"))
    };
    return new Promise(resolve => {
      let stdout = "";
      let stderr = "";
      let done = false;
      const child = spawn("node", [p.openclawMjs, ...args], {
        cwd: p.openclawDir,
        env,
        windowsHide: true,
        shell: false,
        stdio: ["ignore", "pipe", "pipe"]
      });
      const finish = result => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve(result);
      };
      const timer = setTimeout(() => {
        child.kill();
        finish({ ok: false, code: null, message: "OpenClaw CLI command timed out.", stdout: stdout.slice(-maxOutput), stderr: stderr.slice(-20000) });
      }, timeoutMs);
      child.stdout.on("data", chunk => {
        stdout += chunk.toString("utf8");
        if (stdout.length > maxOutput) {
          child.kill();
          finish({ ok: false, code: null, message: "OpenClaw CLI output exceeded its size limit." });
        }
      });
      child.stderr.on("data", chunk => {
        stderr += chunk.toString("utf8");
        if (stderr.length > 200000) stderr = stderr.slice(-200000);
      });
      child.once("error", error => finish({ ok: false, code: null, message: error.message, stderr }));
      child.once("exit", code => {
        if (done) return;
        const trimmed = stdout.trim();
        let data = null;
        try { data = JSON.parse(trimmed); } catch {
          const first = trimmed.indexOf("{");
          const last = trimmed.lastIndexOf("}");
          if (first >= 0 && last > first) {
            try { data = JSON.parse(trimmed.slice(first, last + 1)); } catch {}
          }
        }
        finish({
          ok: code === 0,
          code,
          data,
          stdout: stdout.slice(-maxOutput),
          stderr: stderr.slice(-20000),
          message: code === 0 ? "ok" : (stderr.trim() || stdout.trim() || "OpenClaw CLI exited with code " + code)
        });
      });
    });
  }

  async getOpenClawPairingState() {
    const [devices, nodeRequests, nodes, approvals] = await Promise.all([
      this.runOpenClawCli(["devices", "list", "--json"]),
      this.runOpenClawCli(["nodes", "pending", "--json"]),
      this.runOpenClawCli(["nodes", "status", "--json"]),
      this.runOpenClawCli(["approvals", "pending", "--json"])
    ]);
    const devicePending = devices.data?.pending || [];
    const pairedDevices = devices.data?.paired || [];
    const pendingNodes = Array.isArray(nodeRequests.data) ? nodeRequests.data : [];
    const nodeList = Array.isArray(nodes.data?.nodes) ? nodes.data.nodes : [];
    const pendingApprovals = Array.isArray(approvals.data?.approvals) ? approvals.data.approvals : [];
    return {
      ok: devices.ok && nodeRequests.ok && nodes.ok,
      deviceRequests: devicePending,
      pairedDevices,
      nodeRequests: pendingNodes,
      nodes: nodeList,
      approvals: pendingApprovals,
      errors: [devices, nodeRequests, nodes, approvals]
        .filter(x => !x.ok)
        .map(x => x.message || x.stderr || "An OpenClaw status command failed.")
    };
  }

  async startDesktopNode() {
    if (!(await this.checkHttp("openclaw")).running) {
      return { ok: false, message: "Start the OpenClaw Gateway before starting the desktop node." };
    }
    const existing = this.processes.get("desktop-node");
    if (existing && existing.exitCode === null && !existing.killed) {
      return { ok: true, message: "SUDHIT desktop node is already running.", pid: existing.pid };
    }
    const p = this.paths();
    fs.mkdirSync(p.openclawNodeState, { recursive: true });
    return this.launch("desktop-node", "node", [
      p.openclawMjs, "node", "run",
      "--host", "127.0.0.1",
      "--port", String(this.port("openclaw")),
      "--display-name", "SUDHIT Windows Desktop",
      "--auth-from-env"
    ], {
      cwd: p.openclawDir,
      env: {
        OPENCLAW_STATE_DIR: p.openclawNodeState,
        OPENCLAW_CONFIG_PATH: p.openclawConfig,
        OPENCLAW_GATEWAY_TOKEN: await this.getOpenClawToken(),
        OPENCLAW_GATEWAY_PORT: String(this.port("openclaw"))
      }
    });
  }

  async approveOpenClawDevice(requestId) {
    const id = typeof requestId === "string" ? requestId.trim() : "";
    if (!id || id.length > 200) return { ok: false, message: "Invalid device request ID." };
    const state = await this.getOpenClawPairingState();
    if (!state.deviceRequests.some(item => item.requestId === id)) {
      return { ok: false, message: "That device request is no longer pending. Refresh the list and inspect the latest request." };
    }
    return this.runOpenClawCli(["devices", "approve", id, "--json"]);
  }

  async rejectOpenClawDevice(requestId) {
    const id = typeof requestId === "string" ? requestId.trim() : "";
    if (!id || id.length > 200) return { ok: false, message: "Invalid device request ID." };
    const state = await this.getOpenClawPairingState();
    if (!state.deviceRequests.some(item => item.requestId === id)) {
      return { ok: false, message: "That device request is no longer pending. Refresh the list." };
    }
    return this.runOpenClawCli(["devices", "reject", id, "--json"]);
  }

  async approveOpenClawNode(requestId) {
    const id = typeof requestId === "string" ? requestId.trim() : "";
    if (!id || id.length > 200) return { ok: false, message: "Invalid node command request ID." };
    const state = await this.getOpenClawPairingState();
    const request = state.nodeRequests.find(item => item.requestId === id);
    if (!request) return { ok: false, message: "That node command request is no longer pending. Refresh and inspect the new request." };
    const commands = Array.isArray(request.commands) ? request.commands : [];
    const hasComputer = commands.includes("computer.act");
    const hasScreen = commands.includes("screen.snapshot");
    let safePolicy = null;
    try { safePolicy = JSON.parse(fs.readFileSync(this.paths().nodeApprovalsMarker, "utf8")); } catch {}
    if (!safePolicy || safePolicy.nodeId !== request.nodeId) {
      return { ok: false, message: "Apply SUDHIT's safe shell-approval policy to this exact node before approving its command surface." };
    }
    if (!hasComputer || !hasScreen) {
      return {
        ok: false,
        message: "The request does not include both computer.act and screen.snapshot. It will not be approved as desktop-control access.",
        commands
      };
    }
    return this.runOpenClawCli(["nodes", "approve", id, "--json"]);
  }

  async rejectOpenClawNode(requestId) {
    const id = typeof requestId === "string" ? requestId.trim() : "";
    if (!id || id.length > 200) return { ok: false, message: "Invalid node request ID." };
    const state = await this.getOpenClawPairingState();
    if (!state.nodeRequests.some(item => item.requestId === id)) {
      return { ok: false, message: "That node request is no longer pending. Refresh the list." };
    }
    return this.runOpenClawCli(["nodes", "reject", id, "--json"]);
  }

  async setSafeNodeExecPolicy(nodeId) {
    const id = typeof nodeId === "string" ? nodeId.trim() : "";
    if (!id || id.length > 200) return { ok: false, message: "Invalid node ID." };
    const state = await this.getOpenClawPairingState();
    const known = state.nodes.some(node => node.nodeId === id) ||
      state.nodeRequests.some(node => node.nodeId === id) ||
      state.pairedDevices.some(device => device.deviceId === id);
    if (!known) return { ok: false, message: "The selected node is not known to this Gateway. Refresh pairing status." };

    const p = this.paths();
    const policy = {
      version: 1,
      defaults: {
        security: "allowlist",
        ask: "on-miss",
        askFallback: "deny",
        allowAlways: false,
        autoAllowSkills: false
      },
      agents: {}
    };
    fs.writeFileSync(p.nodeApprovalsFile, JSON.stringify(policy, null, 2), { encoding: "utf8", mode: 0o600 });
    const result = await this.runOpenClawCli(["approvals", "set", "--node", id, "--file", p.nodeApprovalsFile, "--json"]);
    if (result.ok) {
      fs.writeFileSync(p.nodeApprovalsMarker, JSON.stringify({ nodeId: id, updatedAt: Date.now(), policy: "allowlist+ask-on-miss+deny-fallback" }), { encoding: "utf8", mode: 0o600 });
    }
    return result;
  }

  async resolveOpenClawApproval(approvalId, decision) {
    const id = typeof approvalId === "string" ? approvalId.trim() : "";
    if (!id || id.length > 200) return { ok: false, message: "Invalid approval request ID." };
    if (!["allow-once", "deny"].includes(decision)) {
      return { ok: false, message: "Only Allow once or Deny is available from SUDHIT." };
    }
    const state = await this.getOpenClawPairingState();
    if (!state.approvals.some(item => item.id === id)) {
      return { ok: false, message: "That approval is no longer pending. Refresh the list." };
    }
    return this.runOpenClawCli(["approvals", "resolve", id, decision, "--json"]);
  }

  async stopDesktopNode() {
    const result = await this.stop("desktop-node");
    return { ...result, message: result.ok ? "Desktop node stop requested." : result.message };
  }

  async models(engine) {
    if (engine === "airllm") return [{ id: this.config.airllmModel || "airllm-local", object: "model" }];
    if (engine === "openclaw") {
      const key = this.readOmniKey();
      if (key) {
        try {
          const response = await fetch("http://127.0.0.1:" + this.port("omnirouter") + "/v1/models", {
            headers: { Authorization: "Bearer " + key },
            signal: AbortSignal.timeout(4000)
          });
          if (response.ok) {
            const data = await response.json();
            return (Array.isArray(data.data) ? data.data : []).map(item => ({
              ...item,
              id: "omnirouter/" + item.id
            }));
          }
        } catch {}
      }
      return [{ id: "omnirouter/auto", object: "model", owned_by: "OmniRouter default route" }];
    }
    const port = this.port(engine);
    const url = "http://127.0.0.1:" + port + "/v1/models";
    const headers = {};
    if (engine === "omnirouter") {
      const key = this.readOmniKey();
      if (key) headers.Authorization = "Bearer " + key;
    }
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(engine + " returned HTTP " + response.status);
    const data = await response.json();
    return Array.isArray(data.data) ? data.data : [];
  }

  async stopOpenClawAgent() {
    const agentResult = await this.stop("openclaw-agent");
    const nodeResult = await this.stop("desktop-node");
    const gatewayResult = await this.stop("openclaw");
    return {
      ok: Boolean(agentResult.ok && nodeResult.ok && gatewayResult.ok),
      message: "STOP requested for the SUDHIT-managed OpenClaw agent, desktop node and Gateway. It cannot undo completed actions or guarantee termination of a detached application."
    };
  }

  async runOpenClawAgent({ prompt, model, timeoutSeconds = 300 } = {}) {
    const cleanPrompt = typeof prompt === "string" ? prompt.trim() : "";
    if (!cleanPrompt) return { ok: false, message: "Enter an agent task first." };
    if (cleanPrompt.length > 30000) return { ok: false, message: "Task is too long (maximum 30,000 characters)." };
    if (!(await this.checkHttp("openclaw")).running) {
      return { ok: false, message: "OpenClaw Gateway is offline. Start it first." };
    }

    const p = this.paths();
    const args = [p.openclawMjs, "agent", "--agent", "main", "--message", cleanPrompt, "--json",
      "--timeout", String(Math.max(30, Math.min(Number(timeoutSeconds) || 300, 900)))];
    const chosenModel = typeof model === "string" ? model.trim() : "";
    if (chosenModel) args.push("--model", chosenModel.includes("/") ? chosenModel : "omnirouter/" + chosenModel);

    const env = {
      OPENCLAW_STATE_DIR: p.openclawState,
      OPENCLAW_CONFIG_PATH: p.openclawConfig,
      OPENCLAW_GATEWAY_TOKEN: await this.getOpenClawToken(),
      OPENCLAW_GATEWAY_PORT: String(this.port("openclaw"))
    };

    return new Promise(resolve => {
      let stdout = "";
      let stderr = "";
      let settled = false;
      const hardLimit = 2_000_000;
      const timeoutMs = (Math.max(30, Math.min(Number(timeoutSeconds) || 300, 900)) + 20) * 1000;
      const child = spawn("node", args, {
        cwd: p.openclawDir,
        env: { ...process.env, ...env },
        windowsHide: true,
        shell: false,
        stdio: ["ignore", "pipe", "pipe"]
      });
      const timer = setTimeout(() => {
        if (child.exitCode === null) child.kill();
        finish({ ok: false, message: "OpenClaw agent task timed out.", stderr: stderr.slice(-4000) });
      }, timeoutMs);
      const finish = result => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.processes.delete("openclaw-agent");
        resolve(result);
      };
      child.stdout.on("data", chunk => {
        stdout += chunk.toString("utf8");
        if (stdout.length > hardLimit) {
          child.kill();
          finish({ ok: false, message: "OpenClaw agent output exceeded the size limit." });
        }
      });
      child.stderr.on("data", chunk => {
        stderr += chunk.toString("utf8");
        if (stderr.length > 200_000) stderr = stderr.slice(-200_000);
      });
      child.once("error", error => finish({ ok: false, message: "Could not start the OpenClaw agent: " + error.message }));
      child.once("exit", code => {
        if (settled) return;
        let payload;
        try {
          const first = stdout.indexOf("{");
          const last = stdout.lastIndexOf("}");
          if (first >= 0 && last > first) payload = JSON.parse(stdout.slice(first, last + 1));
        } catch {}
        if (code !== 0 || !payload || payload.ok === false || payload.status === "error" || payload.status === "timeout") {
          finish({
            ok: false,
            message: payload?.error?.message || payload?.message || "OpenClaw agent did not complete successfully (exit " + code + ").",
            stderr: stderr.slice(-4000),
            payload
          });
          return;
        }
        const text = payload.final || payload.payloads?.map(x => x.text).filter(Boolean).join("\n") || "";
        finish({ ok: true, text, payload, stderr: stderr.slice(-2000) });
      });
      this.processes.set("openclaw-agent", child);
    });
  }

  async requestOne(engine, prompt, model) {
    const port = this.port(engine);
    const headers = { "Content-Type": "application/json" };
    let chosenModel = model || this.config.model || "auto";
    if (engine === "openclaw") {
      headers.Authorization = "Bearer " + await this.getOpenClawToken();
      const requestedModel = model || this.config.model || "omnirouter/auto";
      headers["x-openclaw-model"] = requestedModel.includes("/") ? requestedModel : "omnirouter/" + requestedModel;
      chosenModel = "openclaw/default";
    } else if (engine === "omnirouter") {
      const key = this.readOmniKey();
      if (!key) throw new Error("OmniRouter has not created its local API token yet.");
      headers.Authorization = "Bearer " + key;
      chosenModel = model || "auto";
    } else if (engine === "airllm") {
      chosenModel = this.config.airllmModel || model;
      if (!chosenModel) throw new Error("No AirLLM model is configured.");
    }
    const response = await fetch("http://127.0.0.1:" + port + "/v1/chat/completions", {
      method: "POST",
      headers,
      signal: AbortSignal.timeout(300000),
      body: JSON.stringify({
        model: chosenModel,
        messages: [{ role: "user", content: prompt }],
        stream: false
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.error?.message || engine + " returned HTTP " + response.status);
    const text = data?.choices?.[0]?.message?.content;
    if (typeof text !== "string" || !text.trim()) throw new Error(engine + " returned an empty response.");
    return { engine, model: chosenModel, text: text.trim() };
  }

  async chat({ prompt, backend, model, autoFallback }) {
    const cleanPrompt = typeof prompt === "string" ? prompt.trim() : "";
    if (!cleanPrompt) return { ok: false, message: "Enter a prompt first." };
    if (cleanPrompt.length > 30000) return { ok: false, message: "Prompt is too long (maximum 30,000 characters)." };
    const selected = ["openclaw", "omnirouter", "airllm", "auto", "browser"].includes(backend)
      ? backend : this.config.primaryBackend;
    if (selected === "browser") {
      return { ok: false, manual: true, message: "Use Browser copy/paste mode for this prompt." };
    }
    const primary = selected === "auto" ? "" : selected;
    const order = primary ? [primary] : ["openclaw", "omnirouter", "airllm"];
    if (primary && (autoFallback ?? this.config.autoFallback)) {
      for (const candidate of ["openclaw", "omnirouter", "airllm"]) {
        if (!order.includes(candidate)) order.push(candidate);
      }
    }
    if (!primary) {
      const ranked = await Promise.all(order.map(async engine => {
        const started = Date.now();
        const health = await this.checkHttp(engine);
        return { engine, running: health.running, latencyMs: Date.now() - started };
      }));
      order.splice(0, order.length, ...ranked.filter(x => x.running).sort((a, b) => a.latencyMs - b.latencyMs).map(x => x.engine));
    }
    const failures = [];
    for (const engine of order) {
      try {
        if (!(await this.checkHttp(engine)).running) throw new Error(engine + " is offline.");
        const result = await this.requestOne(engine, cleanPrompt, model);
        return { ok: true, ...result, fallbackUsed: engine !== order[0], failures };
      } catch (error) {
        failures.push({ engine, message: error.message });
      }
    }
    return { ok: false, message: "No configured AI backend completed the request. Switch to Browser copy/paste or check backend settings.", failures };
  }

  async runSetup({ installAirLLM = false } = {}) {
    const script = this.runtimeFile(path.join("scripts", "setup-backends.ps1"));
    if (!fs.existsSync(script)) {
      return { ok: false, message: "Backend setup script was not found. Run it from the SUDHIT source folder." };
    }
    const args = ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script];
    if (installAirLLM) args.push("-InstallAirLLM");
    return this.launch("setup", "powershell.exe", args, {
      cwd: this.appPath,
      env: { SUDHIT_USER_DATA_DIR: this.userDataPath }
    });
  }

  async shutdown() {
    await Promise.all(Array.from(this.processes.keys()).map(engine => this.stop(engine)));
  }
}

module.exports = { BackendManager, ENGINES };
