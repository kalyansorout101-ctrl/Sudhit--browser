# SUDHIT Browser

Browser-first Electron app with AI website workflows and optional local runtimes.

## Included

- Tabbed browser, navigation and quick-open AI websites.
- Manual prompt/response copy-paste; no API key is required for this workflow.
- Shared and isolated per-agent workspaces, saved task snapshots and shared-task import.
- Multi-AI task runner for ChatGPT, Claude, Grok and Gemini browser sessions. Responses are saved to their corresponding workspaces.
- OpenAI-compatible local model routing to OmniRouter and the optional AirLLM adapter, with manual selection, measured response-time preference and automatic fallback.
- Optional local desktop bridge with explicit arm approval, screen observation on request, manual click/type/restricted key input and emergency STOP.

## Start

Requires Node.js 22:

    npm install
    npm start

Windows installer:

    npm run dist:win

## Local runtimes

See local/README.md for OmniRouter, AirLLM and desktop bridge setup. These are optional separate services; they are not bundled with preinstalled Python models.

## Important integration status

- OmniRouter: SUDHIT has an OpenAI-compatible local client for the documented OmniRouter endpoint. OmniRouter itself must be installed and configured separately.
- AirLLM: SUDHIT includes a local Python adapter. The AirLLM package and model weights must be installed/downloaded separately; first load may be slow.
- Desktop control: SUDHIT includes a local, token-protected bridge with a STOP gate. This is not the user's modified OpenClaw NightShift sidecar. Direct reuse of that modified source remains unverified because the uploaded archive's source files were not available for inspection in this environment.
- Multi-AI: the browser runner submits and collects website responses. It does not give models direct GitHub write access or run model-generated shell commands. Review code before merging.

## Privacy and safety

Local model and desktop bridge URLs are restricted to loopback addresses. Desktop control is disarmed by default and requires an explicit approval action. The desktop sidecar does not expose arbitrary shell execution. API credentials, if used by an upstream OmniRouter provider, should be configured only in OmniRouter's local settings and never committed to this repository.
