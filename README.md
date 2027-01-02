# SUDHIT Browser

A minimal Electron desktop browser with a local AI work area. The browser remains the main interface; there is no separate AI dashboard.

## Included in this branch

- Tabbed browser with address/search, back, forward, reload, new tab and close tab.
- Quick-open shortcuts for ChatGPT, Claude, Grok and Gemini.
- Manual prompt/response copy-paste panel; no API key is required for this workflow.
- Separate local workspaces for Shared, ChatGPT, Claude, Grok, Gemini and Isolated testing.
- Each workspace independently saves its current prompt, response and up to 30 task snapshots on this device.
- Clicking a saved task restores its prompt and response into that workspace.
- Electron context isolation and sandboxed web contents.

## Run on Windows

Requires Node.js 22:

```bash
npm install
npm start
```

Build a Windows installer:

```bash
npm run dist:win
```

## Not included yet

OmniRouter, AirLLM inference, OpenClaw-derived desktop control, cross-device/cloud sync, and autonomous multi-agent task execution are not integrated in this branch. The workspaces are local manual collaboration spaces, not live shared network storage or automatic AI-to-AI messaging.

## Safety and verification

Sign in and complete any website verification manually. SUDHIT does not request or store passwords or session cookies. Do not put credentials or API keys in the repository. This branch still requires automated build results and a real Windows smoke test before it can be called release-ready.
