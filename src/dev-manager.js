"use strict";
const fs = require("node:fs/promises");
const path = require("node:path");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const runFile = promisify(execFile);

const TASKS = Object.freeze({
  "git-status": { bin: "git", args: ["status", "--short", "--branch"], label: "Git status" },
  "npm-test": { bin: "npm", args: ["test", "--"], label: "Run project tests" },
  "npm-install": { bin: "npm", args: ["install"], label: "Install project dependencies" },
  "npm-build": { bin: "npm", args: ["run", "build"], label: "Run project build" }
});

class DevManager {
  constructor() { this.projectDir = ""; }
  async selectProject(dir) {
    const stat = await fs.stat(dir);
    if (!stat.isDirectory()) throw new Error("Choose a project folder.");
    await fs.access(path.join(dir, "package.json"));
    this.projectDir = path.resolve(dir);
    return { projectDir: this.projectDir };
  }
  async run(taskId) {
    const task = TASKS[taskId];
    if (!task) throw new Error("Unsupported development task.");
    if (!this.projectDir) throw new Error("Choose a project folder first.");
    await fs.access(path.join(this.projectDir, "package.json"));
    const started = Date.now();
    try {
      const result = await runFile(task.bin, task.args, {
        cwd: this.projectDir, timeout: 300000, maxBuffer: 2 * 1024 * 1024,
        windowsHide: true, shell: process.platform === "win32"
      });
      return { ok: true, task: task.label, stdout: result.stdout.slice(-16000), stderr: result.stderr.slice(-8000), elapsedMs: Date.now() - started };
    } catch (error) {
      return { ok: false, task: task.label, code: error.code || error.status || "failed",
        stdout: String(error.stdout || "").slice(-16000), stderr: String(error.stderr || error.message || "").slice(-8000),
        elapsedMs: Date.now() - started };
    }
  }
}
module.exports = { DevManager, TASKS };
