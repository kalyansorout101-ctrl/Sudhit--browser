# SUDHIT Browser

SUDHIT Browser is an Electron browser with a compact AI workspace. The browser and manual copy/paste workflow remain the default; optional local services add OpenClaw agent execution, OmniRouter cloud-model routing and AirLLM local inference.

## Current integration branch

This branch adds the runtime integration layer. It is not a signed or release-ready installer until the Windows CI build and a real Windows smoke test pass.

### Browser

- Browser tabs, navigation, address/search, quick-open AI websites.
- Built-in prompt and response clipboard panel.
- Browser copy/paste does not require an API key.
- Website sign-in and verification remain in the website; SUDHIT does not handle passwords or session cookies.

### OpenClaw runtime

- Installs the OpenClaw CLI/runtime in the current Windows user's SUDHIT data folder.
- Runs the Gateway locally on loopback; no dashboard is opened.
- Configures the browser plugin and the CUA Computer plugin when available.
- Uses the local OmniRouter endpoint as its default model provider.
- Supports agent tasks through the OpenClaw CLI.
- Tool profile is full, while command execution uses OpenClaw's ask/approval mode. Do not change this to unrestricted execution for ordinary use.
- The STOP control terminates the SUDHIT-managed agent client and Gateway. It cannot guarantee rollback of changes already made or terminate a separate program that the agent has launched and detached.

Desktop-control tools depend on the OpenClaw CUA driver and Windows permissions. The configuration enables the plugin, and setup runs a driver-artifact check, but this repository has not yet been smoke-tested on the target Windows machine.

### OmniRouter

- Runs the upstream OmniRouter service without opening its management dashboard.
- Listens on 127.0.0.1 only.
- SUDHIT provides a small in-app provider/model/group setup panel.
- Supports upstream OpenAI-compatible providers, model lists, model groups and model testing.
- Supports OmniRouter's OpenAI-compatible \`/v1/chat/completions\` endpoint and fallback/routing behavior.

**Credential warning:** Upstream OmniRouter currently stores provider API keys in its local SQLite database in plaintext. The SUDHIT UI warns before a provider key is saved. Keep the Windows account and device protected; do not upload or share the OmniRouter database or \`data/\` folder. Cloud API calls may incur charges under the provider account. Browser copy/paste mode remains available without configuring an API provider.

### AirLLM

- Optional Python inference backend with a small SUDHIT-owned OpenAI-compatible text adapter.
- Local API binds to 127.0.0.1 only.
- Model weights are fetched/cached on first inference, not during the initial package setup.
- The current adapter is text-only and non-streaming. It does not provide image input.
- Local inference speed, RAM/VRAM use, disk use and whether a model fits depend on the selected model and this PC. An 8 GB system is not a guarantee that a large model will run well. Start with a suitably small model and monitor memory, disk and temperature.

## Install and run on Windows

Requirements:
- Windows 10/11 64-bit.
- Node.js 22.19 or later for OpenClaw.
- Python 3.11 for OmniRouter and the optional AirLLM adapter.
- Internet access for installing the runtimes and downloading provider/model files.
- GPU support for AirLLM depends on the installed PyTorch build and the exact GPU. AirLLM is optional.

From a source checkout:

\`\`\`powershell
npm install
npm start
\`\`\`

In SUDHIT, choose **Install backends**. This installs OpenClaw and OmniRouter. The AirLLM package is optional because its PyTorch/GPU dependencies can be substantial. Select the AirLLM package checkbox only after checking the GPU and available disk space.

After setup:
1. Start OmniRouter.
2. Add a cloud provider if you want API-backed models. Enter only a key you are authorized to use.
3. Add the model and place it in a model group to make it available to OmniRouter's default routing.
4. Select OmniRouter in SUDHIT to send an API-backed chat request.
5. Start OpenClaw to use the agent tools; it uses OmniRouter by default.
6. To use AirLLM, select a model ID, install the optional package, start AirLLM, and confirm the first-time model download prompt.

Build the Windows installer from a Windows machine:

\`\`\`powershell
npm run dist:win
\`\`\`

## Runtime locations

All local runtimes, service logs and preferences are stored under Electron's per-user application data directory. The bundled adapters and setup script are included as application resources. API keys are not written into the Git repository.

Default local service ports:
- OpenClaw Gateway: 18789
- OmniRouter: 9090
- AirLLM adapter: 8767

These services bind to loopback. Do not expose the ports to a LAN or the public internet.

## Model selection and fallback

- Browser mode is the default and does not require a key.
- Manual selection is supported for OpenClaw, OmniRouter and AirLLM.
- Automatic fallback can try other available engines after a request fails.
- Auto mode currently checks which services are reachable and orders them by health-check response time. This is **not** a benchmark of model generation speed or tokens per second.

## Safety and permissions

- The agent can interact with files, websites and the desktop only through the tools enabled in OpenClaw and the Windows session.
- Review the task before starting an agent run. Keep OpenClaw command approval enabled.
- Approve software installs, administrator changes, destructive file operations and other important changes yourself.
- Use the STOP control when needed. It stops SUDHIT-managed processes but is not an undo feature.
- Do not share provider keys, OpenClaw tokens, browser profiles, cookies, or local database files.

## Verification status

The branch includes JavaScript/Python/PowerShell syntax checks, Node tests and a Windows installer build in GitHub Actions. A green CI job verifies the build environment; it does not replace a first-run test on the user's Windows PC, GPU compatibility testing, provider authentication testing or desktop-control driver testing.
